import type {
  ClassRecord,
  ExamRecord,
  FinalCalculationRules,
  GradingScaleBand,
  GroupSubjectPassRule,
  MarkSheetComponentMeta,
  MarkSheetRecord,
  PassingSystem,
  ResultTableTemplate,
  StudentRecord,
  TableBuilderColumn,
  TableBuilderGroup,
  TableBuilderRow,
  TableBuilderSubgroup,
  TableColumnDataType,
  TableFormulaType,
  TableGroupType,
} from '../data/portalTypes';
import { formatBengaliGpa, toBengaliDigits } from './academic';
import { getRowTotal, resolveMarkSheetComponents } from './marksOverview';

export const COLUMN_DATA_TYPE_LABELS: Record<TableColumnDataType, string> = {
  subject: 'বিষয় / বিবরণ',
  exam: 'পরীক্ষা',
  fullMarks: 'পূর্ণমান',
  written: 'লিখিত (Written)',
  mcq: 'MCQ',
  theory: 'তত্ত্বীয় (লিখিত+MCQ)',
  practical: 'ব্যবহারিক (Practical)',
  passingSystem: 'পাস নিয়ম',
  obtainedMarks: 'প্রাপ্ত নম্বর',
  percentage: 'শতকরা (%)',
  grade: 'গ্রেড',
  gradePoint: 'Grade Point',
  weightedMarks: 'ওজনকৃত নম্বর',
  remarks: 'মন্তব্য',
  custom: 'কাস্টম',
};

export const FORMULA_TYPE_LABELS: Record<TableFormulaType, string> = {
  total: 'Total Marks (মোট নম্বর)',
  weighted: 'Weighted Marks (ওজনকৃত নম্বর)',
  average: 'Average Marks (গড় নম্বর)',
  combined: 'Combined Marks (সমন্বিত নম্বর)',
  grade: 'Final Grade (চূড়ান্ত গ্রেড)',
  gpa: 'GPA (গ্রেড পয়েন্ট গড়)',
};

export const GROUP_TYPE_LABELS: Record<TableGroupType, string> = {
  exam: 'পরীক্ষা ভিত্তিক গ্রুপ',
  subject_group: 'বিষয় / পত্র সমন্বয় গ্রুপ',
  calculation: 'ফাইনাল ক্যালকুলেশন গ্রুপ',
};

let seq = 1;
export function nextBuilderId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export const DEFAULT_GRADE_SCALE: GradingScaleBand[] = [
  { minPercent: 80, maxPercent: 100, letter: 'A+', gpa: 5.0 },
  { minPercent: 70, maxPercent: 79.99, letter: 'A', gpa: 4.0 },
  { minPercent: 60, maxPercent: 69.99, letter: 'A-', gpa: 3.5 },
  { minPercent: 50, maxPercent: 59.99, letter: 'B', gpa: 3.0 },
  { minPercent: 40, maxPercent: 49.99, letter: 'C', gpa: 2.0 },
  { minPercent: 33, maxPercent: 39.99, letter: 'D', gpa: 1.0 },
  { minPercent: 0, maxPercent: 32.99, letter: 'F', gpa: 0.0 },
];

export const DEFAULT_FINAL_CALC_RULES: FinalCalculationRules = {
  subjectCombinationMode: 'weighted',
  groupSubjectPassRule: 'combined',
  fullMarksMode: 'sum',
  defaultPassPercent: 33,
  separateTheoryPracticalPass: true,
  failOnAnyCompulsoryFail: true,
  maxGpa: 5.0,
  gpaRounding: '2_decimal',
  optionalSubjectEnabled: true,
  optionalSubjectMode: 'bonus',
  optionalSubjectThreshold: 2.0,
  meritScope: 'section',
  gradeScale: DEFAULT_GRADE_SCALE,
};

export function gradeFromPercent(
  percent: number,
  scale: GradingScaleBand[] = DEFAULT_GRADE_SCALE
): { letter: string; gpa: number; passed: boolean } {
  const p = Number.isFinite(percent) ? percent : 0;
  for (const band of scale) {
    if (p >= band.minPercent && p <= band.maxPercent + 0.001) {
      return {
        letter: band.letter,
        gpa: band.gpa,
        passed: band.letter !== 'F' && band.gpa > 0,
      };
    }
  }
  if (p >= 80) return { letter: 'A+', gpa: 5.0, passed: true };
  if (p >= 70) return { letter: 'A', gpa: 4.0, passed: true };
  if (p >= 60) return { letter: 'A-', gpa: 3.5, passed: true };
  if (p >= 50) return { letter: 'B', gpa: 3.0, passed: true };
  if (p >= 40) return { letter: 'C', gpa: 2.0, passed: true };
  if (p >= 33) return { letter: 'D', gpa: 1.0, passed: true };
  return { letter: 'F', gpa: 0.0, passed: false };
}

export function letterFromGpa(gpa: number): string {
  if (gpa >= 5.0) return 'A+';
  if (gpa >= 4.0) return 'A';
  if (gpa >= 3.5) return 'A-';
  if (gpa >= 3.0) return 'B';
  if (gpa >= 2.0) return 'C';
  if (gpa >= 1.0) return 'D';
  return 'F';
}

export function createDefaultGroupColumns(type: TableGroupType): TableBuilderColumn[] {
  if (type === 'calculation') {
    return [
      { id: nextBuilderId('col'), label: 'হিসাব / বিবরণ', dataType: 'subject', width: 265 },
      { id: nextBuilderId('col'), label: 'পূর্ণমান', dataType: 'fullMarks', width: 95 },
      { id: nextBuilderId('col'), label: 'প্রাপ্ত / ফলাফল', dataType: 'obtainedMarks', width: 130 },
      { id: nextBuilderId('col'), label: 'শতকরা (%)', dataType: 'percentage', width: 105 },
      { id: nextBuilderId('col'), label: 'গ্রেড', dataType: 'grade', width: 85 },
    ];
  }
  return [
    { id: nextBuilderId('col'), label: 'বিষয়', dataType: 'subject', width: 170 },
    { id: nextBuilderId('col'), label: 'পূর্ণমান', dataType: 'fullMarks', width: 80 },
    { id: nextBuilderId('col'), label: 'প্রাপ্ত নম্বর', dataType: 'obtainedMarks', width: 92 },
    { id: nextBuilderId('col'), label: 'গ্রেড', dataType: 'grade', width: 70 },
  ];
}

export function createEmptyResultTable(params: {
  name?: string;
  className: string;
  section: string;
  academicYear?: string;
}): ResultTableTemplate {
  const year = params.academicYear || '২০২৬';
  return {
    id: nextBuilderId('rtbl'),
    name: params.name?.trim() || `${params.className} শ্রেণি (${params.section}) — নতুন রেজাল্ট টেবিল`,
    className: params.className,
    section: params.section,
    academicYear: year,
    description: '',
    groups: [],
    calculationRules: { ...DEFAULT_FINAL_CALC_RULES, gradeScale: DEFAULT_GRADE_SCALE.map((b) => ({ ...b })) },
    status: 'Draft',
    updatedAt: new Date().toLocaleDateString('bn-BD'),
  };
}

