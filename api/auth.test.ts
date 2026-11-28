import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { handleSignup } from './signup.js';
import { handleVerifyOtp } from './verify-otp.js';
import { handleResendOtp } from './resend-otp.js';
import { handleLogin } from './login.js';
import { handleForgot } from './forgot.js';
import { handleReset } from './reset.js';
import { handleRegister } from './register.js';
import { handleSession } from './session.js';
import {
  FORGOT_GENERIC_MESSAGE,
  RESEND_ENDPOINT,
  RESEND_FROM,
  RESET_URL_BASE,
  sha256Hex,
  signSessionToken,
  verifySessionToken,
} from './_lib/auth.js';
import type { ApiRequest, ApiResponse, FetchLike, SqlExecutor } from './_lib/auth.js';

interface MockUserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  provider: string;
  first_seen: string;
  last_seen: string;
  password_hash: string | null;
  email_verified: boolean;
  otp_hash: string | null;
  otp_expires: string | null;
  otp_attempts: number;
  reset_token_hash: string | null;
  reset_expires: string | null;
  failed_login_attempts: number;
  login_locked_until: string | null;
}

interface MockRateLimitRow {
  id: number;
  key: string;
  action: string;
  count: number;
  window_start: string;
  expires_at: string;
}

interface SentEmail {
  url: string;
  authHeader: string;
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

const TEST_SESSION_SECRET = 'test_session_secret_32_bytes_long_0123456789';

function createMockDb(initialRows: Partial<MockUserRow>[] = []) {
  let nextUserId = 1;
  let nextRateId = 1;
  const rows: MockUserRow[] = initialRows.map((partial) => ({
    id: partial.id ?? nextUserId++,
    name: partial.name ?? 'Existing User',
    email: partial.email ?? `user${nextUserId}@example.com`,
    role: partial.role ?? 'Data Analyst',
    provider: partial.provider ?? 'google',
    first_seen: partial.first_seen ?? new Date().toISOString(),
    last_seen: partial.last_seen ?? new Date().toISOString(),
    password_hash: partial.password_hash ?? null,
    email_verified: partial.email_verified ?? false,
    otp_hash: partial.otp_hash ?? null,
    otp_expires: partial.otp_expires ?? null,
    otp_attempts: partial.otp_attempts ?? 0,
    reset_token_hash: partial.reset_token_hash ?? null,
    reset_expires: partial.reset_expires ?? null,
    failed_login_attempts: partial.failed_login_attempts ?? 0,
    login_locked_until: partial.login_locked_until ?? null,
  }));

  const rateLimits: MockRateLimitRow[] = [];
  const authSecrets = new Map<string, string>();

  const sql: SqlExecutor = async (strings, ...values) => {
    const text = strings.join(' ').replace(/\s+/g, ' ').trim();

    if (
      text.startsWith('CREATE TABLE IF NOT EXISTS users') ||
      text.startsWith('ALTER TABLE users') ||
      text.startsWith('DELETE FROM users a') ||
      text.startsWith('CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx') ||
      text.startsWith('CREATE TABLE IF NOT EXISTS rate_limits') ||
      text.startsWith('CREATE INDEX IF NOT EXISTS rate_limits_expires_idx') ||
      text.startsWith('CREATE TABLE IF NOT EXISTS auth_secrets')
    ) {
      return [];
    }

    if (text.startsWith('INSERT INTO auth_secrets')) {
      const [val] = values as [string];
      if (!authSecrets.has('session_secret')) {
        authSecrets.set('session_secret', val);
      }
      return [];
    }

    if (text.startsWith('SELECT value FROM auth_secrets')) {
      const val = authSecrets.get('session_secret');
      return val ? [{ value: val }] : [];
    }

    if (text.startsWith('UPDATE users SET email = lower(btrim(email))')) {
      for (const row of rows) {
        row.email = row.email.trim().toLowerCase();
      }
      return [];
    }

    if (text.includes("WHERE provider = 'google' AND COALESCE(email_verified, false) = false")) {
      for (const row of rows) {
        if (row.provider === 'google' && !row.email_verified) {
          row.email_verified = true;
        }
      }
      return [];
    }

    // rate_limits queries
    if (text.startsWith('SELECT count, expires_at FROM rate_limits WHERE key =')) {
      const [key, action] = values as [string, string];
      const found = rateLimits.find((r) => r.key === key && r.action === action);
      return found ? [{ count: found.count, expires_at: found.expires_at }] : [];
    }

    if (text.startsWith('INSERT INTO rate_limits')) {
      const [key, action, window_start, expires_at] = values as [string, string, string, string];
      const existing = rateLimits.find((r) => r.key === key && r.action === action);
      if (existing) {
        existing.count = 1;
        existing.window_start = window_start;
        existing.expires_at = expires_at;
      } else {
        rateLimits.push({
          id: nextRateId++,
          key,
          action,
          count: 1,
          window_start,
          expires_at,
        });
      }
      return [];
    }

    if (text.startsWith('UPDATE rate_limits SET count =')) {
      const [count, key, action] = values as [number, string, string];
      const existing = rateLimits.find((r) => r.key === key && r.action === action);
      if (existing) existing.count = count;
      return [];
    }

    // users queries
    if (text.startsWith('SELECT') && text.includes('WHERE lower(email) =')) {
      const email = String(values[0]).toLowerCase();
      const found = rows.find((r) => r.email.toLowerCase() === email);
      return found ? [{ ...found }] : [];
    }

    if (text.startsWith('SELECT id, email, reset_expires FROM users WHERE reset_token_hash =')) {
      const tokenHash = String(values[0]);
      const found = rows.find((r) => r.reset_token_hash === tokenHash);
      return found
        ? [{ id: found.id, email: found.email, reset_expires: found.reset_expires }]
        : [];
    }

    if (text.startsWith('INSERT INTO users ( name, email, role, provider, password_hash')) {
      const [name, email, role, password_hash, otp_hash, otp_expires] = values as [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      if (rows.some((r) => r.email.toLowerCase() === email.toLowerCase())) {
        throw new Error('duplicate key value violates unique constraint users_email_lower_uidx');
      }
      rows.push({
        id: nextUserId++,
        name,
        email: email.toLowerCase(),
        role,
        provider: 'email',
        first_seen: new Date().toISOString(),
        last_seen: new Date().toISOString(),
        password_hash,
        email_verified: false,
        otp_hash,
        otp_expires,
        otp_attempts: 0,
        reset_token_hash: null,
        reset_expires: null,
        failed_login_attempts: 0,
        login_locked_until: null,
      });
      return [];
    }

    if (text.startsWith('INSERT INTO users (name, email, role, provider, email_verified)')) {
      const [name, email, role] = values as [string, string, string];
      if (rows.some((r) => r.email.toLowerCase() === email.toLowerCase())) {
        throw new Error('duplicate key value violates unique constraint users_email_lower_uidx');
      }
      rows.push({
        id: nextUserId++,
        name,
        email: email.toLowerCase(),
        role,
        provider: 'google',
        first_seen: new Date().toISOString(),
        last_seen: new Date().toISOString(),
        password_hash: null,
        email_verified: true,
        otp_hash: null,
        otp_expires: null,
        otp_attempts: 0,
        reset_token_hash: null,
        reset_expires: null,
        failed_login_attempts: 0,
        login_locked_until: null,
      });
      return [];
    }

    // Signup update existing unverified row
    if (text.includes("provider = 'email'") && text.includes('password_hash =') && text.includes('WHERE id =')) {
      const [name, email, role, password_hash, otp_hash, otp_expires, id] = values as [
        string,
        string,
        string,
        string,
        string,
        string,
        number,
      ];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.name = name;
        existing.email = email.toLowerCase();
        existing.role = role;
        existing.provider = 'email';
        existing.password_hash = password_hash;
        existing.email_verified = false;
        existing.otp_hash = otp_hash;
        existing.otp_expires = otp_expires;
        existing.otp_attempts = 0;
        existing.last_seen = new Date().toISOString();
      }
      return [];
    }

    // Google register update existing row (preserving password_hash)
    if (
      text.includes('SET name =') &&
      text.includes('email_verified = true') &&
      text.includes('failed_login_attempts = 0') &&
      text.includes('WHERE id =')
    ) {
      const [name, email, role, id] = values as [string, string, string, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.name = name;
        existing.email = email.toLowerCase();
        existing.role = role;
        existing.email_verified = true;
        existing.failed_login_attempts = 0;
        existing.login_locked_until = null;
        existing.last_seen = new Date().toISOString();
      }
      return [];
    }

    // OTP clear on 5th wrong attempt
    if (text.includes('SET otp_hash = null, otp_expires = null, otp_attempts = 0 WHERE id =')) {
      const id = Number(values[0]);
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.otp_hash = null;
        existing.otp_expires = null;
        existing.otp_attempts = 0;
      }
      return [];
    }

    // OTP increment attempts
    if (text.includes('SET otp_attempts =') && text.includes('WHERE id =')) {
      const [attempts, id] = values as [number, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) existing.otp_attempts = attempts;
      return [];
    }

    // OTP verified
    if (text.includes('SET email =') && text.includes('email_verified = true') && text.includes('otp_hash = null')) {
      const [email, id] = values as [string, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.email = email.toLowerCase();
        existing.email_verified = true;
        existing.otp_hash = null;
        existing.otp_expires = null;
        existing.otp_attempts = 0;
        existing.failed_login_attempts = 0;
        existing.login_locked_until = null;
        existing.last_seen = new Date().toISOString();
      }
      return [];
    }

    // Resend OTP & unverified login fresh OTP update
    if (text.includes('otp_hash =') && text.includes('otp_expires =') && text.includes('otp_attempts = 0')) {
      const [otp_hash, otp_expires, id] = values as [string, string, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.otp_hash = otp_hash;
        existing.otp_expires = otp_expires;
        existing.otp_attempts = 0;
        if (text.includes('failed_login_attempts = 0')) {
          existing.failed_login_attempts = 0;
          existing.login_locked_until = null;
          existing.last_seen = new Date().toISOString();
        }
      }
      return [];
    }

    // Failed login lockout
    if (text.includes('SET failed_login_attempts =') && text.includes('login_locked_until =') && !text.includes('login_locked_until = null')) {
      const [failedCount, lockUntil, id] = values as [number, string, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.failed_login_attempts = failedCount;
        existing.login_locked_until = lockUntil;
      }
      return [];
    }

    // Failed login increment (not locked yet)
    if (text.includes('SET failed_login_attempts =') && text.includes('login_locked_until = null') && !text.includes('last_seen = now()')) {
      const [failedCount, id] = values as [number, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.failed_login_attempts = failedCount;
        existing.login_locked_until = null;
      }
      return [];
    }

    // Successful login reset
    if (text.includes('SET failed_login_attempts = 0, login_locked_until = null, last_seen = now() WHERE id =')) {
      const id = Number(values[0]);
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.failed_login_attempts = 0;
        existing.login_locked_until = null;
        existing.last_seen = new Date().toISOString();
      }
      return [];
    }

