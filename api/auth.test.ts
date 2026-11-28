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
import {
  RESEND_ENDPOINT,
  RESEND_FROM,
  RESET_URL_BASE,
  sha256Hex,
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

function createMockDb(initialRows: Partial<MockUserRow>[] = []) {
  let nextId = 1;
  const rows: MockUserRow[] = initialRows.map((partial) => ({
    id: partial.id ?? nextId++,
    name: partial.name ?? 'Existing User',
    email: partial.email ?? `user${nextId}@example.com`,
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
  }));

  let schemaCalls = 0;

  const sql: SqlExecutor = async (strings, ...values) => {
    const text = strings.join(' ').replace(/\s+/g, ' ').trim();

    if (text.startsWith('CREATE TABLE IF NOT EXISTS users')) {
      schemaCalls += 1;
      return [];
    }

    if (text.startsWith('ALTER TABLE users')) {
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

    if (text.startsWith('SELECT') && text.includes('WHERE email =')) {
      const email = String(values[0]);
      const found = rows.find((r) => r.email === email);
      return found ? [{ ...found }] : [];
    }

    if (text.startsWith('SELECT id, reset_expires FROM users WHERE reset_token_hash =')) {
      const tokenHash = String(values[0]);
      const found = rows.find((r) => r.reset_token_hash === tokenHash);
      return found ? [{ id: found.id, reset_expires: found.reset_expires }] : [];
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
      rows.push({
        id: nextId++,
        name,
        email,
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
      });
      return [];
    }

    if (text.startsWith('INSERT INTO users (name, email, role, provider, email_verified)')) {
      const [name, email, role, provider] = values as [string, string, string, string];
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.name = name;
        existing.role = role;
        existing.provider = provider;
        existing.email_verified = true;
        existing.last_seen = new Date().toISOString();
      } else {
        rows.push({
          id: nextId++,
          name,
          email,
          role,
          provider,
          first_seen: new Date().toISOString(),
          last_seen: new Date().toISOString(),
          password_hash: null,
          email_verified: true,
          otp_hash: null,
          otp_expires: null,
          otp_attempts: 0,
          reset_token_hash: null,
          reset_expires: null,
        });
      }
      return [];
    }

    if (text.includes('SET name =') && text.includes("provider = 'email'") && text.includes('password_hash =')) {
      const [name, role, password_hash, otp_hash, otp_expires, email] = values as [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.name = name;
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

    if (text.includes('SET otp_hash = null, otp_expires = null, otp_attempts = 0')) {
      const email = String(values[0]);
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.otp_hash = null;
        existing.otp_expires = null;
        existing.otp_attempts = 0;
      }
      return [];
    }

    if (text.includes('SET otp_attempts =')) {
      const [attempts, email] = values as [number, string];
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.otp_attempts = attempts;
      }
      return [];
    }

    if (text.includes('SET email_verified = true, otp_hash = null')) {
      const email = String(values[0]);
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.email_verified = true;
        existing.otp_hash = null;
        existing.otp_expires = null;
        existing.otp_attempts = 0;
        existing.last_seen = new Date().toISOString();
      }
      return [];
    }

    if (text.includes('SET otp_hash =') && text.includes('otp_expires =') && text.includes('otp_attempts = 0')) {
      const [otp_hash, otp_expires, email] = values as [string, string, string];
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.otp_hash = otp_hash;
        existing.otp_expires = otp_expires;
        existing.otp_attempts = 0;
      }
      return [];
    }

    if (text.includes('SET last_seen = now() WHERE email =')) {
      const email = String(values[0]);
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.last_seen = new Date().toISOString();
      }
      return [];
    }

    if (text.includes('SET reset_token_hash =') && text.includes('reset_expires =')) {
      const [reset_token_hash, reset_expires, email] = values as [string, string, string];
      const existing = rows.find((r) => r.email === email);
      if (existing) {
        existing.reset_token_hash = reset_token_hash;
        existing.reset_expires = reset_expires;
      }
      return [];
    }

    if (text.includes('SET password_hash =') && text.includes('reset_token_hash = null') && text.includes('RETURNING id')) {
      const [password_hash, id, tokenHash] = values as [string, number, string];
      const existing = rows.find((r) => r.id === id && r.reset_token_hash === tokenHash);
      if (!existing) return [];
      existing.password_hash = password_hash;
      existing.reset_token_hash = null;
      existing.reset_expires = null;
      existing.last_seen = new Date().toISOString();
      return [{ id: existing.id }];
    }

    throw new Error(`Unhandled SQL in mock DB: ${text}`);
  };

  return {
    sql,
    rows,
    getSchemaCalls: () => schemaCalls,
  };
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