export function createSampleQuizAnnualTable(params: {
  className: string;
  section: string;
  academicYear?: string;
  exams?: ExamRecord[];
  subjects?: string[];
  name?: string;
}): ResultTableTemplate {
  const year = params.academicYear || '২০২৬';
  const examA = params.exams?.[0];
  const examB = params.exams?.[1] ?? params.exams?.[0];
  const subList =
    params.subjects && params.subjects.length >= 2
      ? params.subjects.slice(0, 3)
      : ['গণিত', 'বিজ্ঞান'];

  const quizGroupId = nextBuilderId('grp');
  const annualGroupId = nextBuilderId('grp');
  const finalGroupId = nextBuilderId('grp');

  const quizRows: TableBuilderRow[] = subList.map((sub, i) => ({
    id: nextBuilderId('row'),
    type: 'subject',
    label: sub,
    subjectName: sub,
    examId: examA?.id,
    fullMarks: 100,
    passMarks: 33,
    obtainedMarks: i === 0 ? 80 : i === 1 ? 75 : 82,
    remarks: 'ভালো',
  }));

  const annualRows: TableBuilderRow[] = subList.map((sub, i) => ({
    id: nextBuilderId('row'),
    type: 'subject',
    label: sub,
    subjectName: sub,
    examId: examB?.id,
    fullMarks: 100,
    passMarks: 33,
    obtainedMarks: i === 0 ? 90 : i === 1 ? 85 : 88,
    remarks: 'চমৎকার',
  }));

  return {
    id: nextBuilderId('rtbl'),
    name:
      params.name?.trim() ||
      `${params.className} শ্রেণি (শাখা ${params.section}) — সমন্বিত রেজাল্ট কার্ড`,
    className: params.className,
    section: params.section,
    academicYear: year,
    description: 'কুইজ (২৫%) ও বার্ষিক (৭৫%) পরীক্ষার সমন্বয়ে স্বয়ংক্রিয় চূড়ান্ত ফলাফল টেবিল।',
    status: 'Draft',
    updatedAt: new Date().toLocaleDateString('bn-BD'),
    groups: [
      {
        id: quizGroupId,
        name: 'Group 01 — Quiz Examination',
        type: 'exam',
        examId: examA?.id,
        examName: examA?.name ?? 'কুইজ পরীক্ষা',
        weightPercent: 25,
        collapsed: false,
        columns: createDefaultGroupColumns('exam'),
        rows: quizRows,
        subgroups: [],
      },
      {
        id: annualGroupId,
        name: 'Group 02 — Annual Examination',
        type: 'exam',
        examId: examB?.id,
        examName: examB?.name ?? 'বার্ষিক পরীক্ষা',
        weightPercent: 75,
        collapsed: false,
        columns: createDefaultGroupColumns('exam'),
        rows: annualRows,
        subgroups: [],
      },
      {
        id: finalGroupId,
        name: 'Final Calculation Group',
        type: 'calculation',
        collapsed: false,
        sourceGroupIds: [quizGroupId, annualGroupId],
        columns: createDefaultGroupColumns('calculation'),
        subgroups: [],
        rows: [
          {
            id: nextBuilderId('row'),
            type: 'calculation',
            label: 'মোট নম্বর (Total Marks)',
            formula: 'total',
            sourceGroupIds: [quizGroupId, annualGroupId],
            remarks: 'সব গ্রুপের যোগফল',
          },
          {
            id: nextBuilderId('row'),
            type: 'calculation',
            label: 'ওজনকৃত নম্বর (Weighted Marks)',
            formula: 'weighted',
            sourceGroupIds: [quizGroupId, annualGroupId],
            remarks: '২৫% + ৭৫% সমন্বিত',
          },
          {
            id: nextBuilderId('row'),
            type: 'calculation',
            label: 'গড় নম্বর (Average Marks)',
            formula: 'average',
            sourceGroupIds: [quizGroupId, annualGroupId],
            remarks: 'বিষয়ভিত্তিক গড়',
          },
          {
            id: nextBuilderId('row'),
            type: 'calculation',
            label: 'চূড়ান্ত গ্রেড (Final Grade)',
            formula: 'grade',
            sourceGroupIds: [quizGroupId, annualGroupId],
            remarks: 'ওজনকৃত ফলাফল অনুসারে',
          },
          {
            id: nextBuilderId('row'),
            type: 'calculation',
            label: 'চূড়ান্ত GPA',
            formula: 'gpa',
            sourceGroupIds: [quizGroupId, annualGroupId],
            remarks: 'সর্বোচ্চ ৫.০০ স্কেল',
          },
        ],
      },
    ],
  };
}

export interface TableEvaluationContext {
  student?: StudentRecord | null;
  markSheets?: MarkSheetRecord[];
  exams?: ExamRecord[];
  useRealMarks?: boolean;
}

export interface EvaluatedRowResult {
  rowId: string;
  label: string;
  examName: string;
  fullMarks: number;
  obtained: number;
  writtenMax?: number;
  writtenPass?: number;
  writtenObtained?: number;
  mcqMax?: number;
  mcqPass?: number;
  mcqObtained?: number;
  theoryMax?: number;
  theoryPass?: number;
  theoryObtained?: number;
  practicalMax?: number;
  practicalPass?: number;
  practicalObtained?: number;
  passingSystem?: PassingSystem;
  hasSeparateMarks?: boolean;
  absent?: boolean;
  passed?: boolean;
  failReason?: string;
  percentage: number;
  grade: string;
  gpa: number;
  weightedMarks: number;
  remarks: string;
  sourceLabel?: string;
  isFromRealMarkSheet: boolean;
  displayValue: string;
}

export interface EvaluatedGroupResult {
  groupId: string;
  totalFullMarks: number;
  totalObtained: number;
  averageObtained: number;
  percentage: number;
  weightedContribution: number;
  grade: string;
  gpa: number;
  rowResults: Record<string, EvaluatedRowResult>;
}

export interface EvaluatedTableResult {
  groups: Record<string, EvaluatedGroupResult>;
  finalTotalFullMarks: number;
  finalTotalObtained: number;
  finalWeightedScore: number;
  finalWeightedMax: number;
  finalPercentage: number;
  finalGrade: string;
  finalGpa: number;
  passed: boolean;
}

interface RealMarkSnapshot {
  obtained: number;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  writtenPass: number;
  writtenObtained: number;
  mcqMax: number;
  mcqPass: number;
  mcqObtained: number;
  theoryMax: number;
  theoryPass: number;
  theoryObtained: number;
  practicalMax: number;
  practicalPass: number;
  practicalObtained: number;
  passingSystem: PassingSystem;
  absent: boolean;
  components: MarkSheetComponentMeta[];
}

function lookupRealMark(
  row: TableBuilderRow,
  group: TableBuilderGroup,
  ctx?: TableEvaluationContext
): RealMarkSnapshot | null {
  if (!ctx?.useRealMarks || !ctx.student || !ctx.markSheets?.length) return null;
  const targetExamId = row.examId || group.examId;
  const targetSubject = (row.subjectName || row.paperName || row.label).trim();
  if (!targetExamId || !targetSubject) return null;
  const sheet = ctx.markSheets.find(
    (ms) =>
      ms.examId === targetExamId &&
      ms.className === ctx.student!.className &&
      (ms.section === ctx.student!.section || !ms.section) &&
      ms.subject.trim().toLowerCase() === targetSubject.toLowerCase()
  );
  if (!sheet) return null;
  const studentRow = sheet.rows.find((r) => r.studentId === ctx.student!.studentId);
  if (!studentRow) return null;
  const components = resolveMarkSheetComponents({
    components: sheet.components,
    writtenMax: sheet.writtenMax,
    mcqMax: sheet.mcqMax,
    practicalMax: sheet.practicalMax,
    passMarks: sheet.passMarks,
    passingSystem: sheet.passingSystem,
  });
  const wComp = components.find((c) => c.key === 'written' || c.key === 'cq');
  const mComp = components.find((c) => c.key === 'mcq');
  const pComp = components.find((c) => c.key === 'practical');

  const writtenMax = wComp?.fullMarks ?? (Number(sheet.writtenMax) || 0);
  const mcqMax = mComp?.fullMarks ?? (Number(sheet.mcqMax) || 0);
  const practicalMax = pComp?.fullMarks ?? (Number(sheet.practicalMax) || 0);

  const writtenPass = wComp?.passMarks ?? Math.round(writtenMax * 0.33);
  const mcqPass = mComp?.passMarks ?? Math.round(mcqMax * 0.33);
  const practicalPass = pComp?.passMarks ?? Math.round(practicalMax * 0.33);

  const absent = Boolean(studentRow.absent);
  const writtenObtained = absent ? 0 : Number(studentRow.written) || 0;
  const mcqObtained = absent ? 0 : Number(studentRow.mcq) || 0;
  const practicalObtained = absent ? 0 : Number(studentRow.practical) || 0;

  return {
    obtained: round2(getRowTotal(studentRow, components)),
    fullMarks: sheet.fullMarks || row.fullMarks || 100,
    passMarks: sheet.passMarks || row.passMarks || 33,
    writtenMax,
    writtenPass,
    writtenObtained,
    mcqMax,
    mcqPass,
    mcqObtained,
    theoryMax: writtenMax + mcqMax,
    theoryPass: writtenPass + mcqPass,
    theoryObtained: writtenObtained + mcqObtained,
    practicalMax,
    practicalPass,
    practicalObtained,
    passingSystem: sheet.passingSystem ?? row.passingSystem ?? 'combined',
    absent,
    components,
  };
}