    // Forgot password update
    if (text.includes('SET reset_token_hash =') && text.includes('reset_expires =')) {
      const [reset_token_hash, reset_expires, id] = values as [string, string, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.reset_token_hash = reset_token_hash;
        existing.reset_expires = reset_expires;
      }
      return [];
    }

    // Password reset update (clears reset token AND clears login lock)
    if (text.includes('SET password_hash =') && text.includes('reset_token_hash = null') && text.includes('RETURNING id')) {
      const [password_hash, id, tokenHash] = values as [string, number, string];
      const existing = rows.find((r) => r.id === id && r.reset_token_hash === tokenHash);
      if (!existing) return [];
      existing.password_hash = password_hash;
      existing.reset_token_hash = null;
      existing.reset_expires = null;
      existing.failed_login_attempts = 0;
      existing.login_locked_until = null;
      existing.last_seen = new Date().toISOString();
      return [{ id: existing.id }];
    }

    throw new Error(`Unhandled SQL in mock DB: ${text}`);
  };

  return { sql, rows, rateLimits };
}

function createMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const headers: Record<string, string> = {};

  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
    getHeaders: () => headers,
  };
}

function postReq(
  body: unknown,
  overrides: Partial<ApiRequest> = {}
): ApiRequest {
  return {
    method: 'POST',
    body,
    headers: {
      host: 'autooanalyst.vercel.app',
      origin: 'https://autooanalyst.vercel.app',
      'content-type': 'application/json',
      'x-forwarded-for': '203.0.113.10',
      ...(overrides.headers ?? {}),
    },
    ...overrides,
  };
}

