import { CheckCircle2, Download, Eye, FileSpreadsheet, Loader2, Lock, Printer, Users } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  SchoolSettings,
  StudentRecord,
  TeacherRecord,
} from '../../data/portalTypes';
import { calculateSubjectGrade, formatBengaliGpa, toBengaliDigits } from '../../utils/academic';
import { buildMarksOverviewEntries, evaluateMarkRow, getScoreValue } from '../../utils/marksOverview';
import { triggerTextDownload } from '../../utils/marksCsv';
import { exportSingleElementToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import { SchoolLogoImage } from './MediaAvatar';
import { ModalShell } from './PortalUI';

export interface ClassTeacherTabulationPanelProps {
  pairs: Array<{ className: string; section: string }>;
  exams: ExamRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  markSheets: MarkSheetRecord[];
  settings: Pick<SchoolSettings, 'schoolName' | 'address' | 'logoUrl' | 'academicYear'>;
}

/**
 * Class Teacher Pre-Publish Tabulation Sheet & Class Student Directory/Marks Viewer.
 * Strictly visible only on the Class Teacher Dashboard. Unpublished results remain
 * hidden from Students and Guardians.
 */
export function ClassTeacherTabulationPanel({
  pairs,
  exams,
  classes,
  teachers,
  students,
  markSheets,
  settings,
}: ClassTeacherTabulationPanelProps) {
  const [selectedPairIdx, setSelectedPairIdx] = useState(0);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const sheetRef = useRef<HTMLDivElement>(null);
  usePrintPageOrientation(previewOpen, 'landscape', 5);

  const activePair = pairs[selectedPairIdx] ?? pairs[0];

  const classStudents = useMemo(() => {
    if (!activePair) return [];
    return students
      .filter(
        (s) =>
          s.className.trim() === activePair.className.trim() &&
          (!activePair.section || s.section.trim() === activePair.section.trim()) &&
          s.status !== 'Transferred' &&
          s.status !== 'Withdrawn'
      )
      .sort((a, b) => a.roll - b.roll);
  }, [students, activePair]);

  const allEntries = useMemo(
    () => buildMarksOverviewEntries({ exams, classes, teachers, students, markSheets }),
    [exams, classes, teachers, students, markSheets]
  );

  // Per-exam completion status strictly for the active class/section
  const examSummaries = useMemo(() => {
    if (!activePair) return [];
    return exams
      .map((ex) => {
        const entries = allEntries.filter(
          (e) =>
            e.examId === ex.id &&
            e.className.trim() === activePair.className.trim() &&
            (!activePair.section || !e.section || e.section.trim() === activePair.section.trim())
        );
        const completeCount = entries.filter((e) => e.completionState === 'Complete').length;
        const pendingCount = entries.length - completeCount;
        const isReady = entries.length > 0 && pendingCount === 0;
        return { exam: ex, entries, completeCount, pendingCount, isReady };
      })
      .filter((item) => item.entries.length > 0);
  }, [exams, allEntries, activePair]);

  const activeSummary =
    examSummaries.find((s) => s.exam.id === selectedExamId) ?? examSummaries[0] ?? null;

  // Build unified tabulation matrix rows
  const tabulation = useMemo(() => {
    if (!activeSummary) return { subjects: [] as string[], rows: [] as Array<{
      student: StudentRecord;
      subjectScores: Record<string, { label: string; obtained: number; full: number; passed: boolean; absent: boolean }>;
      totalObtained: number;
      totalFull: number;
      gpa: number;
      grade: string;
      passed: boolean;
    }> };

    const entries = activeSummary.entries;
    const subjects = entries.map((e) => e.subject);

    const rows = classStudents.map((st) => {
      const subjectScores: Record<
        string,
        { label: string; obtained: number; full: number; passed: boolean; absent: boolean }
      > = {};
      let totalObtained = 0;
      let totalFull = 0;
      let allPassed = true;
      let gpaSum = 0;
      let gpaCount = 0;

      for (const entry of entries) {
        const sheetRow = entry.existingSheet?.rows.find((r) => r.studentId === st.studentId);
        totalFull += entry.fullMarks;
        if (!sheetRow) {
          subjectScores[entry.subject] = {
            label: '—',
            obtained: 0,
            full: entry.fullMarks,
            passed: false,
            absent: false,
          };
          allPassed = false;
          gpaCount += 1;
          continue;
        }
        const ev = evaluateMarkRow(
          sheetRow,
          entry.components,
          entry.fullMarks,
          entry.passMarks,
          entry.passingSystem
        );
        totalObtained += sheetRow.absent ? 0 : ev.total;
        if (sheetRow.absent || !ev.passed) allPassed = false;
        gpaSum += sheetRow.absent ? 0 : ev.grade.gpa;
        gpaCount += 1;
        subjectScores[entry.subject] = {
          label: sheetRow.absent ? 'অনুপ.' : toBengaliDigits(ev.total),
          obtained: sheetRow.absent ? 0 : ev.total,
          full: entry.fullMarks,
          passed: !sheetRow.absent && ev.passed,
          absent: sheetRow.absent,
        };
      }

      const avgGpa = !allPassed ? 0 : gpaCount > 0 ? Number((gpaSum / gpaCount).toFixed(2)) : 0;
      const overallPct = totalFull > 0 ? (totalObtained / totalFull) * 100 : 0;
      const gradeLetter = !allPassed ? 'F' : calculateSubjectGrade(overallPct, 100).letter;

      return {
        student: st,
        subjectScores,
        totalObtained,
        totalFull,
        gpa: avgGpa,
        grade: gradeLetter,
        passed: allPassed,
      };
    });

    return { subjects, rows };
  }, [activeSummary, classStudents]);

  if (!activePair) return null;

  const handleDownloadCsv = () => {
    if (!activeSummary) return;
    const headers = [
      'রোল',
      'Student ID',
      'শিক্ষার্থীর নাম',
      ...tabulation.subjects,
      'মোট প্রাপ্ত',
      'পূর্ণমান',
      'GPA',
      'গ্রেড',
      'অবস্থা',
    ];
    const escape = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.map(escape).join(','),
      ...tabulation.rows.map((r) =>
        [
          r.student.roll,
          r.student.studentId,
          r.student.name,
          ...tabulation.subjects.map((sub) =>
            r.subjectScores[sub]?.absent ? 'Absent' : r.subjectScores[sub]?.obtained ?? ''
          ),
          r.totalObtained,
          r.totalFull,
          r.gpa.toFixed(2),
          r.grade,
          r.passed ? 'Passed' : 'Failed',
        ]
          .map(escape)
          .join(',')
      ),
    ];
    const fileName = `Tabulation_${activePair.className}_${activePair.section || 'All'}_${activeSummary.exam.name}.csv`.replace(
      /\s+/g,
      '_'
    );
    triggerTextDownload(fileName, '\uFEFF' + lines.join('\r\n'));
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || !activeSummary) return;
    setPdfError('');
    setDownloadingPdf(true);
    try {
      await exportSingleElementToPdf(sheetRef.current, {
        filename: `Tabulation_${activePair.className}_${activePair.section || 'All'}_${activeSummary.exam.name}`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 6,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF তৈরি করা যায়নি।');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
        <div>
          <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            শ্রেণিশিক্ষক কন্ট্রোল ও প্রকাশ-পূর্ব ট্যাবুলেশন শিট
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            সকল বিষয়ের নম্বর সম্পূর্ণ হলে ফলাফল প্রকাশের আগেই ট্যাবুলেশন শিট ডাউনলোড ও প্রিন্ট করতে পারবেন (শিক্ষার্থীদের কাছে গোপন থাকবে)।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pairs.length > 1 && (
            <select
              value={selectedPairIdx}
              onChange={(e) => setSelectedPairIdx(Number(e.target.value))}
              className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12.5px] font-semibold dark:border-[#2A493A] dark:bg-[#162920]"
            >
              {pairs.map((p, idx) => (
                <option key={`${p.className}-${p.section}`} value={idx}>
                  {p.className} {p.section ? `· শাখা ${p.section}` : ''}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setRosterOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526]/40 bg-[#EDF8F1] px-3 py-1.5 text-[12.5px] font-bold text-[#064526] hover:bg-[#DCF2E4] dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8]"
          >
            <Users className="h-3.5 w-3.5" />
            শিক্ষার্থীদের তালিকা ({toBengaliDigits(classStudents.length)})
          </button>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {examSummaries.length === 0 ? (
          <p className="py-4 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            {activePair.className} {activePair.section ? `· শাখা ${activePair.section}` : ''}-এর জন্য এখনো কোনো পরীক্ষা নির্ধারিত হয়নি।
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {examSummaries.map((item) => {
              const isSelected = activeSummary?.exam.id === item.exam.id;
              return (
                <div
                  key={item.exam.id}
                  onClick={() => setSelectedExamId(item.exam.id)}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-[#064526] bg-[#EDF8F1]/60 dark:border-[#4EC98A] dark:bg-[#163626]/60'
                      : 'border-[#DCE5DF] bg-[#FCFEFD] hover:bg-[#F4FAF6] dark:border-[#244133] dark:bg-[#0D1A14]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {item.exam.name}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                        সম্পন্ন: {toBengaliDigits(item.completeCount)} / {toBengaliDigits(item.entries.length)} বিষয়
                        {item.exam.resultStatus !== 'Published' && (
                          <span className="ml-2 inline-flex items-center gap-1 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10.5px] font-bold text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]">
                            <Lock className="h-2.5 w-2.5" /> অপ্রকাশিত (শিক্ষার্থীদের কাছে গোপন)
                          </span>
                        )}
                      </p>
                    </div>
                    {item.isReady ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#E1F3E7] px-2.5 py-1 text-[11px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> ডাউনলোডের জন্য প্রস্তুত
                      </span>
                    ) : (
                      <span className="rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-bold text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]">
                        {toBengaliDigits(item.pendingCount)} টি বিষয় বাকি
                      </span>
                    )}
                  </div>

                  {item.isReady && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedExamId(item.exam.id);
                          setPreviewOpen(true);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#064526] px-3 py-1.5 text-[12px] font-bold text-white hover:bg-[#095530]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        ট্যাবুলেশন দেখুন / PDF / Print
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedExamId(item.exam.id);
                          handleDownloadCsv();
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#064526]/40 bg-white px-3 py-1.5 text-[12px] font-bold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#34855A] dark:bg-[#162920] dark:text-[#7CE0A8]"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        CSV ডাউনলোড
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Students Roster Modal */}
      <ModalShell
        open={rosterOpen}
        onClose={() => setRosterOpen(false)}
        title={`শিক্ষার্থীদের তালিকা — ${activePair.className} ${activePair.section ? `(${activePair.section})` : ''}`}
        subtitle={`মোট সক্রিয় শিক্ষার্থী: ${toBengaliDigits(classStudents.length)} জন`}
        maxWidth="max-w-[780px]"
      >
        {classStudents.length === 0 ? (
          <p className="py-8 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            এই শ্রেণি ও শাখায় এখনো কোনো শিক্ষার্থী নেই।
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#DCE5DF] dark:border-[#244133]">
            <table className="w-full min-w-[600px] text-left text-[12.5px]">
              <thead className="bg-[#F4FAF6] text-[#064526] dark:bg-[#162920] dark:text-[#8DF0B8]">
                <tr>
                  <th className="px-3 py-2 font-bold">রোল</th>
                  <th className="px-3 py-2 font-bold">Student ID</th>
                  <th className="px-3 py-2 font-bold">নাম</th>
                  <th className="px-3 py-2 font-bold">অভিভাবকের ফোন</th>
                  <th className="px-3 py-2 font-bold">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {classStudents.map((st) => (
                  <tr key={st.id}>
                    <td className="tabular-nums px-3 py-2 font-bold">{toBengaliDigits(st.roll)}</td>
                    <td className="font-latin px-3 py-2">{st.studentId}</td>
                    <td className="px-3 py-2 font-semibold">{st.name}</td>
                    <td className="font-latin px-3 py-2">{st.guardianPhone || '—'}</td>
                    <td className="px-3 py-2">{st.status || 'Active'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ModalShell>

      {/* Pre-Publish Tabulation Print & PDF Modal */}
      {previewOpen &&
        activeSummary &&
        createPortal(
          <div
            className="print-modal-portal fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/65 p-4 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
            role="dialog"
            aria-modal="true"
            aria-label="প্রকাশ-পূর্ব ট্যাবুলেশন শিট"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewOpen(false);
            }}
          >
            <div className="flex max-h-[94vh] w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border border-[#DCE5DF] bg-white shadow-2xl dark:border-[#243E31] dark:bg-[#112019] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-3 dark:border-[#233D30] print:hidden">
                <div>
                  <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    ট্যাবুলেশন শিট — {activeSummary.exam.name}
                  </h3>
                  <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    {activePair.className} {activePair.section ? `· শাখা ${activePair.section}` : ''} —{' '}
                    {activeSummary.exam.resultStatus !== 'Published'
                      ? 'প্রকাশ-পূর্ব যাচাইয়ের জন্য (শিক্ষার্থীদের কাছে এখনো গোপন)'
                      : 'প্রকাশিত ফলাফল'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] px-3 py-1.5 text-[12.5px] font-bold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#EAF4EE]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                  </button>
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => void handleDownloadPdf()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526] bg-[#EDF8F1] px-3.5 py-1.5 text-[12.5px] font-bold text-[#064526] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8]"
                  >
                    {downloadingPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    {downloadingPdf ? 'PDF হচ্ছে...' : 'PDF (Landscape)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerPrintWithOrientation('landscape', 5)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-1.5 text-[12.5px] font-bold text-white"
                  >
                    <Printer className="h-3.5 w-3.5" /> প্রিন্ট
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(false)}
                    className="cursor-pointer rounded-xl border border-[#DCE5DF] px-3 py-1.5 text-[12.5px] font-semibold dark:border-[#2A493A]"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>

              {pdfError && (
                <p className="mx-5 mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] print:hidden">
                  {pdfError}
                </p>
              )}

              <div className="overflow-auto bg-[#F1F6F3] p-4 dark:bg-[#0B1510] print:overflow-visible print:bg-white print:p-0">
                <div
                  ref={sheetRef}
                  className="print-landscape mx-auto w-full min-w-[820px] rounded-xl border-2 border-[#064526] bg-white p-5 text-[#0E1B2A] dark:border-[#34855A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] print:min-w-0 print:rounded-none print:border-[2px] print:border-[#064526] print:bg-white print:text-[#0E1B2A]"
                  style={{ printColorAdjust: 'exact' }}
                >
                  <div className="mb-3 flex items-center justify-between border-b-2 border-[#064526] pb-3 print:border-[#064526]">
                    <div className="flex items-center gap-3">
                      <SchoolLogoImage src={settings.logoUrl} schoolName={settings.schoolName} size="md" />
                      <div>
                        <h3 className="font-display text-[20px] font-extrabold text-[#064526] dark:text-[#8DF0B8] print:text-[#064526]">
                          {settings.schoolName}
                        </h3>
                        <p className="text-[12px] font-semibold text-[#3B5146] dark:text-[#9CB4A7] print:text-[#3B5146]">
                          ট্যাবুলেশন শিট · {activeSummary.exam.name} · {activePair.className}{' '}
                          {activePair.section ? `(শাখা ${activePair.section})` : ''} · শিক্ষাবর্ষ{' '}
                          {settings.academicYear}
                        </p>
                      </div>
                    </div>
                    {activeSummary.exam.resultStatus !== 'Published' && (
                      <span className="rounded-lg border border-[#B45309]/40 bg-[#FEF3C7] px-2.5 py-1 text-[10.5px] font-extrabold text-[#92400E] print:border-[#B45309]/40 print:bg-[#FEF3C7] print:text-[#92400E]">
                        প্রকাশ-পূর্ব কপি (অফিস ব্যবহার)
                      </span>
                    )}
                  </div>

                  <table className="w-full border-collapse border border-[#7FA38D] text-[11px]">
                    <thead>
                      <tr className="bg-[#064526] text-white print:bg-[#064526]">
                        <th className="border border-[#064526] px-2 py-1.5 text-center">রোল</th>
                        <th className="border border-[#064526] px-2 py-1.5 text-left">শিক্ষার্থী</th>
                        {tabulation.subjects.map((sub) => (
                          <th key={sub} className="border border-[#064526] px-1.5 py-1.5 text-center">
                            {sub}
                          </th>
                        ))}
                        <th className="border border-[#064526] px-2 py-1.5 text-center">মোট</th>
                        <th className="border border-[#064526] px-2 py-1.5 text-center">GPA</th>
                        <th className="border border-[#064526] px-2 py-1.5 text-center">গ্রেড</th>
                        <th className="border border-[#064526] px-2 py-1.5 text-center">অবস্থা</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tabulation.rows.map((r, idx) => (
                        <tr
                          key={r.student.id}
                          className={
                            idx % 2 === 1
                              ? 'bg-[#F6FAF7] dark:bg-[#13291F] print:bg-[#F6FAF7]'
                              : 'bg-white dark:bg-[#0E1B15] print:bg-white'
                          }
                        >
                          <td className="tabular-nums border border-[#B8CEC0] px-2 py-1 text-center font-bold">
                            {toBengaliDigits(r.student.roll)}
                          </td>
                          <td className="border border-[#B8CEC0] px-2 py-1 font-semibold">
                            {r.student.name}
                          </td>
                          {tabulation.subjects.map((sub) => {
                            const sc = r.subjectScores[sub];
                            return (
                              <td
                                key={sub}
                                className={`tabular-nums border border-[#B8CEC0] px-1.5 py-1 text-center ${
                                  sc && !sc.passed
                                    ? 'font-bold text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]'
                                    : ''
                                }`}
                              >
                                {sc ? sc.label : '—'}
                              </td>
                            );
                          })}
                          <td className="tabular-nums border border-[#B8CEC0] px-2 py-1 text-center font-bold">
                            {toBengaliDigits(r.totalObtained)}
                          </td>
                          <td className="tabular-nums border border-[#B8CEC0] px-2 py-1 text-center font-bold">
                            {formatBengaliGpa(r.gpa)}
                          </td>
                          <td className="border border-[#B8CEC0] px-2 py-1 text-center font-extrabold">
                            {r.grade}
                          </td>
                          <td
                            className={`border border-[#B8CEC0] px-2 py-1 text-center font-bold ${
                              r.passed
                                ? 'text-[#066B38] dark:text-[#6EE0A0] print:text-[#066B38]'
                                : 'text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]'
                            }`}
                          >
                            {r.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="mt-6 flex items-end justify-between text-[11px] font-bold">
                    <div className="text-center">
                      <div className="mb-1 h-px w-32 bg-[#064526]/60" />
                      <span>শ্রেণি শিক্ষকের স্বাক্ষর</span>
                    </div>
                    <div className="text-center">
                      <div className="mb-1 h-px w-32 bg-[#064526]/60" />
                      <span>অধ্যক্ষের স্বাক্ষর ও সিল</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}

// Keep getScoreValue referenced? Avoid unused import warning if not needed.
void getScoreValue;
