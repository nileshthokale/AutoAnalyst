import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import process from 'node:process';

export interface ApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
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
export type AuthProvider = 'google' | 'email';

// Strict email format: rejects quotes, semicolons, whitespace, angle brackets, and SQL comments
export const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const DISALLOWED_EMAIL_CHARS = /['";`\\\s<>]/;

export const ALLOWED_ROLES = new Set<AllowedRole>(['Student', 'Data Analyst', 'Business']);
export const BCRYPT_COST = 10;
export const HOUR_MS = 60 * 60 * 1000;

export const SIGNUP_MAX_PER_IP_PER_HOUR = 20;
export const LOGIN_MAX_FAILED_ATTEMPTS = 5;
export const LOGIN_LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const LOGIN_IP_EMAIL_MAX_PER_15M = 20;

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export const GOOGLE_TOKENINFO_ENDPOINT = 'https://oauth2.googleapis.com/tokeninfo';
export const PRODUCTION_HOSTS = new Set(['autooanalyst.vercel.app']);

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

export function getSessionSecret(): string | null {
  const value = process.env.SESSION_SECRET?.trim();
  return value ? value : null;
}

/**
 * Resolves the HMAC signing secret from `process.env.SESSION_SECRET` when present,
 * or provisions/reads a cryptographically random 256-bit secret persisted server-side in Neon
 * so all serverless routes share the same signing key without any hardcoded fallback.
 */
export async function resolveSessionSecret(sql: SqlExecutor): Promise<string> {
  const envSecret = getSessionSecret();
  if (envSecret) return envSecret;

  await sql`
    CREATE TABLE IF NOT EXISTS auth_secrets (
      name text primary key,
      value text not null,
      created_at timestamptz default now()
    )
  `;

  const generated = randomBytes(32).toString('hex');
  await sql`
    INSERT INTO auth_secrets (name, value)
    VALUES ('session_secret', ${generated})
    ON CONFLICT (name) DO NOTHING
  `;

  const rows = await sql`
    SELECT value
    FROM auth_secrets
    WHERE name = 'session_secret'
    LIMIT 1
  `;

  const value = (rows[0] as { value?: string } | undefined)?.value?.trim();
  if (!value) {
    throw new Error('Could not resolve session signing secret');
  }
  return value;
}

export function getGoogleClientIdServer(): string | null {
  const value = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID)?.trim();
  return value ? value : null;
}

export function getHeader(req: ApiRequest, name: string): string | null {
  const headers = req.headers;
  if (!headers) return null;
  const target = name.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (Array.isArray(val)) return val[0]?.trim() || null;
      if (typeof val === 'string') return val.trim() || null;
    }
  }
  return null;
}

export function getClientIp(req: ApiRequest): string {
  const forwarded = getHeader(req, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first && first.length <= 64) return first;
  }
  const realIp = getHeader(req, 'x-real-ip');
  if (realIp && realIp.length <= 64) return realIp;
  const remote = req.socket?.remoteAddress?.trim();
  if (remote && remote.length <= 64) return remote;
  return 'unknown';
}

function normalizeHostPort(hostHeader: string): string {
  return hostHeader.split(',')[0].trim().toLowerCase();
}

function extractUrlHostPort(urlString: string): string | null {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.host.toLowerCase();
  } catch {
    return null;
  }
}

export function isSameSiteRequest(req: ApiRequest): boolean {
  const origin = getHeader(req, 'origin');
  const referer = getHeader(req, 'referer');
  const sourceHeader = origin || referer;
  if (!sourceHeader) return true; // Non-browser / direct server calls without Origin/Referer

  const sourceHost = extractUrlHostPort(sourceHeader);
  if (!sourceHost) return false;

  const allowedHosts = new Set<string>(PRODUCTION_HOSTS);
  const forwardedHost = getHeader(req, 'x-forwarded-host');
  const host = getHeader(req, 'host');
  if (forwardedHost) allowedHosts.add(normalizeHostPort(forwardedHost));
  if (host) allowedHosts.add(normalizeHostPort(host));

  return allowedHosts.has(sourceHost);
}

/**
 * Enforces POST method, JSON Content-Type (blocking cross-site form posts),
 * same-site Origin/Referer when present, and Cache-Control: no-store.
 */
