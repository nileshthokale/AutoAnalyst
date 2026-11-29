import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { handleSignup } from './signup.js';
import { handleLogin } from './login.js';
import { handleRegister } from './register.js';
import { handleSession } from './session.js';
import { signSessionToken, verifySessionToken } from './_lib/auth.js';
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

    // users lookup
    if (text.startsWith('SELECT') && text.includes('WHERE lower(email) =')) {
      const email = String(values[0]).toLowerCase();
      const found = rows.find((r) => r.email.toLowerCase() === email);
      return found ? [{ ...found }] : [];
    }

    // Email signup insert (active immediately, email_verified = true)
    if (text.startsWith('INSERT INTO users ( name, email, role, provider, password_hash')) {
      const [name, email, role, password_hash] = values as [string, string, string, string];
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
        email_verified: true,
        failed_login_attempts: 0,
        login_locked_until: null,
      });
      return [];
    }

    // Google register insert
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
        failed_login_attempts: 0,
        login_locked_until: null,
      });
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

    // Failed login lockout
    if (
      text.includes('SET failed_login_attempts =') &&
      text.includes('login_locked_until =') &&
      !text.includes('login_locked_until = null')
    ) {
      const [failedCount, lockUntil, id] = values as [number, string, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.failed_login_attempts = failedCount;
        existing.login_locked_until = lockUntil;
      }
      return [];
    }

    // Failed login increment (not locked yet)
    if (
      text.includes('SET failed_login_attempts =') &&
      text.includes('login_locked_until = null') &&
      !text.includes('last_seen = now()')
    ) {
      const [failedCount, id] = values as [number, number];
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.failed_login_attempts = failedCount;
        existing.login_locked_until = null;
      }
      return [];
    }

    // Successful login reset
    if (
      text.includes('SET failed_login_attempts = 0, login_locked_until = null') &&
      text.includes('last_seen = now() WHERE id =')
    ) {
      const id = Number(values[0]);
      const existing = rows.find((r) => r.id === id);
      if (existing) {
        existing.failed_login_attempts = 0;
        existing.login_locked_until = null;
        existing.email_verified = true;
        existing.last_seen = new Date().toISOString();
      }
      return [];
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

function postReq(body: unknown, overrides: Partial<ApiRequest> = {}): ApiRequest {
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

function createMockGoogleFetch(googleTokenInfo: Record<string, unknown> | null) {
  const fetchImpl: FetchLike = async (url) => {
    if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
      if (!googleTokenInfo) {
        return { ok: false, status: 400, json: async () => ({ error_description: 'Invalid Value' }) };
      }
      return { ok: true, status: 200, json: async () => googleTokenInfo };
    }
    throw new Error(`Unexpected external fetch: ${url}`);
  };
  return fetchImpl;
}

test('Origin/Referer, JSON Content-Type, and missing SESSION_SECRET fail safely', async () => {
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

  // Non-JSON form POST rejected with 415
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
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET }
    );
    assert.equal(mock.getStatus(), 415);
    assert.equal(mock.getBody().error, 'json-required');
  }

  // Missing SESSION_SECRET fails safely with 500 { ok: false } across signup, login, register, session
  for (const run of [
    (res: ApiResponse) =>
      handleSignup(
        postReq({ name: 'Test', email: 'a@example.com', password: 'Password123!' }),
        res,
        { sql: db.sql, sessionSecret: null }
      ),
    (res: ApiResponse) =>
      handleLogin(postReq({ email: 'a@example.com', password: 'Password123!' }), res, {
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

test('Immediate signup activation: active right away with signed token, rejects <8 char passwords and duplicate emails', async () => {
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
  const now = Date.UTC(2026, 10, 29, 12, 0, 0);
  const nowMs = () => now;

  // Rejects 7-character password
  {
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Short Pass',
        email: 'short@example.com',
        password: 'abc1234',
        role: 'Student',
      }),
      mock.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 400);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'password-too-short' });
    assert.equal(db.rows.find((r) => r.email === 'short@example.com'), undefined);
  }

  // Blocks duplicate signup against existing Google email (case-insensitive)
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
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 409);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-exists' });
    assert.equal(db.rows.filter((r) => r.email === 'google.only@example.com').length, 1);
  }

  // New account signs in IMMEDIATELY without OTP or email verification
  let validToken = '';
  {
    const mock = createMockRes();
    await handleSignup(
      postReq({
        name: 'Priya Sharma',
        email: '  Priya@Example.COM  ',
        password: 'StrongPassword123!',
        role: 'Data Analyst',
      }),
      mock.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 200);
    assert.equal(mock.getBody().ok, true);
    assert.equal('pendingVerification' in mock.getBody(), false);
    assert.deepEqual(mock.getBody().user, {
      name: 'Priya Sharma',
      email: 'priya@example.com',
      role: 'Data Analyst',
      provider: 'email',
    });

    validToken = String(mock.getBody().token);
    assert.equal(validToken.split('.').length, 3);

    const row = db.rows.find((r) => r.email === 'priya@example.com');
    assert.ok(row);
    assert.equal(row.email_verified, true);
    assert.ok(row.password_hash?.startsWith('$2'));
    assert.equal(await bcrypt.compare('StrongPassword123!', row.password_hash!), true);

    const parsed = verifySessionToken(validToken, TEST_SESSION_SECRET, Math.floor(now / 1000));
    assert.equal(parsed?.sub, 'priya@example.com');

    // /api/session validates token immediately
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

    // /api/session rejects tampered, fake, missing, and expired tokens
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

  // Trying to create again with the SAME email -> 409 account-exists, still 1 row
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
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 409);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-exists' });
    assert.equal(db.rows.filter((r) => r.email === 'priya@example.com').length, 1);
  }
});

