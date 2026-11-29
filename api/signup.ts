import {
  consumeRateLimit,
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  getClientIp,
  getDatabaseUrl,
  hashPassword,
  HOUR_MS,
  logSecurityEvent,
  normalizeEmail,
  normalizeRole,
  parseJsonBody,
  resolveSessionSecret,
  sanitizeDisplayName,
  SIGNUP_MAX_PER_IP_PER_HOUR,
  signSessionToken,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

export async function handleSignup(
  req: ApiRequest,
  res: ApiResponse,
  deps?: {
    sql?: SqlExecutor;
    sessionSecret?: string | null;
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
    const sessionSecret =
      deps && 'sessionSecret' in deps && deps.sessionSecret
        ? deps.sessionSecret
        : await resolveSessionSecret(sql);

    const existingRows = await sql`
      SELECT id
      FROM users
      WHERE lower(email) = ${email}
      LIMIT 1
    `;

    if (existingRows.length > 0) {
      res.status(409).json({ ok: false, error: 'account-exists' });
      return;
    }

    const rateCheck = await consumeRateLimit(sql, {
      key: ip,
      action: 'signup_ip_hour',
      maxCount: SIGNUP_MAX_PER_IP_PER_HOUR,
      windowMs: HOUR_MS,
      nowMs,
    });
    if (!rateCheck.allowed) {
      logSecurityEvent('rate_limit_blocked', {
        email,
        ip,
        action: 'signup',
      });
      res.status(429).json({
        ok: false,
        error: 'rate-limited',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
      return;
    }

    const passwordHash = await hashPassword(password);

    await sql`
      INSERT INTO users (
        name,
        email,
        role,
        provider,
        password_hash,
        email_verified,
        failed_login_attempts,
        login_locked_until
      )
      VALUES (
        ${name},
        ${email},
        ${role},
        'email',
        ${passwordHash},
        true,
        0,
        null
      )
    `;

    const session = signSessionToken(
      { email, name, role, provider: 'email' },
      sessionSecret,
      Math.floor(nowMs / 1000)
    );

    logSecurityEvent('signup', { email, ip });

    res.status(200).json({
      ok: true,
      user: {
        name,
        email,
        role,
        provider: 'email',
      },
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    // Handle unique-index race cleanly without leaking internal errors
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('unique') || msg.toLowerCase().includes('duplicate')) {
      res.status(409).json({ ok: false, error: 'account-exists' });
      return;
    }
    // eslint-disable-next-line no-console
    console.error('[auth/signup] error:', msg);
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleSignup(req, res);
}