function evaluateDataRow(
  row: TableBuilderRow,
  group: TableBuilderGroup,
  ctx?: TableEvaluationContext
): EvaluatedRowResult {
  const real = lookupRealMark(row, group, ctx);

  const writtenMax = real?.writtenMax ?? row.writtenMax ?? 0;
  const mcqMax = real?.mcqMax ?? row.mcqMax ?? 0;
  const practicalMax = real?.practicalMax ?? row.practicalMax ?? 0;
  const hasSeparateMarks =
    Boolean(row.hasSeparateMarks) ||
    practicalMax > 0 ||
    (writtenMax > 0 && mcqMax > 0) ||
    Boolean(real && (real.practicalMax > 0 || (real.writtenMax > 0 && real.mcqMax > 0)));

  const writtenPass = real?.writtenPass ?? row.writtenPass ?? (writtenMax > 0 ? Math.round(writtenMax * 0.33) : 0);
  const mcqPass = real?.mcqPass ?? row.mcqPass ?? (mcqMax > 0 ? Math.round(mcqMax * 0.33) : 0);
  const practicalPass = real?.practicalPass ?? row.practicalPass ?? (practicalMax > 0 ? Math.round(practicalMax * 0.33) : 0);

  const writtenObtained = real
    ? real.writtenObtained
    : row.writtenObtained ?? (hasSeparateMarks ? 0 : Number(row.obtainedMarks) || 0);
  const mcqObtained = real ? real.mcqObtained : row.mcqObtained ?? 0;
  const practicalObtained = real ? real.practicalObtained : row.practicalObtained ?? 0;

  const theoryMax = real?.theoryMax ?? row.theoryMax ?? writtenMax + mcqMax;
  const theoryPass = real?.theoryPass ?? row.theoryPass ?? writtenPass + mcqPass;
  const theoryObtained = real
    ? real.theoryObtained
    : row.theoryObtained ?? writtenObtained + mcqObtained;

  const passingSystem: PassingSystem = real?.passingSystem ?? row.passingSystem ?? 'combined';
  const absent = Boolean(real?.absent ?? row.absent);

  const fullMarks = real?.fullMarks ?? (Number(row.fullMarks) || 100);
  const passMarks = real?.passMarks ?? (Number(row.passMarks) || Math.round(fullMarks * 0.33));
  const obtained = real
    ? real.obtained
    : hasSeparateMarks &&
        (row.writtenObtained !== undefined ||
          row.mcqObtained !== undefined ||
          row.practicalObtained !== undefined)
      ? round2(writtenObtained + mcqObtained + practicalObtained)
      : Number(row.obtainedMarks) || 0;

  const percentage = fullMarks > 0 ? round2((obtained / fullMarks) * 100) : 0;
  const g = gradeFromPercent(percentage);

  // Separate pass rule check (Theory/Written/MCQ/Practical)
  let failReason = '';
  let passed = !absent && obtained >= passMarks && g.passed;
  if (absent) {
    passed = false;
    failReason = 'অনুপস্থিত';
  } else if (passingSystem === 'separate') {
    if (writtenMax > 0 && writtenObtained < writtenPass) {
      passed = false;
      failReason = 'লিখিতে ফেল';
    } else if (mcqMax > 0 && mcqObtained < mcqPass) {
      passed = false;
      failReason = 'MCQ-তে ফেল';
    } else if (practicalMax > 0 && practicalObtained < practicalPass) {
      passed = false;
      failReason = 'ব্যবহারিকে ফেল';
    }
  } else if (practicalMax > 0 && practicalPass > 0 && practicalObtained < practicalPass) {
    // Practical minimum check when separate practical component exists
    passed = false;
    failReason = 'ব্যবহারিকে ফেল';
  } else if (practicalMax > 0 && theoryPass > 0 && theoryObtained < theoryPass) {
    passed = false;
    failReason = 'তত্ত্বীয়ে ফেল';
  }
  if (!passed && !failReason) {
    failReason = 'মোট নম্বরে ফেল';
  }

  const finalLetter = passed ? g.letter : 'F';
  const finalGpa = passed ? g.gpa : 0;
  const weightPct = typeof group.weightPercent === 'number' ? group.weightPercent : 100;
  const weightedMarks = round2((obtained * weightPct) / 100);
  const examName =
    row.examName ||
    group.examName ||
    ctx?.exams?.find((e) => e.id === (row.examId || group.examId))?.name ||
    '';

  return {
    rowId: row.id,
    label: row.label,
    examName,
    fullMarks,
    obtained,
    writtenMax,
    writtenPass,
    writtenObtained,
    mcqMax,
    mcqPass,
    mcqObtained,
    theoryMax,
    theoryPass,
    theoryObtained,
    practicalMax,
    practicalPass,
    practicalObtained,
    passingSystem,
    hasSeparateMarks,
    absent,
    passed,
    failReason: passed ? undefined : failReason,
    percentage,
    grade: finalLetter,
    gpa: finalGpa,
    weightedMarks,
    remarks: row.remarks ?? (passed ? '' : failReason),
    isFromRealMarkSheet: Boolean(real),
    displayValue: absent ? 'অনু.' : toBengaliDigits(obtained),
  };
}

export function evaluateTableResults(
  template: ResultTableTemplate,
  ctx?: TableEvaluationContext
): EvaluatedTableResult {
  const groupResults: Record<string, EvaluatedGroupResult> = {};

  // Pass 1: Evaluate all non-calculation groups & rows (including subgroups)
  for (const group of template.groups) {
    if (group.type === 'calculation') continue;
    const rowResults: Record<string, EvaluatedRowResult> = {};
    const allRows: TableBuilderRow[] = [
      ...group.rows,
      ...group.subgroups.flatMap((sg) => sg.rows),
    ];

    let sumFull = 0;
    let sumObt = 0;
    let dataCount = 0;

    for (const row of allRows) {
      if (row.type === 'calculation') continue;
      if (row.type === 'group_subject') {
        const members = row.memberRows ?? [];
        const memberEvals = members.map((m) => evaluateDataRow(m, group, ctx));
        const totalFull = round2(memberEvals.reduce((a, m) => a + m.fullMarks, 0));
        const totalObt = round2(memberEvals.reduce((a, m) => a + m.obtained, 0));
        const pct = totalFull > 0 ? round2((totalObt / totalFull) * 100) : 0;
        const gr = gradeFromPercent(pct);
        const passRule: GroupSubjectPassRule = row.groupPassRule ?? 'combined';
        const anyMemberFailed =
          passRule === 'separate_members' && memberEvals.some((m) => m.passed === false);
        const passed = !anyMemberFailed && gr.passed;
        const weightPct = typeof group.weightPercent === 'number' ? group.weightPercent : 100;
        rowResults[row.id] = {
          rowId: row.id,
          label: row.label,
          examName: group.examName ?? '',
          fullMarks: totalFull,
          obtained: totalObt,
          percentage: pct,
          grade: passed ? gr.letter : 'F',
          gpa: passed ? gr.gpa : 0,
          passed,
          failReason: passed
            ? undefined
            : anyMemberFailed
              ? 'সদস্য বিষয়ে ফেল'
              : 'মোট নম্বরে ফেল',
          weightedMarks: round2((totalObt * weightPct) / 100),
          remarks: row.remarks ?? '',
          isFromRealMarkSheet: memberEvals.some((m) => m.isFromRealMarkSheet),
          displayValue: toBengaliDigits(totalObt),
        };
        sumFull += totalFull;
        sumObt += totalObt;
        dataCount += 1;
        continue;
      }
      const evaluated = evaluateDataRow(row, group, ctx);
      rowResults[row.id] = evaluated;
      sumFull += evaluated.fullMarks;
      sumObt += evaluated.obtained;
      dataCount += 1;
    }

    // Intra-group calculation rows (e.g., subgroup totals or subject group sum)
    for (const row of allRows) {
      if (row.type !== 'calculation') continue;
      const scopedRows =
        row.sourceRowIds && row.sourceRowIds.length > 0
          ? row.sourceRowIds.map((id) => rowResults[id]).filter(Boolean)
          : Object.values(rowResults);
      const sFull = round2(scopedRows.reduce((a, r) => a + r.fullMarks, 0));
      const sObt = round2(scopedRows.reduce((a, r) => a + r.obtained, 0));
      const avgObt = scopedRows.length > 0 ? round2(sObt / scopedRows.length) : 0;
      const pct = sFull > 0 ? round2((sObt / sFull) * 100) : 0;
      const gr = gradeFromPercent(pct);
      const val =
        row.formula === 'average'
          ? avgObt
          : row.formula === 'gpa'
            ? gr.gpa
            : row.formula === 'grade'
              ? pct
              : sObt;
      const displayValue =
        row.formula === 'grade'
          ? gr.letter
          : row.formula === 'gpa'
            ? formatBengaliGpa(gr.gpa)
            : toBengaliDigits(val);
      rowResults[row.id] = {
        rowId: row.id,
        label: row.label,
        examName: group.examName ?? '',
        fullMarks: sFull,
        obtained: val,
        percentage: pct,
        grade: gr.letter,
        gpa: gr.gpa,
        weightedMarks: round2((sObt * (group.weightPercent ?? 100)) / 100),
        remarks: row.remarks ?? '',
        isFromRealMarkSheet: false,
        displayValue,
      };
    }

    const percentage = sumFull > 0 ? round2((sumObt / sumFull) * 100) : 0;
    const gr = gradeFromPercent(percentage);
    const weightPct = typeof group.weightPercent === 'number' ? group.weightPercent : 100;

    groupResults[group.id] = {
      groupId: group.id,
      totalFullMarks: round2(sumFull),
      totalObtained: round2(sumObt),
      averageObtained: dataCount > 0 ? round2(sumObt / dataCount) : 0,
      percentage,
      weightedContribution: round2((percentage * weightPct) / 100),
      grade: gr.letter,
      gpa: gr.gpa,
      rowResults,
    };
  }

  // Pass 2: Evaluate calculation groups referencing source groups
  const nonCalcGroups = template.groups.filter((g) => g.type !== 'calculation');
  let overallFull = nonCalcGroups.reduce((acc, g) => acc + (groupResults[g.id]?.totalFullMarks ?? 0), 0);
  let overallObt = nonCalcGroups.reduce((acc, g) => acc + (groupResults[g.id]?.totalObtained ?? 0), 0);
  let overallWeightedPct = 0;
  let overallWeightedScore = 0;
  let overallWeightedMax = 0;

  const weightBasisGroups = nonCalcGroups.filter(
    (g) => typeof g.weightPercent === 'number' && g.weightPercent > 0
  );
  if (weightBasisGroups.length > 0) {
    const wSum = weightBasisGroups.reduce((a, g) => a + (g.weightPercent ?? 0), 0) || 100;
    for (const g of weightBasisGroups) {
      const res = groupResults[g.id];
      if (!res) continue;
      const ratio = (g.weightPercent ?? 0) / wSum;
      overallWeightedPct += res.percentage * ratio;
      overallWeightedScore += res.totalObtained * ratio;
      overallWeightedMax += res.totalFullMarks * ratio;
    }
  } else {
    overallWeightedPct = overallFull > 0 ? (overallObt / overallFull) * 100 : 0;
    overallWeightedScore = overallObt;
    overallWeightedMax = overallFull;
  }

  overallFull = round2(overallFull);
  overallObt = round2(overallObt);
  overallWeightedPct = round2(overallWeightedPct);
  overallWeightedScore = round2(overallWeightedScore);
  overallWeightedMax = round2(overallWeightedMax);

  for (const group of template.groups) {
    if (group.type !== 'calculation') continue;
    const rowResults: Record<string, EvaluatedRowResult> = {};
    const groupSources = (group.sourceGroupIds ?? nonCalcGroups.map((g) => g.id))
      .map((id) => template.groups.find((g) => g.id === id))
      .filter((g): g is TableBuilderGroup => Boolean(g && groupResults[g.id]));

    for (const row of [...group.rows, ...group.subgroups.flatMap((sg) => sg.rows)]) {
      const sourceIds =
        row.sourceGroupIds && row.sourceGroupIds.length > 0
          ? row.sourceGroupIds
          : groupSources.map((g) => g.id);
      const validSources = sourceIds
        .map((id) => template.groups.find((g) => g.id === id))
        .filter((g): g is TableBuilderGroup => Boolean(g && groupResults[g.id]));

      const sFull = round2(
        validSources.reduce((acc, g) => acc + groupResults[g.id].totalFullMarks, 0)
      );
      const sObt = round2(
        validSources.reduce((acc, g) => acc + groupResults[g.id].totalObtained, 0)
      );

      // Weighted score across validSources using each source group's weightPercent
      const totalWeight = validSources.reduce(
        (acc, g) => acc + (typeof g.weightPercent === 'number' ? g.weightPercent : 0),
        0
      );
      const wMax =
        totalWeight > 0
          ? round2(
              validSources.reduce(
                (acc, g) =>
                  acc +
                  (groupResults[g.id].totalFullMarks * (g.weightPercent ?? 0)) /
                    (totalWeight || 100),
                0
              )
            )
          : sFull;
      const wScore =
        totalWeight > 0
          ? round2(
              validSources.reduce(
                (acc, g) =>
                  acc +
                  (groupResults[g.id].totalObtained * (g.weightPercent ?? 0)) /
                    (totalWeight || 100),
                0
              )
            )
          : sObt;
      const wPct =
        totalWeight > 0
          ? round2(
              validSources.reduce(
                (acc, g) =>
                  acc +
                  (groupResults[g.id].percentage * (g.weightPercent ?? 0)) /
                    (totalWeight || 100),
                0
              )
            )
          : sFull > 0
            ? round2((sObt / sFull) * 100)
            : 0;

      const avg =
        validSources.length > 0
          ? round2(
              validSources.reduce((acc, g) => acc + groupResults[g.id].averageObtained, 0) /
                validSources.length
            )
          : 0;
      const gr = gradeFromPercent(wPct);

      let obtained = sObt;
      let fullMarks = sFull;
      let displayValue = toBengaliDigits(sObt);

      switch (row.formula) {
        case 'weighted':
          obtained = wScore;
          fullMarks = wMax;
          displayValue = toBengaliDigits(wScore);
          break;
        case 'average':
          obtained = avg;
          fullMarks = wMax > 0 ? round2(wMax / Math.max(1, validSources.length)) : 100;
          displayValue = toBengaliDigits(avg);
          break;
        case 'combined':
        case 'total':
          obtained = sObt;
          fullMarks = sFull;
          displayValue = toBengaliDigits(sObt);
          break;
        case 'grade':
          obtained = wPct;
          fullMarks = 100;
          displayValue = gr.letter;
          break;
        case 'gpa':
          obtained = gr.gpa;
          fullMarks = 5.0;
          displayValue = formatBengaliGpa(gr.gpa);
          break;
        default:
          obtained = sObt;
          fullMarks = sFull;
          displayValue = toBengaliDigits(sObt);
      }

      rowResults[row.id] = {
        rowId: row.id,
        label: row.label,
        examName: validSources.map((g) => g.name).join(' + '),
        fullMarks,
        obtained,
        percentage: wPct,
        grade: gr.letter,
        gpa: gr.gpa,
        weightedMarks: wScore,
        remarks: row.remarks ?? '',
        sourceLabel:
          validSources.length > 0
            ? validSources
                .map(
                  (g) =>
                    `${g.examName || g.name}${typeof g.weightPercent === 'number' ? ` (${toBengaliDigits(g.weightPercent)}%)` : ''}`
                )
                .join(' + ')
            : 'উৎস গ্রুপ নির্বাচন করুন',
        isFromRealMarkSheet: false,
        displayValue,
      };
    }

    const gGrade = gradeFromPercent(overallWeightedPct);
    groupResults[group.id] = {
      groupId: group.id,
      totalFullMarks: overallWeightedMax,
      totalObtained: overallWeightedScore,
      averageObtained: overallWeightedScore,
      percentage: overallWeightedPct,
      weightedContribution: overallWeightedPct,
      grade: gGrade.letter,
      gpa: gGrade.gpa,
      rowResults,
    };
  }

  const anyRowFailed = nonCalcGroups.some((g) =>
    Object.values(groupResults[g.id]?.rowResults ?? {}).some((r) => r.passed === false)
  );
  const finalGradeObj = gradeFromPercent(overallWeightedPct);
  return {
    groups: groupResults,
    finalTotalFullMarks: overallFull,
    finalTotalObtained: overallObt,
    finalWeightedScore: overallWeightedScore,
    finalWeightedMax: overallWeightedMax,
    finalPercentage: overallWeightedPct,
    finalGrade: anyRowFailed ? 'F' : finalGradeObj.letter,
    finalGpa: anyRowFailed ? 0 : finalGradeObj.gpa,
    passed: finalGradeObj.passed && !anyRowFailed && nonCalcGroups.length > 0,
  };
}

