import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GRADING_SCALE,
  buildSamplePreviewScores,
  calculateResultFromScores,
  evaluateGradeFromScale,
  validateResultConfig,
} from './resultCalculation';
import type { ResultCalculationConfig } from '../data/portalTypes';

function makeConfig(overrides?: Partial<ResultCalculationConfig>): ResultCalculationConfig {
  return {
    id: 'rc-1',
    name: 'নবম শ্রেণি বার্ষিক সমন্বয় ২০২৬',
    academicYear: '২০২৬',
    className: 'নবম',
    section: 'সকল',
    examMode: 'weighted',
    examWeights: [
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', weightPercent: 25, mode: 'weighted' },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', weightPercent: 75, mode: 'weighted' },
    ],
    subjectCombinations: [
      {
        id: 'combo-bn',
        combinedSubjectName: 'বাংলা',
        papers: [
          { subjectName: 'বাংলা ১ম পত্র', fullMarks: 80, passMarks: 26 },
          { subjectName: 'বাংলা ২য় পত্র', fullMarks: 70, passMarks: 23 },
        ],
        sumPapers: true,
        combinedGrading: true,
        separatePaperPass: false,
      },
    ],
    subjectRules: [
      {
        id: 'r-math',
        subjectName: 'গণিত',
        type: 'regular',
        fullMarks: 100,
        passMarks: 33,
        countsTowardGpa: true,
      },
      {
        id: 'r-phy',
        subjectName: 'পদার্থবিজ্ঞান',
        type: 'practical',
        fullMarks: 100,
        passMarks: 33,
        theoryFullMarks: 75,
        theoryPassMarks: 25,
        practicalFullMarks: 25,
        practicalPassMarks: 8,
        separatePassRequired: true,
        countsTowardGpa: true,
      },
      {
        id: 'r-ict',
        subjectName: 'আইসিটি কোর্স',
        type: 'course',
        fullMarks: 50,
        passMarks: 20,
        courseCode: 'ICT-101',
        coursePassCondition: 'ন্যূনতম ৪০% নম্বর আবশ্যক',
        countsTowardGpa: true,
      },
      {
        id: 'r-opt',
        subjectName: 'উচ্চতর গণিত',
        type: 'optional',
        fullMarks: 100,
        passMarks: 33,
        countsTowardGpa: true,
      },
    ],
    gradingScale: DEFAULT_GRADING_SCALE,
    fourthSubjectEnabled: true,
    fourthSubjectThreshold: 2.0,
    fourthSubjectMode: 'bonus',
    failIfAnyCompulsoryFails: true,
    maxGpa: 5.0,
    updatedAt: '২০২৬',
    isActive: true,
    ...overrides,
  };
}

test('validateResultConfig enforces 100% weight total in weighted mode and allows direct mode', () => {
  const valid = validateResultConfig(makeConfig());
  assert.equal(valid.valid, true);
  assert.equal(valid.totalWeight, 100);

  const badWeight = validateResultConfig(
    makeConfig({
      examWeights: [
        { examId: 'quiz', examName: 'কুইজ', weightPercent: 25, mode: 'weighted' },
        { examId: 'final', examName: 'বার্ষিক', weightPercent: 60, mode: 'weighted' },
      ],
    })
  );
  assert.equal(badWeight.valid, false);
  assert.equal(badWeight.totalWeight, 85);

  const directOk = validateResultConfig(
    makeConfig({
      examMode: 'direct',
      examWeights: [
        { examId: 'quiz', examName: 'কুইজ', weightPercent: 25, mode: 'direct' },
        { examId: 'final', examName: 'বার্ষিক', weightPercent: 60, mode: 'direct' },
      ],
    })
  );
  assert.equal(directOk.valid, true);
});

test('calculateResultFromScores combines weighted exams and multi-paper subjects accurately', () => {
  const cfg = makeConfig();
  const res = calculateResultFromScores({
    studentId: 'STU-1',
    studentName: 'রাফসান',
    roll: 1,
    section: 'ক',
    config: cfg,
    rawScores: [
      // Bangla 1st: quiz 64/80, final 64/80 -> weighted 64/80
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', subjectName: 'বাংলা ১ম পত্র', obtained: 64, fullMarks: 80 },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', subjectName: 'বাংলা ১ম পত্র', obtained: 64, fullMarks: 80 },
      // Bangla 2nd: quiz 56/70, final 56/70 -> weighted 56/70 (combined = 120/150 = 80% -> A+ 5.0)
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', subjectName: 'বাংলা ২য় পত্র', obtained: 56, fullMarks: 70 },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', subjectName: 'বাংলা ২য় পত্র', obtained: 56, fullMarks: 70 },
      // Math: quiz 60, final 80 -> 0.25*60 + 0.75*80 = 75 (A, 4.0)
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', subjectName: 'গণিত', obtained: 60, fullMarks: 100 },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', subjectName: 'গণিত', obtained: 80, fullMarks: 100 },
      // Physics practical passes both theory (65>=25) and practical (20>=8) -> 85 (A+, 5.0)
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', subjectName: 'পদার্থবিজ্ঞান', obtained: 85, fullMarks: 100, theoryObtained: 65, practicalObtained: 20 },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', subjectName: 'পদার্থবিজ্ঞান', obtained: 85, fullMarks: 100, theoryObtained: 65, practicalObtained: 20 },
      // ICT course: 35/50 = 70% (A, 4.0)
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', subjectName: 'আইসিটি কোর্স', obtained: 35, fullMarks: 50 },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', subjectName: 'আইসিটি কোর্স', obtained: 35, fullMarks: 50 },
      // Optional higher math: 80/100 (A+, 5.0 -> bonus +3.0)
      { examId: 'quiz', examName: 'কুইজ পরীক্ষা', subjectName: 'উচ্চতর গণিত', obtained: 80, fullMarks: 100 },
      { examId: 'final', examName: 'বার্ষিক পরীক্ষা', subjectName: 'উচ্চতর গণিত', obtained: 80, fullMarks: 100 },
    ],
  });

  const bangla = res.subjects.find((s) => s.subjectName === 'বাংলা');
  assert.ok(bangla);
  assert.equal(bangla.fullMarks, 150);
  assert.equal(bangla.obtained, 120);
  assert.equal(bangla.letter, 'A+');

  const math = res.subjects.find((s) => s.subjectName === 'গণিত');
  assert.equal(math?.obtained, 75);
  assert.equal(math?.letter, 'A');

  // 4 compulsory GPAs: 5 + 4 + 5 + 4 = 18; + bonus 3.0 = 21 / 4 -> capped at 5.0
  assert.equal(res.baseGpa, 4.5);
  assert.equal(res.fourthBonus, 3);
  assert.equal(res.finalGpa, 5);
  assert.equal(res.finalLetter, 'A+');
  assert.equal(res.passed, true);
});

