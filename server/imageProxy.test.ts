import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateOrReservedIp,
  validateImageProxyUrl,
} from './imageProxy';

test('validateImageProxyUrl allows valid external http/https image URLs', () => {
  const res = validateImageProxyUrl('https://example.com/assets/school-logo.png');
  assert.equal(res.ok, true);
  assert.equal(res.url?.hostname, 'example.com');
});

test('validateImageProxyUrl rejects non-http schemes and credentials', () => {
  assert.equal(validateImageProxyUrl('javascript:alert(1)').ok, false);
  assert.equal(validateImageProxyUrl('file:///etc/passwd').ok, false);
  assert.equal(validateImageProxyUrl('data:image/png;base64,abc').ok, false);
  assert.equal(validateImageProxyUrl('https://user:pass@example.com/a.png').ok, false);
});

test('validateImageProxyUrl rejects localhost, metadata, and private IPs', () => {
  assert.equal(validateImageProxyUrl('http://localhost/logo.png').ok, false);
  assert.equal(validateImageProxyUrl('http://127.0.0.1/logo.png').ok, false);
  assert.equal(validateImageProxyUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateImageProxyUrl('http://metadata.google.internal/x').ok, false);
  assert.equal(validateImageProxyUrl('http://10.0.0.1/x.png').ok, false);
  assert.equal(validateImageProxyUrl('http://192.168.1.5/x.png').ok, false);
  assert.equal(validateImageProxyUrl('http://172.16.0.1/x.png').ok, false);
  assert.equal(validateImageProxyUrl('http://[::1]/x.png').ok, false);
});

test('isPrivateOrReservedIp catches IPv4-mapped IPv6 and reserved ranges', () => {
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:10.1.2.3'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('151.101.1.140'), false);
});
