import test from 'node:test';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { getTrustedClientIp, hmacSha256Hex, readBodyLimited, validateApplication } from './validation.mjs';

const good = {
  name: 'Тестовый посетитель',
  phone: '+7 (999) 123-45-67',
  direction_id: 'b8a3a4a8-2e81-4a6e-9b5d-0fb2e8a17a5c',
  direction_name: 'Йога',
  preferred_contact_time: 'Вечером · 17:00–21:00',
  consent_given: true,
};

test('accepts valid request and returns only allowed application fields', () => {
  const result = validateApplication(good);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.value, {
    name: good.name, phone: good.phone, directionId: good.direction_id,
    directionName: good.direction_name, preferredContactTime: good.preferred_contact_time, consentGiven: true,
  });
  assert.equal('status' in result.value, false);
  assert.equal('user_id' in result.value, false);
});

test('requires explicit boolean consent', () => {
  for (const consent of [undefined, false, 'true', 1]) {
    assert.ok(validateApplication({ ...good, consent_given: consent }).error);
  }
});

test('rejects malformed types, UUIDs, overlong fields, and invalid phone numbers', () => {
  assert.ok(validateApplication(null).error);
  assert.ok(validateApplication({ ...good, name: 8 }).error);
  assert.ok(validateApplication({ ...good, name: 'A'.repeat(101) }).error);
  assert.ok(validateApplication({ ...good, phone: 'abcdefghijk' }).error);
  assert.ok(validateApplication({ ...good, direction_id: 'not-a-uuid' }).error);
  assert.ok(validateApplication({ ...good, direction_name: '' }).error);
  assert.ok(validateApplication({ ...good, preferred_contact_time: 'x'.repeat(81) }).error);
});

test('allows null direction id but validates UUIDs and rejects privileged fields', () => {
  assert.equal(validateApplication({ ...good, direction_id: null }).value.directionId, null);
  assert.ok(validateApplication({ ...good, direction_id: 'not-a-uuid' }).error);
  assert.ok(validateApplication({ ...good, status: 'DONE' }).error);
  assert.ok(validateApplication({ ...good, user_id: 'attacker' }).error);
});

test('uses trusted right-most proxy IP and validates addresses', () => {
  assert.equal(getTrustedClientIp(new Headers({ 'x-forwarded-for': '198.51.100.9, 203.0.113.7' })), '203.0.113.7');
  assert.equal(getTrustedClientIp(new Headers({ 'cf-connecting-ip': '192.0.2.10' })), '192.0.2.10');
  assert.equal(getTrustedClientIp(new Headers({ 'x-real-ip': '2001:db8::1' })), '2001:db8::1');
  assert.equal(getTrustedClientIp(new Headers({ 'cf-connecting-ip': '999.1.1.1' })), null);
  assert.equal(getTrustedClientIp(new Headers()), null);
});

test('reads bounded request streams and rejects oversized bodies', async () => {
  const accepted = await readBodyLimited(new Request('http://localhost', { method: 'POST', body: JSON.stringify(good) }), 8192);
  assert.equal(accepted.body, JSON.stringify(good));
  const oversized = await readBodyLimited(new Request('http://localhost', { method: 'POST', body: 'x'.repeat(20) }), 10);
  assert.equal(oversized.tooLarge, true);
});

test('computes standard HMAC-SHA256 hex digest and rejects weak secret', async () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const message = '198.51.100.9';
  const digest = await hmacSha256Hex(secret, message);
  assert.equal(digest, createHmac('sha256', secret).update(message).digest('hex'));
  assert.match(digest, /^[a-f0-9]{64}$/);
  await assert.rejects(() => hmacSha256Hex('too-short', message), /at least 32 bytes/);
});
