import type {
  AssignmentRecord,
  AuditLogRecord,
  ClassRecord,
  ExamRecord,
  InstitutionRecord,
  MarkSheetRecord,
  NoticeRecord,
  PlatformUser,
  ResultCalculationConfig,
  ResultTableTemplate,
  SchoolSettings,
  StudentRecord,
  TeacherRecord,
} from './portalTypes';

export const SEED_INSTITUTIONS: InstitutionRecord[] = [];

export const SEED_USERS: PlatformUser[] = [];

export const SEED_NOTICES: NoticeRecord[] = [];

export const SEED_AUDIT_LOGS: AuditLogRecord[] = [];

export const SEED_CLASSES: ClassRecord[] = [];

export const SEED_TEACHERS: TeacherRecord[] = [];

export const SEED_STUDENTS: StudentRecord[] = [];

export const SEED_EXAMS: ExamRecord[] = [];

export const SEED_MARKS: MarkSheetRecord[] = [];

export const SEED_ASSIGNMENTS: AssignmentRecord[] = [];

export const SEED_SETTINGS: SchoolSettings = {
  schoolName: '',
  eiin: '',
  address: '',
  phone: '',
  email: '',
  academicYear: '২০২৬',
  session: 'জানুয়ারি – ডিসেম্বর',
  idFormat: 'STU-{YEAR}-{ROLL}',
  fourthBonusEnabled: true,
  fourthBonusThreshold: 2.0,
  defaultPassPercent: 33,
  admitTemplate: 'ক্লাসিক A4',
  marksheetTemplate: 'বোর্ড স্ট্যান্ডার্ড A4',
  language: 'বাংলা',
  notifySms: false,
  notifyEmail: true,
  notifyGuardian: false,
  optionalSubjectsByClass: {},
};

export const SEED_RESULT_CONFIGS: ResultCalculationConfig[] = [];

export const SEED_RESULT_TABLES: ResultTableTemplate[] = [];
