import {
  createUserWithEmailAndPassword,
  deleteUser,
  signOut,
  type User,
} from 'firebase/auth';
import { onValue, ref, remove, set, update } from 'firebase/database';
import type {
  PlatformUser,
  SchoolSettings,
  StudentRecord,
  TeacherRecord,
} from '../data/portalTypes';
import { getProvisionerAuth, rtdb } from '../lib/firebase';
import {
  mapFirebaseAuthErrorToBengali,
  normalizeDbRoleToPortalId,
  type DbUserProfile,
} from '../utils/authRoles';
import {
  normalizeWorkspaceSnapshot,
  sanitizeRtdbKey,
  stripUndefinedDeep,
  type NormalizedInstitutionWorkspace,
} from '../utils/rtdbHelpers';

function extractErrorCode(err: unknown): string | undefined {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  if (err instanceof Error && err.message.includes('PERMISSION_DENIED')) {
    return 'PERMISSION_DENIED';
  }
  return undefined;
}

export function getInstitutionDataPath(institutionId: string, subPath = ''): string {
  const key = sanitizeRtdbKey(institutionId);
  return subPath ? `institutions_data/${key}/${subPath}` : `institutions_data/${key}`;
}

/**
 * Subscribe in real time to an entire institution's academic workspace node in RTDB.
 */
