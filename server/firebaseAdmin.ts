import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getDatabase, type Database } from 'firebase-admin/database';

const EXPECTED_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  'final-vendor';

const RTDB_URL =
  process.env.FIREBASE_DATABASE_URL ||
  process.env.VITE_FIREBASE_DATABASE_URL ||
  'https://final-vendor-default-rtdb.firebaseio.com';

const ADMIN_APP_NAME = 'academia-admin';

let cachedApp: App | null = null;
let cachedReport: AdminConnectionReport | null = null;

export interface ParsedServiceAccount extends ServiceAccount {
  type?: string;
  project_id: string;
  client_email: string;
  private_key: string;
}

export type AdminConfigErrorCode =
  | 'MISSING'
  | 'INVALID_JSON'
  | 'INVALID_TYPE'
  | 'INCOMPLETE_CREDENTIALS'
  | 'INVALID_PRIVATE_KEY'
  | 'PROJECT_ID_MISMATCH'
  | 'INIT_FAILED';

export interface AdminStatus {
  configured: boolean;
  projectIdMatched: boolean;
  errorCode?: AdminConfigErrorCode;
  error?: string;
}

export interface AdminConnectionReport {
  configured: boolean;
  initialized: boolean;
  projectIdMatched: boolean;
  authPermissionOk: boolean;
  rtdbPermissionOk: boolean;
  checkedAt: string;
  errorCode?: string;
  errorMessage?: string;
  authErrorCode?: string;
  rtdbErrorCode?: string;
}

interface ParseResult {
  ok: true;
  serviceAccount: ParsedServiceAccount;
  projectIdMatched: true;
}

interface ParseFailure {
  ok: false;
  errorCode: AdminConfigErrorCode;
  projectIdMatched: boolean;
  error: string;
}

/**
 * Pure parser/validator for FIREBASE_SERVICE_ACCOUNT_JSON.
 * Never includes raw secret JSON or private_key material in errors.
 */
export function parseServiceAccountJson(
  rawValue: string | undefined,
  expectedProjectId: string = EXPECTED_PROJECT_ID
): ParseResult | ParseFailure {
  const raw = rawValue?.trim();
  if (!raw) {
    return {
      ok: false,
      errorCode: 'MISSING',
      projectIdMatched: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON কনফিগার করা নেই।',
    };
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      errorCode: 'INVALID_JSON',
      projectIdMatched: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON সঠিক JSON ফরম্যাটে নয়।',
    };
  }

  if (!parsedUnknown || typeof parsedUnknown !== 'object' || Array.isArray(parsedUnknown)) {
    return {
      ok: false,
      errorCode: 'INVALID_JSON',
      projectIdMatched: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON একটি বৈধ JSON অবজেক্ট হতে হবে।',
    };
  }

  const parsed = parsedUnknown as Record<string, unknown>;

  if (parsed.type !== undefined && parsed.type !== 'service_account') {
    return {
      ok: false,
      errorCode: 'INVALID_TYPE',
      projectIdMatched: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON অবশ্যই একটি service_account ক্রেডেনশিয়াল হতে হবে।',
    };
  }

  const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
  const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
  const rawPrivateKey = typeof parsed.private_key === 'string' ? parsed.private_key : '';

  if (!projectId || !clientEmail || !rawPrivateKey) {
    return {
      ok: false,
      errorCode: 'INCOMPLETE_CREDENTIALS',
      projectIdMatched: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON অসম্পূর্ণ (project_id, client_email, private_key প্রয়োজন)।',
    };
  }

  const normalizedPrivateKey = rawPrivateKey.replace(/\\n/g, '\n').trim();
  if (
    !normalizedPrivateKey.includes('BEGIN PRIVATE KEY') ||
    !normalizedPrivateKey.includes('END PRIVATE KEY')
  ) {
    return {
      ok: false,
      errorCode: 'INVALID_PRIVATE_KEY',
      projectIdMatched: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON-এর private_key ফরম্যাট সঠিক নয়।',
    };
  }

  const expectedClean = expectedProjectId.trim();
  if (expectedClean && projectId !== expectedClean) {
    return {
      ok: false,
      errorCode: 'PROJECT_ID_MISMATCH',
      projectIdMatched: false,
      error: 'সার্ভিস অ্যাকাউন্টের project_id আপনার Firebase প্রজেক্টের সাথে মিলছে না।',
    };
  }

  return {
    ok: true,
    projectIdMatched: true,
    serviceAccount: {
      ...(typeof parsed.type === 'string' ? { type: parsed.type } : {}),
      project_id: projectId,
      projectId,
      client_email: clientEmail,
      clientEmail,
      private_key: normalizedPrivateKey,
      privateKey: normalizedPrivateKey,
    },
  };
}

export function getFirebaseAdminStatus(): AdminStatus {
  const result = parseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!result.ok) {
    return {
      configured: false,
      projectIdMatched: result.projectIdMatched,
      errorCode: result.errorCode,
      error: result.error,
    };
  }
  return {
    configured: true,
    projectIdMatched: true,
  };
}

function createAdminError(message: string, code: string, statusCode = 503) {
  const err = new Error(message) as Error & { statusCode?: number; code?: string };
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function extractSafeErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return 'UNKNOWN_ERROR';
}

