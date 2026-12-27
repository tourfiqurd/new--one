import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPatternPreset,
  buildDefaultSubjectConfig,
  detectExamConflicts,
  evaluateSubjectPass,
  generateExamCode,
  validateExaminationForPublish,
  validateSubjectConfig,
} from './examConfig';

const sampleSubject = {
  id: 'sub-math',
  code: '109',
  name: 'সাধারণ গণিত',
  isOptional: false,
  group: 'সকল' as const,
  fullMarks: 100,
  passMarks: 33,
  writtenMax: 70,
  mcqMax: 30,
  practicalMax: 0,
};

test('generateExamCode produces sequential formatted code', () => {
  assert.equal(generateExamCode('অর্ধবার্ষিক', '২০২৬', 2), 'EXM-2026-HY-003');
  assert.equal(generateExamCode('বার্ষিক', '2026', 0), 'EXM-2026-FN-001');
});

test('evaluateSubjectPass enforces separate vs combined passing rules', () => {
  const base = buildDefaultSubjectConfig(sampleSubject, 'মো. কামরুল হাসান', '2026-06-10', 'কক্ষ ২০১', 'মূল ভবন');
  const sep = applyPatternPreset({ ...base, passingSystem: 'separate' }, 'mcq_cq');
  // Total 49 >= 33, but MCQ 9 < 10 -> FAIL under separate
  assert.equal(evaluateSubjectPass(sep, { mcq: 9, cq: 40 }).passed, false);
  // MCQ 10, CQ 23 -> PASS
  assert.equal(evaluateSubjectPass(sep, { mcq: 10, cq: 23 }).passed, true);

  const comb = applyPatternPreset({ ...base, passingSystem: 'combined' }, 'mcq_cq');
  // Total 49 >= 33 even with MCQ 9 -> PASS under combined
  assert.equal(evaluateSubjectPass(comb, { mcq: 9, cq: 40 }).passed, true);
  // Total 32 < 33 -> FAIL
  assert.equal(evaluateSubjectPass(comb, { mcq: 9, cq: 23 }).passed, false);
});

test('validateSubjectConfig flags invalid pass marks and negative marking', () => {
  const base = buildDefaultSubjectConfig(sampleSubject, 'শিক্ষক', '2026-06-10', '201', 'কেন্দ্র');
  const broken = {
    ...base,
    mcq: { ...base.mcq, passMarks: 40, negativeMarking: true, negativeMarkValue: 0 },
  };
  const errors = validateSubjectConfig(broken);
  assert.ok(errors.some((e) => e.includes('পূর্ণমান')));
  assert.ok(errors.some((e) => e.includes('নেগেটিভ')));
});

test('detectExamConflicts catches overlapping subject times in same class', () => {
  const s1 = buildDefaultSubjectConfig(sampleSubject, 'শিক্ষক', '2026-06-10', '201', 'কেন্দ্র');
  const s2 = buildDefaultSubjectConfig(
    { ...sampleSubject, id: 'sub-bn', name: 'বাংলা', code: '101' },
    'শিক্ষক',
    '2026-06-10',
    '202',
    'কেন্দ্র'
  );
  const warnings = detectExamConflicts(
    'new',
    [{ classId: 'cls-9', className: 'নবম', sections: ['ক'], subjects: [s1, s2] }],
    []
  );
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes('বাংলা'));
});

test('validateExaminationForPublish blocks empty class or incomplete subject setup', () => {
  assert.ok(validateExaminationForPublish([]).length > 0);
  assert.ok(
    validateExaminationForPublish([
      { classId: 'cls-9', className: 'নবম', sections: [], subjects: [] },
    ]).length >= 2
  );
});