export interface TableValidationIssue {
  id: string;
  level: 'error' | 'warning';
  message: string;
  groupId?: string;
  rowId?: string;
}

export interface TableValidationResult {
  valid: boolean;
  errors: TableValidationIssue[];
  warnings: TableValidationIssue[];
  totalWeight: number;
  duplicateExamIds: string[];
}

export function validateTableTemplate(template: ResultTableTemplate): TableValidationResult {
  const errors: TableValidationIssue[] = [];
  const warnings: TableValidationIssue[] = [];
  const existingGroupIds = new Set(template.groups.map((g) => g.id));
  const existingRowIds = new Set(
    template.groups.flatMap((g) => [
      ...g.rows.map((r) => r.id),
      ...g.subgroups.flatMap((sg) => sg.rows.map((r) => r.id)),
    ])
  );

  if (!template.name.trim()) {
    errors.push({
      id: 'missing-name',
      level: 'error',
      message: 'টেবিলের একটি নাম লিখুন।',
    });
  }

  if (template.groups.length === 0) {
    warnings.push({
      id: 'no-groups',
      level: 'warning',
      message: 'এখনো কোনো Group তৈরি করা হয়নি। বাম পাশ থেকে পরীক্ষা Drag করুন বা "+ নতুন Group" এ ক্লিক করুন।',
    });
  }

  // Check duplicate exams across groups
  const examGroupCount = new Map<string, string[]>();
  for (const g of template.groups) {
    if (g.type !== 'calculation' && g.examId) {
      const list = examGroupCount.get(g.examId) ?? [];
      list.push(g.name);
      examGroupCount.set(g.examId, list);
    }
    if (!g.name.trim()) {
      errors.push({
        id: `empty-group-${g.id}`,
        level: 'error',
        groupId: g.id,
        message: 'একটি Group-এর নাম খালি রয়েছে।',
      });
    }

    // Duplicate subjects/papers inside same group
    const seenItems = new Map<string, number>();
    const allGroupRows = [...g.rows, ...g.subgroups.flatMap((sg) => sg.rows)];
    for (const r of allGroupRows) {
      if (r.type === 'group_subject') {
        const members = r.memberRows ?? [];
        if (members.length < 2) {
          warnings.push({
            id: `group-sub-small-${r.id}`,
            level: 'warning',
            groupId: g.id,
            rowId: r.id,
            message: `"${r.label}" Group Subject-এ কমপক্ষে ২টি বিষয় থাকা উচিত।`,
          });
        }
        const key = r.label.trim().toLowerCase();
        if (key) seenItems.set(key, (seenItems.get(key) ?? 0) + 1);
      } else if (r.type === 'subject' || r.type === 'paper') {
        const key = (r.subjectName || r.paperName || r.label).trim().toLowerCase();
        if (key) {
          seenItems.set(key, (seenItems.get(key) ?? 0) + 1);
        }
      }
      if (r.type === 'calculation') {
        if (!r.formula) {
          errors.push({
            id: `calc-no-formula-${r.id}`,
            level: 'error',
            groupId: g.id,
            rowId: r.id,
            message: `"${r.label}" Calculation Row-এ কোনো Formula নির্ধারণ করা হয়নি।`,
          });
        }
        if (g.type === 'calculation') {
          const sources = r.sourceGroupIds ?? g.sourceGroupIds ?? [];
          if (sources.length === 0) {
            errors.push({
              id: `calc-no-source-${r.id}`,
              level: 'error',
              groupId: g.id,
              rowId: r.id,
              message: `"${r.label}" Calculation Row-এ কোনো উৎস Group যুক্ত নেই।`,
            });
          } else {
            const missing = sources.filter((id) => !existingGroupIds.has(id));
            if (missing.length > 0) {
              errors.push({
                id: `calc-dangling-group-${r.id}`,
                level: 'error',
                groupId: g.id,
                rowId: r.id,
                message: `"${r.label}" Calculation Row-এর উৎস Group মুছে ফেলা হয়েছে। অনুগ্রহ করে আবার নির্বাচন করুন।`,
              });
            }
          }
        } else if (r.sourceRowIds && r.sourceRowIds.length > 0) {
          const missingRows = r.sourceRowIds.filter((id) => !existingRowIds.has(id));
          if (missingRows.length > 0) {
            errors.push({
              id: `calc-dangling-row-${r.id}`,
              level: 'error',
              groupId: g.id,
              rowId: r.id,
              message: `"${r.label}" Row-এর নির্ভরশীল সারি মুছে ফেলা হয়েছে।`,
            });
          }
        }
      }
    }

    for (const [subKey, count] of seenItems.entries()) {
      if (count > 1) {
        warnings.push({
          id: `dup-sub-${g.id}-${subKey}`,
          level: 'warning',
          groupId: g.id,
          message: `"${g.name}" গ্রুপে "${subKey}" ${toBengaliDigits(count)} বার যুক্ত হয়েছে।`,
        });
      }
    }
  }

  const duplicateExamIds: string[] = [];
  for (const [examId, names] of examGroupCount.entries()) {
    if (names.length > 1) {
      duplicateExamIds.push(examId);
      warnings.push({
        id: `dup-exam-${examId}`,
        level: 'warning',
        message: `একই পরীক্ষা একাধিক Group-এ (${names.join(', ')}) যুক্ত হয়েছে।`,
      });
    }
  }

  // Weight percentage sum validation
  const weightedGroups = template.groups.filter(
    (g) => g.type !== 'calculation' && typeof g.weightPercent === 'number'
  );
  const totalWeight = round2(
    weightedGroups.reduce((acc, g) => acc + (Number(g.weightPercent) || 0), 0)
  );
  if (weightedGroups.length > 0 && Math.abs(totalWeight - 100) > 0.01) {
    errors.push({
      id: 'weight-sum',
      level: 'error',
      message: `সব Group-এর Weight শতাংশের যোগফল ১০০% হতে হবে (বর্তমান: ${toBengaliDigits(totalWeight)}%)।`,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    totalWeight,
    duplicateExamIds,
  };
}

export interface DependencyWarning {
  dependentGroupName: string;
  dependentRowLabel: string;
  groupId: string;
  rowId: string;
}

export function checkDeleteDependencies(
  template: ResultTableTemplate,
  target: { kind: 'group'; groupId: string } | { kind: 'row'; rowId: string }
): DependencyWarning[] {
  const deps: DependencyWarning[] = [];
  for (const g of template.groups) {
    const allRows = [...g.rows, ...g.subgroups.flatMap((sg) => sg.rows)];
    for (const r of allRows) {
      if (r.type !== 'calculation') continue;
      if (target.kind === 'group') {
        const refs = r.sourceGroupIds ?? g.sourceGroupIds ?? [];
        if (g.id !== target.groupId && refs.includes(target.groupId)) {
          deps.push({
            dependentGroupName: g.name,
            dependentRowLabel: r.label,
            groupId: g.id,
            rowId: r.id,
          });
        }
      } else {
        if (r.sourceRowIds?.includes(target.rowId)) {
          deps.push({
            dependentGroupName: g.name,
            dependentRowLabel: r.label,
            groupId: g.id,
            rowId: r.id,
          });
        }
      }
    }
  }
  return deps;
}

/* ───────────────────── Immutable Drag & Drop Helpers ───────────────────── */

export function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return list;
  if (fromIndex >= list.length || toIndex >= list.length) return list;
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function reorderGroups(
  template: ResultTableTemplate,
  fromGroupId: string,
  toGroupId: string
): ResultTableTemplate {
  const fromIdx = template.groups.findIndex((g) => g.id === fromGroupId);
  const toIdx = template.groups.findIndex((g) => g.id === toGroupId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return template;
  return { ...template, groups: reorderArray(template.groups, fromIdx, toIdx) };
}

export function reorderColumns(
  template: ResultTableTemplate,
  groupId: string,
  fromColId: string,
  toColId: string
): ResultTableTemplate {
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      const fromIdx = g.columns.findIndex((c) => c.id === fromColId);
      const toIdx = g.columns.findIndex((c) => c.id === toColId);
      return { ...g, columns: reorderArray(g.columns, fromIdx, toIdx) };
    }),
  };
}

