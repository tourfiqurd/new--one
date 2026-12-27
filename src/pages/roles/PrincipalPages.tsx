import {
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Plus,
  Printer,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AuditLogPanel,
  BulkMarksheetsModal,
  exportRowsToCsv,
  MarksheetPreviewModal,
  ModalShell,
  NoticeBoardPanel,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/portal/PortalUI';
import { CreateAcademicSessionModal } from '../../components/portal/AcademicSessionModal';
import { BulkResultCardsPanel } from '../../components/portal/BulkResultCardsPanel';
import { MarksProgressPanel } from '../../components/portal/MarksProgressPanel';
import { triggerPrintWithOrientation } from '../../utils/printPage';
import {
  BulkStudentIdCardsModal,
  StudentIdCardModal,
} from '../../components/portal/StudentIdCard';
import {
  ManualPasswordResetModal,
  type ManualSecurityTarget,
} from '../../components/portal/ManualUserSecurityModal';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type {
  MarkSheetRecord,
  SchoolSettings,
  StudentRecord,
  StudentStatus,
  TeacherRecord,
} from '../../data/portalTypes';
import {
  calculateSubjectGrade,
  calculateTranscriptGpa,
  formatBengaliGpa,
  toBengaliDigits,
  type SubjectMark,
} from '../../utils/academic';
import {
  getOptionalSubjectsForClassAndSection,
  getSectionsForClass,
  getSubjectsForClassAndSection,
} from '../../utils/academicFilters';
import { findClassTeacherConflict } from '../../utils/academicYearUpgrade';
import { SchoolLogoImage, UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  isValidImageUrl,
  sanitizeOptionalImageUrl,
} from '../../utils/bangladeshLocations';
import {
  compressStudentPhotoFile,
  isRenderableImageSrc,
  sanitizeOptionalPhotoSrc,
} from '../../utils/imageUpload';
import {
  checkStudentDependencies,
  checkTeacherDependencies,
} from '../../utils/schoolOperations';
import { buildRealSubjectMarksForStudent } from '../../utils/rtdbHelpers';

function buildSubjectMarksForStudent(
  student: StudentRecord,
  examId: string,
  markSheets: MarkSheetRecord[],
  includeFourthMarker = true,
  _isFirebaseMode = false
): SubjectMark[] {
  return buildRealSubjectMarksForStudent(
    student,
    examId,
    markSheets,
    includeFourthMarker
  );
}

function ToastBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
      <CheckCircle2 className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

/* ───────────────────── 1. অধ্যক্ষ ড্যাশবোর্ড (স্কুল কন্ট্রোল) ───────────────────── */
export function PrincipalOverviewPage() {
  const {
    classes,
    teachers,
    students,
    exams,
    markSheets,
    notices,
    settings,
    academicSessions,
    selectedAcademicYear,
    setSelectedAcademicYear,
    sessionCountsByYear,
  } = usePortal();
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [toast, setToast] = useState('');

  const activeSession =
    academicSessions.find((s) => s.year === selectedAcademicYear) ?? academicSessions[0];

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const totalSections = classes.reduce((acc, c) => acc + c.sections.length, 0);
  const submittedSheets = markSheets.filter(
    (m) => m.status === 'Submitted' || m.status === 'Verified'
  ).length;
  const markProgress = markSheets.length
    ? Math.round((submittedSheets / markSheets.length) * 100)
    : 0;
  const pendingResults = exams.filter((e) => e.resultStatus !== 'Published').length;
  const publishedResults = exams.filter((e) => e.resultStatus === 'Published').length;
  const recentNotices = notices.filter((n) => n.scope === 'institution').slice(0, 4);

  const classDistribution = classes.map((cls) => {
    const enrolled = cls.sections.reduce((acc, s) => acc + s.studentCount, 0);
    return { name: cls.name, code: cls.code, count: enrolled };
  });
  const maxCount = Math.max(1, ...classDistribution.map((d) => d.count));

  return (
    <div>
      <PageHeader
        title="অধ্যক্ষ ড্যাশবোর্ড (স্কুল কন্ট্রোল)"
        subtitle={`${settings.schoolName} · শিক্ষাবর্ষ ${selectedAcademicYear} · সেশন ${activeSession?.label || settings.session}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/dashboard/principal/passwords"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#C9D9CF] bg-white px-4 py-2.5 text-[13.5px] font-bold text-[#064526] transition-colors hover:bg-[#EDF8F1] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
            >
              <KeyRound className="h-4 w-4" />
              পাসওয়ার্ড রিসেট
            </Link>
            <button
              type="button"
              onClick={() => setShowCreateSession(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#0B6B3A]"
            >
              <CalendarPlus className="h-4 w-4" />
              নতুন শিক্ষাবর্ষ তৈরি করুন
            </button>
          </div>
        }
      />

      <ToastBanner message={toast} />

      {/* Active Academic Session Selector Strip */}
      <section
        aria-label="শিক্ষাবর্ষ তালিকা"
        className="mb-5 rounded-[18px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              সক্রিয় শিক্ষাবর্ষ নির্বাচন করুন
            </p>
            <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
              নির্বাচিত শিক্ষাবর্ষের ({selectedAcademicYear}) সকল তথ্য আলাদাভাবে দেখানো হচ্ছে।
            </p>
          </div>
          <span className="tabular-nums text-[12px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
            মোট শিক্ষাবর্ষ: {toBengaliDigits(academicSessions.length)}টি
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2.5">
          {academicSessions.map((sess) => {
            const isSelected = sess.year === selectedAcademicYear;
            const counts = sessionCountsByYear[sess.year];
            return (
              <button
                key={sess.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedAcademicYear(sess.year)}
                className={`flex cursor-pointer flex-col items-start rounded-xl border px-3.5 py-2 text-left transition-colors ${
                  isSelected
                    ? 'border-[#064526] bg-[#EDF8F1] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                    : 'border-[#DCE5DF] bg-[#FAFBF9] text-[#1B2B25] hover:border-[#9EB7A8] hover:bg-[#F3F8F5] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#D1E3D8]'
                }`}
              >
                <span className="text-[13.5px] font-bold">
                  শিক্ষাবর্ষ {sess.year}
                  {sess.isDefault ? (
                    <span className="ml-1.5 text-[11px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      (ডিফল্ট)
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 tabular-nums text-[11.5px] text-[#52645C] dark:text-[#9CB4A7]">
                  শিক্ষার্থী {toBengaliDigits(counts?.students ?? 0)} · শ্রেণি{' '}
                  {toBengaliDigits(counts?.classes ?? 0)} · পরীক্ষা{' '}
                  {toBengaliDigits(counts?.exams ?? 0)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="মোট শিক্ষার্থী"
          value={toBengaliDigits(students.length)}
          note={`শিক্ষাবর্ষ ${selectedAcademicYear} এর ভর্তি তালিকা`}
          tone="green"
        />
        <StatCard
          label="মোট শিক্ষক"
          value={toBengaliDigits(teachers.length)}
          note={`শিক্ষাবর্ষ ${selectedAcademicYear} এর শিক্ষক`}
        />
        <StatCard
          label="শ্রেণি ও শাখা"
          value={`${toBengaliDigits(classes.length)} / ${toBengaliDigits(totalSections)}`}
          note={`শিক্ষাবর্ষ ${selectedAcademicYear} এর কাঠামো`}
        />
        <StatCard
          label="চলমান / প্রকাশিত পরীক্ষা"
          value={`${toBengaliDigits(exams.length)} / ${toBengaliDigits(publishedResults)}`}
          note={`অনুমোদন বাকি: ${toBengaliDigits(pendingResults)}টি`}
          tone={pendingResults > 0 ? 'amber' : 'green'}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 lg:col-span-7 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                শ্রেণিভিত্তিক শিক্ষার্থী সংখ্যা
              </h2>
              <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                প্রতিটি শ্রেণির শাখাগুলোর সমন্বিত আসন ও ভর্তি চিত্র
              </p>
            </div>
            <span className="rounded-lg bg-[#E9F6EE] px-2.5 py-1 text-[12px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              EIIN: {toBengaliDigits(settings.eiin)}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {classDistribution.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CFDAD3] bg-[#FAFBF9] px-4 py-8 text-center text-[13.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                শিক্ষাবর্ষ {selectedAcademicYear}-এ এখনো কোনো শ্রেণি যুক্ত করা হয়নি।
              </div>
            ) : (
              classDistribution.map((item) => {
              const pct = Math.max(8, Math.round((item.count / maxCount) * 100));
              return (
                <div key={item.code}>
                  <div className="mb-1.5 flex items-center justify-between text-[13.5px]">
                    <span className="font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                      {item.name} শ্রেণি ({item.code})
                    </span>
                    <span className="tabular-nums font-bold text-[#064526] dark:text-[#8DF0B8]">
                      {toBengaliDigits(item.count)} জন
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-[#EDF3EF]">
                    <div
                      className="h-full rounded-full bg-[#0B6B3A] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
            )}
          </div>
        </section>

        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 lg:col-span-5 dark:border-[#233D30] dark:bg-[#112019]">
          <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            নম্বর এন্ট্রি অগ্রগতি
          </h2>
          <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            জমা ও যাচাইকৃত নম্বরপত্রের হার
          </p>

          <div className="mt-4 rounded-xl bg-[#F4FAF6] p-4 dark:bg-[#162920]">
            <div className="flex items-end justify-between">
              <span className="text-[13px] font-semibold text-[#3B4C44] dark:text-[#C5D8CD]">সামগ্রিক সম্পন্নতা</span>
              <span className="tabular-nums font-display text-[28px] font-extrabold leading-none text-[#064526] dark:text-[#8DF0B8]">
                {toBengaliDigits(markProgress)}%
              </span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#DCEBE2]">
              <div
                className="h-full rounded-full bg-[#064526]"
                style={{ width: `${markProgress}%` }}
              />
            </div>
            <p className="mt-2 text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
              মোট {toBengaliDigits(markSheets.length)}টির মধ্যে{' '}
              {toBengaliDigits(submittedSheets)}টি নম্বরপত্র জমা হয়েছে
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            {markSheets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CFDAD3] bg-[#FAFBF9] px-4 py-6 text-center text-[13px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                শিক্ষাবর্ষ {selectedAcademicYear}-এ এখনো কোনো নম্বরপত্র নেই।
              </div>
            ) : (
              markSheets.slice(0, 4).map((sheet) => (
                <div
                  key={sheet.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E7EFEA] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {sheet.subject} · {sheet.className} ({sheet.section})
                    </p>
                    <p className="truncate text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">{sheet.teacherName}</p>
                  </div>
                  <StatusBadge status={sheet.status} />
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Shared Marks Entry Progress Panel (identical data shown on Class Teacher Dashboard) */}
      <div className="mt-6">
        <MarksProgressPanel
          title="বিষয় ও শিক্ষকভিত্তিক নম্বর এন্ট্রি অগ্রগতি"
          subtitle="কোন শিক্ষক নম্বর জমা দিয়েছেন, কার বাকি এবং কতজন শিক্ষার্থীর নম্বর এন্ট্রি হয়েছে — শ্রেণিশিক্ষকের ড্যাশবোর্ডের সাথে একক লাইভ তথ্য।"
          exams={exams}
          classes={classes}
          teachers={teachers}
          students={students}
          markSheets={markSheets}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">সাম্প্রতিক ভর্তি</h3>
          <div className="mt-3 divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {students.length === 0 ? (
              <p className="py-5 text-center text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                এই শিক্ষাবর্ষে কোনো শিক্ষার্থী ভর্তি হয়নি।
              </p>
            ) : (
              students.slice(0, 4).map((st) => (
                <div key={st.id} className="flex items-center justify-between py-2.5 text-[13.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{st.name}</p>
                    <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      {st.className} · {st.section} · রোল {toBengaliDigits(st.roll)}
                    </p>
                  </div>
                  <StatusBadge status={st.status} />
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">শিক্ষক তালিকা (সংক্ষিপ্ত)</h3>
          <div className="mt-3 divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {teachers.length === 0 ? (
              <p className="py-5 text-center text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                এই শিক্ষাবর্ষে কোনো শিক্ষক যুক্ত নেই।
              </p>
            ) : (
              teachers.slice(0, 4).map((t) => (
                <div key={t.id} className="py-2.5 text-[13.5px]">
                  <p className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{t.name}</p>
                  <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    {t.designation} · {t.department}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">সাম্প্রতিক নোটিশ</h3>
          <div className="mt-3 divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {recentNotices.length === 0 ? (
              <p className="py-5 text-center text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                এই শিক্ষাবর্ষে কোনো নোটিশ প্রকাশিত হয়নি।
              </p>
            ) : (
              recentNotices.map((n) => (
                <div key={n.id} className="py-2.5 text-[13.5px]">
                  <p className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{n.title}</p>
                  <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    {n.category} · {n.publishedAt}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {showCreateSession && (
        <CreateAcademicSessionModal
          onClose={() => setShowCreateSession(false)}
          onCreated={(year) => notify(`নতুন শিক্ষাবর্ষ ${year} সফলভাবে তৈরি হয়েছে।`)}
        />
      )}
    </div>
  );
}

/* ───────────────────── 2. শ্রেণি, শাখা ও বিষয় নিয়ন্ত্রণ ───────────────────── */
export function PrincipalClassesPage() {
  const { classes, students, addClass, deleteClass, addSection, addSubject, deleteSubject } =
    usePortal();
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? '');
  const [toast, setToast] = useState('');
  const [classDeleteTarget, setClassDeleteTarget] = useState<(typeof classes)[number] | null>(null);

  const [showAddClass, setShowAddClass] = useState(false);
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [classLevel, setClassLevel] = useState('মাধ্যমিক');

  const [showAddSection, setShowAddSection] = useState(false);
  const [secName, setSecName] = useState('');
  const [secCode, setSecCode] = useState('');
  const [secCap, setSecCap] = useState(45);

  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subOptional, setSubOptional] = useState(false);
  const [subClassId, setSubClassId] = useState('');
  const [subSections, setSubSections] = useState<string[]>([]);

  const activeClass = classes.find((c) => c.id === selectedClassId) ?? classes[0];
  const targetSubjectClass = classes.find((c) => c.id === subClassId) ?? activeClass;

  const openAddSubjectModal = () => {
    const initialClass = activeClass ?? classes[0];
    setSubClassId(initialClass?.id ?? '');
    setSubSections(initialClass ? initialClass.sections.map((s) => s.name) : []);
    setSubCode('');
    setSubName('');
    setSubOptional(false);
    setShowAddSubject(true);
  };

  const handleSubjectClassChange = (nextClassId: string) => {
    setSubClassId(nextClassId);
    const found = classes.find((c) => c.id === nextClassId);
    setSubSections(found ? found.sections.map((s) => s.name) : []);
  };

  const toggleSubjectSection = (sectionName: string) => {
    setSubSections((prev) =>
      prev.includes(sectionName) ? prev.filter((s) => s !== sectionName) : [...prev, sectionName]
    );
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim() || !classCode.trim()) return;
    addClass(className.trim(), classCode.trim(), classLevel);
    setClassName('');
    setClassCode('');
    setShowAddClass(false);
    notify('নতুন শ্রেণি সফলভাবে যুক্ত করা হয়েছে।');
  };

  const handleCreateSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !secName.trim() || !secCode.trim()) return;
    addSection(activeClass.id, secName.trim(), secCode.trim(), Number(secCap) || 40);
    setSecName('');
    setSecCode('');
    setShowAddSection(false);
    notify(`${activeClass.name} শ্রেণিতে নতুন শাখা যুক্ত হয়েছে।`);
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSubjectClass || !subName.trim() || !subCode.trim()) return;
    const assignedSections =
      targetSubjectClass.sections.length > 0 && subSections.length > 0
        ? subSections
        : targetSubjectClass.sections.map((s) => s.name);

    addSubject(targetSubjectClass.id, {
      code: subCode.trim(),
      name: subName.trim(),
      isOptional: subOptional,
      group: 'সকল',
      sections: assignedSections,
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 70,
      mcqMax: 30,
      practicalMax: 0,
    });
    setSelectedClassId(targetSubjectClass.id);
    setSubCode('');
    setSubName('');
    setSubOptional(false);
    setSubSections([]);
    setShowAddSubject(false);
    notify(`${targetSubjectClass.name} শ্রেণিতে নতুন বিষয় সফলভাবে যুক্ত হয়েছে।`);
  };

  return (
    <div>
      <PageHeader
        title="শ্রেণি, শাখা ও বিষয় নিয়ন্ত্রণ"
        subtitle="প্রতিষ্ঠানের শ্রেণি কাঠামো, শাখার আসন সংখ্যা এবং বিষয়ের নম্বর বণ্টন পরিচালনা করুন।"
        action={
          <button
            type="button"
            onClick={() => setShowAddClass(true)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
          >
            <Plus className="h-4 w-4" />
            নতুন শ্রেণি তৈরি
          </button>
        }
      />

      <ToastBanner message={toast} />

      <div className="mb-5 flex flex-wrap gap-2">
        {classes.map((cls) => (
          <button
            key={cls.id}
            type="button"
            onClick={() => setSelectedClassId(cls.id)}
            className={`cursor-pointer rounded-xl border px-4 py-2.5 text-[14px] font-semibold transition-colors ${
              activeClass?.id === cls.id
                ? 'border-[#064526] bg-[#064526] text-white'
                : 'border-[#DCE5DF] bg-white text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]'
            }`}
          >
            {cls.name} শ্রেণি ({cls.code})
          </button>
        ))}
      </div>

      {activeClass && (
        <div className="space-y-6">
          <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {activeClass.name} শ্রেণির শাখাসমূহ
                </h2>
                <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">স্তর: {activeClass.level}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSection(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3.5 py-2 text-[13px] font-semibold text-[#064526] hover:bg-[#E4F3EA] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#204533]"
                >
                  <Plus className="h-4 w-4" />
                  শাখা যোগ করুন
                </button>
                <button
                  type="button"
                  onClick={() => setClassDeleteTarget(activeClass)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-white px-3 py-2 text-[13px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:bg-[#112019] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                >
                  <Trash2 className="h-4 w-4" />
                  শ্রেণি মুছুন
                </button>
              </div>
            </div>

            {activeClass.sections.length === 0 ? (
              <p className="rounded-xl bg-[#F7FAF8] p-5 text-[13.5px] text-[#5B6C64] dark:bg-[#162920] dark:text-[#9CB4A7]">
                এই শ্রেণিতে এখনো কোনো শাখা যোগ করা হয়নি।
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activeClass.sections.map((sec) => (
                  <div
                    key={sec.id}
                    className="rounded-2xl border border-[#E1EAE4] bg-[#FCFDFC] p-4 dark:bg-[#13251D]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        শাখা {sec.name}
                      </h3>
                      <span className="font-latin rounded-md bg-[#E8F5ED] px-2 py-0.5 text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                        {sec.code}
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] text-[#4E6057] dark:text-[#B9CEC2]">
                      শিক্ষার্থী:{' '}
                      <strong className="tabular-nums text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {toBengaliDigits(sec.studentCount)} / {toBengaliDigits(sec.capacity)}
                      </strong>
                    </p>
                    <p className="mt-1 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      শ্রেণি শিক্ষক: {sec.classTeacher}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  বিষয় তালিকা
                </h2>
                <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  শ্রেণি ও শাখাভিত্তিক আবশ্যিক ও ঐচ্ছিক (৪র্থ) বিষয়সমূহ পরিচালনা করুন
                </p>
              </div>
              <button
                type="button"
                onClick={openAddSubjectModal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#095530]"
              >
                <Plus className="h-4 w-4" />
                বিষয় যোগ করুন
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E4ECE7] dark:border-[#233D30]">
              <table className="w-full min-w-[680px] text-left text-[13.5px]">
                <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">কোড</th>
                    <th className="px-4 py-3 font-semibold">বিষয়ের নাম</th>
                    <th className="px-4 py-3 font-semibold">ধরন</th>
                    <th className="px-4 py-3 font-semibold">শাখা</th>
                    <th className="px-4 py-3 text-right font-semibold">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                  {activeClass.subjects.map((sub) => (
                    <tr key={sub.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                      <td className="px-4 py-3 font-latin font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                        {sub.code}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{sub.name}</td>
                      <td className="px-4 py-3 text-[#4E6057] dark:text-[#B9CEC2]">
                        {sub.isOptional ? 'ঐচ্ছিক (৪র্থ)' : 'আবশ্যিক'}
                      </td>
                      <td className="px-4 py-3 text-[#52645C] dark:text-[#9CB4A7]">
                        {sub.sections && sub.sections.length > 0
                          ? sub.sections.join(', ')
                          : activeClass.sections.length > 0
                            ? activeClass.sections.map((s) => s.name).join(', ')
                            : 'সকল শাখা'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            deleteSubject(activeClass.id, sub.id);
                            notify(`"${sub.name}" বিষয় তালিকা থেকে সরানো হয়েছে।`);
                          }}
                          aria-label={`মুছুন: ${sub.name}`}
                          className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {activeClass.subjects.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#5B6C64] dark:text-[#9CB4A7]">
                        কোনো বিষয় এখনো যুক্ত করা হয়নি।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <ModalShell open={showAddClass} onClose={() => setShowAddClass(false)} title="নতুন শ্রেণি তৈরি করুন">
        <form onSubmit={handleCreateClass} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শ্রেণির নাম *</label>
            <input
              required
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="যেমন: সপ্তম"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">কোড *</label>
              <input
                required
                value={classCode}
                onChange={(e) => setClassCode(e.target.value)}
                placeholder="CLS-07"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">স্তর</label>
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              >
                <option value="প্রাথমিক">প্রাথমিক</option>
                <option value="নিম্ন মাধ্যমিক">নিম্ন মাধ্যমিক</option>
                <option value="মাধ্যমিক">মাধ্যমিক</option>
                <option value="উচ্চ মাধ্যমিক">উচ্চ মাধ্যমিক</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddClass(false)}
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

      <ModalShell open={showAddSection} onClose={() => setShowAddSection(false)} title="নতুন শাখা যোগ করুন">
        <form onSubmit={handleCreateSection} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শাখার নাম *</label>
              <input
                required
                value={secName}
                onChange={(e) => setSecName(e.target.value)}
                placeholder="যেমন: গ"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শাখা কোড *</label>
              <input
                required
                value={secCode}
                onChange={(e) => setSecCode(e.target.value)}
                placeholder="C"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">আসন সংখ্যা</label>
            <input
              type="number"
              min={10}
              max={120}
              value={secCap}
              onChange={(e) => setSecCap(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddSection(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white"
            >
              শাখা সংরক্ষণ
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell open={showAddSubject} onClose={() => setShowAddSubject(false)} title="নতুন বিষয় যোগ করুন">
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">বিষয় কোড *</label>
              <input
                required
                value={subCode}
                onChange={(e) => setSubCode(e.target.value)}
                placeholder="136"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">বিষয়ের নাম *</label>
              <input
                required
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="পদার্থবিজ্ঞান"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শ্রেণি নির্বাচন করুন *</label>
            <select
              required
              value={targetSubjectClass?.id ?? ''}
              onChange={(e) => handleSubjectClassChange(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A] dark:bg-[#112019]"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} শ্রেণি ({cls.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শাখা নির্বাচন করুন</label>
              {targetSubjectClass && targetSubjectClass.sections.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSubSections((prev) =>
                      prev.length === targetSubjectClass.sections.length
                        ? []
                        : targetSubjectClass.sections.map((s) => s.name)
                    )
                  }
                  className="cursor-pointer text-[12px] font-semibold text-[#064526] hover:underline dark:text-[#8DF0B8]"
                >
                  {subSections.length === targetSubjectClass.sections.length
                    ? 'সব বাদ দিন'
                    : 'সবগুলো নির্বাচন'}
                </button>
              )}
            </div>

            {!targetSubjectClass || targetSubjectClass.sections.length === 0 ? (
              <p className="mt-1.5 rounded-xl border border-dashed border-[#D4DFD8] bg-[#F7FAF8] px-3.5 py-2.5 text-[12.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                এই শ্রেণিতে এখনো কোনো শাখা যোগ করা হয়নি — বিষয়টি শ্রেণির সকল শাখার জন্য প্রযোজ্য হবে।
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {targetSubjectClass.sections.map((sec) => {
                  const checked = subSections.includes(sec.name);
                  return (
                    <label
                      key={sec.id}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-[13.5px] font-semibold transition-colors ${
                        checked
                          ? 'border-[#064526] bg-[#EDF8F1] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                          : 'border-[#DCE5DF] bg-white text-[#4E6057] hover:bg-[#F5F9F6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubjectSection(sec.name)}
                        className="accent-[#064526]"
                      />
                      শাখা {sec.name}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[13.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
            <input
              type="checkbox"
              checked={subOptional}
              onChange={(e) => setSubOptional(e.target.checked)}
              className="accent-[#064526]"
            />
            ঐচ্ছিক / ৪র্থ বিষয়
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddSubject(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white"
            >
              বিষয় সংরক্ষণ
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(classDeleteTarget)}
        onClose={() => setClassDeleteTarget(null)}
        title="শ্রেণিটি মুছে ফেলবেন?"
        subtitle={classDeleteTarget ? `${classDeleteTarget.name} শ্রেণি (${classDeleteTarget.code})` : undefined}
        maxWidth="max-w-[440px]"
      >
        {classDeleteTarget && (() => {
          const enrolledCount = students.filter((s) => s.className === classDeleteTarget.name).length;
          return (
            <div className="space-y-4">
              {enrolledCount > 0 && (
                <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] font-semibold text-[#92400E] dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D]">
                  সতর্কতা: এই শ্রেণিতে বর্তমানে {toBengaliDigits(enrolledCount)} জন শিক্ষার্থী নথিভুক্ত আছে। শ্রেণি মুছলে শিক্ষার্থীদের তথ্য মুছে যাবে না, তবে শ্রেণির কাঠামো তালিকা থেকে সরে যাবে।
                </p>
              )}
              <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                আপনি কি নিশ্চিতভাবে <strong>{classDeleteTarget.name} শ্রেণি</strong> মুছে ফেলতে চান?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClassDeleteTarget(null)}
                  className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteClass(classDeleteTarget.id);
                    setClassDeleteTarget(null);
                    setToast(`${classDeleteTarget.name} শ্রেণি মুছে ফেলা হয়েছে।`);
                    setTimeout(() => setToast(''), 3000);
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

/* ───────────────────── 3. শিক্ষক ও ক্লাস-বিষয় বণ্টন ───────────────────── */
export function PrincipalTeachersPage() {
  const {
    teachers,
    classes,
    markSheets,
    teacherAttendance,
    teacherSalaries,
    createTeacherWithAuth,
    updateTeacher,
    deleteTeacher,
    assignTeacherBulk,
    setTeacherAssignments,
    syncError,
  } = usePortal();
  const { firebaseUser, profile } = useAuth();
  const [viewMode, setViewMode] = useState<'teacher' | 'class'>('teacher');
  const [toast, setToast] = useState('');
  const [resetTarget, setResetTarget] = useState<ManualSecurityTarget | null>(null);
  const [editTeacher, setEditTeacher] = useState<TeacherRecord | null>(null);
  const [editTName, setEditTName] = useState('');
  const [editTDesig, setEditTDesig] = useState('');
  const [editTDept, setEditTDept] = useState('');
  const [editTQual, setEditTQual] = useState('');
  const [editTPhone, setEditTPhone] = useState('');
  const [editTPhoto, setEditTPhoto] = useState('');
  const [deleteTeacherTarget, setDeleteTeacherTarget] = useState<TeacherRecord | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('সহকারী শিক্ষক');
  const [department, setDepartment] = useState('বিজ্ঞান');
  const [qualification, setQualification] = useState('এমএসসি');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherConfirmPassword, setTeacherConfirmPassword] = useState('');
  const [showTeacherPassword, setShowTeacherPassword] = useState(false);
  const [showTeacherConfirmPassword, setShowTeacherConfirmPassword] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const teacherPwRules = {
    len: teacherPassword.length >= 8,
    alphaNum: /[A-Za-z]/.test(teacherPassword) && /\d/.test(teacherPassword),
    match: teacherPassword.length > 0 && teacherPassword === teacherConfirmPassword,
  };

  const [assignTargetId, setAssignTargetId] = useState<string | null>(null);
  const [assignClass, setAssignClass] = useState(classes[0]?.name ?? '');
  const [assignSection, setAssignSection] = useState(classes[0]?.sections[0]?.name ?? '');
  const [assignSubject, setAssignSubject] = useState('');
  const [isClassTeacher, setIsClassTeacher] = useState(false);
  const [pendingAssignments, setPendingAssignments] = useState<TeacherRecord['assignments']>([]);
  const [assignError, setAssignError] = useState('');

  const availableSections = getSectionsForClass(classes, assignClass);
  const availableSubjects = getSubjectsForClassAndSection(classes, assignClass, assignSection).map(
    (s) => s.name
  );

  const openAssignModal = (teacherId: string) => {
    const initialClass = classes[0]?.name ?? '';
    const initialSections = getSectionsForClass(classes, initialClass);
    const initialSection = initialSections[0] ?? '';
    const initialSubjects = getSubjectsForClassAndSection(classes, initialClass, initialSection);
    setAssignClass(initialClass);
    setAssignSection(initialSection);
    setAssignSubject(initialSubjects[0]?.name ?? '');
    setIsClassTeacher(false);
    setPendingAssignments([]);
    setAssignError('');
    setAssignTargetId(teacherId);
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const resetAddForm = () => {
    setName('');
    setPhone('');
    setEmail('');
    setTeacherPassword('');
    setTeacherConfirmPassword('');
    setShowTeacherPassword(false);
    setShowTeacherConfirmPassword(false);
    setPhotoUrl('');
    setFormError('');
  };

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !phone.trim()) {
      setFormError('শিক্ষকের নাম ও মোবাইল নম্বর দিন।');
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }

    if (!teacherPwRules.len || !teacherPwRules.alphaNum) {
      setFormError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের এবং অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।');
      return;
    }
    if (!teacherPwRules.match) {
      setFormError('পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      return;
    }

    const trimmedPhoto = photoUrl.trim();
    if (trimmedPhoto && !isValidImageUrl(trimmedPhoto)) {
      setFormError('শিক্ষকের ছবির জন্য বৈধ http:// বা https:// Image URL দিন।');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createTeacherWithAuth(
        {
          name: name.trim(),
          designation,
          department,
          qualification,
          phone: phone.trim(),
          email: trimmedEmail,
          ...(sanitizeOptionalImageUrl(trimmedPhoto)
            ? { photoUrl: sanitizeOptionalImageUrl(trimmedPhoto) }
            : {}),
        },
        teacherPassword,
        teacherConfirmPassword
      );
      resetAddForm();
      setShowAdd(false);
      notify(result.message);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'শিক্ষক অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleQueueAssignment = () => {
    setAssignError('');
    if (!assignTargetId || !assignClass) {
      setAssignError('শ্রেণি নির্বাচন করুন।');
      return;
    }
    if (!assignSubject.trim()) {
      setAssignError('বিষয় নির্বাচন করুন অথবা লিখুন।');
      return;
    }
    const secToSave = availableSections.length > 0 ? assignSection : '';
    if (isClassTeacher) {
      const conflict = findClassTeacherConflict({
        teachers,
        targetTeacherId: assignTargetId,
        className: assignClass,
        section: secToSave,
        hasSections: availableSections.length > 0,
      });
      if (conflict) {
        setAssignError(
          `এই ${availableSections.length > 0 ? `শ্রেণি ও শাখার (${assignClass} · ${secToSave})` : `শ্রেণির (${assignClass})`} শ্রেণিশিক্ষক হিসেবে ইতিমধ্যে ${conflict.teacherName} নিযুক্ত আছেন। একজনই শ্রেণিশিক্ষক থাকতে পারবেন।`
        );
        return;
      }
    }
    const nextItem = {
      className: assignClass,
      section: secToSave,
      subject: assignSubject.trim(),
      isClassTeacher,
    };
    const key = `${nextItem.className}::${nextItem.section}::${nextItem.subject}`;
    setPendingAssignments((prev) => {
      const filtered = prev.filter(
        (p) => `${p.className}::${p.section}::${p.subject}` !== key
      );
      return [...filtered, nextItem];
    });
    setIsClassTeacher(false);
  };

  const handleAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTargetId) return;
    setAssignError('');

    const secToSave = availableSections.length > 0 ? assignSection : '';
    const batch = [...pendingAssignments];

    // If the user filled the form row without clicking "+ তালিকায় যোগ করুন", include it too!
    if (assignSubject.trim()) {
      if (isClassTeacher) {
        const conflict = findClassTeacherConflict({
          teachers,
          targetTeacherId: assignTargetId,
          className: assignClass,
          section: secToSave,
          hasSections: availableSections.length > 0,
        });
        if (conflict) {
          setAssignError(
            `এই ${availableSections.length > 0 ? `শ্রেণি ও শাখার (${assignClass} · ${secToSave})` : `শ্রেণির (${assignClass})`} শ্রেণিশিক্ষক হিসেবে ইতিমধ্যে ${conflict.teacherName} নিযুক্ত আছেন।`
          );
          return;
        }
      }
      const key = `${assignClass}::${secToSave}::${assignSubject.trim()}`;
      if (!batch.some((b) => `${b.className}::${b.section}::${b.subject}` === key)) {
        batch.push({
          className: assignClass,
          section: secToSave,
          subject: assignSubject.trim(),
          isClassTeacher,
        });
      }
    }

    if (batch.length === 0) {
      setAssignError('অন্তত একটি শ্রেণি ও বিষয় যুক্ত করুন।');
      return;
    }

    assignTeacherBulk(assignTargetId, batch);
    setAssignTargetId(null);
    setPendingAssignments([]);
    setIsClassTeacher(false);
    setAssignError('');
    notify(`${toBengaliDigits(batch.length)} টি শ্রেণি/শাখা/বিষয় সফলভাবে বণ্টন হয়েছে।`);
  };

  const handleRemoveSingleAssignment = (teacher: TeacherRecord, removeIdx: number) => {
    const target = teacher.assignments[removeIdx];
    const next = teacher.assignments.filter((_, i) => i !== removeIdx);
    setTeacherAssignments(
      teacher.id,
      next,
      `${teacher.name}-এর ${target.className} ${target.section} (${target.subject}) বণ্টন সরানো হয়েছে।`
    );
    notify('বণ্টনটি সরানো হয়েছে।');
  };

  return (
    <div>
      <PageHeader
        title="শিক্ষক ও ক্লাস-বিষয় বণ্টন"
        subtitle="শিক্ষকদের প্রোফাইল, বিভাগ, শ্রেণি শিক্ষক দায়িত্ব এবং বিষয়ভিত্তিক বণ্টন পরিচালনা করুন।"
        action={
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-xl border border-[#DCE5DF] bg-white p-1 dark:border-[#233D30] dark:bg-[#112019]">
              <button
                type="button"
                onClick={() => setViewMode('teacher')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12.5px] font-semibold ${
                  viewMode === 'teacher' ? 'bg-[#064526] text-white' : 'text-[#4C5D55] dark:text-[#B9CEC2]'
                }`}
              >
                শিক্ষকভিত্তিক
              </button>
              <button
                type="button"
                onClick={() => setViewMode('class')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12.5px] font-semibold ${
                  viewMode === 'class' ? 'bg-[#064526] text-white' : 'text-[#4C5D55] dark:text-[#B9CEC2]'
                }`}
              >
                শ্রেণিভিত্তিক
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
            >
              <UserPlus className="h-4 w-4" />
              শিক্ষক যুক্ত করুন
            </button>
          </div>
        }
      />

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}
      <ToastBanner message={toast} />

      {viewMode === 'teacher' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {teachers.map((t) => (
            <div key={t.id} className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <UserAvatarPhoto src={t.photoUrl} name={t.name} size="sm" />
                  <div>
                    <p className="font-latin text-[11.5px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">{t.teacherId}</p>
                    <h3 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{t.name}</h3>
                    <p className="text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                      {t.designation} · {t.department} · {t.qualification}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openAssignModal(t.id)}
                  className="cursor-pointer rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3 py-1.5 text-[12.5px] font-semibold text-[#064526] hover:bg-[#E4F3EA] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#204533]"
                >
                  + ক্লাস বণ্টন
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                <span className="font-latin">{t.phone}</span> · <span className="font-latin">{t.email}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditTeacher(t);
                    setEditTName(t.name);
                    setEditTDesig(t.designation);
                    setEditTDept(t.department);
                    setEditTQual(t.qualification);
                    setEditTPhone(t.phone);
                    setEditTPhoto(t.photoUrl || '');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  সম্পাদনা
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setResetTarget({
                      uid: t.uid,
                      name: t.name,
                      email: t.email,
                      roleLabel: 'শিক্ষক',
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  পাসওয়ার্ড রিসেট
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTeacherTarget(t)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:bg-[#112019] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  মুছুন
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {t.assignments.length === 0 ? (
                  <span className="text-[12.5px] text-[#6E8077] dark:text-[#8FA89B]">এখনো কোনো ক্লাস বণ্টন হয়নি।</span>
                ) : (
                  t.assignments.map((a, idx) => (
                    <span
                      key={`${a.className}-${a.section}-${a.subject}-${idx}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${
                        a.isClassTeacher
                          ? 'border-[#0B6B3A]/45 bg-[#EDF8F1] text-[#064526] dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8DF0B8]'
                          : 'border-[#DCE5DF] bg-[#F8FBF9] text-[#1B2B25] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#D1E3D8]'
                      }`}
                    >
                      <span>
                        {a.className}
                        {a.section ? ` · ${a.section}` : ''} — {a.subject}
                        {a.isClassTeacher ? ' (শ্রেণি শিক্ষক)' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSingleAssignment(t, idx)}
                        aria-label="এই বণ্টন সরান"
                        className="cursor-pointer rounded p-0.5 text-[#64756D] hover:bg-[#FEE4E2] hover:text-[#B42318] dark:text-[#9CB4A7] dark:hover:bg-[#461A17] dark:hover:text-[#FCA5A5]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
          <ManualPasswordResetModal
            target={resetTarget}
            onClose={() => setResetTarget(null)}
            onSuccess={(msg) => notify(msg)}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {classes.map((cls) => {
            const rows = teachers.flatMap((t) =>
              t.assignments
                .filter((a) => a.className === cls.name)
                .map((a) => ({ teacherName: t.name, ...a }))
            );
            return (
              <div key={cls.id} className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
                <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {cls.name} শ্রেণির বণ্টন তালিকা
                </h3>
                {rows.length === 0 ? (
                  <p className="mt-2 text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">কোনো শিক্ষক বণ্টন নেই।</p>
                ) : (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-[#E4ECE7] dark:border-[#233D30]">
                    <table className="w-full text-left text-[13.5px]">
                      <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">শাখা</th>
                          <th className="px-4 py-2.5 font-semibold">বিষয়</th>
                          <th className="px-4 py-2.5 font-semibold">শিক্ষক</th>
                          <th className="px-4 py-2.5 font-semibold">দায়িত্ব</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                        {rows.map((r, i) => (
                          <tr key={i}>
                            <td className="px-4 py-2.5 font-semibold">{r.section}</td>
                            <td className="px-4 py-2.5">{r.subject}</td>
                            <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {r.teacherName}
                            </td>
                            <td className="px-4 py-2.5 text-[#0B6B3A] dark:text-[#6EE0A0]">
                              {r.isClassTeacher ? 'শ্রেণি শিক্ষক' : 'বিষয় শিক্ষক'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ModalShell
        open={showAdd}
        onClose={() => {
          setShowAdd(false);
          resetAddForm();
        }}
        title="নতুন শিক্ষক যুক্ত করুন"
        subtitle="শিক্ষকের তথ্য, ইমেইল ও পাসওয়ার্ড দিয়ে সরাসরি সক্রিয় অ্যাকাউন্ট তৈরি করুন।"
      >
        <form onSubmit={handleAddTeacher} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold">পূর্ণ নাম *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="শিক্ষকের পূর্ণ নাম"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold">পদবি</label>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold">বিভাগ</label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold">যোগ্যতা</label>
              <input
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold">মোবাইল *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold">ইমেইল *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@institution.edu.bd"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold">পাসওয়ার্ড *</label>
              <div className="relative mt-1">
                <input
                  type={showTeacherPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={teacherPassword}
                  onChange={(e) => setTeacherPassword(e.target.value)}
                  placeholder="কমপক্ষে ৮ অক্ষর"
                  className="w-full rounded-xl border border-[#D4DFD8] py-2.5 pl-3.5 pr-10 text-[14px] dark:border-[#2A493A]"
                />
                <button
                  type="button"
                  onClick={() => setShowTeacherPassword((prev) => !prev)}
                  aria-label={showTeacherPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#5B6C64] hover:text-[#064526] dark:text-[#9CB4A7]"
                >
                  {showTeacherPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[13px] font-semibold">পাসওয়ার্ড নিশ্চিত করুন *</label>
              <div className="relative mt-1">
                <input
                  type={showTeacherConfirmPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={teacherConfirmPassword}
                  onChange={(e) => setTeacherConfirmPassword(e.target.value)}
                  placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                  className="w-full rounded-xl border border-[#D4DFD8] py-2.5 pl-3.5 pr-10 text-[14px] dark:border-[#2A493A]"
                />
                <button
                  type="button"
                  onClick={() => setShowTeacherConfirmPassword((prev) => !prev)}
                  aria-label={showTeacherConfirmPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#5B6C64] hover:text-[#064526] dark:text-[#9CB4A7]"
                >
                  {showTeacherConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] px-3 py-2 text-[12px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <span className={teacherPwRules.len ? 'font-semibold text-[#064526] dark:text-[#8DF0B8]' : ''}>
              {teacherPwRules.len ? '✓' : '○'} কমপক্ষে ৮ অক্ষর
            </span>
            <span className={teacherPwRules.alphaNum ? 'font-semibold text-[#064526] dark:text-[#8DF0B8]' : ''}>
              {teacherPwRules.alphaNum ? '✓' : '○'} ইংরেজি অক্ষর ও সংখ্যা
            </span>
            <span className={teacherPwRules.match ? 'font-semibold text-[#064526] dark:text-[#8DF0B8]' : ''}>
              {teacherPwRules.match ? '✓' : '○'} দুই পাসওয়ার্ড একই
            </span>
          </div>
          <div>
            <label className="block text-[13px] font-semibold">শিক্ষকের ছবির URL (Teacher Photo URL)</label>
            <div className="mt-1 flex items-center gap-3">
              <UserAvatarPhoto src={photoUrl} name={name || 'শিক্ষক'} size="sm" />
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://example.com/teacher-photo.jpg"
                className="w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 font-latin text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <p className="mt-1 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              সরাসরি Image URL দিন (ঐচ্ছিক)। এটি শিক্ষকের প্রোফাইল ও ড্যাশবোর্ডে দেখানো হবে।
            </p>
          </div>
          {formError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3.5 py-2 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setShowAdd(false);
                resetAddForm();
              }}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  তৈরি হচ্ছে...
                </>
              ) : (
                'সংরক্ষণ'
              )}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(assignTargetId)}
        onClose={() => {
          setAssignTargetId(null);
          setPendingAssignments([]);
          setAssignError('');
        }}
        title="একাধিক ক্লাস, শাখা ও বিষয় বণ্টন"
        subtitle="একই শিক্ষকের জন্য একাধিক শ্রেণি, শাখা ও বিষয় যোগ করে একসাথে সংরক্ষণ করুন।"
        maxWidth="max-w-[560px]"
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold">শ্রেণি</label>
              <select
                value={assignClass}
                onChange={(e) => {
                  const nextCls = e.target.value;
                  const nextSections = getSectionsForClass(classes, nextCls);
                  const nextSec = nextSections[0] ?? '';
                  const nextSubs = getSubjectsForClassAndSection(classes, nextCls, nextSec);
                  setAssignClass(nextCls);
                  setAssignSection(nextSec);
                  setAssignSubject(nextSubs[0]?.name ?? '');
                  setAssignError('');
                }}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-semibold">শাখা</label>
              {availableSections.length > 0 ? (
                <select
                  value={availableSections.includes(assignSection) ? assignSection : availableSections[0]}
                  onChange={(e) => {
                    const nextSec = e.target.value;
                    const nextSubs = getSubjectsForClassAndSection(classes, assignClass, nextSec);
                    setAssignSection(nextSec);
                    setAssignSubject((prev) =>
                      nextSubs.some((s) => s.name === prev) ? prev : nextSubs[0]?.name ?? ''
                    );
                    setAssignError('');
                  }}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
                >
                  {availableSections.map((sec) => (
                    <option key={sec} value={sec}>{sec}</option>
                  ))}
                </select>
              ) : (
                <p className="mt-1 rounded-xl border border-dashed border-[#D4DFD8] bg-[#F7FAF8] px-3 py-2.5 text-[12.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  এই শ্রেণিতে কোনো শাখা নেই
                </p>
              )}
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold">বিষয় *</label>
            {availableSubjects.length > 0 ? (
              <select
                value={availableSubjects.includes(assignSubject) ? assignSubject : ''}
                onChange={(e) => {
                  setAssignSubject(e.target.value);
                  setAssignError('');
                }}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
              >
                <option value="">বিষয় নির্বাচন করুন</option>
                {availableSubjects.map((sName) => (
                  <option key={sName} value={sName}>{sName}</option>
                ))}
              </select>
            ) : (
              <input
                value={assignSubject}
                onChange={(e) => {
                  setAssignSubject(e.target.value);
                  setAssignError('');
                }}
                placeholder="এই শাখায় কোনো বিষয় নেই — লিখুন"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold">
              <input
                type="checkbox"
                checked={isClassTeacher}
                onChange={(e) => {
                  setIsClassTeacher(e.target.checked);
                  setAssignError('');
                }}
                className="accent-[#064526]"
              />
              শ্রেণি শিক্ষক হিসেবে মনোনীত করুন (প্রতি শাখায় ১ জন)
            </label>
            <button
              type="button"
              onClick={handleQueueAssignment}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#064526] bg-[#EDF8F1] px-3 py-1.5 text-[12.5px] font-bold text-[#064526] hover:bg-[#DCF2E4] dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8]"
            >
              <Plus className="h-3.5 w-3.5" />
              তালিকায় যোগ করুন
            </button>
          </div>

          {assignError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
              {assignError}
            </p>
          )}

          {pendingAssignments.length > 0 && (
            <div className="rounded-xl border border-[#CFE4D7] bg-[#F4FAF6] p-3 dark:border-[#2B533E] dark:bg-[#142A20]">
              <p className="mb-2 text-[12px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                সংরক্ষণের জন্য নির্বাচিত ({toBengaliDigits(pendingAssignments.length)} টি):
              </p>
              <ul className="space-y-1.5">
                {pendingAssignments.map((item, idx) => (
                  <li
                    key={`${item.className}-${item.section}-${item.subject}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-[12.5px] font-semibold dark:bg-[#0E1B15]"
                  >
                    <span>
                      {item.className}
                      {item.section ? ` · শাখা ${item.section}` : ''} — {item.subject}
                      {item.isClassTeacher ? ' (শ্রেণি শিক্ষক)' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAssignments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="তালিকা থেকে সরান"
                      className="cursor-pointer rounded p-0.5 text-[#B42318] hover:bg-[#FEF3F2] dark:text-[#FCA5A5]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setAssignTargetId(null);
                setPendingAssignments([]);
                setAssignError('');
              }}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white"
            >
              সব বণ্টন সংরক্ষণ করুন
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Edit Teacher Modal */}
      <ModalShell
        open={Boolean(editTeacher)}
        onClose={() => setEditTeacher(null)}
        title="শিক্ষকের তথ্য সম্পাদনা"
        subtitle={editTeacher?.teacherId}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editTeacher || !editTName.trim()) return;
            updateTeacher(editTeacher.id, {
              name: editTName.trim(),
              designation: editTDesig.trim(),
              department: editTDept.trim(),
              qualification: editTQual.trim(),
              phone: editTPhone.trim(),
              photoUrl: sanitizeOptionalPhotoSrc(editTPhoto),
            });
            setEditTeacher(null);
            notify('শিক্ষকের তথ্য সফলভাবে হালনাগাদ হয়েছে।');
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-[12.5px] font-semibold">পূর্ণ নাম *</label>
            <input
              required
              value={editTName}
              onChange={(e) => setEditTName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[13.5px] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold">পদবি</label>
              <input
                value={editTDesig}
                onChange={(e) => setEditTDesig(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">বিভাগ</label>
              <input
                value={editTDept}
                onChange={(e) => setEditTDept(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold">যোগ্যতা</label>
              <input
                value={editTQual}
                onChange={(e) => setEditTQual(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">মোবাইল</label>
              <input
                value={editTPhone}
                onChange={(e) => setEditTPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">ছবির URL বা আপলোড</label>
            <div className="mt-1 flex items-center gap-2.5">
              <UserAvatarPhoto src={editTPhoto} name={editTName || 'শিক্ষক'} size="sm" />
              <input
                value={editTPhoto}
                onChange={(e) => setEditTPhoto(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTeacher(null)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white"
            >
              আপডেট করুন
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Teacher Confirmation Modal with Dependency Check */}
      <ModalShell
        open={Boolean(deleteTeacherTarget)}
        onClose={() => setDeleteTeacherTarget(null)}
        title="শিক্ষকের প্রোফাইল মুছে ফেলবেন?"
        subtitle={deleteTeacherTarget ? `${deleteTeacherTarget.name} (${deleteTeacherTarget.teacherId})` : undefined}
        maxWidth="max-w-[460px]"
      >
        {deleteTeacherTarget && (() => {
          const deps = checkTeacherDependencies(
            deleteTeacherTarget,
            markSheets,
            teacherAttendance,
            teacherSalaries
          );
          return (
            <div className="space-y-4">
              {deps.hasDependencies && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] text-[#92400E] dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D]">
                  <p className="font-bold">সতর্কতা — সম্পর্কিত তথ্য পাওয়া গেছে:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {deps.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                আপনি কি নিশ্চিতভাবে <strong>{deleteTeacherTarget.name}</strong>-এর প্রোফাইলটি তালিকা থেকে মুছে ফেলতে চান?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTeacherTarget(null)}
                  className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteTeacher(deleteTeacherTarget.id);
                    setDeleteTeacherTarget(null);
                    notify(`${deleteTeacherTarget.name}-এর প্রোফাইল মুছে ফেলা হয়েছে।`);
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

/* ───────────────────── 4. শিক্ষার্থী ব্যবস্থাপনা ও ভর্তি ───────────────────── */
export function PrincipalStudentsPage() {
  const {
    students,
    classes,
    settings,
    markSheets,
    studentAttendance,
    studentFees,
    createStudentWithAuth,
    updateStudent,
    deleteStudent,
    updateStudentStatus,
    promoteStudent,
    selectedAcademicYear,
    syncError,
  } = usePortal();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('সকল');
  const [statusFilter, setStatusFilter] = useState('সকল');
  const [selected, setSelected] = useState<StudentRecord | null>(null);
  const [showAdmit, setShowAdmit] = useState(false);
  const [toast, setToast] = useState('');
  const [resetTarget, setResetTarget] = useState<ManualSecurityTarget | null>(null);
  const [idCardStudent, setIdCardStudent] = useState<StudentRecord | null>(null);
  const [bulkIdCardStudents, setBulkIdCardStudents] = useState<StudentRecord[] | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [editStudent, setEditStudent] = useState<StudentRecord | null>(null);
  const [editSName, setEditSName] = useState('');
  const [editSClass, setEditSClass] = useState('');
  const [editSSection, setEditSSection] = useState('');
  const [editSRoll, setEditSRoll] = useState(1);
  const [editSGroup, setEditSGroup] = useState<StudentRecord['group']>('বিজ্ঞান');
  const [editSFather, setEditSFather] = useState('');
  const [editSMother, setEditSMother] = useState('');
  const [editSPhone, setEditSPhone] = useState('');
  const [editSAddress, setEditSAddress] = useState('');
  const [editSPhoto, setEditSPhoto] = useState('');
  const [editSError, setEditSError] = useState('');
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<StudentRecord | null>(null);

  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState(classes[0]?.name ?? '');
  const [formSection, setFormSection] = useState(classes[0]?.sections[0]?.name ?? '');
  const [formGroup, setFormGroup] = useState<StudentRecord['group']>('বিজ্ঞান');
  const [formRoll, setFormRoll] = useState(students.length + 1);
  const [formFather, setFormFather] = useState('');
  const [formMother, setFormMother] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formConfirmPassword, setFormConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formPhotoUrl, setFormPhotoUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formAddress, setFormAddress] = useState('');
  const [formFourth, setFormFourth] = useState('');

  const studentFormSections = getSectionsForClass(classes, formClass);
  const resolvedFormSection = studentFormSections.includes(formSection)
    ? formSection
    : studentFormSections[0] ?? '';
  const optionalSubjectsForSelection = getOptionalSubjectsForClassAndSection(
    classes,
    formClass,
    resolvedFormSection
  );
  const resolvedFourthSubject = optionalSubjectsForSelection.some((s) => s.name === formFourth)
    ? formFourth
    : optionalSubjectsForSelection[0]?.name ?? '';

  const openAdmitModal = () => {
    const initialClass = classes[0]?.name ?? '';
    const initialSections = getSectionsForClass(classes, initialClass);
    const initialSection = initialSections[0] ?? '';
    const initialOptionals = getOptionalSubjectsForClassAndSection(
      classes,
      initialClass,
      initialSection
    );
    setFormClass(initialClass);
    setFormSection(initialSection);
    setFormFourth(initialOptionals[0]?.name ?? '');
    setFormRoll(students.length + 1);
    setFormPassword('');
    setFormConfirmPassword('');
    setShowPassword(false);
    setFormError('');
    setShowAdmit(true);
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const resetAdmitForm = () => {
    setFormName('');
    setFormFather('');
    setFormMother('');
    setFormPhone('');
    setFormEmail('');
    setFormPassword('');
    setFormConfirmPassword('');
    setShowPassword(false);
    setFormPhotoUrl('');
    setFormError('');
    setFormAddress('');
  };

  const filtered = students.filter((st) => {
    if (classFilter !== 'সকল' && st.className !== classFilter) return false;
    if (statusFilter !== 'সকল' && st.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        st.name.toLowerCase().includes(q) ||
        st.studentId.toLowerCase().includes(q) ||
        String(st.roll).includes(q)
      );
    }
    return true;
  });

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((st) => selectedStudentIds.includes(st.id));

  const selectedStudentsList = useMemo(
    () => filtered.filter((st) => selectedStudentIds.includes(st.id)),
    [filtered, selectedStudentIds]
  );

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedStudentIds((prev) =>
        prev.filter((id) => !filtered.some((st) => st.id === id))
      );
    } else {
      const ids = new Set(selectedStudentIds);
      filtered.forEach((st) => ids.add(st.id));
      setSelectedStudentIds(Array.from(ids));
    }
  };

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formName.trim() || !formPhone.trim()) {
      setFormError('শিক্ষার্থীর নাম ও অভিভাবকের মোবাইল নম্বর দিন।');
      return;
    }

    const trimmedEmail = formEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('শিক্ষার্থীর লগইন অ্যাকাউন্টের জন্য সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }

    if (formPassword.length < 8) {
      setFormError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (!/[A-Za-z]/.test(formPassword) || !/[0-9]/.test(formPassword)) {
      setFormError('পাসওয়ার্ডে অন্তত একটি ইংরেজি অক্ষর এবং একটি সংখ্যা থাকতে হবে।');
      return;
    }
    if (formPassword !== formConfirmPassword) {
      setFormError('পাসওয়ার্ড এবং নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }

    const trimmedPhoto = formPhotoUrl.trim();
    if (trimmedPhoto && !isRenderableImageSrc(trimmedPhoto)) {
      setFormError('শিক্ষার্থীর ছবির জন্য বৈধ http:// বা https:// Image URL দিন অথবা ছবি আপলোড করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createStudentWithAuth(
        {
          name: formName.trim(),
          roll: Number(formRoll) || students.length + 1,
          className: formClass,
          section: resolvedFormSection,
          group: formGroup,
          session: selectedAcademicYear,
          academicYear: selectedAcademicYear,
          dob: '',
          gender: 'ছাত্র',
          fatherName: formFather.trim(),
          motherName: formMother.trim(),
          guardianName: formFather.trim(),
          guardianPhone: formPhone.trim(),
          address: formAddress.trim(),
          previousSchool: '',
          status: 'Active',
          fourthSubject: resolvedFourthSubject,
          ...(sanitizeOptionalPhotoSrc(trimmedPhoto)
            ? { photoUrl: sanitizeOptionalPhotoSrc(trimmedPhoto) }
            : {}),
        },
        trimmedEmail,
        formPassword,
        formConfirmPassword
      );
      resetAdmitForm();
      setShowAdmit(false);
      notify(result.message);
      setIdCardStudent(result.student);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'শিক্ষার্থী ভর্তি করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="শিক্ষার্থী ব্যবস্থাপনা ও ভর্তি"
        subtitle="নতুন শিক্ষার্থী ভর্তি, সরাসরি পাসওয়ার্ডসহ লগইন অ্যাকাউন্ট তৈরি, তাৎক্ষণিক ID কার্ড PDF/প্রিন্ট ও প্রমোশন।"
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() =>
                setBulkIdCardStudents(
                  selectedStudentsList.length > 0 ? selectedStudentsList : filtered
                )
              }
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#064526] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] hover:bg-[#DCF1E4] disabled:opacity-50 dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8DF0B8] dark:hover:bg-[#1C4430]"
            >
              <CreditCard className="h-4 w-4" />
              Bulk ID কার্ড PDF / Print (
              {toBengaliDigits(
                selectedStudentsList.length > 0 ? selectedStudentsList.length : filtered.length
              )}
              )
            </button>
            <button
              type="button"
              onClick={openAdmitModal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Users className="h-4 w-4" />
              শিক্ষার্থী ভর্তি
            </button>
          </div>
        }
      />
      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}

      <ToastBanner message={toast} />

      <div className="mb-5 flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="নাম, রোল বা Student ID খুঁজুন..."
          className="min-w-[240px] flex-1 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486] dark:focus:border-[#6EE0A0]"
        />
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
        >
          <option value="সকল">সকল শ্রেণি</option>
          {classes.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
        >
          <option value="সকল">সকল অবস্থা</option>
          <option value="Active">সক্রিয়</option>
          <option value="Inactive">নিষ্ক্রিয়</option>
          <option value="Transferred">স্থানান্তরিত</option>
          <option value="Withdrawn">প্রত্যাহৃত (Withdrawn)</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <table className="w-full min-w-[900px] text-left text-[13.5px]">
          <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <tr>
              <th className="w-[42px] px-4 py-3 text-center">
                <input
                  type="checkbox"
                  aria-label="সকল শিক্ষার্থী নির্বাচন করুন"
                  checked={allFilteredSelected}
                  onChange={handleToggleSelectAll}
                  className="h-4 w-4 cursor-pointer accent-[#064526]"
                />
              </th>
              <th className="px-4 py-3 font-semibold">Student ID</th>
              <th className="px-4 py-3 font-semibold">শিক্ষার্থীর নাম</th>
              <th className="px-4 py-3 font-semibold">রোল</th>
              <th className="px-4 py-3 font-semibold">শ্রেণি ও শাখা</th>
              <th className="px-4 py-3 font-semibold">৪র্থ বিষয়</th>
              <th className="px-4 py-3 font-semibold">অবস্থা</th>
              <th className="px-4 py-3 text-right font-semibold">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {filtered.map((st) => {
              const isChecked = selectedStudentIds.includes(st.id);
              return (
                <tr
                  key={st.id}
                  className={
                    isChecked
                      ? 'bg-[#EDF8F1]/60 hover:bg-[#EDF8F1] dark:bg-[#163626]/70 dark:hover:bg-[#193E2C]'
                      : 'hover:bg-[#F8FBF9] dark:hover:bg-[#172C22]'
                  }
                >
                  <td className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${st.name} নির্বাচন করুন`}
                      checked={isChecked}
                      onChange={(e) =>
                        setSelectedStudentIds((prev) =>
                          e.target.checked
                            ? [...prev, st.id]
                            : prev.filter((id) => id !== st.id)
                        )
                      }
                      className="h-4 w-4 cursor-pointer accent-[#064526]"
                    />
                  </td>
                  <td className="px-4 py-3 font-latin text-[12.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                    {st.studentId}
                  </td>
                  <td className="px-4 py-3 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    <div className="flex items-center gap-2.5">
                      <UserAvatarPhoto src={st.photoUrl} name={st.name} size="xs" tone="mint" />
                      <span>{st.name}</span>
                    </div>
                  </td>
                  <td className="tabular-nums px-4 py-3 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{toBengaliDigits(st.roll)}</td>
                  <td className="px-4 py-3 text-[#4E6057] dark:text-[#B9CEC2]">
                    {st.className} · {st.section} ({st.group})
                  </td>
                  <td className="px-4 py-3 text-[#52645C] dark:text-[#9CB4A7]">{st.fourthSubject || '—'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={st.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIdCardStudent(st)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#064526]/40 bg-[#EDF8F1] px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#DCF1E4] dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8DF0B8] dark:hover:bg-[#1C4430]"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        ID কার্ড
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditStudent(st);
                          setEditSName(st.name);
                          setEditSClass(st.className);
                          setEditSSection(st.section);
                          setEditSRoll(st.roll);
                          setEditSGroup(st.group);
                          setEditSFather(st.fatherName);
                          setEditSMother(st.motherName);
                          setEditSPhone(st.guardianPhone);
                          setEditSAddress(st.address);
                          setEditSPhoto(st.photoUrl || '');
                          setEditSError('');
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        সম্পাদনা
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setResetTarget({
                            uid: st.uid,
                            name: st.name,
                            email: st.email || '',
                            roleLabel: 'শিক্ষার্থী',
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        রিসেট
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(st)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#ECF7F0] dark:border-[#2A493A] dark:text-[#8DF0B8] dark:hover:bg-[#162920]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        বিস্তারিত
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextClass = st.className === 'অষ্টম' ? 'নবম' : 'দশম';
                          promoteStudent(st.id, nextClass);
                          notify(`${st.name} কে ${nextClass} শ্রেণিতে প্রমোশন দেওয়া হয়েছে।`);
                        }}
                        className="cursor-pointer rounded-lg border border-[#C9E8D4] bg-[#EDF8F1] px-2.5 py-1 text-[12px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
                      >
                        প্রমোশন
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteStudentTarget(st)}
                        aria-label={`${st.name} মুছুন`}
                        className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#3A1614]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ManualPasswordResetModal
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(msg) => notify(msg)}
      />

      <StudentIdCardModal
        student={idCardStudent}
        settings={settings}
        onClose={() => setIdCardStudent(null)}
      />

      <BulkStudentIdCardsModal
        students={bulkIdCardStudents}
        settings={settings}
        onClose={() => setBulkIdCardStudents(null)}
      />

      <ModalShell open={showAdmit} onClose={() => setShowAdmit(false)} title="নতুন শিক্ষার্থী ভর্তি ফরম">
        <form onSubmit={handleAdmit} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শিক্ষার্থীর নাম *</label>
            <input
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="পূর্ণ নাম লিখুন"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শ্রেণি</label>
              <select
                value={formClass}
                onChange={(e) => {
                  const nextCls = e.target.value;
                  const nextSections = getSectionsForClass(classes, nextCls);
                  const nextSec = nextSections[0] ?? '';
                  const nextOptionals = getOptionalSubjectsForClassAndSection(
                    classes,
                    nextCls,
                    nextSec
                  );
                  setFormClass(nextCls);
                  setFormSection(nextSec);
                  setFormFourth(nextOptionals[0]?.name ?? '');
                }}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শাখা</label>
              {studentFormSections.length > 0 ? (
                <select
                  value={resolvedFormSection}
                  onChange={(e) => {
                    const nextSec = e.target.value;
                    const nextOptionals = getOptionalSubjectsForClassAndSection(
                      classes,
                      formClass,
                      nextSec
                    );
                    setFormSection(nextSec);
                    setFormFourth(nextOptionals[0]?.name ?? '');
                  }}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                >
                  {studentFormSections.map((sec) => (
                    <option key={sec} value={sec}>{sec}</option>
                  ))}
                </select>
              ) : (
                <p className="mt-1 rounded-xl border border-dashed border-[#D4DFD8] bg-[#F7FAF8] px-3 py-2.5 text-[12.5px] text-[#5B6C64] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  এই শ্রেণিতে শাখা নেই
                </p>
              )}
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">রোল</label>
              <input
                type="number"
                value={formRoll}
                onChange={(e) => setFormRoll(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className={optionalSubjectsForSelection.length > 0 ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : ''}>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">বিভাগ</label>
              <select
                value={formGroup}
                onChange={(e) => setFormGroup(e.target.value as StudentRecord['group'])}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                <option value="বিজ্ঞান">বিজ্ঞান</option>
                <option value="মানবিক">মানবিক</option>
                <option value="ব্যবসায় শিক্ষা">ব্যবসায় শিক্ষা</option>
                <option value="সাধারণ">সাধারণ</option>
              </select>
            </div>
            {optionalSubjectsForSelection.length > 0 && (
              <div>
                <label className="block text-[13px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                  ঐচ্ছিক / ৪র্থ বিষয় ({formClass} · শাখা {resolvedFormSection})
                </label>
                <select
                  value={resolvedFourthSubject}
                  onChange={(e) => setFormFourth(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#0B6B3A] bg-[#F4FAF6] px-3 py-2.5 text-[14px] font-semibold text-[#064526] dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8DF0B8]"
                >
                  {optionalSubjectsForSelection.map((sub) => (
                    <option key={sub.id} value={sub.name}>
                      {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">পিতার নাম</label>
              <input
                value={formFather}
                onChange={(e) => setFormFather(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">মাতার নাম</label>
              <input
                value={formMother}
                onChange={(e) => setFormMother(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">অভিভাবকের মোবাইল *</label>
              <input
                required
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="01711-000000"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ঠিকানা</label>
              <input
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className="rounded-xl border border-[#DCE5DF] bg-[#F6FAF7] p-3.5 dark:border-[#233D30] dark:bg-[#162920]">
            <p className="mb-2.5 text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              শিক্ষার্থীর লগইন অ্যাকাউন্ট (সরাসরি পাসওয়ার্ড নির্ধারণ করুন)
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শিক্ষার্থীর ইমেইল *</label>
                <input
                  required
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="student@institution.edu.bd"
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">পাসওয়ার্ড *</label>
                  <div className="relative mt-1">
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder="কমপক্ষে ৮ অক্ষর (অক্ষর + সংখ্যা)"
                      autoComplete="new-password"
                      className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-3.5 pr-10 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[#5B6C64] hover:text-[#064526] dark:text-[#9CB4A7] dark:hover:text-[#8DF0B8]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">পাসওয়ার্ড নিশ্চিত করুন *</label>
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={formConfirmPassword}
                    onChange={(e) => setFormConfirmPassword(e.target.value)}
                    placeholder="একই পাসওয়ার্ড পুনরায় লিখুন"
                    autoComplete="new-password"
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
                  />
                </div>
              </div>
              <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                ভর্তি সম্পন্ন হলেই শিক্ষার্থীর জন্য আলাদা লগইন অ্যাকাউন্ট তৈরি হবে এবং তাৎক্ষণিকভাবে ID কার্ড ডাউনলোড ও প্রিন্টের অপশন খুলবে।
              </p>
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
              শিক্ষার্থীর ছবি (URL অথবা ফাইল আপলোড)
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <UserAvatarPhoto src={formPhotoUrl} name={formName || 'শিক্ষার্থী'} size="sm" tone="mint" />
              <input
                type="text"
                value={formPhotoUrl.startsWith('data:') ? '' : formPhotoUrl}
                onChange={(e) => setFormPhotoUrl(e.target.value)}
                placeholder="https://example.com/student-photo.jpg"
                className="min-w-[180px] flex-1 rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 font-latin text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3 py-2.5 text-[12.5px] font-bold text-[#064526] hover:bg-[#E4F3EA] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]">
                <Upload className="h-3.5 w-3.5" />
                ছবি আপলোড
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      setFormError('');
                      const compressed = await compressStudentPhotoFile(file);
                      setFormPhotoUrl(compressed);
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
                    }
                  }}
                />
              </label>
            </div>
            <p className="mt-1 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              এটি প্রোফাইল, ID কার্ড, অ্যাডমিট কার্ড, রেজাল্ট কার্ড এবং মেধা তালিকায় স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।
            </p>
          </div>
          {formError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3.5 py-2 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setShowAdmit(false);
                resetAdmitForm();
              }}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold text-[#1B2B25] dark:border-[#2A493A] dark:text-[#D1E3D8] dark:hover:bg-[#162920]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#095530] disabled:opacity-70 dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  ভর্তি হচ্ছে...
                </>
              ) : (
                'ভর্তি সম্পন্ন ও ID কার্ড তৈরি'
              )}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        maxWidth="max-w-[760px]"
        title={selected?.name ?? ''}
        subtitle={
          selected
            ? `${selected.studentId} · রোল ${toBengaliDigits(selected.roll)} · ${selected.className} (${selected.section})`
            : undefined
        }
      >
        {selected && (
          <div className="space-y-3 text-[13.5px]">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE5DF] bg-[#F4FAF6] px-4 py-3 dark:border-[#233D30] dark:bg-[#162920]">
              <div className="flex items-center gap-3">
                <UserAvatarPhoto src={selected.photoUrl} name={selected.name} size="md" tone="mint" />
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selected.status} />
                    <span className="font-semibold text-[#2E3E37] dark:text-[#D1E3D8]">
                      শিক্ষাবর্ষ: {selected.session || '—'}
                    </span>
                  </div>
                  {selected.email && (
                    <span className="font-latin text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">{selected.email}</span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIdCardStudent(selected)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  ID কার্ড দেখুন / PDF
                </button>
                <span className="tabular-nums font-bold text-[#064526] dark:text-[#8DF0B8]">
                  উপস্থিতির হার: {toBengaliDigits(selected.attendanceRate)}%
                </span>
              </div>
            </div>

            {/* একাডেমিক তথ্য */}
            <section className="rounded-xl border border-[#E4ECE7] bg-white p-3.5 dark:border-[#233D30] dark:bg-[#0E1B15]">
              <h3 className="mb-2.5 font-display text-[14.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                একাডেমিক তথ্য
              </h3>
              <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">শিক্ষার্থীর পূর্ণ নাম</dt>
                  <dd className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.name || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">Student ID</dt>
                  <dd className="font-latin font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.studentId || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">রেজিস্ট্রেশন নম্বর</dt>
                  <dd className="font-latin font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {selected.registrationNo || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">শ্রেণি ও শাখা</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {selected.className} · শাখা {selected.section}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">রোল নম্বর</dt>
                  <dd className="tabular-nums font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {toBengaliDigits(selected.roll)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">বিভাগ</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.group || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">ঐচ্ছিক / ৪র্থ বিষয়</dt>
                  <dd className="font-semibold text-[#064526] dark:text-[#8DF0B8]">
                    {selected.fourthSubject || 'নির্ধারিত নয়'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">শিক্ষাবর্ষ (Session)</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.session || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">উপস্থিতির হার</dt>
                  <dd className="tabular-nums font-semibold text-[#064526] dark:text-[#8DF0B8]">
                    {toBengaliDigits(selected.attendanceRate)}%
                  </dd>
                </div>
              </dl>
            </section>

            {/* ব্যক্তিগত ও পূর্ববর্তী তথ্য */}
            <section className="rounded-xl border border-[#E4ECE7] bg-white p-3.5 dark:border-[#233D30] dark:bg-[#0E1B15]">
              <h3 className="mb-2.5 font-display text-[14.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                ব্যক্তিগত তথ্য
              </h3>
              <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">জন্ম তারিখ</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.dob || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">লিঙ্গ</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.gender || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">পূর্ববর্তী বিদ্যালয়</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {selected.previousSchool || '—'}
                  </dd>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">বর্তমান ঠিকানা</dt>
                  <dd className="font-medium text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.address || '—'}</dd>
                </div>
              </dl>
            </section>

            {/* অভিভাবকের তথ্য */}
            <section className="rounded-xl border border-[#E4ECE7] bg-white p-3.5 dark:border-[#233D30] dark:bg-[#0E1B15]">
              <h3 className="mb-2.5 font-display text-[14.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                পিতা-মাতা ও অভিভাবকের তথ্য
              </h3>
              <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">পিতার নাম</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.fatherName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">মাতার নাম</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.motherName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">অভিভাবকের নাম</dt>
                  <dd className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.guardianName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">অভিভাবকের মোবাইল নম্বর</dt>
                  <dd className="font-latin font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {selected.guardianPhone || '—'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* অ্যাকাউন্ট তথ্য */}
            {(selected.email || selected.uid) && (
              <section className="rounded-xl border border-[#E4ECE7] bg-white p-3.5 dark:border-[#233D30] dark:bg-[#0E1B15]">
                <h3 className="mb-2.5 font-display text-[14.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                  লগইন / অ্যাকাউন্ট তথ্য
                </h3>
                <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">লগইন ইমেইল</dt>
                    <dd className="font-latin font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {selected.email || '—'}
                    </dd>
                  </div>
                  {selected.uid && (
                    <div>
                      <dt className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">Account UID</dt>
                      <dd className="font-latin text-[12px] font-medium text-[#52645C] break-all dark:text-[#9CB4A7]">
                        {selected.uid}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {/* পূর্ববর্তী শিক্ষাবর্ষের ইতিহাস (Academic History) */}
            {(selected.academicHistory?.length ?? 0) > 0 && (
              <section className="rounded-xl border border-[#C9E2D2] bg-[#F4FAF6] p-3.5 dark:border-[#2A493A] dark:bg-[#162920]">
                <h3 className="mb-2 font-display text-[14.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                  পূর্ববর্তী শিক্ষাবর্ষের ইতিহাস (সংরক্ষিত)
                </h3>
                <div className="space-y-2">
                  {selected.academicHistory!.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DCE5DF] bg-white px-3 py-2 text-[12px] dark:border-[#2A493A] dark:bg-[#0E1B15]"
                    >
                      <div>
                        <span className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          শিক্ষাবর্ষ {h.academicYear}: {h.className} শ্রেণি (শাখা {h.section})
                        </span>
                        <span className="ml-2 text-[#5B6C64] dark:text-[#9CB4A7]">
                          রোল {toBengaliDigits(h.roll)} · {h.group}
                        </span>
                        {h.note && <p className="text-[11px] text-[#64756D] dark:text-[#86A092]">{h.note}</p>}
                      </div>
                      <span className="rounded bg-[#E3F4EA] px-2 py-0.5 text-[11px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                        {h.outcome}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* অবস্থা পরিবর্তন ও প্রমোশন */}
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#E4ECE7] bg-[#F8FBF9] p-3.5 dark:border-[#233D30] dark:bg-[#162920]">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                  শিক্ষার্থীর অবস্থা পরিবর্তন করুন
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(['Active', 'Inactive', 'Transferred', 'Withdrawn'] as StudentStatus[]).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => {
                        updateStudentStatus(selected.id, status);
                        setSelected({ ...selected, status });
                        notify(`${selected.name}-এর অবস্থা পরিবর্তন করা হয়েছে।`);
                      }}
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${
                        selected.status === status
                          ? 'border-[#064526] bg-[#064526] text-white dark:border-[#118248] dark:bg-[#118248]'
                          : 'border-[#DCE5DF] bg-white text-[#3B4C44] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#D1E3D8]'
                      }`}
                    >
                      {status === 'Active'
                        ? 'সক্রিয়'
                        : status === 'Inactive'
                          ? 'নিষ্ক্রিয়'
                          : status === 'Transferred'
                            ? 'স্থানান্তরিত'
                            : 'প্রত্যাহৃত'}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextClass = selected.className === 'অষ্টম' ? 'নবম' : 'দশম';
                  promoteStudent(selected.id, nextClass);
                  setSelected({ ...selected, className: nextClass });
                  notify(`${selected.name} কে ${nextClass} শ্রেণিতে প্রমোশন দেওয়া হয়েছে।`);
                }}
                className="cursor-pointer rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2 text-[13px] font-semibold text-[#064526] hover:bg-[#DFF2E6] dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8DF0B8] dark:hover:bg-[#1C4430]"
              >
                পরবর্তী শ্রেণিতে প্রমোশন
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Edit Student Modal */}
      <ModalShell
        open={Boolean(editStudent)}
        onClose={() => setEditStudent(null)}
        title="শিক্ষার্থীর তথ্য ও ছবি সম্পাদনা"
        subtitle={editStudent?.studentId}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editStudent || !editSName.trim()) return;
            if (editSPhoto.trim() && !isRenderableImageSrc(editSPhoto)) {
              setEditSError('সঠিক Image URL দিন অথবা ছবি আপলোড করুন।');
              return;
            }
            updateStudent(editStudent.id, {
              name: editSName.trim(),
              className: editSClass,
              section: editSSection,
              roll: Number(editSRoll) || editStudent.roll,
              group: editSGroup,
              fatherName: editSFather.trim(),
              motherName: editSMother.trim(),
              guardianName: editSFather.trim() || editStudent.guardianName,
              guardianPhone: editSPhone.trim(),
              address: editSAddress.trim(),
              photoUrl: sanitizeOptionalPhotoSrc(editSPhoto),
            });
            setEditStudent(null);
            notify('শিক্ষার্থীর তথ্য সফলভাবে হালনাগাদ হয়েছে।');
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শিক্ষার্থীর নাম *</label>
            <input
              required
              value={editSName}
              onChange={(e) => setEditSName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শ্রেণি</label>
              <select
                value={editSClass}
                onChange={(e) => setEditSClass(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শাখা</label>
              <input
                value={editSSection}
                onChange={(e) => setEditSSection(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">রোল</label>
              <input
                type="number"
                value={editSRoll}
                onChange={(e) => setEditSRoll(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">বিভাগ</label>
              <select
                value={editSGroup}
                onChange={(e) => setEditSGroup(e.target.value as StudentRecord['group'])}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                <option value="বিজ্ঞান">বিজ্ঞান</option>
                <option value="মানবিক">মানবিক</option>
                <option value="ব্যবসায় শিক্ষা">ব্যবসায় শিক্ষা</option>
                <option value="সাধারণ">সাধারণ</option>
              </select>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">অভিভাবকের মোবাইল</label>
              <input
                value={editSPhone}
                onChange={(e) => setEditSPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">পিতার নাম</label>
              <input
                value={editSFather}
                onChange={(e) => setEditSFather(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">মাতার নাম</label>
              <input
                value={editSMother}
                onChange={(e) => setEditSMother(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ঠিকানা</label>
            <input
              value={editSAddress}
              onChange={(e) => setEditSAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            />
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শিক্ষার্থীর ছবি (URL অথবা আপলোড)</label>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <UserAvatarPhoto src={editSPhoto} name={editSName || 'শিক্ষার্থী'} size="sm" tone="mint" />
              <input
                value={editSPhoto.startsWith('data:') ? '' : editSPhoto}
                onChange={(e) => setEditSPhoto(e.target.value)}
                placeholder="https://..."
                className="min-w-[160px] flex-1 rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9D9CF] bg-[#F4FAF6] px-3 py-2 text-[12px] font-bold text-[#064526] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8]">
                <Upload className="h-3.5 w-3.5" />
                আপলোড
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      setEditSError('');
                      const compressed = await compressStudentPhotoFile(file);
                      setEditSPhoto(compressed);
                    } catch (err) {
                      setEditSError(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
                    }
                  }}
                />
              </label>
            </div>
          </div>
          {editSError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
              {editSError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditStudent(null)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold text-[#1B2B25] dark:border-[#2A493A] dark:text-[#D1E3D8] dark:hover:bg-[#162920]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              হালনাগাদ করুন
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Student Confirmation Modal with Dependency Check */}
      <ModalShell
        open={Boolean(deleteStudentTarget)}
        onClose={() => setDeleteStudentTarget(null)}
        title="শিক্ষার্থীর রেকর্ড মুছে ফেলবেন?"
        subtitle={
          deleteStudentTarget
            ? `${deleteStudentTarget.name} (${deleteStudentTarget.studentId})`
            : undefined
        }
        maxWidth="max-w-[460px]"
      >
        {deleteStudentTarget && (() => {
          const deps = checkStudentDependencies(
            deleteStudentTarget,
            markSheets,
            studentAttendance,
            studentFees
          );
          return (
            <div className="space-y-4">
              {deps.hasDependencies && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] text-[#92400E] dark:border-[#78531A] dark:bg-[#2E220D] dark:text-[#FCD34D]">
                  <p className="font-bold">সতর্কতা — সম্পর্কিত তথ্য পাওয়া গেছে:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {deps.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <p className="mt-1.5 font-semibold">
                    পরামর্শ: ইতিহাস সংরক্ষণ করতে মুছে ফেলার বদলে &ldquo;প্রত্যাহৃত (Withdrawn)&rdquo; বা &ldquo;স্থানান্তরিত&rdquo; চিহ্নিত করুন।
                  </p>
                </div>
              )}
              <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                আপনি কি নিশ্চিতভাবে <strong>{deleteStudentTarget.name}</strong>-এর রেকর্ডটি মুছে ফেলতে চান?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteStudentTarget(null)}
                  className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold text-[#1B2B25] dark:border-[#2A493A] dark:text-[#D1E3D8] dark:hover:bg-[#162920]"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteStudent(deleteStudentTarget.id);
                    setDeleteStudentTarget(null);
                    notify(`${deleteStudentTarget.name}-এর রেকর্ড মুছে ফেলা হয়েছে।`);
                  }}
                  className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#912018]"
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

/* ───────────────────── 5. পরীক্ষা ও প্রবেশপত্র তৈরি ───────────────────── */
export { ExamsManagementModule as PrincipalExamsPage } from '../../components/portal/ExamsManagementModule';

/* ───────────────────── 6. নম্বর এন্ট্রি ও ড্রাফট ───────────────────── */
export { MarksEntryModule as PrincipalMarksPage } from '../../components/portal/MarksEntryModule';

/* ───────────────────── 7. ফলাফল অনুমোদন ও প্রকাশ (Drag & Drop Table Builder) ───────────────────── */
export { ResultTableBuilderModule as PrincipalResultsPage } from '../../components/portal/ResultTableBuilderModule';

/* ───────────────────── 8. ট্যাবুলেশন শিট ও মার্কশিট ───────────────────── */
export function PrincipalTabulationPage() {
  const { exams, students, markSheets, settings, saveSettings, isFirebaseMode } = usePortal();
  const [subTab, setSubTab] = useState<'tabulation' | 'marksheet' | 'bulk-cards' | 'manage'>('tabulation');
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id ?? '');
  const [previewStudent, setPreviewStudent] = useState<StudentRecord | null>(null);
  const [selectedMarksheetIds, setSelectedMarksheetIds] = useState<string[]>([]);
  const [bulkMarksheetsOpen, setBulkMarksheetsOpen] = useState(false);
  const [toast, setToast] = useState('');

  const activeExam = exams.find((e) => e.id === selectedExamId) ?? exams[0];
  const examStudents = students.filter((s) => !activeExam || s.className === activeExam.className);

  const tableData = useMemo(() => {
    if (!activeExam) return [];
    return examStudents
      .map((student) => {
        const subjects = buildSubjectMarksForStudent(
          student,
          activeExam.id,
          markSheets,
          settings.fourthBonusEnabled,
          isFirebaseMode
        );
        const summary = calculateTranscriptGpa(subjects, settings.fourthBonusEnabled);
        const total = subjects.reduce((acc, s) => acc + s.obtained, 0);
        return { student, subjects, summary, total };
      })
      .sort((a, b) => a.student.roll - b.student.roll);
  }, [activeExam, examStudents, markSheets, settings.fourthBonusEnabled, isFirebaseMode]);

  const subjectHeaders = tableData[0]?.subjects.map((s) => s.name) ?? [];

  const handleCsvExport = () => {
    if (!activeExam) return;
    exportRowsToCsv(
      `tabulation_${activeExam.id}.csv`,
      ['রোল', 'Student ID', 'নাম', ...subjectHeaders, 'মোট', 'GPA', 'ফলাফল'],
      tableData.map((row) => [
        row.student.roll,
        row.student.studentId,
        row.student.name,
        ...row.subjects.map((s) => s.obtained),
        row.total,
        row.summary.finalGpa.toFixed(2),
        row.summary.passed ? 'Pass' : 'Fail',
      ])
    );
  };

  return (
    <div>
      <PageHeader
        title="ট্যাবুলেশন শিট ও মার্কশিট"
        subtitle="রোলভিত্তিক বহু-বিষয় ট্যাবুলেশন ম্যাট্রিক্স, CSV এক্সপোর্ট ও ব্যক্তিগত A4 মার্কশিট প্রিভিউ।"
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCsvExport}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#CFDAD3] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:bg-[#162A21] dark:text-[#EAF4EE] dark:hover:bg-[#1E3A2D]"
            >
              <Download className="h-4 w-4" />
              CSV এক্সপোর্ট
            </button>
            <button
              type="button"
              onClick={() => triggerPrintWithOrientation('landscape', 5)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Printer className="h-4 w-4" />
              প্রিন্ট
            </button>
          </div>
        }
      />

      <ToastBanner message={toast} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'tabulation', label: 'ট্যাবুলেশন শিট' },
            { id: 'marksheet', label: 'ব্যক্তিগত মার্কশিট' },
            { id: 'bulk-cards', label: 'রেজাল্ট কার্ড (বাল্ক ও একক)' },
            { id: 'manage', label: 'মার্কশিট ব্যবস্থাপনা' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                setSubTab(
                  t.id as 'tabulation' | 'marksheet' | 'bulk-cards' | 'manage'
                )
              }
              className={`cursor-pointer rounded-xl border px-4 py-2 text-[13.5px] font-semibold ${
                subTab === t.id
                  ? 'border-[#064526] bg-[#064526] text-white dark:border-[#118248] dark:bg-[#118248]'
                  : 'border-[#DCE5DF] bg-white text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#162A21]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {subTab !== 'bulk-cards' && (
          <select
            value={activeExam?.id ?? ''}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:focus:border-[#6EE0A0]"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} ({ex.className})
              </option>
            ))}
          </select>
        )}
      </div>

      {subTab === 'bulk-cards' && <BulkResultCardsPanel />}

      {subTab === 'tabulation' && (
        <div
          className="print-landscape relative overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019] print:rounded-none print:border-[2.5px] print:border-[#064526] print:bg-white print:p-3 print:text-[#0E1B2A]"
          style={{ printColorAdjust: 'exact' }}
        >
          {/* Official Printable Tabulation Sheet Header */}
          <div className="hidden items-center justify-between gap-4 border-b-2 border-[#064526] pb-3 mb-3 print:flex">
            <div className="flex items-center gap-3">
              {settings.logoUrl && (
                <img
                  src={settings.logoUrl}
                  alt={settings.schoolName}
                  className="h-14 w-14 object-contain"
                />
              )}
              <div>
                <p className="text-[11px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                  অফিসিয়াল ট্যাবুলেশন শিট (Tabulation Sheet)
                </p>
                <h2 className="font-display text-[20px] font-extrabold text-[#064526] dark:text-[#8DF0B8]">
                  {settings.schoolName}
                </h2>
                {settings.address && (
                  <p className="text-[11px] text-[#3B5146] dark:text-[#B9CEC2]">{settings.address}</p>
                )}
              </div>
            </div>
            <div className="text-right text-[11.5px] text-[#0E1B2A] dark:text-[#EAF4EE]">
              <p className="font-bold">{activeExam?.name}</p>
              <p>
                শ্রেণি: {activeExam?.className} · শিক্ষাবর্ষ:{' '}
                {activeExam?.academicYear || activeExam?.session}
              </p>
              <p>মোট পরীক্ষার্থী: {toBengaliDigits(tableData.length)} জন</p>
            </div>
          </div>

          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[900px] border-collapse text-left text-[13px] print:min-w-0 print:text-[10.5px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7] print:bg-[#E6F4EB] print:text-[#064526]">
                <tr>
                  <th className="px-3.5 py-3 font-semibold print:border print:border-[#9BB7A6] print:px-1.5 print:py-1.5">রোল</th>
                  <th className="px-3.5 py-3 font-semibold print:border print:border-[#9BB7A6] print:px-2 print:py-1.5">শিক্ষার্থীর নাম</th>
                  {subjectHeaders.map((name) => (
                    <th key={name} className="px-3 py-3 font-semibold print:border print:border-[#9BB7A6] print:px-1.5 print:py-1.5 print:text-center">
                      {name}
                    </th>
                  ))}
                  <th className="px-3.5 py-3 font-semibold print:border print:border-[#9BB7A6] print:px-1.5 print:py-1.5 print:text-center">মোট</th>
                  <th className="px-3.5 py-3 font-semibold print:border print:border-[#9BB7A6] print:px-1.5 print:py-1.5 print:text-center">GPA</th>
                  <th className="px-3.5 py-3 font-semibold print:border print:border-[#9BB7A6] print:px-1.5 print:py-1.5 print:text-center">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {tableData.map((row) => (
                  <tr key={row.student.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#172C22]">
                    <td className="tabular-nums px-3.5 py-2.5 font-semibold print:border print:border-[#B8CEC0] print:px-1.5 print:py-1 print:text-center">
                      {toBengaliDigits(row.student.roll)}
                    </td>
                    <td className="px-3.5 py-2.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:border print:border-[#B8CEC0] print:px-2 print:py-1 print:text-[#0E1B2A]">
                      {row.student.name}
                    </td>
                    {row.subjects.map((sub) => {
                      const g = calculateSubjectGrade(sub.obtained, sub.total);
                      return (
                        <td key={sub.id} className="tabular-nums px-3 py-2.5 print:border print:border-[#B8CEC0] print:px-1.5 print:py-1 print:text-center">
                          <span className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                            {toBengaliDigits(sub.obtained)}
                          </span>{' '}
                          <span className="text-[11.5px] text-[#0B6B3A] dark:text-[#6EE0A0] print:text-[#0B6B3A]">({g.letter})</span>
                        </td>
                      );
                    })}
                    <td className="tabular-nums px-3.5 py-2.5 font-bold print:border print:border-[#B8CEC0] print:px-1.5 print:py-1 print:text-center">
                      {toBengaliDigits(row.total)}
                    </td>
                    <td className="tabular-nums px-3.5 py-2.5 font-bold text-[#064526] dark:text-[#6EE0A0] print:border print:border-[#B8CEC0] print:px-1.5 print:py-1 print:text-center print:text-[#064526]">
                      {formatBengaliGpa(row.summary.finalGpa)}
                    </td>
                    <td className="px-3.5 py-2.5 print:border print:border-[#B8CEC0] print:px-1.5 print:py-1 print:text-center">
                      <StatusBadge status={row.summary.passed ? 'Approved' : 'Returned'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="hidden justify-between gap-8 pt-8 text-[11px] font-bold text-[#2F4E3E] print:flex dark:text-[#B9CEC2]">
            <div className="text-center">
              <div className="mx-auto mb-1 h-px w-32 bg-[#064526]/60" />
              <span>পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর</span>
            </div>
            <div className="text-center">
              <div className="mx-auto mb-1 h-px w-32 bg-[#064526]/60" />
              <span>অধ্যক্ষের স্বাক্ষর ও সিল</span>
            </div>
          </div>
        </div>
      )}

      {subTab === 'marksheet' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019] print:hidden">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const allIds = tableData.map((r) => r.student.id);
                  const allSelected =
                    allIds.length > 0 && allIds.every((id) => selectedMarksheetIds.includes(id));
                  setSelectedMarksheetIds(allSelected ? [] : allIds);
                }}
                className="cursor-pointer rounded-xl border border-[#DCE5DF] bg-[#F6FAF7] px-3.5 py-2 text-[12.5px] font-semibold text-[#064526] hover:bg-[#E6F4EB] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
              >
                {tableData.length > 0 &&
                tableData.every((r) => selectedMarksheetIds.includes(r.student.id))
                  ? 'সব নির্বাচন বাতিল'
                  : `সব নির্বাচন করুন (${toBengaliDigits(tableData.length)})`}
              </button>
              <span className="text-[12.5px] font-medium text-[#52645C] dark:text-[#9CB4A7]">
                নির্বাচিত: {toBengaliDigits(selectedMarksheetIds.filter((id) => tableData.some((r) => r.student.id === id)).length)} জন
              </span>
            </div>
            <button
              type="button"
              disabled={tableData.length === 0}
              onClick={() => setBulkMarksheetsOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] disabled:opacity-50 dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Printer className="h-4 w-4" />
              Bulk মার্কশিট PDF / প্রিন্ট (
              {toBengaliDigits(
                selectedMarksheetIds.filter((id) => tableData.some((r) => r.student.id === id)).length ||
                  tableData.length
              )}
              )
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tableData.map(({ student, summary, total }) => {
              const checked = selectedMarksheetIds.includes(student.id);
              return (
                <div
                  key={student.id}
                  className={`rounded-[18px] border p-5 transition-colors ${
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
                          setSelectedMarksheetIds((prev) =>
                            e.target.checked
                              ? [...prev, student.id]
                              : prev.filter((id) => id !== student.id)
                          )
                        }
                        className="mt-1 h-4 w-4 accent-[#064526]"
                      />
                      <div>
                        <p className="font-latin text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                          {student.studentId}
                        </p>
                        <h3 className="mt-0.5 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          {student.name}
                        </h3>
                        <p className="text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                          রোল {toBengaliDigits(student.roll)} · মোট {toBengaliDigits(total)} নম্বর
                        </p>
                      </div>
                    </label>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#EFF3F0] pt-3 dark:border-[#1E352A]">
                    <span className="tabular-nums font-display text-[22px] font-extrabold text-[#064526] dark:text-[#6EE0A0]">
                      GPA {formatBengaliGpa(summary.finalGpa)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewStudent(student)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Single PDF / প্রিন্ট
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'manage' && (
        <div className="rounded-[20px] border border-[#DCE5DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]">
          <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            মার্কশিট টেমপ্লেট ও আর্কাইভ
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['বোর্ড স্ট্যান্ডার্ড A4', 'রঙিন প্রিমিয়াম A4'] as const).map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => {
                  saveSettings({ ...settings, marksheetTemplate: tpl });
                  setToast(`মার্কশিট টেমপ্লেট "${tpl}" নির্বাচন করা হয়েছে।`);
                  setTimeout(() => setToast(''), 2800);
                }}
                className={`cursor-pointer rounded-2xl border p-4 text-left transition-colors ${
                  settings.marksheetTemplate === tpl
                    ? 'border-[#064526] bg-[#EDF8F1] dark:border-[#3A8F63] dark:bg-[#163626]'
                    : 'border-[#DCE5DF] bg-white hover:bg-[#F7FAF8] dark:border-[#233D30] dark:bg-[#0E1B15] dark:hover:bg-[#172C22]'
                }`}
              >
                <p className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{tpl}</p>
                <p className="mt-1 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  {settings.marksheetTemplate === tpl ? 'বর্তমানে সক্রিয়' : 'নির্বাচন করতে ক্লিক করুন'}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {previewStudent && activeExam && (
        <MarksheetPreviewModal
          open={Boolean(previewStudent)}
          onClose={() => setPreviewStudent(null)}
          student={previewStudent}
          exam={activeExam}
          subjects={buildSubjectMarksForStudent(
            previewStudent,
            activeExam.id,
            markSheets,
            settings.fourthBonusEnabled,
            isFirebaseMode
          )}
          schoolName={settings.schoolName}
          schoolLogoUrl={settings.logoUrl}
        />
      )}

      {bulkMarksheetsOpen && activeExam && (
        <BulkMarksheetsModal
          open={bulkMarksheetsOpen}
          onClose={() => setBulkMarksheetsOpen(false)}
          exam={activeExam}
          schoolName={settings.schoolName}
          schoolLogoUrl={settings.logoUrl}
          items={(selectedMarksheetIds.some((id) => tableData.some((r) => r.student.id === id))
            ? tableData.filter((r) => selectedMarksheetIds.includes(r.student.id))
            : tableData
          ).map((r) => ({
            student: r.student,
            subjects: r.subjects,
          }))}
        />
      )}
    </div>
  );
}

/* ───────────────────── 9. প্রাতিষ্ঠানিক নোটিশ বোর্ড ───────────────────── */
export function PrincipalNoticesPage() {
  const { profile } = useAuth();
  return (
    <NoticeBoardPanel
      title="প্রাতিষ্ঠানিক নোটিশ বোর্ড"
      subtitle="শিক্ষক, শিক্ষার্থী ও অভিভাবকদের জন্য প্রাতিষ্ঠানিক ঘোষণা প্রকাশ ও পরিচালনা করুন।"
      scope="institution"
      canManage={true}
      authorName={profile?.name || profile?.email || 'অধ্যক্ষ'}
    />
  );
}

/* ───────────────────── 10. ৪র্থ বিষয় ও স্কুল সেটিংস ───────────────────── */
export function PrincipalSettingsPage() {
  const { settings, saveSettings } = usePortal();
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const logoTrimmed = (form.logoUrl || '').trim();
    if (logoTrimmed && !isValidImageUrl(logoTrimmed)) {
      setFormError('স্কুলের লোগোর জন্য বৈধ http:// বা https:// Image URL দিন।');
      return;
    }
    saveSettings({
      ...form,
      logoUrl: sanitizeOptionalImageUrl(logoTrimmed) || '',
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3200);
  };

  return (
    <div>
      <PageHeader
        title="৪র্থ বিষয় ও স্কুল সেটিংস"
        subtitle="ঐচ্ছিক বিষয়ের বোনাস নিয়ম, প্রতিষ্ঠানের তথ্য, শিক্ষাবর্ষ, টেমপ্লেট ও নোটিফিকেশন সেটিংস।"
      />

      {saved && (
        <ToastBanner message="সকল সেটিংস সফলভাবে সংরক্ষিত হয়েছে (অডিট লগে লিপিবদ্ধ)।" />
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]">
          <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            ৪র্থ (ঐচ্ছিক) বিষয়ের নিয়ম
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] p-4 dark:border-[#233D30] dark:bg-[#162920]">
              <div>
                <p className="text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">৪র্থ বিষয়ের বোনাস পয়েন্ট</p>
                <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  প্রাপ্ত GPA থেকে ২.০০ বাদ দিয়ে চূড়ান্ত GPA তে যুক্ত হবে।
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.fourthBonusEnabled}
                onChange={(e) => setForm({ ...form, fourthBonusEnabled: e.target.checked })}
                className="h-5 w-5 accent-[#064526]"
              />
            </label>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                বোনাস গণনার সীমা (Threshold GPA)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={4}
                value={form.fourthBonusThreshold}
                onChange={(e) =>
                  setForm({ ...form, fourthBonusThreshold: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Object.entries(form.optionalSubjectsByClass).map(([clsName, list]) => (
              <div key={clsName} className="rounded-xl border border-[#E6EEE9] bg-[#FCFDFC] p-3.5 dark:border-[#233D30] dark:bg-[#162920]">
                <p className="text-[13px] font-bold text-[#064526] dark:text-[#8DF0B8]">{clsName} শ্রেণির ঐচ্ছিক বিষয়</p>
                <p className="mt-1 text-[13px] text-[#4E6057] dark:text-[#B9CEC2]">{list.join(' · ')}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[20px] border border-[#DCE5DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]">
          <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            প্রতিষ্ঠানের সাধারণ তথ্য
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">স্কুলের লোগো Image URL</label>
              <div className="mt-1.5 flex items-center gap-3">
                <SchoolLogoImage src={form.logoUrl} schoolName={form.schoolName} size="md" />
                <div className="min-w-0 flex-1">
                  <input
                    type="url"
                    value={form.logoUrl || ''}
                    onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                    placeholder="https://example.com/school-logo.png"
                    className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 font-latin text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#7A9486]"
                  />
                  <p className="mt-1 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    এই লোগো স্বয়ংক্রিয়ভাবে ID কার্ড, অ্যাডমিট কার্ড ও রেজাল্ট কার্ডে প্রদর্শিত হবে।
                  </p>
                </div>
              </div>
              {formError && (
                <p className="mt-2 rounded-lg bg-[#FEF3F2] px-3 py-1.5 text-[12.5px] font-medium text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
                  {formError}
                </p>
              )}
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">প্রতিষ্ঠানের নাম</label>
              <input
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">EIIN নম্বর</label>
              <input
                value={form.eiin}
                onChange={(e) => setForm({ ...form, eiin: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            {(form.division || form.district || form.upazila || form.location) && (
              <div className="sm:col-span-2 grid grid-cols-2 gap-3 rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] p-3.5 sm:grid-cols-4 dark:border-[#233D30] dark:bg-[#162920]">
                <div>
                  <span className="block text-[11px] text-[#64756D] dark:text-[#9CB4A7]">বিভাগ</span>
                  <span className="text-[13px] font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{form.division || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#64756D] dark:text-[#9CB4A7]">জেলা</span>
                  <span className="text-[13px] font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{form.district || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#64756D] dark:text-[#9CB4A7]">উপজেলা</span>
                  <span className="text-[13px] font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{form.upazila || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#64756D] dark:text-[#9CB4A7]">স্থানের নাম</span>
                  <span className="text-[13px] font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{form.location || '—'}</span>
                </div>
              </div>
            )}
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ঠিকানা</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ফোন নম্বর</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ইমেইল</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">শিক্ষাবর্ষ ও সেশন</label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  value={form.academicYear}
                  onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                  className="rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                />
                <input
                  value={form.session}
                  onChange={(e) => setForm({ ...form, session: e.target.value })}
                  className="rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">Student ID ফরম্যাট</label>
              <input
                value={form.idFormat}
                onChange={(e) => setForm({ ...form, idFormat: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 font-latin text-[13.5px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ডিফল্ট পাস (%)</label>
              <input
                type="number"
                value={form.defaultPassPercent}
                onChange={(e) =>
                  setForm({ ...form, defaultPassPercent: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">ভাষা</label>
              <select
                value={form.language}
                onChange={(e) =>
                  setForm({ ...form, language: e.target.value as SchoolSettings['language'] })
                }
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2.5 text-[14px] text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                <option value="বাংলা">বাংলা</option>
                <option value="বাংলা ও ইংরেজি">বাংলা ও ইংরেজি</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-5 text-[13.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.notifySms}
                onChange={(e) => setForm({ ...form, notifySms: e.target.checked })}
                className="accent-[#064526]"
              />
              SMS নোটিফিকেশন
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.notifyEmail}
                onChange={(e) => setForm({ ...form, notifyEmail: e.target.checked })}
                className="accent-[#064526]"
              />
              ইমেইল নোটিফিকেশন
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.notifyGuardian}
                onChange={(e) => setForm({ ...form, notifyGuardian: e.target.checked })}
                className="accent-[#064526]"
              />
              অভিভাবক ফলাফল অ্যালার্ট
            </label>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              সেটিংস সংরক্ষণ করুন
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}

/* ───────────────────── 11. অডিট ও নিরাপত্তা লগ ───────────────────── */
export function PrincipalAuditLogsPage() {
  return (
    <AuditLogPanel
      title="অডিট ও নিরাপত্তা লগ"
      subtitle="প্রতিষ্ঠানের নম্বর পরিবর্তন, ফলাফল প্রকাশ, ভর্তি ও সেটিংস হালনাগাদের সম্পূর্ণ রেকর্ড।"
      scope="institution"
    />
  );
}
