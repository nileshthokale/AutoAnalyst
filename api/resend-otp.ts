import {
  checkAndConsumeOtpSendLimits,
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  generateOtpCode,
  getClientIp,
  getDatabaseUrl,
  getResendApiKey,
  logSecurityEvent,
  normalizeEmail,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MS,
  parseJsonBody,
  sendOtpEmail,
  sha256Hex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleResendOtp(
  req: ApiRequest,
  res: ApiResponse,
  deps?: {
    sql?: SqlExecutor;
    resendApiKey?: string | null;
    fetchImpl?: FetchLike;
    generateOtp?: () => string;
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
    res.status(200).json({ ok: true, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
    return;
  }

  const ip = getClientIp(req);
  const nowMs = (deps?.nowMs ?? Date.now)();

  try {
    await ensureUsersSchema(sql);

    // Enforce cooldown & hourly limits BEFORE checking user existence to prevent enumeration
    const rateCheck = await checkAndConsumeOtpSendLimits(sql, { email, ip, nowMs });
    if (!rateCheck.allowed) {
      logSecurityEvent('rate_limit_blocked', {
        email,
        ip,
        action: 'resend-otp',
        reason: rateCheck.reason,
      });
      res.status(429).json({
        ok: false,
        error: 'rate-limited',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
      return;
    }

    const rows = await sql`
      SELECT id, email, email_verified
      FROM users
      WHERE lower(email) = ${email}
      LIMIT 1
    `;

    const user = rows[0] as
      | { id: number; email: string; email_verified?: boolean | null }
      | undefined;

    if (user && user.email_verified !== true) {
      const plainCode = (deps?.generateOtp ?? generateOtpCode)();
      const otpHash = sha256Hex(plainCode);
      const otpExpires = new Date(nowMs + OTP_TTL_MS).toISOString();

      await sql`
        UPDATE users
        SET
          otp_hash = ${otpHash},
          otp_expires = ${otpExpires},
          otp_attempts = 0
        WHERE id = ${user.id}
      `;

      const sent = await sendOtpEmail(resendApiKey, email, plainCode, deps?.fetchImpl);
      if (!sent) {
        // eslint-disable-next-line no-console
        console.error('[auth/resend-otp] OTP email not delivered (best-effort)');
      }

      logSecurityEvent('otp_sent', { email, ip, action: 'resend' });
    }

    res.status(200).json({ ok: true, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/resend-otp] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleResendOtp(req, res);
}
