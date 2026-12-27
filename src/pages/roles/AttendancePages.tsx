import {
  CalendarCheck,
  CheckCircle2,
  Download,
  Lock,
  Save,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  exportRowsToCsv,
  ModalShell,
  PageHeader,
  StatCard,
} from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type {
  AttendanceStatus,
  StudentAttendanceRecord,
  TeacherAttendanceRecord,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass } from '../../utils/academicFilters';
import {
  BENGALI_MONTHS,
  getClassTeacherSections,
  getMonthLabelBn,
  summarizeStudentAttendance,
  summarizeTeacherAttendance,
} from '../../utils/schoolOperations';

const STATUS_META: Record<
  AttendanceStatus,
  { label: string; short: string; activeCls: string; badgeCls: string }
> = {
  Present: {
    label: 'উপস্থিত',
    short: 'উ',
    activeCls: 'bg-[#064526] text-white border-[#064526]',
    badgeCls: 'bg-[#D7F3E0] text-[#066B38]',
  },
  Absent: {
    label: 'অনুপস্থিত',
    short: 'অ',
    activeCls: 'bg-[#B42318] text-white border-[#B42318]',
    badgeCls: 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]',
  },
  Late: {
    label: 'বিলম্বে',
    short: 'বি',
    activeCls: 'bg-[#B45309] text-white border-[#B45309]',
    badgeCls: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3D2B0D] dark:text-[#FCD34D]',
  },
  Leave: {
    label: 'ছুটি',
    short: 'ছু',
    activeCls: 'bg-[#0369A1] text-white border-[#0369A1]',
    badgeCls: 'bg-[#E0F2FE] text-[#075985]',
  },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ────────────────────── Shared Student Attendance Board ────────────────────── */

