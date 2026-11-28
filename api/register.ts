import {
  createSqlClient,
  ensureUsersSchema,
  getDatabaseUrl,
  normalizeEmail,
  normalizeRole,
  parseJsonBody,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

interface RegisterPayload {
  name: string;
  email: string;
  role: string;
  provider: 'google' | 'form';
}

function validatePayload(rawBody: unknown): RegisterPayload | null {
  const body = parseJsonBody(rawBody);
  if (!body) return null;

  const rawName = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const role = normalizeRole(body.role);
  const rawProvider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';

  if (!rawName || rawName.length > 120) return null;
  if (!email) return null;

  const provider: 'google' | 'form' = rawProvider === 'google' ? 'google' : 'form';

  return {
    name: rawName,
    email,
    role,
    provider,
  };
}

export async function handleRegister(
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

  const payload = validatePayload(req.body);
  if (!payload) {
    res.status(400).json({ ok: false });
    return;
  }

  try {
    await ensureUsersSchema(sql);

    await sql`
      INSERT INTO users (name, email, role, provider, email_verified)
      VALUES (${payload.name}, ${payload.email}, ${payload.role}, ${payload.provider}, true)
      ON CONFLICT (email) DO UPDATE
      SET
        name = EXCLUDED.name,
        role = EXCLUDED.role,
        provider = EXCLUDED.provider,
        email_verified = true,
        last_seen = now()
    `;

    res.status(200).json({ ok: true });
  } catch {
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleRegister(req, res);
}
