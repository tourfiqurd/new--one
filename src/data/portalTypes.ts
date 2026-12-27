import type { PortalRoleId } from './rolesConfig';

export type InstitutionStatus = 'Pending' | 'Approved' | 'Rejected' | 'Suspended';
export type UserStatus =
  | 'Active'
  | 'Inactive'
  | 'Locked'
  | 'Blocked'
  | 'Disabled'
  | 'Denied'
  | 'Pending'
  | 'PendingVerification';
export type NoticeStatus = 'Published' | 'Draft' | 'Scheduled';
export type MarkStatus = 'Draft' | 'Submitted' | 'Returned' | 'Verified';
export type ResultStatus = 'Draft' | 'Approved' | 'Published';
export type StudentStatus = 'Active' | 'Inactive' | 'Transferred' | 'Withdrawn';
export type AssignmentStatus = 'Published' | 'Draft';
export type SubmissionStatus = 'Pending' | 'Submitted' | 'Accepted' | 'Rejected' | 'Late';

export interface AcademicSessionRecord {
  id: string;
  year: string;
  label: string;
  startDate?: string;
  endDate?: string;
  isDefault?: boolean;
  createdAt: string;
  createdBy?: string;
}

export interface InstitutionRecord {
  id: string;
  institutionId: string;
  name: string;
  type: 'স্কুল' | 'কলেজ' | 'স্কুল ও কলেজ' | 'মাদ্রাসা';
  eiin: string;
  division: string;
  district?: string;
  upazila?: string;
  location?: string;
  logoUrl?: string;
  address: string;
  phone: string;
  email: string;
  principalName: string;
  principalPhone: string;
  registeredAt: string;
  status: InstitutionStatus;
  studentCount: number;
  teacherCount: number;
  documents: string[];
  hasRegistrationPassword?: boolean;
  rejectionReason?: string;
  infoRequestNote?: string;
}

export interface PlatformUser {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  institution: string;
  role: PortalRoleId;
  status: UserStatus;
  emailVerified?: boolean;
  verificationMethod?: 'firebase' | 'otp' | 'manual';
  verifiedBy?: string;
  verifiedAt?: string;
  lastLogin: string;
  failedAttempts: number;
}

export interface NoticeRecord {
  id: string;
  title: string;
  body: string;
  category: 'পরীক্ষা' | 'একাডেমিক' | 'ছুটি' | 'সভা' | 'সাধারণ' | 'সিস্টেম';
  scope: 'platform' | 'institution';
  targetAudience: string;
  targetAudiences?: string[];
  publishedAt: string;
  expiresAt?: string;
  status: NoticeStatus;
  pinned?: boolean;
  attachment?: string;
  author: string;
  academicYear?: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actor: string;
  actorUid?: string;
  actorRoleLabel?: string;
  role: PortalRoleId;
  scope: 'platform' | 'institution';
  action: string;
  category: 'অনুমোদন' | 'নিরাপত্তা' | 'নম্বর' | 'ফলাফল' | 'ব্যবহারকারী' | 'কাঠামো' | 'উপস্থিতি' | 'অর্থায়ন' | 'প্রমোশন';
  detail: string;
  ipAddress: string;
  device: string;
  suspicious?: boolean;
  academicYear?: string;
}

export interface SubjectItem {
  id: string;
  code: string;
  name: string;
  isOptional: boolean;
  group: 'সকল' | 'বিজ্ঞান' | 'মানবিক' | 'ব্যবসায় শিক্ষা';
  sections?: string[];
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
}

export interface SectionItem {
  id: string;
  name: string;
  code: string;
  capacity: number;
  studentCount: number;
  classTeacher: string;
}

export interface ClassRecord {
  id: string;
  name: string;
  code: string;
  level: string;
  sections: SectionItem[];
  subjects: SubjectItem[];
  academicYear?: string;
}

