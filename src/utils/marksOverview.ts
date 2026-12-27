import type {
  ClassRecord,
  ExamRecord,
  MarkSheetComponentMeta,
  MarkSheetRecord,
  StudentMarkRow,
  StudentRecord,
  SubjectExamConfig,
  TeacherRecord,
} from '../data/portalTypes';
import { calculateSubjectGrade, type GradeResult } from './academic';
import { getSubjectsForClassAndSection } from './academicFilters';
import { getActiveComponents } from './examConfig';
import { sanitizeRtdbKey } from './rtdbHelpers';

export type CompletionState = 'Complete' | 'Partial' | 'NotStarted' | 'Returned';

export interface MarksOverviewEntry {
  key: string;
  sheetId: string;
  examId: string;
  examName: string;
  examType: ExamRecord['type'];
  className: string;
  section: string;
  subject: string;
  teacherName: string;
  teacherAssigned: boolean;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  passingSystem?: MarkSheetRecord['passingSystem'];
  pattern?: MarkSheetRecord['pattern'];
  components: MarkSheetComponentMeta[];
  totalStudents: number;
  enteredCount: number;
  remainingCount: number;
  progressPercent: number;
  markStatus: MarkSheetRecord['status'] | 'NotStarted';
  completionState: CompletionState;
  updatedAt: string;
  returnNote?: string;
  existingSheet?: MarkSheetRecord;
}

export interface TeacherMarksSummary {
  teacherName: string;
  totalSubjects: number;
  completedSubjects: number;
  partialSubjects: number;
  notStartedSubjects: number;
  returnedSubjects: number;
  totalStudents: number;
  enteredStudents: number;
  remainingStudents: number;
  progressPercent: number;
}

export function resolveMarkSheetComponents(meta: {
  components?: MarkSheetComponentMeta[];
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  passMarks?: number;
  passingSystem?: MarkSheetRecord['passingSystem'];
}): MarkSheetComponentMeta[] {
  if (meta.components && meta.components.length > 0) {
    return meta.components;
  }
  const separate = meta.passingSystem === 'separate';
  const list: MarkSheetComponentMeta[] = [];
  if (meta.writtenMax > 0) {
    list.push({
      key: 'written',
      label: 'লিখিত',
      fullMarks: meta.writtenMax,
      passMarks: Math.round(meta.writtenMax * 0.33),
      separatePass: separate,
    });
  }
  if (meta.mcqMax > 0) {
    list.push({
      key: 'mcq',
      label: 'MCQ',
      fullMarks: meta.mcqMax,
      passMarks: Math.round(meta.mcqMax * 0.33),
      separatePass: separate,
    });
  }
  if (meta.practicalMax > 0) {
    list.push({
      key: 'practical',
      label: 'ব্যবহারিক',
      fullMarks: meta.practicalMax,
      passMarks: Math.round(meta.practicalMax * 0.33),
      separatePass: separate,
    });
  }
  if (list.length === 0) {
    const full = meta.writtenMax || meta.mcqMax || meta.practicalMax || 100;
    list.push({
      key: 'written',
      label: 'লিখিত',
      fullMarks: full,
      passMarks: meta.passMarks ?? Math.round(full * 0.33),
      separatePass: false,
    });
  }
  return list;
}

export function getScoreValue(row: StudentMarkRow, key: string): number {
  if (key === 'written' || key === 'cq') return Number(row.written) || 0;
  if (key === 'mcq') return Number(row.mcq) || 0;
  if (key === 'practical') return Number(row.practical) || 0;
  return Number(row.customScores?.[key]) || 0;
}

export function isRowEntered(row: StudentMarkRow, components?: MarkSheetComponentMeta[]): boolean {
  if (row.absent) return true;
  if (components && components.length > 0) {
    return components.some((c) => getScoreValue(row, c.key) > 0);
  }
  const customSum = row.customScores
    ? Object.values(row.customScores).reduce((acc, v) => acc + (Number(v) || 0), 0)
    : 0;
  return (
    (Number(row.written) || 0) > 0 ||
    (Number(row.mcq) || 0) > 0 ||
    (Number(row.practical) || 0) > 0 ||
    customSum > 0
  );
}

export function getRowTotal(row: StudentMarkRow, components?: MarkSheetComponentMeta[]): number {
  if (row.absent) return 0;
  if (components && components.length > 0) {
    return components.reduce((acc, c) => acc + getScoreValue(row, c.key), 0);
  }
  const customSum = row.customScores
    ? Object.values(row.customScores).reduce((acc, v) => acc + (Number(v) || 0), 0)
    : 0;
  return (
    (Number(row.written) || 0) +
    (Number(row.mcq) || 0) +
    (Number(row.practical) || 0) +
    customSum
  );
}