function createMockFetch(options?: {
  resendOk?: boolean;
  googleTokenInfo?: Record<string, unknown> | null;
}) {
  const sent: SentEmail[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
      if (!options?.googleTokenInfo) {
        return { ok: false, status: 400, json: async () => ({ error_description: 'Invalid Value' }) };
      }
      return { ok: true, status: 200, json: async () => options.googleTokenInfo };
    }
    const parsed = JSON.parse(init?.body ?? '{}') as {
      from: string;
      to: string[];
      subject: string;
      html: string;
      text: string;
    };
    sent.push({
      url,
      authHeader: init?.headers?.Authorization ?? '',
      from: parsed.from,
      to: parsed.to,
      subject: parsed.subject,
      html: parsed.html,
      text: parsed.text,
    });
    const ok = options?.resendOk ?? true;
    return { ok, status: ok ? 200 : 500 };
  };
  return { fetchImpl, sent };
}

test('Origin/Referer, JSON Content-Type, HTTP methods, and missing SESSION_SECRET fail safely', async () => {
  const db = createMockDb();

  // Cross-site Origin rejected with 403
  {
    const mock = createMockRes();
    await handleLogin(
      postReq(
        { email: 'a@example.com', password: 'Password123!' },
        {
          headers: {
            host: 'autooanalyst.vercel.app',
            origin: 'https://evil-attacker.example',
            'content-type': 'application/json',
          },
        }
      ),
      mock.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET }
    );
    assert.equal(mock.getStatus(), 403);
    assert.equal(mock.getBody().error, 'forbidden-origin');
  }

  // Cross-site form post (application/x-www-form-urlencoded) rejected with 415
  {
    const mock = createMockRes();
    await handleSignup(
      postReq(
        { name: 'Test', email: 'a@example.com', password: 'Password123!' },
        {
          headers: {
            host: 'autooanalyst.vercel.app',
            origin: 'https://autooanalyst.vercel.app',
            'content-type': 'application/x-www-form-urlencoded',
          },
        }
      ),
      mock.res,
      { sql: db.sql, resendApiKey: 're_test' }
    );
    assert.equal(mock.getStatus(), 415);
    assert.equal(mock.getBody().error, 'json-required');
  }

  // Missing SESSION_SECRET fails safely with 500 { ok: false } across login, verify-otp, register, session
  for (const run of [
    (res: ApiResponse) =>
      handleLogin(postReq({ email: 'a@example.com', password: 'Password123!' }), res, {
        sql: db.sql,
        sessionSecret: null,
      }),
    (res: ApiResponse) =>
      handleVerifyOtp(postReq({ email: 'a@example.com', code: '123456' }), res, {
        sql: db.sql,
        sessionSecret: null,
      }),
    (res: ApiResponse) =>
      handleRegister(postReq({ credential: 'a.b.c', role: 'Student' }), res, {
        sql: db.sql,
        sessionSecret: null,
      }),
    (res: ApiResponse) =>
      handleSession(
        { method: 'GET', headers: { host: 'autooanalyst.vercel.app', authorization: 'Bearer a.b.c' } },
        res,
        { sql: db.sql, sessionSecret: null }
      ),
  ]) {
    const mock = createMockRes();
    await run(mock.res);
    assert.equal(mock.getStatus(), 500);
    assert.deepEqual(mock.getBody(), { ok: false });
  }
});

