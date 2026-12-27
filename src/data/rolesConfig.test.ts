import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PORTAL_ROLES,
  getDefaultTabPath,
  getRoleConfig,
  getTabConfig,
} from './rolesConfig';

test('PORTAL_ROLES contains all 5 requested roles with exact tab counts', () => {
  assert.equal(PORTAL_ROLES.length, 5);
  assert.deepEqual(
    PORTAL_ROLES.map((r) => ({ id: r.id, count: r.tabs.length })),
    [
      { id: 'super-admin', count: 5 },
      { id: 'principal', count: 11 },
      { id: 'teacher', count: 4 },
      { id: 'student', count: 3 },
      { id: 'guardian', count: 3 },
    ]
  );
});

test('every role has unique tab slugs and a valid default tab', () => {
  for (const role of PORTAL_ROLES) {
    const slugs = role.tabs.map((t) => t.slug);
    assert.equal(new Set(slugs).size, slugs.length, `Duplicate slug in role ${role.id}`);
    assert.ok(slugs.includes(role.defaultTab), `Invalid defaultTab in role ${role.id}`);
  }
});

test('lookup helpers resolve valid roles and tabs and return undefined for invalid ones', () => {
  assert.equal(getRoleConfig('principal')?.label, 'অধ্যক্ষ');
  assert.equal(getRoleConfig('unknown'), undefined);

  assert.equal(
    getTabConfig('principal', 'settings')?.label,
    '৪র্থ বিষয় ও স্কুল সেটিংস'
  );
  assert.equal(
    getTabConfig('guardian', 'results')?.label,
    'সন্তানের ফলাফল ও মার্কশিট'
  );
  assert.equal(getTabConfig('student', 'settings'), undefined);

  assert.equal(getDefaultTabPath('student'), '/dashboard/student/results');
  assert.equal(getDefaultTabPath('super-admin'), '/dashboard/super-admin/overview');
});
