import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MarkSheetComponentMeta, StudentMarkRow } from '../data/portalTypes';
import {
  buildMarkSheetCsvTemplate,
  parseCsvLine,
  parseMarkSheetCsvImport,
  validateMarkSheetAttachmentFile,
} from './marksCsv';

const COMPONENTS: MarkSheetComponentMeta[] = [
  { key: 'written', label: 'লিখিত', fullMarks: 70, passMarks: 23, separatePass: true },
  { key: 'mcq', label: 'MCQ', fullMarks: 30, passMarks: 10, separatePass: true },
];

const ROWS: StudentMarkRow[] = [
  { studentId: 'STU-2026-101', roll: 1, studentName: 'রাফি হাসান', written: 0, mcq: 0, practical: 0, absent: false },
  { studentId: 'STU-2026-102', roll: 2, studentName: 'তানিয়া আক্তার', written: 0, mcq: 0, practical: 0, absent: false },
];

test('parseCsvLine handles quoted commas and escaped quotes', () => {
  assert.deepEqual(parseCsvLine('STU-1,1,"Rahman, Ali","Note ""A"""'), [
    'STU-1',
    '1',
    'Rahman, Ali',
    'Note "A"',
  ]);
});

test('buildMarkSheetCsvTemplate emits BOM + header + roster rows', () => {
  const csv = buildMarkSheetCsvTemplate(ROWS, COMPONENTS);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Student ID,Roll,Student Name,লিখিত,MCQ,Absent'));
  assert.ok(csv.includes('STU-2026-101,1,রাফি হাসান'));
});

test('parseMarkSheetCsvImport supports Bengali digits, clamping, Roll fallback, and Absent', () => {
  const csv = [
    'Student ID,Roll,CQ,MCQ,Absent',
    'STU-2026-101,1,৮৫,২৫,no',
    ',২,0,0,yes',
  ].join('\n');

  const res = parseMarkSheetCsvImport(csv, ROWS, COMPONENTS);
  assert.equal(res.matchedCount, 2);
  assert.equal(res.skippedCount, 0);
  // 85 clamped to written fullMarks (70)
  assert.equal(res.updatedRows[0].written, 70);
  assert.equal(res.updatedRows[0].mcq, 25);
  assert.equal(res.updatedRows[0].absent, false);
  // Roll fallback marked absent and zeroed
  assert.equal(res.updatedRows[1].absent, true);
  assert.equal(res.updatedRows[1].written, 0);
});

test('validateMarkSheetAttachmentFile allows valid types and blocks oversized or executable files', () => {
  assert.equal(validateMarkSheetAttachmentFile({ name: 'marks.pdf', size: 1000 }).ok, true);
  assert.equal(validateMarkSheetAttachmentFile({ name: 'sheet.xlsx', size: 50000 }).ok, true);
  assert.equal(validateMarkSheetAttachmentFile({ name: 'scan.png', size: 200000 }).ok, true);
  assert.equal(validateMarkSheetAttachmentFile({ name: 'virus.exe', size: 1000 }).ok, false);
  assert.equal(validateMarkSheetAttachmentFile({ name: 'huge.pdf', size: 3 * 1024 * 1024 }).ok, false);
  assert.equal(validateMarkSheetAttachmentFile({ name: 'empty.csv', size: 0 }).ok, false);
});
