import {
  createSqlClient,
  enforceGetSecurity,
  ensureUsersSchema,
  extractBearerToken,
  getDatabaseUrl,
  normalizeRole,
  resolveSessionSecret,
  verifySessionToken,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

export async function handleSession(
  req: ApiRequest,
  res: ApiResponse,
  deps?: { sql?: SqlExecutor; sessionSecret?: string | null; nowMs?: () => number }
): Promise<void> {
  if (!enforceGetSecurity(req, res)) return;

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

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return;
  }

  try {
    await ensureUsersSchema(sql);
    const sessionSecret =
      deps && 'sessionSecret' in deps && deps.sessionSecret
        ? deps.sessionSecret
        : await resolveSessionSecret(sql);

    const nowSeconds = Math.floor((deps?.nowMs ?? Date.now)() / 1000);
    const payload = verifySessionToken(token, sessionSecret, nowSeconds);
    if (!payload) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }

    const rows = await sql`
      SELECT id, name, email, role, provider, email_verified
      FROM users
      WHERE lower(email) = ${payload.sub}
      LIMIT 1
    `;

    const user = rows[0] as
      | {
          id: number;
          name?: string | null;
          email: string;
          role?: string | null;
          provider?: string | null;
          email_verified?: boolean | null;
        }
      | undefined;

    if (!user || user.email_verified !== true) {
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }

    const email = user.email.trim().toLowerCase();
    const name = (user.name ?? '').trim() || payload.name || email.split('@')[0];

    res.status(200).json({
      ok: true,
      user: {
        name,
        email,
        role: normalizeRole(user.role),
        provider: payload.provider,
      },
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/session] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleSession(req, res);
}
