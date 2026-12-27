
export interface AuthServiceStatus {
  ok: boolean;
  emailProvider?: 'resend' | 'brevo' | 'smtp' | 'none';
  emailConfigured?: boolean;
  smtpConfigured: boolean;
  firebaseAdminConfigured: boolean;
  missingSmtpKeys: string[];
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  message: string;
  code?: string;
  retryAfterSec?: number;
  data?: T;
}

async function parseJsonResponse<T>(res: Response): Promise<ApiResult<T>> {
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const ok = res.ok && body.ok !== false;
  return {
    ok,
    status: res.status,
    message:
      typeof body.message === 'string'
        ? body.message
        : ok
          ? 'সম্পন্ন হয়েছে।'
          : 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    code: typeof body.code === 'string' ? body.code : undefined,
    retryAfterSec: typeof body.retryAfterSec === 'number' ? body.retryAfterSec : undefined,
    data: body as T,
  };
}

export async function fetchAuthServiceStatus(): Promise<AuthServiceStatus | null> {
  try {
    const res = await fetch('/api/auth/status');
    if (!res.ok) return null;
    return (await res.json()) as AuthServiceStatus;
  } catch {
    return null;
  }
}

export async function createAdminUserAccount(
  idToken: string,
  payload: {
    email: string;
    name: string;
    role: 'super_admin' | 'principal' | 'teacher' | 'student' | 'guardian';
    password: string;
    confirmPassword: string;
    institutionId?: string;
    institutionName?: string;
  }
): Promise<
  ApiResult<{
    user?: {
      uid: string;
      email: string;
      name: string;
      role: string;
      status: string;
    };
  }>
> {
  try {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function adminVerifyUserEmail(
  idToken: string,
  payload: { uid: string; verified: boolean }
): Promise<ApiResult<{ emailVerified?: boolean }>> {
  try {
    const res = await fetch('/api/auth/admin/verify-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function adminResetUserPassword(
  idToken: string,
  payload: { uid?: string; email?: string; password: string; confirmPassword: string }
): Promise<ApiResult> {
  try {
    const res = await fetch('/api/auth/admin/reset-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function createSecretaryAccount(
  idToken: string,
  payload: {
    name: string;
    email: string;
    phone: string;
    photoUrl?: string;
    password: string;
    confirmPassword: string;
    status: 'Pending' | 'Active';
  }
): Promise<ApiResult<{ secretary?: Record<string, unknown> }>> {
  try {
    const res = await fetch('/api/secretaries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function updateSecretaryStatus(
  idToken: string,
  uid: string,
  status: 'Pending' | 'Active' | 'Blocked' | 'Disabled' | 'Denied'
): Promise<ApiResult<{ status?: string }>> {
  try {
    const res = await fetch(`/api/secretaries/${encodeURIComponent(uid)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ status }),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function removeSecretaryAccount(
  idToken: string,
  uid: string
): Promise<ApiResult> {
  try {
    const res = await fetch(`/api/secretaries/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function registerInstitutionRequest(payload: {
  institutionName: string;
  institutionType: string;
  eiin: string;
  address: string;
  division: string;
  district: string;
  upazila: string;
  location: string;
  logoUrl?: string;
  studentCount: string;
  designation: string;
  principalName: string;
  principalPhone: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<ApiResult<{ firebaseKey?: string; institutionId?: string }>> {
  try {
    const res = await fetch('/api/institutions/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function approveInstitutionRequest(
  idToken: string,
  firebaseKey: string,
  fallbackCredentials?: { password: string; confirmPassword: string }
): Promise<ApiResult<{ principalUid?: string; email?: string; institutionName?: string }>> {
  try {
    const res = await fetch(`/api/institutions/${encodeURIComponent(firebaseKey)}/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(fallbackCredentials || {}),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function rejectInstitutionRequest(
  idToken: string,
  firebaseKey: string,
  reason: string
): Promise<ApiResult> {
  try {
    const res = await fetch(`/api/institutions/${encodeURIComponent(firebaseKey)}/reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ reason }),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function createTeacherAccount(
  idToken: string,
  payload: {
    id?: string;
    teacherId?: string;
    name: string;
    designation: string;
    department: string;
    qualification: string;
    phone: string;
    email: string;
    photoUrl?: string;
    academicYear?: string;
    password: string;
    confirmPassword: string;
  }
): Promise<ApiResult<{ teacher?: Record<string, unknown> }>> {
  try {
    const res = await fetch('/api/teachers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}

export async function createStudentAccount(
  idToken: string,
  payload: {
    id?: string;
    studentId?: string;
    name: string;
    roll: number;
    className: string;
    section: string;
    group: string;
    session?: string;
    academicYear?: string;
    dob?: string;
    gender?: string;
    fatherName?: string;
    motherName?: string;
    guardianName?: string;
    guardianPhone: string;
    address?: string;
    fourthSubject?: string;
    bloodGroup?: string;
    previousSchool?: string;
    photoUrl?: string;
    email: string;
    password: string;
    confirmPassword: string;
  }
): Promise<ApiResult<{ student?: Record<string, unknown> }>> {
  try {
    const res = await fetch('/api/students', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'সার্ভারের সাথে যোগাযোগ করতে সমস্যা হয়েছে।',
    };
  }
}
