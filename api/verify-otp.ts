import {
  createSqlClient,
  ensureUsersSchema,
  getDatabaseUrl,
  normalizeEmail,
  normalizeRole,
  OTP_MAX_ATTEMPTS,
  parseJsonBody,
  sha256Hex,
  timingSafeEqualHex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, SqlExecutor } from './_lib/auth.js';

export async function handleVerifyOtp(
  req: ApiRequest,
  res: ApiResponse,
  deps?: { sql?: SqlExecutor; nowMs?: () => number }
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
  if (!body) {
    res.status(400).json({ ok: false, error: 'invalid-or-expired' });
    return;
  }

  const email = normalizeEmail(body.email);
  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';

  if (!email || !/^\d{6}$/.test(rawCode)) {
    res.status(400).json({ ok: false, error: 'invalid-or-expired' });
    return;
  }

  try {
    await ensureUsersSchema(sql);

    const rows = await sql`
      SELECT name, email, role, otp_hash, otp_expires, otp_attempts
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    const user = rows[0] as
      | {
          name?: string | null;
          email: string;
          role?: string | null;
          otp_hash?: string | null;
          otp_expires?: string | Date | null;
          otp_attempts?: number | null;
        }
      | undefined;

    const now = (deps?.nowMs ?? Date.now)();
    const attempts = typeof user?.otp_attempts === 'number' ? user.otp_attempts : 0;
    const expiresMs = user?.otp_expires ? new Date(user.otp_expires).getTime() : NaN;

    if (
      !user ||
      !user.otp_hash ||
      !Number.isFinite(expiresMs) ||
      expiresMs <= now ||
      attempts >= OTP_MAX_ATTEMPTS
    ) {
      res.status(400).json({ ok: false, error: 'invalid-or-expired' });
      return;
    }

    const candidateHash = sha256Hex(rawCode);
    const matches = timingSafeEqualHex(candidateHash, user.otp_hash);

    if (!matches) {
      const nextAttempts = attempts + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await sql`
          UPDATE users
          SET otp_hash = null, otp_expires = null, otp_attempts = 0
          WHERE email = ${email}
        `;
        res.status(400).json({ ok: false, error: 'invalid-or-expired' });
        return;
      }

      await sql`
        UPDATE users
        SET otp_attempts = ${nextAttempts}
        WHERE email = ${email}
      `;
      res.status(401).json({ ok: false, error: 'wrong-code' });
      return;
    }

    await sql`
      UPDATE users
      SET
        email_verified = true,
        otp_hash = null,
        otp_expires = null,
        otp_attempts = 0,
        last_seen = now()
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
  await handleVerifyOtp(req, res);
}
