import type {
  ExamRecord,
  GradingScaleBand,
  MarkSheetRecord,
  PaperCombinationRule,
  ResultCalcSubjectType,
  ResultCalculationConfig,
  StudentRecord,
  SubjectCalculationRule,
} from '../data/portalTypes';
import { toBengaliDigits } from './academic';
import { getRowTotal, resolveMarkSheetComponents } from './marksOverview';

export const DEFAULT_GRADING_SCALE: GradingScaleBand[] = [
  { minPercent: 80, maxPercent: 100, letter: 'A+', gpa: 5.0 },
  { minPercent: 70, maxPercent: 79.99, letter: 'A', gpa: 4.0 },
  { minPercent: 60, maxPercent: 69.99, letter: 'A-', gpa: 3.5 },
  { minPercent: 50, maxPercent: 59.99, letter: 'B', gpa: 3.0 },
  { minPercent: 40, maxPercent: 49.99, letter: 'C', gpa: 2.0 },
  { minPercent: 33, maxPercent: 39.99, letter: 'D', gpa: 1.0 },
  { minPercent: 0, maxPercent: 32.99, letter: 'F', gpa: 0.0 },
];

export const SUBJECT_TYPE_LABELS: Record<ResultCalcSubjectType, string> = {
  regular: 'সাধারণ বিষয়',
  combined: 'দুই/একাধিক পত্রের বিষয়',
  practical: 'ব্যবহারিক বিষয়',
  course: 'কোর্স বিষয়',
  optional: 'ঐচ্ছিক / ৪র্থ বিষয়',
};

export function createDefaultResultConfig(params?: {
  academicYear?: string;
  className?: string;
  section?: string;
  exams?: ExamRecord[];
}): ResultCalculationConfig {
  const exams = params?.exams ?? [];
  const defaultExam = exams[0];
  return {
    id: `rc-${Date.now()}`,
    name: '',
    academicYear: params?.academicYear || '২০২৬',
    className: params?.className || 'নবম',
    section: params?.section || 'সকল',
    description: '',
    appliedExamId: undefined,
    examMode: 'weighted',
    examWeights: defaultExam
      ? [
          {
            examId: defaultExam.id,
            examName: defaultExam.name,
            weightPercent: 100,
            mode: 'weighted',
          },
        ]
      : [],
    subjectCombinations: [],
    subjectRules: [],
    gradingScale: DEFAULT_GRADING_SCALE.map((b) => ({ ...b })),
    fourthSubjectEnabled: true,
    fourthSubjectThreshold: 2.0,
    fourthSubjectMode: 'bonus',
    failIfAnyCompulsoryFails: true,
    maxGpa: 5.0,
    updatedAt: new Date().toLocaleDateString('bn-BD'),
    isActive: true,
  };
}

export interface ConfigValidationResult {
  valid: boolean;
  totalWeight: number;
  errors: string[];
  warnings: string[];
}

export function getTotalExamWeight(config: Pick<ResultCalculationConfig, 'examWeights'>): number {
  return Math.round(
    config.examWeights.reduce((acc, w) => acc + (Number(w.weightPercent) || 0), 0) * 100
  ) / 100;
}

