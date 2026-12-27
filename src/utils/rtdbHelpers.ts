import type {
  AcademicSessionRecord,
  AssignmentRecord,
  AuditLogRecord,
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  NoticeRecord,
  PromotionBatchRecord,
  ResultCalculationConfig,
  ResultTableTemplate,
  SchoolSettings,
  StudentAttendanceRecord,
  StudentFeeRecord,
  StudentMarkRow,
  StudentRecord,
  TeacherAttendanceRecord,
  TeacherRecord,
  TeacherSalaryRecord,
} from '../data/portalTypes';
import type { SubjectMark } from './academic';
import { getActiveComponents } from './examConfig';

export function sanitizeRtdbKey(raw: string): string {
  const cleaned = raw.trim().replace(/[.#$[\]/\s]+/g, '_');
  return cleaned || 'default_institution';
}

/**
 * Recursively strips `undefined` properties because Firebase Realtime Database throws
 * if any object property holds `undefined`.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = stripUndefinedDeep(val);
      }
    }
    return result as T;
  }
  return value;
}

function toArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw.filter((item): item is T => item !== null && item !== undefined);
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, T>).filter(
      (item): item is T => item !== null && item !== undefined
    );
  }
  return [];
}

export function normalizeClassRecord(raw: Partial<ClassRecord>): ClassRecord {
  type SubjectItemType = ClassRecord['subjects'][number];
  return {
    id: raw.id || `cls-${Date.now()}`,
    name: raw.name || '',
    code: raw.code || '',
    level: raw.level || 'মাধ্যমিক',
    sections: toArray(raw.sections),
    subjects: toArray<SubjectItemType>(raw.subjects).map((sub) =>
      sub.sections ? { ...sub, sections: toArray<string>(sub.sections) } : sub
    ),
    academicYear: raw.academicYear,
  };
}

export function normalizeTeacherRecord(raw: Partial<TeacherRecord>): TeacherRecord {
  return {
    id: raw.id || `tch-${Date.now()}`,
    uid: raw.uid,
    teacherId: raw.teacherId || raw.id || '',
    name: raw.name || '',
    designation: raw.designation || 'সহকারী শিক্ষক',
    department: raw.department || 'সাধারণ',
    qualification: raw.qualification || '',
    phone: raw.phone || '',
    email: raw.email || '',
    photoUrl: raw.photoUrl || undefined,
    assignments: toArray(raw.assignments),
    academicYear: raw.academicYear,
  };
}

export function normalizeStudentRecord(raw: Partial<StudentRecord>): StudentRecord {
  return {
    id: raw.id || `std-${Date.now()}`,
    uid: raw.uid,
    email: raw.email,
    studentId: raw.studentId || raw.id || '',
    registrationNo: raw.registrationNo,
    name: raw.name || '',
    roll: Number(raw.roll) || 0,
    className: raw.className || '',
    section: raw.section || 'ক',
    group: raw.group || 'সাধারণ',
    session: raw.session || '২০২৬',
    academicYear: raw.academicYear,
    dob: raw.dob || '',
    gender: raw.gender || 'ছাত্র',
    fatherName: raw.fatherName || '',
    motherName: raw.motherName || '',
    guardianName: raw.guardianName || '',
    guardianPhone: raw.guardianPhone || '',
    address: raw.address || '',
    previousSchool: raw.previousSchool || '',
    status: raw.status || 'Active',
    fourthSubject: raw.fourthSubject || '',
    photoUrl: raw.photoUrl || undefined,
    attendanceRate: typeof raw.attendanceRate === 'number' ? raw.attendanceRate : 100,
    academicHistory: toArray(raw.academicHistory),
  };
}

export function normalizeExamRecord(raw: Partial<ExamRecord>): ExamRecord {
  type ClassConfigItem = NonNullable<ExamRecord['classConfigs']>[number];
  type SubjectConfigItem = ClassConfigItem['subjects'][number];
  type CustomComponentItem = SubjectConfigItem['customComponents'][number];
  const classConfigs = toArray<ClassConfigItem>(raw.classConfigs).map((cc) => ({
    ...cc,
    sections: toArray<string>(cc.sections),
    subjects: toArray<SubjectConfigItem>(cc.subjects).map((sub) => ({
      ...sub,
      customComponents: toArray<CustomComponentItem>(sub.customComponents),
    })),
  }));

  return {
    id: raw.id || `exm-${Date.now()}`,
    examCode: raw.examCode,
    name: raw.name || '',
    type: raw.type || 'অর্ধবার্ষিক',
    academicYear: raw.academicYear,
    session: raw.session || '২০২৬',
    className: raw.className || '',
    sections: toArray<string>(raw.sections),
    subjects: toArray<string>(raw.subjects),
    startDate: raw.startDate || '',
    endDate: raw.endDate,
    expectedResultDate: raw.expectedResultDate,
    duration: raw.duration || '',
    examCenter: raw.examCenter,
    instructions: raw.instructions || '',
    examStatus: raw.examStatus,
    admitPublished: Boolean(raw.admitPublished),
    admitVersion: raw.admitVersion,
    admitGeneratedAt: raw.admitGeneratedAt,
    resultStatus: raw.resultStatus || 'Draft',
    publishedAt: raw.publishedAt,
    routine: toArray(raw.routine),
    classConfigs: classConfigs.length > 0 ? classConfigs : undefined,
    configHistory: toArray(raw.configHistory),
  };
}

export function normalizeMarkSheetRecord(raw: Partial<MarkSheetRecord>): MarkSheetRecord {
  return {
    id: raw.id || `mk-${Date.now()}`,
    examId: raw.examId || '',
    className: raw.className || '',
    section: raw.section || '',
    subject: raw.subject || '',
    teacherName: raw.teacherName || '',
    teacherUid: raw.teacherUid,
    fullMarks: Number(raw.fullMarks) || 100,
    passMarks: Number(raw.passMarks) || 33,
    writtenMax: Number(raw.writtenMax) || 0,
    mcqMax: Number(raw.mcqMax) || 0,
    practicalMax: Number(raw.practicalMax) || 0,
    passingSystem: raw.passingSystem,
    pattern: raw.pattern,
    components: toArray(raw.components),
    status: raw.status || 'Draft',
    updatedAt: raw.updatedAt || '',
    returnNote: raw.returnNote,
    rows: toArray<StudentMarkRow>(raw.rows).map((r) => ({
      ...r,
      written: Number(r.written) || 0,
      mcq: Number(r.mcq) || 0,
      practical: Number(r.practical) || 0,
      customScores: r.customScores && typeof r.customScores === 'object' ? r.customScores : {},
      absent: Boolean(r.absent),
    })),
    history: toArray(raw.history),
    academicYear: raw.academicYear,
  };
}

export function normalizeAssignmentRecord(raw: Partial<AssignmentRecord>): AssignmentRecord {
  return {
    id: raw.id || `asg-${Date.now()}`,
    title: raw.title || '',
    instructions: raw.instructions || '',
    className: raw.className || '',
    section: raw.section || '',
    subject: raw.subject || '',
    teacherName: raw.teacherName || '',
    teacherUid: raw.teacherUid,
    assignedAt: raw.assignedAt || '',
    dueDate: raw.dueDate || '',
    maxMarks: Number(raw.maxMarks) || 20,
    attachment: raw.attachment,
    status: raw.status || 'Published',
    submissions: toArray(raw.submissions),
    academicYear: raw.academicYear,
  };
}

export function normalizeResultCalculationConfig(
  raw: Partial<ResultCalculationConfig>
): ResultCalculationConfig {
  return {
    id: raw.id || `rc-${Date.now()}`,
    name: raw.name || '',
    academicYear: raw.academicYear || '২০২৬',
    className: raw.className || 'নবম',
    section: raw.section || 'সকল',
    description: raw.description || '',
    appliedExamId: raw.appliedExamId,
    examMode: raw.examMode || 'weighted',
    examWeights: toArray(raw.examWeights),
    subjectCombinations: toArray<ResultCalculationConfig['subjectCombinations'][number]>(
      raw.subjectCombinations
    ).map((c) => ({ ...c, papers: toArray(c.papers) })),
    subjectRules: toArray(raw.subjectRules),
    gradingScale: toArray(raw.gradingScale),
    fourthSubjectEnabled: raw.fourthSubjectEnabled ?? true,
    fourthSubjectThreshold:
      typeof raw.fourthSubjectThreshold === 'number' ? raw.fourthSubjectThreshold : 2.0,
    fourthSubjectMode: raw.fourthSubjectMode || 'bonus',
    failIfAnyCompulsoryFails: raw.failIfAnyCompulsoryFails ?? true,
    maxGpa: typeof raw.maxGpa === 'number' ? raw.maxGpa : 5.0,
    updatedAt: raw.updatedAt || '',
    isActive: raw.isActive ?? true,
  };
}

export function normalizeResultTableTemplate(
  raw: Partial<ResultTableTemplate>
): ResultTableTemplate {
  const normalizeRow = (
    r: ResultTableTemplate['groups'][number]['rows'][number]
  ): ResultTableTemplate['groups'][number]['rows'][number] => ({
    ...r,
    memberRows: Array.isArray(r.memberRows)
      ? r.memberRows.map((m) => ({ ...m }))
      : r.memberRows
        ? toArray<ResultTableTemplate['groups'][number]['rows'][number]>(r.memberRows)
        : undefined,
  });

  return {
    id: raw.id || `rtbl-${Date.now()}`,
    name: raw.name || 'রেজাল্ট টেবিল',
    className: raw.className || '',
    section: raw.section || 'ক',
    academicYear: raw.academicYear || '২০২৬',
    description: raw.description || '',
    groups: toArray<ResultTableTemplate['groups'][number]>(raw.groups).map((g) => ({
      ...g,
      collapsed: Boolean(g.collapsed),
      columns: toArray<ResultTableTemplate['groups'][number]['columns'][number]>(g.columns),
      rows: toArray<ResultTableTemplate['groups'][number]['rows'][number]>(g.rows).map(normalizeRow),
      subgroups: toArray<ResultTableTemplate['groups'][number]['subgroups'][number]>(g.subgroups).map((sg) => ({
        ...sg,
        collapsed: Boolean(sg.collapsed),
        rows: toArray<ResultTableTemplate['groups'][number]['rows'][number]>(sg.rows).map(normalizeRow),
      })),
      sourceGroupIds: Array.isArray(g.sourceGroupIds) ? g.sourceGroupIds : undefined,
    })),
    calculationRules: raw.calculationRules
      ? {
          ...raw.calculationRules,
          gradeScale: toArray(raw.calculationRules.gradeScale),
        }
      : undefined,
    status: raw.status || 'Draft',
    updatedAt: raw.updatedAt || '',
    publishedAt: raw.publishedAt || undefined,
    publishedBy: raw.publishedBy || undefined,
    submissionNote: raw.submissionNote || undefined,
  };
}

export function normalizeAcademicSessionRecord(
  raw: Partial<AcademicSessionRecord>
): AcademicSessionRecord {
  return {
    id: raw.id || `sess-${Date.now()}`,
    year: raw.year || '২০২৬',
    label: raw.label || 'জানুয়ারি – ডিসেম্বর',
    startDate: raw.startDate,
    endDate: raw.endDate,
    isDefault: Boolean(raw.isDefault),
    createdAt: raw.createdAt || '',
    createdBy: raw.createdBy,
  };
}

export function normalizeStudentAttendanceRecord(
  raw: Partial<StudentAttendanceRecord>
): StudentAttendanceRecord {
  return {
    id: raw.id || `satt-${Date.now()}`,
    date: raw.date || '',
    academicYear: raw.academicYear || '২০২৬',
    className: raw.className || '',
    section: raw.section || '',
    records: raw.records && typeof raw.records === 'object' ? raw.records : {},
    markedByName: raw.markedByName || '',
    markedByUid: raw.markedByUid,
    markedByRole: raw.markedByRole || 'principal',
    note: raw.note,
    updatedAt: raw.updatedAt || '',
  };
}

export function normalizeTeacherAttendanceRecord(
  raw: Partial<TeacherAttendanceRecord>
): TeacherAttendanceRecord {
  return {
    id: raw.id || `tatt-${Date.now()}`,
    date: raw.date || '',
    academicYear: raw.academicYear || '২০২৬',
    records: raw.records && typeof raw.records === 'object' ? raw.records : {},
    markedByName: raw.markedByName || '',
    markedByUid: raw.markedByUid,
    note: raw.note,
    updatedAt: raw.updatedAt || '',
  };
}

export function normalizeStudentFeeRecord(raw: Partial<StudentFeeRecord>): StudentFeeRecord {
  const dueAmount = Number(raw.dueAmount) || 0;
  const paidAmount = Number(raw.paidAmount) || 0;
  return {
    id: raw.id || `sfee-${Date.now()}`,
    studentId: raw.studentId || '',
    studentRecordId: raw.studentRecordId || '',
    studentName: raw.studentName || '',
    className: raw.className || '',
    section: raw.section || '',
    roll: Number(raw.roll) || 0,
    academicYear: raw.academicYear || '২০২৬',
    month: Number(raw.month) || 1,
    year: Number(raw.year) || new Date().getFullYear(),
    monthLabel: raw.monthLabel || '',
    feeType: raw.feeType || 'মাসিক বেতন',
    dueAmount,
    paidAmount,
    remainingAmount:
      typeof raw.remainingAmount === 'number'
        ? raw.remainingAmount
        : Math.max(0, dueAmount - paidAmount),
    status: raw.status || 'Unpaid',
    dueDate: raw.dueDate || '',
    lastPaymentDate: raw.lastPaymentDate,
    installments: toArray(raw.installments),
    updatedAt: raw.updatedAt || '',
  };
}

export function normalizeTeacherSalaryRecord(
  raw: Partial<TeacherSalaryRecord>
): TeacherSalaryRecord {
  const salaryAmount = Number(raw.salaryAmount) || 0;
  const paidAmount = Number(raw.paidAmount) || 0;
  return {
    id: raw.id || `tsal-${Date.now()}`,
    teacherId: raw.teacherId || '',
    teacherRecordId: raw.teacherRecordId || '',
    teacherName: raw.teacherName || '',
    designation: raw.designation || '',
    department: raw.department || '',
    academicYear: raw.academicYear || '২০২৬',
    month: Number(raw.month) || 1,
    year: Number(raw.year) || new Date().getFullYear(),
    monthLabel: raw.monthLabel || '',
    salaryAmount,
    paidAmount,
    remainingAmount:
      typeof raw.remainingAmount === 'number'
        ? raw.remainingAmount
        : Math.max(0, salaryAmount - paidAmount),
    status: raw.status || 'Unpaid',
    dueDate: raw.dueDate || '',
    lastPaymentDate: raw.lastPaymentDate,
    installments: toArray(raw.installments),
    updatedAt: raw.updatedAt || '',
  };
}

export function normalizePromotionBatchRecord(
  raw: Partial<PromotionBatchRecord>
): PromotionBatchRecord {
  return {
    id: raw.id || `promo-${Date.now()}`,
    sourceYear: raw.sourceYear || '',
    targetYear: raw.targetYear || '',
    sourceClass: raw.sourceClass || '',
    targetClass: raw.targetClass || '',
    promotedCount: Number(raw.promotedCount) || 0,
    retainedCount: Number(raw.retainedCount) || 0,
    excludedCount: Number(raw.excludedCount) || 0,
    studentRecordIds: toArray(raw.studentRecordIds),
    promotedStudentIds: toArray(raw.promotedStudentIds),
    executedAt: raw.executedAt || '',
    executedBy: raw.executedBy || '',
    note: raw.note,
  };
}

export interface NormalizedInstitutionWorkspace {
  academicSessions: AcademicSessionRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  exams: ExamRecord[];
  markSheets: MarkSheetRecord[];
  assignments: AssignmentRecord[];
  notices: NoticeRecord[];
  auditLogs: AuditLogRecord[];
  resultConfigs: ResultCalculationConfig[];
  resultTables: ResultTableTemplate[];
  studentAttendance: StudentAttendanceRecord[];
  teacherAttendance: TeacherAttendanceRecord[];
  studentFees: StudentFeeRecord[];
  teacherSalaries: TeacherSalaryRecord[];
  promotionBatches: PromotionBatchRecord[];
  settings: SchoolSettings;
}

export function normalizeWorkspaceSnapshot(
  raw: Record<string, unknown> | null,
  fallbackSettings: SchoolSettings
): NormalizedInstitutionWorkspace {
  const obj = raw ?? {};
  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Partial<SchoolSettings>)
      : {};
  return {
    academicSessions: toArray<Partial<AcademicSessionRecord>>(obj.academicSessions).map(
      normalizeAcademicSessionRecord
    ),
    classes: toArray<Partial<ClassRecord>>(obj.classes).map(normalizeClassRecord),
    teachers: toArray<Partial<TeacherRecord>>(obj.teachers).map(normalizeTeacherRecord),
    students: toArray<Partial<StudentRecord>>(obj.students).map(normalizeStudentRecord),
    exams: toArray<Partial<ExamRecord>>(obj.exams).map(normalizeExamRecord),
    markSheets: toArray<Partial<MarkSheetRecord>>(obj.markSheets).map(normalizeMarkSheetRecord),
    assignments: toArray<Partial<AssignmentRecord>>(obj.assignments).map(normalizeAssignmentRecord),
    notices: toArray<NoticeRecord>(obj.notices),
    auditLogs: toArray<AuditLogRecord>(obj.auditLogs),
    resultConfigs: toArray<Partial<ResultCalculationConfig>>(obj.resultConfigs).map(
      normalizeResultCalculationConfig
    ),
    resultTables: toArray<Partial<ResultTableTemplate>>(obj.resultTables).map(
      normalizeResultTableTemplate
    ),
    studentAttendance: toArray<Partial<StudentAttendanceRecord>>(obj.studentAttendance).map(
      normalizeStudentAttendanceRecord
    ),
    teacherAttendance: toArray<Partial<TeacherAttendanceRecord>>(obj.teacherAttendance).map(
      normalizeTeacherAttendanceRecord
    ),
    studentFees: toArray<Partial<StudentFeeRecord>>(obj.studentFees).map(
      normalizeStudentFeeRecord
    ),
    teacherSalaries: toArray<Partial<TeacherSalaryRecord>>(obj.teacherSalaries).map(
      normalizeTeacherSalaryRecord
    ),
    promotionBatches: toArray<Partial<PromotionBatchRecord>>(obj.promotionBatches).map(
      normalizePromotionBatchRecord
    ),
    settings: {
      ...fallbackSettings,
      ...rawSettings,
      optionalSubjectsByClass:
        rawSettings.optionalSubjectsByClass &&
        typeof rawSettings.optionalSubjectsByClass === 'object'
          ? rawSettings.optionalSubjectsByClass
          : fallbackSettings.optionalSubjectsByClass,
    },
  };
}

export function resolveActiveTeacher(
  teachers: TeacherRecord[],
  identity: { uid?: string; email?: string; name?: string } | null
): TeacherRecord | null {
  if (!teachers.length || !identity) return null;
  const emailLower = (identity.email || '').trim().toLowerCase();
  const byUid = identity.uid ? teachers.find((t) => t.uid === identity.uid) : undefined;
  if (byUid) return byUid;
  const byEmail = emailLower
    ? teachers.find((t) => t.email.trim().toLowerCase() === emailLower)
    : undefined;
  if (byEmail) return byEmail;
  const byName = identity.name
    ? teachers.find((t) => t.name.trim() === identity.name?.trim())
    : undefined;
  return byName ?? null;
}

export function resolveActiveStudent(
  students: StudentRecord[],
  identity: { uid?: string; email?: string; name?: string } | null
): StudentRecord | null {
  if (!students.length || !identity) return null;
  const emailLower = (identity.email || '').trim().toLowerCase();
  const byUid = identity.uid ? students.find((s) => s.uid === identity.uid) : undefined;
  if (byUid) return byUid;
  const byEmail = emailLower
    ? students.find((s) => (s.email || '').trim().toLowerCase() === emailLower)
    : undefined;
  if (byEmail) return byEmail;
  const byName = identity.name
    ? students.find((s) => s.name.trim() === identity.name?.trim())
    : undefined;
  return byName ?? null;
}

export interface AssignedExamSlot {
  key: string;
  sheetId: string;
  examId: string;
  className: string;
  section: string;
  subject: string;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  passingSystem?: MarkSheetRecord['passingSystem'];
  pattern?: MarkSheetRecord['pattern'];
  components?: MarkSheetRecord['components'];
  status: MarkSheetRecord['status'];
  existingSheet?: MarkSheetRecord;
}

/**
 * Returns every (class, section, subject) mark-entry slot assigned to `teacher` for `exam`.
 * Matches both `teacher.assignments` and `exam.classConfigs` / existing `markSheets`.
 */
export function getTeacherSlotsForExam(
  exam: ExamRecord,
  teacher: TeacherRecord | null,
  markSheets: MarkSheetRecord[]
): AssignedExamSlot[] {
  const slots = new Map<string, AssignedExamSlot>();
  const examSheets = markSheets.filter((ms) => ms.examId === exam.id);

  const isAssignedToTeacher = (
    className: string,
    section: string,
    subject: string,
    sheetTeacherName?: string,
    sheetTeacherUid?: string
  ): boolean => {
    if (!teacher) return false;
    if (teacher.uid && sheetTeacherUid && teacher.uid === sheetTeacherUid) return true;
    if (
      sheetTeacherName &&
      sheetTeacherName.trim() !== '' &&
      sheetTeacherName.trim() === teacher.name.trim()
    ) {
      return true;
    }
    return teacher.assignments.some(
      (a) =>
        a.className.trim() === className.trim() &&
        a.section.trim() === section.trim() &&
        a.subject.trim() === subject.trim()
    );
  };

  // 1) Inspect existing mark sheets for this exam
  for (const ms of examSheets) {
    if (
      !teacher ||
      isAssignedToTeacher(ms.className, ms.section, ms.subject, ms.teacherName, ms.teacherUid)
    ) {
      const key = `${exam.id}::${ms.className}::${ms.section}::${ms.subject}`;
      slots.set(key, {
        key,
        sheetId: ms.id,
        examId: exam.id,
        className: ms.className,
        section: ms.section,
        subject: ms.subject,
        fullMarks: ms.fullMarks,
        passMarks: ms.passMarks,
        writtenMax: ms.writtenMax,
        mcqMax: ms.mcqMax,
        practicalMax: ms.practicalMax,
        passingSystem: ms.passingSystem,
        pattern: ms.pattern,
        components: ms.components,
        status: ms.status,
        existingSheet: ms,
      });
    }
  }

  // 2) Inspect exam.classConfigs so newly assigned teachers immediately see configured subjects
  if (exam.classConfigs) {
    for (const cc of exam.classConfigs) {
      for (const section of cc.sections) {
        for (const sub of cc.subjects) {
          const key = `${exam.id}::${cc.className}::${section}::${sub.subjectName}`;
          if (slots.has(key)) continue;
          if (!teacher || isAssignedToTeacher(cc.className, section, sub.subjectName, sub.assignedTeacher)) {
            const writtenMax =
              sub.pattern === 'written_only'
                ? sub.written.fullMarks
                : sub.cq.enabled
                  ? sub.cq.fullMarks
                  : 0;
            const mcqMax = sub.mcq.enabled ? sub.mcq.fullMarks : 0;
            const practicalMax = sub.practical.enabled ? sub.practical.fullMarks : 0;
            slots.set(key, {
              key,
              sheetId: `mk-${exam.id}-${sanitizeRtdbKey(cc.className)}-${sanitizeRtdbKey(section)}-${sanitizeRtdbKey(sub.subjectCode)}`,
              examId: exam.id,
              className: cc.className,
              section,
              subject: sub.subjectName,
              fullMarks: sub.totalFullMarks,
              passMarks: sub.totalPassMarks,
              writtenMax,
              mcqMax,
              practicalMax,
              passingSystem: sub.passingSystem,
              pattern: sub.pattern,
              components: getActiveComponents(sub),
              status: 'Draft',
            });
          }
        }
      }
    }
  }

  // 3) For legacy exams without classConfigs, match teacher.assignments matching exam.className/sections/subjects
  if (teacher && (!exam.classConfigs || exam.classConfigs.length === 0)) {
    for (const assign of teacher.assignments) {
      if (exam.className && exam.className !== assign.className) continue;
      if (exam.sections.length > 0 && !exam.sections.includes(assign.section)) continue;
      if (exam.subjects.length > 0 && !exam.subjects.includes(assign.subject)) continue;
      const key = `${exam.id}::${assign.className}::${assign.section}::${assign.subject}`;
      if (slots.has(key)) continue;
      slots.set(key, {
        key,
        sheetId: `mk-${exam.id}-${sanitizeRtdbKey(assign.className)}-${sanitizeRtdbKey(assign.section)}-${sanitizeRtdbKey(assign.subject)}`,
        examId: exam.id,
        className: assign.className,
        section: assign.section,
        subject: assign.subject,
        fullMarks: 100,
        passMarks: 33,
        writtenMax: 70,
        mcqMax: 30,
        practicalMax: 0,
        passingSystem: 'separate',
        status: 'Draft',
      });
    }
  }

  return Array.from(slots.values());
}

/**
 * Merges live class/section student roster into mark sheet rows so newly admitted
 * students appear automatically without losing already entered marks.
 */
export function mergeStudentsIntoMarkRows(
  existingRows: StudentMarkRow[],
  students: StudentRecord[],
  className: string,
  section: string
): StudentMarkRow[] {
  const byId = new Map<string, StudentMarkRow>();
  for (const r of existingRows) {
    byId.set(r.studentId, r);
  }
  const roster = students
    .filter((s) => s.className === className && s.section === section && s.status !== 'Transferred')
    .sort((a, b) => a.roll - b.roll);

  for (const st of roster) {
    if (!byId.has(st.studentId)) {
      byId.set(st.studentId, {
        studentId: st.studentId,
        studentName: st.name,
        roll: st.roll,
        written: 0,
        mcq: 0,
        practical: 0,
        customScores: {},
        absent: false,
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.roll - b.roll);
}

/**
 * Builds subject mark entries for a specific student and exam from real mark sheets.
 */
export function buildRealSubjectMarksForStudent(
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
    const row = ms.rows.find((r) => r.studentId === student.studentId);
    const customSum = row?.customScores
      ? Object.values(row.customScores).reduce((a, b) => a + (Number(b) || 0), 0)
      : 0;
    const obtained = row
      ? row.absent
        ? 0
        : (Number(row.written) || 0) +
          (Number(row.mcq) || 0) +
          (Number(row.practical) || 0) +
          customSum
      : 0;
    return {
      id: ms.id,
      name: ms.subject,
      obtained,
      total: ms.fullMarks,
      isFourthSubject: includeFourthMarker && ms.subject === student.fourthSubject,
    };
  });
}
