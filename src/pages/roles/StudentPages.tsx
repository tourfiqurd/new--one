import { CheckCircle2, FileText, Printer, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  MarksheetPreviewModal,
  ModalShell,
  NoticeBoardPanel,
  PageHeader,
  StatusBadge,
} from '../../components/portal/PortalUI';
import { UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  PublishedTemplateResultCardModal,
  PublishedTemplateResultCardSheet,
} from '../../components/portal/PublishedTemplateResultCard';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type { AssignmentRecord, ExamRecord, ResultTableTemplate } from '../../data/portalTypes';
import {
  calculateTranscriptGpa,
  formatBengaliGpa,
  toBengaliDigits,
} from '../../utils/academic';
import {
  computeStudentTemplateResultCard,
  computeTemplateMeritMap,
  withMeritOnCard,
  type StudentTemplateResultCard,
} from '../../utils/resultCardSubmission';
import {
  buildDetailedStudentMarks,
  examMatchesStudent,
} from '../../utils/resultPublish';
import { resolveActiveStudent } from '../../utils/rtdbHelpers';

function useCurrentStudent() {
  const { isAuthenticated, firebaseUser, profile } = useAuth();
  const { students } = usePortal();
  return useMemo(() => {
    if (!isAuthenticated) return students[0] ?? null;
    return resolveActiveStudent(students, {
      uid: firebaseUser?.uid,
      email: profile?.email,
      name: profile?.name,
    });
  }, [isAuthenticated, firebaseUser?.uid, profile?.email, profile?.name, students]);
}

function getOverallLetter(passed: boolean, gpa: number): string {
  if (!passed) return 'F';
  if (gpa >= 5) return 'A+';
  if (gpa >= 4) return 'A';
  if (gpa >= 3.5) return 'A-';
  if (gpa >= 3) return 'B';
  if (gpa >= 2) return 'C';
  return 'D';
}