function createMockFetch(shouldSucceed = true) {
  const sent: SentEmail[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const parsed = JSON.parse(init.body) as {
      from: string;
      to: string[];
      subject: string;
      html: string;
      text: string;
    };
    sent.push({
      url,
      authHeader: init.headers.Authorization ?? '',
      from: parsed.from,
      to: parsed.to,
      subject: parsed.subject,
      html: parsed.html,
      text: parsed.text,
    });
    return { ok: shouldSucceed, status: shouldSucceed ? 200 : 500 };
  };
  return { fetchImpl, sent };
}

test('all 7 endpoints reject GET with 405 and Allow: POST', async () => {
  const handlers: Array<(req: ApiRequest, res: ApiResponse) => Promise<void>> = [
    (req, res) => handleSignup(req, res),
    (req, res) => handleVerifyOtp(req, res),
    (req, res) => handleResendOtp(req, res),
    (req, res) => handleLogin(req, res),
    (req, res) => handleForgot(req, res),
    (req, res) => handleReset(req, res),
    (req, res) => handleRegister(req, res),
  ];

  for (const fn of handlers) {
    const mock = createMockRes();
    await fn({ method: 'GET' }, mock.res);
    assert.equal(mock.getStatus(), 405);
    assert.deepEqual(mock.getBody(), { ok: false });
    assert.equal(mock.getHeaders().Allow, 'POST');
  }
});

test('missing RESEND_API_KEY or DATABASE_URL returns 500 { ok: false } without crashing', async () => {
  const db = createMockDb();

  // Missing RESEND_API_KEY on email-sending routes
  for (const fn of [handleSignup, handleResendOtp, handleForgot]) {
    const mock = createMockRes();
    await fn(
      { method: 'POST', body: { name: 'A', email: 'a@example.com', password: 'password123', role: 'Student' } },
      mock.res,
      { sql: db.sql, resendApiKey: null }
    );
    assert.equal(mock.getStatus(), 500);
    assert.deepEqual(mock.getBody(), { ok: false });
  }

  // Missing DATABASE_URL when env var is unset
  const origDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const mock = createMockRes();
    await handleLogin({ method: 'POST', body: { email: 'a@example.com', password: 'password123' } }, mock.res);
    assert.equal(mock.getStatus(), 500);
    assert.deepEqual(mock.getBody(), { ok: false });
  } finally {
    if (origDb !== undefined) process.env.DATABASE_URL = origDb;
  }
});

