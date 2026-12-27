import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computePdfPlacement, sanitizePdfFilename } from './pdfExport.ts';

describe('pdfExport pure helpers', () => {
  it('sanitizes filenames and ensures .pdf extension', () => {
    assert.equal(sanitizePdfFilename('Result Card / 9th ক'), 'Result_Card___9th_ক.pdf'.replace('___', '_'));
    assert.equal(sanitizePdfFilename('report.PDF'), 'report.PDF');
    assert.equal(sanitizePdfFilename('   '), 'document.pdf');
    assert.equal(sanitizePdfFilename('admit:2026?*<>'), 'admit_2026.pdf');
  });

  it('fits wide landscape cards inside A4 landscape margins without distortion', () => {
    const placement = computePdfPlacement(1200, 800, 297, 210, 7);
    assert.ok(placement.widthMm <= 283 + 0.01);
    assert.ok(placement.heightMm <= 196 + 0.01);
    assert.ok(placement.xMm >= 7 - 0.01);
    assert.ok(placement.yMm >= 7 - 0.01);
    const ratio = placement.widthMm / placement.heightMm;
    assert.ok(Math.abs(ratio - 1.5) < 0.01);
  });

  it('fits tall portrait sheets inside A4 portrait margins centered horizontally', () => {
    const placement = computePdfPlacement(700, 1000, 210, 297, 8);
    assert.ok(placement.widthMm <= 194 + 0.01);
    assert.ok(placement.heightMm <= 281 + 0.01);
    assert.ok(Math.abs(placement.xMm * 2 + placement.widthMm - 210) < 0.01);
  });
});
