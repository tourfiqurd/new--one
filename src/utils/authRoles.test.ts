import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAccessRoleDashboard,
  generateStrongTempPassword,
  getRedirectPathForRole,
  mapFirebaseAuthErrorToBengali,
  normalizeDbRoleToPortalId,
  parseBengaliOrLatinNumber,
  rtdbNodeToInstitutionRecord,
  validateApprovalPassword,
} from './authRoles';

test('normalizeDbRoleToPortalId maps underscore and hyphen roles cleanly', () => {
  assert.equal(normalizeDbRoleToPortalId('super_admin'), 'super-admin');
  assert.equal(normalizeDbRoleToPortalId('super-admin'), 'super-admin');
  assert.equal(normalizeDbRoleToPortalId('principal'), 'principal');
  assert.equal(normalizeDbRoleToPortalId('teacher'), 'teacher');
  assert.equal(normalizeDbRoleToPortalId('student'), 'student');
  assert.equal(normalizeDbRoleToPortalId('guardian'), 'guardian');
  assert.equal(normalizeDbRoleToPortalId('unknown_role'), null);
  assert.equal(normalizeDbRoleToPortalId(undefined), null);
});

test('getRedirectPathForRole enforces exact role dashboard landing paths', () => {
  assert.equal(getRedirectPathForRole('super_admin'), '/dashboard/super-admin/overview');
  assert.equal(getRedirectPathForRole('principal'), '/dashboard/principal/overview');
  assert.equal(getRedirectPathForRole('teacher'), '/dashboard/teacher/overview');
  assert.equal(getRedirectPathForRole('student'), '/dashboard/student/results');
  assert.equal(getRedirectPathForRole('guardian'), '/dashboard/guardian/results');
});

test('canAccessRoleDashboard strictly blocks cross-role access', () => {
  assert.equal(canAccessRoleDashboard('principal', 'principal'), true);
  assert.equal(canAccessRoleDashboard('principal', 'super-admin'), false);
  assert.equal(canAccessRoleDashboard('teacher', 'principal'), false);
  assert.equal(canAccessRoleDashboard('student', 'teacher'), false);
  assert.equal(canAccessRoleDashboard(null, 'principal'), false);
});

test('validateApprovalPassword requires minimum length, letters, and digits', () => {
  assert.notEqual(validateApprovalPassword('short'), null);
  assert.notEqual(validateApprovalPassword('onlyletters'), null);
  assert.notEqual(validateApprovalPassword('123456789'), null);
  assert.equal(validateApprovalPassword('Pass2026!'), null);
});

test('generateStrongTempPassword produces a valid strong password', () => {
  const pwd = generateStrongTempPassword(14);
  assert.equal(pwd.length, 14);
  assert.equal(validateApprovalPassword(pwd), null);
});

test('mapFirebaseAuthErrorToBengali translates common auth & RTDB codes', () => {
  assert.match(mapFirebaseAuthErrorToBengali('auth/invalid-credential'), /ইমেইল/);
  assert.match(mapFirebaseAuthErrorToBengali('auth/email-already-in-use'), /নিবন্ধিত/);
  assert.match(mapFirebaseAuthErrorToBengali('PERMISSION_DENIED'), /অনুমতি/);
});

test('rtdbNodeToInstitutionRecord normalizes Bengali numerals and fields', () => {
  assert.equal(parseBengaliOrLatinNumber('১২৪০'), 1240);
  const record = rtdbNodeToInstitutionRecord(
    '-NxTestKey',
    {
      institutionId: 'INS-2026-1001',
      institutionName: 'আদর্শ উচ্চ বিদ্যালয়',
      institutionType: 'স্কুল',
      eiin: '120456',
      address: 'ধানমন্ডি, ঢাকা-১২০৯',
      studentCount: '৮৫০',
      principalName: 'মো. রফিকুল ইসলাম',
      principalPhone: '01711002233',
      email: 'principal@school.edu.bd',
      status: 'Pending',
      registeredAt: '২০২৬-১২-২০',
    },
    'Pending'
  );
  assert.equal(record.id, '-NxTestKey');
  assert.equal(record.institutionId, 'INS-2026-1001');
  assert.equal(record.studentCount, 850);
  assert.equal(record.division, 'ঢাকা');
  assert.equal(record.status, 'Pending');
});
