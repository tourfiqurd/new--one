import crypto from 'node:crypto';

export interface EncryptedPasswordEnvelope {
  algorithm: 'aes-256-gcm';
  iv: string;
  authTag: string;
  ciphertext: string;
  createdAt: string;
}

const KEY_DERIVATION_LABEL = 'academia-pending-principal-credential-v1';

/**
 * Derives a deterministic 256-bit AES key from server-only environment secret.
 * Never returns or logs raw secret material.
 */
export function resolvePendingCredentialKey(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const source = (env.PENDING_CREDENTIAL_KEY || env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!source) return null;
  return crypto.createHmac('sha256', source).update(KEY_DERIVATION_LABEL).digest();
}

/**
 * Encrypts a pending principal password with AES-256-GCM so it is never stored
 * in plain text in Realtime Database while awaiting Super Admin approval.
 */
export function encryptPendingPassword(
  plainPassword: string,
  key: Buffer
): EncryptedPasswordEnvelope {
  if (!plainPassword) {
    throw new Error('পাসওয়ার্ড খালি হতে পারবে না।');
  }
  if (key.length !== 32) {
    throw new Error('এনক্রিপশন কী সঠিক নয়।');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainPassword, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    algorithm: 'aes-256-gcm',
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Decrypts a pending principal password solely in server memory at approval time.
 */
export function decryptPendingPassword(
  envelope: Partial<EncryptedPasswordEnvelope>,
  key: Buffer
): string {
  if (
    envelope.algorithm !== 'aes-256-gcm' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.authTag !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('সংরক্ষিত ক্রেডেনশিয়াল ফরম্যাট সঠিক নয়।');
  }
  if (key.length !== 32) {
    throw new Error('এনক্রিপশন কী সঠিক নয়।');
  }

  const iv = Buffer.from(envelope.iv, 'base64');
  const authTag = Buffer.from(envelope.authTag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