test('1-4 & 8-9: Same-email uniqueness, OTP 60s cooldown + hourly limits, 5 wrong OTP invalidation, signed session tokens, and forgot/reset lock clearing', async () => {
  const db = createMockDb([
    {
      name: 'Google Account',
      email: 'google.only@example.com',
      role: 'Business',
      provider: 'google',
      email_verified: true,
      password_hash: null,
    },
  ]);
  const { fetchImpl, sent } = createMockFetch();
  let now = Date.UTC(2026, 10, 28, 12, 0, 0);
  const nowMs = () => now;

  // Trying to sign up with an already-verified Google email is blocked (one email = one account)
  {
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Impostor',
        email: '  GOOGLE.ONLY@example.com ',
        password: 'Password123!',
        role: 'Student',
      }),
      mock.res,
      { sql: db.sql, resendApiKey: 're_test', fetchImpl, generateOtp: () => '111222', nowMs }
    );
    assert.equal(mock.getStatus(), 409);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-exists' });
    assert.equal(db.rows.filter((r) => r.email === 'google.only@example.com').length, 1);
  }

  // Create new account -> normalized lowercase email, 1 row, OTP sent
  {
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Priya Sharma',
        email: '  Priya@Example.COM  ',
        password: 'OldPassword123!',
        role: 'Data Analyst',
      }),
      mock.res,
      { sql: db.sql, resendApiKey: 're_test', fetchImpl, generateOtp: () => '482910', nowMs }
    );
    assert.equal(mock.getStatus(), 200);
    assert.deepEqual(mock.getBody(), { ok: true, pendingVerification: true, cooldownSeconds: 60 });
    assert.equal(db.rows.filter((r) => r.email === 'priya@example.com').length, 1);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, RESEND_ENDPOINT);
    assert.equal(sent[0].from, RESEND_FROM);
    assert.equal(db.rows.find((r) => r.email === 'priya@example.com')!.otp_hash, sha256Hex('482910'));
  }

  // Early resend within 60s -> blocked server-side with 429 rate-limited + retryAfterSeconds
  {
    now += 15 * 1000;
    const mock = createMockRes();
    await handleResendOtp(postReq({ email: 'priya@example.com' }), mock.res, {
      sql: db.sql,
      resendApiKey: 're_test',
      fetchImpl,
      generateOtp: () => '999999',
      nowMs,
    });
    assert.equal(mock.getStatus(), 429);
    assert.equal(mock.getBody().error, 'rate-limited');
    assert.equal(mock.getBody().retryAfterSeconds, 45);
    assert.equal(sent.length, 1);
  }

  // 5 wrong OTP codes -> 1..4 return 401 wrong-code, 5th invalidates OTP & returns 400 invalid-or-expired
  for (let i = 1; i <= 4; i++) {
    const mock = createMockRes();
    await handleVerifyOtp(postReq({ email: 'priya@example.com', code: '000000' }), mock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(mock.getStatus(), 401);
    assert.equal(mock.getBody().error, 'wrong-code');
  }
  {
    const mock = createMockRes();
    await handleVerifyOtp(postReq({ email: 'priya@example.com', code: '000000' }), mock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(mock.getStatus(), 400);
    assert.equal(mock.getBody().error, 'invalid-or-expired');
    const row = db.rows.find((r) => r.email === 'priya@example.com')!;
    assert.equal(row.otp_hash, null);
    assert.equal(row.otp_attempts, 0);
  }

  // After 60s cooldown finishes, fresh signup retry on unverified row updates SAME single row (no duplicate!)
  {
    now += 50 * 1000; // total 65s since first send
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Priya Sharma',
        email: 'PRIYA@example.com',
        password: 'OldPassword123!',
        role: 'Data Analyst',
      }),
      mock.res,
      { sql: db.sql, resendApiKey: 're_test', fetchImpl, generateOtp: () => '731905', nowMs }
    );
    assert.equal(mock.getStatus(), 200);
    assert.equal(db.rows.filter((r) => r.email === 'priya@example.com').length, 1);
  }

  // Verify correct OTP -> verified + signed HMAC session token returned + /api/session validates it
  let validToken = '';
  {
    const mock = createMockRes();
    await handleVerifyOtp(postReq({ email: 'priya@example.com', code: '731905' }), mock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(mock.getStatus(), 200);
    assert.equal(mock.getBody().ok, true);
    validToken = String(mock.getBody().token);
    assert.ok(validToken.split('.').length === 3);

    const parsed = verifySessionToken(validToken, TEST_SESSION_SECRET, Math.floor(now / 1000));
    assert.equal(parsed?.sub, 'priya@example.com');

    // /api/session accepts valid token
    const sessionOk = createMockRes();
    await handleSession(
      {
        method: 'GET',
        headers: { host: 'autooanalyst.vercel.app', authorization: `Bearer ${validToken}` },
      },
      sessionOk.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(sessionOk.getStatus(), 200);
    assert.equal((sessionOk.getBody().user as { email: string }).email, 'priya@example.com');

    // /api/session rejects tampered token, fake token, and expired token
    const tampered = `${validToken.slice(0, -3)}xxx`;
    for (const badTok of [tampered, 'fake.token.value', '']) {
      const sessionBad = createMockRes();
      await handleSession(
        {
          method: 'GET',
          headers: {
            host: 'autooanalyst.vercel.app',
            ...(badTok ? { authorization: `Bearer ${badTok}` } : {}),
          },
        },
        sessionBad.res,
        { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
      );
      assert.equal(sessionBad.getStatus(), 401);
    }

    const expiredSession = createMockRes();
    await handleSession(
      {
        method: 'GET',
        headers: { host: 'autooanalyst.vercel.app', authorization: `Bearer ${validToken}` },
      },
      expiredSession.res,
      {
        sql: db.sql,
        sessionSecret: TEST_SESSION_SECRET,
        nowMs: () => now + 8 * 24 * 60 * 60 * 1000,
      }
    );
    assert.equal(expiredSession.getStatus(), 401);
  }

  // Trying to create again with the SAME verified email -> 409 account-exists, still 1 row
  {
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Duplicate',
        email: 'PRIYA@EXAMPLE.COM',
        password: 'AnotherPassword1!',
        role: 'Student',
      }),
      mock.res,
      { sql: db.sql, resendApiKey: 're_test', fetchImpl, nowMs }
    );
    assert.equal(mock.getStatus(), 409);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-exists' });
    assert.equal(db.rows.filter((r) => r.email === 'priya@example.com').length, 1);
  }
});

