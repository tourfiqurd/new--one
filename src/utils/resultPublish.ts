import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  StudentRecord,
  TeacherRecord,
} from '../data/portalTypes';
import { toBengaliDigits, type SubjectMark } from './academic';
import {
  buildMarksOverviewEntries,
  evaluateMarkRow,
  getScoreValue,
  resolveMarkSheetComponents,
  type MarksOverviewEntry,
} from './marksOverview';
import { getTeacherSlotsForExam, type AssignedExamSlot } from './rtdbHelpers';

export interface ExamPublishReadiness {
  canPublish: boolean;
  totalSlots: number;
  totalActiveSlots: number;
  completedActiveSlots: number;
  pendingSlots: MarksOverviewEntry[];
  emptySlots: MarksOverviewEntry[];
  reason: string;
}

/**
 * Strictly checks whether an exam is eligible for publication.
 * Every active (totalStudents > 0) class, section, subject, and teacher slot
 * under the exam must have `completionState === 'Complete'`.
 */
export function evaluateExamPublishReadiness(params: {
  exam: ExamRecord | undefined;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  markSheets: MarkSheetRecord[];
}): ExamPublishReadiness {
  const { exam, classes, teachers, students, markSheets } = params;
  if (!exam) {
    return {
      canPublish: false,
      totalSlots: 0,
      totalActiveSlots: 0,
      completedActiveSlots: 0,
      pendingSlots: [],
      emptySlots: [],
      reason: 'কোনো পরীক্ষা নির্বাচন করা হয়নি।',
    };
  }

  const entries = buildMarksOverviewEntries({
    exams: [exam],
    classes,
    teachers,
    students,
    markSheets,
    examIdFilter: exam.id,
  });

  const activeSlots = entries.filter((e) => e.totalStudents > 0);
  const emptySlots = entries.filter((e) => e.totalStudents === 0);
  const pendingSlots = activeSlots.filter((e) => e.completionState !== 'Complete');
  const completedActiveSlots = activeSlots.length - pendingSlots.length;
  const canPublish = activeSlots.length > 0 && pendingSlots.length === 0;

  let reason = '';
  if (activeSlots.length === 0) {
    reason = 'এই পরীক্ষায় কোনো সক্রিয় শ্রেণি, শাখা বা শিক্ষার্থীর জন্য নম্বর এন্ট্রির তথ্য নেই।';
  } else if (pendingSlots.length > 0) {
    reason = `${toBengaliDigits(pendingSlots.length)}টি বিষয়ের নম্বর এন্ট্রি এখনো অসম্পূর্ণ রয়েছে। সব শিক্ষক, শ্রেণি, শাখা ও বিষয়ের নম্বর সম্পূর্ণ না হওয়া পর্যন্ত ফলাফল প্রকাশ করা যাবে না।`;
  } else {
    reason = 'সকল নির্ধারিত শিক্ষক, শ্রেণি, শাখা ও বিষয়ের নম্বর এন্ট্রি সম্পূর্ণ হয়েছে। এখন ফলাফল প্রকাশ করা যাবে।';
  }

  return {
    canPublish,
    totalSlots: entries.length,
    totalActiveSlots: activeSlots.length,
    completedActiveSlots,
    pendingSlots,
    emptySlots,
    reason,
  };
}

/**
 * Checks whether an exam covers the given student's class and section,
 * supporting both modern `classConfigs` and legacy `className`/`sections`.
 */
export function examMatchesStudent(exam: ExamRecord, student: StudentRecord): boolean {
  if (exam.classConfigs && exam.classConfigs.length > 0) {
    return exam.classConfigs.some((cc) => {
      if (cc.className !== student.className) return false;
      if (cc.sectionName) return cc.sectionName === student.section;
      return cc.sections.length === 0 || cc.sections.includes(student.section);
    });
  }
  if (exam.className && exam.className !== student.className) return false;
  if (exam.sections.length > 0 && !exam.sections.includes(student.section)) return false;
  return true;
}

export interface PublishedTeacherExamGroup {
  exam: ExamRecord;
  slots: AssignedExamSlot[];
}

/**
 * Returns ONLY published exams (`resultStatus === 'Published'`) along with the
 * slots assigned strictly to the given teacher.
 */
export function getPublishedTeacherResultGroups(
  exams: ExamRecord[],
  teacher: TeacherRecord | null,
  markSheets: MarkSheetRecord[]
): PublishedTeacherExamGroup[] {
  if (!teacher) return [];
  const published = exams.filter((e) => e.resultStatus === 'Published');
  const groups: PublishedTeacherExamGroup[] = [];
  for (const exam of published) {
    const slots = getTeacherSlotsForExam(exam, teacher, markSheets).filter(
      (slot) => Boolean(slot.existingSheet)
    );
    if (slots.length > 0) {
      groups.push({ exam, slots });
    }
  }
  return groups;
}

/**
 * Builds detailed student subject marks including component breakdown (written/CQ,
 * MCQ, practical, custom components) and separate-pass grade evaluation.
 */
export function buildDetailedStudentMarks(
  student: StudentRecord,
  examId: string,
  markSheets: MarkSheetRecord[],
  includeFourthMarker = true
): SubjectMark[] {
  const sheetsForExam = markSheets.filter(
    (ms) =>
      ms.examId === examId &&
      ms.className === student.className &&
      (ms.section === student.section || ms.rows.some((r) => r.studentId === student.studentId))
  );

  return sheetsForExam.map((ms) => {
    const components = resolveMarkSheetComponents({
      components: ms.components,
      writtenMax: ms.writtenMax,
      mcqMax: ms.mcqMax,
      practicalMax: ms.practicalMax,
      passMarks: ms.passMarks,
      passingSystem: ms.passingSystem,
    });
    const row = ms.rows.find((r) => r.studentId === student.studentId);
    if (!row) {
      return {
        id: ms.id,
        name: ms.subject,
        obtained: 0,
        total: ms.fullMarks,
        isFourthSubject: includeFourthMarker && ms.subject === student.fourthSubject,
        absent: true,
        passedOverride: false,
        letterOverride: 'F',
        gpaOverride: 0,
        failReason: 'নম্বর পাওয়া যায়নি',
        componentBreakdown: components.map((c) => ({
          label: c.label,
          obtained: 0,
          fullMarks: c.fullMarks,
        })),
      };
    }

    const evaluation = evaluateMarkRow(
      row,
      components,
      ms.fullMarks,
      ms.passMarks,
      ms.passingSystem
    );

    return {
      id: ms.id,
      name: ms.subject,
      obtained: evaluation.total,
      total: ms.fullMarks,
      isFourthSubject: includeFourthMarker && ms.subject === student.fourthSubject,
      absent: Boolean(row.absent),
      passedOverride: evaluation.passed,
      letterOverride: evaluation.grade.letter,
      gpaOverride: evaluation.grade.gpa,
      failReason: evaluation.passed ? undefined : evaluation.reason,
      componentBreakdown: components.map((c) => ({
        label: c.label,
        obtained: row.absent ? 0 : getScoreValue(row, c.key),
        fullMarks: c.fullMarks,
      })),
    };
  });
}
