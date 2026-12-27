import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signOut,
  type User,
} from 'firebase/auth';
import { get, onValue, push, ref, set, update } from 'firebase/database';
import type { InstitutionRecord, InstitutionStatus } from '../data/portalTypes';
import { auth, getProvisionerAuth, rtdb } from '../lib/firebase';
import { toBengaliDigits } from '../utils/academic';
import {
  extractDivisionFromAddress,
  mapFirebaseAuthErrorToBengali,
  parseBengaliOrLatinNumber,
  rtdbNodeToInstitutionRecord,
  type DbUserProfile,
  type RtdbInstitutionNode,
} from '../utils/authRoles';

export interface SubmitInstitutionPayload {
  institutionName: string;
  institutionType: string;
  eiin: string;
  address: string;
  division?: string;
  district?: string;
  upazila?: string;
  location?: string;
  logoUrl?: string;
  studentCount: string;
  designation: string;
  principalName: string;
  principalPhone: string;
  email: string;
}

export interface InstitutionBucketSnapshot {
  pending: InstitutionRecord[];
  approved: InstitutionRecord[];
  rejected: InstitutionRecord[];
}

function generateInstitutionUniqueId(): string {
  const year = new Date().getFullYear();
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `INS-${year}-${suffix}`;
}

function normalizeDigits(value: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  return value.replace(/[০-৯]/g, (d) => String(bn.indexOf(d)));
}

function formatDateBn(isoDate: string): string {
  return toBengaliDigits(isoDate.slice(0, 10));
}

function extractErrorCode(err: unknown): string | undefined {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  if (err instanceof Error && err.message.includes('PERMISSION_DENIED')) {
    return 'PERMISSION_DENIED';
  }
  return undefined;
}

/**
 * Step 1: Save institution registration request ONLY to `pending_institutions/{uniqueKey}`.
 * Does NOT create any Firebase Authentication account or write to `users`.
 */
