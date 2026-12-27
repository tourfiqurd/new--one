import type {
  ClassRecord,
  ExamRecord,
  FinalCalculationRules,
  GroupSubjectPassRule,
  MarkSheetRecord,
  ResultTableTemplate,
  StudentRecord,
  TableBuilderGroup,
  TableBuilderRow,
  TeacherRecord,
} from '../data/portalTypes';
import { toBengaliDigits } from './academic';
import {
  evaluateMarkRow,
  getScoreValue,
  resolveMarkSheetComponents,
} from './marksOverview';
import {
  DEFAULT_FINAL_CALC_RULES,
  DEFAULT_GRADE_SCALE,
  getRowEffectiveFullMarks,
  gradeFromPercent,
  letterFromGpa,
  validateTableTemplate,
} from './tableBuilder';

export type SlotCompletionState = 'Complete' | 'Partial' | 'Missing';

export interface TemplateMarkSlotStatus {
  key: string;
  rowId: string;
  examGroupId: string;
  examGroupName: string;
  examId?: string;
  examName: string;
  className: string;
  section: string;
  subjectName: string;
  parentGroupSubject?: string;
  teacherName: string;
  fullMarks: number;
  enteredCount: number;
  totalStudents: number;
  sheetId?: string;
  sheetStatus?: MarkSheetRecord['status'];
  state: SlotCompletionState;
  missingReason: string;
  unmatchedSheetSubjects?: string[];
  otherSectionMatches?: string[];
  otherExamMatches?: string[];
}

export interface TemplateMarkReadiness {
  canSubmit: boolean;
  totalSlots: number;
  completedSlots: number;
  missingCount: number;
  activeStudentCount: number;
  allSlots: TemplateMarkSlotStatus[];
  missingSlots: TemplateMarkSlotStatus[];
  completedList: TemplateMarkSlotStatus[];
  templateErrors: string[];
  summaryReason: string;
}

