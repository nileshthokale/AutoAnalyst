import {
  createSqlClient,
  enforcePostSecurity,
  ensureUsersSchema,
  getClientIp,
  getDatabaseUrl,
  hashPassword,
  isValidResetToken,
  logSecurityEvent,
  parseJsonBody,
  sha256Hex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

export async function handleReset(
  req: ApiRequest,
  res: ApiResponse,
  deps?: { sql?: SqlExecutor; nowMs?: () => number }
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

  const body = parseJsonBody(req.body);
  const rawToken = body && typeof body.token === 'string' ? body.token.trim() : '';
  const password = body && typeof body.password === 'string' ? body.password : '';

  if (!isValidResetToken(rawToken) || password.length < 8 || password.length > 128) {
    res.status(400).json({ ok: false, error: 'invalid-or-expired' });
    return;
  }

  const ip = getClientIp(req);

  try {
    await ensureUsersSchema(sql);

    const tokenHash = sha256Hex(rawToken);
    const nowMs = (deps?.nowMs ?? Date.now)();

    const rows = await sql`
      SELECT id, email, reset_expires
      FROM users
      WHERE reset_token_hash = ${tokenHash}
      LIMIT 1
    `;

    const user = rows[0] as
      | { id: number; email?: string | null; reset_expires?: string | Date | null }
      | undefined;

    const expiresMs = user?.reset_expires ? new Date(user.reset_expires).getTime() : NaN;

    if (!user || !Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      res.status(400).json({ ok: false, error: 'invalid-or-expired' });
      return;
    }

    const newPasswordHash = await hashPassword(password);

    const updated = await sql`
      UPDATE users
      SET
        password_hash = ${newPasswordHash},
        reset_token_hash = null,
        reset_expires = null,
        failed_login_attempts = 0,
        login_locked_until = null,
        last_seen = now()
      WHERE id = ${user.id} AND reset_token_hash = ${tokenHash}
      RETURNING id
    `;

    if (updated.length === 0) {
      res.status(400).json({ ok: false, error: 'invalid-or-expired' });
      return;
    }

    logSecurityEvent('password_reset_completed', {
      email: user.email ?? undefined,
      ip,
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[auth/reset] error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleReset(req, res);
}
