import {
  ArrowLeft,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Plus,
  Printer,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClassTeacherTabulationPanel } from '../../components/portal/ClassTeacherTabulationPanel';
import { MarkSheetAttachmentsPanel } from '../../components/portal/MarkSheetAttachmentsPanel';
import { MarksProgressPanel } from '../../components/portal/MarksProgressPanel';
import { UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  MarksheetPreviewModal,
  ModalShell,
  NoticeBoardPanel,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type {
  AssignmentRecord,
  ExamRecord,
  MarkSheetAttachment,
  MarkSheetRecord,
  StudentMarkRow,
  StudentRecord,
} from '../../data/portalTypes';
import { formatBengaliGpa, toBengaliDigits } from '../../utils/academic';
import {
  evaluateMarkRow,
  getScoreValue,
  resolveMarkSheetComponents,
} from '../../utils/marksOverview';
import {
  buildDetailedStudentMarks,
  getPublishedTeacherResultGroups,
} from '../../utils/resultPublish';
import {
  getTeacherSlotsForExam,
  mergeStudentsIntoMarkRows,
  resolveActiveTeacher,
  type AssignedExamSlot,
} from '../../utils/rtdbHelpers';

function useCurrentTeacher() {
  const { isAuthenticated, firebaseUser, profile } = useAuth();
  const { teachers } = usePortal();
  return useMemo(() => {
    if (!isAuthenticated) return teachers[0] ?? null;
    return resolveActiveTeacher(teachers, {
      uid: firebaseUser?.uid,
      email: profile?.email,
      name: profile?.name,
    });
  }, [isAuthenticated, firebaseUser?.uid, profile?.email, profile?.name, teachers]);
}

export function TeacherOverviewPage() {
  const { profile } = useAuth();
  const {
    classes,
    teachers,
    markSheets,
    assignments,
    exams,
    students,
    notices,
    settings,
    selectedAcademicYear,
    academicSessions,
    setSelectedAcademicYear,
    syncError,
  } = usePortal();
  const me = useCurrentTeacher();
  const [selectedPubExamId, setSelectedPubExamId] = useState('');
  const [selectedPubSlotKey, setSelectedPubSlotKey] = useState('');
  const [previewTarget, setPreviewTarget] = useState<{
    exam: ExamRecord;
    student: StudentRecord;
  } | null>(null);

  const myName = me?.name || profile?.name || 'শিক্ষক';
  const myAssignmentsList = me?.assignments ?? [];

  const uniqueClasses = Array.from(new Set(myAssignmentsList.map((a) => a.className)));
  const myClassTeacherPairs = useMemo(() => {
    const seen = new Set<string>();
    const pairs: Array<{ className: string; section: string }> = [];
    for (const a of myAssignmentsList) {
      if (!a.isClassTeacher) continue;
      const key = `${a.className.trim()}__${(a.section || '').trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ className: a.className, section: a.section || '' });
    }
    return pairs;
  }, [myAssignmentsList]);
  const myClassTeacherLabel = myAssignmentsList.find((a) => a.isClassTeacher);

  const myDraftCount = markSheets.filter(
    (m) =>
      ((me?.uid && m.teacherUid === me.uid) || m.teacherName === myName) &&
      m.status === 'Draft'
  ).length;
  const mySubmittedCount = markSheets.filter(
    (m) =>
      ((me?.uid && m.teacherUid === me.uid) || m.teacherName === myName) &&
      m.status !== 'Draft'
  ).length;
  const myCreatedAssignments = assignments.filter(
    (a) => (me?.uid && a.teacherUid === me.uid) || a.teacherName === myName
  );

  // Strictly show ONLY Published exams scoped to this teacher's assigned classes/sections/subjects
  const publishedGroups = useMemo(
    () => getPublishedTeacherResultGroups(exams, me, markSheets),
    [exams, me, markSheets]
  );

  const activePubGroup =
    publishedGroups.find((g) => g.exam.id === selectedPubExamId) ?? publishedGroups[0];
  const activePubSlot =
    activePubGroup?.slots.find((s) => s.key === selectedPubSlotKey) ?? activePubGroup?.slots[0];
  const activePubSheet = activePubSlot?.existingSheet;
  const activePubComponents = useMemo(
    () =>
      activePubSheet
        ? resolveMarkSheetComponents({
            components: activePubSheet.components,
            writtenMax: activePubSheet.writtenMax,
            mcqMax: activePubSheet.mcqMax,
            practicalMax: activePubSheet.practicalMax,
            passMarks: activePubSheet.passMarks,
            passingSystem: activePubSheet.passingSystem,
          })
        : [],
    [activePubSheet]
  );

  return (
    <div>
      <PageHeader
        title="শিক্ষক ড্যাশবোর্ড (ক্লাস ও শাখা)"
        subtitle={`শিক্ষাবর্ষ ${selectedAcademicYear} · আপনার নির্ধারিত শ্রেণি, সকল পরীক্ষা, নম্বর এন্ট্রি ও অ্যাসাইনমেন্টের সামগ্রিক অবস্থা।`}
        action={
          academicSessions.length > 0 ? (
            <label className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12.5px] font-bold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]">
              <span className="text-[#5B6C64] dark:text-[#9CB4A7]">শিক্ষাবর্ষ:</span>
              <select
                aria-label="শিক্ষক ড্যাশবোর্ড শিক্ষাবর্ষ নির্বাচন"
                value={selectedAcademicYear}
                onChange={(e) => setSelectedAcademicYear(e.target.value)}
                className="bg-transparent font-bold text-[#064526] outline-none dark:text-[#7CE0A8]"
              >
                {academicSessions.map((sess) => (
                  <option key={sess.id} value={sess.year}>
                    {sess.year}
                  </option>
                ))}
              </select>
            </label>
          ) : undefined
        }
      />

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}

      {/* Profile banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex items-center gap-4">
          <UserAvatarPhoto
            src={me?.photoUrl || profile?.photoUrl}
            name={myName}
            size="md"
          />
          <div>
            <p className="font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{myName}</p>
            <p className="text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
              {me ? (
                <>
                  {me.designation} · {me.department} ·{' '}
                  <span className="font-latin">{me.teacherId}</span>
                </>
              ) : (
                profile?.email || 'শিক্ষক অ্যাকাউন্ট'
              )}
            </p>
          </div>
        </div>
        {myClassTeacherLabel && (
          <div className="flex flex-wrap gap-2 text-[12.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
            <span className="rounded-lg bg-[#E2F3E8] px-3 py-1.5">
              {myClassTeacherLabel.className} · {myClassTeacherLabel.section} (শ্রেণিশিক্ষক)
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="বরাদ্দকৃত শ্রেণি"
          value={toBengaliDigits(uniqueClasses.length)}
          note={uniqueClasses.length > 0 ? uniqueClasses.join(', ') : 'এখনো বণ্টন হয়নি'}
        />
        <StatCard
          label="বরাদ্দকৃত বিষয়"
          value={toBengaliDigits(myAssignmentsList.length)}
          note="সক্রিয় পাঠদান"
        />
        <StatCard
          label="খসড়া নম্বরপত্র"
          value={toBengaliDigits(myDraftCount)}
          note="জমা বাকি"
          tone="amber"
        />
        <StatCard
          label="তৈরি অ্যাসাইনমেন্ট"
          value={toBengaliDigits(myCreatedAssignments.length)}
          note={`${toBengaliDigits(mySubmittedCount)} নম্বরপত্র জমা`}
          tone="green"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
            <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              আমার নির্ধারিত ক্লাস ও বিষয়সমূহ
            </h2>
          </div>
          {myAssignmentsList.length === 0 ? (
            <div className="px-5 py-8 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              অধ্যক্ষ এখনো আপনার জন্য কোনো শ্রেণি বা বিষয় বণ্টন করেননি।
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {myAssignmentsList.map((a, idx) => (
                <div
                  key={`${a.className}-${a.section}-${a.subject}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <p className="text-[14.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{a.subject}</p>
                    <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      শ্রেণি: {a.className} · শাখা: {a.section}
                    </p>
                  </div>
                  <span className="rounded-lg bg-[#F2F8F4] px-3 py-1 text-[12px] font-bold text-[#064526] dark:bg-[#162920] dark:text-[#8DF0B8]">
                    {a.isClassTeacher ? 'শ্রেণিশিক্ষক' : 'বিষয় শিক্ষক'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
            <div className="flex items-center justify-between border-b border-[#E6EEE9] px-5 py-3.5 dark:border-[#233D30]">
              <h2 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                পরীক্ষাসমূহ (নম্বর এন্ট্রি)
              </h2>
              <Link
                to="/dashboard/teacher/marks"
                className="text-[12px] font-bold text-[#064526] hover:underline dark:text-[#8DF0B8]"
              >
                সব দেখুন
              </Link>
            </div>
            {exams.length === 0 ? (
              <div className="px-5 py-6 text-center text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                এখনো কোনো পরীক্ষা তৈরি হয়নি।
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {exams.slice(0, 5).map((ex) => {
                  const slotCount = getTeacherSlotsForExam(ex, me, markSheets).length;
                  return (
                    <Link
                      key={ex.id}
                      to={`/dashboard/teacher/marks?exam=${encodeURIComponent(ex.id)}`}
                      className="flex items-center justify-between gap-2 px-5 py-3 text-[13.5px] transition-colors hover:bg-[#F5FAF7]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{ex.name}</p>
                        <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                          {ex.className} · {ex.startDate} · বরাদ্দ: {toBengaliDigits(slotCount)}টি
                        </p>
                      </div>
                      <StatusBadge status={ex.resultStatus} />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
            <div className="border-b border-[#E6EEE9] px-5 py-3.5 dark:border-[#233D30]">
              <h2 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">সাম্প্রতিক নোটিশ</h2>
            </div>
            {notices.length === 0 ? (
              <div className="px-5 py-6 text-center text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                শিক্ষাবর্ষ {selectedAcademicYear}-এ কোনো নোটিশ প্রকাশিত হয়নি।
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {notices.slice(0, 3).map((n) => (
                  <div key={n.id} className="px-5 py-3 text-[13.5px]">
                    <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{n.title}</p>
                    <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">{n.publishedAt}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Class Teacher Shared Progress + Pre-Publish Tabulation Sheet */}
      {myClassTeacherPairs.length > 0 && (
        <div className="mt-6 space-y-6">
          <MarksProgressPanel
            title="শ্রেণিশিক্ষকের নম্বর এন্ট্রি অগ্রগতি (সকল বিষয়)"
            subtitle="আপনার দায়িত্বপ্রাপ্ত শ্রেণি ও শাখায় কোন শিক্ষক নম্বর জমা দিয়েছেন, কার বাকি — অধ্যক্ষের ড্যাশবোর্ডের সাথে একই লাইভ তথ্য।"
            exams={exams}
            classes={classes}
            teachers={teachers}
            students={students}
            markSheets={markSheets}
            scopePairs={myClassTeacherPairs}
          />
          <ClassTeacherTabulationPanel
            pairs={myClassTeacherPairs}
            exams={exams}
            classes={classes}
            teachers={teachers}
            students={students}
            markSheets={markSheets}
            settings={settings}
          />
        </div>
      )}

      {/* Strictly Published Final Results scoped to this teacher's assigned classes/sections/subjects */}
      <div className="mt-6 overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E2F3E8] text-[#064526] dark:text-[#8DF0B8]">
              <Award className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                প্রকাশিত ফলাফল ও মার্কশিট
              </h2>
              <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                শুধুমাত্র অধ্যক্ষ কর্তৃক প্রকাশিত পরীক্ষার আপনার নির্ধারিত শ্রেণি, শাখা ও বিষয়ের চূড়ান্ত ফলাফল।
              </p>
            </div>
          </div>

          {publishedGroups.length > 0 && activePubGroup && (
            <div className="flex flex-wrap gap-2">
              <select
                value={activePubGroup.exam.id}
                onChange={(e) => {
                  setSelectedPubExamId(e.target.value);
                  setSelectedPubSlotKey('');
                }}
                aria-label="প্রকাশিত পরীক্ষা নির্বাচন করুন"
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              >
                {publishedGroups.map((g) => (
                  <option key={g.exam.id} value={g.exam.id}>
                    {g.exam.name}
                  </option>
                ))}
              </select>
              <select
                value={activePubSlot?.key ?? ''}
                onChange={(e) => setSelectedPubSlotKey(e.target.value)}
                aria-label="বিষয় ও শাখা নির্বাচন করুন"
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              >
                {activePubGroup.slots.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.subject} · {s.className} ({s.section})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {publishedGroups.length === 0 ? (
          <div className="px-5 py-9 text-center">
            <p className="text-[14.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              এখনো কোনো পরীক্ষার ফলাফল প্রকাশিত হয়নি
            </p>
            <p className="mt-1 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
              সকল শিক্ষকের নম্বর এন্ট্রি শেষে অধ্যক্ষ ফলাফল প্রকাশ করলে আপনার নির্ধারিত বিষয়ের চূড়ান্ত ফলাফল ও মার্কশিট এখানে প্রদর্শিত হবে।
            </p>
          </div>
        ) : activePubGroup && activePubSheet ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13.5px]">
              <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">রোল</th>
                  <th className="px-4 py-2.5 font-semibold">শিক্ষার্থী</th>
                  {activePubComponents.map((c) => (
                    <th key={c.key} className="px-4 py-2.5 font-semibold">
                      {c.label} ({toBengaliDigits(c.fullMarks)})
                    </th>
                  ))}
                  <th className="px-4 py-2.5 font-semibold">মোট</th>
                  <th className="px-4 py-2.5 font-semibold">গ্রেড / GPA</th>
                  <th className="px-4 py-2.5 text-right font-semibold">মার্কশিট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {activePubSheet.rows
                  .slice()
                  .sort((a, b) => a.roll - b.roll)
                  .map((row) => {
                    const ev = evaluateMarkRow(
                      row,
                      activePubComponents,
                      activePubSheet.fullMarks,
                      activePubSheet.passMarks,
                      activePubSheet.passingSystem
                    );
                    const matchedStudent = students.find((s) => s.studentId === row.studentId);
                    return (
                      <tr key={row.studentId} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                        <td className="tabular-nums px-4 py-2.5 font-semibold">
                          {toBengaliDigits(row.roll)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          {row.studentName}
                          {row.absent && (
                            <span className="ml-1.5 text-[11px] font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                              (অনুপস্থিত)
                            </span>
                          )}
                        </td>
                        {activePubComponents.map((c) => (
                          <td key={c.key} className="tabular-nums px-4 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">
                            {row.absent ? '—' : toBengaliDigits(getScoreValue(row, c.key))}
                          </td>
                        ))}
                        <td className="tabular-nums px-4 py-2.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          {toBengaliDigits(ev.total)} / {toBengaliDigits(activePubSheet.fullMarks)}
                        </td>
                        <td
                          className={`tabular-nums px-4 py-2.5 font-bold ${
                            ev.passed ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {ev.grade.letter} ({formatBengaliGpa(ev.grade.gpa)})
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {matchedStudent ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewTarget({
                                  exam: activePubGroup.exam,
                                  student: matchedStudent,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C9E8D4] bg-[#EDF8F1] px-3 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#DFF3E6] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              মার্কশিট
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#7D8C85]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {previewTarget && (
        <MarksheetPreviewModal
          open={Boolean(previewTarget)}
          onClose={() => setPreviewTarget(null)}
          student={previewTarget.student}
          exam={previewTarget.exam}
          subjects={buildDetailedStudentMarks(
            previewTarget.student,
            previewTarget.exam.id,
            markSheets,
            settings.fourthBonusEnabled
          )}
          schoolName={settings.schoolName}
          schoolLogoUrl={settings.logoUrl}
        />
      )}
    </div>
  );
}

export function TeacherAssignmentsPage() {
  const {
    assignments,
    classes,
    selectedAcademicYear,
    addAssignment,
    deleteAssignment,
    gradeSubmission,
    syncError,
  } = usePortal();
  const me = useCurrentTeacher();
  const { profile } = useAuth();
  const teacherName = me?.name || profile?.name || 'শিক্ষক';

  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<AssignmentRecord | null>(null);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [className, setClassName] = useState(
    me?.assignments[0]?.className || classes[0]?.name || ''
  );
  const [section, setSection] = useState(
    me?.assignments[0]?.section || classes[0]?.sections[0]?.name || 'ক'
  );
  const [subject, setSubject] = useState(me?.assignments[0]?.subject || '');
  const [dueDate, setDueDate] = useState(`০২ এপ্রিল ${selectedAcademicYear}`);
  const [maxMarks, setMaxMarks] = useState('20');
  const [status, setStatus] = useState<'Published' | 'Draft'>('Published');
  const [toast, setToast] = useState('');
  const [grading, setGrading] = useState<Record<string, { marks: string; feedback: string }>>({});

  const liveSelected = selected ? assignments.find((a) => a.id === selected.id) ?? selected : null;
  const availableClasses = classes.map((c) => c.name);
  const selectedClassObj = classes.find((c) => c.name === className);
  const availableSections =
    selectedClassObj && selectedClassObj.sections.length > 0
      ? selectedClassObj.sections.map((s) => s.name)
      : ['ক', 'খ', 'গ'];

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) return;
    addAssignment({
      title: title.trim(),
      instructions: instructions.trim() || 'নির্ধারিত সময়ের মধ্যে সমাধান জমা দাও।',
      className,
      section,
      subject: subject.trim(),
      teacherName,
      teacherUid: me?.uid,
      assignedAt: 'আজ',
      dueDate,
      maxMarks: Number(maxMarks) || 20,
      status,
    });
    setTitle('');
    setInstructions('');
    setShowCreate(false);
    notify('নতুন অ্যাসাইনমেন্ট তৈরি হয়েছে।');
  };

  return (
    <div>
      <PageHeader
        title="অ্যাসাইনমেন্ট ও হোমওয়ার্ক"
        subtitle="নতুন অ্যাসাইনমেন্ট তৈরি, প্রকাশ এবং শিক্ষার্থীদের জমা দেওয়া কাজ মূল্যায়ন ও মন্তব্য প্রদান।"
        action={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
          >
            <Plus className="h-4 w-4" />
            নতুন অ্যাসাইনমেন্ট
          </button>
        }
      />

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4" />
          {toast}
        </div>
      )}

      {assignments.length === 0 ? (
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14.5px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
          এখনো কোনো অ্যাসাইনমেন্ট তৈরি করা হয়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {assignments.map((asg) => {
            const submittedCount = asg.submissions.filter((s) => s.status !== 'Pending').length;
            return (
              <article key={asg.id} className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                    {asg.className} · {asg.section} · {asg.subject}
                  </p>
                  <StatusBadge status={asg.status} />
                </div>
                <h3 className="mt-1.5 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {asg.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] text-[#52645C] dark:text-[#9CB4A7]">{asg.instructions}</p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F4F1] pt-3 text-[12.5px]">
                  <span className="text-[#5B6C64] dark:text-[#9CB4A7]">
                    শেষ তারিখ: <strong>{asg.dueDate}</strong> · জমা:{' '}
                    {toBengaliDigits(submittedCount)}/{toBengaliDigits(asg.submissions.length)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(asg)}
                      className="cursor-pointer rounded-lg bg-[#064526] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#095530]"
                    >
                      Submission যাচাই
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAssignment(asg.id)}
                      aria-label="মুছে ফেলুন"
                      className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Assignment Modal */}
      <ModalShell open={showCreate} onClose={() => setShowCreate(false)} title="নতুন অ্যাসাইনমেন্ট তৈরি করুন">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="text-[13px] font-semibold">শিরোনাম *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="অধ্যায় ভিত্তিক অনুশীলনী"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div>
            <label className="text-[13px] font-semibold">বিস্তারিত নির্দেশনা</label>
            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-[12.5px] font-semibold">শ্রেণি</label>
              <select
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              >
                {availableClasses.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[12.5px] font-semibold">শাখা</label>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              >
                {availableSections.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[12.5px] font-semibold">বিষয় *</label>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="গণিত"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-[12.5px] font-semibold">শেষ তারিখ</label>
              <input
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="text-[12.5px] font-semibold">পূর্ণমান</label>
              <input
                type="number"
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="text-[12.5px] font-semibold">অবস্থা</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Published' | 'Draft')}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              >
                <option value="Published">Publish</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-semibold text-white"
            >
              তৈরি করুন
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Submissions Evaluation Modal */}
      <ModalShell
        open={Boolean(liveSelected)}
        onClose={() => setSelected(null)}
        title={liveSelected?.title ?? ''}
        subtitle={
          liveSelected
            ? `পূর্ণমান: ${toBengaliDigits(liveSelected.maxMarks)} · শিক্ষার্থীদের জমা যাচাই`
            : undefined
        }
        maxWidth="max-w-[700px]"
      >
        {liveSelected && (
          <div className="space-y-3">
            {liveSelected.submissions.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                এখনো কোনো শিক্ষার্থী এই অ্যাসাইনমেন্টে যুক্ত নেই।
              </p>
            ) : (
              liveSelected.submissions.map((sub) => {
                const key = `${liveSelected.id}-${sub.studentId}`;
                const edit = grading[key] ?? {
                  marks: sub.marks !== undefined ? String(sub.marks) : '',
                  feedback: sub.feedback ?? '',
                };
                return (
                  <div
                    key={sub.studentId}
                    className="rounded-xl border border-[#E4ECE7] bg-[#FCFDFC] p-4 dark:border-[#233D30] dark:bg-[#13251D]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          রোল {toBengaliDigits(sub.roll)} · {sub.studentName}
                        </p>
                        <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                          {sub.submittedAt ? `জমা: ${sub.submittedAt}` : 'এখনো জমা দেয়নি'}
                        </p>
                      </div>
                      <StatusBadge status={sub.status} />
                    </div>

                    {sub.answerText && (
                      <p className="mt-2 rounded-lg border border-[#EDF2EE] bg-white p-2.5 text-[13px] text-[#3B4C44] dark:bg-[#112019] dark:text-[#C5D8CD]">
                        {sub.answerText}
                        {sub.attachment && (
                          <span className="mt-1 block font-latin text-[11.5px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                            সংযুক্তি: {sub.attachment}
                          </span>
                        )}
                      </p>
                    )}

                    {sub.status !== 'Pending' && (
                      <div className="mt-3 flex flex-wrap items-end gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                            নম্বর
                          </label>
                          <input
                            type="number"
                            max={liveSelected.maxMarks}
                            value={edit.marks}
                            onChange={(e) =>
                              setGrading((p) => ({
                                ...p,
                                [key]: { ...edit, marks: e.target.value },
                              }))
                            }
                            className="mt-0.5 w-20 rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                          />
                        </div>
                        <div className="min-w-[180px] flex-1">
                          <label className="block text-[11px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                            Feedback
                          </label>
                          <input
                            value={edit.feedback}
                            onChange={(e) =>
                              setGrading((p) => ({
                                ...p,
                                [key]: { ...edit, feedback: e.target.value },
                              }))
                            }
                            placeholder="মন্তব্য লিখুন..."
                            className="mt-0.5 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            gradeSubmission(
                              liveSelected.id,
                              sub.studentId,
                              Number(edit.marks) || 0,
                              edit.feedback,
                              'Accepted'
                            );
                            notify(`${sub.studentName}-এর মূল্যায়ন সংরক্ষিত।`);
                          }}
                          className="cursor-pointer rounded-lg bg-[#064526] px-3 py-1.5 text-[12px] font-semibold text-white"
                        >
                          গ্রহণ করুন
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            gradeSubmission(
                              liveSelected.id,
                              sub.studentId,
                              Number(edit.marks) || 0,
                              edit.feedback || 'পুনরায় জমা দাও।',
                              'Rejected'
                            );
                            notify(`${sub.studentName}-কে সংশোধনের জন্য ফেরত পাঠানো হয়েছে।`);
                          }}
                          className="cursor-pointer rounded-lg border border-[#FECACA] px-3 py-1.5 text-[12px] font-semibold text-[#B42318] dark:border-[#632925] dark:text-[#FCA5A5]"
                        >
                          ফেরত দিন
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </ModalShell>
    </div>
  );
}

export function TeacherMarksEntryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    markSheets,
    exams,
    students,
    saveMarkSheetRecord,
    selectedAcademicYear,
    academicSessions,
    setSelectedAcademicYear,
    syncError,
  } = usePortal();
  const { profile, isAuthenticated } = useAuth();
  const me = useCurrentTeacher();

  const urlExamId = searchParams.get('exam') || '';
  const [selectedExamId, setSelectedExamId] = useState<string>(urlExamId);
  const [selectedSlotKey, setSelectedSlotKey] = useState<string>('');
  const [draftRows, setDraftRows] = useState<StudentMarkRow[]>([]);
  const [draftAttachments, setDraftAttachments] = useState<MarkSheetAttachment[]>([]);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (urlExamId) setSelectedExamId(urlExamId);
  }, [urlExamId]);

  const activeExam: ExamRecord | null = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? null,
    [exams, selectedExamId]
  );

  // Strictly show only the signed-in teacher's assigned class/section/subject slots.
  const slotsForActiveExam: AssignedExamSlot[] = useMemo(() => {
    if (!activeExam) return [];
    return getTeacherSlotsForExam(activeExam, me, markSheets);
  }, [activeExam, me, markSheets]);

  const activeSlot = useMemo(
    () => slotsForActiveExam.find((s) => s.key === selectedSlotKey) ?? null,
    [slotsForActiveExam, selectedSlotKey]
  );

  // Hydrate mark entry rows whenever teacher selects a class + section + subject slot
  useEffect(() => {
    if (!activeSlot) {
      setDraftRows([]);
      setDraftAttachments([]);
      return;
    }
    const baseRows = activeSlot.existingSheet?.rows ?? [];
    setDraftRows(
      mergeStudentsIntoMarkRows(baseRows, students, activeSlot.className, activeSlot.section)
    );
    setDraftAttachments(activeSlot.existingSheet?.attachments ?? []);
  }, [activeSlot, students]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const handleSelectExam = (examId: string) => {
    setSelectedExamId(examId);
    setSelectedSlotKey('');
    setSearchParams({ exam: examId });
  };

  const actorName = me?.name || profile?.name || 'শিক্ষক';

  const persistSheet = (nextStatus: MarkSheetRecord['status'], note: string) => {
    if (!activeSlot) return;
    const sheetToSave: MarkSheetRecord = {
      id: activeSlot.sheetId,
      examId: activeSlot.examId,
      className: activeSlot.className,
      section: activeSlot.section,
      subject: activeSlot.subject,
      teacherName: actorName,
      teacherUid: me?.uid,
      fullMarks: activeSlot.fullMarks,
      passMarks: activeSlot.passMarks,
      writtenMax: activeSlot.writtenMax,
      mcqMax: activeSlot.mcqMax,
      practicalMax: activeSlot.practicalMax,
      passingSystem: activeSlot.passingSystem,
      pattern: activeSlot.pattern,
      components: activeSlot.components,
      status: nextStatus,
      updatedAt: 'আজ',
      rows: draftRows,
      attachments: draftAttachments,
      history: activeSlot.existingSheet?.history ?? [],
    };
    saveMarkSheetRecord(sheetToSave, actorName, note);
    notify(
      nextStatus === 'Submitted'
        ? 'নম্বরপত্র অনুমোদনের জন্য অধ্যক্ষের কাছে পাঠানো হয়েছে।'
        : 'নম্বর ড্রাফট হিসেবে সংরক্ষিত হয়েছে।'
    );
  };

  // Determine active mark components for the selected slot
  const activeComponents = useMemo(() => {
    if (!activeSlot) return [];
    if (activeSlot.components && activeSlot.components.length > 0) {
      return activeSlot.components;
    }
    return [
      ...(activeSlot.writtenMax > 0
        ? [
            {
              key: 'written',
              label: 'লিখিত',
              fullMarks: activeSlot.writtenMax,
              passMarks: Math.round(activeSlot.writtenMax * 0.33),
              separatePass: activeSlot.passingSystem === 'separate',
            },
          ]
        : []),
      ...(activeSlot.mcqMax > 0
        ? [
            {
              key: 'mcq',
              label: 'MCQ',
              fullMarks: activeSlot.mcqMax,
              passMarks: Math.round(activeSlot.mcqMax * 0.33),
              separatePass: activeSlot.passingSystem === 'separate',
            },
          ]
        : []),
      ...(activeSlot.practicalMax > 0
        ? [
            {
              key: 'practical',
              label: 'ব্যবহারিক',
              fullMarks: activeSlot.practicalMax,
              passMarks: Math.round(activeSlot.practicalMax * 0.33),
              separatePass: activeSlot.passingSystem === 'separate',
            },
          ]
        : []),
    ];
  }, [activeSlot]);

  const getScoreValue = (row: StudentMarkRow, key: string): number => {
    if (key === 'written' || key === 'cq') return row.written;
    if (key === 'mcq') return row.mcq;
    if (key === 'practical') return row.practical;
    return row.customScores?.[key] ?? 0;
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
  };

  const toggleAbsent = (studentId: string, absent: boolean) => {
    setDraftRows((prev) =>
      prev.map((row) =>
        row.studentId === studentId
          ? { ...row, absent, written: 0, mcq: 0, practical: 0, customScores: {} }
          : row
      )
    );
  };

  const evaluateRow = (row: StudentMarkRow) => {
    if (!activeSlot) return { total: 0, passed: false, reason: '' };
    if (row.absent) return { total: 0, passed: false, reason: 'অনুপস্থিত' };
    const total = activeComponents.reduce((acc, c) => acc + getScoreValue(row, c.key), 0);
    const failedComp = activeComponents.find(
      (c) => c.separatePass && getScoreValue(row, c.key) < c.passMarks
    );
    if (activeSlot.passingSystem === 'combined') {
      return {
        total,
        passed: total >= activeSlot.passMarks,
        reason: total >= activeSlot.passMarks ? 'পাস' : 'মোট নম্বরে ফেল',
      };
    }
    if (failedComp) {
      return { total, passed: false, reason: `${failedComp.label}-এ ফেল` };
    }
    return {
      total,
      passed: total >= activeSlot.passMarks,
      reason: total >= activeSlot.passMarks ? 'পাস' : 'মোট নম্বরে ফেল',
    };
  };

  return (
    <div>
      <PageHeader
        title="নির্ধারিত বিষয়ের নম্বর এন্ট্রি"
        subtitle={`শিক্ষাবর্ষ ${selectedAcademicYear} · অধ্যক্ষ কর্তৃক তৈরি পরীক্ষাসমূহ নির্বাচন করে আপনার বরাদ্দকৃত শ্রেণি, শাখা ও বিষয়ের নম্বর জমা দিন।`}
        action={
          academicSessions.length > 0 ? (
            <label className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12.5px] font-bold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]">
              <span className="text-[#5B6C64] dark:text-[#9CB4A7]">শিক্ষাবর্ষ:</span>
              <select
                aria-label="নম্বর এন্ট্রি শিক্ষাবর্ষ নির্বাচন"
                value={selectedAcademicYear}
                onChange={(e) => {
                  setSelectedExamId('');
                  setSelectedSlotKey('');
                  setSearchParams({});
                  setSelectedAcademicYear(e.target.value);
                }}
                className="bg-transparent font-bold text-[#064526] outline-none dark:text-[#7CE0A8]"
              >
                {academicSessions.map((sess) => (
                  <option key={sess.id} value={sess.year}>
                    {sess.year}
                  </option>
                ))}
              </select>
            </label>
          ) : undefined
        }
      />

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Step 1: List all examinations created by the Principal */}
      {!activeExam && (
        <div>
          <h2 className="mb-3 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            সকল পরীক্ষা নির্বাচন করুন
          </h2>
          {exams.length === 0 ? (
            <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14.5px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
              অধ্যক্ষ এখনো কোনো পরীক্ষা তৈরি করেননি। পরীক্ষা তৈরি হলে এখানে দেখা যাবে।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {exams.map((ex) => {
                const assignedSlots = getTeacherSlotsForExam(ex, me, markSheets);
                const submittedSlots = assignedSlots.filter((s) => s.status !== 'Draft').length;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handleSelectExam(ex.id)}
                    className="flex cursor-pointer flex-col justify-between rounded-[18px] border border-[#DCE5DF] bg-white p-5 text-left transition-all hover:border-[#0B6B3A] hover:bg-[#F7FBF8] dark:border-[#233D30] dark:bg-[#112019]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E1F3E7] text-[#064526] dark:text-[#8DF0B8]">
                          <ClipboardList className="h-5 w-5" />
                        </span>
                        <StatusBadge status={ex.resultStatus} />
                      </div>
                      <h3 className="mt-3 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {ex.name}
                      </h3>
                      <p className="mt-1 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                        {ex.type} · শ্রেণি: {ex.className} · {ex.startDate}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#EEF2EF] pt-3 text-[12.5px] dark:border-[#1E352A]">
                      <span className="font-semibold text-[#064526] dark:text-[#8DF0B8]">
                        বরাদ্দকৃত বিষয়: {toBengaliDigits(assignedSlots.length)}টি
                      </span>
                      <span className="text-[#5B6C64] dark:text-[#9CB4A7]">
                        জমা: {toBengaliDigits(submittedSlots)}/{toBengaliDigits(assignedSlots.length)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Step 2: Show all assigned class, section & subject slots for the clicked exam */}
      {activeExam && !activeSlot && (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedExamId('');
                setSelectedSlotKey('');
                setSearchParams({});
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
            >
              <ArrowLeft className="h-4 w-4" />
              সকল পরীক্ষায় ফিরুন
            </button>
            <StatusBadge status={activeExam.resultStatus} />
          </div>

          <div className="mb-5 rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
            <h2 className="font-display text-[21px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{activeExam.name}</h2>
            <p className="mt-1 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
              {activeExam.type} · শিক্ষাবর্ষ {activeExam.session} · শুরু: {activeExam.startDate}
            </p>
          </div>

          <h3 className="mb-3 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            আপনার নির্ধারিত শ্রেণি, শাখা ও বিষয়সমূহ
          </h3>

          {slotsForActiveExam.length === 0 ? (
            <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
              এই পরীক্ষায় আপনার জন্য এখনো কোনো শ্রেণি, শাখা বা বিষয় বণ্টন করা হয়নি। অধ্যক্ষের সাথে যোগাযোগ করুন।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {slotsForActiveExam.map((slot) => {
                const studentCount = mergeStudentsIntoMarkRows(
                  slot.existingSheet?.rows ?? [],
                  students,
                  slot.className,
                  slot.section
                ).length;
                return (
                  <button
                    key={slot.key}
                    type="button"
                    onClick={() => setSelectedSlotKey(slot.key)}
                    className="flex cursor-pointer flex-col justify-between rounded-[18px] border border-[#DCE5DF] bg-white p-5 text-left transition-all hover:border-[#0B6B3A] hover:bg-[#F7FBF8] dark:border-[#233D30] dark:bg-[#112019]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F5ED] text-[#064526] dark:text-[#8DF0B8]">
                          <BookOpenCheck className="h-5 w-5" />
                        </span>
                        <StatusBadge status={slot.status} />
                      </div>
                      <h4 className="mt-3 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {slot.subject}
                      </h4>
                      <p className="mt-1 text-[13.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                        শ্রেণি: {slot.className} · শাখা: {slot.section}
                      </p>
                      <p className="mt-1 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                        পূর্ণমান: {toBengaliDigits(slot.fullMarks)} · পাস:{' '}
                        {toBengaliDigits(slot.passMarks)}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#EEF2EF] pt-3 text-[12.5px] text-[#52645C] dark:border-[#1E352A] dark:text-[#9CB4A7]">
                      <span>শিক্ষার্থী: {toBengaliDigits(studentCount)} জন</span>
                      <span className="font-bold text-[#064526] dark:text-[#8DF0B8]">নম্বর এন্ট্রি →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Step 3: Enter & Submit marks for selected class, section & subject */}
      {activeExam && activeSlot && (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSelectedSlotKey('')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
            >
              <ArrowLeft className="h-4 w-4" />
              অন্য বিষয় নির্বাচন করুন
            </button>
            <StatusBadge status={activeSlot.status} />
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
            <div>
              <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                {activeExam.name} — {activeSlot.subject}
              </h2>
              <p className="text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                শ্রেণি: {activeSlot.className} · শাখা: {activeSlot.section} · শিক্ষক: {actorName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-medium text-[#52645C] dark:text-[#9CB4A7]">
              <span className="rounded-lg bg-[#EDF8F1] px-2.5 py-1 font-semibold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                {activeSlot.passingSystem === 'combined'
                  ? 'সম্মিলিত পাস (Combined)'
                  : activeSlot.passingSystem === 'custom'
                    ? 'কাস্টম পাস নিয়ম'
                    : 'আলাদা পাস (Separate)'}
              </span>
              <span>
                পূর্ণমান: {toBengaliDigits(activeSlot.fullMarks)} · মোট পাস:{' '}
                {toBengaliDigits(activeSlot.passMarks)}
              </span>
            </div>
          </div>

          {activeSlot.existingSheet?.returnNote && (
            <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-3 text-[13.5px] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
              <strong>অধ্যক্ষের সংশোধন মন্তব্য:</strong> {activeSlot.existingSheet.returnNote}
            </div>
          )}

          <div className="mb-4">
            <MarkSheetAttachmentsPanel
              sheetLabel={`${activeSlot.className}_${activeSlot.section}_${activeSlot.subject}`}
              rows={draftRows}
              components={activeComponents}
              attachments={draftAttachments}
              uploaderName={actorName}
              onCsvImportRows={(nextRows, msg) => {
                setDraftRows(nextRows);
                notify(msg);
              }}
              onAttachmentsChange={(next) => setDraftAttachments(next)}
            />
          </div>

          <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
            <table className="w-full min-w-[740px] text-left text-[13.5px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-3 font-semibold">রোল ও নাম</th>
                  {activeComponents.map((comp) => (
                    <th key={comp.key} className="px-4 py-3 font-semibold">
                      {comp.label} ({toBengaliDigits(comp.fullMarks)})
                      {comp.separatePass && (
                        <span className="block text-[10.5px] font-normal text-[#0B6B3A] dark:text-[#6EE0A0]">
                          পাস: {toBengaliDigits(comp.passMarks)}
                        </span>
                      )}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-semibold">অনুপস্থিত</th>
                  <th className="px-4 py-3 text-right font-semibold">মোট ও ফলাফল</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {draftRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={activeComponents.length + 3}
                      className="px-4 py-10 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]"
                    >
                      এই শ্রেণি ও শাখায় এখনো কোনো শিক্ষার্থী ভর্তি করা হয়নি।
                    </td>
                  </tr>
                ) : (
                  draftRows.map((row) => {
                    const result = evaluateRow(row);
                    return (
                      <tr key={row.studentId}>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            {toBengaliDigits(row.roll)}. {row.studentName}
                          </p>
                          <p className="font-latin text-[11.5px] text-[#6E8077] dark:text-[#8FA89B]">{row.studentId}</p>
                        </td>
                        {activeComponents.map((comp) => (
                          <td key={comp.key} className="px-4 py-3">
                            <input
                              type="number"
                              disabled={row.absent}
                              min={0}
                              max={comp.fullMarks}
                              value={getScoreValue(row, comp.key)}
                              onChange={(e) =>
                                updateComponentScore(
                                  row.studentId,
                                  comp.key,
                                  comp.fullMarks,
                                  Number(e.target.value)
                                )
                              }
                              className="tabular-nums w-20 rounded-lg border border-[#D4DFD8] px-2.5 py-1.5 text-[13.5px] disabled:bg-[#F3F5F4] dark:border-[#2A493A]"
                            />
                          </td>
                        ))}
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={row.absent}
                            onChange={(e) => toggleAbsent(row.studentId, e.target.checked)}
                            className="h-4 w-4 accent-[#B42318]"
                          />
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right">
                          <p
                            className={`font-extrabold ${
                              result.passed ? 'text-[#064526] dark:text-[#8DF0B8]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {row.absent ? 'অনুপস্থিত' : toBengaliDigits(result.total)}
                          </p>
                          <p
                            className={`text-[11px] font-semibold ${
                              result.passed ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {result.reason}
                          </p>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              সর্বশেষ হালনাগাদ: {activeSlot.existingSheet?.updatedAt || 'নতুন'}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={draftRows.length === 0}
                onClick={() => persistSheet('Draft', 'ড্রাফট নম্বর সংরক্ষিত।')}
                className="cursor-pointer rounded-xl border border-[#CFDAD3] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] disabled:opacity-50 dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
              >
                Draft সংরক্ষণ করুন
              </button>
              <button
                type="button"
                disabled={draftRows.length === 0}
                onClick={() => persistSheet('Submitted', 'চূড়ান্ত অনুমোদনের জন্য Submit।')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#095530] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Final Submit করুন
              </button>
            </div>
          </div>

          {(activeSlot.existingSheet?.history?.length ?? 0) > 0 && (
            <div className="mt-6 rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
              <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                নম্বর পরিবর্তনের ইতিহাস
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                {activeSlot.existingSheet!.history.map((h, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap justify-between gap-2 border-b border-[#F2F5F3] pb-2 last:border-0 last:pb-0"
                  >
                    <span>
                      <strong>{h.by}</strong> — {h.note}
                    </span>
                    <span className="text-[12px] text-[#6E8077] dark:text-[#8FA89B]">{h.at}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function TeacherNoticesPage() {
  const me = useCurrentTeacher();
  return (
    <NoticeBoardPanel
      title="নোটিশ বোর্ড"
      subtitle="শিক্ষকদের জন্য প্রকাশিত প্রাতিষ্ঠানিক, পরীক্ষা ও একাডেমিক নোটিশসমূহ।"
      scope="all"
      canManage={false}
      authorName={me?.name || 'শিক্ষক'}
      audienceFilter="শিক্ষক"
    />
  );
}
