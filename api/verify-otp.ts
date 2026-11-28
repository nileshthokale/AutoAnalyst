import {
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  getClientIp,
  getDatabaseUrl,
  logSecurityEvent,
  normalizeEmail,
  normalizeRole,
  OTP_MAX_ATTEMPTS,
  parseJsonBody,
  resolveSessionSecret,
  sha256Hex,
  signSessionToken,
  timingSafeEqualHex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

export async function handleVerifyOtp(
  req: ApiRequest,
  res: ApiResponse,
  deps?: { sql?: SqlExecutor; sessionSecret?: string | null; nowMs?: () => number }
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

  if (deps && 'sessionSecret' in deps && !deps.sessionSecret) {
    res.status(500).json({ ok: false });
    return;
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    res.status(400).json({ ok: false, error: 'invalid-or-expired' });
    return;
  }

  const email = normalizeEmail(body.email);
  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';

  if (!email || !/^\d{6}$/.test(rawCode)) {
    res.status(400).json({ ok: false, error: 'invalid-or-expired' });
    return;
  }

  const ip = getClientIp(req);

  try {
    await ensureUsersSchema(sql);
    const sessionSecret =
      deps && 'sessionSecret' in deps && deps.sessionSecret
        ? deps.sessionSecret
        : await resolveSessionSecret(sql);

    const rows = await sql`
      SELECT id, name, email, role, otp_hash, otp_expires, otp_attempts
      FROM users
      WHERE lower(email) = ${email}
      LIMIT 1
    `;

    const user = rows[0] as
      | {
          id: number;
          name?: string | null;
          email: string;
          role?: string | null;
          otp_hash?: string | null;
          otp_expires?: string | Date | null;
          otp_attempts?: number | null;
        }
      | undefined;

    const now = (deps?.nowMs ?? Date.now)();
    const attempts = typeof user?.otp_attempts === 'number' ? user.otp_attempts : 0;
    const expiresMs = user?.otp_expires ? new Date(user.otp_expires).getTime() : NaN;

    if (
      !user ||
      !user.otp_hash ||
      !Number.isFinite(expiresMs) ||
      expiresMs <= now ||
      attempts >= OTP_MAX_ATTEMPTS
    ) {
      logSecurityEvent('otp_failed', { email, ip, reason: 'invalid-or-expired' });
      res.status(400).json({ ok: false, error: 'invalid-or-expired' });
      return;
    }

    const candidateHash = sha256Hex(rawCode);
    const matches = timingSafeEqualHex(candidateHash, user.otp_hash);

    if (!matches) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await sql`
          UPDATE users
          SET otp_hash = null, otp_expires = null, otp_attempts = 0
          WHERE id = ${user.id}
        `;
        logSecurityEvent('otp_failed', { email, ip, reason: 'max-attempts-cleared' });
        res.status(400).json({ ok: false, error: 'invalid-or-expired' });
        return;
      }

      await sql`
        UPDATE users
        SET otp_attempts = ${nextAttempts}
        WHERE id = ${user.id}
      `;
      logSecurityEvent('otp_failed', { email, ip, reason: 'wrong-code' });
      res.status(401).json({ ok: false, error: 'wrong-code' });
      return;
    }

    await sql`
      UPDATE users
      SET
        email = ${email},
        email_verified = true,
        otp_hash = null,
        otp_expires = null,
        otp_attempts = 0,
        failed_login_attempts = 0,
        login_locked_until = null,
        last_seen = now()
      WHERE id = ${user.id}
    `;

    const displayName = (user.name ?? '').trim() || email.split('@')[0];
    const normalizedRole = normalizeRole(user.role);
    const session = signSessionToken(
      { email, name: displayName, role: normalizedRole, provider: 'email' },
      sessionSecret,
      Math.floor(now / 1000)
    );

    logSecurityEvent('otp_verified', { email, ip });

    res.status(200).json({
      ok: true,
      user: {
        name: displayName,
        email,
        role: normalizedRole,
        provider: 'email',
      },
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/verify-otp] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleVerifyOtp(req, res);
}