export function subscribeInstitutionWorkspace(
  institutionId: string,
  fallbackSettings: SchoolSettings,
  onData: (workspace: NormalizedInstitutionWorkspace) => void,
  onError?: (message: string) => void
): () => void {
  const workspaceRef = ref(rtdb, getInstitutionDataPath(institutionId));
  return onValue(
    workspaceRef,
    (snap) => {
      const normalized = normalizeWorkspaceSnapshot(snap.val(), fallbackSettings);
      onData(normalized);
    },
    (err) => {
      if (onError) {
        onError(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
      }
    }
  );
}

export async function putInstitutionRecord(
  institutionId: string,
  collection: string,
  recordId: string,
  data: unknown
): Promise<void> {
  try {
    await set(
      ref(rtdb, getInstitutionDataPath(institutionId, `${collection}/${recordId}`)),
      stripUndefinedDeep(data)
    );
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

export async function removeInstitutionRecord(
  institutionId: string,
  collection: string,
  recordId: string
): Promise<void> {
  try {
    await remove(ref(rtdb, getInstitutionDataPath(institutionId, `${collection}/${recordId}`)));
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

export async function putInstitutionSettings(
  institutionId: string,
  settings: SchoolSettings
): Promise<void> {
  try {
    await set(
      ref(rtdb, getInstitutionDataPath(institutionId, 'settings')),
      stripUndefinedDeep(settings)
    );
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

/**
 * Provision a new Teacher:
 * 1. Create Firebase Auth user using secondary app (keeps Principal logged in).
 * 2. Atomically write `users/{uid}` (role: 'teacher', NO password stored!) and
 *    `institutions_data/{instKey}/teachers/{record.id}`.
 * 3. Roll back Auth user if RTDB write fails.
 */
export async function provisionTeacherAccount(params: {
  institutionId: string;
  institutionName: string;
  teacher: TeacherRecord;
  password: string;
}): Promise<TeacherRecord> {
  const email = params.teacher.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('শিক্ষকের জন্য সঠিক ইমেইল ঠিকানা লিখুন।');
  }

  const provisionerAuth = getProvisionerAuth();
  let createdUser: User | null = null;

  try {
    const credential = await createUserWithEmailAndPassword(
      provisionerAuth,
      email,
      params.password.trim()
    );
    createdUser = credential.user;

    const savedTeacher: TeacherRecord = {
      ...params.teacher,
      email,
      uid: createdUser.uid,
    };

    const userProfile: DbUserProfile & { teacherId: string } = {
      uid: createdUser.uid,
      email,
      role: 'teacher',
      name: savedTeacher.name,
      phone: savedTeacher.phone,
      institutionId: params.institutionId,
      institutionName: params.institutionName,
      teacherId: savedTeacher.teacherId,
      status: 'Active',
      createdAt: new Date().toISOString(),
    };

    const updates: Record<string, unknown> = {
      [`users/${createdUser.uid}`]: stripUndefinedDeep(userProfile),
      [getInstitutionDataPath(params.institutionId, `teachers/${savedTeacher.id}`)]:
        stripUndefinedDeep(savedTeacher),
    };
    await update(ref(rtdb), updates);

    return savedTeacher;
  } catch (err) {
    if (createdUser) {
      await deleteUser(createdUser).catch(() => {});
    }
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  } finally {
    await signOut(provisionerAuth).catch(() => {});
  }
}

/**
 * Provision a new Student:
 * 1. Create Firebase Auth user using secondary app (keeps Principal logged in).
 * 2. Atomically write `users/{uid}` (role: 'student', NO password stored!) and
 *    `institutions_data/{instKey}/students/{record.id}`.
 * 3. Roll back Auth user if RTDB write fails.
 */
export async function provisionStudentAccount(params: {
  institutionId: string;
  institutionName: string;
  student: StudentRecord;
  email: string;
  password: string;
}): Promise<StudentRecord> {
  const email = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('শিক্ষার্থীর জন্য সঠিক ইমেইল ঠিকানা লিখুন।');
  }

  const provisionerAuth = getProvisionerAuth();
  let createdUser: User | null = null;

  try {
    const credential = await createUserWithEmailAndPassword(
      provisionerAuth,
      email,
      params.password.trim()
    );
    createdUser = credential.user;

    const savedStudent: StudentRecord = {
      ...params.student,
      email,
      uid: createdUser.uid,
    };

    const userProfile: DbUserProfile & { studentId: string } = {
      uid: createdUser.uid,
      email,
      role: 'student',
      name: savedStudent.name,
      phone: savedStudent.guardianPhone,
      institutionId: params.institutionId,
      institutionName: params.institutionName,
      studentId: savedStudent.studentId,
      status: 'Active',
      createdAt: new Date().toISOString(),
    };

    const updates: Record<string, unknown> = {
      [`users/${createdUser.uid}`]: stripUndefinedDeep(userProfile),
      [getInstitutionDataPath(params.institutionId, `students/${savedStudent.id}`)]:
        stripUndefinedDeep(savedStudent),
    };
    await update(ref(rtdb), updates);

    return savedStudent;
  } catch (err) {
    if (createdUser) {
      await deleteUser(createdUser).catch(() => {});
    }
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  } finally {
    await signOut(provisionerAuth).catch(() => {});
  }
}

/**
 * Subscribe to the live `users/` node in Realtime Database (Super Admin view).
 */
export function subscribeAllPlatformUsers(
  onUpdate: (users: PlatformUser[]) => void,
  onError?: (message: string) => void
): () => void {
  return onValue(
    ref(rtdb, 'users'),
    (snap) => {
      const val = snap.val() as Record<string, Partial<DbUserProfile>> | null;
      if (!val || typeof val !== 'object') {
        onUpdate([]);
        return;
      }
      const mapped: PlatformUser[] = Object.entries(val).map(([uid, u]) => ({
        id: uid,
        userId: u.institutionId ? `${u.role ?? 'user'}-${uid.slice(0, 6)}` : uid.slice(0, 8),
        name: u.name || u.email || 'ব্যবহারকারী',
        email: u.email || '',
        phone: u.phone || '',
        institution: u.institutionName || 'একাডেমিয়া প্ল্যাটফর্ম',
        role: normalizeDbRoleToPortalId(u.role) ?? 'student',
        status: u.status || 'Active',
        emailVerified: Boolean(u.emailVerified),
        verificationMethod: u.verificationMethod,
        verifiedBy: u.verifiedBy,
        verifiedAt: u.verifiedAt,
        lastLogin: u.createdAt ? u.createdAt.slice(0, 10) : 'সক্রিয়',
        failedAttempts: 0,
      }));
      onUpdate(mapped.reverse());
    },
    (err) => {
      if (onError) {
        onError(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
      }
    }
  );
}

export async function updatePlatformUserStatusInRtdb(
  uid: string,
  status: PlatformUser['status']
): Promise<void> {
  try {
    await update(ref(rtdb, `users/${uid}`), { status });
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

export async function updateUserEmailVerificationInRtdb(
  uid: string,
  verified: boolean,
  actorEmail: string,
  currentStatus?: PlatformUser['status']
): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const payload: Record<string, unknown> = {
      emailVerified: verified,
      verificationMethod: verified ? 'manual' : null,
      verifiedBy: verified ? actorEmail : null,
      verifiedAt: verified ? nowIso : null,
    };
    if (verified && currentStatus === 'PendingVerification') {
      payload.status = 'Active';
    }
    await update(ref(rtdb, `users/${uid}`), payload);
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

export async function updateEntityEmailVerificationInRtdb(
  institutionId: string,
  entityType: 'teachers' | 'students',
  entityId: string,
  verified: boolean,
  actorEmail: string,
  linkedUid?: string
): Promise<void> {
  try {
    const instKey = institutionId.trim().replace(/[.#$[\]/\s]+/g, '_') || 'default_institution';
    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = {
      [`institutions_data/${instKey}/${entityType}/${entityId}/emailVerified`]: verified,
      [`institutions_data/${instKey}/${entityType}/${entityId}/accountStatus`]: verified
        ? 'Active'
        : 'PendingVerification',
    };
    if (linkedUid) {
      updates[`users/${linkedUid}/emailVerified`] = verified;
      updates[`users/${linkedUid}/verificationMethod`] = verified ? 'manual' : null;
      updates[`users/${linkedUid}/verifiedBy`] = verified ? actorEmail : null;
      updates[`users/${linkedUid}/verifiedAt`] = verified ? nowIso : null;
      if (verified) {
        updates[`users/${linkedUid}/status`] = 'Active';
      }
    }
    await update(ref(rtdb), updates);
  } catch (err) {
    throw new Error(mapFirebaseAuthErrorToBengali(extractErrorCode(err)));
  }
}

