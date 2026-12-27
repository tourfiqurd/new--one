import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  RotateCcw,
  Save,
  Send,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type { MarkSheetRecord, StudentMarkRow } from '../../data/portalTypes';
import { formatBengaliGpa, toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass } from '../../utils/academicFilters';
import {
  buildMarksOverviewEntries,
  evaluateMarkRow,
  getScoreValue,
  getSubjectsForManualEntry,
  isRowEntered,
  resolveManualEntrySpec,
  summarizeTeacherProgress,
  type CompletionState,
  type MarksOverviewEntry,
} from '../../utils/marksOverview';
import { mergeStudentsIntoMarkRows } from '../../utils/rtdbHelpers';
import { MarkSheetAttachmentsPanel } from './MarkSheetAttachmentsPanel';
import { ModalShell, PageHeader, StatCard, StatusBadge } from './PortalUI';

type MarksTabId = 'overview' | 'manual';

const COMPLETION_LABELS: Record<CompletionState, string> = {
  Complete: 'সম্পন্ন',
  Partial: 'আংশিক / অসম্পূর্ণ',
  NotStarted: 'শুরু হয়নি',
  Returned: 'ফেরত পাঠানো',
};

const COMPLETION_STYLES: Record<CompletionState, string> = {
  Complete: 'bg-[#E1F3E7] text-[#064526] border border-[#C2E3CD] dark:bg-[#163626] dark:text-[#8DF0B8] dark:border-[#2F5E45]',
  Partial: 'bg-[#FEF3C7] text-[#92400E] border border-[#F6DF93] dark:bg-[#3D2B0D] dark:text-[#FCD34D] dark:border-[#78531A]',
  NotStarted: 'bg-[#F2F5F3] text-[#52645C] border border-[#DCE5DF] dark:bg-[#162920] dark:text-[#9CB4A7] dark:border-[#2A493A]',
  Returned: 'bg-[#FEF3F2] text-[#B42318] border border-[#F5C2C0] dark:bg-[#3A1614] dark:text-[#FCA5A5] dark:border-[#632925]',
};

function ToastBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
      <CheckCircle2 className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function CompletionBadge({ state }: { state: CompletionState }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2.5 py-0.5 text-[11.5px] font-bold ${COMPLETION_STYLES[state]}`}
    >
      {COMPLETION_LABELS[state]}
    </span>
  );
}

export function MarksEntryModule() {
  const { exams, classes, teachers, students, markSheets, saveMarkSheetRecord, returnMarkSheet, syncError } =
    usePortal();
  const { profile } = useAuth();

  const [activeTab, setActiveTab] = useState<MarksTabId>('overview');
  const [toast, setToast] = useState('');

  /* ── Tab 1: Overview state ── */
  const [examFilter, setExamFilter] = useState('সকল');
  const [classFilter, setClassFilter] = useState('সকল');
  const [sectionFilter, setSectionFilter] = useState('সকল');
  const [completionFilter, setCompletionFilter] = useState<'সকল' | CompletionState>('সকল');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectEntry, setInspectEntry] = useState<MarksOverviewEntry | null>(null);
  const [returnTarget, setReturnTarget] = useState<MarkSheetRecord | null>(null);
  const [returnReason, setReturnReason] = useState('');

  /* ── Tab 2: Manual Entry state ── */
  const [manualClass, setManualClass] = useState(classes[0]?.name ?? exams[0]?.className ?? '');
  const [manualSection, setManualSection] = useState('');
  const [manualExamId, setManualExamId] = useState('');
  const [manualSubject, setManualSubject] = useState('');
  const [manualTeacherName, setManualTeacherName] = useState('');
  const [draftRows, setDraftRows] = useState<StudentMarkRow[]>([]);
  const [manualDirty, setManualDirty] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3600);
  };

  /* ── Overview derived data ── */
  const allClassOptions = useMemo(() => {
    const names = new Set<string>();
    classes.forEach((c) => names.add(c.name));
    exams.forEach((e) => {
      if (e.className) names.add(e.className);
      e.classConfigs?.forEach((cc) => names.add(cc.className));
    });
    markSheets.forEach((ms) => names.add(ms.className));
    return Array.from(names).filter(Boolean);
  }, [classes, exams, markSheets]);

  const overviewSectionOptions = useMemo(() => {
    if (classFilter === 'সকল') return [];
    const fromClasses = getSectionsForClass(classes, classFilter);
    const set = new Set<string>(fromClasses);
    markSheets.forEach((ms) => {
      if (ms.className === classFilter && ms.section) set.add(ms.section);
    });
    exams.forEach((e) => {
      if (e.classConfigs) {
        e.classConfigs.forEach((cc) => {
          if (cc.className !== classFilter) return;
          if (cc.sectionName) set.add(cc.sectionName);
          cc.sections.forEach((s) => set.add(s));
        });
      } else if (e.className === classFilter) {
        e.sections.forEach((s) => set.add(s));
      }
    });
    return Array.from(set);
  }, [classes, classFilter, exams, markSheets]);

  const overviewEntries = useMemo(
    () =>
      buildMarksOverviewEntries({
        exams,
        classes,
        teachers,
        students,
        markSheets,
        examIdFilter: examFilter,
        classFilter,
        sectionFilter,
      }),
    [exams, classes, teachers, students, markSheets, examFilter, classFilter, sectionFilter]
  );

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return overviewEntries.filter((entry) => {
      if (completionFilter !== 'সকল' && entry.completionState !== completionFilter) return false;
      if (!q) return true;
      return (
        entry.subject.toLowerCase().includes(q) ||
        entry.teacherName.toLowerCase().includes(q) ||
        entry.examName.toLowerCase().includes(q) ||
        entry.className.toLowerCase().includes(q) ||
        entry.section.toLowerCase().includes(q)
      );
    });
  }, [overviewEntries, completionFilter, searchQuery]);

  const teacherSummaries = useMemo(
    () => summarizeTeacherProgress(overviewEntries),
    [overviewEntries]
  );

  const overviewStats = useMemo(() => {
    const totalSlots = overviewEntries.length;
    const completeSlots = overviewEntries.filter((e) => e.completionState === 'Complete').length;
    const incompleteSlots = totalSlots - completeSlots;
    const remainingStudentsTotal = overviewEntries.reduce((acc, e) => acc + e.remainingCount, 0);
    return { totalSlots, completeSlots, incompleteSlots, remainingStudentsTotal };
  }, [overviewEntries]);

  /* Keep inspection modal synced with latest markSheet state after return/save */
  const activeInspectEntry = useMemo(() => {
    if (!inspectEntry) return null;
    return overviewEntries.find((e) => e.key === inspectEntry.key) ?? inspectEntry;
  }, [inspectEntry, overviewEntries]);

  /* ── Manual Entry derived selections ── */
  const resolvedManualClass = allClassOptions.includes(manualClass)
    ? manualClass
    : allClassOptions[0] ?? '';

  const manualSectionOptions = useMemo(() => {
    if (!resolvedManualClass) return [];
    return getSectionsForClass(classes, resolvedManualClass);
  }, [classes, resolvedManualClass]);

  const resolvedManualSection = manualSectionOptions.includes(manualSection)
    ? manualSection
    : manualSectionOptions[0] ?? '';

  const manualExamOptions = useMemo(() => {
    if (!exams.length) return [];
    const matching: typeof exams = [];
    const others: typeof exams = [];
    for (const ex of exams) {
      const coversClassSec = ex.classConfigs?.length
        ? ex.classConfigs.some(
            (cc) =>
              cc.className === resolvedManualClass &&
              (cc.sectionName
                ? cc.sectionName === resolvedManualSection
                : !resolvedManualSection || cc.sections.includes(resolvedManualSection))
          )
        : ex.className === resolvedManualClass &&
          (!resolvedManualSection || ex.sections.includes(resolvedManualSection));
      if (coversClassSec) matching.push(ex);
      else others.push(ex);
    }
    return [...matching, ...others];
  }, [exams, resolvedManualClass, resolvedManualSection]);

  const activeManualExam = useMemo(
    () =>
      exams.find((e) => e.id === manualExamId) ??
      manualExamOptions[0] ??
      null,
    [exams, manualExamId, manualExamOptions]
  );

  const manualSubjectOptions = useMemo(() => {
    if (!resolvedManualClass) return [];
    return getSubjectsForManualEntry(
      classes,
      activeManualExam ?? undefined,
      resolvedManualClass,
      resolvedManualSection
    );
  }, [classes, activeManualExam, resolvedManualClass, resolvedManualSection]);

  const resolvedManualSubject = manualSubjectOptions.includes(manualSubject)
    ? manualSubject
    : manualSubjectOptions[0] ?? '';

  const manualSpec = useMemo(() => {
    if (!activeManualExam || !resolvedManualClass || !resolvedManualSection || !resolvedManualSubject) {
      return null;
    }
    return resolveManualEntrySpec({
      exam: activeManualExam,
      classes,
      teachers,
      className: resolvedManualClass,
      section: resolvedManualSection,
      subjectName: resolvedManualSubject,
      markSheets,
    });
  }, [
    activeManualExam,
    classes,
    teachers,
    resolvedManualClass,
    resolvedManualSection,
    resolvedManualSubject,
    markSheets,
  ]);

  /* Sync suggested teacher and draft rows whenever manual target changes */
  const manualTargetKey = manualSpec
    ? `${activeManualExam?.id}::${resolvedManualClass}::${resolvedManualSection}::${resolvedManualSubject}::${manualSpec.existingSheet?.updatedAt ?? ''}`
    : '';

  useEffect(() => {
    if (!manualSpec || !resolvedManualClass || !resolvedManualSection) {
      setDraftRows([]);
      setManualDirty(false);
      return;
    }
    const baseRows = manualSpec.existingSheet?.rows ?? [];
    setDraftRows(
      mergeStudentsIntoMarkRows(baseRows, students, resolvedManualClass, resolvedManualSection)
    );
    setManualTeacherName(
      manualSpec.suggestedTeacherName || teachers[0]?.name || profile?.name || 'অধ্যক্ষ'
    );
    setManualDirty(false);
  }, [manualTargetKey, students, teachers, profile?.name]);

  const manualTeacherOptions = useMemo(() => {
    const names = new Set<string>();
    teachers.forEach((t) => names.add(t.name));
    if (manualSpec?.suggestedTeacherName) names.add(manualSpec.suggestedTeacherName);
    const principalFallback = profile?.name?.trim() || 'অধ্যক্ষ';
    names.add(principalFallback);
    return Array.from(names).filter(Boolean);
  }, [teachers, manualSpec?.suggestedTeacherName, profile?.name]);

  const resolvedManualTeacherName =
    manualTeacherName && manualTeacherOptions.includes(manualTeacherName)
      ? manualTeacherName
      : manualSpec?.suggestedTeacherName || manualTeacherOptions[0] || 'অধ্যক্ষ';

  const manualEnteredCount = useMemo(() => {
    if (!manualSpec) return 0;
    return draftRows.filter((r) => isRowEntered(r, manualSpec.components)).length;
  }, [draftRows, manualSpec]);

  const manualRemainingCount = Math.max(0, draftRows.length - manualEnteredCount);

  const openEntryInManualMode = (entry: MarksOverviewEntry) => {
    setManualClass(entry.className);
    setManualSection(entry.section);
    setManualExamId(entry.examId);
    setManualSubject(entry.subject);
    if (entry.teacherAssigned) setManualTeacherName(entry.teacherName);
    setInspectEntry(null);
    setActiveTab('manual');
  };

  const updateComponentScore = (studentId: string, key: string, maxVal: number, raw: number) => {
    const clamped = Math.max(0, Math.min(maxVal, Number(raw) || 0));
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.studentId !== studentId) return row;
        if (key === 'written' || key === 'cq') return { ...row, written: clamped };
        if (key === 'mcq') return { ...row, mcq: clamped };
        if (key === 'practical') return { ...row, practical: clamped };
        return {
          ...row,
          customScores: { ...(row.customScores ?? {}), [key]: clamped },
        };
      })
    );
    setManualDirty(true);
  };

  const toggleAbsent = (studentId: string, absent: boolean) => {
    setDraftRows((prev) =>
      prev.map((row) =>
        row.studentId === studentId
          ? { ...row, absent, written: 0, mcq: 0, practical: 0, customScores: {} }
          : row
      )
    );
    setManualDirty(true);
  };

  const handleSaveManualMarks = (nextStatus: MarkSheetRecord['status']) => {
    if (!manualSpec || !activeManualExam || draftRows.length === 0) return;
    const matchedTeacher = teachers.find((t) => t.name === resolvedManualTeacherName);
    const actor = profile?.name?.trim() || 'অধ্যক্ষ';
    const note =
      nextStatus === 'Submitted'
        ? `অধ্যক্ষ কর্তৃক সরাসরি নম্বর সংরক্ষণ ও জমা (শিক্ষক: ${resolvedManualTeacherName})`
        : `অধ্যক্ষ কর্তৃক সরাসরি ড্রাফট সংরক্ষণ (শিক্ষক: ${resolvedManualTeacherName})`;

    const sheetToSave: MarkSheetRecord = {
      id: manualSpec.sheetId,
      examId: activeManualExam.id,
      className: resolvedManualClass,
      section: resolvedManualSection,
      subject: resolvedManualSubject,
      teacherName: resolvedManualTeacherName,
      teacherUid: matchedTeacher?.uid,
      fullMarks: manualSpec.fullMarks,
      passMarks: manualSpec.passMarks,
      writtenMax: manualSpec.writtenMax,
      mcqMax: manualSpec.mcqMax,
      practicalMax: manualSpec.practicalMax,
      passingSystem: manualSpec.passingSystem,
      pattern: manualSpec.pattern,
      components: manualSpec.components,
      status: nextStatus,
      updatedAt: 'আজ',
      rows: draftRows,
      history: manualSpec.existingSheet?.history ?? [],
    };
    saveMarkSheetRecord(sheetToSave, actor, note);
    setManualDirty(false);
    notify(
      nextStatus === 'Submitted'
        ? `${resolvedManualSubject} (${resolvedManualClass} · শাখা ${resolvedManualSection}) এর নম্বর সফলভাবে সংরক্ষণ ও জমা হয়েছে।`
        : `${resolvedManualSubject} (${resolvedManualClass} · শাখা ${resolvedManualSection}) এর নম্বর ড্রাফট হিসেবে সংরক্ষিত হয়েছে।`
    );
  };

  const handleReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget || !returnReason.trim()) return;
    returnMarkSheet(returnTarget.id, returnReason.trim());
    notify(
      `${returnTarget.subject} (${returnTarget.className} · শাখা ${returnTarget.section}) নম্বরপত্র শিক্ষকের কাছে ফেরত পাঠানো হয়েছে।`
    );
    setReturnTarget(null);
    setReturnReason('');
  };

  return (
    <div>
      <PageHeader
        title="নম্বর এন্ট্রি ও ড্রাফট"
        subtitle="শিক্ষকদের নম্বর এন্ট্রির অগ্রগতি পর্যবেক্ষণ করুন এবং প্রয়োজনে যেকোনো শ্রেণি, শাখা, পরীক্ষা, বিষয় ও শিক্ষকের বিপরীতে সরাসরি নম্বর এন্ট্রি করুন।"
      />

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}

      <ToastBanner message={toast} />

      {/* Two distinct sections switcher */}
      <div
        role="tablist"
        aria-label="নম্বর ব্যবস্থাপনা সেকশন"
        className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-[#DCE5DF] bg-white p-1.5 dark:border-[#233D30] dark:bg-[#112019]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          onClick={() => setActiveTab('overview')}
          className={`inline-flex flex-1 min-w-[240px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-[14px] font-bold transition-colors ${
            activeTab === 'overview'
              ? 'bg-[#064526] text-white'
              : 'text-[#3B4C44] hover:bg-[#F2F8F4] hover:text-[#064526] dark:text-[#C5D8CD] dark:hover:bg-[#1C382B]'
          }`}
        >
          <ClipboardCheck className="h-4 w-4 shrink-0" />
          শিক্ষকদের নম্বর এন্ট্রি পর্যবেক্ষণ
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'manual'}
          onClick={() => setActiveTab('manual')}
          className={`inline-flex flex-1 min-w-[240px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-[14px] font-bold transition-colors ${
            activeTab === 'manual'
              ? 'bg-[#064526] text-white'
              : 'text-[#3B4C44] hover:bg-[#F2F8F4] hover:text-[#064526] dark:text-[#C5D8CD] dark:hover:bg-[#1C382B]'
          }`}
        >
          <Edit3 className="h-4 w-4 shrink-0" />
          সরাসরি নম্বর এন্ট্রি
        </button>
      </div>

      {/* ────────────────── SECTION 1: Teacher Marks Submission Overview ────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="মোট বিষয় (স্লট)"
              value={toBengaliDigits(overviewStats.totalSlots)}
              tone="default"
            />
            <StatCard
              label="সম্পন্ন / জমা"
              value={toBengaliDigits(overviewStats.completeSlots)}
              tone="green"
            />
            <StatCard
              label="অসম্পূর্ণ / বাকি বিষয়"
              value={toBengaliDigits(overviewStats.incompleteSlots)}
              tone="amber"
            />
            <StatCard
              label="নম্বর বাকি (শিক্ষার্থী)"
              value={toBengaliDigits(overviewStats.remainingStudentsTotal)}
              tone={overviewStats.remainingStudentsTotal > 0 ? 'amber' : 'green'}
            />
          </div>

          {/* Filter bar */}
          <div className="grid grid-cols-1 gap-3 rounded-[18px] border border-[#DCE5DF] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-[#233D30] dark:bg-[#112019]">
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                পরীক্ষা
              </label>
              <select
                aria-label="পরীক্ষা নির্বাচন করুন"
                value={examFilter}
                onChange={(e) => setExamFilter(e.target.value)}
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              >
                <option value="সকল">সকল পরীক্ষা</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                শ্রেণি
              </label>
              <select
                aria-label="শ্রেণি ফিল্টার"
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setSectionFilter('সকল');
                }}
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              >
                <option value="সকল">সকল শ্রেণি</option>
                {allClassOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                শাখা
              </label>
              <select
                aria-label="শাখা ফিল্টার"
                disabled={classFilter === 'সকল' || overviewSectionOptions.length === 0}
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold disabled:bg-[#F5F8F6] disabled:text-[#8A9991] dark:border-[#233D30] dark:bg-[#112019]"
              >
                <option value="সকল">সকল শাখা</option>
                {overviewSectionOptions.map((sec) => (
                  <option key={sec} value={sec}>
                    শাখা {sec}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                অবস্থা
              </label>
              <select
                aria-label="অবস্থা ফিল্টার"
                value={completionFilter}
                onChange={(e) => setCompletionFilter(e.target.value as 'সকল' | CompletionState)}
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              >
                <option value="সকল">সকল অবস্থা</option>
                <option value="Complete">সম্পন্ন</option>
                <option value="Partial">আংশিক / অসম্পূর্ণ</option>
                <option value="NotStarted">শুরু হয়নি</option>
                <option value="Returned">ফেরত পাঠানো</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                খুঁজুন
              </label>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="বিষয় বা শিক্ষক..."
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
              />
            </div>
          </div>

          {/* Teacher-wise progress summary */}
          {teacherSummaries.length > 0 && (
            <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-[#064526] dark:text-[#8DF0B8]" />
                  <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    শিক্ষকভিত্তিক নম্বর এন্ট্রি অগ্রগতি
                  </h2>
                </div>
                <span className="text-[12.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                  মোট {toBengaliDigits(teacherSummaries.length)} জন
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {teacherSummaries.map((ts) => (
                  <div
                    key={ts.teacherName}
                    className="rounded-2xl border border-[#E4ECE7] bg-[#F8FBF9] p-4 dark:border-[#233D30] dark:bg-[#162920]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{ts.teacherName}</p>
                      <span className="tabular-nums rounded-md bg-white px-2 py-0.5 text-[12px] font-bold text-[#064526] border border-[#DCE5DF] dark:bg-[#112019] dark:text-[#8DF0B8] dark:border-[#233D30]">
                        {toBengaliDigits(ts.progressPercent)}%
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                      বিষয়: সম্পন্ন {toBengaliDigits(ts.completedSubjects)}/{toBengaliDigits(ts.totalSubjects)}
                      {ts.partialSubjects > 0 && ` · আংশিক ${toBengaliDigits(ts.partialSubjects)}`}
                      {ts.notStartedSubjects > 0 && ` · বাকি ${toBengaliDigits(ts.notStartedSubjects)}`}
                      {ts.returnedSubjects > 0 && ` · ফেরত ${toBengaliDigits(ts.returnedSubjects)}`}
                    </p>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#DCE5DF]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          ts.progressPercent === 100
                            ? 'bg-[#064526]'
                            : ts.progressPercent > 0
                              ? 'bg-[#D97706]'
                              : 'bg-[#94A3B8]'
                        }`}
                        style={{ width: `${Math.min(100, ts.progressPercent)}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      <span>এন্ট্রি: {toBengaliDigits(ts.enteredStudents)} জন</span>
                      <span className={ts.remainingStudents > 0 ? 'font-bold text-[#92400E] dark:text-[#FCD34D]' : 'text-[#064526] dark:text-[#8DF0B8]'}>
                        বাকি: {toBengaliDigits(ts.remainingStudents)} জন
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Subject-wise submission table */}
          <section className="overflow-hidden rounded-[20px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
              <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                পরীক্ষা, শ্রেণি, শাখা ও বিষয়ভিত্তিক অবস্থা
              </h2>
              <span className="text-[12.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                দেখাচ্ছে: {toBengaliDigits(visibleEntries.length)}টি বিষয়
              </span>
            </div>
            {visibleEntries.length === 0 ? (
              <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">
                নির্বাচিত ফিল্টারে কোনো পরীক্ষার বিষয় বা নম্বর এন্ট্রি তথ্য পাওয়া যায়নি।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-[13.5px]">
                  <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">পরীক্ষা</th>
                      <th className="px-4 py-3 font-semibold">শ্রেণি ও শাখা</th>
                      <th className="px-4 py-3 font-semibold">বিষয়</th>
                      <th className="px-4 py-3 font-semibold">শিক্ষক</th>
                      <th className="px-4 py-3 font-semibold">শিক্ষার্থী অগ্রগতি</th>
                      <th className="px-4 py-3 font-semibold">অবস্থা</th>
                      <th className="px-4 py-3 text-right font-semibold">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                    {visibleEntries.map((entry) => (
                      <tr key={entry.key} className="hover:bg-[#F8FBF9] dark:hover:bg-[#1A3327]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{entry.examName}</p>
                          <p className="text-[11.5px] text-[#64756D] dark:text-[#9CB4A7]">{entry.examType}</p>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#3B4C44] dark:text-[#C5D8CD]">
                          {entry.className} · শাখা {entry.section}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{entry.subject}</p>
                          <p className="text-[11.5px] text-[#64756D] dark:text-[#9CB4A7]">
                            পূর্ণমান: {toBengaliDigits(entry.fullMarks)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              entry.teacherAssigned
                                ? 'font-semibold text-[#2E3E37] dark:text-[#D1E3D8]'
                                : 'font-semibold text-[#B42318] dark:text-[#FCA5A5]'
                            }
                          >
                            {entry.teacherName}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="w-[155px]">
                            <div className="flex items-center justify-between text-[12px]">
                              <span className="tabular-nums font-bold text-[#064526] dark:text-[#8DF0B8]">
                                {toBengaliDigits(entry.enteredCount)}/{toBengaliDigits(entry.totalStudents)} জন
                              </span>
                              <span
                                className={`tabular-nums font-semibold ${
                                  entry.totalStudents === 0
                                    ? 'text-[#64756D] dark:text-[#9CB4A7]'
                                    : entry.remainingCount > 0
                                      ? 'text-[#92400E] dark:text-[#FCD34D]'
                                      : 'text-[#064526] dark:text-[#8DF0B8]'
                                }`}
                              >
                                {entry.totalStudents === 0
                                  ? 'শিক্ষার্থী নেই'
                                  : entry.remainingCount > 0
                                    ? `বাকি ${toBengaliDigits(entry.remainingCount)}`
                                    : 'সম্পূর্ণ'}
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#DCE5DF]">
                              <div
                                className={`h-full rounded-full ${
                                  entry.completionState === 'Complete'
                                    ? 'bg-[#064526]'
                                    : entry.completionState === 'Partial'
                                      ? 'bg-[#D97706]'
                                      : entry.completionState === 'Returned'
                                        ? 'bg-[#B42318]'
                                        : 'bg-[#94A3B8]'
                                }`}
                                style={{ width: `${Math.min(100, entry.progressPercent)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <CompletionBadge state={entry.completionState} />
                            {entry.markStatus !== 'NotStarted' && (
                              <StatusBadge status={entry.markStatus} />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectEntry(entry)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#ECF7F0] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              বিস্তারিত
                            </button>
                            <button
                              type="button"
                              onClick={() => openEntryInManualMode(entry)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#C9E8D4] bg-[#EDF8F1] px-2.5 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#DFF2E6] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              {entry.existingSheet ? 'সম্পাদনা' : 'এন্ট্রি'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ────────────────── SECTION 2: Manual Marks Entry ────────────────── */}
      {activeTab === 'manual' && (
        <div className="space-y-5">
          <div className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  সরাসরি নম্বর এন্ট্রি (অধ্যক্ষ / অনুমোদিত ব্যক্তি)
                </h2>
                <p className="mt-0.5 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  শ্রেণি, শাখা, পরীক্ষা, বিষয় ও দায়িত্বপ্রাপ্ত শিক্ষক নির্বাচন করে সরাসরি শিক্ষার্থীদের নম্বর প্রদান ও সংরক্ষণ করুন।
                </p>
              </div>
              {manualDirty && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F6DF93] bg-[#FEF3C7] px-3 py-1 text-[12px] font-bold text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  অসংরক্ষিত পরিবর্তন রয়েছে
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              {/* 1. Class */}
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">
                  ১. শ্রেণি নির্বাচন *
                </label>
                <select
                  aria-label="সরাসরি এন্ট্রি শ্রেণি"
                  value={resolvedManualClass}
                  onChange={(e) => {
                    const nextCls = e.target.value;
                    const nextSecs = getSectionsForClass(classes, nextCls);
                    setManualClass(nextCls);
                    setManualSection(nextSecs[0] ?? '');
                    setManualExamId('');
                    setManualSubject('');
                  }}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[13.5px] font-semibold focus:border-[#0B6B3A] focus:outline-none dark:border-[#2A493A] dark:bg-[#112019]"
                >
                  {allClassOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Section (filtered by selected class) */}
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">
                  ২. শাখা নির্বাচন *
                </label>
                {manualSectionOptions.length > 0 ? (
                  <select
                    aria-label="সরাসরি এন্ট্রি শাখা"
                    value={resolvedManualSection}
                    onChange={(e) => {
                      setManualSection(e.target.value);
                      setManualExamId('');
                      setManualSubject('');
                    }}
                    className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[13.5px] font-semibold focus:border-[#0B6B3A] focus:outline-none dark:border-[#2A493A] dark:bg-[#112019]"
                  >
                    {manualSectionOptions.map((sec) => (
                      <option key={sec} value={sec}>
                        শাখা {sec}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D4DFD8] bg-[#F7FAF8] px-3 py-2.5 text-[12.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                    এই শ্রেণিতে শাখা নেই
                  </div>
                )}
              </div>

              {/* 3. Exam */}
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">
                  ৩. পরীক্ষা নির্বাচন *
                </label>
                <select
                  aria-label="সরাসরি এন্ট্রি পরীক্ষা"
                  value={activeManualExam?.id ?? ''}
                  onChange={(e) => setManualExamId(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[13.5px] font-semibold focus:border-[#0B6B3A] focus:outline-none dark:border-[#2A493A] dark:bg-[#112019]"
                >
                  {manualExamOptions.length === 0 ? (
                    <option value="">কোনো পরীক্ষা নেই</option>
                  ) : (
                    manualExamOptions.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* 4. Subject (filtered by selected class + section + exam) */}
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">
                  ৪. বিষয় নির্বাচন *
                </label>
                <select
                  aria-label="সরাসরি এন্ট্রি বিষয়"
                  value={resolvedManualSubject}
                  onChange={(e) => setManualSubject(e.target.value)}
                  disabled={manualSubjectOptions.length === 0}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[13.5px] font-semibold focus:border-[#0B6B3A] focus:outline-none disabled:bg-[#F5F8F6] disabled:text-[#8A9991] dark:border-[#2A493A] dark:bg-[#112019]"
                >
                  {manualSubjectOptions.length === 0 ? (
                    <option value="">কোনো বিষয় নেই</option>
                  ) : (
                    manualSubjectOptions.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* 5. Assigned Teacher */}
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">
                  ৫. দায়িত্বপ্রাপ্ত শিক্ষক *
                </label>
                <select
                  aria-label="সরাসরি এন্ট্রি শিক্ষক"
                  value={resolvedManualTeacherName}
                  onChange={(e) => {
                    setManualTeacherName(e.target.value);
                    setManualDirty(true);
                  }}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[13.5px] font-semibold focus:border-[#0B6B3A] focus:outline-none dark:border-[#2A493A] dark:bg-[#112019]"
                >
                  {manualTeacherOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {!activeManualExam ? (
            <div className="rounded-[20px] border border-[#DCE5DF] bg-white p-10 text-center text-[14px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
              নম্বর এন্ট্রি করার আগে অন্তত একটি পরীক্ষা তৈরি করুন।
            </div>
          ) : !manualSpec ? (
            <div className="rounded-[20px] border border-[#DCE5DF] bg-white p-10 text-center text-[14px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
              অনুগ্রহ করে শ্রেণি, শাখা, পরীক্ষা এবং বিষয় নির্বাচন করুন।
            </div>
          ) : (
            <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
              {/* Summary strip */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] bg-[#F4FAF6] px-4 py-3 text-[13px] dark:border-[#233D30] dark:bg-[#162920]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#2E3E37] dark:text-[#D1E3D8]">
                  <span>
                    <strong className="text-[#064526] dark:text-[#8DF0B8]">{activeManualExam.name}</strong>
                  </span>
                  <span>
                    শ্রেণি: <strong>{resolvedManualClass} · শাখা {resolvedManualSection}</strong>
                  </span>
                  <span>
                    বিষয়: <strong>{resolvedManualSubject}</strong>
                  </span>
                  <span>
                    শিক্ষক: <strong>{resolvedManualTeacherName}</strong>
                  </span>
                  <span>
                    পূর্ণমান: <strong>{toBengaliDigits(manualSpec.fullMarks)}</strong> · পাস:{' '}
                    <strong>{toBengaliDigits(manualSpec.passMarks)}</strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[12px] font-bold text-[#064526] border border-[#C9E8D4] dark:bg-[#112019] dark:text-[#8DF0B8] dark:border-[#2F5E45]">
                    <Users className="h-3.5 w-3.5" />
                    এন্ট্রি: {toBengaliDigits(manualEnteredCount)}/{toBengaliDigits(draftRows.length)}
                  </span>
                  <span className="inline-flex items-center rounded-md bg-white px-2.5 py-1 text-[12px] font-bold text-[#92400E] border border-[#F6DF93] dark:bg-[#112019] dark:text-[#FCD34D]">
                    বাকি: {toBengaliDigits(manualRemainingCount)} জন
                  </span>
                  {manualSpec.existingSheet && <StatusBadge status={manualSpec.existingSheet.status} />}
                </div>
              </div>

              {draftRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D4DFD8] bg-[#F8FBF9] p-8 text-center text-[14px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  {resolvedManualClass} শ্রেণির শাখা {resolvedManualSection}-এ এখনো কোনো শিক্ষার্থী ভর্তি করা হয়নি।
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-[#E4ECE7] dark:border-[#233D30]">
                    <table className="w-full min-w-[780px] text-left text-[13.5px]">
                      <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">রোল</th>
                          <th className="px-4 py-3 font-semibold">Student ID</th>
                          <th className="px-4 py-3 font-semibold">শিক্ষার্থীর নাম</th>
                          {manualSpec.components.map((comp) => (
                            <th key={comp.key} className="px-3 py-3 font-semibold">
                              {comp.label}{' '}
                              <span className="text-[11px] font-normal text-[#64756D] dark:text-[#9CB4A7]">
                                (/{toBengaliDigits(comp.fullMarks)})
                              </span>
                            </th>
                          ))}
                          <th className="px-3 py-3 font-semibold">অনুপস্থিত</th>
                          <th className="px-4 py-3 font-semibold">মোট</th>
                          <th className="px-4 py-3 font-semibold">গ্রেড ও অবস্থা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                        {draftRows.map((row) => {
                          const evaluated = evaluateMarkRow(
                            row,
                            manualSpec.components,
                            manualSpec.fullMarks,
                            manualSpec.passMarks,
                            manualSpec.passingSystem
                          );
                          return (
                            <tr
                              key={row.studentId}
                              className={row.absent ? 'bg-[#FEF8F7] dark:bg-[#3A1614]/50' : 'hover:bg-[#F8FBF9] dark:hover:bg-[#1A3327]'}
                            >
                              <td className="tabular-nums px-4 py-2.5 font-semibold">
                                {toBengaliDigits(row.roll)}
                              </td>
                              <td className="px-4 py-2.5 font-latin text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                                {row.studentId}
                              </td>
                              <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                                {row.studentName}
                              </td>
                              {manualSpec.components.map((comp) => {
                                const val = getScoreValue(row, comp.key);
                                return (
                                  <td key={comp.key} className="px-3 py-2">
                                    <input
                                      type="number"
                                      min={0}
                                      max={comp.fullMarks}
                                      disabled={row.absent}
                                      aria-label={`${row.studentName} ${comp.label}`}
                                      value={row.absent ? 0 : val}
                                      onChange={(e) =>
                                        updateComponentScore(
                                          row.studentId,
                                          comp.key,
                                          comp.fullMarks,
                                          Number(e.target.value)
                                        )
                                      }
                                      className="tabular-nums w-20 rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13.5px] font-semibold focus:border-[#0B6B3A] focus:outline-none disabled:bg-[#EEF2EF] disabled:text-[#8A9991] dark:border-[#2A493A] dark:bg-[#112019]"
                                    />
                                  </td>
                                );
                              })}
                              <td className="px-3 py-2">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-[#4E6057] dark:text-[#B9CEC2]">
                                  <input
                                    type="checkbox"
                                    checked={row.absent}
                                    onChange={(e) => toggleAbsent(row.studentId, e.target.checked)}
                                    className="h-4 w-4 accent-[#B42318]"
                                  />
                                  হ্যাঁ
                                </label>
                              </td>
                              <td className="tabular-nums px-4 py-2.5 font-bold text-[#064526] dark:text-[#8DF0B8]">
                                {row.absent ? '—' : toBengaliDigits(evaluated.total)}
                              </td>
                              <td className="px-4 py-2.5">
                                {row.absent ? (
                                  <span className="rounded-md bg-[#FEF3F2] px-2 py-0.5 text-[11.5px] font-bold text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
                                    অনুপস্থিত
                                  </span>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-bold ${
                                      evaluated.passed
                                        ? 'bg-[#E1F3E7] text-[#064526] dark:text-[#8DF0B8]'
                                        : 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]'
                                    }`}
                                  >
                                    {evaluated.grade.letter} ({formatBengaliGpa(evaluated.grade.gpa)})
                                    · {evaluated.passed ? 'পাস' : 'ফেল'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('overview')}
                      className="cursor-pointer rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#3B4C44] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#C5D8CD] dark:hover:bg-[#1C382B]"
                    >
                      পর্যবেক্ষণ তালিকায় ফিরুন
                    </button>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSaveManualMarks('Draft')}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#064526] bg-white px-5 py-2.5 text-[13.5px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                      >
                        <Save className="h-4 w-4" />
                        ড্রাফট সংরক্ষণ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveManualMarks('Submitted')}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
                      >
                        <Send className="h-4 w-4" />
                        সংরক্ষণ ও জমা দিন
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      )}

      {/* ────────────────── Subject Detailed Marks Verification Modal ────────────────── */}
      <ModalShell
        open={Boolean(activeInspectEntry)}
        onClose={() => setInspectEntry(null)}
        maxWidth="max-w-[820px]"
        title={
          activeInspectEntry
            ? `${activeInspectEntry.subject} — ${activeInspectEntry.className} · শাখা ${activeInspectEntry.section}`
            : ''
        }
        subtitle={
          activeInspectEntry
            ? `${activeInspectEntry.examName} · শিক্ষক: ${activeInspectEntry.teacherName}`
            : undefined
        }
      >
        {activeInspectEntry && (
          <div className="space-y-4 text-[13.5px]">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE5DF] bg-[#F4FAF6] px-4 py-3 dark:border-[#233D30] dark:bg-[#162920]">
              <div className="flex flex-wrap items-center gap-3">
                <CompletionBadge state={activeInspectEntry.completionState} />
                {activeInspectEntry.markStatus !== 'NotStarted' && (
                  <StatusBadge status={activeInspectEntry.markStatus} />
                )}
                <span className="text-[#3B4C44] dark:text-[#C5D8CD]">
                  পূর্ণমান: <strong>{toBengaliDigits(activeInspectEntry.fullMarks)}</strong> · পাস:{' '}
                  <strong>{toBengaliDigits(activeInspectEntry.passMarks)}</strong>
                </span>
              </div>
              <div className="tabular-nums text-[13px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                এন্ট্রি সম্পন্ন: {toBengaliDigits(activeInspectEntry.enteredCount)}/
                {toBengaliDigits(activeInspectEntry.totalStudents)} জন (বাকি{' '}
                {toBengaliDigits(activeInspectEntry.remainingCount)})
              </div>
            </div>

            {activeInspectEntry.returnNote && (
              <p className="rounded-xl bg-[#FEF3F2] px-3.5 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
                ফেরত পাঠানোর কারণ: {activeInspectEntry.returnNote}
              </p>
            )}

            {activeInspectEntry.existingSheet && activeInspectEntry.existingSheet.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-[#E4ECE7] dark:border-[#233D30]">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">রোল</th>
                      <th className="px-4 py-2.5 font-semibold">Student ID</th>
                      <th className="px-4 py-2.5 font-semibold">শিক্ষার্থী</th>
                      {activeInspectEntry.components.map((comp) => (
                        <th key={comp.key} className="px-3 py-2.5 font-semibold">
                          {comp.label}
                        </th>
                      ))}
                      <th className="px-4 py-2.5 font-semibold">মোট</th>
                      <th className="px-4 py-2.5 font-semibold">গ্রেড</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                    {activeInspectEntry.existingSheet.rows.map((r) => {
                      const evaluated = evaluateMarkRow(
                        r,
                        activeInspectEntry.components,
                        activeInspectEntry.fullMarks,
                        activeInspectEntry.passMarks,
                        activeInspectEntry.passingSystem
                      );
                      return (
                        <tr key={r.studentId}>
                          <td className="tabular-nums px-4 py-2.5 font-semibold">
                            {toBengaliDigits(r.roll)}
                          </td>
                          <td className="px-4 py-2.5 font-latin text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                            {r.studentId}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            {r.studentName}
                          </td>
                          {activeInspectEntry.components.map((comp) => (
                            <td key={comp.key} className="tabular-nums px-3 py-2.5">
                              {r.absent ? '—' : toBengaliDigits(getScoreValue(r, comp.key))}
                            </td>
                          ))}
                          <td className="tabular-nums px-4 py-2.5 font-bold text-[#064526] dark:text-[#8DF0B8]">
                            {r.absent ? 'অনুপস্থিত' : toBengaliDigits(evaluated.total)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11.5px] font-bold ${
                                r.absent || !evaluated.passed
                                  ? 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]'
                                  : 'bg-[#E1F3E7] text-[#064526] dark:text-[#8DF0B8]'
                              }`}
                            >
                              {r.absent
                                ? 'অনুপস্থিত'
                                : `${evaluated.grade.letter} (${formatBengaliGpa(evaluated.grade.gpa)})`}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D4DFD8] bg-[#F8FBF9] p-8 text-center text-[13.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                এই বিষয়ের জন্য এখনো কোনো নম্বর এন্ট্রি করা হয়নি। আপনি চাইলে নিচের বাটনে ক্লিক করে সরাসরি নম্বর এন্ট্রি করতে পারেন।
              </div>
            )}

            {activeInspectEntry.existingSheet &&
              (activeInspectEntry.existingSheet.attachments?.length ?? 0) > 0 && (
                <MarkSheetAttachmentsPanel
                  sheetLabel={`${activeInspectEntry.className}_${activeInspectEntry.section}_${activeInspectEntry.subject}`}
                  attachments={activeInspectEntry.existingSheet.attachments ?? []}
                  uploaderName={activeInspectEntry.teacherName}
                  readOnly={true}
                />
              )}

            {activeInspectEntry.existingSheet &&
              activeInspectEntry.existingSheet.history.length > 0 && (
                <div className="rounded-xl border border-[#E6EEE9] bg-[#FBFDFB] px-4 py-3 text-[12px] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  <p className="mb-1.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">ইতিহাস ও যাচাই লগ</p>
                  <ul className="space-y-1">
                    {activeInspectEntry.existingSheet.history.slice(0, 4).map((h, i) => (
                      <li key={i}>
                        • <strong>{h.by}</strong> ({h.at}): {h.note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {activeInspectEntry.existingSheet?.status === 'Submitted' && (
                <button
                  type="button"
                  onClick={() => {
                    const sheet = activeInspectEntry.existingSheet!;
                    setInspectEntry(null);
                    setReturnTarget(sheet);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF3F2] px-4 py-2 text-[13px] font-semibold text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  সংশোধনের জন্য ফেরত
                </button>
              )}
              <button
                type="button"
                onClick={() => openEntryInManualMode(activeInspectEntry)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                সরাসরি নম্বর এন্ট্রি / সম্পাদনা
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* ────────────────── Return Mark Sheet Modal ────────────────── */}
      <ModalShell
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title="নম্বরপত্র ফেরত পাঠান"
        subtitle={returnTarget ? `${returnTarget.subject} · ${returnTarget.teacherName}` : undefined}
      >
        <form onSubmit={handleReturn} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold">সংশোধনের কারণ *</label>
            <textarea
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="কোন নম্বরে বা রোলে পুনঃযাচাই প্রয়োজন তা লিখুন..."
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReturnTarget(null)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#B42318] px-5 py-2 text-[13.5px] font-semibold text-white"
            >
              ফেরত পাঠান
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