test('enforces separatePaperPass and practical separate pass failure', () => {
  const cfg = makeConfig({
    subjectCombinations: [
      {
        id: 'combo-bn',
        combinedSubjectName: 'বাংলা',
        papers: [
          { subjectName: 'বাংলা ১ম পত্র', fullMarks: 80, passMarks: 26 },
          { subjectName: 'বাংলা ২য় পত্র', fullMarks: 70, passMarks: 23 },
        ],
        sumPapers: true,
        combinedGrading: true,
        separatePaperPass: true,
      },
    ],
  });
  const res = calculateResultFromScores({
    studentId: 'STU-2',
    studentName: 'তানিয়া',
    roll: 2,
    section: 'ক',
    config: cfg,
    rawScores: [
      { examId: 'quiz', examName: 'কুইজ', subjectName: 'বাংলা ১ম পত্র', obtained: 70, fullMarks: 80 },
      { examId: 'final', examName: 'বার্ষিক', subjectName: 'বাংলা ১ম পত্র', obtained: 70, fullMarks: 80 },
      // Paper 2 fails (15 < 23) even though total is 85/150
      { examId: 'quiz', examName: 'কুইজ', subjectName: 'বাংলা ২য় পত্র', obtained: 15, fullMarks: 70 },
      { examId: 'final', examName: 'বার্ষিক', subjectName: 'বাংলা ২য় পত্র', obtained: 15, fullMarks: 70 },
      // Practical fails (5 < 8)
      { examId: 'quiz', examName: 'কুইজ', subjectName: 'পদার্থবিজ্ঞান', obtained: 65, fullMarks: 100, theoryObtained: 60, practicalObtained: 5 },
      { examId: 'final', examName: 'বার্ষিক', subjectName: 'পদার্থবিজ্ঞান', obtained: 65, fullMarks: 100, theoryObtained: 60, practicalObtained: 5 },
    ],
  });
  const bn = res.subjects.find((s) => s.subjectName === 'বাংলা');
  const phy = res.subjects.find((s) => s.subjectName === 'পদার্থবিজ্ঞান');
  assert.equal(bn?.passed, false);
  assert.equal(bn?.failReason, 'বাংলা ২য় পত্র-এ ফেল');
  assert.equal(phy?.passed, false);
  assert.equal(phy?.failReason, 'ব্যবহারিকে ফেল');
  assert.equal(res.passed, false);
  assert.equal(res.finalGpa, 0);
  assert.equal(res.finalLetter, 'F');
});

test('evaluateGradeFromScale and buildSamplePreviewScores produce valid outputs', () => {
  assert.equal(evaluateGradeFromScale(82, DEFAULT_GRADING_SCALE).letter, 'A+');
  assert.equal(evaluateGradeFromScale(79.5, DEFAULT_GRADING_SCALE).letter, 'A');
  assert.equal(evaluateGradeFromScale(32, DEFAULT_GRADING_SCALE).passed, false);

  const cfg = makeConfig();
  const sample = buildSamplePreviewScores(cfg);
  assert.ok(sample.length > 0);
  const res = calculateResultFromScores({
    studentId: 'SAMPLE',
    studentName: 'নমুনা শিক্ষার্থী',
    roll: 1,
    section: 'ক',
    config: cfg,
    rawScores: sample,
  });
  assert.ok(res.subjects.length >= 4);
  assert.equal(res.passed, true);
});

test('skips unmatched combined-paper rule when rawScores contain different subject names', () => {
  const cfg = makeConfig({
    subjectRules: [
      {
        id: 'r-math',
        subjectName: 'সাধারণ গণিত',
        type: 'regular',
        fullMarks: 100,
        passMarks: 33,
        countsTowardGpa: true,
      },
    ],
  });
  const res = calculateResultFromScores({
    studentId: 'STU-3',
    studentName: 'নুসরাত',
    roll: 1,
    section: 'ক',
    config: cfg,
    rawScores: [
      { examId: 'quiz', examName: 'কুইজ', subjectName: 'সাধারণ গণিত', obtained: 85, fullMarks: 100 },
      { examId: 'final', examName: 'বার্ষিক', subjectName: 'সাধারণ গণিত', obtained: 85, fullMarks: 100 },
    ],
  });
  assert.equal(res.subjects.some((s) => s.subjectName === 'বাংলা'), false);
  assert.equal(res.subjects.length, 1);
  assert.equal(res.passed, true);
  assert.equal(res.finalLetter, 'A+');
  assert.equal(res.finalGpa, 5);
});

