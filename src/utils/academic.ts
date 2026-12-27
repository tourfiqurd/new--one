export type GradeLetter = 'A+' | 'A' | 'A-' | 'B' | 'C' | 'D' | 'F';

export interface SubjectComponentScore {
  label: string;
  obtained: number;
  fullMarks: number;
}

export interface SubjectMark {
  id: string;
  name: string;
  obtained: number;
  total: number;
  isFourthSubject?: boolean;
  absent?: boolean;
  passedOverride?: boolean;
  letterOverride?: GradeLetter;
  gpaOverride?: number;
  failReason?: string;
  componentBreakdown?: SubjectComponentScore[];
  paperBreakdown?: {
    paper1: number;
    paper2: number;
    maxPerPaper: number;
  };
}

export interface GradeResult {
  percentage: number;
  letter: GradeLetter;
  gpa: number;
  passed: boolean;
}

export interface TranscriptSummary {
  rows: Array<
    SubjectMark & {
      result: GradeResult;
      bonusPoint: number;
      displayGrade: string;
    }
  >;
  baseGpa: number;
  fourthBonus: number;
  finalGpa: number;
  passed: boolean;
}

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function formatBengaliGpa(gpa: number): string {
  return toBengaliDigits(gpa.toFixed(2));
}

export function formatBengaliOrdinal(n: number): string {
  const num = Math.trunc(n);
  if (!Number.isFinite(num) || num <= 0) return '—';
  const digits = toBengaliDigits(num);
  if (num === 1 || num === 5 || num === 7 || num === 8 || num === 9 || num === 10) {
    return `${digits}ম`;
  }
  if (num === 2 || num === 3) return `${digits}য়`;
  if (num === 4) return `${digits}র্থ`;
  if (num === 6) return `${digits}ষ্ঠ`;
  return `${digits}তম`;
}

export function calculateSubjectGrade(obtained: number, total: number): GradeResult {
  if (total <= 0) {
    return { percentage: 0, letter: 'F', gpa: 0, passed: false };
  }
  const percentage = Math.max(0, Math.min(100, (obtained / total) * 100));

  if (percentage >= 80) return { percentage, letter: 'A+', gpa: 5.0, passed: true };
  if (percentage >= 70) return { percentage, letter: 'A', gpa: 4.0, passed: true };
  if (percentage >= 60) return { percentage, letter: 'A-', gpa: 3.5, passed: true };
  if (percentage >= 50) return { percentage, letter: 'B', gpa: 3.0, passed: true };
  if (percentage >= 40) return { percentage, letter: 'C', gpa: 2.0, passed: true };
  if (percentage >= 33) return { percentage, letter: 'D', gpa: 1.0, passed: true };
  return { percentage, letter: 'F', gpa: 0.0, passed: false };
}

export function calculateTranscriptGpa(
  subjects: SubjectMark[],
  includeFourthBonus = true
): TranscriptSummary {
  const compulsory = subjects.filter((s) => !s.isFourthSubject);
  const rows = subjects.map((subject) => {
    const rawResult = calculateSubjectGrade(subject.obtained, subject.total);
    const result: GradeResult =
      subject.passedOverride === false
        ? {
            ...rawResult,
            letter: subject.letterOverride ?? 'F',
            gpa: subject.gpaOverride ?? 0,
            passed: false,
          }
        : subject.passedOverride === true
          ? {
              ...rawResult,
              letter: subject.letterOverride ?? rawResult.letter,
              gpa: subject.gpaOverride ?? rawResult.gpa,
              passed: true,
            }
          : rawResult;
    const bonusPoint =
      subject.isFourthSubject && result.passed ? Math.max(0, result.gpa - 2.0) : 0;
    const displayGrade = subject.isFourthSubject
      ? `+${toBengaliDigits(bonusPoint.toFixed(2))}`
      : result.letter;

    return {
      ...subject,
      result,
      bonusPoint,
      displayGrade,
    };
  });

  const compulsoryFailed = rows.some((row) => !row.isFourthSubject && !row.result.passed);
  const compulsoryGpaSum = rows
    .filter((row) => !row.isFourthSubject)
    .reduce((acc, row) => acc + row.result.gpa, 0);

  const fourthBonus = rows
    .filter((row) => row.isFourthSubject)
    .reduce((acc, row) => acc + row.bonusPoint, 0);

  const divisor = compulsory.length || 1;
  const rawBaseGpa = compulsoryGpaSum / divisor;
  const appliedBonus = includeFourthBonus ? fourthBonus : 0;
  const finalGpa = compulsoryFailed ? 0 : Math.min(5.0, (compulsoryGpaSum + appliedBonus) / divisor);

  return {
    rows,
    baseGpa: compulsoryFailed ? 0 : Math.min(5.0, rawBaseGpa),
    fourthBonus,
    finalGpa,
    passed: !compulsoryFailed,
  };
}

export interface InstitutionRegistrationInput {
  institutionName: string;
  eiin: string;
  contactName: string;
  phone: string;
  email: string;
}

export interface InstitutionValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof InstitutionRegistrationInput, string>>;
}

export function validateInstitutionForm(
  input: InstitutionRegistrationInput
): InstitutionValidationResult {
  const errors: Partial<Record<keyof InstitutionRegistrationInput, string>> = {};
  const trimmedName = input.institutionName.trim();
  const normalizedEiin = input.eiin
    .trim()
    .replace(/[০-৯]/g, (d) => String(BENGALI_DIGITS.indexOf(d as (typeof BENGALI_DIGITS)[number])));
  const trimmedContact = input.contactName.trim();
  const normalizedPhone = input.phone
    .trim()
    .replace(/[০-৯]/g, (d) => String(BENGALI_DIGITS.indexOf(d as (typeof BENGALI_DIGITS)[number])))
    .replace(/[\s-]/g, '');
  const trimmedEmail = input.email.trim();

  if (trimmedName.length < 3) {
    errors.institutionName = 'প্রতিষ্ঠানের পূর্ণ নাম লিখুন।';
  }
  if (!/^\d{6}$/.test(normalizedEiin)) {
    errors.eiin = 'সঠিক ৬ সংখ্যার EIIN নম্বর দিন।';
  }
  if (trimmedContact.length < 2) {
    errors.contactName = 'দায়িত্বপ্রাপ্ত ব্যক্তির নাম লিখুন।';
  }
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(normalizedPhone)) {
    errors.phone = 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01711002233)।';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'সঠিক ইমেইল ঠিকানা লিখুন।';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