export function enforcePostSecurity(req: ApiRequest, res: ApiResponse): boolean {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false });
    return false;
  }

  if (!isSameSiteRequest(req)) {
    logSecurityEvent('origin_rejected', { ip: getClientIp(req), method: 'POST' });
    res.status(403).json({ ok: false, error: 'forbidden-origin' });
    return false;
  }

  const contentType = getHeader(req, 'content-type');
  if (contentType !== null) {
    const mime = contentType.split(';')[0].trim().toLowerCase();
    if (mime !== 'application/json') {
      res.status(415).json({ ok: false, error: 'json-required' });
      return false;
    }
  } else if (req.headers && Object.keys(req.headers).length > 0) {
    // Reject real HTTP requests missing Content-Type: application/json
    res.status(415).json({ ok: false, error: 'json-required' });
    return false;
  }

  return true;
}

export function enforceGetSecurity(req: ApiRequest, res: ApiResponse): boolean {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ ok: false });
    return false;
  }

  if (!isSameSiteRequest(req)) {
    logSecurityEvent('origin_rejected', { ip: getClientIp(req), method: 'GET' });
    res.status(403).json({ ok: false, error: 'forbidden-origin' });
    return false;
  }

  return true;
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
  if (!email || email.length > 254) return null;
  if (DISALLOWED_EMAIL_CHARS.test(email)) return null;
  if (email.includes('--') || email.includes('..')) return null;
  if (!EMAIL_PATTERN.test(email)) return null;
  return email;
}

export function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Strip control characters and angle brackets, collapse repeated spaces
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 120) return null;
  return cleaned;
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

