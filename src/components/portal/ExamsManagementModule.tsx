import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  History,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { usePortal } from '../../context/PortalContext';
import type {
  ClassExamConfig,
  ExamRecord,
  ExamStatus,
  StudentRecord,
  SubjectExamConfig,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import {
  getClassConfigKey,
  getClassConfigLabel,
  getSubjectsForClassAndSection,
  splitClassConfigsBySection,
} from '../../utils/academicFilters';
import {
  buildDefaultSubjectConfig,
  detectExamConflicts,
  detectScheduleDateWarnings,
  generateExamCode,
  getActiveComponents,
  PASSING_SYSTEM_LABELS,
  QUESTION_PATTERN_LABELS,
  validateExaminationForPublish,
} from '../../utils/examConfig';
import {
  AdmitCardPreviewModal,
  AdmitCardSheet,
  ModalShell,
  PageHeader,
  StatusBadge,
} from './PortalUI';
import { exportElementsToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import { SubjectConfigEditor } from './SubjectConfigEditor';

const EXAM_TYPES: ExamRecord['type'][] = [
  'অর্ধবার্ষিক',
  'বার্ষিক',
  'নির্বাচনী',
  'মডেল টেস্ট',
  'শ্রেণি মূল্যায়ন',
  'ক্লাস টেস্ট',
];

const EXAM_STATUSES: ExamStatus[] = ['Draft', 'Scheduled', 'Ongoing', 'Completed', 'Published'];

const WIZARD_STEPS = [
  { id: 1, label: 'সাধারণ তথ্য' },
  { id: 2, label: 'ক্লাস ও সেকশন' },
  { id: 3, label: 'বিষয় ও নম্বর বণ্টন' },
  { id: 4, label: 'পরীক্ষার সময়সূচি' },
  { id: 5, label: 'চূড়ান্ত যাচাই' },
] as const;

function buildClassConfigFromExistingExam(
  exam: ExamRecord,
  classes: ReturnType<typeof usePortal>['classes'],
  teachers: ReturnType<typeof usePortal>['teachers'],
  defaultCenter: string
): ClassExamConfig[] {
  if (exam.classConfigs && exam.classConfigs.length > 0) {
    return exam.classConfigs;
  }
  const cls = classes.find((c) => c.name === exam.className);
  if (!cls) return [];
  const defaultTeacher = teachers[0]?.name ?? '';
  const matchedSubjects = cls.subjects.filter((s) => exam.subjects.includes(s.name));
  const listToUse = matchedSubjects.length > 0 ? matchedSubjects : cls.subjects;

  return [
    {
      classId: cls.id,
      className: cls.name,
      sections: exam.sections.length > 0 ? exam.sections : cls.sections.map((s) => s.name),
      subjects: listToUse.map((sub, idx) =>
        buildDefaultSubjectConfig(
          sub,
          defaultTeacher,
          exam.startDate.includes('-') ? exam.startDate : `2026-06-${String(10 + idx * 2).padStart(2, '0')}`,
          exam.routine.find((r) => r.subject === sub.name)?.room || 'কক্ষ ২০১',
          exam.examCenter || defaultCenter
        )
      ),
    },
  ];
}

export function ExamsManagementModule() {
  const {
    exams,
    classes,
    teachers,
    students,
    settings,
    saveExamWithConfig,
    deleteExam,
    markSheets,
    toggleAdmitPublished,
    regenerateAdmitCard,
    updateStudentAdmitDetails,
    academicSessions,
    selectedAcademicYear,
  } = usePortal();

  const [subTab, setSubTab] = useState<'exams' | 'admit' | 'manage'>('exams');
  const [toast, setToast] = useState('');
  const [deleteExamTarget, setDeleteExamTarget] = useState<ExamRecord | null>(null);

  // Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [historyModalExam, setHistoryModalExam] = useState<ExamRecord | null>(null);

  // Step 1: General Info
  const [examName, setExamName] = useState('');
  const [examType, setExamType] = useState<ExamRecord['type']>('অর্ধবার্ষিক');
  const [examCode, setExamCode] = useState('');
  const [academicYear, setAcademicYear] = useState(selectedAcademicYear || settings.academicYear);
  const [session, setSession] = useState(
    academicSessions.find((s) => s.year === selectedAcademicYear)?.label || settings.session
  );
  const [startDate, setStartDate] = useState('2026-06-10');
  const [endDate, setEndDate] = useState('2026-06-25');
  const [expectedResultDate, setExpectedResultDate] = useState('2026-07-05');
  const [examCenter, setExamCenter] = useState(settings.schoolName);
  const [instructions, setInstructions] = useState(
    'পরীক্ষা শুরুর ৩০ মিনিট পূর্বে প্রবেশপত্রসহ আসন গ্রহণ করতে হবে।'
  );
  const [examStatus, setExamStatus] = useState<ExamStatus>('Draft');
  const [originalHistory, setOriginalHistory] = useState<ExamRecord['configHistory']>([]);

  // Step 2-4: Class configs
  const [classConfigs, setClassConfigs] = useState<ClassExamConfig[]>([]);
  const [activeConfigClassId, setActiveConfigClassId] = useState<string>('');
  const [activeConfigSubjectId, setActiveConfigSubjectId] = useState<string>('');

  // Admit Card tab state
  const [admitExamId, setAdmitExamId] = useState(exams[0]?.id ?? '');
  const [admitClassFilter, setAdmitClassFilter] = useState('সকল');
  const [admitSectionFilter, setAdmitSectionFilter] = useState('সকল');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [previewStudent, setPreviewStudent] = useState<StudentRecord | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  usePrintPageOrientation(showBulkModal, 'portrait', 7);
  const [editStudentTarget, setEditStudentTarget] = useState<StudentRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editRoll, setEditRoll] = useState(1);
  const [editRegNo, setEditRegNo] = useState('');
  const [bulkPdfProgress, setBulkPdfProgress] = useState<{ current: number; total: number } | null>(null);
  const [bulkPdfError, setBulkPdfError] = useState('');
  const bulkAdmitRefs = useRef<Array<HTMLDivElement | null>>([]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openCreateWizard = () => {
    const activeYr = selectedAcademicYear || settings.academicYear;
    const activeLbl =
      academicSessions.find((s) => s.year === activeYr)?.label || settings.session;
    const code = generateExamCode('অর্ধবার্ষিক', activeYr, exams.length);
    setEditingExamId(null);
    setExamName('');
    setExamType('অর্ধবার্ষিক');
    setExamCode(code);
    setAcademicYear(activeYr);
    setSession(activeLbl);
    setStartDate('2026-06-10');
    setEndDate('2026-06-25');
    setExpectedResultDate('2026-07-05');
    setExamCenter(settings.schoolName);
    setInstructions('পরীক্ষা শুরুর ৩০ মিনিট পূর্বে প্রবেশপত্রসহ আসন গ্রহণ করতে হবে।');
    setExamStatus('Draft');
    setOriginalHistory([]);
    setClassConfigs([]);
    setActiveConfigClassId('');
    setActiveConfigSubjectId('');
    setStep(1);
    setWizardOpen(true);
  };

  const openEditWizard = (exam: ExamRecord, targetStep: 1 | 2 | 3 | 4 | 5 = 1) => {
    const built = splitClassConfigsBySection(
      buildClassConfigFromExistingExam(exam, classes, teachers, settings.schoolName),
      classes
    );
    setEditingExamId(exam.id);
    setExamName(exam.name);
    setExamType(exam.type);
    setExamCode(exam.examCode || generateExamCode(exam.type, exam.academicYear || settings.academicYear, exams.length));
    setAcademicYear(exam.academicYear || settings.academicYear);
    setSession(exam.session || settings.session);
    setStartDate(exam.startDate.includes('-') ? exam.startDate : '2026-06-10');
    setEndDate(exam.endDate || '2026-06-25');
    setExpectedResultDate(exam.expectedResultDate || '2026-07-05');
    setExamCenter(exam.examCenter || settings.schoolName);
    setInstructions(exam.instructions);
    setExamStatus(exam.examStatus || (exam.resultStatus === 'Published' ? 'Published' : 'Draft'));
    setOriginalHistory(exam.configHistory ?? []);
    setClassConfigs(built);
    setActiveConfigClassId(built[0] ? getClassConfigKey(built[0]) : '');
    setActiveConfigSubjectId(built[0]?.subjects[0]?.subjectId ?? '');
    setStep(targetStep);
    setWizardOpen(true);
  };

  // Class & separate per-section toggle handlers
  const createSectionEntry = (cls: (typeof classes)[number], sectionName?: string): ClassExamConfig => ({
    classId: cls.id,
    className: cls.name,
    sectionName,
    sections: sectionName ? [sectionName] : [],
    subjects: [],
  });

  const toggleClassSelection = (classId: string) => {
    const cls = classes.find((c) => c.id === classId);
    if (!cls) return;
    setClassConfigs((prev) => {
      const hasAny = prev.some((cc) => cc.classId === classId);
      if (hasAny) {
        const next = prev.filter((cc) => cc.classId !== classId);
        if (!next.some((cc) => getClassConfigKey(cc) === activeConfigClassId)) {
          setActiveConfigClassId(next[0] ? getClassConfigKey(next[0]) : '');
          setActiveConfigSubjectId(next[0]?.subjects[0]?.subjectId ?? '');
        }
        return next;
      }
      const additions: ClassExamConfig[] =
        cls.sections.length > 0
          ? cls.sections.map((s) => createSectionEntry(cls, s.name))
          : [createSectionEntry(cls)];
      if (!activeConfigClassId && additions[0]) {
        setActiveConfigClassId(getClassConfigKey(additions[0]));
      }
      return [...prev, ...additions];
    });
  };

  const toggleAllClasses = () => {
    const allClassIdsSelected =
      classes.length > 0 && classes.every((cls) => classConfigs.some((cc) => cc.classId === cls.id));
    if (allClassIdsSelected) {
      setClassConfigs([]);
      setActiveConfigClassId('');
      setActiveConfigSubjectId('');
      return;
    }
    const next: ClassExamConfig[] = classes.flatMap((cls) => {
      const existing = classConfigs.filter((cc) => cc.classId === cls.id);
      if (existing.length > 0) return existing;
      return cls.sections.length > 0
        ? cls.sections.map((s) => createSectionEntry(cls, s.name))
        : [createSectionEntry(cls)];
    });
    setClassConfigs(next);
    if (!activeConfigClassId && next[0]) {
      setActiveConfigClassId(getClassConfigKey(next[0]));
    }
  };

  const toggleSection = (classId: string, sectionName: string) => {
    const cls = classes.find((c) => c.id === classId);
    if (!cls) return;
    const targetKey = getClassConfigKey({ classId, sectionName });
    setClassConfigs((prev) => {
      const exists = prev.some((cc) => getClassConfigKey(cc) === targetKey);
      if (exists) {
        const next = prev.filter((cc) => getClassConfigKey(cc) !== targetKey);
        if (activeConfigClassId === targetKey) {
          setActiveConfigClassId(next[0] ? getClassConfigKey(next[0]) : '');
          setActiveConfigSubjectId(next[0]?.subjects[0]?.subjectId ?? '');
        }
        return next;
      }
      const added = createSectionEntry(cls, sectionName);
      if (!activeConfigClassId) setActiveConfigClassId(targetKey);
      return [...prev, added];
    });
  };

  const toggleAllSections = (classId: string) => {
    const cls = classes.find((c) => c.id === classId);
    if (!cls) return;
    const existingForClass = classConfigs.filter((cc) => cc.classId === classId);
    const allSelected =
      cls.sections.length > 0 &&
      cls.sections.every((s) => existingForClass.some((cc) => cc.sectionName === s.name));
    setClassConfigs((prev) => {
      if (allSelected) {
        const next = prev.filter((cc) => cc.classId !== classId);
        if (!next.some((cc) => getClassConfigKey(cc) === activeConfigClassId)) {
          setActiveConfigClassId(next[0] ? getClassConfigKey(next[0]) : '');
          setActiveConfigSubjectId(next[0]?.subjects[0]?.subjectId ?? '');
        }
        return next;
      }
      const kept = prev.filter((cc) => cc.classId !== classId);
      const merged = cls.sections.map((s) => {
        const found = existingForClass.find((cc) => cc.sectionName === s.name);
        return found ?? createSectionEntry(cls, s.name);
      });
      const next = [...kept, ...merged];
      if (!activeConfigClassId && merged[0]) {
        setActiveConfigClassId(getClassConfigKey(merged[0]));
      }
      return next;
    });
  };

  const toggleSubject = (configKey: string, subjectId: string) => {
    const targetCfg = classConfigs.find((cc) => getClassConfigKey(cc) === configKey);
    if (!targetCfg) return;
    const available = getSubjectsForClassAndSection(
      classes,
      targetCfg.className,
      targetCfg.sectionName ?? ''
    );
    const sub = available.find((s) => s.id === subjectId);
    if (!sub) return;
    const defaultTeacher = teachers[0]?.name ?? '';

    setClassConfigs((prev) =>
      prev.map((cc) => {
        if (getClassConfigKey(cc) !== configKey) return cc;
        const exists = cc.subjects.some((s) => s.subjectId === subjectId);
        if (exists) {
          const nextSubs = cc.subjects.filter((s) => s.subjectId !== subjectId);
          if (activeConfigSubjectId === subjectId) {
            setActiveConfigSubjectId(nextSubs[0]?.subjectId ?? '');
          }
          return { ...cc, subjects: nextSubs };
        }
        const added = buildDefaultSubjectConfig(
          sub,
          defaultTeacher,
          startDate || '2026-06-10',
          'কক্ষ ২০১',
          examCenter || settings.schoolName
        );
        setActiveConfigSubjectId(added.subjectId);
        return { ...cc, subjects: [...cc.subjects, added] };
      })
    );
  };

  const toggleAllSubjects = (configKey: string) => {
    const targetCfg = classConfigs.find((cc) => getClassConfigKey(cc) === configKey);
    if (!targetCfg) return;
    const available = getSubjectsForClassAndSection(
      classes,
      targetCfg.className,
      targetCfg.sectionName ?? ''
    );
    if (available.length === 0) return;
    const defaultTeacher = teachers[0]?.name ?? '';

    setClassConfigs((prev) =>
      prev.map((cc) => {
        if (getClassConfigKey(cc) !== configKey) return cc;
        if (cc.subjects.length === available.length) {
          setActiveConfigSubjectId('');
          return { ...cc, subjects: [] };
        }
        const nextSubs = available.map((sub, idx) => {
          const existing = cc.subjects.find((s) => s.subjectId === sub.id);
          return (
            existing ??
            buildDefaultSubjectConfig(
              sub,
              defaultTeacher,
              `2026-06-${String(Math.min(28, 10 + idx * 2)).padStart(2, '0')}`,
              'কক্ষ ২০১',
              examCenter || settings.schoolName
            )
          );
        });
        if (nextSubs[0]) setActiveConfigSubjectId(nextSubs[0].subjectId);
        return { ...cc, subjects: nextSubs };
      })
    );
  };

  const updateSubjectConfig = (configKey: string, updated: SubjectExamConfig) => {
    setClassConfigs((prev) =>
      prev.map((cc) =>
        getClassConfigKey(cc) === configKey
          ? {
              ...cc,
              subjects: cc.subjects.map((s) =>
                s.subjectId === updated.subjectId ? updated : s
              ),
            }
          : cc
      )
    );
  };

  // Derived stats & validations
  const totalSelectedStudents = useMemo(() => {
    return classConfigs.reduce((acc, cc) => {
      const cls = classes.find((c) => c.id === cc.classId);
      if (!cls) return acc;
      const secSum = cls.sections
        .filter((s) => cc.sections.includes(s.name))
        .reduce((sAcc, sec) => sAcc + sec.studentCount, 0);
      return acc + secSum;
    }, 0);
  }, [classConfigs, classes]);

  const publishErrors = useMemo(() => {
    const errs = validateExaminationForPublish(classConfigs);
    if (!examName.trim()) errs.unshift('পরীক্ষার নাম লিখুন।');
    return errs;
  }, [classConfigs, examName]);

  const conflictWarnings = useMemo(
    () => detectExamConflicts(editingExamId ?? undefined, classConfigs, exams),
    [editingExamId, classConfigs, exams]
  );

  const dateWarnings = useMemo(
    () => detectScheduleDateWarnings(startDate, endDate, classConfigs),
    [startDate, endDate, classConfigs]
  );

  const saveExamAction = (targetStatus: ExamStatus) => {
    if (!examName.trim()) {
      notify('অনুগ্রহ করে পরীক্ষার নাম লিখুন।');
      setStep(1);
      return;
    }
    if (targetStatus === 'Published' && publishErrors.length > 0) {
      notify('অসম্পূর্ণ কনফিগারেশনের কারণে পরীক্ষা Publish করা যাচ্ছে না। লাল সতর্কতাগুলো ঠিক করুন।');
      setStep(5);
      return;
    }

    const id = editingExamId ?? `exm-${Date.now()}`;
    const existing = exams.find((e) => e.id === id);
    const noteMap: Record<ExamStatus, string> = {
      Draft: editingExamId ? 'খসড়া কনফিগারেশন হালনাগাদ' : 'নতুন পরীক্ষা খসড়া হিসেবে সংরক্ষিত',
      Scheduled: 'পরীক্ষা তৈরি ও নির্ধারিত (Scheduled)',
      Ongoing: 'পরীক্ষা চলমান (Ongoing)',
      Completed: 'পরীক্ষা সম্পন্ন (Completed)',
      Published: 'পরীক্ষা চূড়ান্ত ও প্রকাশিত (Published)',
    };

    const payload: ExamRecord = {
      id,
      examCode,
      name: examName.trim(),
      type: examType,
      academicYear,
      session,
      className: classConfigs[0]?.className ?? 'নবম',
      sections: Array.from(new Set(classConfigs.flatMap((c) => c.sections))),
      subjects: Array.from(
        new Set(classConfigs.flatMap((c) => c.subjects.map((s) => s.subjectName)))
      ),
      startDate,
      endDate,
      expectedResultDate,
      duration: classConfigs[0]?.subjects[0]?.schedule.duration || '৩ ঘণ্টা',
      examCenter,
      instructions,
      examStatus: targetStatus,
      admitPublished: existing?.admitPublished ?? false,
      admitVersion: existing?.admitVersion ?? 1,
      resultStatus: existing?.resultStatus ?? 'Draft',
      routine: existing?.routine ?? [],
      classConfigs,
      configHistory: originalHistory,
    };

    saveExamWithConfig(payload, noteMap[targetStatus]);
    setAdmitExamId(id);
    setWizardOpen(false);
    notify(`"${payload.name}" সফলভাবে সংরক্ষিত হয়েছে (${targetStatus})।`);
  };

  // Admit card derived list
  const activeAdmitExam = exams.find((e) => e.id === admitExamId) ?? exams[0];
  const allowedClassesForAdmit = activeAdmitExam?.classConfigs
    ? Array.from(new Set(activeAdmitExam.classConfigs.map((c) => c.className)))
    : activeAdmitExam
      ? [activeAdmitExam.className]
      : [];

  const admitCandidates = students.filter((st) => {
    if (activeAdmitExam) {
      if (!allowedClassesForAdmit.includes(st.className)) return false;
      const matchingCfgs = (activeAdmitExam.classConfigs ?? []).filter(
        (c) => c.className === st.className
      );
      if (matchingCfgs.length > 0) {
        const matchesSection = matchingCfgs.some(
          (c) =>
            c.sections.length === 0 ||
            c.sectionName === st.section ||
            c.sections.includes(st.section)
        );
        if (!matchesSection) return false;
      }
    }
    if (admitClassFilter !== 'সকল' && st.className !== admitClassFilter) return false;
    if (admitSectionFilter !== 'সকল' && st.section !== admitSectionFilter) return false;
    return true;
  });

  const selectedBulkStudents =
    selectedStudentIds.length > 0
      ? admitCandidates.filter((s) => selectedStudentIds.includes(s.id))
      : admitCandidates;

  const activeClassCfg =
    classConfigs.find((c) => getClassConfigKey(c) === activeConfigClassId) ?? classConfigs[0];
  const activeConfigKey = activeClassCfg ? getClassConfigKey(activeClassCfg) : '';
  const activeSectionSubjects = activeClassCfg
    ? getSubjectsForClassAndSection(
        classes,
        activeClassCfg.className,
        activeClassCfg.sectionName ?? ''
      )
    : [];
  const activeSubjectCfg =
    activeClassCfg?.subjects.find((s) => s.subjectId === activeConfigSubjectId) ??
    activeClassCfg?.subjects[0];

  const openStudentCorrection = (st: StudentRecord) => {
    setEditStudentTarget(st);
    setEditName(st.name);
    setEditRoll(st.roll);
    setEditRegNo(
      st.registrationNo ||
        `REG-2026-${1000 + st.roll * 17}`
    );
  };

  const handleSaveStudentCorrection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudentTarget) return;
    updateStudentAdmitDetails(editStudentTarget.id, {
      name: editName.trim() || editStudentTarget.name,
      roll: Number(editRoll) || editStudentTarget.roll,
      registrationNo: editRegNo.trim(),
    });
    setEditStudentTarget(null);
    notify('শিক্ষার্থীর প্রবেশপত্র তথ্য সংশোধন করা হয়েছে।');
  };

  return (
    <div>
      <PageHeader
        title="পরীক্ষা ও প্রবেশপত্র তৈরি"
        subtitle="একাধিক ক্লাস ও সেকশন, বিষয়ভিত্তিক প্রশ্নের ধরন, কাস্টম নম্বর বণ্টন, পাসের নিয়ম, সময়সূচি ও প্রবেশপত্র ব্যবস্থাপনা।"
        action={
          <button
            type="button"
            onClick={openCreateWizard}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
          >
            <Plus className="h-4 w-4" />
            নতুন পরীক্ষা তৈরি
          </button>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="mb-5 flex flex-wrap gap-2 print:hidden">
        {[
          { id: 'exams', label: 'পরীক্ষা তৈরি ও কনফিগারেশন' },
          { id: 'admit', label: 'প্রবেশপত্র তৈরি' },
          { id: 'manage', label: 'প্রবেশপত্র ব্যবস্থাপনা' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubTab(tab.id as 'exams' | 'admit' | 'manage');
              setWizardOpen(false);
            }}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-[13.5px] font-semibold transition-colors ${
              subTab === tab.id && !wizardOpen
                ? 'border-[#064526] bg-[#064526] text-white'
                : 'border-[#DCE5DF] bg-white text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ───────────────────── WIZARD ───────────────────── */}
      {wizardOpen ? (
        <section className="rounded-[22px] border border-[#DCE5DF] bg-white p-5 sm:p-6 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E7EFEA] pb-4">
            <div>
              <p className="font-latin text-[12px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">{examCode}</p>
              <h2 className="font-display text-[22px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE]">
                {editingExamId ? `পরীক্ষা সম্পাদনা: ${examName}` : 'নতুন পরীক্ষা কনফিগারেশন উইজার্ড'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setWizardOpen(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-3.5 py-2 text-[13px] font-semibold text-[#4C5D55] hover:bg-[#F4F8F5] dark:border-[#233D30] dark:text-[#B9CEC2]"
            >
              তালিকায় ফিরুন
            </button>
          </div>

          {/* Stepper */}
          <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {WIZARD_STEPS.map((ws) => {
              const active = step === ws.id;
              const completed = step > ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => setStep(ws.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'border-[#064526] bg-[#064526] text-white'
                      : completed
                        ? 'border-[#B8DEC5] bg-[#EDF8F1] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                        : 'border-[#DCE5DF] bg-[#FAFBF9] text-[#52645C] hover:bg-[#F1F6F3] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]'
                  }`}
                >
                  <span
                    className={`tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#064526] dark:bg-[#112019] dark:text-[#8DF0B8]'
                    }`}
                  >
                    {toBengaliDigits(ws.id)}
                  </span>
                  <span className="truncate">{ws.label}</span>
                </button>
              );
            })}
          </div>

          {/* STEP 1: সাধারণ তথ্য */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    পরীক্ষার নাম *
                  </label>
                  <input
                    required
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    placeholder="যেমন: বার্ষিক পরীক্ষা ২০২৬"
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    পরীক্ষার কোড (স্বয়ংক্রিয়)
                  </label>
                  <input
                    value={examCode}
                    readOnly
                    className="font-latin mt-1 w-full rounded-xl border border-[#DCE5DF] bg-[#F4F8F5] px-3.5 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    পরীক্ষার ধরন
                  </label>
                  <select
                    value={examType}
                    onChange={(e) => {
                      const t = e.target.value as ExamRecord['type'];
                      setExamType(t);
                      if (!editingExamId) {
                        setExamCode(generateExamCode(t, academicYear, exams.length));
                      }
                    }}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
                  >
                    {EXAM_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    শিক্ষাবর্ষ
                  </label>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
                  >
                    {academicSessions.map((sess) => (
                      <option key={sess.id} value={sess.year}>
                        {sess.year}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    একাডেমিক সেশন
                  </label>
                  <select
                    value={session}
                    onChange={(e) => setSession(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
                  >
                    <option value="জানুয়ারি – ডিসেম্বর">জানুয়ারি – ডিসেম্বর</option>
                    <option value="জুলাই – জুন">জুলাই – জুন</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    শুরুর তারিখ
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    শেষের তারিখ
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    ফলাফল প্রকাশের সম্ভাব্য তারিখ
                  </label>
                  <input
                    type="date"
                    value={expectedResultDate}
                    onChange={(e) => setExpectedResultDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    পরীক্ষার কেন্দ্র
                  </label>
                  <input
                    value={examCenter}
                    onChange={(e) => setExamCenter(e.target.value)}
                    placeholder="পরীক্ষার কেন্দ্রের নাম ও ভবন লিখুন"
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                    পরীক্ষার Status
                  </label>
                  <select
                    value={examStatus}
                    onChange={(e) => setExamStatus(e.target.value as ExamStatus)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] font-semibold dark:border-[#2A493A] dark:bg-[#112019]"
                  >
                    {EXAM_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                  পরীক্ষার বিবরণ / নির্দেশনা
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
                />
              </div>
            </div>
          )}

          {/* STEP 2: ক্লাস ও সেকশন নির্বাচন */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F4FAF6] p-4 dark:bg-[#162920]">
                <div>
                  <p className="font-bold text-[#064526] dark:text-[#8DF0B8]">ক্লাস ও সেকশন নির্বাচন করুন</p>
                  <p className="text-[12.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                    একই পরীক্ষায় একাধিক ক্লাস এবং প্রতিটি ক্লাসের আলাদা সেকশন নির্বাচন করা যাবে।
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums rounded-lg bg-white px-3 py-1.5 text-[12.5px] font-bold text-[#064526] dark:bg-[#112019] dark:text-[#8DF0B8]">
                    মোট শিক্ষার্থী: {toBengaliDigits(totalSelectedStudents)} জন
                  </span>
                  <button
                    type="button"
                    onClick={toggleAllClasses}
                    className="cursor-pointer rounded-xl border border-[#064526] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                  >
                    {classes.length > 0 &&
                    classes.every((c) => classConfigs.some((cc) => cc.classId === c.id))
                      ? 'সব ক্লাস বাদ দিন'
                      : 'Select All Classes'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {classes.map((cls) => {
                  const classEntries = classConfigs.filter((c) => c.classId === cls.id);
                  const selected = classEntries.length > 0;
                  const allSecSelected =
                    cls.sections.length > 0 &&
                    cls.sections.every((s) => classEntries.some((cc) => cc.sectionName === s.name));
                  return (
                    <div
                      key={cls.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        selected
                          ? 'border-[#064526] bg-[#F5FBF7] dark:border-[#3A8F63] dark:bg-[#163626]'
                          : 'border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]'
                      }`}
                    >
                      <label className="flex cursor-pointer items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleClassSelection(cls.id)}
                            className="h-4.5 w-4.5 accent-[#064526]"
                          />
                          <div>
                            <p className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {cls.name} শ্রেণি
                            </p>
                            <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                              {cls.code} · {cls.level}
                            </p>
                          </div>
                        </div>
                        <span className="tabular-nums text-[12px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                          {toBengaliDigits(cls.subjects.length)} বিষয়
                        </span>
                      </label>

                      {cls.sections.length > 0 && (
                        <div className="mt-4 border-t border-[#D8E9DE] pt-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[12px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">
                              আলাদা সেকশন নির্বাচন
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleAllSections(cls.id)}
                              className="cursor-pointer text-[11.5px] font-bold text-[#064526] hover:underline dark:text-[#8DF0B8]"
                            >
                              {allSecSelected ? 'Clear' : 'Select All Sections'}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {cls.sections.map((sec) => {
                              const secOn = classEntries.some((cc) => cc.sectionName === sec.name);
                              return (
                                <label
                                  key={sec.id}
                                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold ${
                                    secOn
                                      ? 'border-[#064526] bg-[#064526] text-white'
                                      : 'border-[#D4DFD8] bg-white text-[#3B4C44] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#C5D8CD] dark:hover:bg-[#1C382B]'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={secOn}
                                    onChange={() => toggleSection(cls.id, sec.name)}
                                    className="sr-only"
                                  />
                                  শাখা {sec.name} ({toBengaliDigits(sec.studentCount)})
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: বিষয় ও নম্বর বণ্টন */}
          {step === 3 && (
            <div className="space-y-5">
              {classConfigs.length === 0 ? (
                <div className="rounded-xl border border-[#F3D8A8] bg-[#FFFBEB] p-5 text-[14px] text-[#9A630A] dark:bg-[#33240B]">
                  প্রথমে ধাপ ২ থেকে কমপক্ষে একটি ক্লাস ও সেকশন নির্বাচন করুন।
                </div>
              ) : (
                <>
                  {/* Separate Class + Section Tabs */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-[#E7EFEA] pb-3">
                    {classConfigs.map((cc) => {
                      const key = getClassConfigKey(cc);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setActiveConfigClassId(key);
                            setActiveConfigSubjectId(cc.subjects[0]?.subjectId ?? '');
                          }}
                          className={`cursor-pointer rounded-xl border px-4 py-2 text-[13.5px] font-semibold ${
                            activeConfigKey === key
                              ? 'border-[#064526] bg-[#064526] text-white'
                              : 'border-[#DCE5DF] bg-white text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]'
                          }`}
                        >
                          {getClassConfigLabel(cc)} ({toBengaliDigits(cc.subjects.length)} নির্বাচিত)
                        </button>
                      );
                    })}
                  </div>

                  {activeClassCfg && (
                    <div className="space-y-5">
                      <div className="rounded-2xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {getClassConfigLabel(activeClassCfg)} — বিষয় নির্বাচন
                            </h3>
                            <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                              শুধুমাত্র এই শ্রেণি ও শাখার জন্য নির্ধারিত বিষয়সমূহ এখানে দেখাচ্ছে।
                            </p>
                          </div>
                          {activeSectionSubjects.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleAllSubjects(activeConfigKey)}
                              className="cursor-pointer rounded-xl border border-[#064526] px-3 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                            >
                              {activeClassCfg.subjects.length === activeSectionSubjects.length
                                ? 'সব বিষয় বাদ দিন'
                                : 'Select All Subjects'}
                            </button>
                          )}
                        </div>

                        {activeSectionSubjects.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-[#D4DFD8] bg-[#F7FAF8] px-4 py-6 text-center text-[13.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                            {getClassConfigLabel(activeClassCfg)}-এর জন্য এখনো কোনো বিষয় যুক্ত করা হয়নি।
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {activeSectionSubjects.map((sub) => {
                              const selected = activeClassCfg.subjects.some(
                                (s) => s.subjectId === sub.id
                              );
                              return (
                                <label
                                  key={sub.id}
                                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] ${
                                    selected
                                      ? 'border-[#064526] bg-[#EDF8F1] dark:bg-[#163626]'
                                      : 'border-[#DCE5DF] bg-[#FAFBF9] dark:border-[#233D30] dark:bg-[#162920]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={() =>
                                        toggleSubject(activeConfigKey, sub.id)
                                      }
                                      className="h-4 w-4 accent-[#064526]"
                                    />
                                    <div>
                                      <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{sub.name}</p>
                                      <p className="font-latin text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">
                                        Code: {sub.code}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                                      sub.isOptional
                                        ? 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3D2B0D]'
                                        : 'bg-white text-[#52645C] dark:bg-[#112019] dark:text-[#9CB4A7]'
                                    }`}
                                  >
                                    {sub.isOptional ? '৪র্থ / ঐচ্ছিক' : 'বাধ্যতামূলক'}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Subject Configuration Selector Tabs */}
                      {activeClassCfg.subjects.length > 0 && (
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2">
                            {activeClassCfg.subjects.map((sub) => {
                              const isCurrent = activeSubjectCfg?.subjectId === sub.subjectId;
                              return (
                                <button
                                  key={sub.subjectId}
                                  type="button"
                                  onClick={() => setActiveConfigSubjectId(sub.subjectId)}
                                  className={`cursor-pointer rounded-xl border px-3.5 py-2 text-[13px] font-semibold ${
                                    isCurrent
                                      ? 'border-[#0B6B3A] bg-[#0B6B3A] text-white'
                                      : 'border-[#DCE5DF] bg-white text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]'
                                  }`}
                                >
                                  {sub.subjectName} · {toBengaliDigits(sub.totalFullMarks)} নম্বর
                                </button>
                              );
                            })}
                          </div>

                          {activeSubjectCfg && (
                            <SubjectConfigEditor
                              config={activeSubjectCfg}
                              teachers={teachers}
                              onChange={(updated) =>
                                updateSubjectConfig(activeConfigKey, updated)
                              }
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* STEP 4: বিষয়ভিত্তিক সময়সূচি */}
          {step === 4 && (
            <div className="space-y-5">
              {(conflictWarnings.length > 0 || dateWarnings.length > 0) && (
                <div className="space-y-1.5 rounded-xl border border-[#F3D8A8] bg-[#FFFBEB] p-4 text-[13px] text-[#9A630A] dark:bg-[#33240B]">
                  {[...dateWarnings, ...conflictWarnings].map((w, idx) => (
                    <p key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {classConfigs.length === 0 ? (
                <p className="rounded-xl bg-[#F7FAF8] p-6 text-center text-[14px] text-[#5B6C64] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  কোনো ক্লাস বা বিষয় নির্বাচন করা হয়নি।
                </p>
              ) : (
                classConfigs.map((cc) => {
                  const cfgKey = getClassConfigKey(cc);
                  return (
                  <div
                    key={cfgKey}
                    className="rounded-2xl border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]"
                  >
                    <h3 className="mb-4 flex items-center gap-2 font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      <CalendarClock className="h-5 w-5 text-[#0B6B3A] dark:text-[#6EE0A0]" />
                      {getClassConfigLabel(cc)} — সময়সূচি
                    </h3>

                    <div className="space-y-3">
                      {cc.subjects.map((sub) => (
                        <div
                          key={sub.subjectId}
                          className="rounded-xl border border-[#E4ECE7] bg-[#FCFDFC] p-4 dark:border-[#233D30] dark:bg-[#13251D]"
                        >
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {sub.subjectName} ({sub.subjectCode}) —{' '}
                              <span className="text-[#064526] dark:text-[#8DF0B8]">
                                {QUESTION_PATTERN_LABELS[sub.pattern]}
                              </span>
                            </p>
                            <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                              <input
                                type="checkbox"
                                checked={Boolean(sub.schedule.separateDayMcqCq)}
                                onChange={(e) =>
                                  updateSubjectConfig(cfgKey, {
                                    ...sub,
                                    schedule: {
                                      ...sub.schedule,
                                      separateDayMcqCq: e.target.checked,
                                    },
                                  })
                                }
                                className="accent-[#064526]"
                              />
                              MCQ ও CQ আলাদা দিনে
                            </label>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            <div>
                              <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                তারিখ
                              </label>
                              <input
                                type="date"
                                value={sub.schedule.date}
                                onChange={(e) =>
                                  updateSubjectConfig(cfgKey, {
                                    ...sub,
                                    schedule: { ...sub.schedule, date: e.target.value },
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                শুরু সময়
                              </label>
                              <input
                                type="time"
                                value={sub.schedule.startTime}
                                onChange={(e) =>
                                  updateSubjectConfig(cfgKey, {
                                    ...sub,
                                    schedule: { ...sub.schedule, startTime: e.target.value },
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                শেষ সময়
                              </label>
                              <input
                                type="time"
                                value={sub.schedule.endTime}
                                onChange={(e) =>
                                  updateSubjectConfig(cfgKey, {
                                    ...sub,
                                    schedule: { ...sub.schedule, endTime: e.target.value },
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                কক্ষ নম্বর
                              </label>
                              <input
                                value={sub.schedule.room}
                                onChange={(e) =>
                                  updateSubjectConfig(cfgKey, {
                                    ...sub,
                                    schedule: { ...sub.schedule, room: e.target.value },
                                  })
                                }
                                placeholder="কক্ষ ২০১"
                                className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                কেন্দ্র
                              </label>
                              <input
                                value={sub.schedule.center}
                                onChange={(e) =>
                                  updateSubjectConfig(cfgKey, {
                                    ...sub,
                                    schedule: { ...sub.schedule, center: e.target.value },
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                              />
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                            {sub.mcq.enabled && (
                              <div>
                                <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                  MCQ সময় {sub.schedule.separateDayMcqCq ? '(তারিখসহ)' : ''}
                                </label>
                                <input
                                  value={sub.schedule.mcqTime ?? ''}
                                  onChange={(e) =>
                                    updateSubjectConfig(cfgKey, {
                                      ...sub,
                                      schedule: { ...sub.schedule, mcqTime: e.target.value },
                                    })
                                  }
                                  placeholder="৩০ মিনিট"
                                  className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[12.5px] dark:border-[#2A493A] dark:bg-[#112019]"
                                />
                              </div>
                            )}
                            {(sub.cq.enabled || sub.written.enabled) && (
                              <div>
                                <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                  CQ / লিখিত সময়
                                </label>
                                <input
                                  value={sub.schedule.cqTime ?? ''}
                                  onChange={(e) =>
                                    updateSubjectConfig(cfgKey, {
                                      ...sub,
                                      schedule: { ...sub.schedule, cqTime: e.target.value },
                                    })
                                  }
                                  placeholder="২ ঘণ্টা ৩০ মিনিট"
                                  className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[12.5px] dark:border-[#2A493A] dark:bg-[#112019]"
                                />
                              </div>
                            )}
                            {sub.practical.enabled && (
                              <div>
                                <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                                  ব্যবহারিক সময়
                                </label>
                                <input
                                  value={sub.schedule.practicalTime ?? ''}
                                  onChange={(e) =>
                                    updateSubjectConfig(cfgKey, {
                                      ...sub,
                                      schedule: {
                                        ...sub.schedule,
                                        practicalTime: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="২ ঘণ্টা"
                                  className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[12.5px] dark:border-[#2A493A] dark:bg-[#112019]"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          )}

          {/* STEP 5: চূড়ান্ত যাচাই (Examination Summary) */}
          {step === 5 && (
            <div className="space-y-5">
              {publishErrors.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#FECACA] bg-[#FEF3F2] p-4 text-[13px] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
                  <p className="font-bold">Publish করার আগে নিচের ত্রুটিগুলো ঠিক করুন:</p>
                  {publishErrors.map((err, i) => (
                    <p key={i} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{err}</span>
                    </p>
                  ))}
                </div>
              )}

              {(conflictWarnings.length > 0 || dateWarnings.length > 0) && (
                <div className="space-y-1 rounded-xl border border-[#F3D8A8] bg-[#FFFBEB] p-4 text-[12.5px] text-[#9A630A] dark:bg-[#33240B]">
                  {[...dateWarnings, ...conflictWarnings].map((w, idx) => (
                    <p key={idx}>• {w}</p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCE5DF] bg-[#F4FAF6] p-5 sm:grid-cols-4 dark:border-[#233D30] dark:bg-[#162920]">
                <div>
                  <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">পরীক্ষার নাম</p>
                  <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{examName || 'নির্ধারিত হয়নি'}</p>
                </div>
                <div>
                  <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">ধরন ও শিক্ষাবর্ষ</p>
                  <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {examType} · {academicYear}
                  </p>
                </div>
                <div>
                  <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">মোট নির্বাচিত শিক্ষার্থী</p>
                  <p className="tabular-nums font-bold text-[#064526] dark:text-[#8DF0B8]">
                    {toBengaliDigits(totalSelectedStudents)} জন
                  </p>
                </div>
                <div>
                  <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">ফলাফল প্রকাশের তারিখ</p>
                  <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{expectedResultDate}</p>
                </div>
              </div>

              {classConfigs.map((cc) => {
                const cfgKey = getClassConfigKey(cc);
                return (
                <div
                  key={cfgKey}
                  className="overflow-x-auto rounded-2xl border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]"
                >
                  <div className="border-b border-[#E7EFEA] bg-[#F6FAF7] px-4 py-3 dark:bg-[#162920]">
                    <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {getClassConfigLabel(cc)}
                    </h3>
                  </div>
                  <table className="w-full min-w-[820px] text-left text-[13px]">
                    <thead className="border-b border-[#EEF2EF] text-[#52645C] dark:border-[#1E352A] dark:text-[#9CB4A7]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">বিষয়</th>
                        <th className="px-4 py-2.5 font-semibold">প্রশ্নের ধরন</th>
                        <th className="px-4 py-2.5 font-semibold">Component-wise নম্বর ও পাস</th>
                        <th className="px-4 py-2.5 font-semibold">মোট পূর্ণমান / পাস</th>
                        <th className="px-4 py-2.5 font-semibold">Passing System</th>
                        <th className="px-4 py-2.5 font-semibold">সময়সূচি</th>
                        <th className="px-4 py-2.5 text-right font-semibold">সংশোধন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                      {cc.subjects.map((sub) => {
                        const comps = getActiveComponents(sub);
                        return (
                          <tr key={sub.subjectId}>
                            <td className="px-4 py-3 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {sub.subjectName}
                              <span className="block font-latin text-[11px] font-normal text-[#5B6C64] dark:text-[#9CB4A7]">
                                {sub.subjectCode} · {sub.assignedTeacher}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-[12.5px]">
                              {QUESTION_PATTERN_LABELS[sub.pattern]}
                            </td>
                            <td className="px-4 py-3 text-[12px] text-[#3B4C44] dark:text-[#C5D8CD]">
                              {comps.map((c) => (
                                <div key={c.key}>
                                  {c.label}: {toBengaliDigits(c.fullMarks)} (পাস:{' '}
                                  {c.separatePass ? toBengaliDigits(c.passMarks) : 'আলাদা নেই'})
                                </div>
                              ))}
                            </td>
                            <td className="tabular-nums px-4 py-3 font-bold text-[#064526] dark:text-[#8DF0B8]">
                              {toBengaliDigits(sub.totalFullMarks)} /{' '}
                              {toBengaliDigits(sub.totalPassMarks)}
                            </td>
                            <td className="px-4 py-3 text-[12px]">
                              {PASSING_SYSTEM_LABELS[sub.passingSystem]}
                            </td>
                            <td className="px-4 py-3 text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
                              {sub.schedule.date} · {sub.schedule.startTime}–{sub.schedule.endTime}
                              <span className="block">{sub.schedule.room}</span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveConfigClassId(cfgKey);
                                  setActiveConfigSubjectId(sub.subjectId);
                                  setStep(3);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                );
              })}

              <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => saveExamAction('Draft')}
                  className="cursor-pointer rounded-xl border border-[#CFDAD3] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={() => saveExamAction('Scheduled')}
                  className="cursor-pointer rounded-xl border border-[#064526] bg-[#EDF8F1] px-5 py-2.5 text-[14px] font-semibold text-[#064526] hover:bg-[#DCF1E4] dark:bg-[#163626] dark:text-[#8DF0B8]"
                >
                  Create Examination
                </button>
                <button
                  type="button"
                  disabled={publishErrors.length > 0}
                  onClick={() => saveExamAction('Published')}
                  className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Publish Examination
                </button>
              </div>
            </div>
          )}

          {/* Wizard Navigation Footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7EFEA] pt-4">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold text-[#1B2B25] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#233D30] dark:text-[#D1E3D8]"
            >
              <ChevronLeft className="h-4 w-4" />
              পূর্ববর্তী ধাপ
            </button>
            {step < 5 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(5, s + 1) as 1 | 2 | 3 | 4 | 5)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
              >
                পরবর্তী ধাপ
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* ───────────────────── TAB 1: Exam List ───────────────────── */}
          {subTab === 'exams' && (
            <div className="space-y-4">
              {exams.map((exam) => {
                const classNames = exam.classConfigs
                  ? Array.from(new Set(exam.classConfigs.map((c) => c.className))).join(', ')
                  : exam.className;
                const statusBadge =
                  exam.examStatus ||
                  (exam.resultStatus === 'Published' ? 'Published' : 'Draft');
                return (
                  <article
                    key={exam.id}
                    className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                          {exam.examCode && (
                            <span className="font-latin rounded bg-[#E8F5ED] px-2 py-0.5 text-[11px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                              {exam.examCode}
                            </span>
                          )}
                          <span>{exam.type}</span>
                          <span>·</span>
                          <span>শ্রেণি: {classNames}</span>
                          <span>·</span>
                          <span>সেশন {exam.session}</span>
                        </div>
                        <h3 className="mt-1 font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          {exam.name}
                        </h3>
                        <p className="mt-0.5 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                          শুরু: {exam.startDate}
                          {exam.endDate ? ` – ${exam.endDate}` : ''} · নির্বাচিত বিষয়:{' '}
                          {toBengaliDigits(exam.subjects.length)}টি
                          {exam.examCenter ? ` · কেন্দ্র: ${exam.examCenter}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={statusBadge} />
                        <button
                          type="button"
                          onClick={() => openEditWizard(exam, 3)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3 py-1.5 text-[12.5px] font-semibold text-[#064526] hover:bg-[#E4F3EA] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#204533]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          কনফিগার / সম্পাদনা
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditWizard(exam, 5)}
                          className="cursor-pointer rounded-xl border border-[#DCE5DF] px-3 py-1.5 text-[12.5px] font-semibold text-[#3B4C44] hover:bg-[#F4F8F5] dark:border-[#233D30] dark:text-[#C5D8CD]"
                        >
                          Summary
                        </button>
                        {(exam.configHistory?.length ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistoryModalExam(exam)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCE5DF] px-3 py-1.5 text-[12.5px] font-semibold text-[#52645C] hover:bg-[#F4F8F5] dark:border-[#233D30] dark:text-[#9CB4A7]"
                          >
                            <History className="h-3.5 w-3.5" />
                            ইতিহাস
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteExamTarget(exam)}
                          aria-label={`${exam.name} মুছুন`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#FECACA] bg-white px-2.5 py-1.5 text-[12.5px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:bg-[#112019] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {exam.subjects.map((s) => (
                        <span
                          key={s}
                          className="rounded-lg bg-[#F4FAF6] px-2.5 py-1 text-[12px] font-medium text-[#3B4C44] dark:bg-[#162920] dark:text-[#C5D8CD]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* ───────────────────── TAB 2: প্রবেশপত্র তৈরি ───────────────────── */}
          {subTab === 'admit' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019] print:hidden">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={activeAdmitExam?.id ?? ''}
                    onChange={(e) => {
                      setAdmitExamId(e.target.value);
                      setAdmitClassFilter('সকল');
                      setAdmitSectionFilter('সকল');
                      setSelectedStudentIds([]);
                    }}
                    className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-semibold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                  >
                    {exams.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={admitClassFilter}
                    onChange={(e) => setAdmitClassFilter(e.target.value)}
                    className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                  >
                    <option value="সকল">সকল ক্লাস</option>
                    {allowedClassesForAdmit.map((c) => (
                      <option key={c} value={c}>{c} শ্রেণি</option>
                    ))}
                  </select>
                  <select
                    value={admitSectionFilter}
                    onChange={(e) => setAdmitSectionFilter(e.target.value)}
                    className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                  >
                    <option value="সকল">সকল শাখা</option>
                    <option value="ক">শাখা ক</option>
                    <option value="খ">শাখা খ</option>
                    <option value="গ">শাখা গ</option>
                  </select>
                  {admitCandidates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allIds = admitCandidates.map((s) => s.id);
                        const allSelected =
                          allIds.length > 0 && allIds.every((id) => selectedStudentIds.includes(id));
                        setSelectedStudentIds(allSelected ? [] : allIds);
                      }}
                      className="cursor-pointer rounded-xl border border-[#DCE5DF] bg-[#F6FAF7] px-3 py-2 text-[12.5px] font-semibold text-[#064526] hover:bg-[#E6F4EB] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                    >
                      {admitCandidates.length > 0 &&
                      admitCandidates.every((s) => selectedStudentIds.includes(s.id))
                        ? 'সব নির্বাচন বাতিল'
                        : `সব নির্বাচন করুন (${toBengaliDigits(admitCandidates.length)})`}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeAdmitExam) return;
                      regenerateAdmitCard(activeAdmitExam.id);
                      notify(`${activeAdmitExam.name}-এর প্রবেশপত্র পুনরায় জেনারেট করা হয়েছে।`);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3.5 py-2 text-[13px] font-semibold text-[#064526] hover:bg-[#E4F3EA] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Re-generate
                  </button>
                  <button
                    type="button"
                    disabled={admitCandidates.length === 0}
                    onClick={() => {
                      if (selectedStudentIds.length === 0) {
                        setSelectedStudentIds(admitCandidates.map((s) => s.id));
                      }
                      setBulkPdfError('');
                      setShowBulkModal(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] disabled:opacity-50 dark:bg-[#118248] dark:hover:bg-[#149654]"
                  >
                    <Download className="h-4 w-4" />
                    Bulk PDF / প্রিন্ট (
                    {toBengaliDigits(
                      selectedBulkStudents.length > 0
                        ? selectedBulkStudents.length
                        : admitCandidates.length
                    )}
                    )
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {admitCandidates.map((st) => {
                  const checked = selectedStudentIds.includes(st.id);
                  return (
                    <div
                      key={st.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        checked
                          ? 'border-[#064526] bg-[#F2F9F5] dark:border-[#3A8F63] dark:bg-[#163626]'
                          : 'border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedStudentIds((prev) =>
                                e.target.checked
                                  ? [...prev, st.id]
                                  : prev.filter((id) => id !== st.id)
                              )
                            }
                            className="mt-1 h-4 w-4 accent-[#064526]"
                          />
                          <div>
                            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{st.name}</p>
                            <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                              রোল {toBengaliDigits(st.roll)} · {st.className} ({st.section})
                            </p>
                            <p className="font-latin text-[11px] text-[#6E8077] dark:text-[#86A092]">
                              {st.studentId} · {st.registrationNo || `REG-2026-${1000 + st.roll * 17}`}
                            </p>
                          </div>
                        </label>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EFF3F0] pt-3 dark:border-[#1E352A]">
                        <button
                          type="button"
                          onClick={() => setPreviewStudent(st)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#064526] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Single PDF / প্রিন্ট
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudentCorrection(st)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCE5DF] px-3 py-1.5 text-[12px] font-semibold text-[#3B4C44] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:text-[#D1E3D8] dark:hover:bg-[#162920]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          তথ্য সংশোধন
                        </button>
                      </div>
                    </div>
                  );
                })}
                {admitCandidates.length === 0 && (
                  <div className="col-span-full rounded-2xl border border-[#DCE5DF] bg-white p-10 text-center text-[14px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
                    নির্বাচিত পরীক্ষা, ক্লাস ও শাখায় কোনো শিক্ষার্থী পাওয়া যায়নি।
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ───────────────────── TAB 3: প্রবেশপত্র ব্যবস্থাপনা ───────────────────── */}
          {subTab === 'manage' && (
            <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
              <table className="w-full min-w-[760px] text-left text-[13.5px]">
                <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">পরীক্ষা ও কোড</th>
                    <th className="px-4 py-3 font-semibold">ক্লাস ও বিষয়</th>
                    <th className="px-4 py-3 font-semibold">সংস্করণ</th>
                    <th className="px-4 py-3 font-semibold">প্রবেশপত্র অবস্থা</th>
                    <th className="px-4 py-3 text-right font-semibold">নিয়ন্ত্রণ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                  {exams.map((exam) => (
                    <tr key={exam.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#172C22]">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{exam.name}</p>
                        <p className="font-latin text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                          {exam.examCode || exam.id}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                        {exam.classConfigs
                          ? Array.from(new Set(exam.classConfigs.map((c) => c.className))).join(', ')
                          : exam.className}{' '}
                        · {toBengaliDigits(exam.subjects.length)} বিষয়
                      </td>
                      <td className="px-4 py-3 font-latin text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                        v{exam.admitVersion ?? 1}
                        {exam.admitGeneratedAt && (
                          <span className="block font-sans text-[11px]">{exam.admitGeneratedAt}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={exam.admitPublished ? 'Published' : 'Draft'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              regenerateAdmitCard(exam.id);
                              notify(`${exam.name}-এর প্রবেশপত্র পুনরায় জেনারেট হয়েছে।`);
                            }}
                            className="cursor-pointer rounded-xl border border-[#DCE5DF] px-3 py-1.5 text-[12px] font-semibold text-[#3B4C44] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:text-[#D1E3D8] dark:hover:bg-[#162920]"
                          >
                            পুনঃতৈরি
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              toggleAdmitPublished(exam.id);
                              notify(
                                `${exam.name}-এর প্রবেশপত্র ${
                                  exam.admitPublished ? 'Unpublish' : 'Publish'
                                } করা হয়েছে।`
                              );
                            }}
                            className="cursor-pointer rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#E4F3EA] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                          >
                            {exam.admitPublished ? 'Unpublish' : 'Publish'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Single Admit Card Modal */}
      {previewStudent && activeAdmitExam && (
        <AdmitCardPreviewModal
          open={Boolean(previewStudent)}
          onClose={() => setPreviewStudent(null)}
          student={previewStudent}
          exam={activeAdmitExam}
          schoolName={settings.schoolName}
          schoolLogoUrl={settings.logoUrl}
        />
      )}

      {/* Bulk Admit Card Print / PDF Modal */}
      <ModalShell
        open={showBulkModal}
        onClose={() => {
          if (bulkPdfProgress) return;
          setShowBulkModal(false);
        }}
        title={`বাল্ক প্রবেশপত্র (${toBengaliDigits(selectedBulkStudents.length)} জন)`}
        subtitle="প্রতিটি পৃষ্ঠায় আলাদা শিক্ষার্থীর সম্পূর্ণ প্রবেশপত্র থাকবে — এক ক্লিকে PDF বা প্রিন্ট।"
        maxWidth="max-w-[860px]"
        printable
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
            {bulkPdfError && (
              <span className="mr-auto rounded-lg bg-[#FEF3F2] px-3 py-1.5 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
                {bulkPdfError}
              </span>
            )}
            <button
              type="button"
              disabled={Boolean(bulkPdfProgress) || selectedBulkStudents.length === 0}
              onClick={async () => {
                if (!activeAdmitExam) return;
                const nodes = bulkAdmitRefs.current
                  .slice(0, selectedBulkStudents.length)
                  .filter((el): el is HTMLDivElement => Boolean(el));
                if (nodes.length === 0) return;
                setBulkPdfError('');
                setBulkPdfProgress({ current: 0, total: nodes.length });
                try {
                  await exportElementsToPdf(nodes, {
                    filename: `Admit_Cards_Bulk_${activeAdmitExam.name}_${nodes.length}`,
                    orientation: 'portrait',
                    format: 'a4',
                    marginMm: 8,
                    onProgress: (current, total) => setBulkPdfProgress({ current, total }),
                  });
                } catch (err) {
                  setBulkPdfError(
                    err instanceof Error ? err.message : 'Bulk PDF তৈরি করা যায়নি।'
                  );
                } finally {
                  setBulkPdfProgress(null);
                }
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2 text-[13.5px] font-semibold text-[#064526] hover:bg-[#DCF1E4] disabled:opacity-60 dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8DF0B8] dark:hover:bg-[#1C4430]"
            >
              {bulkPdfProgress ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  PDF তৈরি হচ্ছে ({toBengaliDigits(bulkPdfProgress.current)}/{toBengaliDigits(bulkPdfProgress.total)})
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Bulk PDF ডাউনলোড
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => triggerPrintWithOrientation('portrait', 7)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Printer className="h-4 w-4" />
              সব প্রবেশপত্র প্রিন্ট
            </button>
          </div>
          {activeAdmitExam &&
            selectedBulkStudents.map((st, idx) => (
              <div
                key={st.id}
                ref={(el) => {
                  bulkAdmitRefs.current[idx] = el;
                }}
                className={
                  idx < selectedBulkStudents.length - 1 ? 'print-page-break' : 'print-card-page'
                }
              >
                <AdmitCardSheet
                  student={st}
                  exam={activeAdmitExam}
                  schoolName={settings.schoolName}
                  schoolLogoUrl={settings.logoUrl}
                />
              </div>
            ))}
        </div>
      </ModalShell>

      {/* Edit Student Admit Correction Modal */}
      <ModalShell
        open={Boolean(editStudentTarget)}
        onClose={() => setEditStudentTarget(null)}
        title="প্রবেশপত্রের ভুল তথ্য সংশোধন"
        subtitle={editStudentTarget?.studentId}
      >
        <form onSubmit={handleSaveStudentCorrection} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold">শিক্ষার্থীর নাম</label>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold">পরীক্ষার রোল নম্বর</label>
              <input
                type="number"
                required
                value={editRoll}
                onChange={(e) => setEditRoll(Number(e.target.value))}
                className="tabular-nums mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold">রেজিস্ট্রেশন নম্বর</label>
              <input
                required
                value={editRegNo}
                onChange={(e) => setEditRegNo(e.target.value)}
                className="font-latin mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditStudentTarget(null)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white"
            >
              সংরক্ষণ করুন
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Configuration History Modal */}
      <ModalShell
        open={Boolean(historyModalExam)}
        onClose={() => setHistoryModalExam(null)}
        title="পরীক্ষা কনফিগারেশন পরিবর্তনের ইতিহাস"
        subtitle={historyModalExam?.name}
      >
        <div className="space-y-2.5">
          {(historyModalExam?.configHistory ?? []).map((entry, idx) => (
            <div key={idx} className="rounded-xl border border-[#E6EEE9] bg-[#FAFBF9] p-3.5 text-[13px] dark:border-[#233D30] dark:bg-[#162920]">
              <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{entry.note}</p>
              <p className="mt-1 text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                {entry.by} · {entry.at}
              </p>
            </div>
          ))}
        </div>
      </ModalShell>

      {/* Delete Exam Confirmation Modal */}
      <ModalShell
        open={Boolean(deleteExamTarget)}
        onClose={() => setDeleteExamTarget(null)}
        title="পরীক্ষাটি মুছে ফেলবেন?"
        subtitle={deleteExamTarget?.name}
        maxWidth="max-w-[450px]"
      >
        {deleteExamTarget && (() => {
          const linkedSheets = markSheets.filter((ms) => ms.examId === deleteExamTarget.id).length;
          return (
            <div className="space-y-4">
              {linkedSheets > 0 && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] font-semibold text-[#92400E] dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D]">
                  সতর্কতা: এই পরীক্ষার অধীনে {toBengaliDigits(linkedSheets)}টি নম্বরপত্র সংরক্ষিত রয়েছে। পরীক্ষা মুছে ফেললে ওই নম্বরপত্রগুলো পরীক্ষা ছাড়া বিচ্ছিন্ন হয়ে যাবে।
                </div>
              )}
              <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                আপনি কি নিশ্চিতভাবে <strong>{deleteExamTarget.name}</strong> মুছে ফেলতে চান?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteExamTarget(null)}
                  className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteExam(deleteExamTarget.id);
                    setDeleteExamTarget(null);
                    notify(`${deleteExamTarget.name} মুছে ফেলা হয়েছে।`);
                  }}
                  className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-bold text-white"
                >
                  হ্যাঁ, মুছে ফেলুন
                </button>
              </div>
            </div>
          );
        })()}
      </ModalShell>
    </div>
  );
}