export function validateResultConfig(config: ResultCalculationConfig): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!config.name.trim()) {
    errors.push('কনফিগারেশনের নাম লিখুন।');
  }
  if (!config.academicYear.trim()) {
    errors.push('শিক্ষাবর্ষ নির্বাচন করুন।');
  }
  if (!config.className.trim()) {
    errors.push('শ্রেণি নির্বাচন করুন।');
  }
  if (config.examWeights.length === 0) {
    errors.push('অন্তত একটি পরীক্ষা নির্বাচন করুন।');
  }

  const totalWeight = getTotalExamWeight(config);
  if (config.examMode === 'weighted' && config.examWeights.length > 0) {
    if (Math.abs(totalWeight - 100) > 0.01) {
      errors.push(
        `সব পরীক্ষার ওজনের যোগফল ১০০% হতে হবে (বর্তমান: ${toBengaliDigits(totalWeight)}%)।`
      );
    }
    const invalidWeight = config.examWeights.find((w) => w.weightPercent < 0 || w.weightPercent > 100);
    if (invalidWeight) {
      errors.push(`"${invalidWeight.examName}"-এর ওজন ০ থেকে ১০০%-এর মধ্যে হতে হবে।`);
    }
  }

  for (const combo of config.subjectCombinations) {
    if (!combo.combinedSubjectName.trim()) {
      errors.push('সমন্বিত মূল বিষয়ের নাম লিখুন।');
    }
    if (combo.papers.length < 2) {
      warnings.push(
        `"${combo.combinedSubjectName || 'সমন্বিত বিষয়'}"-এ সাধারণত ২ বা তার বেশি পত্র থাকে।`
      );
    }
    const badPaper = combo.papers.find((p) => !p.subjectName.trim() || p.fullMarks <= 0);
    if (badPaper) {
      errors.push(`"${combo.combinedSubjectName || 'সমন্বিত বিষয়'}"-এর প্রতিটি পত্রের নাম ও সঠিক পূর্ণমান দিন।`);
    }
  }

  for (const rule of config.subjectRules) {
    if (!rule.subjectName.trim()) {
      errors.push('বিষয়ভিত্তিক নিয়মে বিষয়ের নাম দিন।');
    }
    if (rule.fullMarks <= 0) {
      errors.push(`"${rule.subjectName}"-এর পূর্ণমান শূন্যের বেশি হতে হবে।`);
    }
    if (rule.passMarks < 0 || rule.passMarks > rule.fullMarks) {
      errors.push(`"${rule.subjectName}"-এর পাস নম্বর পূর্ণমানের চেয়ে বেশি হতে পারবে না।`);
    }
  }

  if (config.gradingScale.length === 0) {
    errors.push('অন্তত একটি গ্রেডিং ধাপ নির্ধারণ করুন।');
  } else {
    const hasZero = config.gradingScale.some((b) => b.minPercent <= 0);
    if (!hasZero) {
      warnings.push('গ্রেডিং স্কেলে ০% থেকে শুরু হওয়া একটি ধাপ (যেমন F) রাখা উচিত।');
    }
  }

  return {
    valid: errors.length === 0,
    totalWeight,
    errors,
    warnings,
  };
}

export function evaluateGradeFromScale(
  percentage: number,
  scale: GradingScaleBand[]
): { letter: string; gpa: number; passed: boolean } {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));
  const sorted = [...scale].sort((a, b) => b.minPercent - a.minPercent);
  for (const band of sorted) {
    if (clamped >= band.minPercent && clamped <= band.maxPercent + 0.001) {
      return {
        letter: band.letter,
        gpa: Number(band.gpa) || 0,
        passed: band.letter !== 'F' && (Number(band.gpa) || 0) > 0,
      };
    }
  }
  // Fallback to closest lower band if there are gaps
  const lower = sorted.find((b) => clamped >= b.minPercent);
  if (lower) {
    return {
      letter: lower.letter,
      gpa: Number(lower.gpa) || 0,
      passed: lower.letter !== 'F' && (Number(lower.gpa) || 0) > 0,
    };
  }
  return { letter: 'F', gpa: 0, passed: false };
}

export interface CalculatedSubjectOutcome {
  key: string;
  subjectName: string;
  type: ResultCalcSubjectType;
  isFourthSubject: boolean;
  countsTowardGpa: boolean;
  fullMarks: number;
  passMarks: number;
  obtained: number;
  percentage: number;
  letter: string;
  gpa: number;
  bonusPoint: number;
  passed: boolean;
  failReason?: string;
  paperDetails?: Array<{
    subjectName: string;
    obtained: number;
    fullMarks: number;
    passMarks: number;
    passed: boolean;
  }>;
  examBreakdown: Array<{
    examId: string;
    examName: string;
    rawObtained: number;
    rawFullMarks: number;
    weightPercent: number;
    weightedMarks: number;
  }>;
}