export interface TeacherRecord {
  id: string;
  uid?: string;
  teacherId: string;
  name: string;
  designation: string;
  department: string;
  qualification: string;
  phone: string;
  email: string;
  photoUrl?: string;
  assignments: Array<{
    className: string;
    section: string;
    subject: string;
    isClassTeacher?: boolean;
  }>;
  accountStatus?: 'PendingVerification' | 'Active';
  emailVerified?: boolean;
  academicYear?: string;
}

export interface StudentRecord {
  id: string;
  uid?: string;
  email?: string;
  studentId: string;
  registrationNo?: string;
  name: string;
  roll: number;
  className: string;
  section: string;
  group: 'সাধারণ' | 'বিজ্ঞান' | 'মানবিক' | 'ব্যবসায় শিক্ষা';
  session: string;
  academicYear?: string;
  dob: string;
  gender: 'ছাত্র' | 'ছাত্রী';
  fatherName: string;
  motherName: string;
  guardianName: string;
  guardianPhone: string;
  address: string;
  previousSchool: string;
  status: StudentStatus;
  accountStatus?: 'PendingVerification' | 'Active';
  emailVerified?: boolean;
  fourthSubject: string;
  photoUrl?: string;
  attendanceRate: number;
  academicHistory?: StudentAcademicHistoryEntry[];
}

export interface StudentAcademicHistoryEntry {
  id: string;
  academicYear: string;
  className: string;
  section: string;
  roll: number;
  group: StudentRecord['group'];
  status: StudentStatus;
  outcome: 'Promoted' | 'Retained' | 'Transferred' | 'Withdrawn' | 'Inactive';
  recordedAt: string;
  recordedBy?: string;
  note?: string;
}

export interface SecretaryRecord {
  uid: string;
  name: string;
  email: string;
  phone: string;
  photoUrl?: string;
  status: 'Pending' | 'Active' | 'Blocked' | 'Disabled' | 'Denied';
  institutionId: string;
  createdByPrincipalUid: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
  lastActionNote?: string;
}

export type ExamStatus = 'Draft' | 'Scheduled' | 'Ongoing' | 'Completed' | 'Published';

export type QuestionPattern =
  | 'mcq_only'
  | 'cq_only'
  | 'mcq_cq'
  | 'written_only'
  | 'practical_only'
  | 'mcq_cq_practical'
  | 'custom';

export type PassingSystem = 'separate' | 'combined' | 'custom';

export interface McqConfig {
  enabled: boolean;
  fullMarks: number;
  passMarks: number;
  separatePass: boolean;
  questionCount?: number;
  marksPerQuestion?: number;
  negativeMarking: boolean;
  negativeMarkValue?: number;
}

export interface CqConfig {
  enabled: boolean;
  fullMarks: number;
  passMarks: number;
  separatePass: boolean;
  questionCount?: number;
  marksPerQuestion?: number;
  questionTypeNote?: string;
}

export interface WrittenConfig {
  enabled: boolean;
  fullMarks: number;
  passMarks: number;
  separatePass: boolean;
}

export interface PracticalConfig {
  enabled: boolean;
  fullMarks: number;
  passMarks: number;
  separatePass: boolean;
  date?: string;
  time?: string;
  examType?: string;
  assignedTeacher?: string;
}

export interface CustomMarkComponent {
  id: string;
  name: string;
  fullMarks: number;
  passMarks: number;
  separatePass: boolean;
  assignedTeacher?: string;
  isMandatory: boolean;
}

export interface SubjectScheduleConfig {
  date: string;
  startTime: string;
  endTime: string;
  duration: string;
  mcqTime?: string;
  cqTime?: string;
  practicalTime?: string;
  separateDayMcqCq?: boolean;
  mcqDate?: string;
  cqDate?: string;
  room: string;
  center: string;
  instructions?: string;
}

export interface SubjectExamConfig {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  isOptional: boolean;
  isFourthSubject: boolean;
  pattern: QuestionPattern;
  passingSystem: PassingSystem;
  mcq: McqConfig;
  cq: CqConfig;
  written: WrittenConfig;
  practical: PracticalConfig;
  customComponents: CustomMarkComponent[];
  totalFullMarks: number;
  totalPassMarks: number;
  assignedTeacher: string;
  schedule: SubjectScheduleConfig;
}

