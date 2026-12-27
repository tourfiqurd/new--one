import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OtpService,
  emailToRtdbKey,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  validatePasswordStrength,
  verifyPassword,
} from './otpService.ts';

describe('OtpService email normalization and keys', () => {
  it('normalizes and validates email addresses', () => {
    assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');
    assert.equal(isValidEmail('user@example.com'), true);
    assert.equal(isValidEmail('invalid-email'), false);
    assert.equal(isValidEmail(''), false);
  });

  it('produces deterministic safe RTDB keys independent of casing', () => {
    assert.equal(emailToRtdbKey('Admin@School.EDU'), emailToRtdbKey('admin@school.edu'));
    assert.doesNotMatch(emailToRtdbKey('a.b@c.com'), /[.#$\[\]]/);
  });
});

describe('OtpService challenge lifecycle', () => {
  it('issues, verifies once, and rejects reuse', () => {
    const svc = new OtpService({ pepper: 'test-pepper' });
    const req = svc.requestOtp('user@school.edu', 'account_setup', '1.2.3.4', 1000, '482913');
    assert.equal(req.ok, true);
    if (!req.ok) return;

    const okVerify = svc.verifyOtp('user@school.edu', 'account_setup', '482913', 2000);
    assert.equal(okVerify.ok, true);
    if (!okVerify.ok) return;

    const reuse = svc.verifyOtp('user@school.edu', 'account_setup', '482913', 2500);
    assert.equal(reuse.ok, false);
    if (!reuse.ok) assert.equal(reuse.code, 'OTP_USED');

    const grantOk = svc.consumeGrant('user@school.edu', 'account_setup', okVerify.verificationToken, 3000);
    assert.equal(grantOk.ok, true);

    const grantReuse = svc.consumeGrant('user@school.edu', 'account_setup', okVerify.verificationToken, 3500);
    assert.equal(grantReuse.ok, false);
    if (!grantReuse.ok) assert.equal(grantReuse.code, 'TOKEN_USED');
  });

  it('rejects expired OTP codes', () => {
    const svc = new OtpService({ ttlMs: 1000, pepper: 'test-pepper' });
    const req = svc.requestOtp('user@school.edu', 'password_reset', '1.2.3.4', 1000, '112233');
    assert.equal(req.ok, true);
    const expired = svc.verifyOtp('user@school.edu', 'password_reset', '112233', 2500);
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.code, 'OTP_EXPIRED');
  });

  it('enforces resend cooldown and per-email rate limit', () => {
    const svc = new OtpService({
      resendCooldownMs: 60_000,
      maxRequestsPerEmail: 2,
      rateWindowMs: 900_000,
      pepper: 'test-pepper',
    });
    const r1 = svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 1000, '123456');
    assert.equal(r1.ok, true);

    const tooSoon = svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 10_000, '654321');
    assert.equal(tooSoon.ok, false);
    if (!tooSoon.ok) assert.equal(tooSoon.code, 'COOLDOWN');

    const r2 = svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 62_000, '222333');
    assert.equal(r2.ok, true);

    const limited = svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 125_000, '333444');
    assert.equal(limited.ok, false);
    if (!limited.ok) assert.equal(limited.code, 'RATE_LIMITED_EMAIL');
  });

  it('locks challenge after max wrong attempts', () => {
    const svc = new OtpService({ maxVerifyAttempts: 3, pepper: 'test-pepper' });
    svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 1000, '998877');

    assert.equal(svc.verifyOtp('user@school.edu', 'password_reset', '000000', 2000).ok, false);
    assert.equal(svc.verifyOtp('user@school.edu', 'password_reset', '111111', 2100).ok, false);
    const third = svc.verifyOtp('user@school.edu', 'password_reset', '222222', 2200);
    assert.equal(third.ok, false);
    if (!third.ok) assert.equal(third.code, 'TOO_MANY_ATTEMPTS');

    // Even the correct code is now blocked until a fresh OTP is requested
    const blocked = svc.verifyOtp('user@school.edu', 'password_reset', '998877', 2300);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.code, 'TOO_MANY_ATTEMPTS');
  });

  it('enforces per-IP rate limiting', () => {
    const svc = new OtpService({ maxRequestsPerIp: 2, pepper: 'test-pepper' });
    assert.equal(svc.requestOtp('a@school.edu', 'password_reset', '9.9.9.9', 1000, '111111').ok, true);
    assert.equal(svc.requestOtp('b@school.edu', 'password_reset', '9.9.9.9', 2000, '222222').ok, true);
    const r3 = svc.requestOtp('c@school.edu', 'password_reset', '9.9.9.9', 3000, '333333');
    assert.equal(r3.ok, false);
    if (!r3.ok) assert.equal(r3.code, 'RATE_LIMITED_IP');
  });

  it('binds verification grant strictly to email and purpose', () => {
    const svc = new OtpService({ pepper: 'test-pepper' });
    svc.requestOtp('alice@school.edu', 'password_reset', '1.1.1.1', 1000, '555666');
    const v = svc.verifyOtp('alice@school.edu', 'password_reset', '555666', 2000);
    assert.equal(v.ok, true);
    if (!v.ok) return;

    assert.equal(svc.consumeGrant('bob@school.edu', 'password_reset', v.verificationToken, 3000).ok, false);
    assert.equal(svc.consumeGrant('alice@school.edu', 'account_setup', v.verificationToken, 3000).ok, false);
  });

  it('rolls back challenge when mail delivery fails', () => {
    const svc = new OtpService({ resendCooldownMs: 60_000, pepper: 'test-pepper' });
    const first = svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 1000, '123123');
    assert.equal(first.ok, true);
    if (!first.ok) return;
    svc.rollbackChallenge('user@school.edu', 'password_reset', first.challengeId);
    const retry = svc.requestOtp('user@school.edu', 'password_reset', '1.1.1.1', 2000, '456456');
    assert.equal(retry.ok, true);
  });
});

describe('Password validation and scrypt hashing', () => {
  it('validates password strength', () => {
    assert.equal(validatePasswordStrength('short1').ok, false);
    assert.equal(validatePasswordStrength('12345678').ok, false);
    assert.equal(validatePasswordStrength('abcdefgh').ok, false);
    assert.equal(validatePasswordStrength('StrongPass1').ok, true);
  });

  it('hashes and verifies passwords with random salt', async () => {
    const h1 = await hashPassword('StrongPass1');
    const h2 = await hashPassword('StrongPass1');
    assert.notEqual(h1, h2);
    assert.equal(h1.startsWith('scrypt:'), true);
    assert.equal(await verifyPassword('StrongPass1', h1), true);
    assert.equal(await verifyPassword('WrongPass2', h1), false);
  });
});