export function reorderRowsWithin(
  template: ResultTableTemplate,
  groupId: string,
  subgroupId: string | null,
  fromRowId: string,
  toRowId: string
): ResultTableTemplate {
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      if (!subgroupId) {
        const fromIdx = g.rows.findIndex((r) => r.id === fromRowId);
        const toIdx = g.rows.findIndex((r) => r.id === toRowId);
        return { ...g, rows: reorderArray(g.rows, fromIdx, toIdx) };
      }
      return {
        ...g,
        subgroups: g.subgroups.map((sg) => {
          if (sg.id !== subgroupId) return sg;
          const fromIdx = sg.rows.findIndex((r) => r.id === fromRowId);
          const toIdx = sg.rows.findIndex((r) => r.id === toRowId);
          return { ...sg, rows: reorderArray(sg.rows, fromIdx, toIdx) };
        }),
      };
    }),
  };
}

export function moveRowBetweenContainers(
  template: ResultTableTemplate,
  source: { groupId: string; subgroupId: string | null },
  target: { groupId: string; subgroupId: string | null },
  rowId: string
): ResultTableTemplate {
  if (source.groupId === target.groupId && source.subgroupId === target.subgroupId) {
    return template;
  }
  let extracted: TableBuilderRow | null = null;
  const withoutRow = template.groups.map((g) => {
    if (g.id !== source.groupId) return g;
    if (!source.subgroupId) {
      const found = g.rows.find((r) => r.id === rowId);
      if (found) extracted = found;
      return { ...g, rows: g.rows.filter((r) => r.id !== rowId) };
    }
    return {
      ...g,
      subgroups: g.subgroups.map((sg) => {
        if (sg.id !== source.subgroupId) return sg;
        const found = sg.rows.find((r) => r.id === rowId);
        if (found) extracted = found;
        return { ...sg, rows: sg.rows.filter((r) => r.id !== rowId) };
      }),
    };
  });
  if (!extracted) return template;
  const movingRow = extracted as TableBuilderRow;

  const withRow = withoutRow.map((g) => {
    if (g.id !== target.groupId) return g;
    if (!target.subgroupId) {
      return { ...g, rows: [...g.rows, { ...movingRow, examId: g.examId ?? movingRow.examId }] };
    }
    return {
      ...g,
      subgroups: g.subgroups.map((sg) => {
        if (sg.id !== target.subgroupId) return sg;
        return { ...sg, rows: [...sg.rows, { ...movingRow, examId: g.examId ?? movingRow.examId }] };
      }),
    };
  });

  return { ...template, groups: withRow };
}

export function addExamAsGroup(
  template: ResultTableTemplate,
  exam: { id: string; name: string },
  defaultSubjects?: string[]
): ResultTableTemplate {
  const num = toBengaliDigits(template.groups.filter((g) => g.type !== 'calculation').length + 1);
  const newGroup: TableBuilderGroup = {
    id: nextBuilderId('grp'),
    name: `Group ${num} — ${exam.name}`,
    type: 'exam',
    examId: exam.id,
    examName: exam.name,
    weightPercent: template.groups.length === 0 ? 100 : 0,
    collapsed: false,
    columns: createDefaultGroupColumns('exam'),
    subgroups: [],
    rows: (defaultSubjects ?? []).map((sub) => ({
      id: nextBuilderId('row'),
      type: 'subject',
      label: sub,
      subjectName: sub,
      examId: exam.id,
      fullMarks: 100,
      passMarks: 33,
      obtainedMarks: 75,
    })),
  };
  return { ...template, groups: [...template.groups, newGroup] };
}

export function addItemToGroup(
  template: ResultTableTemplate,
  groupId: string,
  subgroupId: string | null,
  item: {
    type: 'subject' | 'paper';
    label: string;
    fullMarks?: number;
    passMarks?: number;
    obtainedMarks?: number;
  }
): ResultTableTemplate {
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      const newRow: TableBuilderRow = {
        id: nextBuilderId('row'),
        type: item.type,
        label: item.label,
        subjectName: item.type === 'subject' ? item.label : undefined,
        paperName: item.type === 'paper' ? item.label : undefined,
        examId: g.examId,
        fullMarks: item.fullMarks ?? 100,
        passMarks: item.passMarks ?? 33,
        obtainedMarks: item.obtainedMarks ?? 78,
      };
      if (!subgroupId) {
        return { ...g, rows: [...g.rows, newRow] };
      }
      return {
        ...g,
        subgroups: g.subgroups.map((sg) =>
          sg.id === subgroupId ? { ...sg, rows: [...sg.rows, newRow] } : sg
        ),
      };
    }),
  };
}