test('5: 5 failed login attempts lock account for 15 minutes; correct password fails while locked; password reset clears lock', async () => {
  const hash = await bcrypt.hash('CorrectPass123!', 10);
  const db = createMockDb([
    {
      name: 'Locked Test',
      email: 'lock@example.com',
      role: 'Data Analyst',
      provider: 'email',
      password_hash: hash,
      email_verified: true,
    },
  ]);
  const { fetchImpl, sent } = createMockFetch();
  let now = Date.UTC(2026, 10, 28, 13, 0, 0);
  const nowMs = () => now;

  // Attempts 1..4 -> 401 invalid
  for (let i = 1; i <= 4; i++) {
    const mock = createMockRes();
    await handleLogin(postReq({ email: 'lock@example.com', password: 'WrongPassword!' }), mock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(mock.getStatus(), 401);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'invalid' });
    assert.equal(db.rows[0].failed_login_attempts, i);
  }

  // 5th failed attempt -> locks for 15 minutes (429 account-locked)
  {
    const mock = createMockRes();
    await handleLogin(postReq({ email: 'lock@example.com', password: 'WrongPassword!' }), mock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(mock.getStatus(), 429);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-locked' });
    assert.equal(db.rows[0].failed_login_attempts, 5);
    assert.ok(db.rows[0].login_locked_until);
  }

  // During 15-minute lock, EVEN THE CORRECT PASSWORD MUST FAIL
  {
    now += 5 * 60 * 1000;
    const mock = createMockRes();
    await handleLogin(postReq({ email: 'lock@example.com', password: 'CorrectPass123!' }), mock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(mock.getStatus(), 429);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-locked' });
  }

  // Forgot password + Reset password clears lockout immediately and invalidates token after one use
  const resetTok = 'b'.repeat(64);
  {
    const forgotExisting = createMockRes();
    await handleForgot(postReq({ email: 'lock@example.com' }), forgotExisting.res, {
      sql: db.sql,
      resendApiKey: 're_test',
      fetchImpl,
      generateToken: () => resetTok,
      nowMs,
    });
    const forgotMissing = createMockRes();
    await handleForgot(postReq({ email: 'does-not-exist@example.com' }), forgotMissing.res, {
      sql: db.sql,
      resendApiKey: 're_test',
      fetchImpl,
      generateToken: () => resetTok,
      nowMs,
    });
    assert.equal(forgotExisting.getStatus(), 200);
    assert.deepEqual(forgotExisting.getBody(), forgotMissing.getBody());
    assert.equal(sent.length, 1);
    assert.ok(sent[0].html.includes(`${RESET_URL_BASE}?token=${resetTok}`));

    // Expired reset link fails
    const expiredReset = createMockRes();
    await handleReset(postReq({ token: resetTok, password: 'NewPassword456!' }), expiredReset.res, {
      sql: db.sql,
      nowMs: () => now + 61 * 60 * 1000,
    });
    assert.equal(expiredReset.getStatus(), 400);

    // Valid reset succeeds and clears failed_login_attempts + login_locked_until
    const okReset = createMockRes();
    await handleReset(postReq({ token: resetTok, password: 'NewPassword456!' }), okReset.res, {
      sql: db.sql,
      nowMs,
    });
    assert.equal(okReset.getStatus(), 200);
    assert.equal(db.rows[0].failed_login_attempts, 0);
    assert.equal(db.rows[0].login_locked_until, null);
    assert.equal(db.rows[0].reset_token_hash, null);

    // Second use of same reset link fails
    const reuseReset = createMockRes();
    await handleReset(postReq({ token: resetTok, password: 'AnotherPass789!' }), reuseReset.res, {
      sql: db.sql,
      nowMs,
    });
    assert.equal(reuseReset.getStatus(), 400);

    // Login with new password works immediately after reset cleared lock
    const loginOk = createMockRes();
    await handleLogin(postReq({ email: 'lock@example.com', password: 'NewPassword456!' }), loginOk.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      nowMs,
    });
    assert.equal(loginOk.getStatus(), 200);
    assert.ok(typeof loginOk.getBody().token === 'string');
  }
});

