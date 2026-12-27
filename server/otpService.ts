import crypto from 'node:crypto';

export type OtpPurpose = 'account_setup' | 'password_reset';

export interface OtpChallenge {
  id: string;
  email: string;
  purpose: OtpPurpose;
  salt: string;
  otpHash: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  used: boolean;
}

export interface VerificationGrant {
  email: string;
  purpose: OtpPurpose;
  tokenHash: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

export interface OtpConfig {
  ttlMs: number;
  resendCooldownMs: number;
  rateWindowMs: number;
  maxRequestsPerEmail: number;
  maxRequestsPerIp: number;
  maxVerifyAttempts: number;
  grantTtlMs: number;
  pepper: string;
}

export interface OtpRequestResult {
  ok: true;
  code: string;
  challengeId: string;
  expiresAt: number;
  resendAvailableAt: number;
}

export interface OtpErrorResult {
  ok: false;
  status: number;
  code:
    | 'INVALID_EMAIL'
    | 'INVALID_PURPOSE'
    | 'COOLDOWN'
    | 'RATE_LIMITED_EMAIL'
    | 'RATE_LIMITED_IP'
    | 'CHALLENGE_NOT_FOUND'
    | 'OTP_EXPIRED'
    | 'OTP_USED'
    | 'TOO_MANY_ATTEMPTS'
    | 'OTP_MISMATCH'
    | 'INVALID_TOKEN'
    | 'TOKEN_EXPIRED'
    | 'TOKEN_USED'
    | 'WEAK_PASSWORD';
  message: string;
  retryAfterSec?: number;
}

export interface OtpVerifyResult {
  ok: true;
  verificationToken: string;
  expiresAt: number;
}

export interface GrantCheckResult {
  ok: true;
  email: string;
  purpose: OtpPurpose;
}

const DEFAULT_CONFIG: Omit<OtpConfig, 'pepper'> = {
  ttlMs: 10 * 60 * 1000, // 10 minutes
  resendCooldownMs: 60 * 1000, // 60 seconds
  rateWindowMs: 15 * 60 * 1000, // 15 minutes
  maxRequestsPerEmail: 5,
  maxRequestsPerIp: 20,
  maxVerifyAttempts: 5,
  grantTtlMs: 15 * 60 * 1000, // 15 minutes
};

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export function emailToRtdbKey(email: string): string {
  const normalized = normalizeEmail(email);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function validatePasswordStrength(password: string): { ok: true } | { ok: false; message: string } {
  const value = String(password || '');
  if (value.length < 8) {
    return { ok: false, message: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' };
  }
  if (value.length > 128) {
    return { ok: false, message: 'পাসওয়ার্ড ১২৮ অক্ষরের বেশি হতে পারবে না।' };
  }
  if (!/[A-Za-z]/.test(value)) {
    return { ok: false, message: 'পাসওয়ার্ডে অন্তত একটি ইংরেজি অক্ষর (A–Z বা a–z) থাকতে হবে।' };
  }
  if (!/[0-9]/.test(value)) {
    return { ok: false, message: 'পাসওয়ার্ডে অন্তত একটি সংখ্যা (0–9) থাকতে হবে।' };
  }
  return { ok: true };
}

export function hmacHash(value: string, salt: string, pepper: string): string {
  return crypto
    .createHmac('sha256', `${pepper}:${salt}`)
    .update(value)
    .digest('hex');
}

export function safeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return safeHexEqual(derived.toString('hex'), expectedHex);
}

export class OtpService {
  private readonly config: OtpConfig;
  private readonly challengesByKey = new Map<string, OtpChallenge>();
  private readonly emailRequestLog = new Map<string, number[]>();
  private readonly ipRequestLog = new Map<string, number[]>();
  private readonly grantsByHash = new Map<string, VerificationGrant>();

  constructor(partialConfig: Partial<OtpConfig> = {}) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...partialConfig,
      pepper: partialConfig.pepper || process.env.OTP_PEPPER || crypto.randomBytes(32).toString('hex'),
    };
  }

  private challengeKey(email: string, purpose: OtpPurpose): string {
    return `${purpose}:${normalizeEmail(email)}`;
  }

  private pruneWindow(timestamps: number[], now: number): number[] {
    const cutoff = now - this.config.rateWindowMs;
    return timestamps.filter((ts) => ts > cutoff);
  }