export function duplicateGroupById(
  template: ResultTableTemplate,
  groupId: string
): ResultTableTemplate {
  const idx = template.groups.findIndex((g) => g.id === groupId);
  if (idx < 0) return template;
  const orig = template.groups[idx];
  const copySubgroups: TableBuilderSubgroup[] = orig.subgroups.map((sg) => ({
    ...sg,
    id: nextBuilderId('sg'),
    rows: sg.rows.map((r) => ({ ...r, id: nextBuilderId('row') })),
  }));
  const copy: TableBuilderGroup = {
    ...orig,
    id: nextBuilderId('grp'),
    name: `${orig.name} (কপি)`,
    weightPercent: orig.type === 'calculation' ? undefined : 0,
    columns: orig.columns.map((c) => ({ ...c, id: nextBuilderId('col') })),
    rows: orig.rows.map((r) => ({ ...r, id: nextBuilderId('row') })),
    subgroups: copySubgroups,
  };
  const nextGroups = [...template.groups];
  nextGroups.splice(idx + 1, 0, copy);
  return { ...template, groups: nextGroups };
}

export function getTablesForClassAndSection(
  tables: ResultTableTemplate[],
  className: string,
  section: string
): ResultTableTemplate[] {
  return tables.filter(
    (t) =>
      (!className || t.className === className) &&
      (!section || t.section === section)
  );
}

/* ───────── Real Exam Creation & Marks Entry Integration Helpers ───────── */

export interface ExamSubjectSnapshot {
  examId: string;
  examName: string;
  subjectName: string;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  writtenPass: number;
  mcqMax: number;
  mcqPass: number;
  practicalMax: number;
  practicalPass: number;
  theoryMax: number;
  theoryPass: number;
  passingSystem: PassingSystem;
  hasSeparateMarks: boolean;
  hasPractical: boolean;
  hasMarkSheet: boolean;
  markSheetStatus?: MarkSheetRecord['status'];
  enteredStudentsCount: number;
  components: MarkSheetComponentMeta[];
}

export function getExamSubjectsWithData(params: {
  exam: ExamRecord;
  className: string;
  section: string;
  classes: ClassRecord[];
  markSheets: MarkSheetRecord[];
}): ExamSubjectSnapshot[] {
  const { exam, className, section, classes, markSheets } = params;
  const targetClassName = className || exam.className;
  const matchedClass = classes.find((c) => c.name === targetClassName);
  const classSubMap = new Map(
    (matchedClass?.subjects ?? []).map((s) => [s.name.trim().toLowerCase(), s])
  );

  // Gather matching classConfig subjects from exam creation
  const cfgSubjects = (exam.classConfigs ?? [])
    .filter(
      (cc) =>
        cc.className === targetClassName &&
        (!section ||
          !cc.sectionName ||
          cc.sectionName === section ||
          cc.sections.includes(section))
    )
    .flatMap((cc) => cc.subjects);

  const sheetMatches = markSheets.filter(
    (ms) =>
      ms.examId === exam.id &&
      ms.className === targetClassName &&
      (!section || !ms.section || ms.section === section)
  );
  const sheetBySub = new Map(
    sheetMatches.map((ms) => [ms.subject.trim().toLowerCase(), ms])
  );

  const orderedNames: string[] = [];
  const seen = new Set<string>();
  const pushName = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      orderedNames.push(trimmed);
    }
  };

  for (const s of cfgSubjects) pushName(s.subjectName);
  for (const name of exam.subjects ?? []) pushName(name);
  for (const ms of sheetMatches) pushName(ms.subject);

  return orderedNames.map((subjectName) => {
    const key = subjectName.toLowerCase();
    const cfgSub = cfgSubjects.find((s) => s.subjectName.trim().toLowerCase() === key);
    const sheet = sheetBySub.get(key);
    const clsSub = classSubMap.get(key);

    const writtenMax =
      sheet?.writtenMax ??
      (cfgSub?.written?.enabled
        ? cfgSub.written.fullMarks
        : cfgSub?.cq?.enabled
          ? cfgSub.cq.fullMarks
          : clsSub?.writtenMax ?? 0);
    const mcqMax =
      sheet?.mcqMax ??
      (cfgSub?.mcq?.enabled ? cfgSub.mcq.fullMarks : clsSub?.mcqMax ?? 0);
    const practicalMax =
      sheet?.practicalMax ??
      (cfgSub?.practical?.enabled
        ? cfgSub.practical.fullMarks
        : clsSub?.practicalMax ?? 0);

    const passingSystem: PassingSystem =
      sheet?.passingSystem ?? cfgSub?.passingSystem ?? (practicalMax > 0 ? 'separate' : 'combined');

    const fullMarks =
      sheet?.fullMarks ??
      cfgSub?.totalFullMarks ??
      clsSub?.fullMarks ??
      (writtenMax + mcqMax + practicalMax || 100);
    const passMarks =
      sheet?.passMarks ??
      cfgSub?.totalPassMarks ??
      clsSub?.passMarks ??
      Math.round(fullMarks * 0.33);

    const components = sheet
      ? resolveMarkSheetComponents({
          components: sheet.components,
          writtenMax,
          mcqMax,
          practicalMax,
          passMarks,
          passingSystem,
        })
      : resolveMarkSheetComponents({
          writtenMax,
          mcqMax,
          practicalMax,
          passMarks,
          passingSystem,
        });

    const writtenPass =
      components.find((c) => c.key === 'written' || c.key === 'cq')?.passMarks ??
      (writtenMax > 0 ? Math.round(writtenMax * 0.33) : 0);
    const mcqPass =
      components.find((c) => c.key === 'mcq')?.passMarks ??
      (mcqMax > 0 ? Math.round(mcqMax * 0.33) : 0);
    const practicalPass =
      components.find((c) => c.key === 'practical')?.passMarks ??
      (practicalMax > 0 ? Math.round(practicalMax * 0.33) : 0);

    const hasPractical = practicalMax > 0;
    const hasSeparateMarks =
      hasPractical || (writtenMax > 0 && mcqMax > 0) || passingSystem === 'separate';

    return {
      examId: exam.id,
      examName: exam.name,
      subjectName,
      fullMarks,
      passMarks,
      writtenMax,
      writtenPass,
      mcqMax,
      mcqPass,
      practicalMax,
      practicalPass,
      theoryMax: writtenMax + mcqMax,
      theoryPass: writtenPass + mcqPass,
      passingSystem,
      hasSeparateMarks,
      hasPractical,
      hasMarkSheet: Boolean(sheet),
      markSheetStatus: sheet?.status,
      enteredStudentsCount: sheet?.rows?.length ?? 0,
      components,
    };
  });
}

export function createRowFromExamSubject(
  snapshot: ExamSubjectSnapshot,
  student?: StudentRecord | null,
  markSheets?: MarkSheetRecord[]
): TableBuilderRow {
  const sheet = markSheets?.find(
    (ms) =>
      ms.examId === snapshot.examId &&
      ms.subject.trim().toLowerCase() === snapshot.subjectName.trim().toLowerCase() &&
      (!student ||
        (ms.className === student.className &&
          (!ms.section || ms.section === student.section)))
  );
  const stRow = student
    ? sheet?.rows.find((r) => r.studentId === student.studentId)
    : sheet?.rows[0];

  const writtenObtained = stRow
    ? stRow.absent
      ? 0
      : Number(stRow.written) || 0
    : snapshot.writtenMax > 0
      ? Math.round(snapshot.writtenMax * 0.78)
      : 0;
  const mcqObtained = stRow
    ? stRow.absent
      ? 0
      : Number(stRow.mcq) || 0
    : snapshot.mcqMax > 0
      ? Math.round(snapshot.mcqMax * 0.75)
      : 0;
  const practicalObtained = stRow
    ? stRow.absent
      ? 0
      : Number(stRow.practical) || 0
    : snapshot.practicalMax > 0
      ? Math.round(snapshot.practicalMax * 0.85)
      : 0;
  const totalObtained = stRow
    ? round2(getRowTotal(stRow, snapshot.components))
    : snapshot.hasSeparateMarks
      ? writtenObtained + mcqObtained + practicalObtained
      : Math.round(snapshot.fullMarks * 0.78);

  const isPaper = snapshot.subjectName.includes('পত্র');
  return {
    id: nextBuilderId('row'),
    type: isPaper ? 'paper' : 'subject',
    label: snapshot.subjectName,
    subjectName: isPaper ? undefined : snapshot.subjectName,
    paperName: isPaper ? snapshot.subjectName : undefined,
    examId: snapshot.examId,
    examName: snapshot.examName,
    fullMarks: snapshot.fullMarks,
    passMarks: snapshot.passMarks,
    obtainedMarks: totalObtained,
    writtenMax: snapshot.writtenMax,
    writtenPass: snapshot.writtenPass,
    writtenObtained,
    mcqMax: snapshot.mcqMax,
    mcqPass: snapshot.mcqPass,
    mcqObtained,
    theoryMax: snapshot.theoryMax,
    theoryPass: snapshot.theoryPass,
    theoryObtained: writtenObtained + mcqObtained,
    practicalMax: snapshot.practicalMax,
    practicalPass: snapshot.practicalPass,
    practicalObtained,
    passingSystem: snapshot.passingSystem,
    hasSeparateMarks: snapshot.hasSeparateMarks,
    components: snapshot.components,
    absent: Boolean(stRow?.absent),
  };
}