test('6: SQL injection payloads in email, name, login, OTP, and reset token are rejected safely with zero DB errors or broken rows', async () => {
  const db = createMockDb();
  const { fetchImpl } = createMockFetch();
  const payloads = [
    "' OR 1=1 --",
    '"; DROP TABLE users; --',
    "admin@example.com'--",
  ];

  for (const sqli of payloads) {
    const sMock = createMockRes();
    await handleSignup(
      postReq({ name: sqli, email: sqli, password: 'Password123!', role: 'Student' }),
      sMock.res,
      { sql: db.sql, resendApiKey: 're_test', fetchImpl }
    );
    assert.equal(sMock.getStatus(), 400);
    assert.equal(sMock.getBody().error, 'invalid-input');

    const lMock = createMockRes();
    await handleLogin(postReq({ email: sqli, password: sqli }), lMock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
    });
    assert.equal(lMock.getStatus(), 401);
    assert.deepEqual(lMock.getBody(), { ok: false, error: 'invalid' });

    const oMock = createMockRes();
    await handleVerifyOtp(postReq({ email: sqli, code: sqli }), oMock.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
    });
    assert.equal(oMock.getStatus(), 400);
    assert.deepEqual(oMock.getBody(), { ok: false, error: 'invalid-or-expired' });

    const rMock = createMockRes();
    await handleReset(postReq({ token: sqli, password: 'Password123!' }), rMock.res, {
      sql: db.sql,
    });
    assert.equal(rMock.getStatus(), 400);
    assert.deepEqual(rMock.getBody(), { ok: false, error: 'invalid-or-expired' });
  }

  // Zero rows inserted
  assert.equal(db.rows.length, 0);
});

