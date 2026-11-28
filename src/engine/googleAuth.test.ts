import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSavedGoogleRole,
  isSafeHttpsUrl,
  parseGoogleIdToken,
  saveGoogleRole,
} from './googleAuth';

function makeMockJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

test('parseGoogleIdToken decodes UTF-8 name, email, and https photo accurately', () => {
  const token = makeMockJwt({
    sub: '10823948234',
    aud: 'test-client-id.apps.googleusercontent.com',
    exp: 1900000000,
    name: 'Nilesh Thokale — ₹ Analyst',
    email: 'nilesh@example.com',
    picture: 'https://lh3.googleusercontent.com/a/avatar-photo',
  });

  const parsed = parseGoogleIdToken(token, {
    expectedClientId: 'test-client-id.apps.googleusercontent.com',
    nowSeconds: 1800000000,
  });

  assert.ok(parsed);
  assert.equal(parsed.name, 'Nilesh Thokale — ₹ Analyst');
  assert.equal(parsed.email, 'nilesh@example.com');
  assert.equal(parsed.photo, 'https://lh3.googleusercontent.com/a/avatar-photo');
  assert.equal(parsed.sub, '10823948234');
});

test('parseGoogleIdToken rejects expired tokens, audience mismatches, and strips non-https photos', () => {
  const expired = makeMockJwt({
    aud: 'cid-1',
    exp: 1700000000,
    name: 'Priya',
    email: 'priya@example.com',
  });
  assert.equal(
    parseGoogleIdToken(expired, { expectedClientId: 'cid-1', nowSeconds: 1800000000 }),
    null
  );

  const wrongAud = makeMockJwt({
    aud: 'other-client',
    exp: 1900000000,
    name: 'Priya',
    email: 'priya@example.com',
  });
  assert.equal(
    parseGoogleIdToken(wrongAud, { expectedClientId: 'cid-1', nowSeconds: 1800000000 }),
    null
  );

  const unsafePhoto = makeMockJwt({
    aud: 'cid-1',
    exp: 1900000000,
    name: 'Priya',
    email: 'priya@example.com',
    picture: 'javascript:alert(1)',
  });
  const parsedUnsafe = parseGoogleIdToken(unsafePhoto, {
    expectedClientId: 'cid-1',
    nowSeconds: 1800000000,
  });
  assert.ok(parsedUnsafe);
  assert.equal(parsedUnsafe.photo, undefined);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('http://example.com/a.png'), false);
  assert.equal(isSafeHttpsUrl('https://lh3.googleusercontent.com/a/ok'), true);
});

test('Google role persistence distinguishes first-time vs returning users', () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
  };

  assert.equal(getSavedGoogleRole('Priya@Example.com', mockStorage), null);
  saveGoogleRole('Priya@Example.com', 'Data Analyst', mockStorage);
  assert.equal(getSavedGoogleRole('priya@example.com', mockStorage), 'Data Analyst');
  assert.equal(getSavedGoogleRole('other@example.com', mockStorage), null);
});
