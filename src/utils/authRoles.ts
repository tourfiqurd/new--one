import type { InstitutionRecord, InstitutionStatus } from '../data/portalTypes';
import { getDefaultTabPath, type PortalRoleId } from '../data/rolesConfig';

export type DbUserRole =
  | 'super_admin'
  | 'principal'
  | 'secretary'
  | 'teacher'
  | 'student'
  | 'guardian';

export type SecretaryStatus = 'Pending' | 'Active' | 'Blocked' | 'Disabled' | 'Denied';

export interface DbUserProfile {
  uid: string;
  email: string;
  role: DbUserRole;
  name?: string;
  phone?: string;
  photoUrl?: string;
  institutionId?: string;
  institutionName?: string;
  createdByPrincipalUid?: string;
  status?:
    | 'Active'
    | 'Inactive'
    | 'Locked'
    | 'Blocked'
    | 'Disabled'
    | 'Denied'
    | 'Pending'
    | 'PendingVerification';
  emailVerified?: boolean;
  verificationMethod?: 'firebase' | 'otp' | 'manual';
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt?: string;
}

export interface RtdbInstitutionNode {
  id?: string;
  institutionId: string;
  institutionName: string;
  institutionType: string;
  eiin: string;
  address: string;
  division?: string;
  district?: string;
  upazila?: string;
  location?: string;
  logoUrl?: string;
  studentCount?: string | number;
  designation?: string;
  principalName: string;
  principalPhone: string;
  email: string;
  status: InstitutionStatus;
  createdAt: string;
  registeredAt: string;
  approvedAt?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  principalUid?: string;
  infoRequestNote?: string;
  hasRegistrationPassword?: boolean;
  source?: 'firebase';
}

const DB_ROLE_TO_PORTAL_ID: Record<DbUserRole, PortalRoleId> = {
  super_admin: 'super-admin',
  principal: 'principal',
  secretary: 'principal',
  teacher: 'teacher',
  student: 'student',
  guardian: 'guardian',
};

const PORTAL_ID_TO_DB_ROLE: Record<PortalRoleId, DbUserRole> = {
  'super-admin': 'super_admin',
  principal: 'principal',
  teacher: 'teacher',
  student: 'student',
  guardian: 'guardian',
};

export function normalizeDbRoleToPortalId(rawRole: unknown): PortalRoleId | null {
  if (typeof rawRole !== 'string') return null;
  const cleaned = rawRole.trim().toLowerCase();
  if (cleaned in DB_ROLE_TO_PORTAL_ID) {
    return DB_ROLE_TO_PORTAL_ID[cleaned as DbUserRole];
  }
  if (cleaned === 'super-admin') {
    return 'super-admin';
  }
  return null;
}

export function toDbRole(roleId: PortalRoleId): DbUserRole {
  return PORTAL_ID_TO_DB_ROLE[roleId];
}

export function getRedirectPathForRole(role: DbUserRole | PortalRoleId): string {
  const portalId = normalizeDbRoleToPortalId(role);
  if (!portalId) return '/login';
  return getDefaultTabPath(portalId);
}

export function canAccessRoleDashboard(
  authenticatedRoleId: PortalRoleId | null,
  requestedRoleId: PortalRoleId
): boolean {
  if (!authenticatedRoleId) return false;
  return authenticatedRoleId === requestedRoleId;
}

export function validateApprovalPassword(password: string): string | null {
  const trimmed = password.trim();
  if (trimmed.length < 8) {
    return 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';
  }
  if (!/[A-Za-z]/.test(trimmed) || !/\d/.test(trimmed)) {
    return 'পাসওয়ার্ডে অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।';
  }
  return null;
}