export async function submitPendingInstitution(
  payload: SubmitInstitutionPayload
): Promise<{ firebaseKey: string; institutionId: string }> {
  const pendingListRef = ref(rtdb, 'pending_institutions');
  const newRef = push(pendingListRef);
  const firebaseKey = newRef.key;
  if (!firebaseKey) {
    throw new Error('ইউনিক আবেদন আইডি তৈরি করা যায়নি।');
  }

  const nowIso = new Date().toISOString();
  const institutionId = generateInstitutionUniqueId();
  const normalizedEiin = normalizeDigits(payload.eiin.trim());
  const normalizedPhone = normalizeDigits(payload.principalPhone.trim()).replace(/[\s-]/g, '');

  const record: RtdbInstitutionNode = {
    id: firebaseKey,
    institutionId,
    institutionName: payload.institutionName.trim(),
    institutionType: payload.institutionType.trim(),
    eiin: normalizedEiin,
    address: payload.address.trim(),
    division: payload.division?.trim() || extractDivisionFromAddress(payload.address),
    ...(payload.district?.trim() ? { district: payload.district.trim() } : {}),
    ...(payload.upazila?.trim() ? { upazila: payload.upazila.trim() } : {}),
    ...(payload.location?.trim() ? { location: payload.location.trim() } : {}),
    ...(payload.logoUrl?.trim() ? { logoUrl: payload.logoUrl.trim() } : {}),
    studentCount: parseBengaliOrLatinNumber(payload.studentCount),
    designation: payload.designation.trim() || 'অধ্যক্ষ / প্রধান শিক্ষক',
    principalName: payload.principalName.trim(),
    principalPhone: normalizedPhone,
    email: payload.email.trim().toLowerCase(),
    status: 'Pending',
    createdAt: nowIso,
    registeredAt: formatDateBn(nowIso),
    source: 'firebase',
  };

  try {
    await set(newRef, record);
    return { firebaseKey, institutionId };
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

/**
 * Subscribe to real-time changes across pending, approved, and rejected institution nodes.
 */
export function subscribeInstitutions(
  onUpdate: (snapshot: InstitutionBucketSnapshot) => void,
  onError?: (message: string) => void
): () => void {
  const buckets: InstitutionBucketSnapshot = {
    pending: [],
    approved: [],
    rejected: [],
  };

  const emit = () => {
    onUpdate({
      pending: [...buckets.pending],
      approved: [...buckets.approved],
      rejected: [...buckets.rejected],
    });
  };

  const mapSnapshot = (
    raw: Record<string, Partial<RtdbInstitutionNode>> | null,
    fallbackStatus: InstitutionStatus
  ): InstitutionRecord[] => {
    if (!raw || typeof raw !== 'object') return [];
    return Object.entries(raw)
      .map(([key, value]) => rtdbNodeToInstitutionRecord(key, value ?? {}, fallbackStatus))
      .reverse();
  };

  const handleErr = (err: unknown) => {
    if (onError) {
      onError(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
    }
  };

  const unsubPending = onValue(
    ref(rtdb, 'pending_institutions'),
    (snap) => {
      buckets.pending = mapSnapshot(snap.val(), 'Pending');
      emit();
    },
    handleErr
  );

  const unsubApproved = onValue(
    ref(rtdb, 'approved_institutions'),
    (snap) => {
      buckets.approved = mapSnapshot(snap.val(), 'Approved');
      emit();
    },
    handleErr
  );

  const unsubRejected = onValue(
    ref(rtdb, 'rejected_institutions'),
    (snap) => {
      buckets.rejected = mapSnapshot(snap.val(), 'Rejected');
      emit();
    },
    handleErr
  );

  return () => {
    unsubPending();
    unsubApproved();
    unsubRejected();
  };
}

/**
 * Read a user's profile and assigned role from `users/{uid}` in Realtime Database.
 */
export async function getUserProfile(uid: string): Promise<DbUserProfile | null> {
  const snap = await get(ref(rtdb, `users/${uid}`));
  if (!snap.exists()) return null;
  return snap.val() as DbUserProfile;
}

/**
 * Step 2 (Approve):
 * 1. Read complete record from `pending_institutions/{id}`.
 * 2. Create Principal's Firebase Auth account via secondary app (keeps Super Admin signed in).
 * 3. Write `users/{principalUid}` with `role: 'principal'` (NO password stored!).
 * 4. Write complete record to `approved_institutions/{id}` with approval metadata (NO password stored!).
 * 5. Remove `pending_institutions/{id}` ONLY after the approved record write succeeds.
 */
export async function approvePendingInstitution(
  firebaseKey: string,
  principalPassword: string
): Promise<{ principalUid: string; email: string; institutionName: string }> {
  const pendingRef = ref(rtdb, `pending_institutions/${firebaseKey}`);
  const pendingSnap = await get(pendingRef);
  if (!pendingSnap.exists()) {
    throw new Error('অপেক্ষমাণ আবেদনটি ডাটাবেসে পাওয়া যায়নি। অনুগ্রহ করে পেজটি রিফ্রেশ করুন।');
  }

  const pendingData = pendingSnap.val() as RtdbInstitutionNode;
  const email = (pendingData.email || '').trim().toLowerCase();
  if (!email) {
    throw new Error('এই প্রতিষ্ঠানের আবেদনে কোনো বৈধ ইমেইল ঠিকানা পাওয়া যায়নি।');
  }

  const provisionerAuth = getProvisionerAuth();
  let createdUser: User | null = null;

  try {
    const credential = await createUserWithEmailAndPassword(
      provisionerAuth,
      email,
      principalPassword
    );
    createdUser = credential.user;

    const nowIso = new Date().toISOString();
    const userProfile: DbUserProfile = {
      uid: createdUser.uid,
      email,
      role: 'principal',
      name: pendingData.principalName || 'অধ্যক্ষ',
      phone: pendingData.principalPhone || '',
      institutionId: pendingData.institutionId || firebaseKey,
      institutionName: pendingData.institutionName || '',
      status: 'Active',
      createdAt: nowIso,
    };

    const approvedRecord: RtdbInstitutionNode = {
      ...pendingData,
      id: firebaseKey,
      status: 'Approved',
      approvedAt: nowIso,
      principalUid: createdUser.uid,
      source: 'firebase',
    };

    const instId = pendingData.institutionId || firebaseKey;
    const instKey = instId.trim().replace(/[.#$[\]/\s]+/g, '_') || 'default_institution';
    // Atomically move from pending -> approved, seed basic settings, and create users/{uid}
    const updates: Record<string, unknown> = {
      [`approved_institutions/${firebaseKey}`]: approvedRecord,
      [`users/${createdUser.uid}`]: userProfile,
      [`pending_institutions/${firebaseKey}`]: null,
      [`institutions_data/${instKey}/settings/schoolName`]: pendingData.institutionName || '',
      [`institutions_data/${instKey}/settings/eiin`]: pendingData.eiin || '',
      [`institutions_data/${instKey}/settings/address`]: pendingData.address || '',
      [`institutions_data/${instKey}/settings/phone`]: pendingData.principalPhone || '',
      [`institutions_data/${instKey}/settings/email`]: email,
      ...(pendingData.division
        ? { [`institutions_data/${instKey}/settings/division`]: pendingData.division }
        : {}),
      ...(pendingData.district
        ? { [`institutions_data/${instKey}/settings/district`]: pendingData.district }
        : {}),
      ...(pendingData.upazila
        ? { [`institutions_data/${instKey}/settings/upazila`]: pendingData.upazila }
        : {}),
      ...(pendingData.location
        ? { [`institutions_data/${instKey}/settings/location`]: pendingData.location }
        : {}),
      ...(pendingData.logoUrl
        ? { [`institutions_data/${instKey}/settings/logoUrl`]: pendingData.logoUrl }
        : {}),
    };
    await update(ref(rtdb), updates);

    return {
      principalUid: createdUser.uid,
      email,
      institutionName: pendingData.institutionName || '',
    };
  } catch (err) {
    // If Auth user was created but subsequent atomic RTDB write failed, roll back Auth account
    if (createdUser) {
      await deleteUser(createdUser).catch(() => {});
    }
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  } finally {
    await signOut(provisionerAuth).catch(() => {});
  }
}

/**
 * Step 2 (Reject):
 * 1. Read complete record from `pending_institutions/{id}`.
 * 2. Atomically move record to `rejected_institutions/{id}` with rejection reason & timestamp
 *    and delete from `pending_institutions/{id}`.
 * Does NOT create any Authentication account or `users` record.
 */
export async function rejectPendingInstitution(
  firebaseKey: string,
  reason: string
): Promise<void> {
  const pendingRef = ref(rtdb, `pending_institutions/${firebaseKey}`);
  const pendingSnap = await get(pendingRef);
  if (!pendingSnap.exists()) {
    throw new Error('অপেক্ষমাণ আবেদনটি ডাটাবেসে পাওয়া যায়নি।');
  }

  const pendingData = pendingSnap.val() as RtdbInstitutionNode;
  const nowIso = new Date().toISOString();

  const rejectedRecord: RtdbInstitutionNode = {
    ...pendingData,
    id: firebaseKey,
    status: 'Rejected',
    rejectionReason: reason.trim() || 'তথ্য অসম্পূর্ণ।',
    rejectedAt: nowIso,
    source: 'firebase',
  };

  try {
    const updates: Record<string, unknown> = {
      [`rejected_institutions/${firebaseKey}`]: rejectedRecord,
      [`pending_institutions/${firebaseKey}`]: null,
    };
    await update(ref(rtdb), updates);
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

export async function updateApprovedInstitutionStatus(
  firebaseKey: string,
  status: 'Approved' | 'Suspended'
): Promise<void> {
  try {
    await update(ref(rtdb, `approved_institutions/${firebaseKey}`), { status });
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

export async function sendPrincipalPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}