export interface EvaluatedMarkRow {
  total: number;
  passed: boolean;
  reason: string;
  grade: GradeResult;
}

export function evaluateMarkRow(
  row: StudentMarkRow,
  components: MarkSheetComponentMeta[],
  fullMarks: number,
  passMarks: number,
  passingSystem?: MarkSheetRecord['passingSystem']
): EvaluatedMarkRow {
  if (row.absent) {
    return {
      total: 0,
      passed: false,
      reason: 'অনুপস্থিত',
      grade: { percentage: 0, letter: 'F', gpa: 0, passed: false },
    };
  }
  const total = getRowTotal(row, components);
  const rawGrade = calculateSubjectGrade(total, fullMarks);

  if (passingSystem !== 'combined') {
    const failedComp = components.find(
      (c) => c.separatePass && getScoreValue(row, c.key) < c.passMarks
    );
    if (failedComp) {
      return {
        total,
        passed: false,
        reason: `${failedComp.label}-এ ফেল`,
        grade: { ...rawGrade, letter: 'F', gpa: 0, passed: false },
      };
    }
  }

  const passed = total >= passMarks;
  return {
    total,
    passed,
    reason: passed ? 'পাস' : 'মোট নম্বরে ফেল',
    grade: passed ? { ...rawGrade, passed: true } : { ...rawGrade, letter: 'F', gpa: 0, passed: false },
  };
}

function findAssignedTeacherName(
  teachers: TeacherRecord[],
  className: string,
  section: string,
  subject: string,
  fallback?: string
): string {
  if (fallback && fallback.trim()) return fallback.trim();
  const matched = teachers.find((t) =>
    t.assignments.some(
      (a) =>
        a.className.trim() === className.trim() &&
        a.section.trim() === section.trim() &&
        a.subject.trim() === subject.trim()
    )
  );
  return matched?.name ?? '';
}

function getComponentsFromSubjectExamConfig(sub: SubjectExamConfig): {
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  components: MarkSheetComponentMeta[];
} {
  const writtenMax =
    sub.pattern === 'written_only'
      ? sub.written.fullMarks
      : sub.cq.enabled
        ? sub.cq.fullMarks
        : 0;
  const mcqMax = sub.mcq.enabled ? sub.mcq.fullMarks : 0;
  const practicalMax = sub.practical.enabled ? sub.practical.fullMarks : 0;
  const components = getActiveComponents(sub);
  return { writtenMax, mcqMax, practicalMax, components };
}

