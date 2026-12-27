import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  decryptPendingPassword,
  encryptPendingPassword,
  resolvePendingCredentialKey,
} from './pendingCredentials.ts';

describe('pendingCredentials AES-256-GCM envelope', () => {
  const sampleEnv = {
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: 'demo-proj', client_email: 'a@b.c' }),
  };

  it('derives deterministic 32-byte key from server secret and returns null when missing', () => {
    const key1 = resolvePendingCredentialKey(sampleEnv);
    const key2 = resolvePendingCredentialKey(sampleEnv);
    assert.ok(key1 && key2);
    assert.equal(key1.length, 32);
    assert.ok(key1.equals(key2));
    assert.equal(resolvePendingCredentialKey({}), null);
  });

  it('encrypts and decrypts password without exposing plaintext', () => {
    const key = resolvePendingCredentialKey(sampleEnv)!;
    const secretPw = 'Principal@2026!';
    const env = encryptPendingPassword(secretPw, key);

    assert.equal(env.algorithm, 'aes-256-gcm');
    assert.ok(!env.ciphertext.includes(secretPw));
    assert.equal(decryptPendingPassword(env, key), secretPw);
  });

  it('uses unique random IV on each encryption', () => {
    const key = resolvePendingCredentialKey(sampleEnv)!;
    const env1 = encryptPendingPassword('SamePassword1!', key);
    const env2 = encryptPendingPassword('SamePassword1!', key);
    assert.notEqual(env1.iv, env2.iv);
    assert.notEqual(env1.ciphertext, env2.ciphertext);
  });

  it('rejects tampered ciphertext and wrong decryption keys', () => {
    const key = resolvePendingCredentialKey(sampleEnv)!;
    const wrongKey = crypto.randomBytes(32);
    const env = encryptPendingPassword('StrongPass123', key);

    assert.throws(() => decryptPendingPassword(env, wrongKey));

    const tampered = {
      ...env,
      ciphertext: Buffer.from(Buffer.from(env.ciphertext, 'base64').map((b) => b ^ 1)).toString(
        'base64'
      ),
    };
    assert.throws(() => decryptPendingPassword(tampered, key));
  });
});