function StudentAttendanceWorkspace({
  allowedScopes,
  isPrincipalView,
  title,
  subtitle,
}: {
  allowedScopes: Array<{ className: string; section: string }> | null; // null = all classes/sections
  isPrincipalView: boolean;
  title: string;
  subtitle: string;
}) {
  const { profile } = useAuth();
  const {
    classes,
    students,
    studentAttendance,
    saveStudentAttendance,
    deleteStudentAttendance,
    selectedAcademicYear,
  } = usePortal();

  const [tab, setTab] = useState<'daily' | 'monthly' | 'annual' | 'history'>('daily');
  const [date, setDate] = useState(todayIso());
  const [reportMonth, setReportMonth] = useState(() => Number(todayIso().slice(5, 7)));
  const [reportYear, setReportYear] = useState(() => todayIso().slice(0, 4));
  const [toast, setToast] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StudentAttendanceRecord | null>(null);

  const initialScope = allowedScopes?.[0] ?? {
    className: classes[0]?.name || students[0]?.className || '',
    section: getSectionsForClass(classes, classes[0]?.name || '')[0] || 'ক',
  };

  const [selectedClass, setSelectedClass] = useState(initialScope.className);
  const [selectedSection, setSelectedSection] = useState(initialScope.section);

  const classOptions = useMemo(() => {
    if (allowedScopes) {
      return Array.from(new Set(allowedScopes.map((s) => s.className)));
    }
    return classes.map((c) => c.name);
  }, [allowedScopes, classes]);

  const effectiveClass = classOptions.includes(selectedClass)
    ? selectedClass
    : classOptions[0] || '';

  const sectionOptions = useMemo(() => {
    if (allowedScopes) {
      return allowedScopes
        .filter((s) => s.className === effectiveClass)
        .map((s) => s.section);
    }
    return getSectionsForClass(classes, effectiveClass);
  }, [allowedScopes, classes, effectiveClass]);

  const effectiveSection = sectionOptions.includes(selectedSection)
    ? selectedSection
    : sectionOptions[0] || 'ক';

  const roster = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.className.trim() === effectiveClass.trim() &&
            s.section.trim() === effectiveSection.trim() &&
            s.status !== 'Transferred' &&
            s.status !== 'Withdrawn'
        )
        .sort((a, b) => a.roll - b.roll),
    [students, effectiveClass, effectiveSection]
  );

  const existingRecord = useMemo(
    () =>
      studentAttendance.find(
        (r) =>
          r.date === date &&
          r.className.trim() === effectiveClass.trim() &&
          r.section.trim() === effectiveSection.trim()
      ) ?? null,
    [studentAttendance, date, effectiveClass, effectiveSection]
  );

  const [draftKey, setDraftKey] = useState('');
  const currentKey = `${date}::${effectiveClass}::${effectiveSection}::${existingRecord?.updatedAt || ''}`;
  const [draftMap, setDraftMap] = useState<Record<string, AttendanceStatus>>({});

  const activeMap = useMemo(() => {
    if (draftKey === currentKey) return draftMap;
    const seed: Record<string, AttendanceStatus> = {};
    for (const st of roster) {
      seed[st.studentId] = existingRecord?.records?.[st.studentId] ?? 'Present';
    }
    return seed;
  }, [draftKey, currentKey, draftMap, roster, existingRecord]);

  const updateOne = (studentId: string, status: AttendanceStatus) => {
    setDraftKey(currentKey);
    setDraftMap({ ...activeMap, [studentId]: status });
  };

  const markAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = {};
    for (const st of roster) next[st.studentId] = status;
    setDraftKey(currentKey);
    setDraftMap(next);
  };

  const handleSave = () => {
    if (!effectiveClass || roster.length === 0) return;
    const rec: StudentAttendanceRecord = {
      id:
        existingRecord?.id ||
        `statt-${date}-${effectiveClass}-${effectiveSection}`.replace(/\s+/g, '_'),
      date,
      academicYear: selectedAcademicYear,
      className: effectiveClass,
      section: effectiveSection,
      records: activeMap,
      markedByName: profile?.name || profile?.email || (isPrincipalView ? 'অধ্যক্ষ' : 'শ্রেণি শিক্ষক'),
      markedByUid: profile?.uid,
      markedByRole: isPrincipalView ? 'principal' : 'class-teacher',
      updatedAt: new Date().toISOString(),
    };
    saveStudentAttendance(rec);
    setToast(
      `${date} তারিখের ${effectiveClass} শ্রেণি (শাখা ${effectiveSection}) উপস্থিতি সংরক্ষিত হয়েছে।`
    );
    setTimeout(() => setToast(''), 3500);
  };

  const presentCount = roster.filter((s) => activeMap[s.studentId] === 'Present').length;
  const absentCount = roster.filter((s) => activeMap[s.studentId] === 'Absent').length;
  const lateCount = roster.filter((s) => activeMap[s.studentId] === 'Late').length;
  const leaveCount = roster.filter((s) => activeMap[s.studentId] === 'Leave').length;

  const monthPrefix = `${reportYear}-${String(reportMonth).padStart(2, '0')}`;
  const historyList = useMemo(
    () =>
      studentAttendance
        .filter((r) => {
          if (allowedScopes) {
            return allowedScopes.some(
              (sc) => sc.className === r.className && sc.section === r.section
            );
          }
          return (
            r.className.trim() === effectiveClass.trim() &&
            r.section.trim() === effectiveSection.trim()
          );
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [studentAttendance, allowedScopes, effectiveClass, effectiveSection]
  );

  const exportReport = () => {
    const isMonthly = tab === 'monthly';
    exportRowsToCsv(
      `student_attendance_${effectiveClass}_${effectiveSection}_${isMonthly ? monthPrefix : reportYear}.csv`,
      ['রোল', 'শিক্ষার্থীর নাম', 'ID', 'মোট দিন', 'উপস্থিত', 'অনুপস্থিত', 'বিলম্বে', 'ছুটি', 'শতকরা (%)'],
      roster.map((st) => {
        const s = summarizeStudentAttendance(studentAttendance, st.studentId, {
          className: effectiveClass,
          section: effectiveSection,
          monthPrefix: isMonthly ? monthPrefix : undefined,
          yearPrefix: isMonthly ? undefined : reportYear,
        });
        return [
          st.roll,
          st.name,
          st.studentId,
          s.totalDays,
          s.presentDays,
          s.absentDays,
          s.lateDays,
          s.leaveDays,
          `${s.percentage}%`,
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          (tab === 'monthly' || tab === 'annual') && roster.length > 0 ? (
            <button
              type="button"
              onClick={exportReport}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
            >
              <Download className="h-4 w-4" />
              রিপোর্ট CSV
            </button>
          ) : undefined
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE5DF] pb-3 dark:border-[#233D30]">
        {[
          { id: 'daily', label: 'দৈনিক উপস্থিতি গ্রহণ' },
          { id: 'monthly', label: 'মাসিক রিপোর্ট' },
          { id: 'annual', label: 'বার্ষিক রিপোর্ট' },
          { id: 'history', label: `রেকর্ড ইতিহাস (${toBengaliDigits(historyList.length)})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`cursor-pointer rounded-xl px-4 py-2 text-[13px] font-bold transition ${
              tab === item.id
                ? 'bg-[#064526] text-white'
                : 'border border-[#DCE5DF] bg-white text-[#4C5E56] hover:bg-[#F4FAF6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <section className="flex flex-wrap items-end gap-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <div>
          <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">শ্রেণি</label>
          <select
            value={effectiveClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c} শ্রেণি
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">শাখা</label>
          <select
            value={effectiveSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="rounded-xl border border-[#C9E2D2] bg-[#F4FAF6] px-3.5 py-2 text-[13px] font-bold text-[#064526] outline-none focus:border-[#064526] dark:border-[#2F5E45] dark:bg-[#162920] dark:text-[#8DF0B8]"
          >
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>
                শাখা {sec}
              </option>
            ))}
          </select>
        </div>

        {tab === 'daily' && (
          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">তারিখ</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
            />
          </div>
        )}

        {(tab === 'monthly' || tab === 'annual') && (
          <>
            {tab === 'monthly' && (
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">মাস</label>
                <select
                  value={reportMonth}
                  onChange={(e) => setReportMonth(Number(e.target.value))}
                  className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
                >
                  {BENGALI_MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">বছর</label>
              <input
                type="text"
                value={reportYear}
                onChange={(e) => setReportYear(e.target.value)}
                className="w-24 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
              />
            </div>
          </>
        )}

        {tab === 'daily' && roster.length > 0 && (
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => markAll('Present')}
              className="cursor-pointer rounded-xl border border-[#C9E2D2] bg-[#EDF8F1] px-3 py-2 text-[12px] font-bold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
            >
              সবাই উপস্থিত
            </button>
            <button
              type="button"
              onClick={() => markAll('Absent')}
              className="cursor-pointer rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-3 py-2 text-[12px] font-bold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
            >
              সবাই অনুপস্থিত
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#095530]"
            >
              <Save className="h-4 w-4" />
              {existingRecord ? 'হালনাগাদ করুন' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        )}
      </section>

      {tab === 'daily' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="মোট উপস্থিত" value={toBengaliDigits(presentCount)} tone="green" />
            <StatCard label="অনুপস্থিত" value={toBengaliDigits(absentCount)} tone="red" />
            <StatCard label="বিলম্বে উপস্থিত" value={toBengaliDigits(lateCount)} tone="amber" />
            <StatCard label="ছুটি" value={toBengaliDigits(leaveCount)} />
          </div>

          <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
            {existingRecord && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] bg-[#F4FAF6] px-4 py-2 text-[12px] text-[#3B5146] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2]">
                <span>
                  এই তারিখের উপস্থিতি পূর্বে সংরক্ষিত · সংরক্ষণকারী:{' '}
                  <strong>{existingRecord.markedByName}</strong>
                </span>
                {isPrincipalView && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(existingRecord)}
                    className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#B42318] hover:underline dark:text-[#FCA5A5]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    রেকর্ড মুছুন
                  </button>
                )}
              </div>
            )}

            {roster.length === 0 ? (
              <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">
                এই শ্রেণি ও শাখায় কোনো সক্রিয় শিক্ষার্থী নেই।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-[13px]">
                  <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">রোল</th>
                      <th className="px-4 py-2.5 font-semibold">শিক্ষার্থী</th>
                      <th className="px-4 py-2.5 text-right font-semibold">উপস্থিতির অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                    {roster.map((st) => {
                      const stStatus = activeMap[st.studentId] ?? 'Present';
                      return (
                        <tr key={st.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                          <td className="tabular-nums px-4 py-2.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            {toBengaliDigits(st.roll)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <UserAvatarPhoto
                                src={st.photoUrl}
                                name={st.name}
                                size="xs"
                                tone="mint"
                              />
                              <div>
                                <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{st.name}</p>
                                <p className="font-latin text-[11px] text-[#64756D] dark:text-[#9CB4A7]">
                                  {st.studentId}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              {(['Present', 'Absent', 'Late', 'Leave'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateOne(st.studentId, opt)}
                                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[12px] font-bold transition ${
                                    stStatus === opt
                                      ? STATUS_META[opt].activeCls
                                      : 'border-[#DCE5DF] bg-white text-[#4C5E56] hover:bg-[#F4FAF6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
                                  }`}
                                >
                                  {STATUS_META[opt].label}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {(tab === 'monthly' || tab === 'annual') && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="border-b border-[#E6EEE9] bg-[#F6FAF7] px-4 py-2.5 text-[13px] font-bold text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]">
            {tab === 'monthly'
              ? `মাসিক উপস্থিতি রিপোর্ট — ${getMonthLabelBn(reportMonth)} ${toBengaliDigits(reportYear)}`
              : `বার্ষিক উপস্থিতি রিপোর্ট — ${toBengaliDigits(reportYear)}`}
          </div>
          {roster.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">কোনো শিক্ষার্থী নেই।</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-[13px]">
                <thead className="border-b border-[#E6EEE9] bg-[#FCFDFC] text-[#52645C] dark:border-[#233D30] dark:bg-[#13251D] dark:text-[#9CB4A7]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">রোল</th>
                    <th className="px-3 py-2.5 font-semibold">শিক্ষার্থী</th>
                    <th className="px-3 py-2.5 text-center font-semibold">মোট কার্যদিবস</th>
                    <th className="px-3 py-2.5 text-center font-semibold">উপস্থিত</th>
                    <th className="px-3 py-2.5 text-center font-semibold">অনুপস্থিত</th>
                    <th className="px-3 py-2.5 text-center font-semibold">বিলম্বে</th>
                    <th className="px-3 py-2.5 text-center font-semibold">ছুটি</th>
                    <th className="px-4 py-2.5 text-right font-semibold">উপস্থিতির হার</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                  {roster.map((st) => {
                    const s = summarizeStudentAttendance(studentAttendance, st.studentId, {
                      className: effectiveClass,
                      section: effectiveSection,
                      monthPrefix: tab === 'monthly' ? monthPrefix : undefined,
                      yearPrefix: tab === 'annual' ? reportYear : undefined,
                    });
                    return (
                      <tr key={st.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                        <td className="tabular-nums px-3 py-2.5 font-bold">
                          {toBengaliDigits(st.roll)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <UserAvatarPhoto
                              src={st.photoUrl}
                              name={st.name}
                              size="xs"
                              tone="mint"
                            />
                            <span className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{st.name}</span>
                          </div>
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-center font-semibold">
                          {toBengaliDigits(s.totalDays)}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#066B38] dark:text-[#6EE0A0]">
                          {toBengaliDigits(s.presentDays)}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#B42318] dark:text-[#FCA5A5]">
                          {toBengaliDigits(s.absentDays)}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-center font-semibold text-[#9A630A]">
                          {toBengaliDigits(s.lateDays)}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-center text-[#075985] dark:text-[#7DD3FC]">
                          {toBengaliDigits(s.leaveDays)}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-extrabold text-[#064526] dark:text-[#8DF0B8]">
                          {toBengaliDigits(s.percentage)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'history' && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          {historyList.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">
              এখনো কোনো উপস্থিতির রেকর্ড সংরক্ষণ করা হয়নি।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-[13px]">
                <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">তারিখ</th>
                    <th className="px-3 py-2.5 font-semibold">শ্রেণি ও শাখা</th>
                    <th className="px-3 py-2.5 font-semibold">সংরক্ষণকারী</th>
                    <th className="px-3 py-2.5 text-center font-semibold">উপস্থিত</th>
                    <th className="px-3 py-2.5 text-center font-semibold">অনুপস্থিত</th>
                    <th className="px-4 py-2.5 text-right font-semibold">পদক্ষেপ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                  {historyList.map((rec) => {
                    const vals = Object.values(rec.records || {});
                    const p = vals.filter((v) => v === 'Present' || v === 'Late').length;
                    const a = vals.filter((v) => v === 'Absent').length;
                    return (
                      <tr key={rec.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                        <td className="tabular-nums px-4 py-2.5 font-bold">{rec.date}</td>
                        <td className="px-3 py-2.5">
                          {rec.className} · শাখা {rec.section}
                        </td>
                        <td className="px-3 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">{rec.markedByName}</td>
                        <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#066B38] dark:text-[#6EE0A0]">
                          {toBengaliDigits(p)}
                        </td>
                        <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#B42318] dark:text-[#FCA5A5]">
                          {toBengaliDigits(a)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClass(rec.className);
                                setSelectedSection(rec.section);
                                setDate(rec.date);
                                setTab('daily');
                              }}
                              className="cursor-pointer rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                            >
                              সম্পাদনা
                            </button>
                            {isPrincipalView && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                className="cursor-pointer rounded-lg border border-[#FECACA] px-2.5 py-1 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                              >
                                মুছুন
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="উপস্থিতির রেকর্ড মুছে ফেলবেন?"
        subtitle={
          deleteTarget
            ? `${deleteTarget.date} · ${deleteTarget.className} শ্রেণি (শাখা ${deleteTarget.section})`
            : undefined
        }
        maxWidth="max-w-[440px]"
      >
        <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
          এই তারিখের সম্পূর্ণ উপস্থিতির তথ্য স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) deleteStudentAttendance(deleteTarget.id);
              setDeleteTarget(null);
            }}
            className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-bold text-white"
          >
            হ্যাঁ, মুছে ফেলুন
          </button>
        </div>
      </ModalShell>
    </div>
  );
}

/* ────────────────────── Principal Student Attendance Page ────────────────────── */

export function PrincipalStudentAttendancePage() {
  return (
    <StudentAttendanceWorkspace
      allowedScopes={null}
      isPrincipalView
      title="শিক্ষার্থী উপস্থিতি ব্যবস্থাপনা"
      subtitle="সকল শ্রেণি ও শাখার দৈনিক উপস্থিতি গ্রহণ, সম্পাদনা, মাসিক ও বার্ষিক শতকরা রিপোর্ট (শিক্ষক উপস্থিতি থেকে সম্পূর্ণ পৃথক)।"
    />
  );
}

/* ────────────────────── Teacher Student Attendance Page (Class Teacher ONLY) ────────────────────── */

export function TeacherStudentAttendancePage() {
  const { profile } = useAuth();
  const { teachers, classes } = usePortal();

  const currentTeacher = useMemo(
    () =>
      teachers.find(
        (t) =>
          (profile?.uid && t.uid === profile.uid) ||
          (profile?.email && t.email.toLowerCase() === profile.email.toLowerCase()) ||
          (profile?.name && t.name.trim() === profile.name.trim())
      ) ?? null,
    [teachers, profile]
  );

  const scopes = useMemo(
    () => getClassTeacherSections(currentTeacher, classes),
    [currentTeacher, classes]
  );

  if (scopes.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="শ্রেণির উপস্থিতি (Class Teacher)"
          subtitle="শুধুমাত্র নির্ধারিত শ্রেণি শিক্ষক (Class Teacher) তার নিজ শ্রেণি ও শাখার শিক্ষার্থীদের উপস্থিতি গ্রহণ ও সম্পাদনা করতে পারবেন।"
        />
        <div className="rounded-[20px] border border-[#FDE68A] bg-[#FFFBEB] p-8 text-center dark:border-[#78531A] dark:bg-[#33240B]">
          <Lock className="mx-auto h-10 w-10 text-[#B45309] dark:text-[#FCD34D]" />
          <h2 className="mt-3 font-display text-[19px] font-bold text-[#78350F]">
            এই মডিউলে আপনার প্রবেশাধিকার নেই
          </h2>
          <p className="mx-auto mt-1.5 max-w-[500px] text-[13.5px] text-[#92400E] dark:text-[#FCD34D]">
            আপনাকে বর্তমানে কোনো শ্রেণি ও শাখার <strong>Class Teacher (শ্রেণি শিক্ষক)</strong> হিসেবে দায়িত্ব দেওয়া হয়নি। অধ্যক্ষ আপনাকে কোনো শাখার শ্রেণি শিক্ষক হিসেবে নিযুক্ত করলে আপনি এখান থেকে দৈনিক উপস্থিতি নিতে পারবেন।
          </p>
        </div>
      </div>
    );
  }

  return (
    <StudentAttendanceWorkspace
      allowedScopes={scopes}
      isPrincipalView={false}
      title="আমার শ্রেণির উপস্থিতি (Class Teacher)"
      subtitle={`দায়িত্বপ্রাপ্ত শ্রেণি ও শাখা: ${scopes.map((s) => `${s.className} (${s.section})`).join(', ')} — শুধুমাত্র নির্ধারিত শাখার উপস্থিতি গ্রহণ ও রিপোর্ট দেখুন।`}
    />
  );
}

/* ────────────────────── Principal Teacher Attendance Page ────────────────────── */

export function PrincipalTeacherAttendancePage() {
  const { profile } = useAuth();
  const {
    teachers,
    teacherAttendance,
    saveTeacherAttendance,
    deleteTeacherAttendance,
    selectedAcademicYear,
  } = usePortal();

  const [tab, setTab] = useState<'daily' | 'monthly' | 'annual' | 'history'>('daily');
  const [date, setDate] = useState(todayIso());
  const [reportMonth, setReportMonth] = useState(() => Number(todayIso().slice(5, 7)));
  const [reportYear, setReportYear] = useState(() => todayIso().slice(0, 4));
  const [toast, setToast] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TeacherAttendanceRecord | null>(null);

  const activeTeachers = useMemo(() => teachers, [teachers]);

  const existingRecord = useMemo(
    () => teacherAttendance.find((r) => r.date === date) ?? null,
    [teacherAttendance, date]
  );

  const [draftKey, setDraftKey] = useState('');
  const currentKey = `${date}::${existingRecord?.updatedAt || ''}`;
  const [draftMap, setDraftMap] = useState<Record<string, AttendanceStatus>>({});

  const activeMap = useMemo(() => {
    if (draftKey === currentKey) return draftMap;
    const seed: Record<string, AttendanceStatus> = {};
    for (const t of activeTeachers) {
      seed[t.teacherId] = existingRecord?.records?.[t.teacherId] ?? 'Present';
    }
    return seed;
  }, [draftKey, currentKey, draftMap, activeTeachers, existingRecord]);

  const updateOne = (teacherId: string, status: AttendanceStatus) => {
    setDraftKey(currentKey);
    setDraftMap({ ...activeMap, [teacherId]: status });
  };

  const markAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = {};
    for (const t of activeTeachers) next[t.teacherId] = status;
    setDraftKey(currentKey);
    setDraftMap(next);
  };

  const handleSave = () => {
    if (activeTeachers.length === 0) return;
    saveTeacherAttendance({
      id: existingRecord?.id || `tratt-${date}`,
      date,
      academicYear: selectedAcademicYear,
      records: activeMap,
      markedByName: profile?.name || profile?.email || 'অধ্যক্ষ',
      markedByUid: profile?.uid,
      updatedAt: new Date().toISOString(),
    });
    setToast(`${date} তারিখের শিক্ষক উপস্থিতি সংরক্ষিত হয়েছে।`);
    setTimeout(() => setToast(''), 3500);
  };

  const monthPrefix = `${reportYear}-${String(reportMonth).padStart(2, '0')}`;
  const sortedHistory = useMemo(
    () => [...teacherAttendance].sort((a, b) => b.date.localeCompare(a.date)),
    [teacherAttendance]
  );

  const exportCsv = () => {
    const isMonthly = tab === 'monthly';
    exportRowsToCsv(
      `teacher_attendance_${isMonthly ? monthPrefix : reportYear}.csv`,
      ['শিক্ষক ID', 'নাম', 'পদবি', 'মোট কার্যদিবস', 'উপস্থিত', 'অনুপস্থিত', 'বিলম্বে', 'ছুটি', 'উপস্থিতির হার'],
      activeTeachers.map((t) => {
        const s = summarizeTeacherAttendance(teacherAttendance, t.teacherId, {
          monthPrefix: isMonthly ? monthPrefix : undefined,
          yearPrefix: isMonthly ? undefined : reportYear,
        });
        return [
          t.teacherId,
          t.name,
          t.designation,
          s.totalDays,
          s.presentDays,
          s.absentDays,
          s.lateDays,
          s.leaveDays,
          `${s.percentage}%`,
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="শিক্ষক উপস্থিতি ব্যবস্থাপনা"
        subtitle="শুধুমাত্র অধ্যক্ষ সকল শিক্ষকের উপস্থিতি গ্রহণ ও সম্পাদনা করতে পারবেন (শিক্ষার্থীদের উপস্থিতি থেকে সম্পূর্ণ পৃথক)।"
        action={
          (tab === 'monthly' || tab === 'annual') && activeTeachers.length > 0 ? (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13px] font-semibold hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:hover:bg-[#1C382B]"
            >
              <Download className="h-4 w-4" />
              রিপোর্ট CSV
            </button>
          ) : undefined
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE5DF] pb-3 dark:border-[#233D30]">
        {[
          { id: 'daily', label: 'দৈনিক শিক্ষক উপস্থিতি' },
          { id: 'monthly', label: 'মাসিক রিপোর্ট' },
          { id: 'annual', label: 'বার্ষিক রিপোর্ট' },
          { id: 'history', label: `রেকর্ড ইতিহাস (${toBengaliDigits(sortedHistory.length)})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`cursor-pointer rounded-xl px-4 py-2 text-[13px] font-bold transition ${
              tab === item.id
                ? 'bg-[#064526] text-white'
                : 'border border-[#DCE5DF] bg-white text-[#4C5E56] hover:bg-[#F4FAF6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="flex flex-wrap items-end gap-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        {tab === 'daily' ? (
          <>
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">তারিখ</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
              />
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => markAll('Present')}
                className="cursor-pointer rounded-xl border border-[#C9E2D2] bg-[#EDF8F1] px-3 py-2 text-[12px] font-bold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
              >
                সবাই উপস্থিত
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#095530]"
              >
                <Save className="h-4 w-4" />
                {existingRecord ? 'হালনাগাদ করুন' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </>
        ) : (
          <>
            {tab === 'monthly' && (
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">মাস</label>
                <select
                  value={reportMonth}
                  onChange={(e) => setReportMonth(Number(e.target.value))}
                  className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
                >
                  {BENGALI_MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">বছর</label>
              <input
                type="text"
                value={reportYear}
                onChange={(e) => setReportYear(e.target.value)}
                className="w-24 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              />
            </div>
          </>
        )}
      </section>

      {tab === 'daily' && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          {existingRecord && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] bg-[#F4FAF6] px-4 py-2 text-[12px] text-[#3B5146] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2]">
              <span>
                সংরক্ষিত রেকর্ড · আপডেটকারী: <strong>{existingRecord.markedByName}</strong>
              </span>
              <button
                type="button"
                onClick={() => setDeleteTarget(existingRecord)}
                className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#B42318] hover:underline dark:text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                মুছুন
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">শিক্ষক</th>
                  <th className="px-3 py-2.5 font-semibold">পদবি ও বিভাগ</th>
                  <th className="px-4 py-2.5 text-right font-semibold">উপস্থিতির অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {activeTeachers.map((t) => {
                  const stStatus = activeMap[t.teacherId] ?? 'Present';
                  return (
                    <tr key={t.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <UserAvatarPhoto src={t.photoUrl} name={t.name} size="xs" />
                          <div>
                            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{t.name}</p>
                            <p className="font-latin text-[11px] text-[#64756D] dark:text-[#9CB4A7]">{t.teacherId}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">
                        <span className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{t.designation}</span>
                        <span className="block text-[11px]">{t.department}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-1.5">
                          {(['Present', 'Absent', 'Late', 'Leave'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => updateOne(t.teacherId, opt)}
                              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[12px] font-bold transition ${
                                stStatus === opt
                                  ? STATUS_META[opt].activeCls
                                  : 'border-[#DCE5DF] bg-white text-[#4C5E56] hover:bg-[#F4FAF6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
                              }`}
                            >
                              {STATUS_META[opt].label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(tab === 'monthly' || tab === 'annual') && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">শিক্ষক</th>
                  <th className="px-3 py-2.5 text-center font-semibold">মোট কার্যদিবস</th>
                  <th className="px-3 py-2.5 text-center font-semibold">উপস্থিত</th>
                  <th className="px-3 py-2.5 text-center font-semibold">অনুপস্থিত</th>
                  <th className="px-3 py-2.5 text-center font-semibold">বিলম্বে</th>
                  <th className="px-3 py-2.5 text-center font-semibold">ছুটি</th>
                  <th className="px-4 py-2.5 text-right font-semibold">উপস্থিতির হার</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {activeTeachers.map((t) => {
                  const s = summarizeTeacherAttendance(teacherAttendance, t.teacherId, {
                    monthPrefix: tab === 'monthly' ? monthPrefix : undefined,
                    yearPrefix: tab === 'annual' ? reportYear : undefined,
                  });
                  return (
                    <tr key={t.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <UserAvatarPhoto src={t.photoUrl} name={t.name} size="xs" />
                          <div>
                            <p className="font-bold">{t.name}</p>
                            <p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">{t.designation}</p>
                          </div>
                        </div>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-semibold">
                        {toBengaliDigits(s.totalDays)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#066B38] dark:text-[#6EE0A0]">
                        {toBengaliDigits(s.presentDays)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#B42318] dark:text-[#FCA5A5]">
                        {toBengaliDigits(s.absentDays)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-semibold text-[#9A630A]">
                        {toBengaliDigits(s.lateDays)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center text-[#075985] dark:text-[#7DD3FC]">
                        {toBengaliDigits(s.leaveDays)}
                      </td>
                      <td className="tabular-nums px-4 py-2.5 text-right font-extrabold text-[#064526] dark:text-[#8DF0B8]">
                        {toBengaliDigits(s.percentage)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'history' && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">তারিখ</th>
                  <th className="px-3 py-2.5 font-semibold">সংরক্ষণকারী</th>
                  <th className="px-3 py-2.5 text-center font-semibold">উপস্থিত</th>
                  <th className="px-3 py-2.5 text-center font-semibold">অনুপস্থিত</th>
                  <th className="px-4 py-2.5 text-right font-semibold">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {sortedHistory.map((rec) => {
                  const vals = Object.values(rec.records || {});
                  return (
                    <tr key={rec.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                      <td className="tabular-nums px-4 py-2.5 font-bold">{rec.date}</td>
                      <td className="px-3 py-2.5">{rec.markedByName}</td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#066B38] dark:text-[#6EE0A0]">
                        {toBengaliDigits(vals.filter((v) => v === 'Present' || v === 'Late').length)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#B42318] dark:text-[#FCA5A5]">
                        {toBengaliDigits(vals.filter((v) => v === 'Absent').length)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDate(rec.date);
                              setTab('daily');
                            }}
                            className="cursor-pointer rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]"
                          >
                            সম্পাদনা
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="cursor-pointer rounded-lg border border-[#FECACA] px-2.5 py-1 text-[12px] font-semibold text-[#B42318] dark:border-[#632925] dark:text-[#FCA5A5]"
                          >
                            মুছুন
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="শিক্ষক উপস্থিতির রেকর্ড মুছে ফেলবেন?"
        subtitle={deleteTarget?.date}
        maxWidth="max-w-[420px]"
      >
        <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">এই তারিখের উপস্থিতির তথ্য স্থায়ীভাবে মুছে যাবে।</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) deleteTeacherAttendance(deleteTarget.id);
              setDeleteTarget(null);
            }}
            className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-bold text-white"
          >
            হ্যাঁ, মুছে ফেলুন
          </button>
        </div>
      </ModalShell>
    </div>
  );
}

/* ────────────────────── Teacher Own Attendance Report (View Only) ────────────────────── */

export function TeacherMyAttendancePage() {
  const { profile } = useAuth();
  const { teachers, teacherAttendance } = usePortal();
  const [reportYear, setReportYear] = useState(() => todayIso().slice(0, 4));
  const [reportMonth, setReportMonth] = useState(() => Number(todayIso().slice(5, 7)));

  const currentTeacher = useMemo(
    () =>
      teachers.find(
        (t) =>
          (profile?.uid && t.uid === profile.uid) ||
          (profile?.email && t.email.toLowerCase() === profile.email.toLowerCase()) ||
          (profile?.name && t.name.trim() === profile.name.trim())
      ) ?? null,
    [teachers, profile]
  );

  if (!currentTeacher) {
    return (
      <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center dark:border-[#233D30] dark:bg-[#112019]">
        <UserCheck className="mx-auto h-10 w-10 text-[#9EB0A6]" />
        <p className="mt-2 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
          শিক্ষক প্রোফাইল পাওয়া যায়নি
        </p>
      </div>
    );
  }

  const monthPrefix = `${reportYear}-${String(reportMonth).padStart(2, '0')}`;
  const monthly = summarizeTeacherAttendance(teacherAttendance, currentTeacher.teacherId, {
    monthPrefix,
  });
  const annual = summarizeTeacherAttendance(teacherAttendance, currentTeacher.teacherId, {
    yearPrefix: reportYear,
  });

  const myDailyLogs = teacherAttendance
    .filter((r) => Boolean(r.records?.[currentTeacher.teacherId]))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-5">
      <PageHeader
        title="আমার উপস্থিতি রিপোর্ট"
        subtitle="এটি শুধুমাত্র দেখার জন্য (Read-only)। কোনো শিক্ষক নিজের বা অন্য শিক্ষকের উপস্থিতি পরিবর্তন করতে পারবেন না।"
        action={
          <div className="flex items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[12px] font-semibold text-[#52645C] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
            <CalendarCheck className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            <span>{currentTeacher.name}</span>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <select
          value={reportMonth}
          onChange={(e) => setReportMonth(Number(e.target.value))}
          className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
        >
          {BENGALI_MONTHS.map((m, idx) => (
            <option key={m} value={idx + 1}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={reportYear}
          onChange={(e) => setReportYear(e.target.value)}
          className="w-24 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`${getMonthLabelBn(reportMonth)} মোট কার্যদিবস`}
          value={toBengaliDigits(monthly.totalDays)}
          note={`বার্ষিক: ${toBengaliDigits(annual.totalDays)} দিন`}
        />
        <StatCard
          label="উপস্থিত দিন"
          value={toBengaliDigits(monthly.presentDays)}
          note={`বার্ষিক উপস্থিত: ${toBengaliDigits(annual.presentDays)}`}
          tone="green"
        />
        <StatCard
          label="অনুপস্থিত / ছুটি"
          value={`${toBengaliDigits(monthly.absentDays)} / ${toBengaliDigits(monthly.leaveDays)}`}
          note={`বার্ষিক অনুপস্থিত: ${toBengaliDigits(annual.absentDays)}`}
          tone="red"
        />
        <StatCard
          label="উপস্থিতির শতকরা হার"
          value={`${toBengaliDigits(monthly.percentage)}%`}
          note={`বার্ষিক হার: ${toBengaliDigits(annual.percentage)}%`}
          tone="green"
        />
      </div>

      <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <div className="border-b border-[#E6EEE9] bg-[#F6FAF7] px-4 py-2.5 text-[13px] font-bold text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]">
          দৈনিক উপস্থিতির তালিকা (Read-only)
        </div>
        {myDailyLogs.length === 0 ? (
          <div className="p-10 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            এখনো কোনো উপস্থিতির তথ্য রেকর্ড করা হয়নি।
          </div>
        ) : (
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#E6EEE9] bg-[#FCFDFC] text-[#52645C] dark:border-[#233D30] dark:bg-[#13251D] dark:text-[#9CB4A7]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">তারিখ</th>
                <th className="px-4 py-2.5 font-semibold">অবস্থা</th>
                <th className="px-4 py-2.5 text-right font-semibold">সংরক্ষণকারী</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {myDailyLogs.map((log) => {
                const st = log.records[currentTeacher.teacherId];
                return (
                  <tr key={log.id}>
                    <td className="tabular-nums px-4 py-2.5 font-semibold">{log.date}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-md px-2.5 py-0.5 text-[11.5px] font-bold ${STATUS_META[st]?.badgeCls}`}
                      >
                        {STATUS_META[st]?.label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#5B6C64] dark:text-[#9CB4A7]">{log.markedByName}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