function norm(s: string | undefined): string {
  return (s ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normSection(s: string | undefined): string {
  return norm(s).replace(/^শাখা\s+/, '');
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function sheetPriority(ms: MarkSheetRecord): [number, number] {
  const statusRank =
    ms.status === 'Verified'
      ? 4
      : ms.status === 'Submitted'
        ? 3
        : ms.status === 'Draft'
          ? 2
          : ms.status === 'Returned'
            ? 1
            : 0;
  return [statusRank, ms.rows?.length ?? 0];
}

function pickBestSheet(candidates: MarkSheetRecord[]): MarkSheetRecord | undefined {
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];
  let best = candidates[0];
  let [bestRank, bestRows] = sheetPriority(best);
  for (let i = 1; i < candidates.length; i += 1) {
    const cur = candidates[i];
    const [curRank, curRows] = sheetPriority(cur);
    // Prefer higher completeness when comparing Draft vs Submitted/Verified,
    // and never let an empty sheet beat a filled sheet of the same or lower status.
    if (
      curRank > bestRank ||
      (curRank === bestRank && curRows >= bestRows)
    ) {
      best = cur;
      bestRank = curRank;
      bestRows = curRows;
    }
  }
  return best;
}

function findMatchingMarkSheet(params: {
  markSheets: MarkSheetRecord[];
  examId?: string;
  className: string;
  section: string;
  subjectName: string;
  altSubjectNames?: Array<string | undefined>;
}): MarkSheetRecord | undefined {
  const { markSheets, examId, className, section, subjectName, altSubjectNames } = params;
  const subKeys = new Set(
    [subjectName, ...(altSubjectNames ?? [])]
      .map((s) => norm(s))
      .filter(Boolean)
  );
  const clsKey = norm(className);
  const secKey = normSection(section);
  const examKey = norm(examId);

  const exactMatches = markSheets.filter(
    (ms) =>
      (!examKey || norm(ms.examId) === examKey) &&
      norm(ms.className) === clsKey &&
      normSection(ms.section) === secKey &&
      subKeys.has(norm(ms.subject))
  );
  const bestExact = pickBestSheet(exactMatches);
  if (bestExact) return bestExact;

  // Fallback: match by subject/class/section when template exam link wasn't strictly set
  if (!examKey) {
    const looseMatches = markSheets.filter(
      (ms) =>
        norm(ms.className) === clsKey &&
        normSection(ms.section) === secKey &&
        subKeys.has(norm(ms.subject))
    );
    return pickBestSheet(looseMatches);
  }
  return undefined;
}

function resolveAssignedTeacherName(params: {
  sheet?: MarkSheetRecord;
  teachers: TeacherRecord[];
  exams: ExamRecord[];
  examId?: string;
  className: string;
  section: string;
  subjectName: string;
}): string {
  const { sheet, teachers, exams, examId, className, section, subjectName } = params;
  if (sheet?.teacherName?.trim()) return sheet.teacherName.trim();

  const subKey = norm(subjectName);
  const clsKey = norm(className);
  const secKey = norm(section);

  // Match from teacher.assignments
  const matchedTeacher = teachers.find((t) =>
    (t.assignments ?? []).some(
      (a) =>
        norm(a.className) === clsKey &&
        (!a.section || norm(a.section) === secKey) &&
        norm(a.subject) === subKey
    )
  );
  if (matchedTeacher?.name) return matchedTeacher.name;

  // Match from exam.classConfigs
  const targetExam = exams.find((e) => e.id === examId);
  if (targetExam?.classConfigs) {
    for (const cc of targetExam.classConfigs) {
      if (norm(cc.className) !== clsKey) continue;
      if (cc.sectionName && norm(cc.sectionName) !== secKey) continue;
      const subCfg = cc.subjects.find((s) => norm(s.subjectName) === subKey);
      if (subCfg?.assignedTeacher?.trim()) return subCfg.assignedTeacher.trim();
    }
  }

  return 'শিক্ষক নির্ধারিত নয়';
}

function countEnteredStudents(
  sheet: MarkSheetRecord,
  activeStudents: StudentRecord[]
): number {
  const rowByStudent = new Map<string, MarkSheetRecord['rows'][number]>();
  for (const r of sheet.rows) {
    const key = norm(r.studentId);
    if (key) rowByStudent.set(key, r);
  }
  let count = 0;
  for (const st of activeStudents) {
    const row = rowByStudent.get(norm(st.studentId)) ?? rowByStudent.get(norm(st.id));
    if (!row) continue;
    const hasCustom = row.customScores
      ? Object.values(row.customScores).some((v) => Number.isFinite(Number(v)))
      : false;
    const hasScore =
      row.absent ||
      Number(row.written) > 0 ||
      Number(row.mcq) > 0 ||
      Number(row.practical) > 0 ||
      hasCustom ||
      row.written === 0; // row explicitly present in sheet
    if (hasScore) count += 1;
  }
  return count;
}

/**
 * Checks every Exam, Subject, and Group Subject member paper defined in a
 * ResultTableTemplate against real MarkSheets to determine whether final
 * result submission is allowed.
 */
export function evaluateTemplateMarkReadiness(params: {
  template: ResultTableTemplate;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  markSheets: MarkSheetRecord[];
  exams: ExamRecord[];
}): TemplateMarkReadiness {
  const { template, teachers, students, markSheets, exams } = params;
  const validation = validateTableTemplate(template);
  const templateErrors = validation.errors.map((e) => e.message);

  const activeStudents = students.filter(
    (s) =>
      norm(s.className) === norm(template.className) &&
      norm(s.section) === norm(template.section) &&
      s.status !== 'Transferred' &&
      s.status !== 'Inactive'
  );

  const examGroups = template.groups.filter((g) => g.type !== 'calculation');
  const allSlots: TemplateMarkSlotStatus[] = [];

  for (const group of examGroups) {
    const groupExamId = group.examId;
    const groupExamName =
      group.examName ||
      exams.find((e) => e.id === groupExamId)?.name ||
      group.name;

    for (const row of group.rows) {
      if (row.type === 'calculation') continue;

      const items: Array<{ row: TableBuilderRow; parentGroupSubject?: string }> =
        row.type === 'group_subject'
          ? (row.memberRows ?? []).map((m) => ({
              row: m,
              parentGroupSubject: row.label,
            }))
          : [{ row }];

      for (const { row: item, parentGroupSubject } of items) {
        const subjectName =
          item.type === 'paper'
            ? item.paperName || item.label || item.subjectName || ''
            : item.subjectName || item.paperName || item.label;
        const altSubjectNames = [item.label, item.paperName, item.subjectName];
        const examId = item.examId || groupExamId;
        const sheet = findMatchingMarkSheet({
          markSheets,
          examId,
          className: template.className,
          section: template.section,
          subjectName,
          altSubjectNames,
        });
        const teacherName = resolveAssignedTeacherName({
          sheet,
          teachers,
          exams,
          examId,
          className: template.className,
          section: template.section,
          subjectName,
        });

        const totalStudents = activeStudents.length;
        const enteredCount = sheet ? countEnteredStudents(sheet, activeStudents) : 0;

        let state: SlotCompletionState = 'Missing';
        let missingReason = 'এই বিষয়ের নম্বর এন্ট্রি এখনো শুরু হয়নি';

        if (sheet) {
          if (sheet.status === 'Returned') {
            state = 'Partial';
            missingReason = 'নম্বরপত্র সংশোধনের জন্য ফেরত পাঠানো হয়েছে';
          } else if (totalStudents === 0) {
            state = 'Missing';
            missingReason = 'এই শ্রেণি ও শাখায় কোনো সক্রিয় শিক্ষার্থী নেই';
          } else if (enteredCount < totalStudents) {
            state = 'Partial';
            missingReason = `${toBengaliDigits(totalStudents - enteredCount)} জন শিক্ষার্থীর নম্বর বাকি আছে`;
          } else {
            state = 'Complete';
            missingReason = '';
          }
        }

        allSlots.push({
          key: `${group.id}::${parentGroupSubject ?? ''}::${item.id}`,
          rowId: item.id,
          examGroupId: group.id,
          examGroupName: group.name,
          examId,
          examName: groupExamName,
          className: template.className,
          section: template.section,
          subjectName,
          parentGroupSubject,
          teacherName,
          fullMarks: Number(item.fullMarks) || 100,
          enteredCount,
          totalStudents,
          sheetId: sheet?.id,
          sheetStatus: sheet?.status,
          state,
          missingReason,
        });
      }
    }
  }

  // Enrich missing slots with diagnostic hints from existing markSheets (never alters scoring/matching)
  const matchedSheetIds = new Set(
    allSlots.map((s) => s.sheetId).filter((id): id is string => Boolean(id))
  );
  const examNameById = new Map(exams.map((e) => [norm(e.id), e.name]));
  const tplClsKey = norm(template.className);
  const tplSecKey = normSection(template.section);

  for (const slot of allSlots) {
    if (slot.state !== 'Missing' || slot.sheetId) continue;
    const slotExamKey = norm(slot.examId);
    const slotSubKey = norm(slot.subjectName);

    const unmatchedSameGroup = Array.from(
      new Set(
        markSheets
          .filter(
            (ms) =>
              (!slotExamKey || norm(ms.examId) === slotExamKey) &&
              norm(ms.className) === tplClsKey &&
              normSection(ms.section) === tplSecKey &&
              !matchedSheetIds.has(ms.id) &&
              (ms.rows?.length ?? 0) > 0
          )
          .map((ms) => ms.subject.trim())
          .filter(Boolean)
      )
    );
    if (unmatchedSameGroup.length > 0) {
      slot.unmatchedSheetSubjects = unmatchedSameGroup;
    }

    const otherSections = Array.from(
      new Set(
        markSheets
          .filter(
            (ms) =>
              (!slotExamKey || norm(ms.examId) === slotExamKey) &&
              norm(ms.className) === tplClsKey &&
              normSection(ms.section) !== tplSecKey &&
              norm(ms.subject) === slotSubKey
          )
          .map((ms) => ms.section.trim())
          .filter(Boolean)
      )
    );
    if (otherSections.length > 0) {
      slot.otherSectionMatches = otherSections;
    }

    const otherExams = Array.from(
      new Set(
        markSheets
          .filter(
            (ms) =>
              slotExamKey &&
              norm(ms.examId) !== slotExamKey &&
              norm(ms.className) === tplClsKey &&
              normSection(ms.section) === tplSecKey &&
              norm(ms.subject) === slotSubKey
          )
          .map((ms) => examNameById.get(norm(ms.examId)) || ms.examId)
          .filter(Boolean)
      )
    );
    if (otherExams.length > 0) {
      slot.otherExamMatches = otherExams;
    }
  }

  const missingSlots = allSlots.filter((s) => s.state !== 'Complete');
  const completedList = allSlots.filter((s) => s.state === 'Complete');
  const canSubmit =
    templateErrors.length === 0 &&
    allSlots.length > 0 &&
    activeStudents.length > 0 &&
    missingSlots.length === 0;

  let summaryReason = '';
  if (templateErrors.length > 0) {
    summaryReason = `টেমপ্লেট কাঠামোতে ${toBengaliDigits(templateErrors.length)}টি ত্রুটি রয়েছে। আগে সেগুলো সমাধান করুন।`;
  } else if (allSlots.length === 0) {
    summaryReason = 'টেমপ্লেটে এখনো কোনো পরীক্ষা বা বিষয় যুক্ত করা হয়নি।';
  } else if (activeStudents.length === 0) {
    summaryReason = `${template.className} শ্রেণি (শাখা ${template.section})-এ কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।`;
  } else if (missingSlots.length > 0) {
    summaryReason = `${toBengaliDigits(missingSlots.length)}টি বিষয়ের নম্বর এন্ট্রি বাকি রয়েছে। নির্ধারিত শিক্ষকরা নম্বর জমা না দেওয়া পর্যন্ত চূড়ান্ত ফলাফল প্রকাশ করা যাবে না।`;
  } else {
    summaryReason = `সকল ${toBengaliDigits(allSlots.length)}টি বিষয়ের নম্বর এন্ট্রি সম্পূর্ণ হয়েছে! এখন চূড়ান্ত ফলাফল জমা ও প্রকাশ করা যাবে।`;
  }

  return {
    canSubmit,
    totalSlots: allSlots.length,
    completedSlots: completedList.length,
    missingCount: missingSlots.length,
    activeStudentCount: activeStudents.length,
    allSlots,
    missingSlots,
    completedList,
    templateErrors,
    summaryReason,
  };
}

/* ────────────── Student Published Template Result Card Engine ────────────── */

export interface ComputedComponentScore {
  label: string;
  obtained: number;
  fullMarks: number;
}

export interface ComputedSubjectEntry {
  id: string;
  type: 'normal' | 'group_subject';
  label: string;
  isOptional: boolean;
  fullMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  gpa: number;
  passed: boolean;
  absent?: boolean;
  failReason?: string;
  componentBreakdown: ComputedComponentScore[];
  members?: Array<{
    id: string;
    label: string;
    fullMarks: number;
    obtainedMarks: number;
    absent?: boolean;
    componentBreakdown: ComputedComponentScore[];
  }>;
  groupPassRule?: GroupSubjectPassRule;
}

export interface ComputedExamSection {
  groupId: string;
  examId?: string;
  name: string;
  weightPercent: number;
  totalFullMarks: number;
  totalObtained: number;
  percentage: number;
  entries: ComputedSubjectEntry[];
}

export interface StudentTemplateResultCard {
  templateId: string;
  templateName: string;
  className: string;
  section: string;
  academicYear: string;
  publishedAt?: string;
  verificationCode: string;
  rules: FinalCalculationRules;
  examSections: ComputedExamSection[];
  totalFullMarks: number;
  totalObtained: number;
  finalPercentage: number;
  finalGrade: string;
  finalGpa: number;
  fourthBonus: number;
  passed: boolean;
  failReasons: string[];
  meritRank?: number;
  meritTotalStudents?: number;
  meritScope?: 'section' | 'class';
}

function resolveMemberMarkForStudent(params: {
  row: TableBuilderRow;
  group: TableBuilderGroup;
  student: StudentRecord;
  template: ResultTableTemplate;
  markSheets: MarkSheetRecord[];
  rules: FinalCalculationRules;
}): {
  fullMarks: number;
  passMarks: number;
  obtainedMarks: number;
  passed: boolean;
  absent: boolean;
  failReason?: string;
  componentBreakdown: ComputedComponentScore[];
} {
  const { row, group, student, template, markSheets, rules } = params;
  const subjectName =
    row.type === 'paper'
      ? row.paperName || row.label || row.subjectName || ''
      : row.subjectName || row.paperName || row.label;
  const sheet = findMatchingMarkSheet({
    markSheets,
    examId: row.examId || group.examId,
    className: template.className,
    section: student.section?.trim() || template.section,
    subjectName,
    altSubjectNames: [row.label, row.paperName, row.subjectName],
  });

  const fallbackFull = Number(row.fullMarks) || 100;
  const fallbackPass =
    Number(row.passMarks) || Math.round((fallbackFull * rules.defaultPassPercent) / 100);

  if (!sheet) {
    return {
      fullMarks: fallbackFull,
      passMarks: fallbackPass,
      obtainedMarks: 0,
      passed: false,
      absent: true,
      failReason: 'নম্বর পাওয়া যায়নি',
      componentBreakdown: [],
    };
  }

  const components = resolveMarkSheetComponents({
    components: sheet.components,
    writtenMax: sheet.writtenMax,
    mcqMax: sheet.mcqMax,
    practicalMax: sheet.practicalMax,
    passMarks: sheet.passMarks,
    passingSystem: sheet.passingSystem,
  });

  const stKey = norm(student.studentId);
  const stIdKey = norm(student.id);
  const stRow = sheet.rows.find(
    (r) => norm(r.studentId) === stKey || (stIdKey && norm(r.studentId) === stIdKey)
  );
  if (!stRow) {
    return {
      fullMarks: Number(sheet.fullMarks) || fallbackFull,
      passMarks: Number(sheet.passMarks) || fallbackPass,
      obtainedMarks: 0,
      passed: false,
      absent: true,
      failReason: 'শিক্ষার্থীর নম্বর পাওয়া যায়নি',
      componentBreakdown: components.map((c) => ({
        label: c.label,
        obtained: 0,
        fullMarks: c.fullMarks,
      })),
    };
  }

  const effectivePassingSystem = rules.separateTheoryPracticalPass
    ? sheet.passingSystem
    : 'combined';
  const ev = evaluateMarkRow(
    stRow,
    components,
    Number(sheet.fullMarks) || fallbackFull,
    Number(sheet.passMarks) || fallbackPass,
    effectivePassingSystem
  );

  return {
    fullMarks: Number(sheet.fullMarks) || fallbackFull,
    passMarks: Number(sheet.passMarks) || fallbackPass,
    obtainedMarks: round2(ev.total),
    passed: ev.passed,
    absent: Boolean(stRow.absent),
    failReason: ev.passed ? undefined : ev.reason,
    componentBreakdown: components.map((c) => ({
      label: c.label,
      obtained: stRow.absent ? 0 : getScoreValue(stRow, c.key),
      fullMarks: c.fullMarks,
    })),
  };
}

/**
 * Computes a complete printable Student Result Card strictly following the
 * structure, Group Subject rules, Exam Weight %, and FinalCalculationRules of
 * a published ResultTableTemplate.
 */
export function computeStudentTemplateResultCard(params: {
  template: ResultTableTemplate;
  student: StudentRecord;
  markSheets: MarkSheetRecord[];
}): StudentTemplateResultCard {
  const { template, student, markSheets } = params;
  const rules: FinalCalculationRules = {
    ...DEFAULT_FINAL_CALC_RULES,
    ...template.calculationRules,
    gradeScale: template.calculationRules?.gradeScale?.length
      ? template.calculationRules.gradeScale
      : DEFAULT_GRADE_SCALE,
  };

  const examGroups = template.groups.filter((g) => g.type !== 'calculation');
  const examSections: ComputedExamSection[] = [];
  const allGpaSubjects: Array<{ gpa: number; passed: boolean; isOptional: boolean; label: string; failReason?: string }> = [];

  for (const group of examGroups) {
    const entries: ComputedSubjectEntry[] = [];
    let groupFull = 0;
    let groupObt = 0;

    for (const row of group.rows) {
      if (row.type === 'calculation') continue;

      if (row.type === 'group_subject') {
        const members = row.memberRows ?? [];
        const passRule: GroupSubjectPassRule =
          row.groupPassRule ?? rules.groupSubjectPassRule ?? 'combined';
        const resolvedMembers = members.map((m) => {
          const score = resolveMemberMarkForStudent({
            row: m,
            group,
            student,
            template,
            markSheets,
            rules,
          });
          return { m, score };
        });

        const totalFull = round2(
          resolvedMembers.reduce((s, x) => s + x.score.fullMarks, 0) ||
            getRowEffectiveFullMarks(row)
        );
        const totalObt = round2(
          resolvedMembers.reduce((s, x) => s + x.score.obtainedMarks, 0)
        );
        const pct = totalFull > 0 ? round2((totalObt / totalFull) * 100) : 0;
        const gradeInfo = gradeFromPercent(pct, rules.gradeScale);
        const memberFailed =
          passRule === 'separate_members' &&
          resolvedMembers.some((x) => !x.score.passed);
        const passed =
          !memberFailed && pct >= rules.defaultPassPercent && gradeInfo.passed;
        const isOpt = Boolean(row.isOptional);

        const failReason = passed
          ? undefined
          : memberFailed
            ? `${row.label}: সদস্য পত্রে আলাদা পাস অর্জিত হয়নি`
            : `${row.label}: মোট যোগফলে পাস অর্জিত হয়নি`;

        entries.push({
          id: row.id,
          type: 'group_subject',
          label: row.label,
          isOptional: isOpt,
          fullMarks: totalFull,
          obtainedMarks: totalObt,
          percentage: pct,
          grade: passed ? gradeInfo.letter : 'F',
          gpa: passed ? gradeInfo.gpa : 0,
          passed,
          failReason,
          groupPassRule: passRule,
          componentBreakdown: [],
          members: resolvedMembers.map(({ m, score }) => ({
            id: m.id,
            label: m.label,
            fullMarks: score.fullMarks,
            obtainedMarks: score.obtainedMarks,
            absent: score.absent,
            componentBreakdown: score.componentBreakdown,
          })),
        });

        groupFull += totalFull;
        groupObt += totalObt;
        allGpaSubjects.push({
          gpa: passed ? gradeInfo.gpa : 0,
          passed,
          isOptional: isOpt,
          label: row.label,
          failReason,
        });
      } else {
        const score = resolveMemberMarkForStudent({
          row,
          group,
          student,
          template,
          markSheets,
          rules,
        });
        const pct =
          score.fullMarks > 0
            ? round2((score.obtainedMarks / score.fullMarks) * 100)
            : 0;
        const gradeInfo = gradeFromPercent(pct, rules.gradeScale);
        const passed = score.passed && gradeInfo.passed && !score.absent;
        const isOpt =
          Boolean(row.isOptional) ||
          (Boolean(student.fourthSubject) &&
            norm(student.fourthSubject) ===
              norm(row.subjectName || row.paperName || row.label));

        entries.push({
          id: row.id,
          type: 'normal',
          label: row.label,
          isOptional: isOpt,
          fullMarks: score.fullMarks,
          obtainedMarks: score.obtainedMarks,
          percentage: pct,
          grade: passed ? gradeInfo.letter : 'F',
          gpa: passed ? gradeInfo.gpa : 0,
          passed,
          absent: score.absent,
          failReason: passed
            ? undefined
            : score.failReason || `${row.label}: পাস নম্বর অর্জিত হয়নি`,
          componentBreakdown: score.componentBreakdown,
        });

        groupFull += score.fullMarks;
        groupObt += score.obtainedMarks;
        allGpaSubjects.push({
          gpa: passed ? gradeInfo.gpa : 0,
          passed,
          isOptional: isOpt,
          label: row.label,
          failReason: passed
            ? undefined
            : score.failReason || `${row.label}: পাস নম্বর অর্জিত হয়নি`,
        });
      }
    }

    const groupPct = groupFull > 0 ? round2((groupObt / groupFull) * 100) : 0;
    examSections.push({
      groupId: group.id,
      examId: group.examId,
      name: group.name,
      weightPercent: Number(group.weightPercent) || 0,
      totalFullMarks: round2(groupFull),
      totalObtained: round2(groupObt),
      percentage: groupPct,
      entries,
    });
  }

  // Overall marks aggregation
  const totalFullMarks = round2(
    examSections.reduce((s, ex) => s + ex.totalFullMarks, 0)
  );
  const totalObtained = round2(
    examSections.reduce((s, ex) => s + ex.totalObtained, 0)
  );

  let finalPercentage = 0;
  if (rules.subjectCombinationMode === 'weighted' && examSections.length > 0) {
    const weightTotal = examSections.reduce((s, ex) => s + ex.weightPercent, 0);
    finalPercentage =
      weightTotal > 0
        ? round2(
            examSections.reduce(
              (s, ex) => s + (ex.percentage * ex.weightPercent) / weightTotal,
              0
            )
          )
        : totalFullMarks > 0
          ? round2((totalObtained / totalFullMarks) * 100)
          : 0;
  } else if (rules.subjectCombinationMode === 'average' && examSections.length > 0) {
    finalPercentage = round2(
      examSections.reduce((s, ex) => s + ex.percentage, 0) / examSections.length
    );
  } else {
    finalPercentage =
      totalFullMarks > 0 ? round2((totalObtained / totalFullMarks) * 100) : 0;
  }

  // GPA & 4th subject computation
  const compulsory = allGpaSubjects.filter((s) => !s.isOptional);
  const optionals = allGpaSubjects.filter((s) => s.isOptional);
  const failReasons = compulsory
    .filter((s) => !s.passed)
    .map((s) => s.failReason || `${s.label}: অকৃতকার্য`);

  let fourthBonus = 0;
  let gpaSum = 0;
  let gpaCount = 0;

  if (!rules.optionalSubjectEnabled || rules.optionalSubjectMode === 'exclude') {
    gpaSum = compulsory.reduce((s, x) => s + x.gpa, 0);
    gpaCount = compulsory.length;
  } else if (rules.optionalSubjectMode === 'include') {
    gpaSum = allGpaSubjects.reduce((s, x) => s + x.gpa, 0);
    gpaCount = allGpaSubjects.length;
  } else {
    gpaSum = compulsory.reduce((s, x) => s + x.gpa, 0);
    gpaCount = compulsory.length;
    for (const opt of optionals) {
      if (opt.passed && opt.gpa > rules.optionalSubjectThreshold) {
        fourthBonus += opt.gpa - rules.optionalSubjectThreshold;
      }
    }
    fourthBonus = round2(fourthBonus);
  }

  const compulsoryFailed = rules.failOnAnyCompulsoryFail && failReasons.length > 0;
  const rawGpa =
    gpaCount > 0 ? Math.min(rules.maxGpa, (gpaSum + fourthBonus) / gpaCount) : 0;
  const roundedGpa =
    rules.gpaRounding === '1_decimal'
      ? Math.round(rawGpa * 10) / 10
      : round2(rawGpa);

  const finalGpa = compulsoryFailed ? 0 : roundedGpa;
  const finalGrade = compulsoryFailed ? 'F' : letterFromGpa(finalGpa);

  const cleanCode = student.studentId.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase();
  const tplCode = template.id.replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase();

  return {
    templateId: template.id,
    templateName: template.name,
    className: template.className,
    section: template.section,
    academicYear: template.academicYear,
    publishedAt: template.publishedAt,
    verificationCode: `RC-${tplCode}-${cleanCode || student.roll}`,
    rules,
    examSections,
    totalFullMarks,
    totalObtained,
    finalPercentage,
    finalGrade,
    finalGpa,
    fourthBonus,
    passed: !compulsoryFailed && finalGpa > 0,
    failReasons,
  };
}

export interface TemplateMeritEntry {
  rank: number;
  totalStudents: number;
  scope: 'section' | 'class';
}

/**
 * Computes Section-wise or Class-wise merit ranks for all eligible students
 * matching a ResultTableTemplate, using the template's configured meritScope
 * (defaults to 'section'). Passed students rank ahead of failed students,
 * with standard competition tie-breaking on (passed, failedCount, GPA, total).
 */
export function computeTemplateMeritMap(params: {
  template: ResultTableTemplate;
  students: StudentRecord[];
  markSheets: MarkSheetRecord[];
  meritScopeOverride?: 'section' | 'class';
}): Map<string, TemplateMeritEntry> {
  const { template, students, markSheets, meritScopeOverride } = params;
  const scope: 'section' | 'class' =
    meritScopeOverride ?? template.calculationRules?.meritScope ?? 'section';
  const clsKey = norm(template.className);
  const secKey = normSection(template.section);

  const roster = students.filter(
    (s) =>
      norm(s.className) === clsKey &&
      (scope === 'class' || normSection(s.section) === secKey) &&
      s.status !== 'Transferred' &&
      s.status !== 'Inactive' &&
      s.status !== 'Withdrawn'
  );

  const scored = roster.map((student) => {
    const card = computeStudentTemplateResultCard({
      template,
      student,
      markSheets,
    });
    return {
      student,
      passed: card.passed,
      failedSubjects: card.failReasons.length,
      gpa: card.finalGpa,
      totalObtained: card.totalObtained,
      percentage: card.finalPercentage,
    };
  });

  scored.sort((a, b) => {
    if (a.passed !== b.passed) return a.passed ? -1 : 1;
    if (a.failedSubjects !== b.failedSubjects) return a.failedSubjects - b.failedSubjects;
    if (b.gpa !== a.gpa) return b.gpa - a.gpa;
    if (b.totalObtained !== a.totalObtained) return b.totalObtained - a.totalObtained;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.student.roll - b.student.roll;
  });

  const totalStudents = scored.length;
  const meritMap = new Map<string, TemplateMeritEntry>();
  let currentRank = 0;
  let prevKey = '';

  scored.forEach((entry, idx) => {
    const key = `${entry.passed}|${entry.failedSubjects}|${entry.gpa}|${entry.totalObtained}`;
    if (idx === 0 || key !== prevKey) {
      currentRank = idx + 1;
      prevKey = key;
    }
    const value: TemplateMeritEntry = { rank: currentRank, totalStudents, scope };
    const stIdKey = norm(entry.student.studentId);
    const idKey = norm(entry.student.id);
    if (stIdKey) meritMap.set(stIdKey, value);
    if (idKey && idKey !== stIdKey) meritMap.set(idKey, value);
  });

  return meritMap;
}

export function withMeritOnCard(
  card: StudentTemplateResultCard,
  student: StudentRecord,
  meritMap: Map<string, TemplateMeritEntry>,
  fallbackScope: 'section' | 'class' = 'section'
): StudentTemplateResultCard {
  const hit = meritMap.get(norm(student.studentId)) ?? meritMap.get(norm(student.id));
  if (!hit) {
    return {
      ...card,
      meritScope: card.meritScope ?? fallbackScope,
    };
  }
  return {
    ...card,
    meritRank: hit.rank,
    meritTotalStudents: hit.totalStudents,
    meritScope: hit.scope,
  };
}