export function toggleGroupSeparateMarks(
  group: TableBuilderGroup,
  enabled: boolean
): TableBuilderGroup {
  const separateTypes: TableColumnDataType[] = [
    'written',
    'mcq',
    'theory',
    'practical',
    'passingSystem',
  ];
  if (!enabled) {
    return {
      ...group,
      showSeparateMarks: false,
      columns: group.columns.filter((c) => !separateTypes.includes(c.dataType)),
    };
  }
  const existingTypes = new Set(group.columns.map((c) => c.dataType));
  const toInsert: TableBuilderColumn[] = [];
  if (!existingTypes.has('written') && !existingTypes.has('theory')) {
    toInsert.push({
      id: nextBuilderId('col'),
      label: 'তত্ত্বীয়',
      dataType: 'theory',
      width: 112,
    });
  }
  if (!existingTypes.has('practical')) {
    toInsert.push({
      id: nextBuilderId('col'),
      label: 'ব্যবহারিক',
      dataType: 'practical',
      width: 84,
    });
  }
  if (!existingTypes.has('passingSystem')) {
    toInsert.push({
      id: nextBuilderId('col'),
      label: 'পাস নিয়ম',
      dataType: 'passingSystem',
      width: 86,
    });
  }

  const nextCols = group.columns.map((c) => {
    if (c.dataType === 'subject' && (c.width ?? 0) > 160) return { ...c, width: 145 };
    if (c.dataType === 'fullMarks' && (c.width ?? 0) > 80) return { ...c, width: 72 };
    if (c.dataType === 'obtainedMarks' && (c.width ?? 0) > 90) return { ...c, width: 82 };
    if (c.dataType === 'grade' && (c.width ?? 0) > 70) return { ...c, width: 62 };
    return c;
  });
  const insertAt = nextCols.findIndex((c) => c.dataType === 'obtainedMarks');
  if (insertAt >= 0) {
    nextCols.splice(insertAt, 0, ...toInsert);
  } else {
    nextCols.push(...toInsert);
  }
  return {
    ...group,
    showSeparateMarks: true,
    columns: nextCols,
  };
}

export function addExamSubjectAsGroup(
  template: ResultTableTemplate,
  snapshot: ExamSubjectSnapshot,
  student?: StudentRecord | null,
  markSheets?: MarkSheetRecord[]
): ResultTableTemplate {
  const num = toBengaliDigits(
    template.groups.filter((g) => g.type !== 'calculation').length + 1
  );
  const newRow = createRowFromExamSubject(snapshot, student, markSheets);
  let newGroup: TableBuilderGroup = {
    id: nextBuilderId('grp'),
    name: `Group ${num} — ${snapshot.examName}`,
    type: 'exam',
    examId: snapshot.examId,
    examName: snapshot.examName,
    weightPercent: template.groups.length === 0 ? 100 : 0,
    showSeparateMarks: snapshot.hasSeparateMarks,
    collapsed: false,
    columns: createDefaultGroupColumns('exam'),
    rows: [newRow],
    subgroups: [],
  };
  if (snapshot.hasSeparateMarks) {
    newGroup = toggleGroupSeparateMarks(newGroup, true);
  }
  return { ...template, groups: [...template.groups, newGroup] };
}

/* ───────── Group Subject Selection & Pure Template Helpers ───────── */

export function deriveGroupSubjectName(rows: TableBuilderRow[]): string {
  if (rows.length === 0) return 'Group Subject';
  const cleaned = rows.map((r) =>
    r.label
      .replace(
        /\s*(১ম|২য়|২য়|৩য়|৩য়|প্রথম|দ্বিতীয়|দ্বিতীয়|তৃতীয়|তৃতীয়|1st|2nd|3rd)\s*(পত্র|paper)?/gi,
        ''
      )
      .replace(/\s*(পত্র|paper)\s*$/gi, '')
      .trim()
  );
  const first = cleaned[0];
  if (first && cleaned.every((name) => name === first)) {
    return first;
  }
  return cleaned.slice(0, 2).filter(Boolean).join(' ও ') || rows[0].label;
}

export function getRowEffectiveFullMarks(row: TableBuilderRow): number {
  if (row.type === 'group_subject') {
    return round2(
      (row.memberRows ?? []).reduce((sum, m) => sum + (Number(m.fullMarks) || 0), 0)
    );
  }
  return Number(row.fullMarks) || 100;
}

export function groupSelectedSubjectsInExam(
  template: ResultTableTemplate,
  groupId: string,
  rowIds: string[],
  customName?: string
): ResultTableTemplate {
  const uniqueIds = Array.from(new Set(rowIds));
  if (uniqueIds.length < 2) return template;

  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      const idSet = new Set(uniqueIds);
      const selectedRows = g.rows.filter(
        (r) => idSet.has(r.id) && r.type !== 'group_subject' && r.type !== 'calculation'
      );
      if (selectedRows.length < 2) return g;

      const selectedSet = new Set(selectedRows.map((r) => r.id));
      const firstIdx = g.rows.findIndex((r) => selectedSet.has(r.id));
      const combinedFull = round2(
        selectedRows.reduce((sum, r) => sum + (Number(r.fullMarks) || 100), 0)
      );
      const combinedPass = round2(
        selectedRows.reduce(
          (sum, r) =>
            sum + (Number(r.passMarks) || Math.round((Number(r.fullMarks) || 100) * 0.33)),
          0
        )
      );

      const groupSubjectRow: TableBuilderRow = {
        id: nextBuilderId('gsub'),
        type: 'group_subject',
        label: customName?.trim() || deriveGroupSubjectName(selectedRows),
        examId: g.examId,
        examName: g.examName,
        fullMarks: combinedFull,
        passMarks: combinedPass,
        groupPassRule: template.calculationRules?.groupSubjectPassRule ?? 'combined',
        countsTowardGpa: true,
        isOptional: false,
        memberRows: selectedRows.map((r) => ({ ...r })),
      };

      const nextRows: TableBuilderRow[] = [];
      g.rows.forEach((r, idx) => {
        if (idx === firstIdx) nextRows.push(groupSubjectRow);
        if (!selectedSet.has(r.id)) nextRows.push(r);
      });

      return { ...g, rows: nextRows };
    }),
  };
}

export function ungroupSubjectRow(
  template: ResultTableTemplate,
  groupId: string,
  groupRowId: string
): ResultTableTemplate {
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      const idx = g.rows.findIndex(
        (r) => r.id === groupRowId && r.type === 'group_subject'
      );
      if (idx < 0) return g;
      const target = g.rows[idx];
      const restored = (target.memberRows ?? []).map((m) => ({
        ...m,
        examId: g.examId ?? m.examId,
      }));
      const nextRows = [...g.rows];
      nextRows.splice(idx, 1, ...restored);
      return { ...g, rows: nextRows };
    }),
  };
}

export function removeMemberFromGroupSubject(
  template: ResultTableTemplate,
  groupId: string,
  groupRowId: string,
  memberId: string
): ResultTableTemplate {
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      const idx = g.rows.findIndex(
        (r) => r.id === groupRowId && r.type === 'group_subject'
      );
      if (idx < 0) return g;
      const target = g.rows[idx];
      const members = target.memberRows ?? [];
      const removed = members.find((m) => m.id === memberId);
      if (!removed) return g;
      const remaining = members.filter((m) => m.id !== memberId);
      const nextRows = [...g.rows];

      // Auto-unwrap if fewer than 2 members remain
      if (remaining.length < 2) {
        nextRows.splice(idx, 1, ...remaining, removed);
        return { ...g, rows: nextRows };
      }

      const combinedFull = round2(
        remaining.reduce((sum, r) => sum + (Number(r.fullMarks) || 100), 0)
      );
      const combinedPass = round2(
        remaining.reduce(
          (sum, r) =>
            sum + (Number(r.passMarks) || Math.round((Number(r.fullMarks) || 100) * 0.33)),
          0
        )
      );
      nextRows.splice(
        idx,
        1,
        {
          ...target,
          fullMarks: combinedFull,
          passMarks: combinedPass,
          memberRows: remaining,
        },
        removed
      );
      return { ...g, rows: nextRows };
    }),
  };
}

export function addRowToGroupSubject(
  template: ResultTableTemplate,
  groupId: string,
  groupRowId: string,
  rowId: string
): ResultTableTemplate {
  if (groupRowId === rowId) return template;
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      const moving = g.rows.find(
        (r) => r.id === rowId && r.type !== 'group_subject' && r.type !== 'calculation'
      );
      const target = g.rows.find(
        (r) => r.id === groupRowId && r.type === 'group_subject'
      );
      if (!moving || !target) return g;

      const nextMembers = [...(target.memberRows ?? []), moving];
      const combinedFull = round2(
        nextMembers.reduce((sum, r) => sum + (Number(r.fullMarks) || 100), 0)
      );
      const combinedPass = round2(
        nextMembers.reduce(
          (sum, r) =>
            sum + (Number(r.passMarks) || Math.round((Number(r.fullMarks) || 100) * 0.33)),
          0
        )
      );
      return {
        ...g,
        rows: g.rows
          .filter((r) => r.id !== rowId)
          .map((r) =>
            r.id === groupRowId
              ? {
                  ...r,
                  fullMarks: combinedFull,
                  passMarks: combinedPass,
                  memberRows: nextMembers,
                }
              : r
          ),
      };
    }),
  };
}

