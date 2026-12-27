import { Printer, Users } from 'lucide-react';
import { useState } from 'react';
import {
  MarksheetPreviewModal,
  NoticeBoardPanel,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/portal/PortalUI';
import {
  PublishedTemplateResultCardModal,
  PublishedTemplateResultCardSheet,
} from '../../components/portal/PublishedTemplateResultCard';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type { ExamRecord } from '../../data/portalTypes';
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

function useGuardianChildren() {
  const { students } = usePortal();
  const { isAuthenticated, profile } = useAuth();
  if (!isAuthenticated || !profile) return [];
  const normPhone = profile.phone?.replace(/[\s-]/g, '') ?? '';
  const normEmail = profile.email?.trim().toLowerCase() ?? '';
  return students.filter((s) => {
    const sPhone = s.guardianPhone?.replace(/[\s-]/g, '') ?? '';
    const sEmail = s.email?.trim().toLowerCase() ?? '';
    return (normPhone && sPhone && sPhone === normPhone) || (normEmail && sEmail && sEmail === normEmail);
  });
}

export function GuardianResultsPage() {
  const children = useGuardianChildren();
  const { exams, markSheets, resultTables, settings, students } = usePortal();
  const [childIndex, setChildIndex] = useState(0);
  const [previewExam, setPreviewExam] = useState<ExamRecord | null>(null);
  const [previewCard, setPreviewCard] = useState<StudentTemplateResultCard | null>(null);
  const child = children[childIndex] ?? children[0];
  const publishedExams = child
    ? exams.filter((e) => e.resultStatus === 'Published' && examMatchesStudent(e, child))
    : [];
  const publishedTemplateCards = child
    ? resultTables
        .filter(
          (t) =>
            t.status === 'Published' &&
            t.className.trim() === child.className.trim() &&
            t.section.trim() === child.section.trim()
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
            student: child,
            markSheets,
          });
          return {
            template,
            card: withMeritOnCard(baseCard, child, meritMap, meritScope),
          };
        })
    : [];

  const getExamSubjects = (examId: string) => {
    if (!child) return [];
    return buildDetailedStudentMarks(child, examId, markSheets, settings.fourthBonusEnabled);
  };

  const latestCard = publishedTemplateCards[0]?.card ?? null;
  const latestSubjects = publishedExams[0] ? getExamSubjects(publishedExams[0].id) : [];
  const summary = calculateTranscriptGpa(latestSubjects, settings.fourthBonusEnabled);

  if (!child) {
    return (
      <div>
        <PageHeader
          title="সন্তানের ফলাফল ও মার্কশিট"
          subtitle="একাধিক সন্তান থাকলে নিচ থেকে পরিবর্তন করে প্রকাশিত ফলাফল ও একাডেমিক অগ্রগতি দেখুন।"
        />
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14.5px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
          এই অভিভাবক অ্যাকাউন্টের সাথে এখনো কোনো শিক্ষার্থী সংযুক্ত নেই।
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="সন্তানের ফলাফল ও মার্কশিট"
        subtitle="একাধিক সন্তান থাকলে নিচ থেকে পরিবর্তন করে প্রকাশিত ফলাফল, উপস্থিতি ও একাডেমিক অগ্রগতি দেখুন।"
        action={
          children.length > 1 ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 dark:border-[#233D30] dark:bg-[#112019]">
              <Users className="h-4 w-4 text-[#0B6B3A] dark:text-[#6EE0A0]" />
              <select
                value={childIndex}
                onChange={(e) => setChildIndex(Number(e.target.value))}
                aria-label="সন্তান পরিবর্তন করুন"
                className="cursor-pointer bg-transparent text-[13.5px] font-bold text-[#064526] outline-none dark:text-[#8DF0B8]"
              >
                {children.map((c, idx) => (
                  <option key={c.id} value={idx}>
                    {c.name} ({c.className})
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="সন্তান"
          value={child.name.split(' ')[0]}
          note={`${child.className} · ${child.section} · রোল ${toBengaliDigits(child.roll)}`}
        />
        <StatCard
          label="সর্বশেষ প্রকাশিত GPA"
          value={
            latestCard
              ? formatBengaliGpa(latestCard.finalGpa)
              : publishedExams.length > 0 && latestSubjects.length > 0
                ? formatBengaliGpa(summary.finalGpa)
                : '—'
          }
          note={
            latestCard || publishedExams.length > 0
              ? 'প্রকাশিত ফলাফল'
              : 'এখনো প্রকাশিত হয়নি'
          }
          tone="green"
        />
        <StatCard
          label="মাসিক উপস্থিতি"
          value={`${toBengaliDigits(child.attendanceRate)}%`}
          note="নিয়মিত উপস্থিতি"
        />
      </div>

      {publishedTemplateCards.length > 0 && (
        <div className="mb-6 space-y-4">
          {publishedTemplateCards.map(({ template, card }) => (
            <div key={template.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <p className="font-display text-[17px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                  সন্তানের চূড়ান্ত প্রকাশিত রেজাল্ট কার্ড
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
                student={child}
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
            অধ্যক্ষ ফলাফল প্রকাশ করার পর এখানে সন্তানের নম্বর, গ্রেড, GPA ও মার্কশিট দেখা যাবে।
          </p>
        </div>
      ) : publishedExams.length > 0 ? (
        <>
          <div className="mb-6 rounded-[18px] border border-[#DCE5DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]">
            <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              প্রকাশিত ফলাফলের অগ্রগতি
            </h2>
            <div className="mt-4 space-y-3">
              {publishedExams.map((ex) => {
                const subs = getExamSubjects(ex.id);
                const exSum = calculateTranscriptGpa(subs, settings.fourthBonusEnabled);
                return (
                  <div key={ex.id} className="space-y-1">
                    <div className="flex justify-between text-[13px] font-semibold">
                      <span className="text-[#1B2B25] dark:text-[#D1E3D8]">{ex.name}</span>
                      <span className="tabular-nums text-[#064526] dark:text-[#8DF0B8]">
                        {subs.length > 0 ? `GPA ${formatBengaliGpa(exSum.finalGpa)}` : '—'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EDF5F0]">
                      <div
                        className="h-full rounded-full bg-[#064526]"
                        style={{ width: `${subs.length > 0 ? (exSum.finalGpa / 5) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            {publishedExams.map((ex) => {
              const subjects = getExamSubjects(ex.id);
              const exSummary = calculateTranscriptGpa(subjects, settings.fourthBonusEnabled);
              const totalObtained = exSummary.rows.reduce((acc, r) => acc + r.obtained, 0);
              const totalFull = exSummary.rows.reduce((acc, r) => acc + r.total, 0);
              return (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {ex.name}
                      </h3>
                      <StatusBadge status={ex.resultStatus} />
                    </div>
                    <p className="mt-1 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                      শিক্ষার্থী: {child.name} · প্রকাশ: {ex.publishedAt ?? 'প্রকাশিত'}
                      {subjects.length > 0
                        ? ` · মোট: ${toBengaliDigits(totalObtained)}/${toBengaliDigits(totalFull)} · GPA ${formatBengaliGpa(exSummary.finalGpa)}`
                        : ''}
                    </p>
                  </div>
                  {subjects.length > 0 && (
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
              );
            })}
          </div>
        </>
      ) : null}

      {previewCard && (
        <PublishedTemplateResultCardModal
          card={previewCard}
          student={child}
          schoolName={settings.schoolName}
          schoolAddress={settings.address}
          schoolLogoUrl={settings.logoUrl}
          onClose={() => setPreviewCard(null)}
        />
      )}

      {previewExam && (
        <MarksheetPreviewModal
          open={Boolean(previewExam)}
          onClose={() => setPreviewExam(null)}
          student={child}
          exam={previewExam}
          subjects={getExamSubjects(previewExam.id)}
          schoolName={settings.schoolName}
          schoolLogoUrl={settings.logoUrl}
        />
      )}
    </div>
  );
}

export function GuardianAssignmentsPage() {
  const children = useGuardianChildren();
  const { assignments } = usePortal();
  const [childIndex, setChildIndex] = useState(0);
  const child = children[childIndex] ?? children[0];
  const list = child
    ? assignments.filter(
        (a) => a.status === 'Published' && a.className === child.className && a.section === child.section
      )
    : [];

  return (
    <div>
      <PageHeader
        title="অ্যাসাইনমেন্ট ও হোমওয়ার্ক"
        subtitle="সন্তানের দেওয়া সকল অ্যাসাইনমেন্ট, জমার অবস্থা ও শিক্ষকের মন্তব্য পর্যবেক্ষণ করুন।"
        action={
          children.length > 1 ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 dark:border-[#233D30] dark:bg-[#112019]">
              <Users className="h-4 w-4 text-[#0B6B3A] dark:text-[#6EE0A0]" />
              <select
                value={childIndex}
                onChange={(e) => setChildIndex(Number(e.target.value))}
                className="cursor-pointer bg-transparent text-[13.5px] font-bold text-[#064526] outline-none dark:text-[#8DF0B8]"
              >
                {children.map((c, idx) => (
                  <option key={c.id} value={idx}>
                    {c.name} ({c.className})
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      <div className="space-y-4">
        {list.length === 0 ? (
          <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14.5px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
            এই মুহূর্তে কোনো অ্যাসাইনমেন্ট নেই।
          </div>
        ) : (
          list.map((asg) => {
            const sub = child ? asg.submissions.find((s) => s.studentId === child.studentId) : undefined;
            return (
              <article key={asg.id} className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      {asg.subject} · {asg.teacherName}
                    </p>
                    <h2 className="mt-1 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {asg.title}
                    </h2>
                    <p className="mt-1 text-[13.5px] text-[#52645C] dark:text-[#9CB4A7]">{asg.instructions}</p>
                  </div>
                  <StatusBadge status={sub?.status ?? 'Pending'} />
                </div>

                <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-[#F0F4F1] pt-3 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">
                  <span>
                    শেষ তারিখ: <strong>{asg.dueDate}</strong>
                  </span>
                  <span>
                    {sub?.submittedAt ? `জমা: ${sub.submittedAt}` : 'এখনো জমা দেয়নি'}
                    {sub?.marks !== undefined && (
                      <strong className="ml-3 text-[#064526] dark:text-[#8DF0B8]">
                        নম্বর: {toBengaliDigits(sub.marks)}/{toBengaliDigits(asg.maxMarks)}
                      </strong>
                    )}
                  </span>
                </div>

                {sub?.feedback && (
                  <p className="mt-3 rounded-xl bg-[#F2F8F4] px-3.5 py-2 text-[13px] text-[#064526] dark:bg-[#162920] dark:text-[#8DF0B8]">
                    <strong>শিক্ষকের মন্তব্য:</strong> {sub.feedback}
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

export function GuardianNoticesPage() {
  return (
    <NoticeBoardPanel
      title="নোটিশ বোর্ড"
      subtitle="অভিভাবকদের জন্য প্রকাশিত সভা, পরীক্ষা, প্রবেশপত্র ও ছুটির বিজ্ঞপ্তি।"
      scope="all"
      canManage={false}
      authorName="অভিভাবক"
      audienceFilter="অভিভাবক"
    />
  );
}
