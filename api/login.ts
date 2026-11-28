import {
  createSqlClient,
  ensureUsersSchema,
  getDatabaseUrl,
  normalizeEmail,
  normalizeRole,
  parseJsonBody,
  verifyPassword,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

export async function handleLogin(
  req: ApiRequest,
  res: ApiResponse,
  deps?: { sql?: SqlExecutor }
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false });
    return;
  }

  let sql = deps?.sql;
  if (!sql) {
    const databaseUrl = getDatabaseUrl();
    if (!databaseUrl) {
      res.status(500).json({ ok: false });
      return;
    }
    sql = createSqlClient(databaseUrl);
  }

  const body = parseJsonBody(req.body);
  const email = body ? normalizeEmail(body.email) : null;
  const password = body && typeof body.password === 'string' ? body.password : '';

  if (!email || !password || password.length > 128) {
    res.status(401).json({ ok: false, error: 'invalid' });
    return;
  }

  try {
    await ensureUsersSchema(sql);

    const rows = await sql`
      SELECT name, email, role, password_hash, email_verified
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    const user = rows[0] as
      | {
          name?: string | null;
          email: string;
          role?: string | null;
          password_hash?: string | null;
          email_verified?: boolean | null;
        }
      | undefined;

    const validPassword = await verifyPassword(password, user?.password_hash);
    if (!user || !validPassword) {
      res.status(401).json({ ok: false, error: 'invalid' });
      return;
    }

    if (user.email_verified !== true) {
      res.status(403).json({ ok: false, error: 'not-verified' });
      return;
    }

    await sql`
      UPDATE users
      SET last_seen = now()
      WHERE email = ${email}
    `;

    res.status(200).json({
      ok: true,
      user: {
        name: (user.name ?? '').trim() || email.split('@')[0],
        email: user.email,
        role: normalizeRole(user.role),
      },
    });
  } catch {
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleLogin(req, res);
}