export interface SessionPayload {
  sub: string;
  name: string;
  role: AllowedRole;
  provider: AuthProvider;
  iat: number;
  exp: number;
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(segment: string): Buffer {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64');
}

export function signSessionToken(
  user: { email: string; name: string; role: AllowedRole; provider: AuthProvider },
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): { token: string; expiresAt: string } {
  const headerSegment = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = nowSeconds + SESSION_TTL_SECONDS;
  const payload: SessionPayload = {
    sub: user.email.trim().toLowerCase(),
    name: user.name.trim() || user.email.split('@')[0],
    role: normalizeRole(user.role),
    provider: user.provider === 'google' ? 'google' : 'email',
    iat: nowSeconds,
    exp,
  };
  const payloadSegment = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const signature = createHmac('sha256', secret).update(signingInput, 'utf8').digest();
  const signatureSegment = toBase64Url(signature);
  return {
    token: `${signingInput}.${signatureSegment}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): SessionPayload | null {
  if (typeof token !== 'string' || !secret) return null;
  const trimmed = token.trim();
  if (trimmed.length < 20 || trimmed.length > 2048) return null;

  const parts = trimmed.split('.');
  if (parts.length !== 3) return null;
  const [headerSeg, payloadSeg, sigSeg] = parts;
  if (!headerSeg || !payloadSeg || !sigSeg) return null;

  try {
    const header = JSON.parse(fromBase64Url(headerSeg).toString('utf8')) as {
      alg?: string;
      typ?: string;
    };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const signingInput = `${headerSeg}.${payloadSeg}`;
    const expectedSig = createHmac('sha256', secret).update(signingInput, 'utf8').digest();
    const providedSig = fromBase64Url(sigSeg);
    if (expectedSig.length !== providedSig.length || !timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }

    const payload = JSON.parse(fromBase64Url(payloadSeg).toString('utf8')) as Partial<SessionPayload>;
    const email = normalizeEmail(payload.sub);
    if (!email) return null;
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSeconds) {
      return null;
    }
    if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat)) {
      return null;
    }

    const provider: AuthProvider = payload.provider === 'google' ? 'google' : 'email';
    const name = sanitizeDisplayName(payload.name) ?? email.split('@')[0];

    return {
      sub: email,
      name,
      role: normalizeRole(payload.role),
      provider,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: ApiRequest): string | null {
  const auth = getHeader(req, 'authorization');
  if (!auth) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(auth);
  return match ? match[1] : null;
}

export type SecurityEventName =
  | 'signup'
  | 'login_failed'
  | 'account_locked'
  | 'login_succeeded'
  | 'google_signin'
  | 'rate_limit_blocked'
  | 'origin_rejected';

/**
 * Logs structured security events server-side without ever logging secrets,
 * passwords, API keys, session tokens, or raw PII.
 */
export function logSecurityEvent(
  event: SecurityEventName,
  meta: { email?: string; ip?: string; action?: string; reason?: string; method?: string } = {}
): void {
  const record: Record<string, string> = {
    event,
    ts: new Date().toISOString(),
  };
  if (meta.email) {
    record.accountRef = sha256Hex(meta.email.trim().toLowerCase()).slice(0, 12);
  }
  if (meta.ip) {
    record.ipRef = sha256Hex(meta.ip).slice(0, 12);
  }
  if (meta.action) record.action = meta.action;
  if (meta.reason) record.reason = meta.reason;
  if (meta.method) record.method = meta.method;

  // eslint-disable-next-line no-console
  console.info('[security]', JSON.stringify(record));
}

/**
 * Ensures `users` and `rate_limits` tables, all required security columns,
 * normalized emails, and the `UNIQUE INDEX` on `lower(email)` exist.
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
      email_verified boolean default true,
      failed_login_attempts int default 0,
      login_locked_until timestamptz
    )
  `;

  await sql`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS password_hash text,
      ADD COLUMN IF NOT EXISTS email_verified boolean default true,
      ADD COLUMN IF NOT EXISTS failed_login_attempts int default 0,
      ADD COLUMN IF NOT EXISTS login_locked_until timestamptz
  `;

  // Remove any case/whitespace duplicate rows safely before normalizing emails & creating unique lower(email) index
  await sql`
    DELETE FROM users a
    USING users b
    WHERE a.email IS NOT NULL
      AND b.email IS NOT NULL
      AND lower(btrim(a.email)) = lower(btrim(b.email))
      AND a.id <> b.id
      AND (
        (b.password_hash IS NOT NULL) > (a.password_hash IS NOT NULL)
        OR (
          (b.password_hash IS NOT NULL) = (a.password_hash IS NOT NULL)
          AND COALESCE(b.last_seen, b.first_seen) > COALESCE(a.last_seen, a.first_seen)
        )
        OR (
          (b.password_hash IS NOT NULL) = (a.password_hash IS NOT NULL)
          AND COALESCE(b.last_seen, b.first_seen) = COALESCE(a.last_seen, a.first_seen)
          AND b.id < a.id
        )
      )
  `;

  await sql`
    UPDATE users
    SET email = lower(btrim(email))
    WHERE email IS NOT NULL AND email <> lower(btrim(email))
  `;

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx
    ON users (lower(email))
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS rate_limits (
      id serial primary key,
      key text not null,
      action text not null,
      count int not null default 1,
      window_start timestamptz not null default now(),
      expires_at timestamptz not null,
      UNIQUE (key, action)
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS rate_limits_expires_idx
    ON rate_limits (expires_at)
  `;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  count: number;
  retryAfterSeconds: number;
}

/**
 * Checks a rate limit bucket without mutating it.
 */
export async function peekRateLimit(
  sql: SqlExecutor,
  params: { key: string; action: string; maxCount: number; nowMs?: number }
): Promise<RateLimitCheckResult> {
  const now = params.nowMs ?? Date.now();
  const rows = await sql`
    SELECT count, expires_at
    FROM rate_limits
    WHERE key = ${params.key} AND action = ${params.action}
    LIMIT 1
  `;

  const row = rows[0] as { count?: number; expires_at?: string | Date } | undefined;
  if (!row || !row.expires_at) {
    return { allowed: true, count: 0, retryAfterSeconds: 0 };
  }

  const expiresMs = new Date(row.expires_at).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= now) {
    return { allowed: true, count: 0, retryAfterSeconds: 0 };
  }

  const count = typeof row.count === 'number' ? row.count : 0;
  if (count >= params.maxCount) {
    return {
      allowed: false,
      count,
      retryAfterSeconds: Math.max(1, Math.ceil((expiresMs - now) / 1000)),
    };
  }

  return { allowed: true, count, retryAfterSeconds: 0 };
}

/**
 * Increments (or initializes/resets if expired) a rate limit bucket in `rate_limits`.
 */
export async function incrementRateLimit(
  sql: SqlExecutor,
  params: { key: string; action: string; windowMs: number; nowMs?: number }
): Promise<number> {
  const now = params.nowMs ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + params.windowMs).toISOString();

  const existingRows = await sql`
    SELECT count, expires_at
    FROM rate_limits
    WHERE key = ${params.key} AND action = ${params.action}
    LIMIT 1
  `;

  const row = existingRows[0] as { count?: number; expires_at?: string | Date } | undefined;
  const expiresMs = row?.expires_at ? new Date(row.expires_at).getTime() : NaN;

  if (!row || !Number.isFinite(expiresMs) || expiresMs <= now) {
    await sql`
      INSERT INTO rate_limits (key, action, count, window_start, expires_at)
      VALUES (${params.key}, ${params.action}, 1, ${nowIso}, ${expiresIso})
      ON CONFLICT (key, action) DO UPDATE
      SET
        count = 1,
        window_start = ${nowIso},
        expires_at = ${expiresIso}
    `;
    return 1;
  }

  const nextCount = (typeof row.count === 'number' ? row.count : 0) + 1;
  await sql`
    UPDATE rate_limits
    SET count = ${nextCount}
    WHERE key = ${params.key} AND action = ${params.action}
  `;
  return nextCount;
}

/**
 * Checks and consumes a single rate-limit bucket for serverless auth routes.
 */
export async function consumeRateLimit(
  sql: SqlExecutor,
  params: { key: string; action: string; maxCount: number; windowMs: number; nowMs?: number }
): Promise<RateLimitCheckResult> {
  const status = await peekRateLimit(sql, params);
  if (!status.allowed) return status;
  const nextCount = await incrementRateLimit(sql, params);
  return { allowed: true, count: nextCount, retryAfterSeconds: 0 };
}

export type FetchLike = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
) => Promise<{
  ok: boolean;
  status: number;
  json?: () => Promise<unknown>;
  text?: () => Promise<string>;
}>;

export interface VerifiedGoogleIdentity {
  email: string;
  name: string;
  photo?: string;
}

/**
 * Verifies a Google Identity Services ID token server-side via Google's tokeninfo endpoint.
 */
export async function verifyGoogleIdTokenServer(
  credential: string,
  options?: {
    expectedClientId?: string | null;
    fetchImpl?: FetchLike;
    nowSeconds?: number;
  }
): Promise<VerifiedGoogleIdentity | null> {
  if (typeof credential !== 'string') return null;
  const trimmed = credential.trim();
  if (!trimmed || trimmed.length > 4096 || trimmed.split('.').length !== 3) return null;

  const fetchImpl = options?.fetchImpl ?? (fetch as unknown as FetchLike);
  try {
    const url = `${GOOGLE_TOKENINFO_ENDPOINT}?id_token=${encodeURIComponent(trimmed)}`;
    const response = await fetchImpl(url, { method: 'GET' });
    if (!response.ok || typeof response.json !== 'function') return null;

    const info = (await response.json()) as Record<string, unknown>;
    if (!info || typeof info !== 'object') return null;

    const expectedClientId =
      options && 'expectedClientId' in options ? options.expectedClientId : getGoogleClientIdServer();
    if (expectedClientId && info.aud !== expectedClientId) {
      return null;
    }

    const emailVerified = info.email_verified === true || info.email_verified === 'true';
    if (!emailVerified) return null;

    const exp = typeof info.exp === 'string' ? Number(info.exp) : typeof info.exp === 'number' ? info.exp : NaN;
    const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (!Number.isFinite(exp) || exp <= nowSeconds) return null;

    const email = normalizeEmail(info.email);
    if (!email) return null;

    const name =
      sanitizeDisplayName(info.name) ??
      sanitizeDisplayName(info.given_name) ??
      email.split('@')[0];

    let photo: string | undefined;
    if (typeof info.picture === 'string') {
      try {
        const parsedPhoto = new URL(info.picture.trim());
        if (parsedPhoto.protocol === 'https:') {
          photo = parsedPhoto.toString();
        }
      } catch {
        // Ignore invalid photo URL
      }
    }

    return { email, name, photo };
  } catch {
    return null;
  }
}
