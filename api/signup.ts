import {
  checkAndConsumeOtpSendLimits,
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  generateOtpCode,
  getClientIp,
  getDatabaseUrl,
  getResendApiKey,
  hashPassword,
  logSecurityEvent,
  normalizeEmail,
  normalizeRole,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MS,
  parseJsonBody,
  sanitizeDisplayName,
  sendOtpEmail,
  sha256Hex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleSignup(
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
  if (!body) {
    res.status(400).json({ ok: false, error: 'invalid-input' });
    return;
  }

  const name = sanitizeDisplayName(body.name);
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const role = normalizeRole(body.role);

  if (!name || !email) {
    res.status(400).json({ ok: false, error: 'invalid-input' });
    return;
  }

  if (password.length < 8) {
    res.status(400).json({ ok: false, error: 'password-too-short' });
    return;
  }

  if (password.length > 128) {
    res.status(400).json({ ok: false, error: 'invalid-input' });
    return;
  }

  const ip = getClientIp(req);
  const nowMs = (deps?.nowMs ?? Date.now)();

  try {
    await ensureUsersSchema(sql);

    const existingRows = await sql`
      SELECT id, password_hash, email_verified
      FROM users
      WHERE lower(email) = ${email}
      LIMIT 1
    `;

    const existing = existingRows[0] as
      | { id: number; password_hash?: string | null; email_verified?: boolean | null }
      | undefined;

    if (existing && existing.email_verified === true) {
      res.status(409).json({ ok: false, error: 'account-exists' });
      return;
    }

    const rateCheck = await checkAndConsumeOtpSendLimits(sql, { email, ip, nowMs });
    if (!rateCheck.allowed) {
      logSecurityEvent('rate_limit_blocked', {
        email,
        ip,
        action: 'signup',
        reason: rateCheck.reason,
      });
      res.status(429).json({
        ok: false,
        error: 'rate-limited',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    const plainCode = (deps?.generateOtp ?? generateOtpCode)();
    const otpHash = sha256Hex(plainCode);
    const otpExpires = new Date(nowMs + OTP_TTL_MS).toISOString();

    if (!existing) {
      await sql`
        INSERT INTO users (
          name,
          email,
          role,
          provider,
          password_hash,
          email_verified,
          otp_hash,
          otp_expires,
          otp_attempts,
          failed_login_attempts,
          login_locked_until
        )
        VALUES (
          ${name},
          ${email},
          ${role},
          'email',
          ${passwordHash},
          false,
          ${otpHash},
          ${otpExpires},
          0,
          0,
          null
        )
      `;
    } else {
      await sql`
        UPDATE users
        SET
          name = ${name},
          email = ${email},
          role = ${role},
          provider = 'email',
          password_hash = ${passwordHash},
          email_verified = false,
          otp_hash = ${otpHash},
          otp_expires = ${otpExpires},
          otp_attempts = 0,
          last_seen = now()
        WHERE id = ${existing.id}
      `;
    }

    const sent = await sendOtpEmail(resendApiKey, email, plainCode, deps?.fetchImpl);
    if (!sent) {
      // eslint-disable-next-line no-console
      console.error('[auth/signup] OTP email not delivered; continuing to verification view');
    }

    logSecurityEvent('signup', { email, ip });
    logSecurityEvent('otp_sent', { email, ip, action: 'signup' });

    res.status(200).json({
      ok: true,
      pendingVerification: true,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/signup] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleSignup(req, res);
}
