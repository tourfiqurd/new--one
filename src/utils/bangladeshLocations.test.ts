import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BANGLADESH_DISTRICTS_BY_DIVISION,
  BANGLADESH_DIVISIONS,
  composeBangladeshAddress,
  getDistrictsForDivision,
  isDistrictInDivision,
  isValidDivision,
  isValidImageUrl,
  sanitizeOptionalImageUrl,
} from './bangladeshLocations';

test('contains exactly 8 Bangladesh divisions and 64 unique districts', () => {
  assert.equal(BANGLADESH_DIVISIONS.length, 8);
  const allDistricts = BANGLADESH_DIVISIONS.flatMap(
    (div) => BANGLADESH_DISTRICTS_BY_DIVISION[div]
  );
  assert.equal(allDistricts.length, 64);
  assert.equal(new Set(allDistricts).size, 64);
});

test('getDistrictsForDivision strictly filters districts under parent division', () => {
  assert.equal(isValidDivision('ঢাকা'), true);
  assert.equal(isValidDivision('অজানা'), false);
  assert.equal(getDistrictsForDivision('সিলেট').length, 4);
  assert.equal(isDistrictInDivision('ঢাকা', 'গাজীপুর'), true);
  assert.equal(isDistrictInDivision('সিলেট', 'গাজীপুর'), false);
  assert.deepEqual(getDistrictsForDivision('invalid'), []);
});

test('composeBangladeshAddress formats structured address fields cleanly', () => {
  const out = composeBangladeshAddress({
    location: 'ধানমন্ডি ১৫',
    upazila: 'ধানমন্ডি',
    district: 'ঢাকা',
    division: 'ঢাকা',
  });
  assert.equal(out, 'ধানমন্ডি ১৫, উপজেলা: ধানমন্ডি, জেলা: ঢাকা, বিভাগ: ঢাকা');
});

test('isValidImageUrl allows only safe http/https URLs', () => {
  assert.equal(isValidImageUrl('https://example.com/logo.png'), true);
  assert.equal(isValidImageUrl('http://cdn.school.edu.bd/photo.jpg'), true);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('data:image/png;base64,abc'), false);
  assert.equal(isValidImageUrl('not-a-url'), false);
  assert.equal(isValidImageUrl(''), false);
  assert.equal(sanitizeOptionalImageUrl('  https://example.com/a.png  '), 'https://example.com/a.png');
  assert.equal(sanitizeOptionalImageUrl('javascript:alert(1)'), undefined);
});
