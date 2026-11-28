import {
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  getClientIp,
  getDatabaseUrl,
  logSecurityEvent,
  normalizeRole,
  parseJsonBody,
  resolveSessionSecret,
  signSessionToken,
  verifyGoogleIdTokenServer,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleRegister(
  req: ApiRequest,
  res: ApiResponse,
  deps?: {
    sql?: SqlExecutor;
    sessionSecret?: string | null;
    fetchImpl?: FetchLike;
    expectedClientId?: string | null;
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
  if (!body || typeof body.credential !== 'string' || !body.credential.trim()) {
    res.status(401).json({ ok: false, error: 'invalid-google-token' });
    return;
  }

  const role = normalizeRole(body.role);
  const ip = getClientIp(req);
  const nowMs = (deps?.nowMs ?? Date.now)();

  const verifiedGoogle = await verifyGoogleIdTokenServer(body.credential, {
    fetchImpl: deps?.fetchImpl,
    ...(deps && 'expectedClientId' in deps ? { expectedClientId: deps.expectedClientId } : {}),
    nowSeconds: Math.floor(nowMs / 1000),
  });

  if (!verifiedGoogle) {
    logSecurityEvent('login_failed', { ip, reason: 'invalid-google-token' });
    res.status(401).json({ ok: false, error: 'invalid-google-token' });
    return;
  }

  try {
    await ensureUsersSchema(sql);
    const sessionSecret =
      deps && 'sessionSecret' in deps && deps.sessionSecret
        ? deps.sessionSecret
        : await resolveSessionSecret(sql);

    const existingRows = await sql`
      SELECT id, email, provider
      FROM users
      WHERE lower(email) = ${verifiedGoogle.email}
      LIMIT 1
    `;

    const existing = existingRows[0] as
      | { id: number; email: string; provider?: string | null }
      | undefined;

    if (existing) {
      // Preserve existing password_hash (if user also signed up with email/password) on the SAME single row
      await sql`
        UPDATE users
        SET
          name = ${verifiedGoogle.name},
          email = ${verifiedGoogle.email},
          role = ${role},
          email_verified = true,
          failed_login_attempts = 0,
          login_locked_until = null,
          last_seen = now()
        WHERE id = ${existing.id}
      `;
    } else {
      await sql`
        INSERT INTO users (name, email, role, provider, email_verified)
        VALUES (${verifiedGoogle.name}, ${verifiedGoogle.email}, ${role}, 'google', true)
      `;
    }

    const session = signSessionToken(
      {
        email: verifiedGoogle.email,
        name: verifiedGoogle.name,
        role,
        provider: 'google',
      },
      sessionSecret,
      Math.floor(nowMs / 1000)
    );

    logSecurityEvent('google_signin', { email: verifiedGoogle.email, ip });

    res.status(200).json({
      ok: true,
      user: {
        name: verifiedGoogle.name,
        email: verifiedGoogle.email,
        role,
        photo: verifiedGoogle.photo,
        provider: 'google',
      },
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/register] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleRegister(req, res);
}
