import { neon } from '@neondatabase/serverless';
import process from 'node:process';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface RegisterPayload {
  name: string;
  email: string;
  role: string;
  provider: 'google' | 'form';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  if (typeof rawBody === 'string') {
    const trimmed = rawBody.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

function validatePayload(rawBody: unknown): RegisterPayload | null {
  const body = parseBody(rawBody);
  if (!body) return null;

  const rawName = typeof body.name === 'string' ? body.name.trim() : '';
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const rawRole = typeof body.role === 'string' ? body.role.trim() : '';
  const rawProvider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';

  if (!rawName || rawName.length > 120) return null;
  if (!rawEmail || rawEmail.length > 254 || !EMAIL_PATTERN.test(rawEmail)) return null;

  const role = rawRole && rawRole.length <= 64 ? rawRole : 'Data Analyst';
  const provider: 'google' | 'form' = rawProvider === 'google' ? 'google' : 'form';

  return {
    name: rawName,
    email: rawEmail,
    role,
    provider,
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false });
    return;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    res.status(500).json({ ok: false });
    return;
  }

  const payload = validatePayload(req.body);
  if (!payload) {
    res.status(400).json({ ok: false });
    return;
  }

  try {
    const sql = neon(databaseUrl);

    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id serial primary key,
        name text,
        email text unique,
        role text,
        provider text,
        first_seen timestamptz default now(),
        last_seen timestamptz default now()
      )
    `;

    await sql`
      INSERT INTO users (name, email, role, provider)
      VALUES (${payload.name}, ${payload.email}, ${payload.role}, ${payload.provider})
      ON CONFLICT (email) DO UPDATE
      SET
        name = EXCLUDED.name,
        role = EXCLUDED.role,
        provider = EXCLUDED.provider,
        last_seen = now()
    `;

    res.status(200).json({ ok: true });
  } catch {
    res.status(500).json({ ok: false });
  }
}
