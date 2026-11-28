import {
  consumeRateLimit,
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  generateOtpCode,
  getClientIp,
  getDatabaseUrl,
  getResendApiKey,
  LOGIN_IP_EMAIL_MAX_PER_15M,
  LOGIN_LOCK_DURATION_MS,
  LOGIN_MAX_FAILED_ATTEMPTS,
  logSecurityEvent,
  normalizeEmail,
  normalizeRole,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MS,
  parseJsonBody,
  resolveSessionSecret,
  sendOtpEmail,
  sha256Hex,
  signSessionToken,
  verifyPassword,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleLogin(
  req: ApiRequest,
  res: ApiResponse,
  deps?: {
    sql?: SqlExecutor;
    sessionSecret?: string | null;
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

  if (deps && 'sessionSecret' in deps && !deps.sessionSecret) {
    res.status(500).json({ ok: false });
    return;
  }

  const body = parseJsonBody(req.body);
  const email = body ? normalizeEmail(body.email) : null;
  const password = body && typeof body.password === 'string' ? body.password : '';
  const ip = getClientIp(req);
  const nowMs = (deps?.nowMs ?? Date.now)();

  if (!email || !password || password.length > 128) {
    logSecurityEvent('login_failed', { ip, reason: 'invalid-input' });
    res.status(401).json({ ok: false, error: 'invalid' });
    return;
  }

  try {
    await ensureUsersSchema(sql);
    const sessionSecret =
      deps && 'sessionSecret' in deps && deps.sessionSecret
        ? deps.sessionSecret
        : await resolveSessionSecret(sql);

    // Rate-limit login by IP + email: max 20 attempts per 15 minutes
    const rateCheck = await consumeRateLimit(sql, {
      key: `${ip}:${email}`,
      action: 'login',
      maxCount: LOGIN_IP_EMAIL_MAX_PER_15M,
      windowMs: LOGIN_LOCK_DURATION_MS,
      nowMs,
    });
    if (!rateCheck.allowed) {
      logSecurityEvent('rate_limit_blocked', { email, ip, action: 'login' });
      res.status(429).json({ ok: false, error: 'account-locked' });
      return;
    }

    const rows = await sql`
      SELECT
        id,
        name,
        email,
        role,
        password_hash,
        email_verified,
        failed_login_attempts,
        login_locked_until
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
          password_hash?: string | null;
          email_verified?: boolean | null;
          failed_login_attempts?: number | null;
          login_locked_until?: string | Date | null;
        }
      | undefined;

    // Account lockout check: while locked, even the correct password MUST fail
    const lockedUntilMs = user?.login_locked_until
      ? new Date(user.login_locked_until).getTime()
      : NaN;
    if (user && Number.isFinite(lockedUntilMs) && lockedUntilMs > nowMs) {
      logSecurityEvent('login_failed', { email, ip, reason: 'account-locked' });
      res.status(429).json({ ok: false, error: 'account-locked' });
      return;
    }

    const validPassword = await verifyPassword(password, user?.password_hash);
    if (!user || !validPassword) {
      if (user) {
        const currentFailed =
          Number.isFinite(lockedUntilMs) && lockedUntilMs <= nowMs
            ? 0
            : typeof user.failed_login_attempts === 'number'
              ? user.failed_login_attempts
              : 0;
        const nextFailed = currentFailed + 1;

        if (nextFailed >= LOGIN_MAX_FAILED_ATTEMPTS) {
          const lockUntilIso = new Date(nowMs + LOGIN_LOCK_DURATION_MS).toISOString();
          await sql`
            UPDATE users
            SET
              failed_login_attempts = ${nextFailed},
              login_locked_until = ${lockUntilIso}
            WHERE id = ${user.id}
          `;
          logSecurityEvent('account_locked', { email, ip });
          res.status(429).json({ ok: false, error: 'account-locked' });
          return;
        }

        await sql`
          UPDATE users
          SET
            failed_login_attempts = ${nextFailed},
            login_locked_until = null
          WHERE id = ${user.id}
        `;
      }

      logSecurityEvent('login_failed', { email, ip, reason: 'invalid-credentials' });
      res.status(401).json({ ok: false, error: 'invalid' });
      return;
    }

    if (user.email_verified !== true) {
      const plainCode = (deps?.generateOtp ?? generateOtpCode)();
      const otpHash = sha256Hex(plainCode);
      const otpExpires = new Date(nowMs + OTP_TTL_MS).toISOString();

      await sql`
        UPDATE users
        SET
          failed_login_attempts = 0,
          login_locked_until = null,
          otp_hash = ${otpHash},
          otp_expires = ${otpExpires},
          otp_attempts = 0,
          last_seen = now()
        WHERE id = ${user.id}
      `;

      const resendApiKey =
        deps && 'resendApiKey' in deps ? deps.resendApiKey : getResendApiKey();
      const sent = await sendOtpEmail(resendApiKey, email, plainCode, deps?.fetchImpl);
      if (!sent) {
        // eslint-disable-next-line no-console
        console.error('[auth/login] Unverified login OTP email not delivered (best-effort)');
      }

      logSecurityEvent('login_failed', { email, ip, reason: 'not-verified' });
      res.status(403).json({
        ok: false,
        error: 'not-verified',
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      });
      return;
    }

    await sql`
      UPDATE users
      SET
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
      Math.floor(nowMs / 1000)
    );

    logSecurityEvent('login_succeeded', { email, ip });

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
    console.error('[auth/login] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleLogin(req, res);
}