  private cleanupExpired(now: number): void {
    for (const [key, ch] of this.challengesByKey.entries()) {
      if (ch.expiresAt + this.config.rateWindowMs < now) {
        this.challengesByKey.delete(key);
      }
    }
    for (const [hash, grant] of this.grantsByHash.entries()) {
      if (grant.expiresAt < now || grant.used) {
        this.grantsByHash.delete(hash);
      }
    }
  }

  requestOtp(
    rawEmail: string,
    purpose: OtpPurpose,
    clientIp: string,
    now: number = Date.now(),
    fixedCode?: string
  ): OtpRequestResult | OtpErrorResult {
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_EMAIL',
        message: 'সঠিক ইমেইল ঠিকানা লিখুন।',
      };
    }
    if (purpose !== 'account_setup' && purpose !== 'password_reset') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PURPOSE',
        message: 'যাচাইকরণের ধরন সঠিক নয়।',
      };
    }

    this.cleanupExpired(now);

    const ipKey = String(clientIp || 'unknown').trim();
    const recentIp = this.pruneWindow(this.ipRequestLog.get(ipKey) || [], now);
    if (recentIp.length >= this.config.maxRequestsPerIp) {
      const retryAfterSec = Math.max(1, Math.ceil((recentIp[0] + this.config.rateWindowMs - now) / 1000));
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED_IP',
        message: 'অনেকবার অনুরোধ করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
        retryAfterSec,
      };
    }

    const recentEmail = this.pruneWindow(this.emailRequestLog.get(email) || [], now);
    if (recentEmail.length >= this.config.maxRequestsPerEmail) {
      const retryAfterSec = Math.max(1, Math.ceil((recentEmail[0] + this.config.rateWindowMs - now) / 1000));
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED_EMAIL',
        message: 'এই ইমেইলে স্বল্প সময়ে অনেকগুলো OTP পাঠানো হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।',
        retryAfterSec,
      };
    }

    const key = this.challengeKey(email, purpose);
    const existing = this.challengesByKey.get(key);
    if (existing && !existing.used && now - existing.createdAt < this.config.resendCooldownMs) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((existing.createdAt + this.config.resendCooldownMs - now) / 1000)
      );
      return {
        ok: false,
        status: 429,
        code: 'COOLDOWN',
        message: `পুনরায় OTP পাঠাতে অনুগ্রহ করে ${retryAfterSec} সেকেন্ড অপেক্ষা করুন।`,
        retryAfterSec,
      };
    }

    const code = fixedCode ?? generateSixDigitOtp();
    const salt = crypto.randomBytes(16).toString('hex');
    const challenge: OtpChallenge = {
      id: crypto.randomUUID(),
      email,
      purpose,
      salt,
      otpHash: hmacHash(code, salt, this.config.pepper),
      createdAt: now,
      expiresAt: now + this.config.ttlMs,
      attempts: 0,
      maxAttempts: this.config.maxVerifyAttempts,
      used: false,
    };

    this.challengesByKey.set(key, challenge);
    this.emailRequestLog.set(email, [...recentEmail, now]);
    this.ipRequestLog.set(ipKey, [...recentIp, now]);

    return {
      ok: true,
      code,
      challengeId: challenge.id,
      expiresAt: challenge.expiresAt,
      resendAvailableAt: now + this.config.resendCooldownMs,
    };
  }

  /** Rolls back the active challenge if SMTP delivery fails so the user can retry immediately. */
  rollbackChallenge(rawEmail: string, purpose: OtpPurpose, challengeId: string): void {
    const email = normalizeEmail(rawEmail);
    const key = this.challengeKey(email, purpose);
    const existing = this.challengesByKey.get(key);
    if (existing && existing.id === challengeId) {
      this.challengesByKey.delete(key);
    }
    const emailLog = this.emailRequestLog.get(email);
    if (emailLog && emailLog.length > 0) {
      this.emailRequestLog.set(email, emailLog.slice(0, -1));
    }
  }

  verifyOtp(
    rawEmail: string,
    purpose: OtpPurpose,
    rawCode: string,
    now: number = Date.now()
  ): OtpVerifyResult | OtpErrorResult {
    const email = normalizeEmail(rawEmail);
    const code = String(rawCode || '').trim();
    if (!isValidEmail(email)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_EMAIL',
        message: 'সঠিক ইমেইল ঠিকানা লিখুন।',
      };
    }

    const key = this.challengeKey(email, purpose);
    const challenge = this.challengesByKey.get(key);
    if (!challenge) {
      return {
        ok: false,
        status: 404,
        code: 'CHALLENGE_NOT_FOUND',
        message: 'কোনো সক্রিয় OTP পাওয়া যায়নি। প্রথমে নতুন OTP অনুরোধ করুন।',
      };
    }
    if (challenge.used) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_USED',
        message: 'এই OTP কোডটি ইতোমধ্যে ব্যবহৃত হয়েছে। নতুন OTP অনুরোধ করুন।',
      };
    }
    if (now > challenge.expiresAt) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_EXPIRED',
        message: 'OTP কোডের মেয়াদ শেষ হয়ে গেছে। নতুন OTP পাঠান।',
      };
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      return {
        ok: false,
        status: 429,
        code: 'TOO_MANY_ATTEMPTS',
        message: 'অনেকবার ভুল OTP দেওয়া হয়েছে। নিরাপত্তার কারণে নতুন OTP অনুরোধ করুন।',
      };
    }

    const expected = challenge.otpHash;
    const actual = hmacHash(code, challenge.salt, this.config.pepper);
    if (!/^\d{6}$/.test(code) || !safeHexEqual(actual, expected)) {
      challenge.attempts += 1;
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      return {
        ok: false,
        status: remaining === 0 ? 429 : 400,
        code: remaining === 0 ? 'TOO_MANY_ATTEMPTS' : 'OTP_MISMATCH',
        message:
          remaining === 0
            ? 'অনেকবার ভুল OTP দেওয়া হয়েছে। নতুন OTP অনুরোধ করুন।'
            : `ভুল OTP কোড। আরও ${remaining} বার চেষ্টা করা যাবে।`,
      };
    }

    challenge.used = true;
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hmacHash(verificationToken, 'grant', this.config.pepper);
    const expiresAt = now + this.config.grantTtlMs;
    this.grantsByHash.set(tokenHash, {
      email,
      purpose,
      tokenHash,
      createdAt: now,
      expiresAt,
      used: false,
    });

    return {
      ok: true,
      verificationToken,
      expiresAt,
    };
  }

  consumeGrant(
    rawEmail: string,
    purpose: OtpPurpose,
    verificationToken: string,
    now: number = Date.now()
  ): GrantCheckResult | OtpErrorResult {
    const email = normalizeEmail(rawEmail);
    const token = String(verificationToken || '').trim();
    if (!token) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_TOKEN',
        message: 'ইমেইল যাচাইকরণ টোকেন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় OTP যাচাই করুন।',
      };
    }

    const tokenHash = hmacHash(token, 'grant', this.config.pepper);
    const grant = this.grantsByHash.get(tokenHash);
    if (!grant || grant.email !== email || grant.purpose !== purpose) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_TOKEN',
        message: 'যাচাইকরণ টোকেন অবৈধ। অনুগ্রহ করে পুনরায় ইমেইল যাচাই করুন।',
      };
    }
    if (grant.used) {
      return {
        ok: false,
        status: 400,
        code: 'TOKEN_USED',
        message: 'এই যাচাইকরণ সেশনটি ইতোমধ্যে ব্যবহৃত হয়েছে।',
      };
    }
    if (now > grant.expiresAt) {
      return {
        ok: false,
        status: 400,
        code: 'TOKEN_EXPIRED',
        message: 'যাচাইকরণ সেশনের মেয়াদ শেষ হয়েছে। আবার OTP যাচাই করুন।',
      };
    }

    grant.used = true;
    return {
      ok: true,
      email: grant.email,
      purpose: grant.purpose,
    };
  }

  /** Restores a consumed grant if downstream account activation fails transiently. */
  releaseGrant(verificationToken: string): void {
    const tokenHash = hmacHash(String(verificationToken || '').trim(), 'grant', this.config.pepper);
    const grant = this.grantsByHash.get(tokenHash);
    if (grant) {
      grant.used = false;
    }
  }
}
