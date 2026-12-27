import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getEmailProviderStatus } from './mailer.ts';

describe('getEmailProviderStatus', () => {
  it('returns none when no email provider secrets are set', () => {
    const status = getEmailProviderStatus({});
    assert.equal(status.configured, false);
    assert.equal(status.provider, 'none');
    assert.ok(status.missingKeys.length > 0);
  });

  it('prefers Resend when RESEND_API_KEY is configured', () => {
    const status = getEmailProviderStatus({
      RESEND_API_KEY: 're_test_key',
      BREVO_API_KEY: 'xkeysib_test',
    });
    assert.equal(status.configured, true);
    assert.equal(status.provider, 'resend');
    assert.deepEqual(status.missingKeys, []);
  });

  it('selects Brevo when BREVO_API_KEY is configured without Resend', () => {
    const status = getEmailProviderStatus({
      BREVO_API_KEY: 'xkeysib_test',
    });
    assert.equal(status.configured, true);
    assert.equal(status.provider, 'brevo');
  });

  it('falls back to SMTP when host, user, and pass are set', () => {
    const status = getEmailProviderStatus({
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'user@example.com',
      SMTP_PASS: 'secret',
    });
    assert.equal(status.configured, true);
    assert.equal(status.provider, 'smtp');
  });
});
