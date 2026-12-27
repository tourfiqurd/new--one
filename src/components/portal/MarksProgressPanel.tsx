import { CheckCircle2, Clock, RotateCcw, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  StudentRecord,
  TeacherRecord,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import {
  buildMarksOverviewEntries,
  summarizeTeacherProgress,
  type CompletionState,
} from '../../utils/marksOverview';

const STATE_BADGE: Record<CompletionState, { label: string; cls: string }> = {
  Complete: {
    label: 'সম্পন্ন',
    cls: 'border border-[#C2E3CD] bg-[#E1F3E7] text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]',
  },
  Partial: {
    label: 'আংশিক / বাকি',
    cls: 'border border-[#F6DF93] bg-[#FEF3C7] text-[#92400E] dark:border-[#78531A] dark:bg-[#3D2B0D] dark:text-[#FCD34D]',
  },
  NotStarted: {
    label: 'শুরু হয়নি',
    cls: 'border border-[#DCE5DF] bg-[#F2F5F3] text-[#4C5D55] dark:border-[#304A3D] dark:bg-[#1B2F25] dark:text-[#B9CEC2]',
  },
  Returned: {
    label: 'ফেরত পাঠানো',
    cls: 'border border-[#F5C2C0] bg-[#FEF3F2] text-[#B42318] dark:border-[#632925] dark:bg-[#461A17] dark:text-[#FCA5A5]',
  },
};

export interface MarksProgressPanelProps {
  title: string;
  subtitle: string;
  exams: ExamRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  markSheets: MarkSheetRecord[];
  /** Optional filter strictly scoping rows to a Class Teacher's assigned class/section pairs */
  scopePairs?: Array<{ className: string; section: string }>;
  emptyMessage?: string;
}

/**
 * Shared Marks Entry Progress Panel used identically on BOTH Principal Dashboard
 * and Class Teacher Dashboard so progress counts never diverge.
 */
export function MarksProgressPanel({
  title,
  subtitle,
  exams,
  classes,
  teachers,
  students,
  markSheets,
  scopePairs,
  emptyMessage = 'কোনো পরীক্ষা বা বিষয়ের নম্বর এন্ট্রি অগ্রগতি পাওয়া যায়নি।',
}: MarksProgressPanelProps) {
  const [selectedExamId, setSelectedExamId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'subjects' | 'teachers'>('subjects');

  const allEntries = useMemo(() => {
    const raw = buildMarksOverviewEntries({ exams, classes, teachers, students, markSheets });
    if (!scopePairs || scopePairs.length === 0) return raw;
    return raw.filter((e) =>
      scopePairs.some(
        (p) =>
          p.className.trim() === e.className.trim() &&
          (!p.section || !e.section || p.section.trim() === e.section.trim())
      )
    );
  }, [exams, classes, teachers, students, markSheets, scopePairs]);

  const filteredEntries = useMemo(
    () =>
      selectedExamId === 'all'
        ? allEntries
        : allEntries.filter((e) => e.examId === selectedExamId),
    [allEntries, selectedExamId]
  );

  const teacherProgress = useMemo(
    () => summarizeTeacherProgress(filteredEntries),
    [filteredEntries]
  );

  const stats = useMemo(() => {
    const total = filteredEntries.length;
    const completed = filteredEntries.filter((e) => e.completionState === 'Complete').length;
    const pending = total - completed;
    const totalStudents = filteredEntries.reduce((s, e) => s + e.totalStudents, 0);
    const enteredStudents = filteredEntries.reduce((s, e) => s + e.enteredCount, 0);
    const pct = totalStudents > 0 ? Math.round((enteredStudents / totalStudents) * 100) : 0;
    return { total, completed, pending, totalStudents, enteredStudents, pct };
  }, [filteredEntries]);

  return (
    <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
        <div>
          <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            {title}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="অগ্রগতি পরীক্ষা নির্বাচন"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12.5px] font-semibold dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#EAF4EE]"
          >
            <option value="all">সকল পরীক্ষা</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-[#DCE5DF] bg-[#F4FAF6] p-0.5 text-[12px] font-bold dark:border-[#2A493A] dark:bg-[#162920]">
            <button
              type="button"
              onClick={() => setViewMode('subjects')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 ${
                viewMode === 'subjects'
                  ? 'bg-[#064526] text-white dark:bg-[#118248]'
                  : 'text-[#4C5E56] dark:text-[#9CB4A7]'
              }`}
            >
              বিষয়ভিত্তিক
            </button>
            <button
              type="button"
              onClick={() => setViewMode('teachers')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 ${
                viewMode === 'teachers'
                  ? 'bg-[#064526] text-white dark:bg-[#118248]'
                  : 'text-[#4C5E56] dark:text-[#9CB4A7]'
              }`}
            >
              শিক্ষকভিত্তিক
            </button>
          </div>
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 gap-3 border-b border-[#EEF2EF] bg-[#F8FBF9] px-5 py-3 text-[12.5px] sm:grid-cols-4 dark:border-[#1E352A] dark:bg-[#0D1913]">
        <div>
          <span className="text-[#5B6C64] dark:text-[#9CB4A7]">মোট বিষয়/স্লট</span>
          <p className="tabular-nums font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE]">
            {toBengaliDigits(stats.total)} টি
          </p>
        </div>
        <div>
          <span className="inline-flex items-center gap-1 text-[#066B38] dark:text-[#6EE0A0]">
            <CheckCircle2 className="h-3.5 w-3.5" /> সম্পন্ন
          </span>
          <p className="tabular-nums font-extrabold text-[#066B38] dark:text-[#6EE0A0]">
            {toBengaliDigits(stats.completed)} টি
          </p>
        </div>
        <div>
          <span className="inline-flex items-center gap-1 text-[#9A630A] dark:text-[#FCD34D]">
            <Clock className="h-3.5 w-3.5" /> বাকি / অসম্পূর্ণ
          </span>
          <p className="tabular-nums font-extrabold text-[#9A630A] dark:text-[#FCD34D]">
            {toBengaliDigits(stats.pending)} টি
          </p>
        </div>
        <div>
          <span className="inline-flex items-center gap-1 text-[#5B6C64] dark:text-[#9CB4A7]">
            <Users className="h-3.5 w-3.5" /> মোট অগ্রগতি
          </span>
          <p className="tabular-nums font-extrabold text-[#064526] dark:text-[#8DF0B8]">
            {toBengaliDigits(stats.enteredStudents)}/{toBengaliDigits(stats.totalStudents)} ({toBengaliDigits(stats.pct)}%)
          </p>
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <p className="px-5 py-8 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
          {emptyMessage}
        </p>
      ) : viewMode === 'subjects' ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-[12.5px]">
            <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">পরীক্ষা</th>
                <th className="px-3 py-2.5 font-semibold">শ্রেণি ও শাখা</th>
                <th className="px-3 py-2.5 font-semibold">বিষয়</th>
                <th className="px-3 py-2.5 font-semibold">নির্ধারিত শিক্ষক</th>
                <th className="px-3 py-2.5 font-semibold">এন্ট্রি / বাকি</th>
                <th className="px-4 py-2.5 font-semibold">অবস্থা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {filteredEntries.map((entry) => {
                const badge = STATE_BADGE[entry.completionState];
                return (
                  <tr key={entry.key} className="hover:bg-[#F9FCFA] dark:hover:bg-[#162D22]">
                    <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {entry.examName}
                    </td>
                    <td className="px-3 py-2.5 text-[#3B4C44] dark:text-[#C5D8CD]">
                      {entry.className} {entry.section ? `· ${entry.section}` : ''}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {entry.subject}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={
                          entry.teacherAssigned
                            ? 'font-medium text-[#2E3E37] dark:text-[#D1E3D8]'
                            : 'font-semibold text-[#B42318] dark:text-[#FCA5A5]'
                        }
                      >
                        {entry.teacherName}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="w-[140px]">
                        <div className="flex justify-between text-[11.5px]">
                          <span className="tabular-nums font-bold text-[#064526] dark:text-[#8DF0B8]">
                            {toBengaliDigits(entry.enteredCount)}/{toBengaliDigits(entry.totalStudents)}
                          </span>
                          <span className="tabular-nums font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                            {entry.remainingCount > 0
                              ? `বাকি ${toBengaliDigits(entry.remainingCount)}`
                              : 'সম্পূর্ণ'}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#DCE5DF] dark:bg-[#244032]">
                          <div
                            className={`h-full rounded-full ${
                              entry.completionState === 'Complete'
                                ? 'bg-[#064526] dark:bg-[#34A86B]'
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
                    <td className="px-4 py-2.5">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[12.5px]">
            <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">শিক্ষক</th>
                <th className="px-3 py-2.5 text-center font-semibold">মোট বিষয়</th>
                <th className="px-3 py-2.5 text-center font-semibold">সম্পন্ন</th>
                <th className="px-3 py-2.5 text-center font-semibold">আংশিক</th>
                <th className="px-3 py-2.5 text-center font-semibold">শুরু হয়নি</th>
                <th className="px-3 py-2.5 text-center font-semibold">ফেরত</th>
                <th className="px-4 py-2.5 font-semibold">অবস্থা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {teacherProgress.map((tp) => {
                const pending = tp.totalSubjects - tp.completedSubjects;
                return (
                  <tr key={tp.teacherName} className="hover:bg-[#F9FCFA] dark:hover:bg-[#162D22]">
                    <td className="px-4 py-2.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {tp.teacherName}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-semibold">
                      {toBengaliDigits(tp.totalSubjects)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#066B38] dark:text-[#6EE0A0]">
                      {toBengaliDigits(tp.completedSubjects)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-semibold text-[#9A630A] dark:text-[#FCD34D]">
                      {toBengaliDigits(tp.partialSubjects)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center text-[#5B6C64] dark:text-[#9CB4A7]">
                      {toBengaliDigits(tp.notStartedSubjects)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                      {tp.returnedSubjects > 0 ? (
                        <span className="inline-flex items-center gap-0.5">
                          <RotateCcw className="h-3 w-3" />
                          {toBengaliDigits(tp.returnedSubjects)}
                        </span>
                      ) : (
                        '০'
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          pending === 0 ? STATE_BADGE.Complete.cls : STATE_BADGE.Partial.cls
                        }`}
                      >
                        {pending === 0 ? 'সকল নম্বর জমা' : `${toBengaliDigits(pending)} টি বাকি`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
