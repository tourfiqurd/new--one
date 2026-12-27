import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPageRuleCss } from './printPage';

test('buildPageRuleCss generates unnamed root A4 landscape rule', () => {
  assert.equal(buildPageRuleCss('landscape', 5), '@page { size: A4 landscape; margin: 5mm; }');
});

test('buildPageRuleCss generates unnamed root A4 portrait rule', () => {
  assert.equal(buildPageRuleCss('portrait', 7), '@page { size: A4 portrait; margin: 7mm; }');
});

test('buildPageRuleCss clamps invalid or extreme margins safely', () => {
  assert.equal(buildPageRuleCss('landscape', -4), '@page { size: A4 landscape; margin: 0mm; }');
  assert.equal(buildPageRuleCss('landscape', 99), '@page { size: A4 landscape; margin: 25mm; }');
});