test('Existing password accounts with legacy email_verified=false log in immediately and cannot be overwritten via signup', async () => {
  const hash = await bcrypt.hash('LegacyPass123!', 10);
  const db = createMockDb([
    {
      name: 'Legacy User',
      email: 'legacy@example.com',
      role: 'Student',
      provider: 'email',
      password_hash: hash,
      email_verified: false,
    },
  ]);
  const now = Date.UTC(2026, 10, 29, 12, 30, 0);
  const nowMs = () => now;

  // Attacker cannot hijack legacy unverified email via signup
  {
    const hijack = createMockRes();
    await handleSignup(
      postReq({
        name: 'Attacker',
        email: 'legacy@example.com',
        password: 'NewPassword999!',
        role: 'Business',
      }),
      hijack.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(hijack.getStatus(), 409);
    assert.deepEqual(hijack.getBody(), { ok: false, error: 'account-exists' });
  }

  // Real owner logs in with existing password despite legacy email_verified=false
  {
    const loginOk = createMockRes();
    await handleLogin(
      postReq({ email: 'LEGACY@example.com', password: 'LegacyPass123!' }),
      loginOk.res,
      { sql: db.sql, nowMs } // also exercises Neon-persisted resolveSessionSecret!
    );
    assert.equal(loginOk.getStatus(), 200);
    assert.equal(loginOk.getBody().ok, true);
    assert.equal(db.rows[0].email_verified, true);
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
    assert.equal((sessionCheck.getBody().user as { email: string }).email, 'legacy@example.com');
  }
});

test('5 failed login attempts lock account for 15 minutes; correct password fails while locked and succeeds after lock expires', async () => {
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
  let now = Date.UTC(2026, 10, 29, 13, 0, 0);
  const nowMs = () => now;

  // Attempts 1..4 -> generic 401 invalid
  for (let i = 1; i <= 4; i++) {
    const mock = createMockRes();
    await handleLogin(
      postReq({ email: 'lock@example.com', password: 'WrongPassword!' }),
      mock.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 401);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'invalid' });
    assert.equal(db.rows[0].failed_login_attempts, i);
  }

  // 5th failed attempt -> locks for 15 minutes (429 account-locked)
  {
    const mock = createMockRes();
    await handleLogin(
      postReq({ email: 'lock@example.com', password: 'WrongPassword!' }),
      mock.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 429);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-locked' });
    assert.equal(db.rows[0].failed_login_attempts, 5);
    assert.ok(db.rows[0].login_locked_until);
  }

  // During 15-minute lock, EVEN THE CORRECT PASSWORD MUST FAIL
  {
    now += 5 * 60 * 1000;
    const mock = createMockRes();
    await handleLogin(
      postReq({ email: 'lock@example.com', password: 'CorrectPass123!' }),
      mock.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(mock.getStatus(), 429);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-locked' });
  }

  // After 15 minutes expire, correct password succeeds and resets counters
  {
    now += 11 * 60 * 1000; // total 16 min since lock
    const loginOk = createMockRes();
    await handleLogin(
      postReq({ email: 'lock@example.com', password: 'CorrectPass123!' }),
      loginOk.res,
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET, nowMs }
    );
    assert.equal(loginOk.getStatus(), 200);
    assert.ok(typeof loginOk.getBody().token === 'string');
    assert.equal(db.rows[0].failed_login_attempts, 0);
    assert.equal(db.rows[0].login_locked_until, null);
  }
});

test('SQL injection payloads in signup and login are rejected safely with zero rows inserted', async () => {
  const db = createMockDb();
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
      { sql: db.sql, sessionSecret: TEST_SESSION_SECRET }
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
  }

  assert.equal(db.rows.length, 0);
});

test('Google /api/register verifies token, preserves single row per email, and returns signed session token', async () => {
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

  const now = Date.UTC(2026, 10, 29, 14, 0, 0);
  const nowMs = () => now;
  const fetchImpl = createMockGoogleFetch({
    email: 'HYBRID@example.com',
    email_verified: 'true',
    name: 'Hybrid User',
    picture: 'https://lh3.googleusercontent.com/avatar.png',
    aud: 'client-123',
    exp: String(Math.floor(now / 1000) + 3600),
  });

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

  // Signed session token round-trip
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
