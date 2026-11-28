import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import process from 'node:process';

export interface ApiRequest {
  method?: string;
  body?: unknown;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export type SqlExecutor = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<Record<string, unknown>[]>;

export type AllowedRole = 'Student' | 'Data Analyst' | 'Business';

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const ALLOWED_ROLES = new Set<AllowedRole>(['Student', 'Data Analyst', 'Business']);
export const BCRYPT_COST = 10;
export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
export const RESEND_ENDPOINT = 'https://api.resend.com/emails';
export const RESEND_FROM = 'AutoAnalyst <onboarding@resend.dev>';
export const RESET_URL_BASE = 'https://autooanalyst.vercel.app/reset-password';

// Precomputed dummy bcrypt hash (cost 10) for constant-time login failure when account is missing
const DUMMY_PASSWORD_HASH =
  '$2a$10$CwTycUXWue0Thq9StjUM0uJ8g1rP0f0V4m2x5N9dQ3Y6hL7kR8W2S';

export function createSqlClient(databaseUrl: string): SqlExecutor {
  return neon(databaseUrl) as unknown as SqlExecutor;
}

export function getDatabaseUrl(): string | null {
  const value = process.env.DATABASE_URL?.trim();
  return value ? value : null;
}

export function getResendApiKey(): string | null {
  const value = process.env.RESEND_API_KEY?.trim();
  return value ? value : null;
}

export function parseJsonBody(rawBody: unknown): Record<string, unknown> | null {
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

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

export function normalizeRole(raw: unknown): AllowedRole {
  if (typeof raw === 'string') {
    const trimmed = raw.trim() as AllowedRole;
    if (ALLOWED_ROLES.has(trimmed)) return trimmed;
  }
  return 'Data Analyst';
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length || a.length === 0) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function generateResetToken(): string {
  return randomBytes(32).toString('hex');
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_COST);
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string | null | undefined
): Promise<boolean> {
  if (!passwordHash) {
    // Run dummy compare to keep response timing consistent
    await bcrypt.compare(plainPassword, DUMMY_PASSWORD_HASH).catch(() => false);
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
}

/**
 * Ensures the `users` table and all authentication columns exist, and marks
 * pre-existing Google rows as verified (`email_verified = true`).
 */
export async function ensureUsersSchema(sql: SqlExecutor): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id serial primary key,
      name text,
      email text unique,
      role text,
      provider text,
      first_seen timestamptz default now(),
      last_seen timestamptz default now(),
      password_hash text,
      email_verified boolean default false,
      otp_hash text,
      otp_expires timestamptz,
      otp_attempts int default 0,
      reset_token_hash text,
      reset_expires timestamptz
    )
  `;

  await sql`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS password_hash text,
      ADD COLUMN IF NOT EXISTS email_verified boolean default false,
      ADD COLUMN IF NOT EXISTS otp_hash text,
      ADD COLUMN IF NOT EXISTS otp_expires timestamptz,
      ADD COLUMN IF NOT EXISTS otp_attempts int default 0,
      ADD COLUMN IF NOT EXISTS reset_token_hash text,
      ADD COLUMN IF NOT EXISTS reset_expires timestamptz
  `;

  await sql`
    UPDATE users
    SET email_verified = true
    WHERE provider = 'google' AND COALESCE(email_verified, false) = false
  `;
}

export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  }
) => Promise<{ ok: boolean; status: number }>;

async function sendResendEmail(
  apiKey: string,
  payload: { to: string; subject: string; html: string; text: string },
  fetchImpl: FetchLike = fetch as unknown as FetchLike
): Promise<boolean> {
  const response = await fetchImpl(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
  });
  return response.ok;
}

export async function sendOtpEmail(
  apiKey: string,
  toEmail: string,
  plainCode: string,
  fetchImpl?: FetchLike
): Promise<boolean> {
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #111114; background: #ffffff;">
      <p style="font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: #6b6b73; margin: 0 0 12px;">AutoAnalyst</p>
      <h1 style="font-size: 24px; font-weight: 600; margin: 0 0 16px; color: #111114;">Your verification code</h1>
      <p style="font-size: 15px; line-height: 1.6; color: #3a3a42; margin: 0 0 24px;">
        Enter this 6-digit code in AutoAnalyst to verify your email address and sign in:
      </p>
      <div style="background: #f5f4f0; border: 1px solid #e4e2dc; border-radius: 14px; padding: 22px 20px; text-align: center; margin: 0 0 24px;">
        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 38px; font-weight: 700; letter-spacing: 0.24em; color: #111114;">${plainCode}</span>
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #5c5c66; margin: 0;">
        This code expires in 10 minutes. Never share it — AutoAnalyst will never ask for it anywhere else.
      </p>
    </div>
  `.trim();

  const text = [
    'Your AutoAnalyst verification code:',
    '',
    plainCode,
    '',
    'This code expires in 10 minutes. Never share it — AutoAnalyst will never ask for it anywhere else.',
  ].join('\n');

  return sendResendEmail(
    apiKey,
    {
      to: toEmail,
      subject: 'Your AutoAnalyst verification code',
      html,
      text,
    },
    fetchImpl
  );
}

export async function sendPasswordResetEmail(
  apiKey: string,
  toEmail: string,
  plainToken: string,
  fetchImpl?: FetchLike
): Promise<boolean> {
  const resetUrl = `${RESET_URL_BASE}?token=${encodeURIComponent(plainToken)}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #111114; background: #ffffff;">
      <p style="font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: #6b6b73; margin: 0 0 12px;">AutoAnalyst</p>
      <h1 style="font-size: 24px; font-weight: 600; margin: 0 0 16px; color: #111114;">Reset your password</h1>
      <p style="font-size: 15px; line-height: 1.6; color: #3a3a42; margin: 0 0 24px;">
        Click the button below to choose a new password for your AutoAnalyst account.
      </p>
      <div style="margin: 0 0 24px;">
        <a href="${resetUrl}" style="display: inline-block; background: #111114; color: #f7f3ea; text-decoration: none; font-size: 14px; font-weight: 600; padding: 14px 28px; border-radius: 999px;">
          Reset your password
        </a>
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #5c5c66; margin: 0 0 14px;">
        This link expires in 1 hour and works once. If you did not ask for this, ignore this email — your password will not change.
      </p>
      <p style="font-size: 12px; line-height: 1.5; color: #7a7a85; word-break: break-all; margin: 0;">
        If the button does not open, paste this link into your browser: ${resetUrl}
      </p>
    </div>
  `.trim();

  const text = [
    'Reset your AutoAnalyst password:',
    '',
    resetUrl,
    '',
    'This link expires in 1 hour and works once. If you did not ask for this, ignore this email — your password will not change.',
  ].join('\n');

  return sendResendEmail(
    apiKey,
    {
      to: toEmail,
      subject: 'Reset your AutoAnalyst password',
      html,
      text,
    },
    fetchImpl
  );
}
