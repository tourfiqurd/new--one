import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { get, ref } from 'firebase/database';
import { useLocation } from 'react-router-dom';
import { rtdb } from '../lib/firebase';
import { SEED_SETTINGS } from '../data/portalSeed';
import type {
  AcademicSessionRecord,
  AssignmentRecord,
  AuditLogRecord,
  ClassRecord,
  ExamRecord,
  InstitutionRecord,
  InstitutionStatus,
  MarkSheetRecord,
  MarkStatus,
  NoticeRecord,
  PlatformUser,
  PromotionBatchRecord,
  ResultCalculationConfig,
  ResultStatus,
  ResultTableTemplate,
  SchoolSettings,
  StudentAttendanceRecord,
  StudentFeeRecord,
  StudentMarkRow,
  StudentRecord,
  StudentStatus,
  SubjectItem,
  SubmissionStatus,
  TeacherAttendanceRecord,
  TeacherRecord,
  TeacherSalaryRecord,
  UserStatus,
} from '../data/portalTypes';
import type { PortalRoleId } from '../data/rolesConfig';
import { createStudentAccount, createTeacherAccount } from '../services/authApi';
import {
  putInstitutionRecord,
  putInstitutionSettings,
  removeInstitutionRecord,
  subscribeInstitutionWorkspace,
} from '../services/schoolService';
import {
  deriveLegacyExamFields,
  generateExamCode,
  getActiveComponents,
} from '../utils/examConfig';
import {
  cloneClassesForSession,
  cloneTeachersForSession,
  computeSessionCountsByYear,
  filterPortalDataByAcademicYear,
  normalizeYearKey,
  resolveAvailableSessions,
  toEnglishDigits,
  validateNewSessionInput,
  type SessionDataCounts,
} from '../utils/academicSession';
import {
  buildUpgradedClassesForYear,
  buildUpgradedTeachersForYear,
  mergeTeacherAssignments,
  type ClassUpgradeSelection,
  type TeacherUpgradeSelection,
} from '../utils/academicYearUpgrade';
import { useAuth } from './AuthContext';

export interface CreateAcademicSessionInput {
  year: string;
  label?: string;
  startDate?: string;
  endDate?: string;
  copyClassesFrom?: string;
  copyTeachersFrom?: string;
  makeActive?: boolean;
}

interface PortalState {
  institutions: InstitutionRecord[];
  users: PlatformUser[];
  notices: NoticeRecord[];
  auditLogs: AuditLogRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  exams: ExamRecord[];
  markSheets: MarkSheetRecord[];
  assignments: AssignmentRecord[];
  resultConfigs: ResultCalculationConfig[];
  resultTables: ResultTableTemplate[];
  academicSessions: AcademicSessionRecord[];
  studentAttendance: StudentAttendanceRecord[];
  teacherAttendance: TeacherAttendanceRecord[];
  studentFees: StudentFeeRecord[];
  teacherSalaries: TeacherSalaryRecord[];
  promotionBatches: PromotionBatchRecord[];
  settings: SchoolSettings;
}

const SELECTED_YEAR_STORAGE_KEY = 'academia_selected_academic_year_v1';

function createEmptyInstitutionState(institutionName?: string): PortalState {
  return {
    institutions: [],
    users: [],
    notices: [],
    auditLogs: [],
    classes: [],
    teachers: [],
    students: [],
    exams: [],
    markSheets: [],
    assignments: [],
    resultConfigs: [],
    resultTables: [],
    academicSessions: [],
    studentAttendance: [],
    teacherAttendance: [],
    studentFees: [],
    teacherSalaries: [],
    promotionBatches: [],
    settings: {
      ...SEED_SETTINGS,
      schoolName: institutionName || SEED_SETTINGS.schoolName,
    },
  };
}

function nowLabel(): string {
  return new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }) + ' · আজ';
}

function buildAuditEntry(
  actor: string,
  role: PortalRoleId,
  scope: 'platform' | 'institution',
  action: string,
  category: AuditLogRecord['category'],
  detail: string,
  academicYear?: string,
  meta?: { actorUid?: string; actorRoleLabel?: string }
): AuditLogRecord {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowLabel(),
    actor,
    role,
    ...(meta?.actorUid ? { actorUid: meta.actorUid } : {}),
    ...(meta?.actorRoleLabel ? { actorRoleLabel: meta.actorRoleLabel } : {}),
    scope,
    action,
    category,
    detail,
    ipAddress: 'Web App',
    device: 'Web Browser',
    ...(academicYear ? { academicYear } : {}),
  };
}

interface PortalContextValue extends PortalState {
  isFirebaseMode: boolean;
  activeInstitutionId: string | null;
  syncLoading: boolean;
  syncError: string;
  selectedAcademicYear: string;
  isSessionScopedView: boolean;
  sessionCountsByYear: Record<string, SessionDataCounts>;
  allClasses: ClassRecord[];
  allTeachers: TeacherRecord[];
  setSelectedAcademicYear: (year: string) => void;
  createAcademicSession: (
    input: CreateAcademicSessionInput
  ) => { ok: boolean; error?: string; session?: AcademicSessionRecord };
  deleteAcademicSession: (id: string) => void;
  logEvent: (entry: Omit<AuditLogRecord, 'id' | 'timestamp' | 'ipAddress' | 'device'>) => void;
  // Super Admin
  updateInstitutionStatus: (
    id: string,
    status: InstitutionStatus,
    note?: { rejectionReason?: string; infoRequestNote?: string }
  ) => void;
  updateInstitutionDetails: (id: string, patch: Partial<InstitutionRecord>) => void;
  updateUserStatus: (id: string, status: UserStatus) => void;
  resetUserPassword: (id: string) => void;
  // Notices
  addNotice: (notice: Omit<NoticeRecord, 'id'>) => void;
  updateNotice: (id: string, patch: Partial<NoticeRecord>) => void;
  deleteNotice: (id: string) => void;
  // Principal — Classes / Teachers / Students
  addClass: (name: string, code: string, level: string) => void;
  addSection: (classId: string, name: string, code: string, capacity: number) => void;
  addSubject: (classId: string, subject: Omit<SubjectItem, 'id'>) => void;
  deleteSubject: (classId: string, subjectId: string) => void;
  addTeacher: (teacher: Omit<TeacherRecord, 'id' | 'teacherId' | 'assignments'>) => void;
  createTeacherWithAuth: (
    teacher: Omit<TeacherRecord, 'id' | 'teacherId' | 'assignments'>,
    password: string,
    confirmPassword: string
  ) => Promise<{ teacher: TeacherRecord; message: string }>;
  assignTeacher: (
    teacherId: string,
    assignment: { className: string; section: string; subject: string; isClassTeacher?: boolean }
  ) => void;
  assignTeacherBulk: (
    teacherId: string,
    incoming: TeacherRecord['assignments']
  ) => void;
  setTeacherAssignments: (
    teacherId: string,
    nextAssignments: TeacherRecord['assignments'],
    note?: string
  ) => void;
  upgradeAcademicYearStructure: (params: {
    sourceYear: string;
    targetYear: string;
    classSelections?: ClassUpgradeSelection[];
    teacherSelections?: TeacherUpgradeSelection[];
  }) => {
    classesCreated: number;
    classesUpdated: number;
    teachersCreated: number;
    teachersUpdated: number;
    skippedCount: number;
  };
  admitStudent: (student: Omit<StudentRecord, 'id' | 'studentId' | 'attendanceRate'>) => void;
  createStudentWithAuth: (
    student: Omit<StudentRecord, 'id' | 'studentId' | 'attendanceRate'>,
    email: string,
    password: string,
    confirmPassword: string
  ) => Promise<{ student: StudentRecord; message: string }>;
  updateStudentStatus: (id: string, status: StudentStatus) => void;
  promoteStudent: (id: string, nextClass: string) => void;
  // Exams / Marks / Results
  addExam: (exam: Omit<ExamRecord, 'id' | 'admitPublished' | 'resultStatus'>) => void;
  saveExamWithConfig: (exam: ExamRecord, historyNote: string) => void;
  regenerateAdmitCard: (examId: string) => void;
  updateStudentAdmitDetails: (
    studentId: string,
    patch: Partial<Pick<StudentRecord, 'name' | 'roll' | 'registrationNo' | 'section'>>
  ) => void;
  toggleAdmitPublished: (examId: string) => void;
  updateExamResultStatus: (examId: string, status: ResultStatus) => void;
  updateMarkSheet: (
    sheetId: string,
    rows: StudentMarkRow[],
    status: MarkStatus,
    actor: string,
    note: string
  ) => void;
  saveMarkSheetRecord: (sheet: MarkSheetRecord, actor: string, note: string) => void;
  returnMarkSheet: (sheetId: string, reason: string) => void;
  // Assignments
  addAssignment: (assignment: Omit<AssignmentRecord, 'id' | 'submissions'>) => void;
  deleteAssignment: (id: string) => void;
  gradeSubmission: (
    assignmentId: string,
    studentId: string,
    marks: number,
    feedback: string,
    status: SubmissionStatus
  ) => void;
  submitStudentAssignment: (
    assignmentId: string,
    studentId: string,
    answerText: string,
    attachment: string
  ) => void;
  // Result Calculation Configurations
  saveResultConfig: (config: ResultCalculationConfig) => void;
  deleteResultConfig: (id: string) => void;
  applyResultConfigToExam: (configId: string, examId: string) => void;
  // Drag & Drop Result Table Builder Templates
  saveResultTable: (table: ResultTableTemplate) => void;
  deleteResultTable: (id: string) => void;
  // Settings
  saveSettings: (next: SchoolSettings) => void;
  // Teacher & Student Update / Delete
  updateTeacher: (id: string, patch: Partial<TeacherRecord>) => void;
  deleteTeacher: (id: string) => void;
  updateStudent: (id: string, patch: Partial<StudentRecord>) => void;
  deleteStudent: (id: string) => void;
  deleteClass: (id: string) => void;
  deleteExam: (id: string) => void;
  // Student Attendance (Separate from Teacher Attendance)
  saveStudentAttendance: (record: StudentAttendanceRecord) => void;
  deleteStudentAttendance: (id: string) => void;
  // Teacher Attendance (Separate from Student Attendance)
  saveTeacherAttendance: (record: TeacherAttendanceRecord) => void;
  deleteTeacherAttendance: (id: string) => void;
  // Student Fee & Payment History (Separate from Teacher Salary)
  saveStudentFee: (record: StudentFeeRecord) => void;
  deleteStudentFee: (id: string) => void;
  // Teacher Salary & Payment History (Separate from Student Fee)
  saveTeacherSalary: (record: TeacherSalaryRecord) => void;
  deleteTeacherSalary: (id: string) => void;
  // Automatic Bulk Student Promotion
  executeBulkPromotion: (
    touchedStudents: StudentRecord[],
    batch: PromotionBatchRecord
  ) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { isAuthenticated, firebaseUser, profile, roleId } = useAuth();
  const activeInstitutionId =
    isAuthenticated && profile?.institutionId ? profile.institutionId : null;
  const isFirebaseMode = Boolean(activeInstitutionId);