export function generateStrongTempPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%';
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(Math.max(12, length));
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure random generator is unavailable in this environment.');
  }

  const chars: string[] = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = 4; i < bytes.length; i++) {
    chars.push(all[bytes[i] % all.length]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function mapFirebaseAuthErrorToBengali(code: string | undefined): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/invalid-email':
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/user-disabled':
      return 'এই অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। সুপার এডমিনের সাথে যোগাযোগ করুন।';
    case 'auth/too-many-requests':
      return 'অতিরিক্ত ব্যর্থ চেষ্টার কারণে অ্যাকাউন্ট সাময়িকভাবে সীমিত করা হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল ঠিকানাটি ইতোমধ্যে Firebase Authentication-এ নিবন্ধিত রয়েছে।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ডটি যথেষ্ট শক্তিশালী নয়। কমপক্ষে ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড ব্যবহার করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    case 'auth/operation-not-allowed':
      return 'Firebase Authentication-এ ইমেইল/পাসওয়ার্ড সাইন-ইন চালু করা নেই। Firebase Console থেকে এটি চালু করুন।';
    case 'auth/requires-recent-login':
      return 'নিরাপত্তার স্বার্থে অনুগ্রহ করে পুনরায় লগইন করে চেষ্টা করুন।';
    case 'auth/invalid-action-code':
      return 'যাচাইকরণ বা রিসেট লিংকটি সঠিক নয় অথবা ইতোমধ্যে ব্যবহৃত হয়েছে।';
    case 'auth/expired-action-code':
      return 'যাচাইকরণ বা রিসেট লিংকটির মেয়াদ শেষ হয়ে গেছে। নতুন লিংক পাঠান।';
    case 'PERMISSION_DENIED':
    case 'permission-denied':
      return 'ডাটাবেস অ্যাক্সেসের অনুমতি নেই। Firebase Realtime Database rules যাচাই করুন।';
    default:
      return 'প্রক্রিয়াটি সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
}

export function normalizeInstitutionType(
  rawType: string
): InstitutionRecord['type'] {
  if (
    rawType === 'স্কুল' ||
    rawType === 'কলেজ' ||
    rawType === 'স্কুল ও কলেজ' ||
    rawType === 'মাদ্রাসা'
  ) {
    return rawType;
  }
  return 'স্কুল';
}

export function parseBengaliOrLatinNumber(value: string | number | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value !== 'string') return 0;
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  const normalized = value
    .replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)))
    .replace(/[^\d]/g, '');
  const parsed = Number.parseInt(normalized, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function extractDivisionFromAddress(address: string): string {
  const divisions = [
    'ঢাকা',
    'চট্টগ্রাম',
    'রাজশাহী',
    'খুলনা',
    'বরিশাল',
    'সিলেট',
    'রংপুর',
    'ময়মনসিংহ',
  ];
  for (const div of divisions) {
    if (address.includes(div)) return div;
  }
  return 'বাংলাদেশ';
}

export function rtdbNodeToInstitutionRecord(
  firebaseKey: string,
  node: Partial<RtdbInstitutionNode>,
  fallbackStatus: InstitutionStatus
): InstitutionRecord {
  const address = typeof node.address === 'string' ? node.address : '';
  return {
    id: firebaseKey,
    institutionId: node.institutionId || firebaseKey,
    name: node.institutionName || 'অজানা প্রতিষ্ঠান',
    type: normalizeInstitutionType(node.institutionType || 'স্কুল'),
    eiin: node.eiin || '------',
    division: node.division || extractDivisionFromAddress(address),
    district: node.district,
    upazila: node.upazila,
    location: node.location,
    logoUrl: node.logoUrl,
    address,
    phone: node.principalPhone || '',
    email: node.email || '',
    principalName: node.principalName || '',
    principalPhone: node.principalPhone || '',
    registeredAt: node.registeredAt || (node.createdAt ? node.createdAt.slice(0, 10) : ''),
    status: node.status || fallbackStatus,
    studentCount: parseBengaliOrLatinNumber(node.studentCount),
    teacherCount: 0,
    documents: ['অনলাইন নিবন্ধন আবেদনপত্র'],
    hasRegistrationPassword: Boolean(node.hasRegistrationPassword),
    rejectionReason: node.rejectionReason,
    infoRequestNote: node.infoRequestNote,
  };
}
