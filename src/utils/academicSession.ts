import type {
  AcademicSessionRecord,
  AssignmentRecord,
  AuditLogRecord,
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  NoticeRecord,
  ResultCalculationConfig,
  ResultTableTemplate,
  SchoolSettings,
  StudentRecord,
  TeacherRecord,
} from '../data/portalTypes';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const ENG_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toEnglishDigits(raw: string): string {
  return String(raw ?? '').replace(/[০-৯]/g, (d) => ENG_DIGIT_MAP[d] ?? d);
}

export function toBengaliDigitsStr(raw: string | number): string {
  return String(raw ?? '').replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

/**
 * Normalizes an academic year token (e.g. "2027", " ২০২৭ ", "2026") to Bengali 4-digit form ("২০২৭").
 */
export function normalizeYearKey(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  return toBengaliDigitsStr(toEnglishDigits(trimmed));
}

export function isFourDigitYear(raw: string | undefined | null): boolean {
  const eng = toEnglishDigits(String(raw ?? '').trim());
  return /^\d{4}$/.test(eng);
}

export function suggestNextAcademicYear(existingYears: string[], fallback = '২০২৬'): string {
  const numericYears = existingYears
    .map((y) => Number(toEnglishDigits(y)))
    .filter((n) => Number.isFinite(n) && n >= 1900 && n <= 2200);
  if (numericYears.length === 0) {
    const base = Number(toEnglishDigits(fallback)) || 2026;
    return toBengaliDigitsStr(base + 1);
  }
  const maxYear = Math.max(...numericYears);
  return toBengaliDigitsStr(maxYear + 1);
}

export interface SessionValidationResult {
  valid: boolean;
  error?: string;
  normalizedYear: string;
  normalizedLabel: string;
}

export function validateNewSessionInput(params: {
  year: string;
  label?: string;
  existingYears: string[];
}): SessionValidationResult {
  const normalizedYear = normalizeYearKey(params.year);
  const normalizedLabel = (params.label || '').trim() || 'জানুয়ারি – ডিসেম্বর';

  if (!normalizedYear) {
    return {
      valid: false,
      error: 'শিক্ষাবর্ষ (যেমন: ২০২৭) লিখুন।',
      normalizedYear: '',
      normalizedLabel,
    };
  }

  if (!isFourDigitYear(normalizedYear)) {
    return {
      valid: false,
      error: 'সঠিক ৪ অঙ্কের শিক্ষাবর্ষ লিখুন (যেমন: ২০২৭ বা 2027)।',
      normalizedYear,
      normalizedLabel,
    };
  }

  const normalizedExisting = new Set(params.existingYears.map((y) => normalizeYearKey(y)));
  if (normalizedExisting.has(normalizedYear)) {
    return {
      valid: false,
      error: `শিক্ষাবর্ষ ${normalizedYear} ইতোমধ্যেই তৈরি করা হয়েছে।`,
      normalizedYear,
      normalizedLabel,
    };
  }

  return {
    valid: true,
    normalizedYear,
    normalizedLabel,
  };
}

export function recordMatchesAcademicYear(
  recordYear: string | undefined | null,
  selectedYear: string,
  defaultYear: string
): boolean {
  const normSelected = normalizeYearKey(selectedYear) || normalizeYearKey(defaultYear) || '২০২৬';
  const effective = normalizeYearKey(recordYear) || normalizeYearKey(defaultYear) || '২০২৬';
  return effective === normSelected;
}

export function getStudentAcademicYear(student: StudentRecord, defaultYear: string): string {
  if (student.academicYear && normalizeYearKey(student.academicYear)) {
    return normalizeYearKey(student.academicYear);
  }
  if (student.session && isFourDigitYear(student.session)) {
    return normalizeYearKey(student.session);
  }
  return normalizeYearKey(defaultYear) || '২০২৬';
}

export function getExamAcademicYear(exam: ExamRecord, defaultYear: string): string {
  if (exam.academicYear && normalizeYearKey(exam.academicYear)) {
    return normalizeYearKey(exam.academicYear);
  }
  if (exam.session && isFourDigitYear(exam.session)) {
    return normalizeYearKey(exam.session);
  }
  return normalizeYearKey(defaultYear) || '২০২৬';
}

export function getMarkSheetAcademicYear(
  sheet: MarkSheetRecord,
  examsById: Map<string, ExamRecord>,
  defaultYear: string
): string {
  if (sheet.academicYear && normalizeYearKey(sheet.academicYear)) {
    return normalizeYearKey(sheet.academicYear);
  }
  const parentExam = examsById.get(sheet.examId);
  if (parentExam) {
    return getExamAcademicYear(parentExam, defaultYear);
  }
  return normalizeYearKey(defaultYear) || '২০২৬';
}

export interface SessionScopedCollections {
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
}

export function resolveAvailableSessions(params: {
  settings: SchoolSettings;
  savedSessions?: AcademicSessionRecord[];
  data: Partial<SessionScopedCollections>;
}): AcademicSessionRecord[] {
  const defaultYear = normalizeYearKey(params.settings.academicYear) || '২০২৬';
  const defaultLabel = params.settings.session || 'জানুয়ারি – ডিসেম্বর';
  const byYear = new Map<string, AcademicSessionRecord>();

  // 1) Always seed the institution's default academic year
  byYear.set(defaultYear, {
    id: `sess-${toEnglishDigits(defaultYear)}`,
    year: defaultYear,
    label: defaultLabel,
    isDefault: true,
    createdAt: 'ডিফল্ট শিক্ষাবর্ষ',
  });

  // 2) Merge explicitly saved session records
  for (const s of params.savedSessions ?? []) {
    const key = normalizeYearKey(s.year);
    if (!key) continue;
    const existing = byYear.get(key);
    byYear.set(key, {
      ...s,
      year: key,
      label: s.label || existing?.label || defaultLabel,
      isDefault: existing?.isDefault || s.isDefault || key === defaultYear,
    });
  }

  // 3) Include any academic year found inside existing records so nothing becomes unreachable
  const ensureYear = (raw: string | undefined | null) => {
    const key = normalizeYearKey(raw);
    if (!key || !isFourDigitYear(key) || byYear.has(key)) return;
    byYear.set(key, {
      id: `sess-${toEnglishDigits(key)}`,
      year: key,
      label: defaultLabel,
      isDefault: key === defaultYear,
      createdAt: 'বিদ্যমান ডেটা',
    });
  };

  for (const c of params.data.classes ?? []) ensureYear(c.academicYear);
  for (const t of params.data.teachers ?? []) ensureYear(t.academicYear);
  for (const st of params.data.students ?? []) ensureYear(getStudentAcademicYear(st, defaultYear));
  for (const ex of params.data.exams ?? []) ensureYear(getExamAcademicYear(ex, defaultYear));
  for (const ms of params.data.markSheets ?? []) ensureYear(ms.academicYear);
  for (const asg of params.data.assignments ?? []) ensureYear(asg.academicYear);
  for (const rc of params.data.resultConfigs ?? []) ensureYear(rc.academicYear);
  for (const rt of params.data.resultTables ?? []) ensureYear(rt.academicYear);

  return Array.from(byYear.values()).sort((a, b) => {
    const na = Number(toEnglishDigits(a.year)) || 0;
    const nb = Number(toEnglishDigits(b.year)) || 0;
    return nb - na;
  });
}

export function filterPortalDataByAcademicYear(
  data: SessionScopedCollections,
  selectedYear: string,
  defaultYear: string
): SessionScopedCollections {
  const normSelected = normalizeYearKey(selectedYear) || normalizeYearKey(defaultYear) || '২০২৬';
  const normDefault = normalizeYearKey(defaultYear) || '২০২৬';
  const examsById = new Map<string, ExamRecord>();
  for (const ex of data.exams) examsById.set(ex.id, ex);

  return {
    classes: data.classes.filter((c) =>
      recordMatchesAcademicYear(c.academicYear, normSelected, normDefault)
    ),
    teachers: data.teachers.filter((t) =>
      recordMatchesAcademicYear(t.academicYear, normSelected, normDefault)
    ),
    students: data.students.filter(
      (st) =>
        getStudentAcademicYear(st, normDefault) === normSelected ||
        (st.academicHistory ?? []).some(
          (h) => normalizeYearKey(h.academicYear) === normSelected
        )
    ),
    exams: data.exams.filter((ex) => getExamAcademicYear(ex, normDefault) === normSelected),
    markSheets: data.markSheets.filter(
      (ms) => getMarkSheetAcademicYear(ms, examsById, normDefault) === normSelected
    ),
    assignments: data.assignments.filter((asg) =>
      recordMatchesAcademicYear(asg.academicYear, normSelected, normDefault)
    ),
    notices: data.notices.filter((n) =>
      recordMatchesAcademicYear(n.academicYear, normSelected, normDefault)
    ),
    auditLogs: data.auditLogs.filter((log) =>
      recordMatchesAcademicYear(log.academicYear, normSelected, normDefault)
    ),
    resultConfigs: data.resultConfigs.filter((rc) =>
      recordMatchesAcademicYear(rc.academicYear, normSelected, normDefault)
    ),
    resultTables: data.resultTables.filter((rt) =>
      recordMatchesAcademicYear(rt.academicYear, normSelected, normDefault)
    ),
  };
}

export interface SessionDataCounts {
  classes: number;
  teachers: number;
  students: number;
  exams: number;
  markSheets: number;
  assignments: number;
}

export function computeSessionCountsByYear(
  sessions: AcademicSessionRecord[],
  data: SessionScopedCollections,
  defaultYear: string
): Record<string, SessionDataCounts> {
  const result: Record<string, SessionDataCounts> = {};
  for (const s of sessions) {
    const filtered = filterPortalDataByAcademicYear(data, s.year, defaultYear);
    result[s.year] = {
      classes: filtered.classes.length,
      teachers: filtered.teachers.length,
      students: filtered.students.length,
      exams: filtered.exams.length,
      markSheets: filtered.markSheets.length,
      assignments: filtered.assignments.length,
    };
  }
  return result;
}

export function cloneClassesForSession(
  sourceClasses: ClassRecord[],
  targetYear: string,
  suffix: string
): ClassRecord[] {
  const normYear = normalizeYearKey(targetYear);
  const yearEng = toEnglishDigits(normYear);
  return sourceClasses.map((cls, cIdx) => ({
    ...cls,
    id: `cls-${yearEng}-${suffix}-${cIdx}`,
    academicYear: normYear,
    sections: cls.sections.map((sec, sIdx) => ({
      ...sec,
      id: `sec-${yearEng}-${suffix}-${cIdx}-${sIdx}`,
      studentCount: 0,
      classTeacher: 'নির্ধারিত হয়নি',
    })),
    subjects: cls.subjects.map((sub, subIdx) => ({
      ...sub,
      id: `sub-${yearEng}-${suffix}-${cIdx}-${subIdx}`,
      sections: sub.sections ? [...sub.sections] : undefined,
    })),
  }));
}

export function cloneTeachersForSession(
  sourceTeachers: TeacherRecord[],
  targetYear: string,
  suffix: string
): TeacherRecord[] {
  const normYear = normalizeYearKey(targetYear);
  const yearEng = toEnglishDigits(normYear);
  return sourceTeachers.map((tch, idx) => ({
    ...tch,
    id: `tch-${yearEng}-${suffix}-${idx}`,
    academicYear: normYear,
    assignments: [],
  }));
}