export function getFirebaseAdmin(): { app: App; auth: Auth; db: Database } {
  if (!cachedApp) {
    const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
    if (existing) {
      cachedApp = existing;
    } else {
      const result = parseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      if (!result.ok) {
        throw createAdminError(
          result.error,
          `FIREBASE_ADMIN_${result.errorCode}`,
          503
        );
      }

      try {
        cachedApp = initializeApp(
          {
            credential: cert(result.serviceAccount),
            projectId: result.serviceAccount.project_id,
            databaseURL: RTDB_URL,
          },
          ADMIN_APP_NAME
        );
      } catch {
        throw createAdminError(
          'Firebase Admin SDK চালু করা যায়নি। সার্ভিস অ্যাকাউন্ট JSON ও private_key যাচাই করুন।',
          'FIREBASE_ADMIN_INIT_FAILED',
          503
        );
      }
    }
  }

  return {
    app: cachedApp,
    auth: getAuth(cachedApp),
    db: getDatabase(cachedApp),
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out`) as Error & { code?: string };
      err.code = 'TIMEOUT';
      reject(err);
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Verifies initialization, project match, and read-only IAM permissions for
 * Firebase Authentication and Realtime Database without exposing secrets or data.
 */
export async function verifyFirebaseAdminConnection(): Promise<AdminConnectionReport> {
  const checkedAt = new Date().toISOString();
  const status = getFirebaseAdminStatus();

  if (!status.configured) {
    const report: AdminConnectionReport = {
      configured: false,
      initialized: false,
      projectIdMatched: status.projectIdMatched,
      authPermissionOk: false,
      rtdbPermissionOk: false,
      checkedAt,
      errorCode: status.errorCode,
      errorMessage: status.error,
    };
    cachedReport = report;
    return report;
  }

  let auth: Auth;
  let db: Database;
  try {
    const admin = getFirebaseAdmin();
    auth = admin.auth;
    db = admin.db;
  } catch (err) {
    const report: AdminConnectionReport = {
      configured: true,
      initialized: false,
      projectIdMatched: status.projectIdMatched,
      authPermissionOk: false,
      rtdbPermissionOk: false,
      checkedAt,
      errorCode: extractSafeErrorCode(err),
      errorMessage:
        err instanceof Error ? err.message : 'Firebase Admin SDK চালু করা যায়নি।',
    };
    cachedReport = report;
    return report;
  }

  let authPermissionOk = false;
  let authErrorCode: string | undefined;
  try {
    await withTimeout(auth.listUsers(1), 10000, 'Firebase Auth check');
    authPermissionOk = true;
  } catch (err) {
    authErrorCode = extractSafeErrorCode(err);
  }

  let rtdbPermissionOk = false;
  let rtdbErrorCode: string | undefined;
  try {
    await withTimeout(
      db.ref('approved_institutions').limitToFirst(1).get(),
      10000,
      'Firebase RTDB check'
    );
    rtdbPermissionOk = true;
  } catch (err) {
    rtdbErrorCode = extractSafeErrorCode(err);
  }

  const report: AdminConnectionReport = {
    configured: true,
    initialized: true,
    projectIdMatched: true,
    authPermissionOk,
    rtdbPermissionOk,
    checkedAt,
    ...(authErrorCode ? { authErrorCode } : {}),
    ...(rtdbErrorCode ? { rtdbErrorCode } : {}),
  };
  cachedReport = report;
  return report;
}

export function getCachedAdminConnectionReport(): AdminConnectionReport | null {
  return cachedReport;
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  role: string;
  institutionId?: string;
  status: string;
}

export async function verifyCallerToken(authHeader?: string): Promise<VerifiedCaller> {
  const header = String(authHeader || '').trim();
  if (!header.startsWith('Bearer ')) {
    const err = new Error('অনুমোদন টোকেন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।') as Error & {
      statusCode?: number;
    };
    err.statusCode = 401;
    throw err;
  }
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    throw createAdminError(
      'অনুমোদন টোকেন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।',
      'AUTH_TOKEN_MISSING',
      401
    );
  }
  const { auth, db } = getFirebaseAdmin();
  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken, true);
  } catch (err) {
    const code = extractSafeErrorCode(err);
    const msg =
      code === 'auth/id-token-revoked'
        ? 'আপনার সেশন বাতিল করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
        : 'অবৈধ বা মেয়াদোত্তীর্ণ অনুমোদন টোকেন। অনুগ্রহ করে পুনরায় লগইন করুন।';
    throw createAdminError(msg, code || 'AUTH_TOKEN_INVALID', 401);
  }
  const snap = await db.ref(`users/${decoded.uid}`).get();
  if (!snap.exists()) {
    const err = new Error('ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি।') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }
  const profile = snap.val() as Record<string, unknown>;
  const status = String(profile.status || 'Active');
  if (status !== 'Active') {
    const msg =
      status === 'Blocked'
        ? 'আপনার অ্যাকাউন্টটি ব্লক করা হয়েছে। অধ্যক্ষ বা অ্যাডমিনের সাথে যোগাযোগ করুন।'
        : status === 'Disabled'
          ? 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অধ্যক্ষ বা অ্যাডমিনের সাথে যোগাযোগ করুন।'
          : status === 'Denied'
            ? 'আপনার অ্যাকাউন্টের অ্যাক্সেস বাতিল বা প্রত্যাখ্যান করা হয়েছে।'
            : status === 'Pending'
              ? 'আপনার অ্যাকাউন্টটি এখনো অনুমোদনের অপেক্ষায় (Pending) রয়েছে।'
              : 'আপনার অ্যাকাউন্টটি সক্রিয় নয়।';
    const err = new Error(msg) as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }
  return {
    uid: decoded.uid,
    email: String(decoded.email || profile.email || '').toLowerCase(),
    role: String(profile.role || '').toLowerCase(),
    institutionId: profile.institutionId ? String(profile.institutionId) : undefined,
    status,
  };
}
