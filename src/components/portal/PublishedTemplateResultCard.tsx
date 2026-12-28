import { Download, Loader2, Printer, X } from 'lucide-react';
import { Fragment, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StudentRecord } from '../../data/portalTypes';
import { formatBengaliGpa, formatBengaliOrdinal, toBengaliDigits } from '../../utils/academic';
import type {
  ComputedComponentScore,
  ComputedSubjectEntry,
  StudentTemplateResultCard,
} from '../../utils/resultCardSubmission';
import { isRenderableImageSrc } from '../../utils/imageUpload';
import { exportSingleElementToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import { SchoolLogoImage } from './MediaAvatar';

function isMcqLabel(label: string): boolean {
  const lbl = label.toLowerCase();
  return lbl.includes('mcq') || lbl.includes('বহুনির্বাচনি') || lbl.includes('নৈর্ব্যক্তিক');
}

function isWrittenLabel(label: string): boolean {
  const lbl = label.toLowerCase();
  if (isMcqLabel(lbl)) return false;
  return (
    lbl.includes('লিখিত') ||
    lbl.includes('cq') ||
    lbl.includes('written') ||
    lbl.includes('তত্ত্বীয়')
  );
}

function isPracticalLabel(label: string): boolean {
  const lbl = label.toLowerCase();
  return lbl.includes('ব্যবহারিক') || lbl.includes('practical');
}

function findCompScore(
  breakdown: ComputedComponentScore[],
  matcher: (label: string) => boolean
): ComputedComponentScore | undefined {
  return breakdown.find((c) => matcher(c.label));
}

function getDynamicColumns(entries: ComputedSubjectEntry[]): {
  hasWritten: boolean;
  hasMcq: boolean;
  hasPractical: boolean;
  extraLabels: string[];
} {
  let hasWritten = false;
  let hasMcq = false;
  let hasPractical = false;
  const extras = new Set<string>();

  const inspect = (list: ComputedComponentScore[]) => {
    for (const c of list) {
      if (isMcqLabel(c.label)) {
        hasMcq = true;
      } else if (isWrittenLabel(c.label)) {
        hasWritten = true;
      } else if (isPracticalLabel(c.label)) {
        hasPractical = true;
      } else if (c.label.trim()) {
        extras.add(c.label.trim());
      }
    }
  };

  for (const e of entries) {
    if (e.type === 'group_subject') {
      for (const m of e.members ?? []) inspect(m.componentBreakdown);
    } else {
      inspect(e.componentBreakdown);
    }
  }
  return { hasWritten, hasMcq, hasPractical, extraLabels: Array.from(extras) };
}

function formatCellScore(c?: ComputedComponentScore): string {
  if (!c) return '—';
  return `${toBengaliDigits(c.obtained)}/${toBengaliDigits(c.fullMarks)}`;
}

function CornerOrnament({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const layout =
    position === 'tl'
      ? { cls: 'left-[2px] top-[2px]', outer: 'M1 22V1H22', inner: 'M5 17V5H17' }
      : position === 'tr'
        ? { cls: 'right-[2px] top-[2px]', outer: 'M27 22V1H6', inner: 'M23 17V5H11' }
        : position === 'bl'
          ? { cls: 'bottom-[2px] left-[2px]', outer: 'M1 6V27H22', inner: 'M5 11V23H17' }
          : { cls: 'bottom-[2px] right-[2px]', outer: 'M27 6V27H6', inner: 'M23 11V23H11' };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      className={`pointer-events-none absolute z-20 h-4 w-4 ${layout.cls}`}
      fill="none"
    >
      <path
        d={layout.outer}
        className="stroke-[#4B5563] dark:stroke-[#7A8F84] print:stroke-[#4B5563]"
        strokeWidth="1.2"
      />
      <path
        d={layout.inner}
        className="stroke-[#9CA3AF] dark:stroke-[#516359] print:stroke-[#9CA3AF]"
        strokeWidth="0.8"
      />
    </svg>
  );
}

export function PublishedTemplateResultCardSheet({
  card,
  student,
  schoolName,
  schoolAddress,
  schoolLogoUrl,
}: {
  card: StudentTemplateResultCard;
  student: StudentRecord;
  schoolName: string;
  schoolAddress?: string;
  schoolLogoUrl?: string;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [wmFailed, setWmFailed] = useState(false);
  const showStudentPhoto = isRenderableImageSrc(student.photoUrl) && !photoFailed;
  const showWatermark = isRenderableImageSrc(schoolLogoUrl) && !wmFailed;

  const gradeScale = card.rules.gradeScale ?? [];
  const multipleSections = card.examSections.length > 1;
  const compactRows = card.examSections.reduce((sum, s) => {
    const count = s.entries.reduce(
      (acc, e) => acc + (e.type === 'group_subject' ? Math.max(1, e.members?.length ?? 0) : 1),
      0
    );
    return sum + count;
  }, 0);
  const isDense = compactRows >= 10 || multipleSections;

  const meritScope: 'section' | 'class' =
    card.meritScope ?? card.rules.meritScope ?? 'section';
  const meritLabel =
    meritScope === 'class' ? 'মেধাক্রম (শ্রেণি)' : 'মেধাক্রম (শাখা)';
  const meritDisplay =
    card.passed && card.meritRank && card.meritRank > 0
      ? formatBengaliOrdinal(card.meritRank)
      : '—';
  const meritSub =
    card.passed && card.meritRank && card.meritTotalStudents
      ? `মোট ${toBengaliDigits(card.meritTotalStudents)} জনের মধ্যে`
      : meritScope === 'class'
        ? 'শ্রেণিভিত্তিক'
        : 'শাখাভিত্তিক';

  return (
    <article
      className="print-landscape result-card-a4-landscape relative mx-auto flex w-full max-w-[1122px] flex-1 flex-col justify-between overflow-hidden rounded-[2px] border-[1.5px] border-[#374151] bg-white p-1.5 text-[#111827] shadow-sm md:min-h-[778px] dark:border-[#4B5F55] dark:bg-[#0F1914] dark:text-[#EDF3EF] print:min-h-[194mm] print:max-w-none print:rounded-none print:border-[1.5px] print:border-[#374151] print:bg-white print:p-1 print:text-[#111827] print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      {/* Light Low-Ink Inner Hairline Frame */}
      <div className="result-card-inner-frame relative flex flex-1 flex-col justify-between border border-[#9CA3AF] px-2.5 py-2 sm:px-3 sm:py-2 dark:border-[#3C5046] print:border-[#9CA3AF] print:px-2.5 print:py-1.5">
        <CornerOrnament position="tl" />
        <CornerOrnament position="tr" />
        <CornerOrnament position="bl" />
        <CornerOrnament position="br" />

        {/* Subtle Light Grayscale School Logo Watermark (low-ink friendly) */}
        {showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
          >
            <img
              src={schoolLogoUrl!.trim()}
              alt=""
              onError={() => setWmFailed(true)}
              className="h-[360px] w-[360px] object-contain opacity-[0.12] grayscale sm:h-[420px] sm:w-[420px] print:h-[118mm] print:w-[118mm] print:opacity-[0.13] print:grayscale"
            />
          </div>
        )}

        <div className="result-card-body relative z-10 flex flex-1 flex-col justify-between gap-1.5">
          {/* ══════════ BAND 1: COMPACT LOW-INK INSTITUTIONAL HEADER ══════════ */}
          <div className="space-y-1.5">
            <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5 border-b border-[#9CA3AF] pb-1.5 sm:gap-3 dark:border-[#3C5046] print:border-[#9CA3AF]">
              <div className="flex items-center justify-center border border-[#B0B7BC] bg-white p-[2px] dark:border-[#4B5F55] dark:bg-[#14221B] print:border-[#B0B7BC] print:bg-white">
                <SchoolLogoImage src={schoolLogoUrl} schoolName={schoolName} size="md" />
              </div>

              <div className="min-w-0 text-center">
                <p className="text-[8px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                  <span className="font-latin uppercase tracking-[0.18em]">
                    Official Academic Transcript
                  </span>
                  <span className="mx-1.5">·</span>
                  <span>অফিসিয়াল নম্বরপত্র</span>
                </p>
                <h2 className="font-display text-[18px] font-extrabold leading-[1.12] tracking-tight text-[#111827] sm:text-[20px] dark:text-[#F0F5F2] print:text-[#111827]">
                  {schoolName}
                </h2>
                {schoolAddress && (
                  <p className="text-[9.2px] font-medium text-[#4B5563] dark:text-[#9EB3A8] print:text-[#4B5563]">
                    {schoolAddress}
                  </p>
                )}
                <div className="mx-auto mt-0.5 flex max-w-[540px] items-center justify-center gap-2">
                  <span className="h-px flex-1 bg-[#B0B7BC] dark:bg-[#3C5046] print:bg-[#B0B7BC]" />
                  <p className="text-[10.5px] font-bold text-[#111827] dark:text-[#DCECE3] print:text-[#111827]">
                    {card.templateName} · শিক্ষাবর্ষ {card.academicYear}
                  </p>
                  <span className="h-px flex-1 bg-[#B0B7BC] dark:bg-[#3C5046] print:bg-[#B0B7BC]" />
                </div>
              </div>

              <div className="flex items-center">
                <div className="border border-[#9CA3AF] bg-white p-[1.5px] dark:border-[#4B5F55] dark:bg-[#14221B] print:border-[#9CA3AF] print:bg-white">
                  {showStudentPhoto ? (
                    <img
                      src={student.photoUrl!.trim()}
                      alt={student.name}
                      onError={() => setPhotoFailed(true)}
                      className="h-[50px] w-[42px] object-cover"
                    />
                  ) : (
                    <div className="flex h-[50px] w-[42px] flex-col items-center justify-center border border-dashed border-[#B0B7BC] bg-white text-center text-[7.5px] font-medium leading-tight text-[#4B5563] dark:border-[#3C5046] dark:bg-[#14221B] dark:text-[#9CB4A7] print:border-[#B0B7BC] print:bg-white print:text-[#4B5563]">
                      <span>শিক্ষার্থীর</span>
                      <span>ছবি</span>
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* ══════════ BAND 2: COMPACT STUDENT INFO & INLINE GRADING SCALE ══════════ */}
            <div className="border border-[#9CA3AF] bg-white dark:border-[#3C5046] dark:bg-[#131F19] print:border-[#9CA3AF] print:bg-white">
              <dl className="result-card-dossier-dl grid grid-cols-2 text-[9.6px] leading-[1.2] sm:grid-cols-4 print:grid-cols-4">
                <div className="flex items-baseline gap-1 border-b border-r border-[#D1D5DB] px-2 py-[2.5px] dark:border-[#2C3F35] print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    নাম:
                  </dt>
                  <dd className="min-w-0 truncate font-display text-[10.5px] font-extrabold text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                    {student.name}
                  </dd>
                </div>
                <div className="flex items-baseline gap-1 border-b border-[#D1D5DB] px-2 py-[2.5px] sm:border-r dark:border-[#2C3F35] print:border-r print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    আইডি:
                  </dt>
                  <dd className="font-latin tabular-nums min-w-0 truncate font-bold text-[#111827] dark:text-[#E5EFE9] print:text-[#111827]">
                    {student.studentId}
                  </dd>
                </div>
                <div className="flex items-baseline gap-1 border-b border-r border-[#D1D5DB] px-2 py-[2.5px] dark:border-[#2C3F35] print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    পিতা:
                  </dt>
                  <dd className="min-w-0 truncate font-semibold text-[#111827] dark:text-[#DCECE3] print:text-[#111827]">
                    {student.fatherName || '—'}
                  </dd>
                </div>
                <div className="flex items-baseline gap-1 border-b border-[#D1D5DB] px-2 py-[2.5px] dark:border-[#2C3F35] print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    মাতা:
                  </dt>
                  <dd className="min-w-0 truncate font-semibold text-[#111827] dark:text-[#DCECE3] print:text-[#111827]">
                    {student.motherName || '—'}
                  </dd>
                </div>

                <div className="flex items-baseline gap-1 border-r border-[#D1D5DB] px-2 py-[2.5px] dark:border-[#2C3F35] print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    শ্রেণি:
                  </dt>
                  <dd className="min-w-0 truncate font-bold text-[#111827] dark:text-[#E5EFE9] print:text-[#111827]">
                    {card.className}
                  </dd>
                </div>
                <div className="flex items-baseline gap-1 border-[#D1D5DB] px-2 py-[2.5px] sm:border-r dark:border-[#2C3F35] print:border-r print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    শাখা:
                  </dt>
                  <dd className="min-w-0 truncate font-bold text-[#111827] dark:text-[#E5EFE9] print:text-[#111827]">
                    {card.section}
                  </dd>
                </div>
                <div className="flex items-baseline gap-1 border-t border-r border-[#D1D5DB] px-2 py-[2.5px] sm:border-t-0 dark:border-[#2C3F35] print:border-t-0 print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    বিভাগ:
                  </dt>
                  <dd className="min-w-0 truncate font-semibold text-[#111827] dark:text-[#DCECE3] print:text-[#111827]">
                    {student.group || 'সাধারণ'}
                  </dd>
                </div>
                <div className="flex items-baseline gap-1 border-t border-[#D1D5DB] px-2 py-[2.5px] sm:border-t-0 dark:border-[#2C3F35] print:border-t-0 print:border-[#D1D5DB]">
                  <dt className="shrink-0 font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    রোল:
                  </dt>
                  <dd className="tabular-nums min-w-0 truncate font-extrabold text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                    {toBengaliDigits(student.roll)}
                  </dd>
                </div>
              </dl>

              {gradeScale.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 border-t border-[#D1D5DB] bg-[#F8F9FA] px-2 py-[2px] text-[8.3px] leading-tight text-[#374151] dark:border-[#2C3F35] dark:bg-[#17261F] dark:text-[#B9CBC0] print:border-[#D1D5DB] print:bg-[#F8F9FA] print:text-[#374151]">
                  <span className="font-bold text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]">
                    গ্রেডিং স্কেল:
                  </span>
                  {gradeScale.slice(0, 7).map((g, i) => (
                    <span key={g.letter} className="tabular-nums whitespace-nowrap">
                      {i > 0 && <span className="mr-2.5 text-[#9CA3AF]">|</span>}
                      {toBengaliDigits(g.minPercent)}–{toBengaliDigits(g.maxPercent)}% ={' '}
                      <strong className="text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                        {g.letter}
                      </strong>{' '}
                      ({formatBengaliGpa(g.gpa)})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ══════════ BAND 3: LARGE, WIDE, HIGH-READABILITY EXAM TABLES ══════════ */}
          <div className="flex flex-1 flex-col justify-center gap-2 py-0.5">
            <div
              className={
                multipleSections
                  ? 'result-card-exam-grid-2 w-full flex-1'
                  : 'flex w-full flex-1 flex-col gap-2'
              }
            >
              {card.examSections.map((section, sectionIdx) => {
                const dyn = getDynamicColumns(section.entries);
                const isSideBySide = multipleSections;
                const spanFullWidth =
                  multipleSections &&
                  card.examSections.length % 2 === 1 &&
                  sectionIdx === card.examSections.length - 1;
                const totalColCount =
                  8 +
                  (dyn.hasWritten ? 1 : 0) +
                  (dyn.hasMcq ? 1 : 0) +
                  (dyn.hasPractical ? 1 : 0) +
                  dyn.extraLabels.length;

                // Compulsory subjects first, followed immediately by Group Subjects inside the SAME table
                const orderedEntries = [
                  ...section.entries.filter((e) => e.type !== 'group_subject'),
                  ...section.entries.filter((e) => e.type === 'group_subject'),
                ];

                const rowCountInSection = orderedEntries.reduce(
                  (acc, e) =>
                    acc + (e.type === 'group_subject' ? Math.max(1, e.members?.length ?? 0) : 1),
                  0
                );
                const ultraCompact = isSideBySide && rowCountInSection >= 12;
                const cellPadY = ultraCompact
                  ? 'py-[4px]'
                  : isSideBySide || isDense
                    ? 'py-[5.5px]'
                    : 'py-[7px]';
                const cellPadX = isSideBySide ? 'px-[3px]' : 'px-1.5';
                const subjectPadX = isSideBySide ? 'px-2' : 'px-2.5';
                const tableTextClass = ultraCompact
                  ? 'text-[10.3px] leading-[1.35]'
                  : isSideBySide
                    ? 'text-[10.8px] leading-[1.35]'
                    : 'text-[11.8px] leading-[1.38]';
                const thTextClass = isSideBySide
                  ? 'text-[10.3px] leading-[1.2] py-[5.5px]'
                  : 'text-[12px] leading-[1.25] py-2';

                // Compute exact deterministic column widths so colSpan banner never forces equal-width columns
                const colWidths = (() => {
                  const extrasCount = (dyn.hasPractical ? 1 : 0) + dyn.extraLabels.length;
                  const serialW = isSideBySide ? 6.8 : 6.5;
                  const fullW = isSideBySide ? 8.6 : 8.5;
                  const writtenW = dyn.hasWritten ? (isSideBySide ? 8.8 : 8.2) : 0;
                  const mcqW = dyn.hasMcq ? (isSideBySide ? 8.0 : 7.5) : 0;
                  const pracW = dyn.hasPractical ? (isSideBySide ? 7.2 : 7.5) : 0;
                  const extraW = isSideBySide ? 6.8 : 7.0;
                  const paperW = isSideBySide ? 6.6 : 7.5;
                  const totalW = isSideBySide ? 11.4 : 10.0;
                  const statusW = isSideBySide ? 8.2 : 9.0;
                  const gradeW = isSideBySide ? 5.8 : 6.0;
                  const gpaW = isSideBySide ? 7.0 : 6.8;
                  const used =
                    serialW +
                    fullW +
                    writtenW +
                    mcqW +
                    pracW +
                    dyn.extraLabels.length * extraW +
                    paperW +
                    totalW +
                    statusW +
                    gradeW +
                    gpaW;
                  const subjectW = Math.max(extrasCount > 0 ? 18 : 22, 100 - used);
                  return {
                    serialW,
                    subjectW,
                    fullW,
                    writtenW,
                    mcqW,
                    pracW,
                    extraW,
                    paperW,
                    totalW,
                    statusW,
                    gradeW,
                    gpaW,
                  };
                })();

                return (
                  <div
                    key={section.groupId}
                    className={`result-card-table-scroll min-w-0 w-full overflow-x-auto md:overflow-visible print:overflow-visible ${
                      spanFullWidth ? 'result-card-exam-span-full' : ''
                    }`}
                  >
                    <table
                      className={`h-full w-full table-fixed border-collapse border-[1.2px] border-[#4B5563] bg-transparent text-[#111827] dark:border-[#4B5F55] dark:bg-transparent dark:text-[#EDF3EF] print:border-[#4B5563] print:bg-transparent print:text-[#111827] ${tableTextClass}`}
                    >
                      <colgroup>
                        <col style={{ width: `${colWidths.serialW}%` }} />
                        <col style={{ width: `${colWidths.subjectW}%` }} />
                        <col style={{ width: `${colWidths.fullW}%` }} />
                        {dyn.hasWritten && <col style={{ width: `${colWidths.writtenW}%` }} />}
                        {dyn.hasMcq && <col style={{ width: `${colWidths.mcqW}%` }} />}
                        {dyn.hasPractical && <col style={{ width: `${colWidths.pracW}%` }} />}
                        {dyn.extraLabels.map((lbl) => (
                          <col key={lbl} style={{ width: `${colWidths.extraW}%` }} />
                        ))}
                        <col style={{ width: `${colWidths.paperW}%` }} />
                        <col style={{ width: `${colWidths.totalW}%` }} />
                        <col style={{ width: `${colWidths.statusW}%` }} />
                        <col style={{ width: `${colWidths.gradeW}%` }} />
                        <col style={{ width: `${colWidths.gpaW}%` }} />
                      </colgroup>
                      <thead>
                        {/* Light Low-Ink Exam Section Banner (no heavy solid fill) */}
                        <tr className="border-b-[1.5px] border-[#374151] bg-[#F2F4F5]/60 text-[#111827] dark:border-[#5D7568] dark:bg-[#192821]/60 dark:text-[#F0F5F2] print:border-[#374151] print:bg-[#F3F4F6]/55 print:text-[#111827]">
                          <th
                            colSpan={totalColCount}
                            className={`${isSideBySide ? 'px-2.5 py-[5px]' : 'px-3 py-1.5'} text-left`}
                          >
                            <div
                              className={`flex flex-wrap items-center justify-between gap-1 font-extrabold ${
                                isSideBySide ? 'text-[11px]' : 'text-[12.5px]'
                              }`}
                            >
                              <span className="min-w-0 truncate">{section.name}</span>
                              <span
                                className={`tabular-nums shrink-0 font-bold text-[#374151] dark:text-[#CBD9D1] print:text-[#374151] ${
                                  isSideBySide ? 'text-[9.5px]' : 'text-[11px]'
                                }`}
                              >
                                মূল্যায়ন · {toBengaliDigits(section.weightPercent)}% · {toBengaliDigits(section.totalObtained)}/{toBengaliDigits(section.totalFullMarks)} ({toBengaliDigits(section.percentage)}%)
                              </span>
                            </div>
                          </th>
                        </tr>
                        {/* Larger, Clearer Column Sub-header */}
                        <tr
                          className={`border-b border-[#6B7280] bg-transparent font-extrabold text-[#111827] dark:border-[#4B5F55] dark:bg-transparent dark:text-[#F0F5F2] print:border-[#6B7280] print:bg-transparent print:text-[#111827] ${thTextClass}`}
                        >
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle dark:border-[#33463C] print:border-[#B8C0C5]">
                            ক্রমিক নম্বর
                          </th>
                          <th className="border border-[#B8C0C5] px-2 text-left align-middle dark:border-[#33463C] print:border-[#B8C0C5]">
                            বিষয়
                          </th>
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle dark:border-[#33463C] print:border-[#B8C0C5]">
                            পূর্ণ নম্বর
                          </th>
                          {dyn.hasWritten && (
                            <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                              CQ
                            </th>
                          )}
                          {dyn.hasMcq && (
                            <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                              MCQ
                            </th>
                          )}
                          {dyn.hasPractical && (
                            <th className="border border-[#B8C0C5] px-[2px] text-center align-middle dark:border-[#33463C] print:border-[#B8C0C5]">
                              {isSideBySide ? 'ব্যব.' : 'ব্যবহারিক'}
                            </th>
                          )}
                          {dyn.extraLabels.map((lbl) => (
                            <th
                              key={lbl}
                              className="border border-[#B8C0C5] px-[2px] text-center align-middle dark:border-[#33463C] print:border-[#B8C0C5]"
                            >
                              {lbl}
                            </th>
                          ))}
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                            পত্র
                          </th>
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                            মোট
                          </th>
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                            অবস্থা
                          </th>
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                            গ্রেড
                          </th>
                          <th className="border border-[#B8C0C5] px-[2px] text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#B8C0C5]">
                            GPA
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {orderedEntries.map((entry, entryIdx) => {
                          const serialLabel = toBengaliDigits(entryIdx + 1);

                          if (entry.type === 'group_subject') {
                            const members = entry.members ?? [];
                            const spanCount = Math.max(1, members.length);

                            if (members.length === 0) {
                              return (
                                <tr
                                  key={entry.id}
                                  className="border-y border-y-[#4B5563] bg-transparent dark:border-y-[#5D7568] dark:bg-transparent print:border-y-[#4B5563] print:bg-transparent"
                                >
                                  <td
                                    className={`tabular-nums border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center font-bold text-[#111827] dark:border-[#33463C] dark:text-[#EDF3EF] print:border-[#B8C0C5] print:text-[#111827]`}
                                  >
                                    {serialLabel}
                                  </td>
                                  <td
                                    className={`border border-[#B8C0C5] ${subjectPadX} ${cellPadY} font-bold text-[#111827] dark:border-[#33463C] dark:text-[#EDF3EF] print:border-[#B8C0C5] print:text-[#111827]`}
                                  >
                                    {entry.label}
                                  </td>
                                  <td
                                    className={`tabular-nums border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap font-semibold leading-[1.35] dark:border-[#33463C] print:border-[#B8C0C5]`}
                                  >
                                    {toBengaliDigits(entry.fullMarks)}
                                  </td>
                                  {dyn.hasWritten && (
                                    <td
                                      className={`border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center dark:border-[#33463C] print:border-[#B8C0C5]`}
                                    >
                                      —
                                    </td>
                                  )}
                                  {dyn.hasMcq && (
                                    <td
                                      className={`border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center dark:border-[#33463C] print:border-[#B8C0C5]`}
                                    >
                                      —
                                    </td>
                                  )}
                                  {dyn.hasPractical && (
                                    <td
                                      className={`border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center dark:border-[#33463C] print:border-[#B8C0C5]`}
                                    >
                                      —
                                    </td>
                                  )}
                                  {dyn.extraLabels.map((lbl) => (
                                    <td
                                      key={lbl}
                                      className={`border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center dark:border-[#33463C] print:border-[#B8C0C5]`}
                                    >
                                      —
                                    </td>
                                  ))}
                                  <td
                                    className={`tabular-nums border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center font-bold dark:border-[#33463C] print:border-[#B8C0C5]`}
                                  >
                                    {toBengaliDigits(entry.obtainedMarks)}
                                  </td>
                                  <td
                                    className={`tabular-nums border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center font-extrabold dark:border-[#33463C] print:border-[#B8C0C5]`}
                                  >
                                    {toBengaliDigits(entry.obtainedMarks)}/
                                    {toBengaliDigits(entry.fullMarks)}
                                  </td>
                                  <td
                                    className={`border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center font-bold dark:border-[#33463C] print:border-[#B8C0C5] ${
                                      entry.passed ? 'text-[#111827] dark:text-[#EDF3EF]' : 'font-extrabold underline text-[#111827] dark:text-[#FCA5A5]'
                                    }`}
                                  >
                                    {entry.passed ? 'উত্তীর্ণ' : entry.failReason || 'অকৃতকার্য'}
                                  </td>
                                  <td
                                    className={`border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center font-extrabold dark:border-[#33463C] print:border-[#B8C0C5] ${
                                      entry.passed ? 'text-[#111827] dark:text-[#EDF3EF]' : 'underline text-[#111827] dark:text-[#FCA5A5]'
                                    }`}
                                  >
                                    {entry.grade}
                                  </td>
                                  <td
                                    className={`tabular-nums border border-[#B8C0C5] ${cellPadX} ${cellPadY} text-center font-bold dark:border-[#33463C] print:border-[#B8C0C5]`}
                                  >
                                    {formatBengaliGpa(entry.gpa)}
                                  </td>
                                </tr>
                              );
                            }

                            return (
                              <Fragment key={entry.id}>
                                {members.map((m, mIdx) => {
                                  const isFirst = mIdx === 0;
                                  const isLast = mIdx === members.length - 1;
                                  const writtenScore = findCompScore(m.componentBreakdown, isWrittenLabel);
                                  const mcqScore = findCompScore(m.componentBreakdown, isMcqLabel);
                                  const pracScore = findCompScore(m.componentBreakdown, isPracticalLabel);

                                  const groupEdgeClass = `${
                                    isFirst ? 'border-t-[1.2px] border-t-[#4B5563] dark:border-t-[#5D7568]' : ''
                                  } ${
                                    isLast ? 'border-b-[1.2px] border-b-[#4B5563] dark:border-b-[#5D7568]' : ''
                                  }`;

                                  return (
                                    <tr
                                      key={m.id}
                                      className={`bg-transparent dark:bg-transparent print:bg-transparent ${groupEdgeClass}`}
                                    >
                                      {isFirst && (
                                        <td
                                          rowSpan={spanCount}
                                          className={`tabular-nums border border-[#B8C0C5] bg-transparent ${cellPadX} ${cellPadY} text-center align-middle font-bold text-[#111827] dark:border-[#33463C] dark:bg-transparent dark:text-[#EDF3EF] print:border-[#B8C0C5] print:bg-transparent print:text-[#111827]`}
                                        >
                                          {serialLabel}
                                        </td>
                                      )}

                                      <td
                                        className={`border border-[#C4CBCF] ${subjectPadX} ${cellPadY} align-middle break-words dark:border-[#33463C] print:border-[#C4CBCF]`}
                                      >
                                        <p className="font-bold leading-[1.35] text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]">
                                          {m.label}
                                          {m.absent && (
                                            <span className="ml-1 text-[8.8px] font-bold italic text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]">
                                              (অনুপ.)
                                            </span>
                                          )}
                                        </p>
                                      </td>

                                      <td
                                        className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap font-semibold leading-[1.35] dark:border-[#33463C] print:border-[#C4CBCF]`}
                                      >
                                        {toBengaliDigits(m.fullMarks)}
                                      </td>

                                      {dyn.hasWritten && (
                                        <td
                                          className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                        >
                                          {formatCellScore(writtenScore)}
                                        </td>
                                      )}
                                      {dyn.hasMcq && (
                                        <td
                                          className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                        >
                                          {formatCellScore(mcqScore)}
                                        </td>
                                      )}
                                      {dyn.hasPractical && (
                                        <td
                                          className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                        >
                                          {formatCellScore(pracScore)}
                                        </td>
                                      )}
                                      {dyn.extraLabels.map((lbl) => (
                                        <td
                                          key={lbl}
                                          className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                        >
                                          {formatCellScore(
                                            m.componentBreakdown.find(
                                              (c) => c.label.trim() === lbl
                                            )
                                          )}
                                        </td>
                                      ))}

                                      <td
                                        className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle font-bold text-[#111827] dark:border-[#33463C] dark:text-[#EDF3EF] print:border-[#C4CBCF] print:text-[#111827]`}
                                      >
                                        {m.absent ? 'অনুপ.' : toBengaliDigits(m.obtainedMarks)}
                                      </td>

                                      {isFirst && (
                                        <>
                                          <td
                                            rowSpan={spanCount}
                                            className={`tabular-nums border border-[#B8C0C5] bg-transparent ${cellPadX} ${cellPadY} text-center align-middle font-extrabold text-[#111827] dark:border-[#33463C] dark:bg-transparent dark:text-[#EDF3EF] print:border-[#B8C0C5] print:bg-transparent print:text-[#111827]`}
                                          >
                                            <span
                                              className={`block leading-tight ${
                                                isSideBySide ? 'text-[10.8px]' : 'text-[12.5px]'
                                              }`}
                                            >
                                              {toBengaliDigits(entry.obtainedMarks)}
                                            </span>
                                            <span
                                              className={`block whitespace-nowrap font-semibold text-[#4B5563] dark:text-[#A3B5AA] print:text-[#4B5563] ${
                                                isSideBySide ? 'text-[7.5px]' : 'text-[9.2px]'
                                              }`}
                                            >
                                              /{toBengaliDigits(entry.fullMarks)} ({toBengaliDigits(entry.percentage)}%)
                                            </span>
                                          </td>
                                          <td
                                            rowSpan={spanCount}
                                            className={`border border-[#B8C0C5] bg-transparent ${cellPadX} ${cellPadY} text-center align-middle font-bold dark:border-[#33463C] dark:bg-transparent print:border-[#B8C0C5] print:bg-transparent ${
                                              isSideBySide ? 'text-[9px]' : 'text-[10.5px]'
                                            } ${
                                              entry.passed
                                                ? 'text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]'
                                                : 'font-extrabold underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                                            }`}
                                          >
                                            {entry.absent
                                              ? 'অনুপ.'
                                              : entry.passed
                                                ? 'উত্তীর্ণ'
                                                : entry.failReason || 'অকৃত.'}
                                          </td>
                                          <td
                                            rowSpan={spanCount}
                                            className={`border border-[#B8C0C5] bg-transparent ${cellPadX} ${cellPadY} text-center align-middle font-extrabold dark:border-[#33463C] dark:bg-transparent print:border-[#B8C0C5] print:bg-transparent ${
                                              isSideBySide ? 'text-[11px]' : 'text-[13px]'
                                            } ${
                                              entry.passed
                                                ? 'text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]'
                                                : 'underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                                            }`}
                                          >
                                            {entry.grade}
                                          </td>
                                          <td
                                            rowSpan={spanCount}
                                            className={`tabular-nums border border-[#B8C0C5] bg-transparent ${cellPadX} ${cellPadY} text-center align-middle font-extrabold dark:border-[#33463C] dark:bg-transparent print:border-[#B8C0C5] print:bg-transparent ${
                                              isSideBySide ? 'text-[10.6px]' : 'text-[12.2px]'
                                            } ${
                                              entry.passed
                                                ? 'text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]'
                                                : 'underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                                            }`}
                                          >
                                            {formatBengaliGpa(entry.gpa)}
                                          </td>
                                        </>
                                      )}
                                    </tr>
                                  );
                                })}
                              </Fragment>
                            );
                          }

                          // Standard / Compulsory single-row subject
                          const writtenScore = findCompScore(entry.componentBreakdown, isWrittenLabel);
                          const mcqScore = findCompScore(entry.componentBreakdown, isMcqLabel);
                          const pracScore = findCompScore(entry.componentBreakdown, isPracticalLabel);

                          return (
                            <tr
                              key={entry.id}
                              className="bg-transparent dark:bg-transparent print:bg-transparent"
                            >
                              <td
                                className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle font-semibold text-[#374151] leading-[1.35] dark:border-[#33463C] dark:text-[#9CB4A7] print:border-[#C4CBCF] print:text-[#374151]`}
                              >
                                {serialLabel}
                              </td>
                              <td
                                className={`border border-[#C4CBCF] ${subjectPadX} ${cellPadY} align-middle font-bold leading-[1.35] text-[#111827] break-words dark:border-[#33463C] dark:text-[#EDF3EF] print:border-[#C4CBCF] print:text-[#111827]`}
                              >
                                {entry.label}
                                {entry.isOptional && (
                                  <span
                                    className={`ml-1 font-medium text-[#4B5563] dark:text-[#A3B5AA] print:text-[#4B5563] ${
                                      isSideBySide ? 'text-[8.2px]' : 'text-[9.5px]'
                                    }`}
                                  >
                                    ({isSideBySide ? '৪র্থ' : '৪র্থ বিষয়'})
                                  </span>
                                )}
                              </td>
                              <td
                                className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center align-middle whitespace-nowrap font-semibold leading-[1.35] dark:border-[#33463C] print:border-[#C4CBCF]`}
                              >
                                {toBengaliDigits(entry.fullMarks)}
                              </td>
                              {dyn.hasWritten && (
                                <td
                                  className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                >
                                  {formatCellScore(writtenScore)}
                                </td>
                              )}
                              {dyn.hasMcq && (
                                <td
                                  className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                >
                                  {formatCellScore(mcqScore)}
                                </td>
                              )}
                              {dyn.hasPractical && (
                                <td
                                  className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                >
                                  {formatCellScore(pracScore)}
                                </td>
                              )}
                              {dyn.extraLabels.map((lbl) => (
                                <td
                                  key={lbl}
                                  className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center whitespace-nowrap dark:border-[#33463C] print:border-[#C4CBCF]`}
                                >
                                  {formatCellScore(
                                    entry.componentBreakdown.find((c) => c.label.trim() === lbl)
                                  )}
                                </td>
                              ))}
                              <td
                                className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center font-bold text-[#111827] dark:border-[#33463C] dark:text-[#EDF3EF] print:border-[#C4CBCF] print:text-[#111827]`}
                              >
                                {entry.absent ? 'অনুপ.' : toBengaliDigits(entry.obtainedMarks)}
                              </td>
                              <td
                                className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center font-extrabold text-[#111827] dark:border-[#33463C] dark:text-[#EDF3EF] print:border-[#C4CBCF] print:text-[#111827]`}
                              >
                                {entry.absent ? (
                                  'অনুপ.'
                                ) : (
                                  <>
                                    {toBengaliDigits(entry.obtainedMarks)}
                                    <span
                                      className={`font-medium text-[#4B5563] dark:text-[#A3B5AA] print:text-[#4B5563] ${
                                        isSideBySide ? 'block text-[7.6px] leading-none' : 'ml-0.5 text-[9.2px]'
                                      }`}
                                    >
                                      ({toBengaliDigits(entry.percentage)}%)
                                    </span>
                                  </>
                                )}
                              </td>
                              <td
                                className={`border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center font-semibold dark:border-[#33463C] print:border-[#C4CBCF] ${
                                  isSideBySide ? 'text-[8.8px]' : 'text-[10.4px]'
                                } ${
                                  entry.passed
                                    ? 'text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]'
                                    : 'font-extrabold underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                                }`}
                              >
                                {entry.absent
                                  ? 'অনুপ.'
                                  : entry.passed
                                    ? 'উত্তীর্ণ'
                                    : entry.failReason || 'অকৃত.'}
                              </td>
                              <td
                                className={`border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center font-extrabold dark:border-[#33463C] print:border-[#C4CBCF] ${
                                  entry.passed
                                    ? 'text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]'
                                    : 'underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                                }`}
                              >
                                {entry.grade}
                              </td>
                              <td
                                className={`tabular-nums border border-[#C4CBCF] ${cellPadX} ${cellPadY} text-center font-bold dark:border-[#33463C] print:border-[#C4CBCF]`}
                              >
                                {formatBengaliGpa(entry.gpa)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>

            {/* ══════════ BAND 4: LOW-INK SUMMARY STRIP WITH MERIT POSITION ══════════ */}
            <section
              aria-label="চূড়ান্ত ফলাফলের সারসংক্ষেপ"
              className="border-[1.4px] border-[#374151] bg-white dark:border-[#4B5F55] dark:bg-[#131F19] print:border-[#374151] print:bg-white"
            >
              <div
                className={`grid divide-y divide-[#C4CBCF] text-center sm:divide-x sm:divide-y-0 dark:divide-[#2F4339] print:divide-x print:divide-y-0 print:divide-[#C4CBCF] ${
                  card.fourthBonus > 0
                    ? 'result-card-summary-8 grid-cols-2 sm:grid-cols-8 print:grid-cols-8'
                    : 'result-card-summary-7 grid-cols-2 sm:grid-cols-7 print:grid-cols-7'
                }`}
              >
                <div className="px-1.5 py-1">
                  <p className="text-[8.6px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    মোট পূর্ণমান
                  </p>
                  <p className="tabular-nums font-display text-[14px] font-extrabold leading-tight text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                    {toBengaliDigits(card.totalFullMarks)}
                  </p>
                </div>

                <div className="px-1.5 py-1">
                  <p className="text-[8.6px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    মোট প্রাপ্ত নম্বর
                  </p>
                  <p className="tabular-nums font-display text-[14px] font-extrabold leading-tight text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                    {toBengaliDigits(card.totalObtained)}
                  </p>
                </div>

                <div className="px-1.5 py-1">
                  <p className="text-[8.6px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    শতকরা হার
                  </p>
                  <p className="tabular-nums font-display text-[14px] font-extrabold leading-tight text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                    {toBengaliDigits(card.finalPercentage)}%
                  </p>
                </div>

                {card.fourthBonus > 0 && (
                  <div className="px-1.5 py-1">
                    <p className="text-[8.6px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                      ৪র্থ বোনাস
                    </p>
                    <p className="tabular-nums font-display text-[14px] font-extrabold leading-tight text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]">
                      +{formatBengaliGpa(card.fourthBonus)}
                    </p>
                  </div>
                )}

                <div className="px-1.5 py-1">
                  <p className="text-[8.6px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    সামগ্রিক গ্রেড
                  </p>
                  <p
                    className={`font-display text-[15px] font-extrabold leading-tight ${
                      card.passed
                        ? 'text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]'
                        : 'underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                    }`}
                  >
                    {card.finalGrade}
                  </p>
                </div>

                <div className="bg-[#F3F4F6] px-1.5 py-1 text-[#111827] dark:bg-[#192821] dark:text-[#F0F5F2] print:bg-[#F3F4F6] print:text-[#111827]">
                  <p className="text-[8.6px] font-bold text-[#374151] dark:text-[#B9CBC0] print:text-[#374151]">
                    চূড়ান্ত GPA
                  </p>
                  <p className="tabular-nums font-display text-[16px] font-extrabold leading-tight">
                    {formatBengaliGpa(card.finalGpa)}
                  </p>
                </div>

                <div className="bg-[#F3F4F6] px-1.5 py-1 text-[#111827] dark:bg-[#192821] dark:text-[#F0F5F2] print:bg-[#F3F4F6] print:text-[#111827]">
                  <p className="text-[8.4px] font-bold text-[#374151] dark:text-[#B9CBC0] print:text-[#374151]">
                    {meritLabel}
                  </p>
                  <p className="tabular-nums font-display text-[14.5px] font-extrabold leading-tight">
                    {meritDisplay}
                    {card.passed && card.meritRank && card.meritTotalStudents ? (
                      <span className="ml-0.5 text-[9.5px] font-semibold text-[#4B5563] dark:text-[#A3B5AA] print:text-[#4B5563]">
                        /{toBengaliDigits(card.meritTotalStudents)}
                      </span>
                    ) : null}
                  </p>
                  <p className="sr-only">{meritSub}</p>
                </div>

                <div className="col-span-2 flex flex-col items-center justify-center px-1.5 py-1 sm:col-span-1 print:col-span-1">
                  <p className="text-[8.6px] font-semibold text-[#4B5563] dark:text-[#9CB4A7] print:text-[#4B5563]">
                    ফলাফল
                  </p>
                  <p
                    className={`font-display text-[12.5px] font-extrabold leading-tight ${
                      card.passed
                        ? 'text-[#111827] dark:text-[#F0F5F2] print:text-[#111827]'
                        : 'underline text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]'
                    }`}
                  >
                    {card.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                    <span className="ml-1 font-latin text-[9px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-[#A3B5AA] print:text-[#4B5563]">
                      {card.passed ? 'Pass' : 'Fail'}
                    </span>
                  </p>
                </div>
              </div>
            </section>

            {!card.passed && card.failReasons.length > 0 && (
              <p className="text-[9.5px] font-semibold text-[#111827] dark:text-[#FCA5A5] print:text-[#111827]">
                মন্তব্য: {card.failReasons.join(' · ')}
              </p>
            )}
          </div>

          {/* ══════════ BAND 5: COMPACT ATTESTATION SIGNATURES & COLOPHON ══════════ */}
          <div className="mt-auto space-y-1 pt-0.5">
            <footer className="grid grid-cols-3 items-end gap-5 pt-3 text-center text-[9.5px] dark:text-[#A3B5AA] print:text-[#374151]">
              <div>
                <div className="mx-auto mb-0.5 h-px w-36 border-b border-[#4B5563] dark:border-[#5D7568] print:border-[#4B5563]" />
                <p className="font-bold text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]">
                  শ্রেণি শিক্ষকের স্বাক্ষর
                </p>
                <p className="font-latin text-[7.5px] uppercase tracking-[0.12em] text-[#4B5563] dark:text-[#8FA89A] print:text-[#4B5563]">
                  Class Teacher
                </p>
              </div>

              <div>
                <div className="mx-auto mb-0.5 h-px w-36 border-b border-[#4B5563] dark:border-[#5D7568] print:border-[#4B5563]" />
                <p className="font-bold text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]">
                  অভিভাবকের স্বাক্ষর
                </p>
                <p className="font-latin text-[7.5px] uppercase tracking-[0.12em] text-[#4B5563] dark:text-[#8FA89A] print:text-[#4B5563]">
                  Guardian&apos;s Signature
                </p>
              </div>

              <div className="flex items-end justify-center gap-2.5">
                <div className="hidden h-9 w-9 shrink-0 flex-col items-center justify-center rounded-full border border-dashed border-[#9CA3AF] text-center text-[6px] font-semibold leading-tight text-[#4B5563] sm:flex print:flex dark:border-[#5D7568] dark:text-[#A3B5AA] print:border-[#9CA3AF] print:text-[#4B5563]">
                  <span>প্রতিষ্ঠানের</span>
                  <span>সিল</span>
                </div>
                <div>
                  <div className="mx-auto mb-0.5 h-px w-36 border-b border-[#4B5563] dark:border-[#5D7568] print:border-[#4B5563]" />
                  <p className="font-bold text-[#111827] dark:text-[#EDF3EF] print:text-[#111827]">
                    অধ্যক্ষের স্বাক্ষর ও সিল
                  </p>
                  <p className="font-latin text-[7.5px] uppercase tracking-[0.12em] text-[#4B5563] dark:text-[#8FA89A] print:text-[#4B5563]">
                    Principal / Headmaster
                  </p>
                </div>
              </div>
            </footer>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C4CBCF] pt-0.5 text-[8.8px] text-[#4B5563] dark:border-[#2C3F35] dark:text-[#9AB3A5] print:border-[#C4CBCF] print:text-[#4B5563]">
              <span className="font-latin tabular-nums font-medium">
                Verification Code: {card.verificationCode}
              </span>
              <span>
                অফিসিয়াল একাডেমিক ট্রান্সক্রিপ্ট · স্বয়ংক্রিয়ভাবে প্রস্তুতকৃত
              </span>
              <span>প্রকাশের তারিখ: {card.publishedAt || 'প্রকাশিত'}</span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function PublishedTemplateResultCardModal({
  card,
  student,
  schoolName,
  schoolAddress,
  schoolLogoUrl,
  onClose,
}: {
  card: StudentTemplateResultCard;
  student: StudentRecord;
  schoolName: string;
  schoolAddress?: string;
  schoolLogoUrl?: string;
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  usePrintPageOrientation(true, 'landscape', 5);

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportSingleElementToPdf(sheetRef.current, {
        filename: `Result_Card_${student.studentId}_${card.templateName}`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 5,
        captureWidthPx: 1122,
        captureMinHeightPx: 780,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF ডাউনলোড করা যায়নি।');
    } finally {
      setDownloading(false);
    }
  };

  const modalNode = (
    <div
      className="print-modal-portal fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/65 p-3 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="প্রকাশিত রেজাল্ট কার্ড"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-[1200px] flex-col rounded-2xl border border-[#DCE5DF] bg-white shadow-2xl dark:border-[#243E31] dark:bg-[#112019] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-3 dark:border-[#233D30] print:hidden">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              অফিসিয়াল রেজাল্ট কার্ড (A4 Landscape) — {student.name}
            </h3>
            <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              কম কালি ও সাদা-কালো প্রিন্ট উপযোগী · একক PDF ডাউনলোড অথবা A4 Landscape প্রিন্ট
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526] bg-[#EDF8F1] px-3.5 py-1.5 text-[13px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {downloading ? 'PDF তৈরি হচ্ছে...' : 'Single PDF ডাউনলোড'}
            </button>
            <button
              type="button"
              onClick={() => triggerPrintWithOrientation('landscape', 5)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Printer className="h-4 w-4" />
              প্রিন্ট (Landscape)
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="রেজাল্ট কার্ড বন্ধ করুন"
              className="cursor-pointer rounded-lg p-1.5 text-[#5B6C64] hover:bg-[#F2F7F4] dark:text-[#9CB4A7] dark:hover:bg-[#1C3328]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        {pdfError && (
          <p className="mx-5 mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
            {pdfError}
          </p>
        )}
        <div className="overflow-auto bg-[#EDF2EE] p-4 sm:p-5 dark:bg-[#09120E] print:overflow-visible print:bg-white print:p-0">
          <div ref={sheetRef} className="flex flex-col">
            <PublishedTemplateResultCardSheet
              card={card}
              student={student}
              schoolName={schoolName}
              schoolAddress={schoolAddress}
              schoolLogoUrl={schoolLogoUrl}
            />
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalNode;
  return createPortal(modalNode, document.body);
}