test('full email account lifecycle: signup -> wrong OTP -> resend -> verify -> login -> forgot -> reset', async () => {
  const db = createMockDb([
    // Pre-existing Google user without email_verified flag set yet
    {
      name: 'Legacy Google',
      email: 'legacy@example.com',
      role: 'Business',
      provider: 'google',
      email_verified: false,
      password_hash: null,
    },
  ]);
  const { fetchImpl, sent } = createMockFetch(true);
  const resendKey = 're_test_key_123';

  // 1. Signup validation rejects password < 8
  {
    const mock = createMockRes();
    await handleSignup(
      {
        method: 'POST',
        body: { name: 'Nilesh Test', email: 'test@example.com', password: 'short', role: 'Student' },
      },
      mock.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateOtp: () => '123456' }
    );
    assert.equal(mock.getStatus(), 400);
    assert.equal(mock.getBody().error, 'password-too-short');
    assert.equal(sent.length, 0);
  }

  // 2. Create new test account -> pendingVerification, email_verified=false, bcrypt hash != plain, OTP hashed
  {
    const mock = createMockRes();
    await handleSignup(
      {
        method: 'POST',
        body: {
          name: 'Nilesh Test',
          email: 'Test@Example.com',
          password: 'OldPassword123!',
          role: 'Data Analyst',
        },
      },
      mock.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateOtp: () => '482910' }
    );
    assert.equal(mock.getStatus(), 200);
    assert.deepEqual(mock.getBody(), { ok: true, pendingVerification: true });

    // Pre-existing Google row was backfilled to email_verified = true
    const legacyRow = db.rows.find((r) => r.email === 'legacy@example.com');
    assert.equal(legacyRow?.email_verified, true);

    const row = db.rows.find((r) => r.email === 'test@example.com');
    assert.ok(row);
    assert.equal(row.provider, 'email');
    assert.equal(row.email_verified, false);
    assert.ok(row.password_hash);
    assert.notEqual(row.password_hash, 'OldPassword123!');
    assert.ok(row.password_hash.startsWith('$2'));
    assert.equal(await bcrypt.compare('OldPassword123!', row.password_hash), true);
    // OTP stored as SHA-256 hash, never plaintext
    assert.notEqual(row.otp_hash, '482910');
    assert.equal(row.otp_hash, sha256Hex('482910'));
    assert.equal(row.otp_attempts, 0);

    // Resend email was sent with exact subject, from, auth header, and 6-digit code
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, RESEND_ENDPOINT);
    assert.equal(sent[0].authHeader, `Bearer ${resendKey}`);
    assert.equal(sent[0].from, RESEND_FROM);
    assert.deepEqual(sent[0].to, ['test@example.com']);
    assert.equal(sent[0].subject, 'Your AutoAnalyst verification code');
    assert.match(sent[0].html, /482910/);
    assert.match(sent[0].text, /10 minutes/);
  }

  // 3. Logging in before verifying returns 403 not-verified (not signed in)
  {
    const mock = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'test@example.com', password: 'OldPassword123!' } },
      mock.res,
      { sql: db.sql }
    );
    assert.equal(mock.getStatus(), 403);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'not-verified' });
  }

  // 4. Wrong OTP -> 401 wrong-code and increments otp_attempts; 5th wrong try clears OTP & returns 400
  for (let attempt = 1; attempt <= 4; attempt++) {
    const mock = createMockRes();
    await handleVerifyOtp(
      { method: 'POST', body: { email: 'test@example.com', code: '000000' } },
      mock.res,
      { sql: db.sql }
    );
    assert.equal(mock.getStatus(), 401);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'wrong-code' });
    const row = db.rows.find((r) => r.email === 'test@example.com')!;
    assert.equal(row.otp_attempts, attempt);
    assert.equal(row.email_verified, false);
  }
  {
    const mock = createMockRes();
    await handleVerifyOtp(
      { method: 'POST', body: { email: 'test@example.com', code: '000000' } },
      mock.res,
      { sql: db.sql }
    );
    assert.equal(mock.getStatus(), 400);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'invalid-or-expired' });
    const row = db.rows.find((r) => r.email === 'test@example.com')!;
    assert.equal(row.otp_hash, null);
    assert.equal(row.otp_expires, null);
    assert.equal(row.otp_attempts, 0);
  }

  // 5. Resend OTP replaces code & resets attempts; unknown email still returns 200 without sending
  {
    const unknownMock = createMockRes();
    await handleResendOtp(
      { method: 'POST', body: { email: 'nobody@example.com' } },
      unknownMock.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateOtp: () => '999999' }
    );
    assert.equal(unknownMock.getStatus(), 200);
    assert.deepEqual(unknownMock.getBody(), { ok: true });
    assert.equal(sent.length, 1); // no email sent for unknown address

    const resendMock = createMockRes();
    await handleResendOtp(
      { method: 'POST', body: { email: 'test@example.com' } },
      resendMock.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateOtp: () => '731905' }
    );
    assert.equal(resendMock.getStatus(), 200);
    assert.deepEqual(resendMock.getBody(), { ok: true });
    assert.equal(sent.length, 2);
    assert.match(sent[1].text, /731905/);

    // Old code no longer works
    const oldCodeMock = createMockRes();
    await handleVerifyOtp(
      { method: 'POST', body: { email: 'test@example.com', code: '482910' } },
      oldCodeMock.res,
      { sql: db.sql }
    );
    assert.equal(oldCodeMock.getStatus(), 401);
  }

  // 6. Expired OTP fails cleanly
  {
    const expiredMock = createMockRes();
    await handleVerifyOtp(
      { method: 'POST', body: { email: 'test@example.com', code: '731905' } },
      expiredMock.res,
      { sql: db.sql, nowMs: () => Date.now() + 11 * 60 * 1000 }
    );
    assert.equal(expiredMock.getStatus(), 400);
    assert.deepEqual(expiredMock.getBody(), { ok: false, error: 'invalid-or-expired' });
  }

  // 7. Correct OTP verifies user, clears OTP fields, and returns profile
  {
    const mock = createMockRes();
    await handleVerifyOtp(
      { method: 'POST', body: { email: 'test@example.com', code: '731905' } },
      mock.res,
      { sql: db.sql }
    );
    assert.equal(mock.getStatus(), 200);
    assert.deepEqual(mock.getBody(), {
      ok: true,
      user: { name: 'Nilesh Test', email: 'test@example.com', role: 'Data Analyst' },
    });
    const row = db.rows.find((r) => r.email === 'test@example.com')!;
    assert.equal(row.email_verified, true);
    assert.equal(row.otp_hash, null);
    assert.equal(row.otp_expires, null);
    assert.equal(row.otp_attempts, 0);
  }

  // 8. Re-signing up with an already-verified email+password account returns 409 account-exists
  {
    const mock = createMockRes();
    await handleSignup(
      {
        method: 'POST',
        body: { name: 'Duplicate', email: 'test@example.com', password: 'AnotherPassword1!', role: 'Student' },
      },
      mock.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl }
    );
    assert.equal(mock.getStatus(), 409);
    assert.deepEqual(mock.getBody(), { ok: false, error: 'account-exists' });
  }

  // 9. Login with right password works straight away (no OTP); wrong password & missing account return identical 401 invalid
  {
    const okMock = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'test@example.com', password: 'OldPassword123!' } },
      okMock.res,
      { sql: db.sql }
    );
    assert.equal(okMock.getStatus(), 200);
    assert.deepEqual(okMock.getBody(), {
      ok: true,
      user: { name: 'Nilesh Test', email: 'test@example.com', role: 'Data Analyst' },
    });

    const wrongPwMock = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'test@example.com', password: 'WrongPassword!' } },
      wrongPwMock.res,
      { sql: db.sql }
    );
    assert.equal(wrongPwMock.getStatus(), 401);
    assert.deepEqual(wrongPwMock.getBody(), { ok: false, error: 'invalid' });

    const missingUserMock = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'missing@example.com', password: 'WrongPassword!' } },
      missingUserMock.res,
      { sql: db.sql }
    );
    assert.equal(missingUserMock.getStatus(), 401);
    assert.deepEqual(missingUserMock.getBody(), { ok: false, error: 'invalid' });

    // Google-only user (no password_hash) also returns identical 401 invalid
    const googleOnlyMock = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'legacy@example.com', password: 'SomePassword1!' } },
      googleOnlyMock.res,
      { sql: db.sql }
    );
    assert.equal(googleOnlyMock.getStatus(), 401);
    assert.deepEqual(googleOnlyMock.getBody(), { ok: false, error: 'invalid' });
  }

  // 10. Forgot password: always 200 { ok: true }; sends reset email ONLY for account with password_hash
  const fixedResetToken = 'a'.repeat(64);
  {
    const unknownForgot = createMockRes();
    await handleForgot(
      { method: 'POST', body: { email: 'nobody@example.com' } },
      unknownForgot.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateToken: () => fixedResetToken }
    );
    assert.equal(unknownForgot.getStatus(), 200);
    assert.deepEqual(unknownForgot.getBody(), { ok: true });
    assert.equal(sent.length, 2);

    const googleOnlyForgot = createMockRes();
    await handleForgot(
      { method: 'POST', body: { email: 'legacy@example.com' } },
      googleOnlyForgot.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateToken: () => fixedResetToken }
    );
    assert.equal(googleOnlyForgot.getStatus(), 200);
    assert.deepEqual(googleOnlyForgot.getBody(), { ok: true });
    assert.equal(sent.length, 2);

    const realForgot = createMockRes();
    await handleForgot(
      { method: 'POST', body: { email: 'test@example.com' } },
      realForgot.res,
      { sql: db.sql, resendApiKey: resendKey, fetchImpl, generateToken: () => fixedResetToken }
    );
    assert.equal(realForgot.getStatus(), 200);
    assert.deepEqual(realForgot.getBody(), { ok: true });
    assert.equal(sent.length, 3);
    assert.equal(sent[2].subject, 'Reset your AutoAnalyst password');
    assert.ok(sent[2].html.includes(`${RESET_URL_BASE}?token=${fixedResetToken}`));
    assert.match(sent[2].text, /1 hour/);

    // Only SHA-256 hash stored in DB, never plaintext token
    const row = db.rows.find((r) => r.email === 'test@example.com')!;
    assert.notEqual(row.reset_token_hash, fixedResetToken);
    assert.equal(row.reset_token_hash, sha256Hex(fixedResetToken));
  }

  // 11. Reset password: expired token fails; valid token updates password & clears token; old password fails; new password works; reusing token fails
  {
    const expiredReset = createMockRes();
    await handleReset(
      { method: 'POST', body: { token: fixedResetToken, password: 'NewPassword456!' } },
      expiredReset.res,
      { sql: db.sql, nowMs: () => Date.now() + 2 * 60 * 60 * 1000 }
    );
    assert.equal(expiredReset.getStatus(), 400);
    assert.deepEqual(expiredReset.getBody(), { ok: false, error: 'invalid-or-expired' });

    const okReset = createMockRes();
    await handleReset(
      { method: 'POST', body: { token: fixedResetToken, password: 'NewPassword456!' } },
      okReset.res,
      { sql: db.sql }
    );
    assert.equal(okReset.getStatus(), 200);
    assert.deepEqual(okReset.getBody(), { ok: true });

    const row = db.rows.find((r) => r.email === 'test@example.com')!;
    assert.equal(row.reset_token_hash, null);
    assert.equal(row.reset_expires, null);

    // Reusing the same reset link fails as invalid
    const reuseReset = createMockRes();
    await handleReset(
      { method: 'POST', body: { token: fixedResetToken, password: 'ThirdPassword789!' } },
      reuseReset.res,
      { sql: db.sql }
    );
    assert.equal(reuseReset.getStatus(), 400);
    assert.deepEqual(reuseReset.getBody(), { ok: false, error: 'invalid-or-expired' });

    // Old password fails
    const oldLogin = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'test@example.com', password: 'OldPassword123!' } },
      oldLogin.res,
      { sql: db.sql }
    );
    assert.equal(oldLogin.getStatus(), 401);
    assert.deepEqual(oldLogin.getBody(), { ok: false, error: 'invalid' });

    // New password succeeds
    const newLogin = createMockRes();
    await handleLogin(
      { method: 'POST', body: { email: 'test@example.com', password: 'NewPassword456!' } },
      newLogin.res,
      { sql: db.sql }
    );
    assert.equal(newLogin.getStatus(), 200);
    assert.equal((newLogin.getBody().user as { email: string }).email, 'test@example.com');
  }
});

test('Google register sets email_verified = true without OTP', async () => {
  const db = createMockDb();
  const mock = createMockRes();
  await handleRegister(
    {
      method: 'POST',
      body: {
        name: 'Google User',
        email: 'google.user@example.com',
        role: 'Business',
        provider: 'google',
      },
    },
    mock.res,
    { sql: db.sql }
  );
  assert.equal(mock.getStatus(), 200);
  assert.deepEqual(mock.getBody(), { ok: true });

  const row = db.rows.find((r) => r.email === 'google.user@example.com');
  assert.ok(row);
  assert.equal(row.provider, 'google');
  assert.equal(row.email_verified, true);
  assert.equal(row.otp_hash, null);
});
