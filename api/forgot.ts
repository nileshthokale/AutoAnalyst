import {
  createSqlClient,
  ensureUsersSchema,
  generateResetToken,
  getDatabaseUrl,
  getResendApiKey,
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
  }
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

  const resendApiKey =
    deps && 'resendApiKey' in deps ? deps.resendApiKey : getResendApiKey();
  if (!resendApiKey) {
    res.status(500).json({ ok: false });
    return;
  }

  const body = parseJsonBody(req.body);
  const email = body ? normalizeEmail(body.email) : null;

  if (!email) {
    res.status(200).json({ ok: true });
    return;
  }

  try {
    await ensureUsersSchema(sql);

    const rows = await sql`
      SELECT email, password_hash
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    const user = rows[0] as { email: string; password_hash?: string | null } | undefined;

    if (user && user.password_hash) {
      const plainToken = (deps?.generateToken ?? generateResetToken)();
      const tokenHash = sha256Hex(plainToken);
      const resetExpires = new Date(Date.now() + RESET_TTL_MS).toISOString();

      await sql`
        UPDATE users
        SET
          reset_token_hash = ${tokenHash},
          reset_expires = ${resetExpires}
        WHERE email = ${email}
      `;

      const sent = await sendPasswordResetEmail(resendApiKey, email, plainToken, deps?.fetchImpl);
      if (!sent) {
        res.status(500).json({ ok: false });
        return;
      }
    }

    res.status(200).json({ ok: true });
  } catch {
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleForgot(req, res);
}