  const [state, setState] = useState<PortalState>(() =>
    createEmptyInstitutionState(profile?.institutionName)
  );
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [rawSelectedYear, setRawSelectedYear] = useState<string>(() => {
    try {
      return localStorage.getItem(SELECTED_YEAR_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Track latest live state for async side-effects without stale closures
  const stateRef = useRef<PortalState>(state);
  stateRef.current = state;

  const isSessionScopedView =
    location.pathname.startsWith('/dashboard/principal') ||
    location.pathname.startsWith('/dashboard/teacher');

  // Subscribe to real-time institution data in Firebase RTDB when authenticated
  useEffect(() => {
    if (!activeInstitutionId) {
      setState(createEmptyInstitutionState());
      setSyncLoading(false);
      setSyncError('');
      return;
    }

    setSyncLoading(true);
    setSyncError('');
    let cancelled = false;
    let instMeta: Partial<SchoolSettings> = {};
    const fallbackSettings: SchoolSettings = {
      ...SEED_SETTINGS,
      schoolName: profile?.institutionName || SEED_SETTINGS.schoolName,
    };

    const mergeWithMeta = (wsSettings: SchoolSettings): SchoolSettings => ({
      ...wsSettings,
      logoUrl: wsSettings.logoUrl || instMeta.logoUrl,
      division: wsSettings.division || instMeta.division,
      district: wsSettings.district || instMeta.district,
      upazila: wsSettings.upazila || instMeta.upazila,
      location: wsSettings.location || instMeta.location,
      eiin: wsSettings.eiin || instMeta.eiin || '',
      address: wsSettings.address || instMeta.address || '',
    });

    // Hydrate registration metadata (logoUrl + Bangladesh address) from approved_institutions if missing
    void get(ref(rtdb, 'approved_institutions'))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const val = snap.val() as Record<string, Record<string, unknown>> | null;
        if (!val || typeof val !== 'object') return;
        const match = Object.entries(val).find(
          ([k, v]) => k === activeInstitutionId || String(v?.institutionId || '') === activeInstitutionId
        );
        if (!match) return;
        const node = match[1];
        instMeta = {
          ...(typeof node.logoUrl === 'string' && node.logoUrl ? { logoUrl: node.logoUrl } : {}),
          ...(typeof node.division === 'string' && node.division ? { division: node.division } : {}),
          ...(typeof node.district === 'string' && node.district ? { district: node.district } : {}),
          ...(typeof node.upazila === 'string' && node.upazila ? { upazila: node.upazila } : {}),
          ...(typeof node.location === 'string' && node.location ? { location: node.location } : {}),
          ...(typeof node.eiin === 'string' && node.eiin ? { eiin: node.eiin } : {}),
          ...(typeof node.address === 'string' && node.address ? { address: node.address } : {}),
        };
        setState((prev) => ({
          ...prev,
          settings: mergeWithMeta(prev.settings),
        }));
      })
      .catch(() => {
        // Non-fatal: workspace settings remain source of truth
      });

    const unsub = subscribeInstitutionWorkspace(
      activeInstitutionId,
      fallbackSettings,
      (workspace) => {
        setState((prev) => ({
          ...prev,
          classes: workspace.classes,
          teachers: workspace.teachers,
          students: workspace.students,
          exams: workspace.exams,
          markSheets: workspace.markSheets,
          assignments: workspace.assignments,
          notices: workspace.notices,
          auditLogs: workspace.auditLogs.sort((a, b) => (a.id < b.id ? 1 : -1)),
          resultConfigs: workspace.resultConfigs,
          resultTables: workspace.resultTables,
          academicSessions: workspace.academicSessions,
          studentAttendance: workspace.studentAttendance,
          teacherAttendance: workspace.teacherAttendance,
          studentFees: workspace.studentFees,
          teacherSalaries: workspace.teacherSalaries,
          promotionBatches: workspace.promotionBatches,
          settings: mergeWithMeta(workspace.settings),
        }));
        setSyncLoading(false);
        setSyncError('');
      },
      (msg) => {
        setSyncError(msg);
        setSyncLoading(false);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeInstitutionId, profile?.institutionName]);

  const actorRoleLabel = useMemo(() => {
    const dbRole = profile?.role;
    if (dbRole === 'secretary') return 'সেক্রেটারি';
    if (dbRole === 'principal') return 'অধ্যক্ষ';
    if (dbRole === 'teacher') return 'শিক্ষক';
    if (dbRole === 'super_admin') return 'সুপার এডমিন';
    if (dbRole === 'student') return 'শিক্ষার্থী';
    if (dbRole === 'guardian') return 'অভিভাবক';
    if (roleId === 'teacher') return 'শিক্ষক';
    if (roleId === 'super-admin') return 'সুপার এডমিন';
    if (roleId === 'principal') return 'অধ্যক্ষ';
    return 'ব্যবহারকারী';
  }, [profile?.role, roleId]);

  const actorName = useMemo(() => {
    if (isAuthenticated && profile?.name) return profile.name;
    if (isAuthenticated && profile?.email) return profile.email;
    return actorRoleLabel;
  }, [actorRoleLabel, isAuthenticated, profile?.email, profile?.name]);

  const persistRecord = useCallback(
    (collection: string, id: string, data: unknown) => {
      if (!activeInstitutionId) return;
      void putInstitutionRecord(activeInstitutionId, collection, id, data).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'ডাটাবেসে সংরক্ষণ ব্যর্থ হয়েছে।');
      });
    },
    [activeInstitutionId]
  );

  const deleteRecord = useCallback(
    (collection: string, id: string) => {
      if (!activeInstitutionId) return;
      void removeInstitutionRecord(activeInstitutionId, collection, id).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'ডাটাবেস থেকে মুছে ফেলা যায়নি।');
      });
    },
    [activeInstitutionId]
  );

  const defaultAcademicYear = useMemo(
    () => normalizeYearKey(state.settings.academicYear) || '২০২৬',
    [state.settings.academicYear]
  );

  const availableAcademicSessions = useMemo(
    () =>
      resolveAvailableSessions({
        settings: state.settings,
        savedSessions: state.academicSessions,
        data: state,
      }),
    [state]
  );

  const selectedAcademicYear = useMemo(() => {
    const normalized = normalizeYearKey(rawSelectedYear);
    if (normalized && availableAcademicSessions.some((s) => s.year === normalized)) {
      return normalized;
    }
    return defaultAcademicYear;
  }, [rawSelectedYear, availableAcademicSessions, defaultAcademicYear]);

  const selectedYearRef = useRef(selectedAcademicYear);
  selectedYearRef.current = selectedAcademicYear;

  const setSelectedAcademicYear = useCallback((year: string) => {
    const normalized = normalizeYearKey(year);
    if (!normalized) return;
    setRawSelectedYear(normalized);
    try {
      localStorage.setItem(SELECTED_YEAR_STORAGE_KEY, normalized);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const filteredData = useMemo(
    () => filterPortalDataByAcademicYear(state, selectedAcademicYear, defaultAcademicYear),
    [state, selectedAcademicYear, defaultAcademicYear]
  );

  const sessionCountsByYear = useMemo(
    () => computeSessionCountsByYear(availableAcademicSessions, state, defaultAcademicYear),
    [availableAcademicSessions, state, defaultAcademicYear]
  );

  const appendAndPersistLog = useCallback(
    (
      prev: PortalState,
      actor: string,
      role: PortalRoleId,
      scope: 'platform' | 'institution',
      action: string,
      category: AuditLogRecord['category'],
      detail: string,
      academicYear?: string
    ): AuditLogRecord[] => {
      const effectiveYear =
        scope === 'institution' ? academicYear || selectedYearRef.current : undefined;
      const entry = buildAuditEntry(actor, role, scope, action, category, detail, effectiveYear, {
        actorUid: firebaseUser?.uid,
        actorRoleLabel,
      });
      if (activeInstitutionId && scope === 'institution') {
        persistRecord('auditLogs', entry.id, entry);
      }
      return [entry, ...prev.auditLogs];
    },
    [activeInstitutionId, actorRoleLabel, firebaseUser?.uid, persistRecord]
  );

  const scopedCollections = isSessionScopedView ? filteredData : state;

  const value: PortalContextValue = {
    ...state,
    ...scopedCollections,
    academicSessions: availableAcademicSessions,
    selectedAcademicYear,
    isSessionScopedView,
    sessionCountsByYear,
    allClasses: state.classes,
    allTeachers: state.teachers,
    setSelectedAcademicYear,
    createAcademicSession: (input) => {
      const current = stateRef.current;
      const currentDefault = normalizeYearKey(current.settings.academicYear) || '২০২৬';
      const existingList = resolveAvailableSessions({
        settings: current.settings,
        savedSessions: current.academicSessions,
        data: current,
      });
      const validation = validateNewSessionInput({
        year: input.year,
        label: input.label,
        existingYears: existingList.map((s) => s.year),
      });
      if (!validation.valid) {
        return { ok: false, error: validation.error };
      }

      const yearEng = toEnglishDigits(validation.normalizedYear);
      const created: AcademicSessionRecord = {
        id: `sess-${yearEng}`,
        year: validation.normalizedYear,
        label: validation.normalizedLabel,
        startDate: input.startDate?.trim() || undefined,
        endDate: input.endDate?.trim() || undefined,
        isDefault: false,
        createdAt: new Date().toLocaleDateString('bn-BD'),
        createdBy: actorName,
      };
      const suffix = Date.now().toString(36).slice(-4);
      const copyClassesFrom = input.copyClassesFrom
        ? normalizeYearKey(input.copyClassesFrom)
        : '';
      const copyTeachersFrom = input.copyTeachersFrom
        ? normalizeYearKey(input.copyTeachersFrom)
        : '';

      const clonedClasses = copyClassesFrom
        ? cloneClassesForSession(
            filterPortalDataByAcademicYear(current, copyClassesFrom, currentDefault).classes,
            created.year,
            suffix
          )
        : [];
      const clonedTeachers = copyTeachersFrom
        ? cloneTeachersForSession(
            filterPortalDataByAcademicYear(current, copyTeachersFrom, currentDefault).teachers,
            created.year,
            suffix
          )
        : [];

      persistRecord('academicSessions', created.id, created);
      clonedClasses.forEach((cls) => persistRecord('classes', cls.id, cls));
      clonedTeachers.forEach((tch) => persistRecord('teachers', tch.id, tch));

      setState((prev) => ({
        ...prev,
        academicSessions: [
          created,
          ...prev.academicSessions.filter((s) => normalizeYearKey(s.year) !== created.year),
        ],
        classes: [...prev.classes, ...clonedClasses],
        teachers: [...prev.teachers, ...clonedTeachers],
        auditLogs: appendAndPersistLog(
          prev,
          actorName,
          'principal',
          'institution',
          'নতুন শিক্ষাবর্ষ তৈরি',
          'কাঠামো',
          `নতুন শিক্ষাবর্ষ ${created.year} (${created.label}) তৈরি হয়েছে।` +
            (clonedClasses.length > 0
              ? ` ${copyClassesFrom} থেকে ${clonedClasses.length}টি শ্রেণি কপি করা হয়েছে।`
              : '') +
            (clonedTeachers.length > 0
              ? ` ${copyTeachersFrom} থেকে ${clonedTeachers.length}জন শিক্ষক কপি করা হয়েছে।`
              : ''),
          created.year
        ),
      }));

      if (input.makeActive !== false) {
        setSelectedAcademicYear(created.year);
      }

      return { ok: true, session: created };
    },
    deleteAcademicSession: (id) => {
      const target = stateRef.current.academicSessions.find((s) => s.id === id);
      if (!target || target.isDefault) return;
      deleteRecord('academicSessions', id);
      setState((prev) => ({
        ...prev,
        academicSessions: prev.academicSessions.filter((s) => s.id !== id),
      }));
      if (normalizeYearKey(selectedYearRef.current) === normalizeYearKey(target.year)) {
        setSelectedAcademicYear(defaultAcademicYear);
      }
    },
    isFirebaseMode,
    activeInstitutionId,
    syncLoading,
    syncError,

    logEvent: (entry) =>
      setState((prev) => ({
        ...prev,
        auditLogs: appendAndPersistLog(
          prev,
          entry.actor,
          entry.role,
          entry.scope,
          entry.action,
          entry.category,
          entry.detail
        ),
      })),

    updateInstitutionStatus: (id, status, note) =>
      setState((prev) => {
        const target = prev.institutions.find((i) => i.id === id);
        if (!target) return prev;
        return {
          ...prev,
          institutions: prev.institutions.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status,
                  rejectionReason: note?.rejectionReason ?? item.rejectionReason,
                  infoRequestNote: note?.infoRequestNote ?? item.infoRequestNote,
                }
              : item
          ),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'super-admin',
            'platform',
            `প্রতিষ্ঠান অবস্থা: ${status}`,
            'অনুমোদন',
            `${target.name} (${target.institutionId}) — ${note?.rejectionReason || note?.infoRequestNote || status}`
          ),
        };
      }),

    updateInstitutionDetails: (id, patch) =>
      setState((prev) => ({
        ...prev,
        institutions: prev.institutions.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        ),
      })),

    updateUserStatus: (id, status) =>
      setState((prev) => {
        const target = prev.users.find((u) => u.id === id);
        if (!target) return prev;
        return {
          ...prev,
          users: prev.users.map((u) => (u.id === id ? { ...u, status } : u)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'super-admin',
            'platform',
            `ইউজার অবস্থা পরিবর্তন: ${status}`,
            'ব্যবহারকারী',
            `${target.name} (${target.userId}) অ্যাকাউন্ট ${status} করা হয়েছে।`
          ),
        };
      }),

    resetUserPassword: (id) =>
      setState((prev) => {
        const target = prev.users.find((u) => u.id === id);
        if (!target) return prev;
        return {
          ...prev,
          users: prev.users.map((u) =>
            u.id === id
              ? { ...u, failedAttempts: 0, status: u.status === 'Locked' ? 'Active' : u.status }
              : u
          ),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'super-admin',
            'platform',
            'পাসওয়ার্ড রিসেট',
            'নিরাপত্তা',
            `${target.name} (${target.email})-এর জন্য অস্থায়ী পাসওয়ার্ড রিসেট লিংক প্রস্তুত।`
          ),
        };
      }),

    addNotice: (notice) =>
      setState((prev) => {
        const created: NoticeRecord = {
          ...notice,
          id: `n-${Date.now()}`,
          ...(notice.scope === 'institution'
            ? { academicYear: notice.academicYear || selectedYearRef.current }
            : {}),
        };
        if (notice.scope === 'institution') {
          persistRecord('notices', created.id, created);
        }
        return {
          ...prev,
          notices: [created, ...prev.notices],
          auditLogs: appendAndPersistLog(
            prev,
            notice.author,
            notice.scope === 'platform' ? 'super-admin' : 'principal',
            notice.scope,
            'নতুন নোটিশ প্রকাশ',
            'কাঠামো',
            `"${notice.title}" নোটিশ (${notice.status}) যোগ করা হয়েছে।`
          ),
        };
      }),

    updateNotice: (id, patch) =>
      setState((prev) => {
        const target = prev.notices.find((n) => n.id === id);
        const updated = target ? { ...target, ...patch } : null;
        if (updated && updated.scope === 'institution') {
          persistRecord('notices', id, updated);
        }
        return {
          ...prev,
          notices: prev.notices.map((n) => (n.id === id ? { ...n, ...patch } : n)),
        };
      }),

    deleteNotice: (id) => {
      deleteRecord('notices', id);
      setState((prev) => ({
        ...prev,
        notices: prev.notices.filter((n) => n.id !== id),
      }));
    },

    addClass: (name, code, level) =>
      setState((prev) => {
        const created: ClassRecord = {
          id: `cls-${Date.now()}`,
          name,
          code,
          level,
          sections: [],
          subjects: [],
          academicYear: selectedYearRef.current,
        };
        persistRecord('classes', created.id, created);
        return {
          ...prev,
          classes: [...prev.classes, created],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'নতুন শ্রেণি তৈরি',
            'কাঠামো',
            `${name} (${code}) শ্রেণি যুক্ত করা হয়েছে।`
          ),
        };
      }),

    addSection: (classId, name, code, capacity) =>
      setState((prev) => {
        const nextClasses = prev.classes.map((c) =>
          c.id === classId
            ? {
                ...c,
                sections: [
                  ...c.sections,
                  {
                    id: `sec-${Date.now()}`,
                    name,
                    code,
                    capacity,
                    studentCount: 0,
                    classTeacher: 'নির্ধারিত হয়নি',
                  },
                ],
              }
            : c
        );
        const updated = nextClasses.find((c) => c.id === classId);
        if (updated) persistRecord('classes', classId, updated);
        return { ...prev, classes: nextClasses };
      }),

    addSubject: (classId, subject) =>
      setState((prev) => {
        const nextClasses = prev.classes.map((c) =>
          c.id === classId
            ? { ...c, subjects: [...c.subjects, { ...subject, id: `sub-${Date.now()}` }] }
            : c
        );
        const updated = nextClasses.find((c) => c.id === classId);
        if (updated) persistRecord('classes', classId, updated);
        return { ...prev, classes: nextClasses };
      }),

    deleteSubject: (classId, subjectId) =>
      setState((prev) => {
        const nextClasses = prev.classes.map((c) =>
          c.id === classId
            ? { ...c, subjects: c.subjects.filter((s) => s.id !== subjectId) }
            : c
        );
        const updated = nextClasses.find((c) => c.id === classId);
        if (updated) persistRecord('classes', classId, updated);
        return { ...prev, classes: nextClasses };
      }),

    addTeacher: (teacher) =>
      setState((prev) => {
        const created: TeacherRecord = {
          ...teacher,
          id: `tch-${Date.now()}`,
          teacherId: `TCH-${205 + prev.teachers.length}`,
          assignments: [],
          academicYear: teacher.academicYear || selectedYearRef.current,
        };
        persistRecord('teachers', created.id, created);
        return {
          ...prev,
          teachers: [...prev.teachers, created],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'নতুন শিক্ষক যুক্ত',
            'ব্যবহারকারী',
            `${teacher.name} (${teacher.department}) শিক্ষক তালিকায় যুক্ত।`
          ),
        };
      }),

    createTeacherWithAuth: async (teacher, password, confirmPassword) => {
      if (!activeInstitutionId || !firebaseUser) {
        throw new Error('শিক্ষক যুক্ত করতে অনুমোদিত অধ্যক্ষ বা সেক্রেটারি অ্যাকাউন্ট দিয়ে লগইন থাকতে হবে।');
      }
      const current = stateRef.current;
      const email = teacher.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('শিক্ষকের জন্য সঠিক ইমেইল ঠিকানা লিখুন।');
      }

      const recordId = `tch-${Date.now()}`;
      const teacherCode = `TCH-${205 + current.teachers.length}`;
      const effectiveYear = teacher.academicYear || selectedYearRef.current;

      const idToken = await firebaseUser.getIdToken();
      const apiRes = await createTeacherAccount(idToken, {
        id: recordId,
        teacherId: teacherCode,
        name: teacher.name.trim(),
        designation: teacher.designation,
        department: teacher.department,
        qualification: teacher.qualification,
        phone: teacher.phone.trim(),
        email,
        ...(teacher.photoUrl ? { photoUrl: teacher.photoUrl } : {}),
        academicYear: effectiveYear,
        password,
        confirmPassword,
      });
      if (!apiRes.ok) {
        throw new Error(apiRes.message);
      }

      const createdTeacher: TeacherRecord = apiRes.data?.teacher
        ? (apiRes.data.teacher as unknown as TeacherRecord)
        : {
            ...teacher,
            email,
            id: recordId,
            teacherId: teacherCode,
            assignments: [],
            accountStatus: 'Active',
            academicYear: effectiveYear,
          };

      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.some((t) => t.id === createdTeacher.id)
          ? prev.teachers
          : [...prev.teachers, createdTeacher],
      }));

      return {
        teacher: createdTeacher,
        message: apiRes.message,
      };
    },

    assignTeacher: (teacherId, assignment) =>
      setState((prev) => {
        const nextTeachers = prev.teachers.map((t) =>
          t.id === teacherId ? { ...t, assignments: [...t.assignments, assignment] } : t
        );
        const updatedTeacher = nextTeachers.find((t) => t.id === teacherId);
        if (updatedTeacher) {
          persistRecord('teachers', teacherId, updatedTeacher);
        }
        return {
          ...prev,
          teachers: nextTeachers,
          auditLogs: updatedTeacher
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'শিক্ষক ক্লাস-বিষয় বণ্টন',
                'ব্যবহারকারী',
                `${updatedTeacher.name} → ${assignment.className} · ${assignment.section} (${assignment.subject})`
              )
            : prev.auditLogs,
        };
      }),

    assignTeacherBulk: (teacherId, incoming) =>
      setState((prev) => {
        const target = prev.teachers.find((t) => t.id === teacherId);
        if (!target || incoming.length === 0) return prev;
        const merged = mergeTeacherAssignments(target.assignments, incoming);
        const updatedTeacher: TeacherRecord = { ...target, assignments: merged };
        persistRecord('teachers', teacherId, updatedTeacher);
        return {
          ...prev,
          teachers: prev.teachers.map((t) => (t.id === teacherId ? updatedTeacher : t)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষক একাধিক ক্লাস-বিষয় বণ্টন',
            'ব্যবহারকারী',
            `${updatedTeacher.name} → ${incoming.length} টি শ্রেণি/শাখা/বিষয় যুক্ত করা হয়েছে।`
          ),
        };
      }),

    setTeacherAssignments: (teacherId, nextAssignments, note) =>
      setState((prev) => {
        const target = prev.teachers.find((t) => t.id === teacherId);
        if (!target) return prev;
        const updatedTeacher: TeacherRecord = { ...target, assignments: nextAssignments };
        persistRecord('teachers', teacherId, updatedTeacher);
        return {
          ...prev,
          teachers: prev.teachers.map((t) => (t.id === teacherId ? updatedTeacher : t)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষক বণ্টন হালনাগাদ',
            'ব্যবহারকারী',
            note || `${updatedTeacher.name}-এর দায়িত্ব তালিকা হালনাগাদ করা হয়েছে।`
          ),
        };
      }),

    upgradeAcademicYearStructure: ({
      sourceYear,
      targetYear,
      classSelections = [],
      teacherSelections = [],
    }) => {
      const current = stateRef.current;
      const defaultYear = normalizeYearKey(current.settings.academicYear) || '২০২৬';
      const normSrc = normalizeYearKey(sourceYear);
      const normTarget = normalizeYearKey(targetYear);
      const suffix = Date.now().toString(36).slice(-5);

      const srcScoped = filterPortalDataByAcademicYear(current, normSrc, defaultYear);
      const targetScoped = filterPortalDataByAcademicYear(current, normTarget, defaultYear);

      const clsRes =
        classSelections.length > 0
          ? buildUpgradedClassesForYear({
              sourceClasses: srcScoped.classes,
              existingTargetClasses: targetScoped.classes,
              selections: classSelections,
              targetYear: normTarget,
              suffix,
            })
          : { toCreate: [], toUpdate: [], skippedCount: 0 };

      const tchRes =
        teacherSelections.length > 0
          ? buildUpgradedTeachersForYear({
              sourceTeachers: srcScoped.teachers,
              existingTargetTeachers: targetScoped.teachers,
              selections: teacherSelections,
              targetYear: normTarget,
              suffix,
            })
          : { toCreate: [], toUpdate: [], skippedCount: 0 };

      clsRes.toCreate.forEach((c) => persistRecord('classes', c.id, c));
      clsRes.toUpdate.forEach((c) => persistRecord('classes', c.id, c));
      tchRes.toCreate.forEach((t) => persistRecord('teachers', t.id, t));
      tchRes.toUpdate.forEach((t) => persistRecord('teachers', t.id, t));

      setState((prev) => {
        const clsUpdMap = new Map(clsRes.toUpdate.map((c) => [c.id, c]));
        const tchUpdMap = new Map(tchRes.toUpdate.map((t) => [t.id, t]));
        return {
          ...prev,
          classes: [
            ...prev.classes.map((c) => clsUpdMap.get(c.id) ?? c),
            ...clsRes.toCreate,
          ],
          teachers: [
            ...prev.teachers.map((t) => tchUpdMap.get(t.id) ?? t),
            ...tchRes.toCreate,
          ],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষাবর্ষ আপগ্রেড',
            'কাঠামো',
            `${normSrc} → ${normTarget}: শ্রেণি নতুন ${clsRes.toCreate.length}/আপডেট ${clsRes.toUpdate.length}, শিক্ষক নতুন ${tchRes.toCreate.length}/আপডেট ${tchRes.toUpdate.length}।`,
            normTarget
          ),
        };
      });

      return {
        classesCreated: clsRes.toCreate.length,
        classesUpdated: clsRes.toUpdate.length,
        teachersCreated: tchRes.toCreate.length,
        teachersUpdated: tchRes.toUpdate.length,
        skippedCount: clsRes.skippedCount + tchRes.skippedCount,
      };
    },

    admitStudent: (student) =>
      setState((prev) => {
        const activeYear = student.academicYear || student.session || selectedYearRef.current;
        const yearEng = toEnglishDigits(normalizeYearKey(activeYear)) || '2026';
        const nextNum = prev.students.length + 901;
        const studentId = `STU-${yearEng}-${nextNum}`;
        const created: StudentRecord = {
          ...student,
          session: activeYear,
          academicYear: normalizeYearKey(activeYear),
          id: `std-${Date.now()}`,
          studentId,
          attendanceRate: 100,
        };
        persistRecord('students', created.id, created);
        return {
          ...prev,
          students: [created, ...prev.students],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষার্থী ভর্তি',
            'ব্যবহারকারী',
            `${student.name} (${studentId}) — ${student.className} · ${student.section} শাখায় ভর্তি।`
          ),
        };
      }),

    createStudentWithAuth: async (student, emailInput, password, confirmPassword) => {
      if (!activeInstitutionId || !firebaseUser) {
        throw new Error('শিক্ষার্থী ভর্তি ও অ্যাকাউন্ট তৈরি করতে অনুমোদিত অ্যাকাউন্ট দিয়ে লগইন থাকতে হবে।');
      }
      const current = stateRef.current;
      const email = emailInput.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('শিক্ষার্থীর জন্য সঠিক ইমেইল ঠিকানা লিখুন।');
      }
      if (!password || password.length < 8) {
        throw new Error('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      }
      if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        throw new Error('পাসওয়ার্ডে অন্তত একটি ইংরেজি অক্ষর এবং একটি সংখ্যা থাকতে হবে।');
      }
      if (password !== confirmPassword) {
        throw new Error('পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }

      const activeYear = student.academicYear || student.session || selectedYearRef.current;
      const yearEng = toEnglishDigits(normalizeYearKey(activeYear)) || '2026';
      const nextNum = current.students.length + 901;
      const recordId = `std-${Date.now()}`;
      const studentId = `STU-${yearEng}-${nextNum}`;

      const idToken = await firebaseUser.getIdToken();
      const apiRes = await createStudentAccount(idToken, {
        id: recordId,
        studentId,
        name: student.name,
        roll: student.roll,
        className: student.className,
        section: student.section,
        group: student.group,
        session: activeYear,
        academicYear: normalizeYearKey(activeYear),
        dob: student.dob,
        gender: student.gender,
        fatherName: student.fatherName,
        motherName: student.motherName,
        guardianName: student.guardianName,
        guardianPhone: student.guardianPhone,
        address: student.address,
        previousSchool: student.previousSchool,
        fourthSubject: student.fourthSubject,
        bloodGroup: (student as StudentRecord & { bloodGroup?: string }).bloodGroup,
        photoUrl: student.photoUrl,
        email,
        password,
        confirmPassword,
      });
      if (!apiRes.ok) {
        throw new Error(apiRes.message);
      }

      const createdStudent: StudentRecord = {
        ...student,
        ...(apiRes.data?.student as Partial<StudentRecord> | undefined),
        id: recordId,
        studentId: String((apiRes.data?.student as Record<string, unknown> | undefined)?.studentId || studentId),
        session: activeYear,
        academicYear: normalizeYearKey(activeYear),
        email,
        accountStatus: 'Active',
        emailVerified: true,
        attendanceRate: 100,
      };

      setState((prev) => ({
        ...prev,
        students: prev.students.some((s) => s.id === createdStudent.id)
          ? prev.students
          : [createdStudent, ...prev.students],
      }));

      return {
        student: createdStudent,
        message: apiRes.message,
      };
    },

    updateStudentStatus: (id, status) =>
      setState((prev) => {
        const nextStudents = prev.students.map((s) => (s.id === id ? { ...s, status } : s));
        const updated = nextStudents.find((s) => s.id === id);
        if (updated) persistRecord('students', id, updated);
        return { ...prev, students: nextStudents };
      }),

    promoteStudent: (id, nextClass) =>
      setState((prev) => {
        const nextStudents = prev.students.map((s) =>
          s.id === id ? { ...s, className: nextClass } : s
        );
        const updated = nextStudents.find((s) => s.id === id);
        if (updated) persistRecord('students', id, updated);
        return { ...prev, students: nextStudents };
      }),



    addExam: (exam) =>
      setState((prev) => {
        const activeYear = exam.academicYear || selectedYearRef.current;
        const created: ExamRecord = {
          ...exam,
          academicYear: normalizeYearKey(activeYear),
          id: `exm-${Date.now()}`,
          admitPublished: false,
          resultStatus: 'Draft',
        };
        persistRecord('exams', created.id, created);
        return {
          ...prev,
          exams: [created, ...prev.exams],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'নতুন পরীক্ষা তৈরি',
            'কাঠামো',
            `${exam.name} (${exam.className} শ্রেণি) তৈরি করা হয়েছে।`
          ),
        };
      }),

    saveExamWithConfig: (exam, historyNote) =>
      setState((prev) => {
        const exists = prev.exams.some((e) => e.id === exam.id);
        const legacy =
          exam.classConfigs && exam.classConfigs.length > 0
            ? deriveLegacyExamFields(exam.classConfigs)
            : {
                className: exam.className,
                sections: exam.sections,
                subjects: exam.subjects,
                routine: exam.routine,
              };

        const examCode =
          exam.examCode ||
          generateExamCode(
            exam.type,
            exam.academicYear || prev.settings.academicYear,
            prev.exams.length
          );

        const nextHistory = [
          { at: nowLabel(), by: actorName, note: historyNote },
          ...(exam.configHistory ?? []),
        ];

        const savedExam: ExamRecord = {
          ...exam,
          ...legacy,
          academicYear: normalizeYearKey(exam.academicYear || selectedYearRef.current),
          examCode,
          resultStatus:
            exam.examStatus === 'Published' ? 'Published' : exam.resultStatus ?? 'Draft',
          publishedAt:
            exam.examStatus === 'Published'
              ? exam.publishedAt || 'আজ (প্রকাশিত)'
              : exam.publishedAt,
          configHistory: nextHistory,
        };

        persistRecord('exams', savedExam.id, savedExam);

        const nextExams = exists
          ? prev.exams.map((e) => (e.id === exam.id ? savedExam : e))
          : [savedExam, ...prev.exams];

        // Sync mark sheets for every configured class + section + subject
        let nextMarkSheets = [...prev.markSheets];
        if (savedExam.classConfigs) {
          savedExam.classConfigs.forEach((cc) => {
            cc.sections.forEach((sectionName) => {
              const matchingStudents = prev.students.filter(
                (st) => st.className === cc.className && st.section === sectionName
              );
              cc.subjects.forEach((sub) => {
                const components = getActiveComponents(sub);
                const writtenMax =
                  sub.pattern === 'written_only'
                    ? sub.written.fullMarks
                    : sub.cq.enabled
                      ? sub.cq.fullMarks
                      : 0;
                const mcqMax = sub.mcq.enabled ? sub.mcq.fullMarks : 0;
                const practicalMax = sub.practical.enabled ? sub.practical.fullMarks : 0;

                const matchedTeacher = prev.teachers.find(
                  (t) =>
                    t.name.trim() === (sub.assignedTeacher || '').trim() ||
                    t.assignments.some(
                      (a) =>
                        a.className === cc.className &&
                        a.section === sectionName &&
                        a.subject === sub.subjectName
                    )
                );

                const existingIdx = nextMarkSheets.findIndex(
                  (ms) =>
                    ms.examId === savedExam.id &&
                    ms.className === cc.className &&
                    ms.section === sectionName &&
                    ms.subject === sub.subjectName
                );

                if (existingIdx >= 0) {
                  const updatedSheet: MarkSheetRecord = {
                    ...nextMarkSheets[existingIdx],
                    teacherName:
                      sub.assignedTeacher ||
                      matchedTeacher?.name ||
                      nextMarkSheets[existingIdx].teacherName,
                    teacherUid: matchedTeacher?.uid || nextMarkSheets[existingIdx].teacherUid,
                    fullMarks: sub.totalFullMarks,
                    passMarks: sub.totalPassMarks,
                    writtenMax,
                    mcqMax,
                    practicalMax,
                    passingSystem: sub.passingSystem,
                    pattern: sub.pattern,
                    components,
                  };
                  nextMarkSheets[existingIdx] = updatedSheet;
                  persistRecord('markSheets', updatedSheet.id, updatedSheet);
                } else {
                  const createdSheet: MarkSheetRecord = {
                    id: `mk-${savedExam.id}-${cc.classId}-${sectionName}-${sub.subjectCode}-${Date.now().toString(36).slice(-3)}`,
                    examId: savedExam.id,
                    className: cc.className,
                    section: sectionName,
                    subject: sub.subjectName,
                    teacherName:
                      sub.assignedTeacher || matchedTeacher?.name || 'নির্ধারিত শিক্ষক',
                    teacherUid: matchedTeacher?.uid,
                    fullMarks: sub.totalFullMarks,
                    passMarks: sub.totalPassMarks,
                    writtenMax,
                    mcqMax,
                    practicalMax,
                    passingSystem: sub.passingSystem,
                    pattern: sub.pattern,
                    components,
                    status: 'Draft',
                    updatedAt: 'আজ',
                    academicYear: savedExam.academicYear,
                    rows: matchingStudents.map((st) => ({
                      studentId: st.studentId,
                      studentName: st.name,
                      roll: st.roll,
                      written: 0,
                      mcq: 0,
                      practical: 0,
                      customScores: {},
                      absent: false,
                    })),
                    history: [
                      {
                        at: nowLabel(),
                        by: actorName,
                        note: `পরীক্ষা কনফিগারেশন থেকে নম্বরপত্র স্বয়ংক্রিয়ভাবে প্রস্তুত (${savedExam.name})`,
                      },
                    ],
                  };
                  nextMarkSheets = [...nextMarkSheets, createdSheet];
                  persistRecord('markSheets', createdSheet.id, createdSheet);
                }
              });
            });
          });
        }

        return {
          ...prev,
          exams: nextExams,
          markSheets: nextMarkSheets,
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            exists ? 'পরীক্ষা কনফিগারেশন হালনাগাদ' : 'নতুন পরীক্ষা তৈরি',
            'কাঠামো',
            `${savedExam.name} (${examCode}) — ${historyNote}`
          ),
        };
      }),

    regenerateAdmitCard: (examId) =>
      setState((prev) => {
        const target = prev.exams.find((e) => e.id === examId);
        if (!target) return prev;
        const nextVersion = (target.admitVersion ?? 1) + 1;
        const updatedExam: ExamRecord = {
          ...target,
          admitVersion: nextVersion,
          admitGeneratedAt: nowLabel(),
        };
        persistRecord('exams', examId, updatedExam);
        return {
          ...prev,
          exams: prev.exams.map((ex) => (ex.id === examId ? updatedExam : ex)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'প্রবেশপত্র পুনঃতৈরি',
            'কাঠামো',
            `${target.name} — প্রবেশপত্র সংস্করণ v${nextVersion} জেনারেট করা হয়েছে।`
          ),
        };
      }),

    updateStudentAdmitDetails: (studentId, patch) =>
      setState((prev) => {
        const nextStudents = prev.students.map((s) =>
          s.id === studentId || s.studentId === studentId ? { ...s, ...patch } : s
        );
        const updated = nextStudents.find((s) => s.id === studentId || s.studentId === studentId);
        if (updated) persistRecord('students', updated.id, updated);
        return {
          ...prev,
          students: nextStudents,
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'প্রবেশপত্রের তথ্য সংশোধন',
            'ব্যবহারকারী',
            `শিক্ষার্থী ${patch.name ?? studentId}-এর প্রবেশপত্র সংক্রান্ত তথ্য হালনাগাদ করা হয়েছে।`
          ),
        };
      }),

    toggleAdmitPublished: (examId) =>
      setState((prev) => {
        const target = prev.exams.find((ex) => ex.id === examId);
        if (!target) return prev;
        const updated: ExamRecord = { ...target, admitPublished: !target.admitPublished };
        persistRecord('exams', examId, updated);
        return {
          ...prev,
          exams: prev.exams.map((ex) => (ex.id === examId ? updated : ex)),
        };
      }),

    updateExamResultStatus: (examId, status) =>
      setState((prev) => {
        const target = prev.exams.find((e) => e.id === examId);
        if (!target) return prev;
        const updated: ExamRecord = {
          ...target,
          resultStatus: status,
          publishedAt: status === 'Published' ? 'আজ (প্রকাশিত)' : target.publishedAt,
        };
        persistRecord('exams', examId, updated);
        return {
          ...prev,
          exams: prev.exams.map((ex) => (ex.id === examId ? updated : ex)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            `ফলাফল অবস্থা: ${status}`,
            'ফলাফল',
            `${target.name} (${target.className}) ফলাফল ${status} করা হয়েছে।`
          ),
        };
      }),

    updateMarkSheet: (sheetId, rows, status, actor, note) =>
      setState((prev) => {
        const target = prev.markSheets.find((ms) => ms.id === sheetId);
        if (!target) return prev;
        const updated: MarkSheetRecord = {
          ...target,
          rows,
          status,
          updatedAt: 'আজ',
          returnNote: undefined,
          history: [{ at: nowLabel(), by: actor, note }, ...target.history],
        };
        persistRecord('markSheets', sheetId, updated);
        return {
          ...prev,
          markSheets: prev.markSheets.map((ms) => (ms.id === sheetId ? updated : ms)),
          auditLogs: appendAndPersistLog(
            prev,
            actor,
            roleId === 'principal' ? 'principal' : 'teacher',
            'institution',
            `নম্বরপত্র হালনাগাদ (${status})`,
            'নম্বর',
            `${target.subject} (${target.className} · ${target.section}) — ${note}`
          ),
        };
      }),

    saveMarkSheetRecord: (sheet, actor, note) =>
      setState((prev) => {
        const exists = prev.markSheets.some((ms) => ms.id === sheet.id);
        const parentExam = prev.exams.find((e) => e.id === sheet.examId);
        const saved: MarkSheetRecord = {
          ...sheet,
          academicYear:
            sheet.academicYear || parentExam?.academicYear || selectedYearRef.current,
          updatedAt: 'আজ',
          returnNote: undefined,
          history: [{ at: nowLabel(), by: actor, note }, ...(sheet.history ?? [])],
        };
        persistRecord('markSheets', saved.id, saved);
        return {
          ...prev,
          markSheets: exists
            ? prev.markSheets.map((ms) => (ms.id === saved.id ? saved : ms))
            : [...prev.markSheets, saved],
          auditLogs: appendAndPersistLog(
            prev,
            actor,
            roleId === 'principal' ? 'principal' : 'teacher',
            'institution',
            `নম্বরপত্র সংরক্ষণ (${saved.status})`,
            'নম্বর',
            `${saved.subject} (${saved.className} · ${saved.section}) — ${note}`
          ),
        };
      }),

    returnMarkSheet: (sheetId, reason) =>
      setState((prev) => {
        const target = prev.markSheets.find((m) => m.id === sheetId);
        if (!target) return prev;
        const updated: MarkSheetRecord = {
          ...target,
          status: 'Returned',
          returnNote: reason,
          updatedAt: 'আজ',
          history: [
            { at: nowLabel(), by: actorName, note: `সংশোধনের জন্য ফেরত: ${reason}` },
            ...target.history,
          ],
        };
        persistRecord('markSheets', sheetId, updated);
        return {
          ...prev,
          markSheets: prev.markSheets.map((ms) => (ms.id === sheetId ? updated : ms)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'নম্বরপত্র ফেরত',
            'নম্বর',
            `${target.subject} (${target.className} · ${target.section}) — ${reason}`
          ),
        };
      }),

    addAssignment: (assignment) =>
      setState((prev) => {
        const matchingStudents = prev.students.filter(
          (s) => s.className === assignment.className && s.section === assignment.section
        );
        const created: AssignmentRecord = {
          ...assignment,
          academicYear: assignment.academicYear || selectedYearRef.current,
          id: `asg-${Date.now()}`,
          submissions: matchingStudents.map((s) => ({
            studentId: s.studentId,
            studentName: s.name,
            roll: s.roll,
            status: 'Pending',
          })),
        };
        persistRecord('assignments', created.id, created);
        return {
          ...prev,
          assignments: [created, ...prev.assignments],
        };
      }),

    deleteAssignment: (id) => {
      deleteRecord('assignments', id);
      setState((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => a.id !== id),
      }));
    },

    gradeSubmission: (assignmentId, studentId, marks, feedback, status) =>
      setState((prev) => {
        const target = prev.assignments.find((a) => a.id === assignmentId);
        if (!target) return prev;
        const updated: AssignmentRecord = {
          ...target,
          submissions: target.submissions.map((sub) =>
            sub.studentId === studentId ? { ...sub, marks, feedback, status } : sub
          ),
        };
        persistRecord('assignments', assignmentId, updated);
        return {
          ...prev,
          assignments: prev.assignments.map((a) => (a.id === assignmentId ? updated : a)),
        };
      }),

    submitStudentAssignment: (assignmentId, studentId, answerText, attachment) =>
      setState((prev) => {
        const target = prev.assignments.find((a) => a.id === assignmentId);
        if (!target) return prev;
        const exists = target.submissions.some((s) => s.studentId === studentId);
        const student = prev.students.find((st) => st.studentId === studentId);
        const updated: AssignmentRecord =
          !exists && student
            ? {
                ...target,
                submissions: [
                  ...target.submissions,
                  {
                    studentId,
                    studentName: student.name,
                    roll: student.roll,
                    answerText,
                    attachment,
                    submittedAt: nowLabel(),
                    status: 'Submitted',
                  },
                ],
              }
            : {
                ...target,
                submissions: target.submissions.map((sub) =>
                  sub.studentId === studentId
                    ? {
                        ...sub,
                        answerText,
                        attachment: attachment || sub.attachment,
                        submittedAt: nowLabel(),
                        status: 'Submitted',
                      }
                    : sub
                ),
              };
        persistRecord('assignments', assignmentId, updated);
        return {
          ...prev,
          assignments: prev.assignments.map((a) => (a.id === assignmentId ? updated : a)),
        };
      }),

    saveResultConfig: (config) => {
      const normalized: ResultCalculationConfig = {
        ...config,
        academicYear: normalizeYearKey(config.academicYear || selectedYearRef.current),
        updatedAt: new Date().toLocaleDateString('bn-BD'),
      };
      persistRecord('resultConfigs', normalized.id, normalized);
      setState((prev) => {
        const exists = prev.resultConfigs.some((c) => c.id === normalized.id);
        const nextList = exists
          ? prev.resultConfigs.map((c) => (c.id === normalized.id ? normalized : c))
          : [normalized, ...prev.resultConfigs];
        return {
          ...prev,
          resultConfigs: nextList,
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            exists ? 'রেজাল্ট ক্যালকুলেশন হালনাগাদ' : 'নতুন রেজাল্ট ক্যালকুলেশন তৈরি',
            'ফলাফল',
            `"${normalized.name}" (${normalized.className} · ${normalized.academicYear}) সংরক্ষিত হয়েছে।`
          ),
        };
      });
    },

    deleteResultConfig: (id) => {
      deleteRecord('resultConfigs', id);
      setState((prev) => {
        const target = prev.resultConfigs.find((c) => c.id === id);
        return {
          ...prev,
          resultConfigs: prev.resultConfigs.filter((c) => c.id !== id),
          auditLogs: target
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'রেজাল্ট ক্যালকুলেশন মুছে ফেলা',
                'ফলাফল',
                `"${target.name}" কনফিগারেশন মুছে ফেলা হয়েছে।`
              )
            : prev.auditLogs,
        };
      });
    },

    applyResultConfigToExam: (configId, examId) => {
      setState((prev) => {
        const targetCfg = prev.resultConfigs.find((c) => c.id === configId);
        const targetExam = prev.exams.find((e) => e.id === examId);
        if (!targetCfg || !targetExam) return prev;
        const nextList = prev.resultConfigs.map((c) => {
          if (c.id === configId) {
            const updated: ResultCalculationConfig = {
              ...c,
              appliedExamId: examId,
              isActive: true,
              updatedAt: new Date().toLocaleDateString('bn-BD'),
            };
            persistRecord('resultConfigs', updated.id, updated);
            return updated;
          }
          if (c.appliedExamId === examId && c.className === targetCfg.className) {
            const cleared: ResultCalculationConfig = { ...c, appliedExamId: undefined };
            persistRecord('resultConfigs', cleared.id, cleared);
            return cleared;
          }
          return c;
        });
        return {
          ...prev,
          resultConfigs: nextList,
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'পরীক্ষায় রেজাল্ট কনফিগারেশন প্রয়োগ',
            'ফলাফল',
            `"${targetCfg.name}" কনফিগারেশন "${targetExam.name}" পরীক্ষায় প্রয়োগ করা হয়েছে।`
          ),
        };
      });
    },

    saveResultTable: (table) => {
      const normalized: ResultTableTemplate = {
        ...table,
        academicYear: normalizeYearKey(table.academicYear || selectedYearRef.current),
        updatedAt: new Date().toLocaleDateString('bn-BD'),
      };
      persistRecord('resultTables', normalized.id, normalized);
      setState((prev) => {
        const exists = prev.resultTables.some((t) => t.id === normalized.id);
        const nextList = exists
          ? prev.resultTables.map((t) => (t.id === normalized.id ? normalized : t))
          : [normalized, ...prev.resultTables];
        return {
          ...prev,
          resultTables: nextList,
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            exists ? 'রেজাল্ট টেবিল হালনাগাদ' : 'নতুন রেজাল্ট টেবিল তৈরি',
            'ফলাফল',
            `"${normalized.name}" (${normalized.className} · শাখা ${normalized.section}) সংরক্ষিত হয়েছে।`
          ),
        };
      });
    },

    deleteResultTable: (id) => {
      deleteRecord('resultTables', id);
      setState((prev) => {
        const target = prev.resultTables.find((t) => t.id === id);
        return {
          ...prev,
          resultTables: prev.resultTables.filter((t) => t.id !== id),
          auditLogs: target
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'রেজাল্ট টেবিল মুছে ফেলা',
                'ফলাফল',
                `"${target.name}" (${target.className} · শাখা ${target.section}) মুছে ফেলা হয়েছে।`
              )
            : prev.auditLogs,
        };
      });
    },

    saveSettings: (next) => {
      if (activeInstitutionId) {
        void putInstitutionSettings(activeInstitutionId, next).catch((err) => {
          setSyncError(err instanceof Error ? err.message : 'সেটিংস সংরক্ষণ ব্যর্থ হয়েছে।');
        });
      }
      setState((prev) => ({
        ...prev,
        settings: next,
        auditLogs: appendAndPersistLog(
          prev,
          actorName,
          'principal',
          'institution',
          'স্কুল সেটিংস হালনাগাদ',
          'কাঠামো',
          `${next.schoolName} — শিক্ষাবর্ষ ${next.academicYear} সেটিংস সংরক্ষিত।`
        ),
      }));
    },

    updateTeacher: (id, patch) =>
      setState((prev) => {
        const target = prev.teachers.find((t) => t.id === id);
        if (!target) return prev;
        const updated: TeacherRecord = { ...target, ...patch };
        persistRecord('teachers', id, updated);
        return {
          ...prev,
          teachers: prev.teachers.map((t) => (t.id === id ? updated : t)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষক তথ্য হালনাগাদ',
            'ব্যবহারকারী',
            `${updated.name} (${updated.teacherId}) এর তথ্য হালনাগাদ করা হয়েছে।`
          ),
        };
      }),

    deleteTeacher: (id) => {
      deleteRecord('teachers', id);
      setState((prev) => {
        const target = prev.teachers.find((t) => t.id === id);
        return {
          ...prev,
          teachers: prev.teachers.filter((t) => t.id !== id),
          auditLogs: target
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'শিক্ষক মুছে ফেলা',
                'ব্যবহারকারী',
                `${target.name} (${target.teacherId}) তালিকা থেকে মুছে ফেলা হয়েছে।`
              )
            : prev.auditLogs,
        };
      });
    },

    updateStudent: (id, patch) =>
      setState((prev) => {
        const target = prev.students.find((s) => s.id === id);
        if (!target) return prev;
        const updated: StudentRecord = { ...target, ...patch };
        persistRecord('students', id, updated);
        return {
          ...prev,
          students: prev.students.map((s) => (s.id === id ? updated : s)),
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষার্থী তথ্য হালনাগাদ',
            'ব্যবহারকারী',
            `${updated.name} (${updated.studentId}) এর তথ্য হালনাগাদ করা হয়েছে।`
          ),
        };
      }),

    deleteStudent: (id) => {
      deleteRecord('students', id);
      setState((prev) => {
        const target = prev.students.find((s) => s.id === id);
        return {
          ...prev,
          students: prev.students.filter((s) => s.id !== id),
          auditLogs: target
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'শিক্ষার্থী মুছে ফেলা',
                'ব্যবহারকারী',
                `${target.name} (${target.studentId}) তালিকা থেকে মুছে ফেলা হয়েছে।`
              )
            : prev.auditLogs,
        };
      });
    },

    deleteClass: (id) => {
      deleteRecord('classes', id);
      setState((prev) => {
        const target = prev.classes.find((c) => c.id === id);
        return {
          ...prev,
          classes: prev.classes.filter((c) => c.id !== id),
          auditLogs: target
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'শ্রেণি মুছে ফেলা',
                'কাঠামো',
                `${target.name} শ্রেণি মুছে ফেলা হয়েছে।`
              )
            : prev.auditLogs,
        };
      });
    },

    deleteExam: (id) => {
      deleteRecord('exams', id);
      setState((prev) => {
        const target = prev.exams.find((e) => e.id === id);
        return {
          ...prev,
          exams: prev.exams.filter((e) => e.id !== id),
          auditLogs: target
            ? appendAndPersistLog(
                prev,
                actorName,
                'principal',
                'institution',
                'পরীক্ষা মুছে ফেলা',
                'কাঠামো',
                `${target.name} পরীক্ষা মুছে ফেলা হয়েছে।`
              )
            : prev.auditLogs,
        };
      });
    },

    saveStudentAttendance: (record) => {
      persistRecord('studentAttendance', record.id, record);
      setState((prev) => {
        const exists = prev.studentAttendance.some((a) => a.id === record.id);
        return {
          ...prev,
          studentAttendance: exists
            ? prev.studentAttendance.map((a) => (a.id === record.id ? record : a))
            : [record, ...prev.studentAttendance],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            roleId === 'teacher' ? 'teacher' : 'principal',
            'institution',
            'শিক্ষার্থী উপস্থিতি সংরক্ষণ',
            'উপস্থিতি',
            `${record.className} শ্রেণি (শাখা ${record.section}) · তারিখ ${record.date}।`,
            record.academicYear
          ),
        };
      });
    },

    deleteStudentAttendance: (id) => {
      deleteRecord('studentAttendance', id);
      setState((prev) => ({
        ...prev,
        studentAttendance: prev.studentAttendance.filter((a) => a.id !== id),
      }));
    },

    saveTeacherAttendance: (record) => {
      persistRecord('teacherAttendance', record.id, record);
      setState((prev) => {
        const exists = prev.teacherAttendance.some((a) => a.id === record.id);
        return {
          ...prev,
          teacherAttendance: exists
            ? prev.teacherAttendance.map((a) => (a.id === record.id ? record : a))
            : [record, ...prev.teacherAttendance],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষক উপস্থিতি সংরক্ষণ',
            'উপস্থিতি',
            `তারিখ ${record.date} এর শিক্ষক উপস্থিতি হালনাগাদ।`,
            record.academicYear
          ),
        };
      });
    },

    deleteTeacherAttendance: (id) => {
      deleteRecord('teacherAttendance', id);
      setState((prev) => ({
        ...prev,
        teacherAttendance: prev.teacherAttendance.filter((a) => a.id !== id),
      }));
    },

    saveStudentFee: (record) => {
      persistRecord('studentFees', record.id, record);
      setState((prev) => {
        const exists = prev.studentFees.some((f) => f.id === record.id);
        return {
          ...prev,
          studentFees: exists
            ? prev.studentFees.map((f) => (f.id === record.id ? record : f))
            : [record, ...prev.studentFees],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষার্থী ফি হালনাগাদ',
            'অর্থায়ন',
            `${record.studentName} (${record.monthLabel} ${record.year}) — পরিশোধিত ${record.paidAmount} / ${record.dueAmount} টাকা।`,
            record.academicYear
          ),
        };
      });
    },

    deleteStudentFee: (id) => {
      deleteRecord('studentFees', id);
      setState((prev) => ({
        ...prev,
        studentFees: prev.studentFees.filter((f) => f.id !== id),
      }));
    },

    saveTeacherSalary: (record) => {
      persistRecord('teacherSalaries', record.id, record);
      setState((prev) => {
        const exists = prev.teacherSalaries.some((s) => s.id === record.id);
        return {
          ...prev,
          teacherSalaries: exists
            ? prev.teacherSalaries.map((s) => (s.id === record.id ? record : s))
            : [record, ...prev.teacherSalaries],
          auditLogs: appendAndPersistLog(
            prev,
            actorName,
            'principal',
            'institution',
            'শিক্ষক বেতন হালনাগাদ',
            'অর্থায়ন',
            `${record.teacherName} (${record.monthLabel} ${record.year}) — পরিশোধিত ${record.paidAmount} / ${record.salaryAmount} টাকা।`,
            record.academicYear
          ),
        };
      });
    },

    deleteTeacherSalary: (id) => {
      deleteRecord('teacherSalaries', id);
      setState((prev) => ({
        ...prev,
        teacherSalaries: prev.teacherSalaries.filter((s) => s.id !== id),
      }));
    },

    executeBulkPromotion: (touchedStudents, batch) => {
      touchedStudents.forEach((st) => persistRecord('students', st.id, st));
      persistRecord('promotionBatches', batch.id, batch);
      const byId = new Map(touchedStudents.map((s) => [s.id, s]));
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) => byId.get(s.id) ?? s),
        promotionBatches: [batch, ...prev.promotionBatches],
        auditLogs: appendAndPersistLog(
          prev,
          actorName,
          'principal',
          'institution',
          'বাল্ক শিক্ষার্থী প্রমোশন',
          'প্রমোশন',
          `${batch.sourceClass} (${batch.sourceYear}) → ${batch.targetClass} (${batch.targetYear}): প্রমোট ${batch.promotedCount}, রিটেন ${batch.retainedCount}, বাদ ${batch.excludedCount}।`,
          batch.targetYear
        ),
      }));
    },
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
