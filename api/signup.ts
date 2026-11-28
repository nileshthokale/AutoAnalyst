import {
  createSqlClient,
  ensureUsersSchema,
  generateOtpCode,
  getDatabaseUrl,
  getResendApiKey,
  hashPassword,
  normalizeEmail,
  normalizeRole,
  OTP_TTL_MS,
  parseJsonBody,
  sendOtpEmail,
  sha256Hex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleSignup(
  req: ApiRequest,
  res: ApiResponse,
  deps?: {
    sql?: SqlExecutor;
    resendApiKey?: string | null;
    fetchImpl?: FetchLike;
    generateOtp?: () => string;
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
  if (!body) {
    res.status(400).json({ ok: false, error: 'invalid-input' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const role = normalizeRole(body.role);

  if (!name || name.length > 120 || !email) {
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

  try {
    await ensureUsersSchema(sql);

    const existingRows = await sql`
      SELECT id, password_hash, email_verified
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    const existing = existingRows[0] as
      | { id: number; password_hash?: string | null; email_verified?: boolean | null }
      | undefined;

    if (existing && existing.password_hash && existing.email_verified === true) {
      res.status(409).json({ ok: false, error: 'account-exists' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const plainCode = (deps?.generateOtp ?? generateOtpCode)();
    const otpHash = sha256Hex(plainCode);
    const otpExpires = new Date(Date.now() + OTP_TTL_MS).toISOString();

    if (!existing) {
      await sql`
        INSERT INTO users (
          name,
          email,
          role,
          provider,
          password_hash,
          email_verified,
          otp_hash,
          otp_expires,
          otp_attempts
        )
        VALUES (
          ${name},
          ${email},
          ${role},
          'email',
          ${passwordHash},
          false,
          ${otpHash},
          ${otpExpires},
          0
        )
      `;
    } else {
      await sql`
        UPDATE users
        SET
          name = ${name},
          role = ${role},
          provider = 'email',
          password_hash = ${passwordHash},
          email_verified = false,
          otp_hash = ${otpHash},
          otp_expires = ${otpExpires},
          otp_attempts = 0,
          last_seen = now()
        WHERE email = ${email}
      `;
    }

    const sent = await sendOtpEmail(resendApiKey, email, plainCode, deps?.fetchImpl);
    if (!sent) {
      res.status(500).json({ ok: false });
      return;
    }

    res.status(200).json({ ok: true, pendingVerification: true });
  } catch {
    res.status(500).json({ ok: false });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleSignup(req, res);
}