export function reorderGroupSubjectMembers(
  template: ResultTableTemplate,
  groupId: string,
  groupRowId: string,
  fromMemberId: string,
  toMemberId: string
): ResultTableTemplate {
  return {
    ...template,
    groups: template.groups.map((g) => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        rows: g.rows.map((r) => {
          if (r.id !== groupRowId || r.type !== 'group_subject') return r;
          const members = r.memberRows ?? [];
          const fromIdx = members.findIndex((m) => m.id === fromMemberId);
          const toIdx = members.findIndex((m) => m.id === toMemberId);
          return { ...r, memberRows: reorderArray(members, fromIdx, toIdx) };
        }),
      };
    }),
  };
}

export interface GroupSubjectCalculationResult {
  groupSubjectId: string;
  label: string;
  totalObtained: number;
  totalFullMarks: number;
  percentage: number;
  grade: string;
  gpa: number;
  passed: boolean;
  failReason?: string;
  countsOnceInFinal: true;
  memberCount: number;
}

/**
 * Computes combined Group Subject result:
 * Sum member obtained marks & member full marks first -> ONE Grade & GPA from the sum.
 * Individual member subjects NEVER receive separate GPAs.
 */
export function calculateGroupSubjectResult(params: {
  groupRow: TableBuilderRow;
  memberObtainedById: Record<string, number>;
  passRuleOverride?: GroupSubjectPassRule;
  rules?: FinalCalculationRules;
}): GroupSubjectCalculationResult {
  const { groupRow, memberObtainedById, passRuleOverride, rules } = params;
  const members = groupRow.memberRows ?? [];
  const scale = rules?.gradeScale ?? DEFAULT_GRADE_SCALE;
  const defaultPassPct = rules?.defaultPassPercent ?? 33;
  const passRule: GroupSubjectPassRule =
    passRuleOverride ?? groupRow.groupPassRule ?? rules?.groupSubjectPassRule ?? 'combined';

  const totalFullMarks = round2(
    members.reduce((sum, m) => sum + (Number(m.fullMarks) || 100), 0)
  );
  const totalObtained = round2(
    members.reduce((sum, m) => sum + (Number(memberObtainedById[m.id]) || 0), 0)
  );
  const percentage = totalFullMarks > 0 ? round2((totalObtained / totalFullMarks) * 100) : 0;
  const gradeInfo = gradeFromPercent(percentage, scale);

  const memberFailed =
    passRule === 'separate_members' &&
    members.some((m) => {
      const mFull = Number(m.fullMarks) || 100;
      const mPass = Number(m.passMarks) || Math.round((mFull * defaultPassPct) / 100);
      const mObt = Number(memberObtainedById[m.id]) || 0;
      return mObt < mPass;
    });

  const passed = !memberFailed && percentage >= defaultPassPct && gradeInfo.passed;
  return {
    groupSubjectId: groupRow.id,
    label: groupRow.label,
    totalObtained,
    totalFullMarks,
    percentage,
    grade: passed ? gradeInfo.letter : 'F',
    gpa: passed ? gradeInfo.gpa : 0,
    passed,
    failReason: passed
      ? undefined
      : memberFailed
        ? 'সদস্য বিষয়ে আলাদা পাস অর্জিত হয়নি'
        : 'মোট নম্বরে পাস অর্জিত হয়নি',
    countsOnceInFinal: true,
    memberCount: members.length,
  };
}

export function getTemplateStructureSummary(template: ResultTableTemplate): {
  examCount: number;
  normalSubjectCount: number;
  groupSubjectCount: number;
  totalFullMarks: number;
  totalWeight: number;
  weightValid: boolean;
} {
  const examGroups = template.groups.filter((g) => g.type !== 'calculation');
  let normalSubjectCount = 0;
  let groupSubjectCount = 0;
  let totalFullMarks = 0;

  for (const g of examGroups) {
    for (const r of [...g.rows, ...g.subgroups.flatMap((sg) => sg.rows)]) {
      if (r.type === 'calculation') continue;
      if (r.type === 'group_subject') {
        groupSubjectCount += 1;
        totalFullMarks += getRowEffectiveFullMarks(r);
      } else {
        normalSubjectCount += 1;
        totalFullMarks += getRowEffectiveFullMarks(r);
      }
    }
  }

  const totalWeight = round2(
    examGroups.reduce((acc, g) => acc + (Number(g.weightPercent) || 0), 0)
  );
  const weightValid = examGroups.length === 0 || Math.abs(totalWeight - 100) < 0.01;

  return {
    examCount: examGroups.length,
    normalSubjectCount,
    groupSubjectCount,
    totalFullMarks: round2(totalFullMarks),
    totalWeight,
    weightValid,
  };
}

export function createSampleTemplateWithGroupSubject(params: {
  className: string;
  section: string;
  academicYear?: string;
  exams?: ExamRecord[];
  name?: string;
}): ResultTableTemplate {
  const year = params.academicYear || '২০২৬';
  const examA = params.exams?.[0];
  const examB = params.exams?.[1] ?? params.exams?.[0];

  const bn1: TableBuilderRow = {
    id: nextBuilderId('row'),
    type: 'paper',
    label: 'বাংলা ১ম পত্র',
    paperName: 'বাংলা ১ম পত্র',
    examId: examA?.id,
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 70,
    mcqMax: 30,
  };
  const bn2: TableBuilderRow = {
    id: nextBuilderId('row'),
    type: 'paper',
    label: 'বাংলা ২য় পত্র',
    paperName: 'বাংলা ২য় পত্র',
    examId: examA?.id,
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 70,
    mcqMax: 30,
  };
  const en1: TableBuilderRow = {
    id: nextBuilderId('row'),
    type: 'paper',
    label: 'ইংরেজি ১ম পত্র',
    paperName: 'ইংরেজি ১ম পত্র',
    examId: examB?.id,
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 100,
  };
  const en2: TableBuilderRow = {
    id: nextBuilderId('row'),
    type: 'paper',
    label: 'ইংরেজি ২য় পত্র',
    paperName: 'ইংরেজি ২য় পত্র',
    examId: examB?.id,
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 100,
  };

  return {
    id: nextBuilderId('rtbl'),
    name:
      params.name?.trim() ||
      `${params.className} শ্রেণি (শাখা ${params.section}) — রেজাল্ট কার্ড টেমপ্লেট`,
    className: params.className,
    section: params.section,
    academicYear: year,
    description:
      'পরীক্ষার ওজন, Normal Subject ও Group Subject সমন্বয়ে রেজাল্ট কার্ডের কাঠামো।',
    status: 'Draft',
    updatedAt: new Date().toLocaleDateString('bn-BD'),
    calculationRules: {
      ...DEFAULT_FINAL_CALC_RULES,
      gradeScale: DEFAULT_GRADE_SCALE.map((b) => ({ ...b })),
    },
    groups: [
      {
        id: nextBuilderId('grp'),
        name: examA?.name || 'Quiz Examination',
        type: 'exam',
        examId: examA?.id,
        examName: examA?.name ?? 'কুইজ পরীক্ষা',
        weightPercent: 25,
        collapsed: false,
        columns: [],
        subgroups: [],
        rows: [
          {
            id: nextBuilderId('gsub'),
            type: 'group_subject',
            label: 'বাংলা',
            examId: examA?.id,
            examName: examA?.name ?? 'কুইজ পরীক্ষা',
            fullMarks: 200,
            passMarks: 66,
            groupPassRule: 'combined',
            countsTowardGpa: true,
            isOptional: false,
            memberRows: [bn1, bn2],
          },
          {
            id: nextBuilderId('row'),
            type: 'subject',
            label: 'সাধারণ গণিত',
            subjectName: 'সাধারণ গণিত',
            examId: examA?.id,
            fullMarks: 100,
            passMarks: 33,
            writtenMax: 70,
            mcqMax: 30,
          },
          {
            id: nextBuilderId('row'),
            type: 'subject',
            label: 'পদার্থবিজ্ঞান',
            subjectName: 'পদার্থবিজ্ঞান',
            examId: examA?.id,
            fullMarks: 100,
            passMarks: 33,
            writtenMax: 50,
            mcqMax: 25,
            practicalMax: 25,
            passingSystem: 'separate',
            hasSeparateMarks: true,
          },
        ],
      },
      {
        id: nextBuilderId('grp'),
        name: examB?.name || 'Annual Examination',
        type: 'exam',
        examId: examB?.id,
        examName: examB?.name ?? 'বার্ষিক পরীক্ষা',
        weightPercent: 75,
        collapsed: false,
        columns: [],
        subgroups: [],
        rows: [
          {
            id: nextBuilderId('gsub'),
            type: 'group_subject',
            label: 'ইংরেজি',
            examId: examB?.id,
            examName: examB?.name ?? 'বার্ষিক পরীক্ষা',
            fullMarks: 200,
            passMarks: 66,
            groupPassRule: 'combined',
            countsTowardGpa: true,
            isOptional: false,
            memberRows: [en1, en2],
          },
          {
            id: nextBuilderId('row'),
            type: 'subject',
            label: 'সাধারণ গণিত',
            subjectName: 'সাধারণ গণিত',
            examId: examB?.id,
            fullMarks: 100,
            passMarks: 33,
            writtenMax: 70,
            mcqMax: 30,
          },
          {
            id: nextBuilderId('row'),
            type: 'subject',
            label: 'বিজ্ঞান',
            subjectName: 'বিজ্ঞান',
            examId: examB?.id,
            fullMarks: 100,
            passMarks: 33,
            writtenMax: 70,
            mcqMax: 30,
          },
        ],
      },
    ],
  };
}