function buildEntryRecord(params: {
  exam: ExamRecord;
  className: string;
  section: string;
  subject: string;
  subjectCode?: string;
  teacherFallback?: string;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  passingSystem?: MarkSheetRecord['passingSystem'];
  pattern?: MarkSheetRecord['pattern'];
  components?: MarkSheetComponentMeta[];
  existingSheet?: MarkSheetRecord;
  students: StudentRecord[];
  teachers: TeacherRecord[];
}): MarksOverviewEntry {
  const {
    exam,
    className,
    section,
    subject,
    subjectCode,
    teacherFallback,
    existingSheet,
    students,
    teachers,
  } = params;

  const roster = students.filter(
    (s) => s.className === className && s.section === section && s.status !== 'Transferred'
  );
  const rosterIds = new Set(roster.map((s) => s.studentId));

  const fullMarks = existingSheet?.fullMarks ?? params.fullMarks;
  const passMarks = existingSheet?.passMarks ?? params.passMarks;
  const writtenMax = existingSheet?.writtenMax ?? params.writtenMax;
  const mcqMax = existingSheet?.mcqMax ?? params.mcqMax;
  const practicalMax = existingSheet?.practicalMax ?? params.practicalMax;
  const passingSystem = existingSheet?.passingSystem ?? params.passingSystem;
  const pattern = existingSheet?.pattern ?? params.pattern;
  const components = resolveMarkSheetComponents({
    components: existingSheet?.components ?? params.components,
    writtenMax,
    mcqMax,
    practicalMax,
    passMarks,
    passingSystem,
  });

  const teacherNameResolved =
    existingSheet?.teacherName?.trim() ||
    findAssignedTeacherName(teachers, className, section, subject, teacherFallback);

  let enteredCount = 0;
  if (existingSheet) {
    const isFinalized =
      existingSheet.status === 'Submitted' || existingSheet.status === 'Verified';
    const matchingRows = existingSheet.rows.filter(
      (r) => rosterIds.size === 0 || rosterIds.has(r.studentId)
    );
    enteredCount = matchingRows.filter((r) => isFinalized || isRowEntered(r, components)).length;
  }

  const totalStudents = roster.length || (existingSheet?.rows.length ?? 0);
  const clampedEntered = Math.min(totalStudents, enteredCount);
  const remainingCount = Math.max(0, totalStudents - clampedEntered);
  const progressPercent =
    totalStudents > 0 ? Math.round((clampedEntered / totalStudents) * 100) : 0;

  let completionState: CompletionState = 'NotStarted';
  if (existingSheet?.status === 'Returned') {
    completionState = 'Returned';
  } else if (
    existingSheet &&
    (existingSheet.status === 'Submitted' || existingSheet.status === 'Verified') &&
    remainingCount === 0
  ) {
    completionState = 'Complete';
  } else if (existingSheet && (clampedEntered > 0 || existingSheet.status === 'Submitted' || existingSheet.status === 'Verified')) {
    completionState = 'Partial';
  } else {
    completionState = 'NotStarted';
  }

  const key = `${exam.id}::${className}::${section}::${subject}`;
  const sheetId =
    existingSheet?.id ??
    `mk-${exam.id}-${sanitizeRtdbKey(className)}-${sanitizeRtdbKey(section)}-${sanitizeRtdbKey(subjectCode || subject)}`;

  return {
    key,
    sheetId,
    examId: exam.id,
    examName: exam.name,
    examType: exam.type,
    className,
    section,
    subject,
    teacherName: teacherNameResolved || 'নির্ধারিত নয়',
    teacherAssigned: Boolean(teacherNameResolved),
    fullMarks,
    passMarks,
    writtenMax,
    mcqMax,
    practicalMax,
    passingSystem,
    pattern,
    components,
    totalStudents,
    enteredCount: clampedEntered,
    remainingCount,
    progressPercent,
    markStatus: existingSheet?.status ?? 'NotStarted',
    completionState,
    updatedAt: existingSheet?.updatedAt ?? '—',
    returnNote: existingSheet?.returnNote,
    existingSheet,
  };
}

export function buildMarksOverviewEntries(params: {
  exams: ExamRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  markSheets: MarkSheetRecord[];
  examIdFilter?: string;
  classFilter?: string;
  sectionFilter?: string;
}): MarksOverviewEntry[] {
  const {
    exams,
    teachers,
    students,
    markSheets,
    examIdFilter = 'সকল',
    classFilter = 'সকল',
    sectionFilter = 'সকল',
  } = params;

  const entries = new Map<string, MarksOverviewEntry>();
  const targetExams =
    examIdFilter === 'সকল' ? exams : exams.filter((e) => e.id === examIdFilter);

  for (const exam of targetExams) {
    const sheetsByKey = new Map<string, MarkSheetRecord>();
    for (const ms of markSheets) {
      if (ms.examId === exam.id) {
        sheetsByKey.set(`${exam.id}::${ms.className}::${ms.section}::${ms.subject}`, ms);
      }
    }

    // 1) Configured exam slots (respecting sectionName so sections never mix subjects)
    if (exam.classConfigs && exam.classConfigs.length > 0) {
      for (const cc of exam.classConfigs) {
        const sections = cc.sectionName
          ? [cc.sectionName]
          : cc.sections.length > 0
            ? cc.sections
            : [];
        for (const section of sections) {
          for (const sub of cc.subjects) {
            const key = `${exam.id}::${cc.className}::${section}::${sub.subjectName}`;
            const { writtenMax, mcqMax, practicalMax, components } =
              getComponentsFromSubjectExamConfig(sub);
            entries.set(
              key,
              buildEntryRecord({
                exam,
                className: cc.className,
                section,
                subject: sub.subjectName,
                subjectCode: sub.subjectCode,
                teacherFallback: sub.assignedTeacher,
                fullMarks: sub.totalFullMarks,
                passMarks: sub.totalPassMarks,
                writtenMax,
                mcqMax,
                practicalMax,
                passingSystem: sub.passingSystem,
                pattern: sub.pattern,
                components,
                existingSheet: sheetsByKey.get(key),
                students,
                teachers,
              })
            );
          }
        }
      }
    } else if (exam.className && exam.sections.length > 0 && exam.subjects.length > 0) {
      // 2) Legacy exam without classConfigs
      for (const section of exam.sections) {
        for (const subject of exam.subjects) {
          const key = `${exam.id}::${exam.className}::${section}::${subject}`;
          entries.set(
            key,
            buildEntryRecord({
              exam,
              className: exam.className,
              section,
              subject,
              fullMarks: 100,
              passMarks: 33,
              writtenMax: 70,
              mcqMax: 30,
              practicalMax: 0,
              passingSystem: 'separate',
              existingSheet: sheetsByKey.get(key),
              students,
              teachers,
            })
          );
        }
      }
    }

    // 3) Any extra saved mark sheets not already covered by exam config
    for (const [key, sheet] of sheetsByKey.entries()) {
      if (entries.has(key)) continue;
      entries.set(
        key,
        buildEntryRecord({
          exam,
          className: sheet.className,
          section: sheet.section,
          subject: sheet.subject,
          fullMarks: sheet.fullMarks,
          passMarks: sheet.passMarks,
          writtenMax: sheet.writtenMax,
          mcqMax: sheet.mcqMax,
          practicalMax: sheet.practicalMax,
          passingSystem: sheet.passingSystem,
          pattern: sheet.pattern,
          components: sheet.components,
          existingSheet: sheet,
          students,
          teachers,
        })
      );
    }
  }

  return Array.from(entries.values())
    .filter((entry) => {
      if (classFilter !== 'সকল' && entry.className !== classFilter) return false;
      if (sectionFilter !== 'সকল' && entry.section !== sectionFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.examName !== b.examName) return a.examName.localeCompare(b.examName, 'bn');
      if (a.className !== b.className) return a.className.localeCompare(b.className, 'bn');
      if (a.section !== b.section) return a.section.localeCompare(b.section, 'bn');
      return a.subject.localeCompare(b.subject, 'bn');
    });
}

