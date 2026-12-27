import type {
  AttendanceStatus,
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  PaymentStatus,
  PromotionBatchRecord,
  PromotionDecision,
  ResultTableTemplate,
  StudentAttendanceRecord,
  StudentFeeRecord,
  StudentRecord,
  TeacherAttendanceRecord,
  TeacherRecord,
  TeacherSalaryRecord,
} from '../data/portalTypes';
import { calculateTranscriptGpa, toBengaliDigits } from './academic';
import { buildDetailedStudentMarks } from './resultPublish';
import { computeStudentTemplateResultCard } from './resultCardSubmission';

export const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
] as const;

export function getMonthLabelBn(month: number): string {
  return BENGALI_MONTHS[Math.max(0, Math.min(11, month - 1))] || BENGALI_MONTHS[0];
}

function norm(s: string | undefined): string {
  return (s ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/* ────────────── Class Teacher Permission Helpers ────────────── */

export interface ClassSectionScope {
  className: string;
  section: string;
}

/**
 * Returns every (className, section) pair for which the given teacher is assigned
 * as Class Teacher — checking both `classes[].sections[].classTeacher` and
 * `teacher.assignments[].isClassTeacher`.
 */
export function getClassTeacherSections(
  teacher: TeacherRecord | null | undefined,
  classes: ClassRecord[]
): ClassSectionScope[] {
  if (!teacher) return [];
  const tName = norm(teacher.name);
  const tId = norm(teacher.teacherId);
  const seen = new Set<string>();
  const scopes: ClassSectionScope[] = [];

  const pushScope = (className: string, section: string) => {
    const key = `${norm(className)}::${norm(section)}`;
    if (!className || !section || seen.has(key)) return;
    seen.add(key);
    scopes.push({ className: className.trim(), section: section.trim() });
  };

  for (const cls of classes) {
    for (const sec of cls.sections) {
      const assigned = norm(sec.classTeacher);
      if (assigned && (assigned === tName || (tId && assigned === tId))) {
        pushScope(cls.name, sec.name);
      }
    }
  }

  for (const a of teacher.assignments ?? []) {
    if (a.isClassTeacher) {
      pushScope(a.className, a.section);
    }
  }

  return scopes;
}

export function isTeacherClassTeacherFor(
  teacher: TeacherRecord | null | undefined,
  classes: ClassRecord[],
  className: string,
  section: string
): boolean {
  const scopes = getClassTeacherSections(teacher, classes);
  return scopes.some(
    (s) => norm(s.className) === norm(className) && norm(s.section) === norm(section)
  );
}

/* ────────────── Attendance Summaries ────────────── */

export interface AttendanceSummary {
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  leaveDays: number;
  percentage: number;
}

function summarizeFromRecordMap(
  entries: Array<{ date: string; status: AttendanceStatus | undefined }>,
  filter?: { monthPrefix?: string; yearPrefix?: string }
): AttendanceSummary {
  let totalDays = 0;
  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let leaveDays = 0;

  for (const e of entries) {
    if (!e.status) continue;
    if (filter?.monthPrefix && !e.date.startsWith(filter.monthPrefix)) continue;
    if (filter?.yearPrefix && !e.date.startsWith(filter.yearPrefix)) continue;
    totalDays += 1;
    if (e.status === 'Present') presentDays += 1;
    else if (e.status === 'Absent') absentDays += 1;
    else if (e.status === 'Late') lateDays += 1;
    else if (e.status === 'Leave') leaveDays += 1;
  }

  const effectivePresent = presentDays + lateDays;
  const percentage = totalDays > 0 ? round2((effectivePresent / totalDays) * 100) : 0;

  return { totalDays, presentDays, absentDays, lateDays, leaveDays, percentage };
}

export function summarizeStudentAttendance(
  records: StudentAttendanceRecord[],
  studentId: string,
  filter?: { monthPrefix?: string; yearPrefix?: string; className?: string; section?: string }
): AttendanceSummary {
  const filtered = records.filter((r) => {
    if (filter?.className && norm(r.className) !== norm(filter.className)) return false;
    if (filter?.section && norm(r.section) !== norm(filter.section)) return false;
    return true;
  });
  return summarizeFromRecordMap(
    filtered.map((r) => ({ date: r.date, status: r.records?.[studentId] })),
    filter
  );
}

export function summarizeTeacherAttendance(
  records: TeacherAttendanceRecord[],
  teacherId: string,
  filter?: { monthPrefix?: string; yearPrefix?: string }
): AttendanceSummary {
  return summarizeFromRecordMap(
    records.map((r) => ({ date: r.date, status: r.records?.[teacherId] })),
    filter
  );
}

/* ────────────── Payment Status & Finance Summaries ────────────── */

export function computePaymentStatus(
  dueAmount: number,
  paidAmount: number,
  dueDate: string,
  todayIso: string = new Date().toISOString().slice(0, 10)
): PaymentStatus {
  const due = Math.max(0, round2(dueAmount));
  const paid = Math.max(0, round2(paidAmount));
  if (due === 0 || paid >= due) return 'Paid';
  if (paid > 0 && paid < due) return 'Partial';
  if (dueDate && todayIso && dueDate < todayIso) return 'Overdue';
  return 'Unpaid';
}

export interface FinanceSummary {
  totalExpected: number;
  totalPaid: number;
  totalDue: number;
  paidMonths: number;
  partialMonths: number;
  unpaidMonths: number;
  overdueMonths: number;
  pendingMonths: number;
}

export function summarizeStudentFees(
  records: StudentFeeRecord[],
  todayIso: string = new Date().toISOString().slice(0, 10)
): FinanceSummary {
  let totalExpected = 0;
  let totalPaid = 0;
  let paidMonths = 0;
  let partialMonths = 0;
  let unpaidMonths = 0;
  let overdueMonths = 0;

  for (const r of records) {
    const due = Math.max(0, round2(r.dueAmount));
    const paid = Math.max(0, round2(r.paidAmount));
    const status = computePaymentStatus(due, paid, r.dueDate, todayIso);
    totalExpected += due;
    totalPaid += Math.min(due, paid);
    if (status === 'Paid') paidMonths += 1;
    else if (status === 'Partial') partialMonths += 1;
    else if (status === 'Overdue') overdueMonths += 1;
    else unpaidMonths += 1;
  }

  return {
    totalExpected: round2(totalExpected),
    totalPaid: round2(totalPaid),
    totalDue: round2(Math.max(0, totalExpected - totalPaid)),
    paidMonths,
    partialMonths,
    unpaidMonths,
    overdueMonths,
    pendingMonths: partialMonths + unpaidMonths + overdueMonths,
  };
}

export function summarizeTeacherSalaries(
  records: TeacherSalaryRecord[],
  todayIso: string = new Date().toISOString().slice(0, 10)
): FinanceSummary {
  let totalExpected = 0;
  let totalPaid = 0;
  let paidMonths = 0;
  let partialMonths = 0;
  let unpaidMonths = 0;
  let overdueMonths = 0;

  for (const r of records) {
    const due = Math.max(0, round2(r.salaryAmount));
    const paid = Math.max(0, round2(r.paidAmount));
    const status = computePaymentStatus(due, paid, r.dueDate, todayIso);
    totalExpected += due;
    totalPaid += Math.min(due, paid);
    if (status === 'Paid') paidMonths += 1;
    else if (status === 'Partial') partialMonths += 1;
    else if (status === 'Overdue') overdueMonths += 1;
    else unpaidMonths += 1;
  }

  return {
    totalExpected: round2(totalExpected),
    totalPaid: round2(totalPaid),
    totalDue: round2(Math.max(0, totalExpected - totalPaid)),
    paidMonths,
    partialMonths,
    unpaidMonths,
    overdueMonths,
    pendingMonths: partialMonths + unpaidMonths + overdueMonths,
  };
}

/* ────────────── Section-wise & Class-wise Merit List Engine ────────────── */

export interface MeritListEntry {
  student: StudentRecord;
  rank: number;
  gpa: number;
  letterGrade: string;
  totalObtained: number;
  totalFullMarks: number;
  percentage: number;
  passed: boolean;
  failedSubjects: number;
  tiedWithCount: number;
}

export function buildMeritListEntries(params: {
  students: StudentRecord[];
  exam?: ExamRecord | null;
  markSheets: MarkSheetRecord[];
  template?: ResultTableTemplate | null;
  className: string;
  section?: string; // omit or 'সকল' for class-wise
  fourthBonusEnabled?: boolean;
}): MeritListEntry[] {
  const {
    students,
    exam,
    markSheets,
    template,
    className,
    section,
    fourthBonusEnabled = true,
  } = params;

  const isSectionFiltered = Boolean(section && section !== 'সকল');
  const roster = students.filter(
    (s) =>
      norm(s.className) === norm(className) &&
      (!isSectionFiltered || norm(s.section) === norm(section)) &&
      s.status !== 'Transferred' &&
      s.status !== 'Withdrawn'
  );

  const raw: Array<Omit<MeritListEntry, 'rank' | 'tiedWithCount'>> = roster.map((student) => {
    if (template) {
      const card = computeStudentTemplateResultCard({
        template,
        student,
        markSheets,
      });
      return {
        student,
        gpa: card.finalGpa,
        letterGrade: card.finalGrade,
        totalObtained: card.totalObtained,
        totalFullMarks: card.totalFullMarks,
        percentage: card.finalPercentage,
        passed: card.passed,
        failedSubjects: card.failReasons.length,
      };
    }

    const marks = exam
      ? buildDetailedStudentMarks(student, exam.id, markSheets, fourthBonusEnabled)
      : [];
    const gpaRes = calculateTranscriptGpa(marks, fourthBonusEnabled);
    const totalObtained = round2(marks.reduce((sum, m) => sum + m.obtained, 0));
    const totalFullMarks = round2(marks.reduce((sum, m) => sum + m.total, 0));
    const percentage = totalFullMarks > 0 ? round2((totalObtained / totalFullMarks) * 100) : 0;
    const failedSubjects = gpaRes.rows.filter(
      (r) => !r.isFourthSubject && !r.result.passed
    ).length;
    const overallLetter = !gpaRes.passed
      ? 'F'
      : gpaRes.finalGpa >= 5
        ? 'A+'
        : gpaRes.finalGpa >= 4
          ? 'A'
          : gpaRes.finalGpa >= 3.5
            ? 'A-'
            : gpaRes.finalGpa >= 3
              ? 'B'
              : gpaRes.finalGpa >= 2
                ? 'C'
                : 'D';

    return {
      student,
      gpa: gpaRes.finalGpa,
      letterGrade: marks.length > 0 ? overallLetter : '—',
      totalObtained,
      totalFullMarks,
      percentage,
      passed: marks.length > 0 && gpaRes.passed,
      failedSubjects,
    };
  });

  // Sort by: Passed first -> Failed subjects asc -> GPA desc -> Total Obtained desc -> Percentage desc -> Roll asc
  raw.sort((a, b) => {
    if (a.passed !== b.passed) return a.passed ? -1 : 1;
    if (a.failedSubjects !== b.failedSubjects) return a.failedSubjects - b.failedSubjects;
    if (b.gpa !== a.gpa) return b.gpa - a.gpa;
    if (b.totalObtained !== a.totalObtained) return b.totalObtained - a.totalObtained;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.student.roll - b.student.roll;
  });

  // Tie-breaking merit rank (standard competition ranking: equal passed/gpa/total share same rank)
  const keyCounts = new Map<string, number>();
  const tieKey = (e: Omit<MeritListEntry, 'rank' | 'tiedWithCount'>) =>
    `${e.passed}|${e.failedSubjects}|${e.gpa}|${e.totalObtained}`;
  for (const e of raw) {
    const k = tieKey(e);
    keyCounts.set(k, (keyCounts.get(k) ?? 0) + 1);
  }

  let currentRank = 0;
  let prevKey = '';
  return raw.map((entry, idx) => {
    const k = tieKey(entry);
    if (idx === 0 || k !== prevKey) {
      currentRank = idx + 1;
      prevKey = k;
    }
    return {
      ...entry,
      rank: currentRank,
      tiedWithCount: keyCounts.get(k) ?? 1,
    };
  });
}

/* ────────────── Automatic Student Promotion Helpers ────────────── */

export interface PromotionPreviewResult {
  canExecute: boolean;
  blockReason?: string;
  promoteList: Array<{ student: StudentRecord; decision: PromotionDecision }>;
  retainList: Array<{ student: StudentRecord; decision: PromotionDecision }>;
  excludeList: Array<{ student: StudentRecord; decision: PromotionDecision }>;
  alreadyPromotedIds: string[];
}

export function buildPromotionPreview(params: {
  students: StudentRecord[];
  sourceYear: string;
  sourceClass: string;
  targetYear: string;
  targetClass: string;
  decisions: Record<string, PromotionDecision>;
  existingBatches: PromotionBatchRecord[];
}): PromotionPreviewResult {
  const {
    students,
    sourceYear,
    sourceClass,
    targetYear,
    targetClass,
    decisions,
    existingBatches,
  } = params;

  // Prevent duplicate promotion of the same student from the same source year to the same target year
  const alreadyPromotedSet = new Set<string>();
  for (const b of existingBatches) {
    if (
      norm(b.sourceYear) === norm(sourceYear) &&
      norm(b.targetYear) === norm(targetYear) &&
      norm(b.sourceClass) === norm(sourceClass)
    ) {
      for (const sid of b.promotedStudentIds ?? []) {
        alreadyPromotedSet.add(sid);
      }
    }
  }
  for (const s of students) {
    const matchedHistory = (s.academicHistory ?? []).some(
      (h) =>
        norm(h.academicYear) === norm(sourceYear) &&
        norm(h.className) === norm(sourceClass) &&
        (h.outcome === 'Promoted' || h.outcome === 'Retained') &&
        norm(s.academicYear || s.session) === norm(targetYear)
    );
    if (matchedHistory) alreadyPromotedSet.add(s.studentId);
  }
  const alreadyPromotedIds = Array.from(alreadyPromotedSet);

  const eligible = students.filter(
    (s) =>
      norm(s.className) === norm(sourceClass) &&
      (norm(s.academicYear || s.session) === norm(sourceYear) || !s.academicYear) &&
      s.status !== 'Transferred' &&
      s.status !== 'Withdrawn'
  );

  const promoteList: PromotionPreviewResult['promoteList'] = [];
  const retainList: PromotionPreviewResult['retainList'] = [];
  const excludeList: PromotionPreviewResult['excludeList'] = [];

  for (const st of eligible) {
    if (alreadyPromotedIds.includes(st.studentId)) continue;
    const dec = decisions[st.id] ?? {
      studentRecordId: st.id,
      action: 'promote',
      targetSection: st.section,
      targetRoll: st.roll,
    };
    if (dec.action === 'promote') promoteList.push({ student: st, decision: dec });
    else if (dec.action === 'retain') retainList.push({ student: st, decision: dec });
    else excludeList.push({ student: st, decision: dec });
  }

  let blockReason: string | undefined;
  if (!sourceYear || !targetYear) {
    blockReason = 'বর্তমান এবং পরবর্তী শিক্ষাবর্ষ নির্বাচন করুন।';
  } else if (norm(sourceYear) === norm(targetYear)) {
    blockReason = 'বর্তমান ও পরবর্তী শিক্ষাবর্ষ একই হতে পারবে না।';
  } else if (!sourceClass || !targetClass) {
    blockReason = 'বর্তমান এবং লক্ষ্য শ্রেণি নির্বাচন করুন।';
  } else if (eligible.length === 0) {
    blockReason = `${sourceClass} শ্রেণি (${sourceYear})-এ প্রমোশনের জন্য কোনো সক্রিয় শিক্ষার্থী নেই।`;
  } else if (promoteList.length === 0 && retainList.length === 0 && excludeList.length === 0) {
    blockReason =
      alreadyPromotedIds.length > 0
        ? `নির্বাচিত শিক্ষাবর্ষের (${sourceYear} → ${targetYear}) এই শ্রেণির সকল শিক্ষার্থীকে ইতোমধ্যে প্রমোট করা হয়েছে।`
        : 'প্রমোশনের জন্য অন্তত একজন শিক্ষার্থী নির্বাচন করুন।';
  }

  return {
    canExecute: !blockReason,
    blockReason,
    promoteList,
    retainList,
    excludeList,
    alreadyPromotedIds,
  };
}

/**
 * Pure helper applying a promotion batch to student records while strictly preserving
 * every student's previous academic year snapshot inside `academicHistory`.
 */
export function applyStudentPromotion(params: {
  students: StudentRecord[];
  preview: PromotionPreviewResult;
  sourceYear: string;
  sourceClass: string;
  targetYear: string;
  targetClass: string;
  executedBy: string;
  note?: string;
}): {
  updatedStudents: StudentRecord[];
  touchedStudents: StudentRecord[];
  batch: PromotionBatchRecord;
} {
  const {
    students,
    preview,
    sourceYear,
    sourceClass,
    targetYear,
    targetClass,
    executedBy,
    note,
  } = params;
  const nowIso = new Date().toISOString().slice(0, 10);
  const byId = new Map<string, StudentRecord>();

  const makeHistory = (
    st: StudentRecord,
    outcome: 'Promoted' | 'Retained' | 'Transferred' | 'Withdrawn' | 'Inactive',
    entryNote?: string
  ) => ({
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    academicYear: sourceYear,
    className: st.className,
    section: st.section,
    roll: st.roll,
    group: st.group,
    status: st.status,
    outcome,
    recordedAt: nowIso,
    recordedBy: executedBy,
    note: entryNote || note,
  });

  const touchedStudents: StudentRecord[] = [];
  const promotedStudentIds: string[] = [];

  for (const { student, decision } of preview.promoteList) {
    const next: StudentRecord = {
      ...student,
      academicYear: targetYear,
      session: targetYear,
      className: targetClass,
      section: decision.targetSection || student.section,
      roll: Number(decision.targetRoll) || student.roll,
      status: 'Active',
      academicHistory: [
        makeHistory(student, 'Promoted', `${sourceClass} → ${targetClass} (${targetYear})`),
        ...(student.academicHistory ?? []),
      ],
    };
    byId.set(student.id, next);
    touchedStudents.push(next);
    promotedStudentIds.push(student.studentId);
  }

  for (const { student, decision } of preview.retainList) {
    const next: StudentRecord = {
      ...student,
      academicYear: targetYear,
      session: targetYear,
      className: sourceClass,
      section: decision.targetSection || student.section,
      roll: Number(decision.targetRoll) || student.roll,
      status: 'Active',
      academicHistory: [
        makeHistory(student, 'Retained', `${sourceClass} শ্রেণিতেই রাখা হয়েছে (${targetYear})`),
        ...(student.academicHistory ?? []),
      ],
    };
    byId.set(student.id, next);
    touchedStudents.push(next);
    promotedStudentIds.push(student.studentId);
  }

  for (const { student, decision } of preview.excludeList) {
    const nextStatus = decision.excludeStatus || 'Withdrawn';
    const next: StudentRecord = {
      ...student,
      status: nextStatus,
      academicHistory: [
        makeHistory(student, nextStatus, decision.note || `${nextStatus} হিসেবে চিহ্নিত`),
        ...(student.academicHistory ?? []),
      ],
    };
    byId.set(student.id, next);
    touchedStudents.push(next);
  }

  const batch: PromotionBatchRecord = {
    id: `promo-${Date.now()}`,
    sourceYear,
    targetYear,
    sourceClass,
    targetClass,
    promotedCount: preview.promoteList.length,
    retainedCount: preview.retainList.length,
    excludedCount: preview.excludeList.length,
    studentRecordIds: touchedStudents.map((s) => s.id),
    promotedStudentIds,
    executedAt: nowIso,
    executedBy,
    note,
  };

  return {
    updatedStudents: students.map((s) => byId.get(s.id) ?? s),
    touchedStudents,
    batch,
  };
}

/* ────────────── Dependency Checks Before Deletion ────────────── */

export interface DependencyCheckResult {
  hasDependencies: boolean;
  reasons: string[];
}

export function checkStudentDependencies(
  student: StudentRecord,
  markSheets: MarkSheetRecord[],
  studentAttendance: StudentAttendanceRecord[],
  studentFees: StudentFeeRecord[]
): DependencyCheckResult {
  const reasons: string[] = [];
  const marksCount = markSheets.filter((ms) =>
    ms.rows.some((r) => norm(r.studentId) === norm(student.studentId))
  ).length;
  if (marksCount > 0) {
    reasons.push(`${toBengaliDigits(marksCount)}টি পরীক্ষার নম্বরপত্রের সাথে যুক্ত`);
  }
  const attCount = studentAttendance.filter((a) => Boolean(a.records?.[student.studentId])).length;
  if (attCount > 0) {
    reasons.push(`${toBengaliDigits(attCount)} দিনের উপস্থিতির রেকর্ড রয়েছে`);
  }
  const feeCount = studentFees.filter(
    (f) => f.studentId === student.studentId || f.studentRecordId === student.id
  ).length;
  if (feeCount > 0) {
    reasons.push(`${toBengaliDigits(feeCount)} মাসের ফি/পেমেন্ট ইতিহাস রয়েছে`);
  }
  if ((student.academicHistory?.length ?? 0) > 0) {
    reasons.push(`${toBengaliDigits(student.academicHistory!.length)}টি পূর্ববর্তী শিক্ষাবর্ষের ইতিহাস রয়েছে`);
  }
  return { hasDependencies: reasons.length > 0, reasons };
}

export function checkTeacherDependencies(
  teacher: TeacherRecord,
  markSheets: MarkSheetRecord[],
  teacherAttendance: TeacherAttendanceRecord[],
  teacherSalaries: TeacherSalaryRecord[]
): DependencyCheckResult {
  const reasons: string[] = [];
  const marksCount = markSheets.filter(
    (ms) =>
      (teacher.uid && ms.teacherUid === teacher.uid) ||
      norm(ms.teacherName) === norm(teacher.name)
  ).length;
  if (marksCount > 0) {
    reasons.push(`${toBengaliDigits(marksCount)}টি নম্বরপত্রে শিক্ষকের নাম যুক্ত রয়েছে`);
  }
  const attCount = teacherAttendance.filter((a) => Boolean(a.records?.[teacher.teacherId])).length;
  if (attCount > 0) {
    reasons.push(`${toBengaliDigits(attCount)} দিনের উপস্থিতির রেকর্ড রয়েছে`);
  }
  const salCount = teacherSalaries.filter(
    (s) => s.teacherId === teacher.teacherId || s.teacherRecordId === teacher.id
  ).length;
  if (salCount > 0) {
    reasons.push(`${toBengaliDigits(salCount)} মাসের বেতন/পেমেন্ট ইতিহাস রয়েছে`);
  }
  return { hasDependencies: reasons.length > 0, reasons };
}
