import {
  createSqlClient,
  ensureUsersSchema,
  generateOtpCode,
  getDatabaseUrl,
  getResendApiKey,
  normalizeEmail,
  OTP_TTL_MS,
  parseJsonBody,
  sendOtpEmail,
  sha256Hex,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

export async function handleResendOtp(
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
  const email = body ? normalizeEmail(body.email) : null;

  if (!email) {
    res.status(200).json({ ok: true });
    return;
  }

  try {
    await ensureUsersSchema(sql);

    const rows = await sql`
      SELECT email, email_verified
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    const user = rows[0] as { email: string; email_verified?: boolean | null } | undefined;

    if (user && user.email_verified !== true) {
      const plainCode = (deps?.generateOtp ?? generateOtpCode)();
      const otpHash = sha256Hex(plainCode);
      const otpExpires = new Date(Date.now() + OTP_TTL_MS).toISOString();

      await sql`
        UPDATE users
        SET
          otp_hash = ${otpHash},
          otp_expires = ${otpExpires},
          otp_attempts = 0
        WHERE email = ${email}
      `;

      const sent = await sendOtpEmail(resendApiKey, email, plainCode, deps?.fetchImpl);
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
  await handleResendOtp(req, res);
}