export interface ClassExamConfig {
  classId: string;
  className: string;
  sectionName?: string;
  sections: string[];
  subjects: SubjectExamConfig[];
}

export interface ExamConfigHistoryEntry {
  at: string;
  by: string;
  note: string;
}

export interface ExamRoutineEntry {
  subject: string;
  className?: string;
  date: string;
  time: string;
  room: string;
  center?: string;
  mcqTime?: string;
  cqTime?: string;
  practicalTime?: string;
}

export interface ExamRecord {
  id: string;
  examCode?: string;
  name: string;
  type: 'অর্ধবার্ষিক' | 'বার্ষিক' | 'নির্বাচনী' | 'মডেল টেস্ট' | 'শ্রেণি মূল্যায়ন' | 'ক্লাস টেস্ট';
  academicYear?: string;
  session: string;
  className: string;
  sections: string[];
  subjects: string[];
  startDate: string;
  endDate?: string;
  expectedResultDate?: string;
  duration: string;
  examCenter?: string;
  instructions: string;
  examStatus?: ExamStatus;
  admitPublished: boolean;
  admitVersion?: number;
  admitGeneratedAt?: string;
  resultStatus: ResultStatus;
  publishedAt?: string;
  routine: ExamRoutineEntry[];
  classConfigs?: ClassExamConfig[];
  configHistory?: ExamConfigHistoryEntry[];
}

export interface StudentMarkRow {
  studentId: string;
  studentName: string;
  roll: number;
  written: number;
  mcq: number;
  practical: number;
  customScores?: Record<string, number>;
  absent: boolean;
}

export interface MarkSheetComponentMeta {
  key: string;
  label: string;
  fullMarks: number;
  passMarks: number;
  separatePass: boolean;
  assignedTeacher?: string;
}

export interface MarkSheetAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface MarkSheetRecord {
  id: string;
  examId: string;
  className: string;
  section: string;
  subject: string;
  teacherName: string;
  teacherUid?: string;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  practicalMax: number;
  passingSystem?: PassingSystem;
  pattern?: QuestionPattern;
  components?: MarkSheetComponentMeta[];
  status: MarkStatus;
  updatedAt: string;
  returnNote?: string;
  rows: StudentMarkRow[];
  attachments?: MarkSheetAttachment[];
  history: Array<{ at: string; by: string; note: string }>;
  academicYear?: string;
}

export interface AssignmentSubmission {
  studentId: string;
  studentName: string;
  roll: number;
  submittedAt?: string;
  answerText?: string;
  attachment?: string;
  status: SubmissionStatus;
  marks?: number;
  feedback?: string;
}

export interface AssignmentRecord {
  id: string;
  title: string;
  instructions: string;
  className: string;
  section: string;
  subject: string;
  teacherName: string;
  teacherUid?: string;
  assignedAt: string;
  dueDate: string;
  maxMarks: number;
  attachment?: string;
  status: AssignmentStatus;
  submissions: AssignmentSubmission[];
  academicYear?: string;
}

export interface SchoolSettings {
  schoolName: string;
  eiin: string;
  address: string;
  division?: string;
  district?: string;
  upazila?: string;
  location?: string;
  logoUrl?: string;
  phone: string;
  email: string;
  academicYear: string;
  session: string;
  idFormat: string;
  fourthBonusEnabled: boolean;
  fourthBonusThreshold: number;
  defaultPassPercent: number;
  admitTemplate: 'ক্লাসিক A4' | 'আধুনিক দ্বি-পৃষ্ঠা';
  marksheetTemplate: 'বোর্ড স্ট্যান্ডার্ড A4' | 'রঙিন প্রিমিয়াম A4';
  language: 'বাংলা' | 'বাংলা ও ইংরেজি';
  notifySms: boolean;
  notifyEmail: boolean;
  notifyGuardian: boolean;
  optionalSubjectsByClass: Record<string, string[]>;
}