export interface CalculatedStudentResult {
  studentId: string;
  studentName: string;
  roll: number;
  section: string;
  subjects: CalculatedSubjectOutcome[];
  totalObtained: number;
  totalFullMarks: number;
  percentage: number;
  baseGpa: number;
  fourthBonus: number;
  finalGpa: number;
  finalLetter: string;
  passed: boolean;
}

export interface RawSubjectExamScore {
  examId: string;
  examName: string;
  subjectName: string;
  obtained: number;
  fullMarks: number;
  theoryObtained?: number;
  practicalObtained?: number;
  absent?: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeWeightedSubjectMark(
  subjectName: string,
  config: ResultCalculationConfig,
  rawScores: RawSubjectExamScore[],
  fallbackFullMarks?: number
): {
  obtained: number;
  fullMarks: number;
  theoryObtained: number;
  practicalObtained: number;
  hasAnyScore: boolean;
  examBreakdown: CalculatedSubjectOutcome['examBreakdown'];
} {
  const examWeights = config.examWeights;
  if (examWeights.length === 0) {
    return {
      obtained: 0,
      fullMarks: fallbackFullMarks ?? 100,
      theoryObtained: 0,
      practicalObtained: 0,
      hasAnyScore: false,
      examBreakdown: [],
    };
  }

  let hasAnyScore = false;
  let theorySum = 0;
  let practicalSum = 0;
  const breakdown: CalculatedSubjectOutcome['examBreakdown'] = [];

  if (config.examMode === 'direct') {
    let obtainedSum = 0;
    let fullSum = 0;
    for (const ew of examWeights) {
      const match = rawScores.find(
        (s) => s.examId === ew.examId && s.subjectName === subjectName
      );
      const rawObt = match && !match.absent ? match.obtained : 0;
      const rawFull = match ? match.fullMarks : fallbackFullMarks ?? 100;
      if (match) hasAnyScore = true;
      obtainedSum += rawObt;
      fullSum += rawFull;
      theorySum += match?.theoryObtained ?? 0;
      practicalSum += match?.practicalObtained ?? 0;
      breakdown.push({
        examId: ew.examId,
        examName: ew.examName,
        rawObtained: round2(rawObt),
        rawFullMarks: round2(rawFull),
        weightPercent: 100,
        weightedMarks: round2(rawObt),
      });
    }
    return {
      obtained: round2(obtainedSum),
      fullMarks: round2(fullSum || fallbackFullMarks || 100),
      theoryObtained: round2(theorySum),
      practicalObtained: round2(practicalSum),
      hasAnyScore,
      examBreakdown: breakdown,
    };
  }

  // Weighted percentage mode
  const weightSum = examWeights.reduce((acc, w) => acc + (Number(w.weightPercent) || 0), 0) || 100;
  const targetFull =
    fallbackFullMarks ??
    rawScores.find((s) => s.subjectName === subjectName)?.fullMarks ??
    100;
  let weightedTotal = 0;

  for (const ew of examWeights) {
    const match = rawScores.find(
      (s) => s.examId === ew.examId && s.subjectName === subjectName
    );
    const weight = (Number(ew.weightPercent) || 0) / weightSum;
    const rawFull = match && match.fullMarks > 0 ? match.fullMarks : targetFull;
    const rawObt = match && !match.absent ? match.obtained : 0;
    if (match) hasAnyScore = true;
    const normalizedToTarget = rawFull > 0 ? (rawObt / rawFull) * targetFull : 0;
    const weightedMarks = normalizedToTarget * weight;
    weightedTotal += weightedMarks;
    theorySum += (match?.theoryObtained ?? 0) * weight;
    practicalSum += (match?.practicalObtained ?? 0) * weight;
    breakdown.push({
      examId: ew.examId,
      examName: ew.examName,
      rawObtained: round2(rawObt),
      rawFullMarks: round2(rawFull),
      weightPercent: ew.weightPercent,
      weightedMarks: round2(weightedMarks),
    });
  }

  return {
    obtained: round2(weightedTotal),
    fullMarks: round2(targetFull),
    theoryObtained: round2(theorySum),
    practicalObtained: round2(practicalSum),
    hasAnyScore,
    examBreakdown: breakdown,
  };
}

/**
 * Core pure result calculation engine.
 * Combines exams (weighted or direct), combines papers (e.g., Bangla 1st + 2nd),
 * applies subject-specific rules (regular, combined, practical, course, optional),
 * and computes final GPA & letter grade using the configured grading scale.
 */
export function calculateResultFromScores(params: {
  studentId: string;
  studentName: string;
  roll: number;
  section: string;
  fourthSubjectName?: string;
  config: ResultCalculationConfig;
  rawScores: RawSubjectExamScore[];
}): CalculatedStudentResult {
  const { studentId, studentName, roll, section, fourthSubjectName, config, rawScores } = params;

  const scale = config.gradingScale.length > 0 ? config.gradingScale : DEFAULT_GRADING_SCALE;
  const rulesByName = new Map<string, SubjectCalculationRule>();
  for (const r of config.subjectRules) {
    if (r.subjectName.trim()) {
      rulesByName.set(r.subjectName.trim(), r);
    }
  }

  const combinedPaperNames = new Set<string>();
  const outcomes: CalculatedSubjectOutcome[] = [];

  // 1) Process combined multi-paper subjects first
  for (const combo of config.subjectCombinations) {
    if (!combo.combinedSubjectName.trim() || combo.papers.length === 0) continue;
    const rule = rulesByName.get(combo.combinedSubjectName.trim());
    const paperDetails: NonNullable<CalculatedSubjectOutcome['paperDetails']> = [];
    let combinedObtained = 0;
    let combinedFull = 0;
    let combinedPass = 0;
    let anyPaperFailed = false;
    let anyPaperHasScore = false;
    let failedPaperLabel = '';
    const mergedBreakdown: CalculatedSubjectOutcome['examBreakdown'] = [];

    for (const paper of combo.papers) {
      const pName = paper.subjectName.trim();
      if (!pName) continue;
      combinedPaperNames.add(pName);
      const calc = computeWeightedSubjectMark(pName, config, rawScores, paper.fullMarks);
      if (calc.hasAnyScore) anyPaperHasScore = true;
      const pFull = calc.fullMarks || paper.fullMarks;
      const pPass = paper.passMarks ?? Math.round(pFull * 0.33);
      const pPassed = calc.obtained >= pPass;
      if (!pPassed && combo.separatePaperPass) {
        anyPaperFailed = true;
        if (!failedPaperLabel) failedPaperLabel = `${pName}-এ ফেল`;
      }
      combinedObtained += calc.obtained;
      combinedFull += pFull;
      combinedPass += pPass;
      paperDetails.push({
        subjectName: pName,
        obtained: round2(calc.obtained),
        fullMarks: round2(pFull),
        passMarks: round2(pPass),
        passed: pPassed,
      });
      for (const bd of calc.examBreakdown) {
        const existing = mergedBreakdown.find((x) => x.examId === bd.examId);
        if (existing) {
          existing.rawObtained = round2(existing.rawObtained + bd.rawObtained);
          existing.rawFullMarks = round2(existing.rawFullMarks + bd.rawFullMarks);
          existing.weightedMarks = round2(existing.weightedMarks + bd.weightedMarks);
        } else {
          mergedBreakdown.push({ ...bd });
        }
      }
    }

    if (rawScores.length > 0 && !anyPaperHasScore) continue;

    const totalFull = rule?.fullMarks && rule.fullMarks > 0 ? rule.fullMarks : combinedFull;
    const totalPass = rule?.passMarks && rule.passMarks > 0 ? rule.passMarks : combinedPass;
    const percentage = totalFull > 0 ? (combinedObtained / totalFull) * 100 : 0;
    const grade = evaluateGradeFromScale(percentage, scale);

    const passed =
      !anyPaperFailed &&
      combinedObtained >= totalPass &&
      (combo.combinedGrading ? grade.passed : true);
    const isFourth =
      Boolean(config.fourthSubjectEnabled) &&
      (rule?.type === 'optional' ||
        (Boolean(fourthSubjectName) && fourthSubjectName === combo.combinedSubjectName));
    const countsTowardGpa = rule ? rule.countsTowardGpa : true;
    const finalLetter = passed ? grade.letter : 'F';
    const finalGpa = passed ? Math.min(config.maxGpa, grade.gpa) : 0;
    const bonusPoint =
      isFourth && config.fourthSubjectMode === 'bonus' && passed
        ? round2(Math.max(0, finalGpa - config.fourthSubjectThreshold))
        : 0;

    outcomes.push({
      key: `combo-${combo.id}`,
      subjectName: combo.combinedSubjectName,
      type: 'combined',
      isFourthSubject: isFourth,
      countsTowardGpa,
      fullMarks: round2(totalFull),
      passMarks: round2(totalPass),
      obtained: round2(combinedObtained),
      percentage: round2(percentage),
      letter: finalLetter,
      gpa: finalGpa,
      bonusPoint,
      passed,
      failReason: passed ? undefined : failedPaperLabel || 'মোট নম্বরে ফেল',
      paperDetails,
      examBreakdown: mergedBreakdown,
    });
  }

  // 2) Collect remaining standalone subjects from both rawScores and subjectRules
  const standaloneNames = new Set<string>();
  for (const s of rawScores) {
    const trimmed = s.subjectName.trim();
    if (trimmed && !combinedPaperNames.has(trimmed)) standaloneNames.add(trimmed);
  }
  for (const r of config.subjectRules) {
    const trimmed = r.subjectName.trim();
    if (
      trimmed &&
      !combinedPaperNames.has(trimmed) &&
      !config.subjectCombinations.some((c) => c.combinedSubjectName.trim() === trimmed)
    ) {
      standaloneNames.add(trimmed);
    }
  }

  for (const subjectName of standaloneNames) {
    const rule = rulesByName.get(subjectName);
    const calc = computeWeightedSubjectMark(
      subjectName,
      config,
      rawScores,
      rule?.fullMarks
    );
    if (!calc.hasAnyScore && rawScores.length > 0 && !rule) continue;

    const fullMarks = rule?.fullMarks && rule.fullMarks > 0 ? rule.fullMarks : calc.fullMarks;
    const passMarks =
      rule?.passMarks !== undefined && rule.passMarks >= 0
        ? rule.passMarks
        : Math.round(fullMarks * 0.33);
    const percentage = fullMarks > 0 ? (calc.obtained / fullMarks) * 100 : 0;
    const grade = evaluateGradeFromScale(percentage, scale);

    let failedReason = '';
    let passed = calc.obtained >= passMarks && grade.passed;
    if (rule?.type === 'practical' && rule.separatePassRequired) {
      const tPass = rule.theoryPassMarks ?? 0;
      const pPass = rule.practicalPassMarks ?? 0;
      if (tPass > 0 && calc.theoryObtained < tPass) {
        passed = false;
        failedReason = 'তত্ত্বীয়ে ফেল';
      } else if (pPass > 0 && calc.practicalObtained < pPass) {
        passed = false;
        failedReason = 'ব্যবহারিকে ফেল';
      }
    }
    if (!passed && !failedReason) {
      failedReason = rule?.type === 'course' ? 'কোর্স শর্তে অকৃতকার্য' : 'মোট নম্বরে ফেল';
    }

    const isFourth =
      Boolean(config.fourthSubjectEnabled) &&
      (rule?.type === 'optional' ||
        (Boolean(fourthSubjectName) && fourthSubjectName === subjectName));
    const finalLetter = passed ? grade.letter : 'F';
    const finalGpa = passed ? Math.min(config.maxGpa, grade.gpa) : 0;
    const bonusPoint =
      isFourth && config.fourthSubjectMode === 'bonus' && passed
        ? round2(Math.max(0, finalGpa - config.fourthSubjectThreshold))
        : 0;

    outcomes.push({
      key: `sub-${subjectName}`,
      subjectName,
      type: rule?.type ?? (isFourth ? 'optional' : 'regular'),
      isFourthSubject: isFourth,
      countsTowardGpa: rule ? rule.countsTowardGpa : true,
      fullMarks: round2(fullMarks),
      passMarks: round2(passMarks),
      obtained: round2(calc.obtained),
      percentage: round2(percentage),
      letter: finalLetter,
      gpa: finalGpa,
      bonusPoint,
      passed,
      failReason: passed ? undefined : failedReason,
      examBreakdown: calc.examBreakdown,
    });
  }

  // 3) Final GPA & Letter Grade aggregation
  const counted = outcomes.filter((o) => o.countsTowardGpa);
  const compulsory = counted.filter(
    (o) => !o.isFourthSubject || config.fourthSubjectMode === 'include'
  );
  const fourthSubjects = counted.filter(
    (o) => o.isFourthSubject && config.fourthSubjectMode === 'bonus'
  );

  const compulsoryFailed =
    config.failIfAnyCompulsoryFails && compulsory.some((o) => !o.passed);
  const divisor = compulsory.length || 1;
  const compulsoryGpaSum = compulsory.reduce((acc, o) => acc + o.gpa, 0);
  const fourthBonus = round2(fourthSubjects.reduce((acc, o) => acc + o.bonusPoint, 0));

  const baseGpa = compulsoryFailed
    ? 0
    : round2(Math.min(config.maxGpa, compulsoryGpaSum / divisor));
  const finalGpa = compulsoryFailed
    ? 0
    : round2(
        Math.min(
          config.maxGpa,
          (compulsoryGpaSum + (config.fourthSubjectEnabled ? fourthBonus : 0)) / divisor
        )
      );

  const totalObtained = round2(outcomes.reduce((acc, o) => acc + o.obtained, 0));
  const totalFullMarks = round2(outcomes.reduce((acc, o) => acc + o.fullMarks, 0));
  const overallPercent = totalFullMarks > 0 ? round2((totalObtained / totalFullMarks) * 100) : 0;

  // Map final GPA to letter grade from the configured scale
  const sortedByGpa = [...scale].sort((a, b) => b.gpa - a.gpa);
  const matchedLetter = compulsoryFailed
    ? 'F'
    : sortedByGpa.find((b) => finalGpa >= b.gpa)?.letter ?? 'F';

  return {
    studentId,
    studentName,
    roll,
    section,
    subjects: outcomes,
    totalObtained,
    totalFullMarks,
    percentage: overallPercent,
    baseGpa,
    fourthBonus: config.fourthSubjectEnabled ? fourthBonus : 0,
    finalGpa,
    finalLetter: matchedLetter,
    passed: !compulsoryFailed && finalGpa > 0,
  };
}

/**
 * Extracts raw per-exam subject scores for a real student from saved MarkSheetRecords
 * and evaluates the student's combined result under `config`.
 */
export function calculateStudentResultWithConfig(params: {
  student: StudentRecord;
  config: ResultCalculationConfig;
  exams: ExamRecord[];
  markSheets: MarkSheetRecord[];
}): CalculatedStudentResult {
  const { student, config, exams, markSheets } = params;
  const targetExamIds = new Set(config.examWeights.map((w) => w.examId));
  const rawScores: RawSubjectExamScore[] = [];

  for (const ms of markSheets) {
    if (!targetExamIds.has(ms.examId)) continue;
    if (ms.className !== student.className) continue;
    const row = ms.rows.find((r) => r.studentId === student.studentId);
    if (!row && ms.section !== student.section) continue;
    const examName = exams.find((e) => e.id === ms.examId)?.name ?? ms.examId;
    const components = resolveMarkSheetComponents({
      components: ms.components,
      writtenMax: ms.writtenMax,
      mcqMax: ms.mcqMax,
      practicalMax: ms.practicalMax,
      passMarks: ms.passMarks,
      passingSystem: ms.passingSystem,
    });
    const obtained = row ? getRowTotal(row, components) : 0;
    const theoryObtained = row
      ? row.absent
        ? 0
        : (Number(row.written) || 0) + (Number(row.mcq) || 0)
      : 0;
    const practicalObtained = row && !row.absent ? Number(row.practical) || 0 : 0;
    rawScores.push({
      examId: ms.examId,
      examName,
      subjectName: ms.subject,
      obtained,
      fullMarks: ms.fullMarks,
      theoryObtained,
      practicalObtained,
      absent: Boolean(row?.absent),
    });
  }

  return calculateResultFromScores({
    studentId: student.studentId,
    studentName: student.name,
    roll: student.roll,
    section: student.section,
    fourthSubjectName: student.fourthSubject,
    config,
    rawScores,
  });
}

export function findAppliedConfigForExam(
  resultConfigs: ResultCalculationConfig[],
  exam: ExamRecord | undefined
): ResultCalculationConfig | undefined {
  if (!exam) return undefined;
  return resultConfigs.find((c) => c.isActive && c.appliedExamId === exam.id);
}

/**
 * Generates realistic editable sample rows for Step 6 (Preview & Verify).
 */
export function buildSamplePreviewScores(
  config: ResultCalculationConfig
): RawSubjectExamScore[] {
  const sampleSubjects = new Set<string>();
  for (const combo of config.subjectCombinations) {
    for (const p of combo.papers) {
      if (p.subjectName.trim()) sampleSubjects.add(p.subjectName.trim());
    }
  }
  for (const rule of config.subjectRules) {
    if (
      rule.subjectName.trim() &&
      !config.subjectCombinations.some((c) => c.combinedSubjectName.trim() === rule.subjectName.trim())
    ) {
      sampleSubjects.add(rule.subjectName.trim());
    }
  }
  if (sampleSubjects.size === 0) {
    sampleSubjects.add('বাংলা ১ম পত্র');
    sampleSubjects.add('বাংলা ২য় পত্র');
    sampleSubjects.add('গণিত');
  }

  const rows: RawSubjectExamScore[] = [];
  for (const ew of config.examWeights) {
    let idx = 0;
    for (const sub of sampleSubjects) {
      const comboPaper = config.subjectCombinations
        .flatMap((c) => c.papers)
        .find((p) => p.subjectName.trim() === sub);
      const rule = config.subjectRules.find((r) => r.subjectName.trim() === sub);
      const fullMarks = comboPaper?.fullMarks ?? rule?.fullMarks ?? 100;
      const sampleRatio = idx % 3 === 0 ? 0.84 : idx % 3 === 1 ? 0.78 : 0.88;
      const obtained = Math.round(fullMarks * sampleRatio);
      const practicalObtained =
        rule?.type === 'practical'
          ? Math.round((rule.practicalFullMarks ?? fullMarks * 0.25) * 0.85)
          : 0;
      const theoryObtained = Math.max(0, obtained - practicalObtained);
      rows.push({
        examId: ew.examId,
        examName: ew.examName,
        subjectName: sub,
        obtained,
        fullMarks,
        theoryObtained,
        practicalObtained,
      });
      idx += 1;
    }
  }
  return rows;
}
