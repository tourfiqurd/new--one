import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_NOTICE_AUDIENCES,
  formatNoticeAudiences,
  matchesNoticeAudience,
  resolveNoticeAudiences,
} from './noticeAudience';

test('resolveNoticeAudiences uses explicit multi-select array when present', () => {
  const result = resolveNoticeAudiences({
    targetAudiences: ['শিক্ষক', 'অভিভাবক', 'শিক্ষক'],
    targetAudience: 'সকল ব্যবহারকারী',
  });
  assert.deepEqual(result, ['শিক্ষক', 'অভিভাবক']);
});

test('resolveNoticeAudiences maps legacy all-users string to all four categories', () => {
  assert.deepEqual(
    resolveNoticeAudiences({ targetAudience: 'সকল ব্যবহারকারী' }),
    ALL_NOTICE_AUDIENCES
  );
  assert.deepEqual(
    resolveNoticeAudiences({ targetAudience: 'সকল' }),
    ALL_NOTICE_AUDIENCES
  );
});

test('resolveNoticeAudiences parses legacy comma-separated string cleanly', () => {
  const result = resolveNoticeAudiences({
    targetAudience: 'শিক্ষার্থী, অভিভাবক',
  });
  assert.deepEqual(result, ['শিক্ষার্থী', 'অভিভাবক']);
});

test('matchesNoticeAudience strictly filters explicit multi-select notices', () => {
  const notice = {
    targetAudiences: ['শিক্ষক', 'অভিভাবক'],
    targetAudience: 'শিক্ষক, অভিভাবক',
  };
  assert.equal(matchesNoticeAudience(notice, 'শিক্ষক'), true);
  assert.equal(matchesNoticeAudience(notice, 'অভিভাবক'), true);
  assert.equal(matchesNoticeAudience(notice, 'শিক্ষার্থী'), false);
  assert.equal(matchesNoticeAudience(notice, 'অধ্যক্ষ ও প্রশাসন'), false);
  // Managers without audienceFilter see everything
  assert.equal(matchesNoticeAudience(notice, undefined), true);
});

test('matchesNoticeAudience supports legacy strings safely', () => {
  assert.equal(
    matchesNoticeAudience({ targetAudience: 'সকল' }, 'শিক্ষার্থী'),
    true
  );
  assert.equal(
    matchesNoticeAudience({ targetAudience: 'শিক্ষার্থী' }, 'শিক্ষক'),
    false
  );
  assert.equal(
    matchesNoticeAudience({ targetAudience: 'শিক্ষক, শিক্ষার্থী' }, 'শিক্ষক'),
    true
  );
});

test('matchesNoticeAudience matches fourth category aliases cleanly', () => {
  const notice = {
    targetAudiences: ['অধ্যক্ষ ও প্রশাসন'],
    targetAudience: 'অধ্যক্ষ ও প্রশাসন',
  };
  assert.equal(matchesNoticeAudience(notice, 'অধ্যক্ষ ও প্রশাসন'), true);
  assert.equal(matchesNoticeAudience(notice, 'অধ্যক্ষ'), true);
  assert.equal(matchesNoticeAudience(notice, 'শিক্ষক'), false);
});

test('formatNoticeAudiences produces readable Bengali summary', () => {
  assert.equal(formatNoticeAudiences(['শিক্ষক', 'শিক্ষার্থী']), 'শিক্ষক, শিক্ষার্থী');
  assert.equal(
    formatNoticeAudiences(ALL_NOTICE_AUDIENCES),
    'সকল ব্যবহারকারী (শিক্ষক, শিক্ষার্থী, অভিভাবক, অধ্যক্ষ ও প্রশাসন)'
  );
  assert.equal(formatNoticeAudiences([]), '');
});