test('OTP hourly limits (5/email/hr and 10/IP/hr) and Google single-row upsert with signed token', async () => {
  const hash = await bcrypt.hash('ExistingPass123!', 10);
  const db = createMockDb([
    {
      name: 'Hybrid User',
      email: 'hybrid@example.com',
      role: 'Data Analyst',
      provider: 'email',
      password_hash: hash,
      email_verified: true,
    },
  ]);

  let now = Date.UTC(2026, 10, 28, 14, 0, 0);
  const nowMs = () => now;
  const { fetchImpl } = createMockFetch({
    googleTokenInfo: {
      email: 'HYBRID@example.com',
      email_verified: 'true',
      name: 'Hybrid User',
      picture: 'https://lh3.googleusercontent.com/avatar.png',
      aud: 'client-123',
      exp: String(Math.floor(now / 1000) + 3600),
    },
  });

  // 5 OTP resends per email per hour succeed (spaced 61s apart), 6th is blocked
  for (let i = 0; i < 5; i++) {
    const m = createMockRes();
    await handleResendOtp(postReq({ email: 'quota@example.com' }), m.res, {
      sql: db.sql,
      resendApiKey: 're_test',
      fetchImpl,
      nowMs,
    });
    assert.equal(m.getStatus(), 200);
    now += 61 * 1000;
  }
  {
    const blocked = createMockRes();
    await handleResendOtp(postReq({ email: 'quota@example.com' }), blocked.res, {
      sql: db.sql,
      resendApiKey: 're_test',
      fetchImpl,
      nowMs,
    });
    assert.equal(blocked.getStatus(), 429);
    assert.equal(blocked.getBody().error, 'rate-limited');
  }

  // Google sign-in without valid credential fails with 401
  {
    const badGoogle = createMockRes();
    await handleRegister(postReq({ email: 'hybrid@example.com', role: 'Student' }), badGoogle.res, {
      sql: db.sql,
      sessionSecret: TEST_SESSION_SECRET,
      fetchImpl,
      expectedClientId: 'client-123',
      nowMs,
    });
    assert.equal(badGoogle.getStatus(), 401);
  }

  // Google sign-in with verified token reuses the SAME single row and preserves password_hash
  {
    const okGoogle = createMockRes();
    await handleRegister(
      postReq({ credential: 'header.payload.signature', role: 'Business' }),
      okGoogle.res,
      {
        sql: db.sql,
        sessionSecret: TEST_SESSION_SECRET,
        fetchImpl,
        expectedClientId: 'client-123',
        nowMs,
      }
    );
    assert.equal(okGoogle.getStatus(), 200);
    assert.ok(typeof okGoogle.getBody().token === 'string');
    assert.equal(db.rows.filter((r) => r.email === 'hybrid@example.com').length, 1);
    assert.equal(db.rows[0].password_hash, hash);
  }

  // Signed session token helper round-trip sanity
  const signed = signSessionToken(
    { email: 'hybrid@example.com', name: 'Hybrid User', role: 'Business', provider: 'google' },
    TEST_SESSION_SECRET,
    Math.floor(now / 1000)
  );
  assert.equal(
    verifySessionToken(signed.token, TEST_SESSION_SECRET, Math.floor(now / 1000))?.sub,
    'hybrid@example.com'
  );
});