export function summarizeTeacherProgress(entries: MarksOverviewEntry[]): TeacherMarksSummary[] {
  const map = new Map<string, TeacherMarksSummary & { _weightedSum: number }>();
  for (const entry of entries) {
    const key = entry.teacherName || 'নির্ধারিত নয়';
    const current = map.get(key) ?? {
      teacherName: key,
      totalSubjects: 0,
      completedSubjects: 0,
      partialSubjects: 0,
      notStartedSubjects: 0,
      returnedSubjects: 0,
      totalStudents: 0,
      enteredStudents: 0,
      remainingStudents: 0,
      progressPercent: 0,
      _weightedSum: 0,
    };
    current.totalSubjects += 1;
    if (entry.completionState === 'Complete') {
      current.completedSubjects += 1;
      current._weightedSum += 100;
    } else if (entry.completionState === 'Partial') {
      current.partialSubjects += 1;
      current._weightedSum += entry.totalStudents > 0 ? Math.min(90, entry.progressPercent) : 50;
    } else if (entry.completionState === 'Returned') {
      current.returnedSubjects += 1;
    } else {
      current.notStartedSubjects += 1;
    }

    current.totalStudents += entry.totalStudents;
    current.enteredStudents += entry.enteredCount;
    current.remainingStudents += entry.remainingCount;
    map.set(key, current);
  }

  return Array.from(map.values())
    .map(({ _weightedSum, ...item }) => ({
      ...item,
      progressPercent:
        item.totalSubjects > 0 ? Math.round(_weightedSum / item.totalSubjects) : 0,
    }))
    .sort((a, b) => b.totalSubjects - a.totalSubjects || a.teacherName.localeCompare(b.teacherName, 'bn'));
}

export function getSubjectsForManualEntry(
  classes: ClassRecord[],
  exam: ExamRecord | undefined,
  className: string,
  section: string
): string[] {
  const names = new Set<string>();
  for (const sub of getSubjectsForClassAndSection(classes, className, section)) {
    names.add(sub.name);
  }
  if (exam?.classConfigs) {
    for (const cc of exam.classConfigs) {
      if (cc.className !== className) continue;
      const matchesSection = cc.sectionName
        ? cc.sectionName === section
        : !section || cc.sections.includes(section);
      if (!matchesSection) continue;
      for (const sub of cc.subjects) {
        names.add(sub.subjectName);
      }
    }
  } else if (exam && exam.className === className) {
    const matchesSection = !section || exam.sections.includes(section);
    if (matchesSection) {
      for (const subName of exam.subjects) {
        names.add(subName);
      }
    }
  }
  return Array.from(names);
}