export type ResultCalcSubjectType =
  | 'regular'
  | 'combined'
  | 'practical'
  | 'course'
  | 'optional';

export interface ExamWeightRule {
  examId: string;
  examName: string;
  weightPercent: number;
  mode: 'weighted' | 'direct';
}

export interface CombinedPaperItem {
  subjectName: string;
  fullMarks: number;
  passMarks: number;
}

export interface PaperCombinationRule {
  id: string;
  combinedSubjectName: string;
  papers: CombinedPaperItem[];
  sumPapers: boolean;
  combinedGrading: boolean;
  separatePaperPass: boolean;
}

export interface SubjectCalculationRule {
  id: string;
  subjectName: string;
  type: ResultCalcSubjectType;
  fullMarks: number;
  passMarks: number;
  theoryFullMarks?: number;
  theoryPassMarks?: number;
  practicalFullMarks?: number;
  practicalPassMarks?: number;
  courseCode?: string;
  coursePassCondition?: string;
  separatePassRequired?: boolean;
  countsTowardGpa: boolean;
}

export interface GradingScaleBand {
  minPercent: number;
  maxPercent: number;
  letter: string;
  gpa: number;
}

export interface ResultCalculationConfig {
  id: string;
  name: string;
  academicYear: string;
  className: string;
  section: string;
  description?: string;
  appliedExamId?: string;
  examMode: 'weighted' | 'direct';
  examWeights: ExamWeightRule[];
  subjectCombinations: PaperCombinationRule[];
  subjectRules: SubjectCalculationRule[];
  gradingScale: GradingScaleBand[];
  fourthSubjectEnabled: boolean;
  fourthSubjectThreshold: number;
  fourthSubjectMode: 'bonus' | 'exclude' | 'include';
  failIfAnyCompulsoryFails: boolean;
  maxGpa: number;
  updatedAt: string;
  isActive: boolean;
}

/* ────────────── Dynamic Drag & Drop Result Table Builder ────────────── */

export type TableColumnDataType =
  | 'subject'
  | 'exam'
  | 'fullMarks'
  | 'written'
  | 'mcq'
  | 'theory'
  | 'practical'
  | 'passingSystem'
  | 'obtainedMarks'
  | 'percentage'
  | 'grade'
  | 'gradePoint'
  | 'weightedMarks'
  | 'remarks'
  | 'custom';

export type TableRowType =
  | 'subject'
  | 'paper'
  | 'group_subject'
  | 'calculation'
  | 'custom';

export type GroupSubjectPassRule = 'combined' | 'separate_members';

export type TableFormulaType =
  | 'total'
  | 'weighted'
  | 'average'
  | 'combined'
  | 'grade'
  | 'gpa';

export type TableGroupType = 'exam' | 'subject_group' | 'calculation';

export interface TableBuilderColumn {
  id: string;
  label: string;
  dataType: TableColumnDataType;
  width: number;
}

export interface TableBuilderRow {
  id: string;
  type: TableRowType;
  label: string;
  subjectName?: string;
  paperName?: string;
  examId?: string;
  examName?: string;
  fullMarks?: number;
  passMarks?: number;
  obtainedMarks?: number;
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
  components?: MarkSheetComponentMeta[];
  customObtained?: Record<string, number>;
  absent?: boolean;
  remarks?: string;
  formula?: TableFormulaType;
  sourceGroupIds?: string[];
  sourceRowIds?: string[];
  weightPercent?: number;
  isOptional?: boolean;
  countsTowardGpa?: boolean;
  memberRows?: TableBuilderRow[];
  groupPassRule?: GroupSubjectPassRule;
}

export interface TableBuilderSubgroup {
  id: string;
  name: string;
  collapsed: boolean;
  rows: TableBuilderRow[];
}

export interface TableBuilderGroup {
  id: string;
  name: string;
  type: TableGroupType;
  examId?: string;
  examName?: string;
  weightPercent?: number;
  showSeparateMarks?: boolean;
  collapsed: boolean;
  columns: TableBuilderColumn[];
  rows: TableBuilderRow[];
  subgroups: TableBuilderSubgroup[];
  sourceGroupIds?: string[];
}