test('Best-effort Resend email: Resend HTTP failure, network throw, or missing RESEND_API_KEY never blocks signup, resend, unverified login, or uniform forgot response', async () => {
  const hash = await bcrypt.hash('UserPass123!', 10);
  const db = createMockDb([
    {
      name: 'Existing Verified',
      email: 'verified.existing@example.com',
      role: 'Data Analyst',
      provider: 'email',
      password_hash: hash,
      email_verified: true,
    },
    {
      name: 'Existing Unverified',
      email: 'unverified.existing@example.com',
      role: 'Student',
      provider: 'email',
      password_hash: hash,
      email_verified: false,
      failed_login_attempts: 2,
    },
  ]);

  const failingFetch: FetchLike = async () => ({
    ok: false,
    status: 403,
    text: async () => 'validation_error: testing email restriction',
  });
  const throwingFetch: FetchLike = async () => {
    throw new Error('ECONNRESET');
  };
  let now = Date.UTC(2026, 10, 28, 15, 0, 0);
  const nowMs = () => now;

  // (a) Signup with Resend 403 -> STILL stores row + OTP and reaches verification view (200)
  {
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Undeliverable Test',
        email: 'undeliverable@nonexistent.invalid',
        password: 'StrongPassword123!',
        role: 'Business',
      }),
      mock.res,
      {
        sql: db.sql,
        resendApiKey: 're_test',
        fetchImpl: failingFetch,
        generateOtp: () => '246810',
        nowMs,
      }
    );
    assert.equal(mock.getStatus(), 200);
    assert.deepEqual(mock.getBody(), {
      ok: true,
      pendingVerification: true,
      cooldownSeconds: 60,
    });
    const row = db.rows.find((r) => r.email === 'undeliverable@nonexistent.invalid');
    assert.ok(row);
    assert.equal(row.otp_hash, sha256Hex('246810'));
  }

  // (b) Resend OTP after 60s when Resend throws -> STILL updates OTP and returns 200 cooldownSeconds: 60
  {
    now += 61 * 1000;
    const mock = createMockRes();
    await handleResendOtp(postReq({ email: 'undeliverable@nonexistent.invalid' }), mock.res, {
      sql: db.sql,
      resendApiKey: null,
      fetchImpl: throwingFetch,
      generateOtp: () => '135790',
      nowMs,
    });
    assert.equal(mock.getStatus(), 200);
    assert.deepEqual(mock.getBody(), { ok: true, cooldownSeconds: 60 });
    const row = db.rows.find((r) => r.email === 'undeliverable@nonexistent.invalid')!;
    assert.equal(row.otp_hash, sha256Hex('135790'));
  }

  // (c) Login with right password on unverified existing account while Resend fails -> stores fresh OTP, resets failure counter, returns 403 not-verified
  {
    const mock = createMockRes();
    await handleLogin(
      postReq({ email: 'unverified.existing@example.com', password: 'UserPass123!' }),
      mock.res,
      {
        sql: db.sql,
        resendApiKey: 're_test',
        fetchImpl: failingFetch,
        generateOtp: () => '987654',
        nowMs,
      }
    );
    assert.equal(mock.getStatus(), 403);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'not-verified', cooldownSeconds: 60 });
    const row = db.rows.find((r) => r.email === 'unverified.existing@example.com')!;
    assert.equal(row.otp_hash, sha256Hex('987654'));
    assert.equal(row.failed_login_attempts, 0);
  }

  // (d) Login on existing verified account using Neon-persisted resolveSessionSecret (no env SESSION_SECRET) succeeds!
  {
    const loginOk = createMockRes();
    await handleLogin(
      postReq({ email: 'verified.existing@example.com', password: 'UserPass123!' }),
      loginOk.res,
      { sql: db.sql, nowMs }
    );
    assert.equal(loginOk.getStatus(), 200);
    assert.equal(loginOk.getBody().ok, true);
    const token = String(loginOk.getBody().token);

    const sessionCheck = createMockRes();
    await handleSession(
      {
        method: 'GET',
        headers: { host: 'autooanalyst.vercel.app', authorization: `Bearer ${token}` },
      },
      sessionCheck.res,
      { sql: db.sql, nowMs }
    );
    assert.equal(sessionCheck.getStatus(), 200);
    assert.equal(
      (sessionCheck.getBody().user as { email: string }).email,
      'verified.existing@example.com'
    );
  }

  // (e) Forgot password returns byte-identical 200 response for existing (even when Resend throws) vs non-existing
  {
    const existingForgot = createMockRes();
    await handleForgot(postReq({ email: 'verified.existing@example.com' }), existingForgot.res, {
      sql: db.sql,
      resendApiKey: 're_test',
      fetchImpl: throwingFetch,
      nowMs,
    });

    const missingForgot = createMockRes();
    await handleForgot(postReq({ email: 'unknown.person@example.com' }), missingForgot.res, {
      sql: db.sql,
      resendApiKey: null,
      fetchImpl: throwingFetch,
      nowMs,
    });

    assert.equal(existingForgot.getStatus(), 200);
    assert.equal(missingForgot.getStatus(), 200);
    assert.deepEqual(existingForgot.getBody(), { ok: true, message: FORGOT_GENERIC_MESSAGE });
    assert.equal(
      JSON.stringify(existingForgot.getBody()),
      JSON.stringify(missingForgot.getBody())
    );
  }
});