export interface ManualEntrySpec {
  sheetId: string;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  passingSystem: MarkSheetRecord['passingSystem'];
  pattern?: MarkSheetRecord['pattern'];
  components: MarkSheetComponentMeta[];
  suggestedTeacherName: string;
  existingSheet?: MarkSheetRecord;
}

export function resolveManualEntrySpec(params: {
  exam: ExamRecord;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  className: string;
  section: string;
  subjectName: string;
  markSheets: MarkSheetRecord[];
}): ManualEntrySpec {
  const { exam, classes, teachers, className, section, subjectName, markSheets } = params;
  const existingSheet = markSheets.find(
    (ms) =>
      ms.examId === exam.id &&
      ms.className === className &&
      ms.section === section &&
      ms.subject === subjectName
  );

  // Match exam config first
  let matchedConfig: SubjectExamConfig | undefined;
  if (exam.classConfigs) {
    for (const cc of exam.classConfigs) {
      if (cc.className !== className) continue;
      const secMatch = cc.sectionName
        ? cc.sectionName === section
        : cc.sections.includes(section);
      if (!secMatch) continue;
      const found = cc.subjects.find((s) => s.subjectName === subjectName);
      if (found) {
        matchedConfig = found;
        break;
      }
    }
  }

  // Match class subject definition as secondary fallback
  const clsSub = classes
    .find((c) => c.name === className)
    ?.subjects.find((s) => s.name === subjectName);

  const defaultFull = clsSub?.fullMarks && clsSub.fullMarks > 0 ? clsSub.fullMarks : 100;
  const defaultPass = clsSub?.passMarks && clsSub.passMarks > 0 ? clsSub.passMarks : 33;
  const defaultWritten = clsSub?.writtenMax && clsSub.writtenMax > 0 ? clsSub.writtenMax : 70;
  const defaultMcq = clsSub?.mcqMax && clsSub.mcqMax >= 0 ? clsSub.mcqMax : 30;
  const defaultPractical = clsSub?.practicalMax ?? 0;

  let fullMarks = defaultFull;
  let passMarks = defaultPass;
  let writtenMax = defaultWritten;
  let mcqMax = defaultMcq;
  let practicalMax = defaultPractical;
  let passingSystem: MarkSheetRecord['passingSystem'] = 'separate';
  let pattern: MarkSheetRecord['pattern'] | undefined;
  let components: MarkSheetComponentMeta[] = [];

  if (existingSheet) {
    fullMarks = existingSheet.fullMarks;
    passMarks = existingSheet.passMarks;
    writtenMax = existingSheet.writtenMax;
    mcqMax = existingSheet.mcqMax;
    practicalMax = existingSheet.practicalMax;
    passingSystem = existingSheet.passingSystem ?? 'separate';
    pattern = existingSheet.pattern;
    components = resolveMarkSheetComponents({
      components: existingSheet.components,
      writtenMax,
      mcqMax,
      practicalMax,
      passMarks,
      passingSystem,
    });
  } else if (matchedConfig) {
    const compData = getComponentsFromSubjectExamConfig(matchedConfig);
    fullMarks = matchedConfig.totalFullMarks;
    passMarks = matchedConfig.totalPassMarks;
    writtenMax = compData.writtenMax;
    mcqMax = compData.mcqMax;
    practicalMax = compData.practicalMax;
    passingSystem = matchedConfig.passingSystem;
    pattern = matchedConfig.pattern;
    components = resolveMarkSheetComponents({
      components: compData.components,
      writtenMax,
      mcqMax,
      practicalMax,
      passMarks,
      passingSystem,
    });
  } else {
    components = resolveMarkSheetComponents({
      writtenMax,
      mcqMax,
      practicalMax,
      passMarks,
      passingSystem,
    });
  }

  const suggestedTeacherName =
    existingSheet?.teacherName?.trim() ||
    findAssignedTeacherName(teachers, className, section, subjectName, matchedConfig?.assignedTeacher);

  const sheetId =
    existingSheet?.id ??
    `mk-${exam.id}-${sanitizeRtdbKey(className)}-${sanitizeRtdbKey(section)}-${sanitizeRtdbKey(matchedConfig?.subjectCode || clsSub?.code || subjectName)}`;

  return {
    sheetId,
    fullMarks,
    passMarks,
    writtenMax,
    mcqMax,
    practicalMax,
    passingSystem,
    pattern,
    components,
    suggestedTeacherName,
    existingSheet,
  };
}