export interface FinalCalculationRules {
  subjectCombinationMode: 'weighted' | 'sum' | 'average';
  groupSubjectPassRule: GroupSubjectPassRule;
  fullMarksMode: 'sum' | 'weighted_scale' | 'normalized_100';
  defaultPassPercent: number;
  separateTheoryPracticalPass: boolean;
  failOnAnyCompulsoryFail: boolean;
  maxGpa: number;
  gpaRounding: '2_decimal' | '1_decimal';
  optionalSubjectEnabled: boolean;
  optionalSubjectMode: 'bonus' | 'exclude' | 'include';
  optionalSubjectThreshold: number;
  meritScope?: 'section' | 'class';
  gradeScale: GradingScaleBand[];
}

export interface ResultTableTemplate {
  id: string;
  name: string;
  className: string;
  section: string;
  academicYear: string;
  description?: string;
  groups: TableBuilderGroup[];
  calculationRules?: FinalCalculationRules;
  status: 'Draft' | 'Saved' | 'Published';
  updatedAt: string;
  publishedAt?: string;
  publishedBy?: string;
  submissionNote?: string;
}

/* ────────────── Attendance Management (Separate Student & Teacher) ────────────── */

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Leave';

export interface StudentAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  academicYear: string;
  className: string;
  section: string;
  records: Record<string, AttendanceStatus>; // keyed by studentId
  markedByName: string;
  markedByUid?: string;
  markedByRole: 'principal' | 'secretary' | 'class-teacher';
  note?: string;
  updatedAt: string;
}

export interface TeacherAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  academicYear: string;
  records: Record<string, AttendanceStatus>; // keyed by teacherId
  markedByName: string;
  markedByUid?: string;
  note?: string;
  updatedAt: string;
}

/* ────────────── Separate Financial Modules (Student Fee & Teacher Salary) ────────────── */

export type PaymentStatus = 'Paid' | 'Unpaid' | 'Partial' | 'Overdue';

export interface PaymentInstallment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  method: 'নগদ' | 'বিকাশ' | 'নগদ (অ্যাপ)' | 'ব্যাংক' | 'চেক' | 'অন্যান্য';
  receiptNo?: string;
  note?: string;
  recordedBy: string;
}

export interface StudentFeeRecord {
  id: string;
  studentId: string;
  studentRecordId: string;
  studentName: string;
  className: string;
  section: string;
  roll: number;
  academicYear: string;
  month: number; // 1-12
  year: number;
  monthLabel: string;
  feeType: string; // e.g., 'মাসিক বেতন'
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: PaymentStatus;
  dueDate: string; // YYYY-MM-DD
  lastPaymentDate?: string;
  installments: PaymentInstallment[];
  updatedAt: string;
}

export interface TeacherSalaryRecord {
  id: string;
  teacherId: string;
  teacherRecordId: string;
  teacherName: string;
  designation: string;
  department: string;
  academicYear: string;
  month: number; // 1-12
  year: number;
  monthLabel: string;
  salaryAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: PaymentStatus;
  dueDate: string; // YYYY-MM-DD
  lastPaymentDate?: string;
  installments: PaymentInstallment[];
  updatedAt: string;
}

/* ────────────── Automatic Student Upgrade & Class Promotion ────────────── */

export type PromotionAction = 'promote' | 'retain' | 'exclude';

export interface PromotionDecision {
  studentRecordId: string;
  action: PromotionAction;
  targetSection: string;
  targetRoll: number;
  excludeStatus?: 'Inactive' | 'Transferred' | 'Withdrawn';
  note?: string;
}

export interface PromotionBatchRecord {
  id: string;
  sourceYear: string;
  targetYear: string;
  sourceClass: string;
  targetClass: string;
  promotedCount: number;
  retainedCount: number;
  excludedCount: number;
  studentRecordIds: string[];
  promotedStudentIds: string[];
  executedAt: string;
  executedBy: string;
  note?: string;
}