export function StudentResultsPage() {
  const { profile } = useAuth();
  const { exams, markSheets, resultTables, settings, students, syncError } = usePortal();
  const me = useCurrentStudent();
  // Strictly show ONLY Published exams & Published Result Card Templates covering this student's class & section
  const publishedExams = useMemo(
    () =>
      exams.filter(
        (e) => e.resultStatus === 'Published' && (!me || examMatchesStudent(e, me))
      ),
    [exams, me]
  );
  const publishedTemplateCards = useMemo<
    Array<{ template: ResultTableTemplate; card: StudentTemplateResultCard }>
  >(() => {
    if (!me) return [];
    return resultTables
      .filter(
        (t) =>
          t.status === 'Published' &&
          t.className.trim() === me.className.trim() &&
          t.section.trim() === me.section.trim()
      )
      .map((template) => {
        const meritScope = template.calculationRules?.meritScope ?? 'section';
        const meritMap = computeTemplateMeritMap({
          template,
          students,
          markSheets,
        });
        const baseCard = computeStudentTemplateResultCard({
          template,
          student: me,
          markSheets,
        });
        return {
          template,
          card: withMeritOnCard(baseCard, me, meritMap, meritScope),
        };
      });
  }, [resultTables, me, students, markSheets]);

  const [previewExam, setPreviewExam] = useState<ExamRecord | null>(null);
  const [previewCard, setPreviewCard] = useState<StudentTemplateResultCard | null>(null);

  const getExamSubjects = (examId: string) => {
    if (!me) return [];
    return buildDetailedStudentMarks(me, examId, markSheets, settings.fourthBonusEnabled);
  };

  const latestCard = publishedTemplateCards[0]?.card ?? null;
  const latestExam = publishedExams[0] ?? null;
  const latestSubjects = latestExam ? getExamSubjects(latestExam.id) : [];
  const latestSummary = calculateTranscriptGpa(latestSubjects, settings.fourthBonusEnabled);
  const displayName = me?.name || profile?.name || 'শিক্ষার্থী';

  return (
    <div>
      <PageHeader
        title="আমার ফলাফল ও মার্কশিট"
        subtitle="শুধুমাত্র অধ্যক্ষ কর্তৃক প্রকাশিত ফলাফল ও অফিসিয়াল ডিজিটাল মার্কশিট এখানে প্রদর্শিত হয়।"
      />

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {syncError}
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex items-center gap-4">
          <UserAvatarPhoto
            src={me?.photoUrl || profile?.photoUrl}
            name={displayName}
            size="md"
            tone="mint"
          />
          <div>
            <p className="font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{displayName}</p>
            <p className="text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
              {me ? (
                <>
                  {me.className} · {me.section} · রোল {toBengaliDigits(me.roll)} ·{' '}
                  <span className="font-latin">{me.studentId}</span>
                </>
              ) : (
                profile?.email || 'শিক্ষার্থী অ্যাকাউন্ট'
              )}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">সর্বশেষ প্রকাশিত GPA</p>
          <p className="tabular-nums font-display text-[28px] font-extrabold text-[#064526] dark:text-[#8DF0B8]">
            {latestCard
              ? `${formatBengaliGpa(latestCard.finalGpa)} (${latestCard.finalGrade})`
              : latestExam && latestSubjects.length > 0
                ? `${formatBengaliGpa(latestSummary.finalGpa)} (${getOverallLetter(
                    latestSummary.passed,
                    latestSummary.finalGpa
                  )})`
                : '—'}
          </p>
        </div>
      </div>

      {/* Published Final Result Cards from Result Card Template Builder */}
      {me && publishedTemplateCards.length > 0 && (
        <div className="mb-6 space-y-4">
          {publishedTemplateCards.map(({ template, card }) => (
            <div key={template.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <p className="font-display text-[17px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                  চূড়ান্ত প্রকাশিত রেজাল্ট কার্ড
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewCard(card)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530]"
                >
                  <Printer className="h-4 w-4" />
                  রেজাল্ট কার্ড প্রিন্ট / PDF
                </button>
              </div>
              <PublishedTemplateResultCardSheet
                card={card}
                student={me}
                schoolName={settings.schoolName}
                schoolAddress={settings.address}
                schoolLogoUrl={settings.logoUrl}
              />
            </div>
          ))}
        </div>
      )}

      {publishedExams.length === 0 && publishedTemplateCards.length === 0 ? (
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center dark:border-[#233D30] dark:bg-[#112019]">
          <p className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            এখনো কোনো ফলাফল প্রকাশিত হয়নি
          </p>
          <p className="mt-1.5 text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            সকল বিষয়ের নম্বর এন্ট্রি শেষ করে অধ্যক্ষ ফলাফল প্রকাশ করলে এখানে আপনার মার্কশিট, মোট নম্বর, গ্রেড ও GPA দেখা যাবে।
          </p>
        </div>
      ) : publishedExams.length > 0 ? (
        <div className="space-y-4">
          {publishedExams.map((ex) => {
            const subjects = getExamSubjects(ex.id);
            const summary = calculateTranscriptGpa(subjects, settings.fourthBonusEnabled);
            const totalObtained = summary.rows.reduce((acc, r) => acc + r.obtained, 0);
            const totalFull = summary.rows.reduce((acc, r) => acc + r.total, 0);
            return (
              <div key={ex.id} className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {ex.name}
                      </h2>
                      <StatusBadge status={ex.resultStatus} />
                    </div>
                    <p className="mt-1 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                      প্রকাশের তারিখ: {ex.publishedAt ?? 'প্রকাশিত'} · শিক্ষাবর্ষ {ex.session}
                    </p>
                  </div>
                  {me && subjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewExam(ex)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
                    >
                      <Printer className="h-4 w-4" />
                      PDF ডাউনলোড / প্রিন্ট
                    </button>
                  )}
                </div>

                {subjects.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-[#F6FAF7] px-4 py-3 text-[13.5px] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                    এই পরীক্ষায় আপনার জন্য এখনো কোনো নম্বর সংরক্ষিত নেই।
                  </p>
                ) : (
                  <>
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#F2F8F4] p-4 sm:grid-cols-4 dark:bg-[#162920]">
                      <div>
                        <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">মোট প্রাপ্ত নম্বর</p>
                        <p className="tabular-nums font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          {toBengaliDigits(totalObtained)} / {toBengaliDigits(totalFull)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">চূড়ান্ত GPA</p>
                        <p className="tabular-nums font-display text-[19px] font-extrabold text-[#064526] dark:text-[#8DF0B8]">
                          {formatBengaliGpa(summary.finalGpa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">সামগ্রিক গ্রেড</p>
                        <p
                          className={`font-display text-[19px] font-extrabold ${
                            summary.passed ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {getOverallLetter(summary.passed, summary.finalGpa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">অবস্থা</p>
                        <p
                          className={`font-display text-[17px] font-bold ${
                            summary.passed ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {summary.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 overflow-x-auto rounded-xl border border-[#E6EEE9] dark:border-[#233D30]">
                      <table className="w-full min-w-[600px] text-left text-[13.5px]">
                        <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">বিষয়</th>
                            <th className="px-4 py-2.5 font-semibold">নম্বর বিভাজন</th>
                            <th className="px-4 py-2.5 font-semibold">প্রাপ্ত / পূর্ণমান</th>
                            <th className="px-4 py-2.5 font-semibold">পয়েন্ট</th>
                            <th className="px-4 py-2.5 text-right font-semibold">গ্রেড</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                          {summary.rows.map((row) => (
                            <tr key={row.id}>
                              <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                                {row.name}
                                {row.isFourthSubject && (
                                  <span className="ml-1.5 text-[11px] font-medium text-[#0B6B3A] dark:text-[#6EE0A0]">
                                    (৪র্থ)
                                  </span>
                                )}
                                {row.absent && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                                    অনুপস্থিত
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                                {row.componentBreakdown && row.componentBreakdown.length > 0
                                  ? row.componentBreakdown
                                      .map(
                                        (c) =>
                                          `${c.label}: ${toBengaliDigits(c.obtained)}/${toBengaliDigits(c.fullMarks)}`
                                      )
                                      .join(' · ')
                                  : '—'}
                              </td>
                              <td className="tabular-nums px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                                {toBengaliDigits(row.obtained)} / {toBengaliDigits(row.total)}
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">
                                {formatBengaliGpa(row.result.gpa)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-bold ${
                                  row.result.passed ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                                }`}
                              >
                                {row.displayGrade}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      {previewCard && me && (
        <PublishedTemplateResultCardModal
          card={previewCard}
          student={me}
          schoolName={settings.schoolName}
          schoolAddress={settings.address}
          schoolLogoUrl={settings.logoUrl}
          onClose={() => setPreviewCard(null)}
        />
      )}

      {previewExam && me && (
        <MarksheetPreviewModal
          open={Boolean(previewExam)}
          onClose={() => setPreviewExam(null)}
          student={me}
          exam={previewExam}
          subjects={getExamSubjects(previewExam.id)}
          schoolName={settings.schoolName}
          schoolLogoUrl={settings.logoUrl}
        />
      )}
    </div>
  );
}

export function StudentAssignmentsPage() {
  const { assignments, submitStudentAssignment, syncError } = usePortal();
  const me = useCurrentStudent();
  const myAssignments = me
    ? assignments.filter(
        (a) => a.status === 'Published' && a.className === me.className && a.section === me.section
      )
    : [];
  const [submitTarget, setSubmitTarget] = useState<AssignmentRecord | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [attachment, setAttachment] = useState('');
  const [toast, setToast] = useState('');

  return (
    <div>
      <PageHeader
        title="আমার অ্যাসাইনমেন্টসমূহ"
        subtitle="চলমান ও জমা দেওয়া অ্যাসাইনমেন্ট, শিক্ষকের মন্তব্য, নম্বর এবং নতুন উত্তর জমা দেওয়ার প্যানেল।"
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

      {myAssignments.length === 0 ? (
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14.5px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
          আপনার শ্রেণি ও শাখার জন্য এই মুহূর্তে কোনো প্রকাশিত অ্যাসাইনমেন্ট নেই।
        </div>
      ) : (
        <div className="space-y-4">
          {myAssignments.map((asg) => {
            const mine = me ? asg.submissions.find((s) => s.studentId === me.studentId) : undefined;
            return (
              <article key={asg.id} className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      {asg.subject} · {asg.teacherName}
                    </p>
                    <h2 className="mt-1 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {asg.title}
                    </h2>
                    <p className="mt-1.5 text-[14px] text-[#4E6057] dark:text-[#B9CEC2]">{asg.instructions}</p>
                  </div>
                  <StatusBadge status={mine?.status ?? 'Pending'} />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F4F1] pt-3 text-[13px]">
                  <div className="text-[#52645C] dark:text-[#9CB4A7]">
                    শেষ তারিখ: <strong>{asg.dueDate}</strong> · পূর্ণমান:{' '}
                    {toBengaliDigits(asg.maxMarks)}
                    {mine?.marks !== undefined && (
                      <span className="ml-3 font-bold text-[#064526] dark:text-[#8DF0B8]">
                        প্রাপ্ত নম্বর: {toBengaliDigits(mine.marks)}/{toBengaliDigits(asg.maxMarks)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {asg.attachment && (
                      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#52645C] dark:text-[#9CB4A7]">
                        <FileText className="h-3.5 w-3.5" />
                        {asg.attachment}
                      </span>
                    )}
                    {me && (
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitTarget(asg);
                          setAnswerText(mine?.answerText ?? '');
                          setAttachment(mine?.attachment ?? '');
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {mine && mine.status !== 'Pending' ? 'পুনরায় জমা দিন' : 'জমা দিন'}
                      </button>
                    )}
                  </div>
                </div>

                {mine?.feedback && (
                  <p className="mt-3 rounded-xl bg-[#F2F8F4] px-3.5 py-2 text-[13px] text-[#064526] dark:bg-[#162920] dark:text-[#8DF0B8]">
                    <strong>শিক্ষকের মন্তব্য:</strong> {mine.feedback}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ModalShell
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title="অ্যাসাইনমেন্ট জমা দিন"
        subtitle={submitTarget?.title}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!submitTarget || !me || !answerText.trim()) return;
            submitStudentAssignment(
              submitTarget.id,
              me.studentId,
              answerText.trim(),
              attachment.trim()
            );
            setSubmitTarget(null);
            setToast('অ্যাসাইনমেন্ট সফলভাবে জমা হয়েছে।');
            setTimeout(() => setToast(''), 2800);
          }}
          className="space-y-4"
        >
          <div>
            <label className="text-[13px] font-semibold">উত্তর / নোট *</label>
            <textarea
              required
              rows={4}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="আপনার সমাধানের সংক্ষিপ্ত বিবরণ লিখুন..."
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] p-3 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div>
            <label className="text-[13px] font-semibold">সংযুক্ত ফাইলের নাম (PDF/ছবি)</label>
            <input
              value={attachment}
              onChange={(e) => setAttachment(e.target.value)}
              placeholder="solution_ch4.pdf"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSubmitTarget(null)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-semibold text-white"
            >
              Submit করুন
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

export function StudentNoticesPage() {
  const me = useCurrentStudent();
  return (
    <NoticeBoardPanel
      title="নোটিশ বোর্ড"
      subtitle="শিক্ষার্থীদের জন্য প্রকাশিত শ্রেণি, পরীক্ষা, প্রবেশপত্র ও ছুটির নোটিশ।"
      scope="all"
      canManage={false}
      authorName={me?.name || 'শিক্ষার্থী'}
      audienceFilter="শিক্ষার্থী"
    />
  );
}
