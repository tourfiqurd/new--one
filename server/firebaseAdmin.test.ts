import assert from 'node:assert/strict';
import test from 'node:test';
import { parseServiceAccountJson } from './firebaseAdmin';

const VALID_FAKE_PEM = '-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBg==\\n-----END PRIVATE KEY-----\\n';

function buildSampleJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    type: 'service_account',
    project_id: 'final-vendor',
    client_email: 'firebase-adminsdk@final-vendor.iam.gserviceaccount.com',
    private_key: VALID_FAKE_PEM,
    ...overrides,
  });
}

test('parseServiceAccountJson rejects missing value', () => {
  const res = parseServiceAccountJson(undefined, 'final-vendor');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.errorCode, 'MISSING');
    assert.equal(res.projectIdMatched, false);
  }
});

test('parseServiceAccountJson rejects malformed JSON without leaking input', () => {
  const sensitiveJunk = '{"private_key":"SECRET_SHOULD_NOT_APPEAR"';
  const res = parseServiceAccountJson(sensitiveJunk, 'final-vendor');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.errorCode, 'INVALID_JSON');
    assert.doesNotMatch(res.error, /SECRET_SHOULD_NOT_APPEAR/);
  }
});

test('parseServiceAccountJson rejects non-service-account credentials', () => {
  const res = parseServiceAccountJson(buildSampleJson({ type: 'authorized_user' }), 'final-vendor');
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.errorCode, 'INVALID_TYPE');
});

test('parseServiceAccountJson rejects incomplete credentials', () => {
  const res = parseServiceAccountJson(buildSampleJson({ client_email: '' }), 'final-vendor');
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.errorCode, 'INCOMPLETE_CREDENTIALS');
});

test('parseServiceAccountJson rejects malformed private key', () => {
  const res = parseServiceAccountJson(buildSampleJson({ private_key: 'not-a-pem-key' }), 'final-vendor');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.errorCode, 'INVALID_PRIVATE_KEY');
    assert.doesNotMatch(res.error, /not-a-pem-key/);
  }
});

test('parseServiceAccountJson rejects mismatched project_id', () => {
  const res = parseServiceAccountJson(
    buildSampleJson({ project_id: 'wrong-project' }),
    'final-vendor'
  );
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.errorCode, 'PROJECT_ID_MISMATCH');
    assert.equal(res.projectIdMatched, false);
  }
});

test('parseServiceAccountJson accepts valid service account and normalizes escaped newlines', () => {
  const res = parseServiceAccountJson(buildSampleJson(), 'final-vendor');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.projectIdMatched, true);
    assert.equal(res.serviceAccount.project_id, 'final-vendor');
    assert.ok(res.serviceAccount.private_key.includes('\n'));
    assert.ok(!res.serviceAccount.private_key.includes('\\n'));
  }
});
