import {
  consumeRateLimit,
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  FORGOT_GENERIC_MESSAGE,
  FORGOT_MAX_PER_IP_EMAIL_PER_HOUR,
  generateResetToken,
  getClientIp,
  getDatabaseUrl,
  getResendApiKey,
  HOUR_MS,
  logSecurityEvent,
  normalizeEmail,
  parseJsonBody,
  RESET_TTL_MS,
  sendPasswordResetEmail,
  sha256Hex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleForgot(
  req: ApiRequest,
  res: ApiResponse,
  deps?: {
    sql?: SqlExecutor;
    resendApiKey?: string | null;
    fetchImpl?: FetchLike;
    generateToken?: () => string;
    nowMs?: () => number;
  }
): Promise<void> {
  if (!enforcePostSecurity(req, res)) return;

  let sql = deps?.sql;
  if (!sql) {
    const databaseUrl = getDatabaseUrl();
    if (!databaseUrl) {
      res.status(500).json({ ok: false });
      return;
    }
    sql = createSqlClient(databaseUrl);
  }

  const resendApiKey =
    deps && 'resendApiKey' in deps ? deps.resendApiKey : getResendApiKey();

  const body = parseJsonBody(req.body);
  const email = body ? normalizeEmail(body.email) : null;

  if (!email) {
    res.status(200).json({ ok: true, message: FORGOT_GENERIC_MESSAGE });
    return;
  }

  const ip = getClientIp(req);
  const nowMs = (deps?.nowMs ?? Date.now)();

  try {
    await ensureUsersSchema(sql);

    const rateCheck = await consumeRateLimit(sql, {
      key: `${ip}:${email}`,
      action: 'forgot',
      maxCount: FORGOT_MAX_PER_IP_EMAIL_PER_HOUR,
      windowMs: HOUR_MS,
      nowMs,
    });
    if (!rateCheck.allowed) {
      logSecurityEvent('rate_limit_blocked', { email, ip, action: 'forgot' });
      // Return the exact same generic success response without leaking email existence
      res.status(200).json({ ok: true, message: FORGOT_GENERIC_MESSAGE });
      return;
    }

    const rows = await sql`
      SELECT id, email, password_hash
      FROM users
      WHERE lower(email) = ${email}
      LIMIT 1
    `;

    const user = rows[0] as
      | { id: number; email: string; password_hash?: string | null }
      | undefined;

    if (user && user.password_hash) {
      const plainToken = (deps?.generateToken ?? generateResetToken)();
      const tokenHash = sha256Hex(plainToken);
      const resetExpires = new Date(nowMs + RESET_TTL_MS).toISOString();

      await sql`
        UPDATE users
        SET
          reset_token_hash = ${tokenHash},
          reset_expires = ${resetExpires}
        WHERE id = ${user.id}
      `;

      const sent = await sendPasswordResetEmail(resendApiKey, email, plainToken, deps?.fetchImpl);
      if (!sent) {
        // eslint-disable-next-line no-console
        console.error('[auth/forgot] Password reset email not delivered (best-effort)');
      }

      logSecurityEvent('password_reset_requested', { email, ip });
    }

    res.status(200).json({ ok: true, message: FORGOT_GENERIC_MESSAGE });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/forgot] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleForgot(req, res);
}
