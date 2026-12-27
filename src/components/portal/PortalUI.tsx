import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Pin,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePortal } from '../../context/PortalContext';
import { exportElementsToPdf, exportSingleElementToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import type {
  AuditLogRecord,
  ExamRecord,
  NoticeRecord,
  StudentRecord,
} from '../../data/portalTypes';
import {
  calculateTranscriptGpa,
  formatBengaliGpa,
  toBengaliDigits,
  type SubjectMark,
} from '../../utils/academic';
import { isRenderableImageSrc } from '../../utils/imageUpload';
import {
  ALL_NOTICE_AUDIENCES,
  formatNoticeAudiences,
  matchesNoticeAudience,
  NOTICE_AUDIENCE_OPTIONS,
  resolveNoticeAudiences,
} from '../../utils/noticeAudience';
import { SchoolLogoImage } from './MediaAvatar';

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end print:hidden">
      <div>
        <h1 className="font-display text-[26px] font-extrabold leading-tight text-[#0E1B2A] sm:text-[30px] dark:text-[#EAF4EE]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-[700px] text-[14.5px] text-[#52645C] dark:text-[#9CB4A7]">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  note,
  tone = 'default',
}: {
  label: string;
  value: string;
  note?: string;
  tone?: 'default' | 'green' | 'amber' | 'red';
}) {
  const valueColor =
    tone === 'green'
      ? 'text-[#066B38] dark:text-[#6EE0A0]'
      : tone === 'amber'
        ? 'text-[#9A630A] dark:text-[#FBBF24]'
        : tone === 'red'
          ? 'text-[#B42318] dark:text-[#F87171]'
          : 'text-[#0E1B2A] dark:text-[#EAF4EE]';

  return (
    <div className="rounded-[16px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
      <p className="text-[12.5px] font-semibold text-[#5B6B64] dark:text-[#9CB4A7]">{label}</p>
      <p className={`tabular-nums mt-1.5 font-display text-[30px] font-extrabold leading-none ${valueColor}`}>
        {value}
      </p>
      {note && <p className="mt-2 text-[12px] text-[#6E8077] dark:text-[#89A596]">{note}</p>}
    </div>
  );
}

const PILL_TONES: Record<string, string> = {
  Approved: 'bg-[#D7F3E0] text-[#096937] dark:bg-[#143B27] dark:text-[#7CE0A8]',
  Published: 'bg-[#D7F3E0] text-[#096937] dark:bg-[#143B27] dark:text-[#7CE0A8]',
  Active: 'bg-[#D7F3E0] text-[#096937] dark:bg-[#143B27] dark:text-[#7CE0A8]',
  Verified: 'bg-[#D7F3E0] text-[#096937] dark:bg-[#143B27] dark:text-[#7CE0A8]',
  Accepted: 'bg-[#D7F3E0] text-[#096937] dark:bg-[#143B27] dark:text-[#7CE0A8]',
  Pending: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3B2E10] dark:text-[#FCD34D]',
  PendingVerification: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3B2E10] dark:text-[#FCD34D]',
  Draft: 'bg-[#EEF2EF] text-[#4C5D55] dark:bg-[#1D2E26] dark:text-[#B8CCC0]',
  Submitted: 'bg-[#E0F2FE] text-[#075985] dark:bg-[#112F43] dark:text-[#7DD3FC]',
  Scheduled: 'bg-[#E0F2FE] text-[#075985] dark:bg-[#112F43] dark:text-[#7DD3FC]',
  Ongoing: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3B2E10] dark:text-[#FCD34D]',
  Completed: 'bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#2B1D4A] dark:text-[#C4B5FD]',
  Returned: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Rejected: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Suspended: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Blocked: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Disabled: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Denied: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Locked: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3B2E10] dark:text-[#FCD34D]',
  Inactive: 'bg-[#EEF2EF] text-[#4C5D55] dark:bg-[#1D2E26] dark:text-[#B8CCC0]',
  Transferred: 'bg-[#EEF2EF] text-[#4C5D55] dark:bg-[#1D2E26] dark:text-[#B8CCC0]',
  Withdrawn: 'bg-[#FEF3F2] text-[#B42318] dark:bg-[#3D1A18] dark:text-[#FCA5A5]',
  Late: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3B2E10] dark:text-[#FCD34D]',
};

const PILL_LABELS: Record<string, string> = {
  Approved: 'অনুমোদিত',
  Published: 'প্রকাশিত',
  Active: 'সক্রিয়',
  Verified: 'যাচাইকৃত',
  Accepted: 'গৃহীত',
  Pending: 'অপেক্ষমাণ',
  PendingVerification: 'অপেক্ষমাণ',
  Draft: 'খসড়া',
  Submitted: 'জমা হয়েছে',
  Scheduled: 'নির্ধারিত',
  Ongoing: 'চলমান',
  Completed: 'সম্পন্ন',
  Returned: 'ফেরত পাঠানো',
  Rejected: 'প্রত্যাখ্যাত',
  Suspended: 'স্থগিত',
  Blocked: 'ব্লকড',
  Disabled: 'নিষ্ক্রিয় (Disabled)',
  Denied: 'প্রত্যাখ্যাত (Denied)',
  Locked: 'লকড',
  Inactive: 'নিষ্ক্রিয়',
  Transferred: 'স্থানান্তরিত',
  Withdrawn: 'প্রত্যাহৃত',
  Late: 'দেরিতে জমা',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2.5 py-0.5 text-[11.5px] font-bold ${
        PILL_TONES[status] ?? 'bg-[#EEF2EF] text-[#4C5D55] dark:bg-[#1D2E26] dark:text-[#B8CCC0]'
      }`}
    >
      {PILL_LABELS[status] ?? status}
    </span>
  );
}

export function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-[600px]',
  printable = false,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  printable?: boolean;
  children: ReactNode;
}) {
  if (!open) return null;

  const dialog = (
    <div
      className={`${
        printable ? 'print-modal-portal' : ''
      } fixed inset-0 z-50 flex items-center justify-center bg-[#0B1D15]/50 p-4 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none`}
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative max-h-[88vh] w-full ${maxWidth} overflow-y-auto rounded-[20px] border border-[#DCE5DF] bg-white p-6 shadow-[0_24px_60px_-18px_rgba(6,69,38,0.28)] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:bg-white print:p-0 print:shadow-none`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2EBE5] text-[#4C5D55] hover:bg-[#ECF7F0] hover:text-[#064526] dark:border-[#244033] dark:text-[#9CB4A7] dark:hover:bg-[#1B3429] dark:hover:text-[#7CE0A8] print:hidden"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="pr-10 print:hidden">
          <h2 className="font-display text-[21px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">{subtitle}</p>
          )}
        </div>
        <div className="mt-5 print:mt-0">{children}</div>
      </div>
    </div>
  );

  if (printable && typeof document !== 'undefined') {
    return createPortal(dialog, document.body);
  }
  return dialog;
}

export function QrBadgeSvg({ seed, className }: { seed: string; className?: string }) {
  const hash = Array.from(seed).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const cells = Array.from({ length: 49 }, (_, idx) => {
    const r = Math.floor(idx / 7);
    const c = idx % 7;
    const isCorner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
    return isCorner || ((hash + idx * 13) % 3 !== 0);
  });
  return (
    <svg
      viewBox="0 0 70 70"
      className={className ?? 'h-14 w-14 rounded-lg border border-[#DCE5DF] bg-white p-1'}
      aria-label={`QR ${seed}`}
    >
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={(idx % 7) * 10}
            y={Math.floor(idx / 7) * 10}
            width="8.5"
            height="8.5"
            rx="1.2"
            fill="#064526"
          />
        ) : null
      )}
    </svg>
  );
}

function SheetCornerOrnament({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const layout =
    position === 'tl'
      ? { cls: 'left-[3px] top-[3px]', outer: 'M1 26V1H26', inner: 'M5 20V5H20', diamond: '5,2.7 7.3,5 5,7.3 2.7,5' }
      : position === 'tr'
        ? { cls: 'right-[3px] top-[3px]', outer: 'M27 26V1H2', inner: 'M23 20V5H8', diamond: '23,2.7 25.3,5 23,7.3 20.7,5' }
        : position === 'bl'
          ? { cls: 'bottom-[3px] left-[3px]', outer: 'M1 2V27H26', inner: 'M5 8V23H20', diamond: '5,20.7 7.3,23 5,25.3 2.7,23' }
          : { cls: 'bottom-[3px] right-[3px]', outer: 'M27 2V27H2', inner: 'M23 8V23H8', diamond: '23,20.7 25.3,23 23,25.3 20.7,23' };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      className={`pointer-events-none absolute z-20 h-5 w-5 ${layout.cls}`}
      fill="none"
    >
      <path
        d={layout.outer}
        className="stroke-[#064526] dark:stroke-[#4EA97A] print:stroke-[#064526]"
        strokeWidth="1.6"
      />
      <path d={layout.inner} stroke="#B49248" strokeWidth="0.95" />
      <polygon points={layout.diamond} fill="#B49248" />
    </svg>
  );
}

export function MarksheetSheet({
  student,
  exam,
  subjects,
  schoolName,
  schoolLogoUrl,
}: {
  student: StudentRecord;
  exam: ExamRecord;
  subjects: SubjectMark[];
  schoolName: string;
  schoolLogoUrl?: string;
}) {
  const [wmFailed, setWmFailed] = useState(false);
  const showWatermark = isRenderableImageSrc(schoolLogoUrl) && !wmFailed;
  const summary = calculateTranscriptGpa(subjects, true);
  const totalObtained = summary.rows.reduce((acc, r) => acc + r.obtained, 0);
  const totalFull = summary.rows.reduce((acc, r) => acc + r.total, 0);
  const percentage = totalFull > 0 ? Math.round((totalObtained / totalFull) * 1000) / 10 : 0;
  const overallLetter = !summary.passed
    ? 'F'
    : summary.finalGpa >= 5
      ? 'A+'
      : summary.finalGpa >= 4
        ? 'A'
        : summary.finalGpa >= 3.5
          ? 'A-'
          : summary.finalGpa >= 3
            ? 'B'
            : summary.finalGpa >= 2
              ? 'C'
              : 'D';

  const cellPadY = summary.rows.length >= 11 ? 'py-[3.5px]' : 'py-[5.5px]';

  return (
    <article
      className="print-landscape result-card-a4-landscape relative mx-auto flex w-full max-w-[1122px] flex-1 flex-col justify-between overflow-hidden rounded-[2px] border-[2px] border-[#064526] bg-[#FFFDF9] p-2 text-[#0E1B2A] shadow-sm sm:p-2.5 md:min-h-[752px] dark:border-[#3D9165] dark:bg-[#0D1813] dark:text-[#EAF4EE] print:min-h-[194mm] print:max-w-none print:rounded-none print:border-[2px] print:border-[#064526] print:bg-white print:p-1.5 print:text-[#0E1B2A] print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      {/* Inner Ornamental Hairline Certificate Frame */}
      <div className="result-card-inner-frame relative flex flex-1 flex-col justify-between border border-[#B49248]/85 px-3.5 py-2.5 sm:px-4 sm:py-2.5 dark:border-[#9E8242]/70 print:border-[#B49248]/85 print:px-3.5 print:py-2">
        <SheetCornerOrnament position="tl" />
        <SheetCornerOrnament position="tr" />
        <SheetCornerOrnament position="bl" />
        <SheetCornerOrnament position="br" />

        {/* Subtle Centered School Logo Watermark */}
        {showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
          >
            <img
              src={schoolLogoUrl!.trim()}
              alt=""
              onError={() => setWmFailed(true)}
              className="h-[340px] w-[340px] object-contain opacity-[0.075] sm:h-[385px] sm:w-[385px] print:h-[112mm] print:w-[112mm] print:opacity-[0.095]"
            />
          </div>
        )}

        <div className="result-card-body relative z-10 flex flex-1 flex-col justify-between gap-2.5">
          {/* ══════════ BAND 1: INSTITUTIONAL CREST HEADER + STUDENT DOSSIER ══════════ */}
          <div className="space-y-2.5">
            <header className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-[#B49248]/70 pb-2.5 sm:gap-4 dark:border-[#9E8242]/60 print:border-[#B49248]/75">
              {/* Left: Institution Crest Medallion */}
              <div className="flex items-center justify-center border border-[#B49248]/70 bg-white/90 p-1.5 shadow-[0_1px_0_rgba(6,69,38,0.08)] dark:border-[#9E8242]/70 dark:bg-[#13241C] print:border-[#B49248]/75 print:bg-white">
                <SchoolLogoImage src={schoolLogoUrl} schoolName={schoolName} size="lg" />
              </div>

              {/* Center: Official Academic Transcript Title */}
              <div className="min-w-0 text-center">
                <p className="font-latin text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#8E6F2E] sm:text-[10px] dark:text-[#D1B878] print:text-[#8E6F2E]">
                  Official Academic Transcript · অফিসিয়াল মার্কশিট
                </p>
                <h3 className="mt-0.5 font-display text-[22px] font-extrabold leading-[1.15] tracking-tight text-[#064526] sm:text-[26px] dark:text-[#EAF4EE] print:text-[#064526]">
                  {schoolName}
                </h3>

                {/* Ornamental Hairline Diamond Divider framing Exam & Session */}
                <div className="mx-auto mt-1.5 flex max-w-[540px] items-center justify-center gap-2.5">
                  <span className="h-px flex-1 bg-[#B49248]/70" />
                  <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0">
                    <polygon points="5,0.5 9.5,5 5,9.5 0.5,5" fill="#B49248" />
                  </svg>
                  <p className="text-[12px] font-bold tracking-wide text-[#064526] sm:text-[12.5px] dark:text-[#8EE8B4] print:text-[#064526]">
                    {exam.name}
                    <span className="mx-2 text-[#B49248]">·</span>
                    শিক্ষাবর্ষ {exam.academicYear || exam.session}
                  </p>
                  <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0">
                    <polygon points="5,0.5 9.5,5 5,9.5 0.5,5" fill="#B49248" />
                  </svg>
                  <span className="h-px flex-1 bg-[#B49248]/70" />
                </div>
              </div>

              <div className="hidden w-12 shrink-0 sm:block print:block" aria-hidden="true" />
            </header>

            {/* Hairline-Ruled Student Dossier Strip */}
            <div className="border-y border-[#064526]/75 bg-white/60 dark:border-[#3D9165]/75 dark:bg-[#112019]/70 print:border-[#064526]/75 print:bg-white/65">
              <dl className="grid grid-cols-1 divide-y divide-[#D6E3DB] text-[11.5px] sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-[#243E31] print:grid-cols-3 print:divide-x print:divide-y-0 print:divide-[#D6E3DB]">
                <div className="flex items-baseline gap-2 px-2.5 py-1.5">
                  <dt className="shrink-0 font-semibold text-[#4B6156] dark:text-[#9AB5A6] print:text-[#4B6156]">
                    শিক্ষার্থীর নাম
                  </dt>
                  <dd className="min-w-0 flex-1 font-display text-[13.5px] font-extrabold text-[#064526] dark:text-[#EAF4EE] print:text-[#064526]">
                    : {student.name}
                  </dd>
                </div>
                <div className="flex items-baseline gap-2 px-2.5 py-1.5">
                  <dt className="shrink-0 font-semibold text-[#4B6156] dark:text-[#9AB5A6] print:text-[#4B6156]">
                    শিক্ষার্থী আইডি
                  </dt>
                  <dd className="font-latin tabular-nums min-w-0 flex-1 font-bold tracking-wide text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                    : {student.studentId}
                  </dd>
                </div>
                <div className="flex items-baseline gap-2 px-2.5 py-1.5">
                  <dt className="shrink-0 font-semibold text-[#4B6156] dark:text-[#9AB5A6] print:text-[#4B6156]">
                    শ্রেণি ও রোল
                  </dt>
                  <dd className="tabular-nums min-w-0 flex-1 font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                    : {student.className} · শাখা {student.section} · রোল {toBengaliDigits(student.roll)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* ══════════ BAND 2: UNIFIED LANDSCAPE MARKS TABLE ══════════ */}
          <div className="flex flex-1 flex-col justify-center gap-2.5 py-0.5">
            <div className="w-full overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse border border-[#064526] text-left text-[11.5px] text-[#0E1B2A] dark:border-[#3D9165] dark:text-[#EAF4EE] print:border-[#064526] print:text-[#0E1B2A]">
                <thead>
                  <tr className="border-b-2 border-[#B49248] bg-[#064526] text-white dark:bg-[#116E3E] print:bg-[#064526]">
                    <th className="w-[5%] border-r border-[#1C5D3D] px-1.5 py-1.5 text-center font-semibold">
                      ক্র.
                    </th>
                    <th className="w-[26%] border-r border-[#1C5D3D] px-2.5 py-1.5 font-semibold">
                      বিষয়ের নাম
                    </th>
                    <th className="w-[33%] border-r border-[#1C5D3D] px-2.5 py-1.5 font-semibold">
                      নম্বর বিভাজন (অংশভিত্তিক)
                    </th>
                    <th className="w-[9%] border-r border-[#1C5D3D] px-1.5 py-1.5 text-center font-semibold">
                      পূর্ণমান
                    </th>
                    <th className="w-[9%] border-r border-[#1C5D3D] px-1.5 py-1.5 text-center font-semibold">
                      প্রাপ্ত
                    </th>
                    <th className="w-[9%] border-r border-[#1C5D3D] px-1.5 py-1.5 text-center font-semibold">
                      পয়েন্ট
                    </th>
                    <th className="w-[9%] px-1.5 py-1.5 text-center font-semibold">গ্রেড</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.map((row, idx) => (
                    <tr
                      key={row.id}
                      className={
                        idx % 2 === 1
                          ? 'bg-[#F6FAF7]/68 dark:bg-[#112019]/75 print:bg-[#F6FAF7]/68'
                          : 'bg-white/60 dark:bg-[#0D1813]/70 print:bg-white/60'
                      }
                    >
                      <td
                        className={`tabular-nums border border-[#C0D2C6] px-1.5 ${cellPadY} text-center font-semibold text-[#52645C] dark:border-[#233D30] dark:text-[#9CB4A7] print:border-[#C0D2C6] print:text-[#52645C]`}
                      >
                        {toBengaliDigits(idx + 1)}
                      </td>
                      <td
                        className={`border border-[#C0D2C6] px-2.5 ${cellPadY} font-bold text-[#0E1B2A] dark:border-[#233D30] dark:text-[#EAF4EE] print:border-[#C0D2C6] print:text-[#0E1B2A]`}
                      >
                        <span>{row.name}</span>
                        {row.isFourthSubject && (
                          <span className="ml-1.5 text-[10px] font-semibold text-[#8E6F2E] dark:text-[#D1B878] print:text-[#8E6F2E]">
                            (৪র্থ বিষয়)
                          </span>
                        )}
                        {row.absent && (
                          <span className="ml-1.5 text-[10px] font-semibold text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]">
                            (অনুপস্থিত)
                          </span>
                        )}
                        {!row.absent && row.failReason && !row.result.passed && (
                          <span className="block text-[10px] font-medium text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]">
                            {row.failReason}
                          </span>
                        )}
                      </td>
                      <td
                        className={`border border-[#C0D2C6] px-2.5 ${cellPadY} text-[11px] text-[#4E6359] dark:border-[#233D30] dark:text-[#9CB4A7] print:border-[#C0D2C6] print:text-[#4E6359]`}
                      >
                        {row.componentBreakdown && row.componentBreakdown.length > 0
                          ? row.componentBreakdown
                              .map(
                                (c) =>
                                  `${c.label}: ${toBengaliDigits(c.obtained)}/${toBengaliDigits(c.fullMarks)}`
                              )
                              .join(' · ')
                          : '—'}
                      </td>
                      <td
                        className={`tabular-nums border border-[#C0D2C6] px-1.5 ${cellPadY} text-center text-[#4E6359] dark:border-[#233D30] dark:text-[#9CB4A7] print:border-[#C0D2C6] print:text-[#4E6359]`}
                      >
                        {toBengaliDigits(row.total)}
                      </td>
                      <td
                        className={`tabular-nums border border-[#C0D2C6] px-1.5 ${cellPadY} text-center font-extrabold text-[#0E1B2A] dark:border-[#233D30] dark:text-[#EAF4EE] print:border-[#C0D2C6] print:text-[#0E1B2A]`}
                      >
                        {toBengaliDigits(row.obtained)}
                      </td>
                      <td
                        className={`tabular-nums border border-[#C0D2C6] px-1.5 ${cellPadY} text-center font-semibold text-[#3B5146] dark:border-[#233D30] dark:text-[#9CB4A7] print:border-[#C0D2C6] print:text-[#3B5146]`}
                      >
                        {formatBengaliGpa(row.result.gpa)}
                      </td>
                      <td
                        className={`border border-[#C0D2C6] px-1.5 ${cellPadY} text-center font-extrabold dark:border-[#233D30] print:border-[#C0D2C6] ${
                          row.result.passed
                            ? 'text-[#064526] dark:text-[#8DF0B8] print:text-[#064526]'
                            : 'text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]'
                        }`}
                      >
                        {row.displayGrade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ══════════ BAND 3: OFFICIAL RESULT SUMMARY STRIP ══════════ */}
            <section
              aria-label="চূড়ান্ত ফলাফলের সারসংক্ষেপ"
              className="border border-[#064526] border-t-2 border-t-[#B49248] bg-[#EFF7F2]/85 dark:border-[#3D9165] dark:border-t-[#B49248] dark:bg-[#142B20]/90 print:border-[#064526] print:border-t-[#B49248] print:bg-[#EFF7F2]/88"
            >
              <div
                className={`grid divide-y divide-[#C4D6CA] text-center sm:divide-x sm:divide-y-0 dark:divide-[#2A493A] print:divide-x print:divide-y-0 print:divide-[#C4D6CA] ${
                  summary.fourthBonus > 0
                    ? 'grid-cols-2 sm:grid-cols-7 print:grid-cols-7'
                    : 'grid-cols-2 sm:grid-cols-6 print:grid-cols-6'
                }`}
              >
                <div className="px-2 py-2">
                  <p className="text-[9.5px] font-semibold text-[#4B6156] dark:text-[#9CB4A7] print:text-[#4B6156]">
                    মোট পূর্ণমান
                  </p>
                  <p className="tabular-nums mt-0.5 font-display text-[15px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                    {toBengaliDigits(totalFull)}
                  </p>
                </div>

                <div className="px-2 py-2">
                  <p className="text-[9.5px] font-semibold text-[#4B6156] dark:text-[#9CB4A7] print:text-[#4B6156]">
                    মোট প্রাপ্ত নম্বর
                  </p>
                  <p className="tabular-nums mt-0.5 font-display text-[15px] font-extrabold text-[#064526] dark:text-[#8DF0B8] print:text-[#064526]">
                    {toBengaliDigits(totalObtained)}
                  </p>
                </div>

                <div className="px-2 py-2">
                  <p className="text-[9.5px] font-semibold text-[#4B6156] dark:text-[#9CB4A7] print:text-[#4B6156]">
                    শতকরা হার
                  </p>
                  <p className="tabular-nums mt-0.5 font-display text-[15px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                    {toBengaliDigits(percentage)}%
                  </p>
                </div>

                {summary.fourthBonus > 0 && (
                  <div className="px-2 py-2">
                    <p className="text-[9.5px] font-semibold text-[#4B6156] dark:text-[#9CB4A7] print:text-[#4B6156]">
                      ৪র্থ বিষয় বোনাস
                    </p>
                    <p className="tabular-nums mt-0.5 font-display text-[15px] font-extrabold text-[#8E6F2E] dark:text-[#E2C887] print:text-[#8E6F2E]">
                      +{formatBengaliGpa(summary.fourthBonus)}
                    </p>
                  </div>
                )}

                <div className="px-2 py-2">
                  <p className="text-[9.5px] font-semibold text-[#4B6156] dark:text-[#9CB4A7] print:text-[#4B6156]">
                    সামগ্রিক গ্রেড
                  </p>
                  <p
                    className={`mt-0.5 font-display text-[17px] font-extrabold leading-tight ${
                      summary.passed
                        ? 'text-[#064526] dark:text-[#8DF0B8] print:text-[#064526]'
                        : 'text-[#B42318] dark:text-[#F87171] print:text-[#B42318]'
                    }`}
                  >
                    {overallLetter}
                  </p>
                </div>

                <div className="bg-[#064526] px-2 py-2 text-white dark:bg-[#116E3E] print:bg-[#064526] print:text-white">
                  <p className="text-[9.5px] font-semibold text-[#DCECE2]">চূড়ান্ত GPA</p>
                  <p className="tabular-nums mt-0.5 font-display text-[18px] font-extrabold leading-tight">
                    {formatBengaliGpa(summary.finalGpa)}
                  </p>
                </div>

                <div className="col-span-2 flex flex-col items-center justify-center px-2 py-2 sm:col-span-1 print:col-span-1">
                  <p className="text-[9.5px] font-semibold text-[#4B6156] dark:text-[#9CB4A7] print:text-[#4B6156]">
                    ফলাফলের অবস্থা
                  </p>
                  <p
                    className={`mt-0.5 font-display text-[13.5px] font-extrabold leading-tight ${
                      summary.passed
                        ? 'text-[#064526] dark:text-[#8DF0B8] print:text-[#064526]'
                        : 'text-[#B42318] dark:text-[#F87171] print:text-[#B42318]'
                    }`}
                  >
                    {summary.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                    <span className="ml-1 font-latin text-[10px] font-bold uppercase tracking-wider opacity-80">
                      {summary.passed ? 'Passed' : 'Failed'}
                    </span>
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* ══════════ BAND 4: ATTESTATION SIGNATURES, SEAL & COLOPHON ══════════ */}
          <div className="mt-auto space-y-1.5 pt-2">
            <footer className="grid grid-cols-3 items-end gap-6 pt-5 text-center text-[11px] dark:text-[#9CB4A7] print:text-[#2F4E3E]">
              <div>
                <div className="mx-auto mb-1 h-px w-40 border-b border-[#064526]/70 dark:border-[#4EA97A]/70 print:border-[#064526]/75" />
                <p className="font-bold text-[#064526] dark:text-[#DCECE3] print:text-[#064526]">
                  শ্রেণি শিক্ষকের স্বাক্ষর
                </p>
                <p className="font-latin text-[8.5px] uppercase tracking-[0.14em] text-[#6B7E74] dark:text-[#8FA89A] print:text-[#6B7E74]">
                  Class Teacher
                </p>
              </div>

              <div>
                <div className="mx-auto mb-1 h-px w-40 border-b border-[#064526]/70 dark:border-[#4EA97A]/70 print:border-[#064526]/75" />
                <p className="font-bold text-[#064526] dark:text-[#DCECE3] print:text-[#064526]">
                  অভিভাবকের স্বাক্ষর
                </p>
                <p className="font-latin text-[8.5px] uppercase tracking-[0.14em] text-[#6B7E74] dark:text-[#8FA89A] print:text-[#6B7E74]">
                  Guardian&apos;s Signature
                </p>
              </div>

              <div className="flex items-end justify-center gap-3">
                <div className="hidden h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full border border-dashed border-[#B49248]/80 text-center text-[7px] font-semibold leading-tight text-[#8E6F2E] sm:flex print:flex dark:border-[#9E8242]/70 dark:text-[#C5AE73] print:border-[#B49248]/80 print:text-[#8E6F2E]">
                  <span>প্রতিষ্ঠানের</span>
                  <span>সিল</span>
                </div>
                <div>
                  <div className="mx-auto mb-1 h-px w-40 border-b border-[#064526]/70 dark:border-[#4EA97A]/70 print:border-[#064526]/75" />
                  <p className="font-bold text-[#064526] dark:text-[#DCECE3] print:text-[#064526]">
                    অধ্যক্ষের স্বাক্ষর ও সিল
                  </p>
                  <p className="font-latin text-[8.5px] uppercase tracking-[0.14em] text-[#6B7E74] dark:text-[#8FA89A] print:text-[#6B7E74]">
                    Principal / Headmaster
                  </p>
                </div>
              </div>
            </footer>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C9D8CE] pt-1 text-[10px] text-[#556A5F] dark:border-[#243E31] dark:text-[#9AB3A5] print:border-[#C9D8CE] print:text-[#556A5F]">
              <span className="font-latin tabular-nums font-medium">
                যাচাইকরণ কোড: VER-{student.roll}026
              </span>
              <span className="text-[9.5px] tracking-wide">
                অফিসিয়াল একাডেমিক ট্রান্সক্রিপ্ট · স্বয়ংক্রিয়ভাবে প্রস্তুতকৃত
              </span>
              <span>প্রকাশের তারিখ: {exam.publishedAt ?? 'প্রকাশিত'}</span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function MarksheetPreviewModal({
  open,
  onClose,
  student,
  exam,
  subjects,
  schoolName,
  schoolLogoUrl,
}: {
  open: boolean;
  onClose: () => void;
  student: StudentRecord;
  exam: ExamRecord;
  subjects: SubjectMark[];
  schoolName: string;
  schoolLogoUrl?: string;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  usePrintPageOrientation(open, 'landscape', 5);

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportSingleElementToPdf(sheetRef.current, {
        filename: `Marksheet_${student.studentId}_${exam.name}`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 6,
        captureWidthPx: 1122,
        captureMinHeightPx: 778,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF ডাউনলোড করা যায়নি।');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="অফিসিয়াল একাডেমিক ট্রান্সক্রিপ্ট (Landscape)"
      subtitle="প্রকাশিত মার্কশিট — একক PDF ডাউনলোড অথবা A4 Landscape প্রিন্ট করুন"
      maxWidth="max-w-[1200px]"
      printable={true}
    >
      <div ref={sheetRef} className="flex flex-col">
        <MarksheetSheet
          student={student}
          exam={exam}
          subjects={subjects}
          schoolName={schoolName}
          schoolLogoUrl={schoolLogoUrl}
        />
      </div>

      {pdfError && (
        <p className="mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
          {pdfError}
        </p>
      )}

      <div className="mt-3.5 flex flex-wrap justify-end gap-2.5 print:hidden">
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownloadPdf()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2 text-[13px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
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
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
        >
          <Printer className="h-4 w-4" />
          প্রিন্ট করুন (A4 Landscape)
        </button>
      </div>
    </ModalShell>
  );
}

export function BulkMarksheetsModal({
  open,
  onClose,
  items,
  exam,
  schoolName,
  schoolLogoUrl,
}: {
  open: boolean;
  onClose: () => void;
  items: Array<{ student: StudentRecord; subjects: SubjectMark[] }>;
  exam: ExamRecord;
  schoolName: string;
  schoolLogoUrl?: string;
}) {
  const sheetRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [downloading, setDownloading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [pdfError, setPdfError] = useState('');
  usePrintPageOrientation(open && items.length > 0, 'landscape', 5);

  if (!open || items.length === 0) return null;

  const handleBulkPdf = async () => {
    const els = sheetRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    if (!els.length) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportElementsToPdf(els, {
        filename: `Marksheets_${exam.name}_${items.length}_students`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 6,
        captureWidthPx: 1122,
        captureMinHeightPx: 778,
        onProgress: (cur, total) => {
          setProgressText(`${toBengaliDigits(cur)} / ${toBengaliDigits(total)}`);
        },
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Bulk PDF তৈরি করা যায়নি।');
    } finally {
      setDownloading(false);
      setProgressText('');
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={`বাল্ক মার্কশিট (${toBengaliDigits(items.length)} জন)`}
      subtitle="প্রতিটি A4 Landscape পৃষ্ঠায় আলাদা শিক্ষার্থীর সম্পূর্ণ মার্কশিট — এক ক্লিকে Bulk PDF অথবা Print করুন"
      maxWidth="max-w-[1200px]"
      printable={true}
    >
      <div className="space-y-6 print:space-y-0">
        <div className="flex flex-wrap justify-end gap-2 print:hidden">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleBulkPdf()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2 text-[13px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {downloading
              ? `PDF তৈরি হচ্ছে ${progressText}...`
              : `Bulk PDF ডাউনলোড (${toBengaliDigits(items.length)})`}
          </button>
          <button
            type="button"
            onClick={() => triggerPrintWithOrientation('landscape', 5)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
          >
            <Printer className="h-4 w-4" />
            সবগুলো প্রিন্ট ({toBengaliDigits(items.length)})
          </button>
        </div>

        {pdfError && (
          <p className="rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
            {pdfError}
          </p>
        )}

        {items.map((item, idx) => (
          <div
            key={item.student.id}
            ref={(el) => {
              sheetRefs.current[idx] = el;
            }}
            className={`flex flex-col ${idx < items.length - 1 ? 'print-page-break' : ''}`}
          >
            <MarksheetSheet
              student={item.student}
              exam={exam}
              subjects={item.subjects}
              schoolName={schoolName}
              schoolLogoUrl={schoolLogoUrl}
            />
          </div>
        ))}
      </div>
    </ModalShell>
  );
}

export function AdmitCardSheet({
  student,
  exam,
  schoolName,
  schoolLogoUrl,
}: {
  student: StudentRecord;
  exam: ExamRecord;
  schoolName: string;
  schoolLogoUrl?: string;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [wmFailed, setWmFailed] = useState(false);
  const classCfg =
    exam.classConfigs?.find(
      (cc) =>
        cc.className === student.className &&
        (cc.sectionName === student.section || cc.sections.includes(student.section))
    ) ?? exam.classConfigs?.find((cc) => cc.className === student.className);
  const filteredRoutine = classCfg
    ? classCfg.subjects.map((sub) => ({
        subject: `${sub.subjectName} (${sub.subjectCode})`,
        date: sub.schedule.date || 'নির্ধারিত হয়নি',
        time:
          sub.schedule.startTime && sub.schedule.endTime
            ? `${sub.schedule.startTime} – ${sub.schedule.endTime}`
            : sub.schedule.duration,
        detail: [
          sub.schedule.mcqTime ? `MCQ: ${sub.schedule.mcqTime}` : '',
          sub.schedule.cqTime ? `CQ: ${sub.schedule.cqTime}` : '',
          sub.schedule.practicalTime ? `ব্যবহারিক: ${sub.schedule.practicalTime}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        room: sub.schedule.room || '—',
        center: sub.schedule.center || exam.examCenter || schoolName,
      }))
    : exam.routine
        .filter((r) => !r.className || r.className === student.className)
        .map((r) => ({
          subject: r.subject,
          date: r.date,
          time: r.time,
          detail: '',
          room: r.room,
          center: r.center || exam.examCenter || schoolName,
        }));

  const verifyId = `ADM-${exam.examCode ?? exam.id.toUpperCase()}-${student.roll}-V${exam.admitVersion ?? 1}`;
  const registrationNo =
    student.registrationNo || `REG-${(exam.academicYear ?? '2026').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))}-${1000 + student.roll * 17}`;
  const showStudentPhoto = isRenderableImageSrc(student.photoUrl) && !photoFailed;
  const showWatermark = isRenderableImageSrc(schoolLogoUrl) && !wmFailed;

  return (
    <div
      className="print-portrait relative overflow-hidden rounded-[16px] border-2 border-[#064526]/30 bg-white p-6 text-[#0E1B2A] break-inside-avoid dark:border-[#2A6244] dark:bg-[#112019] dark:text-[#EAF4EE] print:flex print:min-h-[258mm] print:flex-col print:justify-between print:rounded-none print:border-[2.5px] print:border-[#064526] print:bg-white print:p-6 print:text-[#0E1B2A] print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      {/* Subtle School Logo Watermark */}
      {showWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
        >
          <img
            src={schoolLogoUrl!.trim()}
            alt=""
            onError={() => setWmFailed(true)}
            className="h-[310px] w-[310px] object-contain opacity-[0.09] print:opacity-[0.1]"
          />
        </div>
      )}

      <div className="relative z-10">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#064526] pb-4 dark:border-[#348259] print:border-[#064526]">
          <div className="flex items-start gap-3">
            <SchoolLogoImage src={schoolLogoUrl} schoolName={schoolName} size="md" />
            <div>
              <p className="text-[11px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0] print:text-[#0B6B3A]">
                প্রবেশপত্র · শিক্ষাবর্ষ {exam.academicYear || exam.session}
                {exam.examCode ? ` · ${exam.examCode}` : ''}
              </p>
              <h3 className="mt-0.5 font-display text-[21px] font-extrabold leading-tight text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
                {schoolName}
              </h3>
              <p className="text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{exam.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {showStudentPhoto ? (
              <img
                src={student.photoUrl!.trim()}
                alt={student.name}
                onError={() => setPhotoFailed(true)}
                className="h-[68px] w-[58px] rounded-lg border border-[#B7CEC0] bg-white object-cover dark:border-[#3A8F63] dark:bg-[#112019] print:border-[#B7CEC0] print:bg-white"
              />
            ) : (
              <div className="flex h-[68px] w-[58px] flex-col items-center justify-center rounded-lg border border-dashed border-[#B7CEC0] bg-[#F5FAF7] text-center text-[10px] font-semibold text-[#5B6C64] dark:border-[#315D47] dark:bg-[#162D23] dark:text-[#9CB4A7] print:border-[#B7CEC0] print:bg-[#F5FAF7] print:text-[#5B6C64]">
                <span>শিক্ষার্থীর</span>
                <span>ছবি</span>
              </div>
            )}
            <QrBadgeSvg seed={verifyId} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#CBE0D3] bg-[#F4FAF6]/95 p-3.5 text-[12.5px] dark:border-[#244736] dark:bg-[#162C22]/95 sm:grid-cols-4 print:border-[#CBE0D3] print:bg-[#F4FAF6]">
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">শিক্ষার্থীর নাম</p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{student.name}</p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">Student ID</p>
            <p className="font-latin font-semibold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{student.studentId}</p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">পরীক্ষার রোল নম্বর</p>
            <p className="tabular-nums font-extrabold text-[#064526] dark:text-[#6EE0A0] print:text-[#064526]">{toBengaliDigits(student.roll)}</p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">রেজিস্ট্রেশন নম্বর</p>
            <p className="font-latin font-semibold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{registrationNo}</p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">শ্রেণি ও শাখা</p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {student.className} · {student.section}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">বিভাগ / গ্রুপ</p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{student.group}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">পরীক্ষার কেন্দ্র</p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{exam.examCenter || schoolName}</p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#9BB7A6] dark:border-[#2A533E] print:overflow-visible print:rounded-none print:border-[#9BB7A6]">
          <table className="w-full border-collapse text-left text-[12px] text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
            <thead className="bg-[#E6F4EB] text-[#064526] dark:bg-[#173325] dark:text-[#7CE0A8] print:bg-[#E6F4EB] print:text-[#064526]">
              <tr>
                <th className="border-b border-[#9BB7A6] px-3 py-2 font-bold dark:border-[#2A533E] print:border-[#9BB7A6]">নির্বাচিত বিষয়</th>
                <th className="border-b border-[#9BB7A6] px-3 py-2 font-bold dark:border-[#2A533E] print:border-[#9BB7A6]">তারিখ</th>
                <th className="border-b border-[#9BB7A6] px-3 py-2 font-bold dark:border-[#2A533E] print:border-[#9BB7A6]">সময়</th>
                <th className="border-b border-[#9BB7A6] px-3 py-2 font-bold dark:border-[#2A533E] print:border-[#9BB7A6]">কক্ষ / কেন্দ্র</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE5DF] bg-white/70 dark:divide-[#213A2E] dark:bg-[#112019]/75 print:divide-[#DCE5DF] print:bg-white/70">
              {filteredRoutine.map((r) => (
                <tr key={r.subject}>
                  <td className="px-3 py-2">
                    <p className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">{r.subject}</p>
                    {r.detail && <p className="text-[10.5px] text-[#5B6C64] dark:text-[#9CB4A7] print:text-[#5B6C64]">{r.detail}</p>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-[#52645C] dark:text-[#B3C8BC] print:text-[#52645C]">{r.date}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-[#52645C] dark:text-[#B3C8BC] print:text-[#52645C]">{r.time}</td>
                  <td className="px-3 py-2">
                    <span className="font-semibold text-[#064526] dark:text-[#6EE0A0] print:text-[#064526]">{r.room}</span>
                    {r.center && r.center !== schoolName && (
                      <span className="block text-[10.5px] text-[#5B6C64] dark:text-[#9CB4A7] print:text-[#5B6C64]">{r.center}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 rounded-lg border border-[#D4E6DA] bg-[#F5FAF7]/95 px-3.5 py-2 text-[11.5px] text-[#4C5E56] dark:border-[#244736] dark:bg-[#162C22]/95 dark:text-[#B3C8BC] print:border-[#D4E6DA] print:bg-[#F5FAF7] print:text-[#4C5E56]">
          নির্দেশনা: {exam.instructions}
        </p>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-[#E6EEE9] pt-3 text-[11.5px] text-[#52645C] dark:border-[#213A2E] dark:text-[#9CB4A7] print:border-[#E6EEE9] print:text-[#52645C]">
          <div>
            <p className="font-latin text-[10.5px] text-[#6E8077] dark:text-[#89A596] print:text-[#6E8077]">Verification ID: {verifyId}</p>
            <p className="mt-1 font-semibold">প্রতিষ্ঠানের সিল</p>
          </div>
          <div className="text-right">
            <div className="mb-1 h-5 w-28 border-b border-dashed border-[#8EA396] dark:border-[#557B68] print:border-[#8EA396]" />
            <span className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">অধ্যক্ষের স্বাক্ষর</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdmitCardPreviewModal({
  open,
  onClose,
  student,
  exam,
  schoolName,
  schoolLogoUrl,
}: {
  open: boolean;
  onClose: () => void;
  student: StudentRecord;
  exam: ExamRecord;
  schoolName: string;
  schoolLogoUrl?: string;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  usePrintPageOrientation(open, 'portrait', 7);

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportSingleElementToPdf(sheetRef.current, {
        filename: `Admit_Card_${student.studentId}_${exam.name}`,
        orientation: 'portrait',
        format: 'a4',
        marginMm: 8,
        alignTop: true,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF ডাউনলোড করা যায়নি।');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="পরীক্ষার প্রবেশপত্র প্রিভিউ"
      subtitle="A4 প্রিন্ট ও একক PDF ডাউনলোডের জন্য প্রস্তুত অফিসিয়াল প্রবেশপত্র"
      maxWidth="max-w-[760px]"
      printable={true}
    >
      <div ref={sheetRef}>
        <AdmitCardSheet
          student={student}
          exam={exam}
          schoolName={schoolName}
          schoolLogoUrl={schoolLogoUrl}
        />
      </div>

      {pdfError && (
        <p className="mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
          {pdfError}
        </p>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2 print:hidden">
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownloadPdf()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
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
          onClick={() => triggerPrintWithOrientation('portrait', 7)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
        >
          <Printer className="h-4 w-4" />
          প্রিন্ট করুন (A4)
        </button>
      </div>
    </ModalShell>
  );
}

export function NoticeBoardPanel({
  title,
  subtitle,
  scope,
  canManage,
  authorName,
  audienceFilter,
}: {
  title: string;
  subtitle: string;
  scope: 'platform' | 'institution' | 'all';
  canManage: boolean;
  authorName: string;
  audienceFilter?: string;
}) {
  const { notices, addNotice, updateNotice, deleteNotice } = usePortal();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('সকল');
  const [showCreate, setShowCreate] = useState(false);
  const [activeNotice, setActiveNotice] = useState<NoticeRecord | null>(null);
  const [toast, setToast] = useState('');
  const [formError, setFormError] = useState('');

  const [formTitle, setFormTitle] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formCat, setFormCat] = useState<NoticeRecord['category']>('সাধারণ');
  const [selectedAudiences, setSelectedAudiences] = useState<string[]>([...ALL_NOTICE_AUDIENCES]);
  const [formStatus, setFormStatus] = useState<NoticeRecord['status']>('Published');
  const [formAttachment, setFormAttachment] = useState('');
  const [formExpires, setFormExpires] = useState('');

  const filtered = notices.filter((n) => {
    if (scope !== 'all' && n.scope !== scope) return false;
    if (!canManage && n.status !== 'Published') return false;
    if (category !== 'সকল' && n.category !== category) return false;
    if (!matchesNoticeAudience(n, audienceFilter)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  const toggleAudience = (label: string) => {
    setFormError('');
    setSelectedAudiences((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const allAudiencesSelected = ALL_NOTICE_AUDIENCES.every((lbl) =>
    selectedAudiences.includes(lbl)
  );

  const handleToggleAllAudiences = () => {
    setFormError('');
    if (allAudiencesSelected) {
      setSelectedAudiences([]);
    } else {
      setSelectedAudiences([...ALL_NOTICE_AUDIENCES]);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formBody.trim()) return;
    if (selectedAudiences.length === 0) {
      setFormError('অনুগ্রহ করে অন্তত একটি প্রাপক ক্যাটাগরি নির্বাচন করুন।');
      return;
    }
    const orderedAudiences = ALL_NOTICE_AUDIENCES.filter((lbl) =>
      selectedAudiences.includes(lbl)
    );
    addNotice({
      title: formTitle.trim(),
      body: formBody.trim(),
      category: formCat,
      scope: scope === 'platform' ? 'platform' : 'institution',
      targetAudience: formatNoticeAudiences(orderedAudiences),
      targetAudiences: orderedAudiences,
      publishedAt: 'আজ',
      expiresAt: formExpires || undefined,
      status: formStatus,
      attachment: formAttachment || undefined,
      author: authorName,
    });
    setFormTitle('');
    setFormBody('');
    setFormAttachment('');
    setFormExpires('');
    setFormError('');
    setSelectedAudiences([...ALL_NOTICE_AUDIENCES]);
    setShowCreate(false);
    setToast('নতুন নোটিশ সফলভাবে সংরক্ষিত হয়েছে।');
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          canManage ? (
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setShowCreate(true);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
            >
              <Plus className="h-4 w-4" />
              নতুন নোটিশ তৈরি
            </button>
          ) : undefined
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#1E5338] dark:bg-[#123322] dark:text-[#7CE0A8]">
          <CheckCircle2 className="h-4 w-4" />
          {toast}
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7D74] dark:text-[#88A596]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নোটিশ খুঁজুন..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2.5 pl-10 pr-3.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:placeholder:text-[#6E8B7C]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#1B2B25] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE]"
        >
          {['সকল', 'পরীক্ষা', 'একাডেমিক', 'ছুটি', 'সভা', 'সাধারণ', 'সিস্টেম'].map((c) => (
            <option key={c} value={c}>
              ক্যাটাগরি: {c}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {sorted.length === 0 ? (
          <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14.5px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7]">
            কোনো নোটিশ পাওয়া যায়নি।
          </div>
        ) : (
          sorted.map((notice) => {
            const audienceLabels = resolveNoticeAudiences(notice);
            return (
              <article
                key={notice.id}
                className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 transition-colors hover:border-[#B6CFC0] dark:border-[#233D30] dark:bg-[#112019] dark:hover:border-[#34614B]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      {notice.pinned && (
                        <span className="inline-flex items-center gap-1 font-bold text-[#064526] dark:text-[#6EE0A0]">
                          <Pin className="h-3.5 w-3.5" />
                          পিন করা
                        </span>
                      )}
                      <span className="font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                        {notice.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{notice.publishedAt}</span>
                    </div>
                    <h3 className="mt-1.5 font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {notice.title}
                    </h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-[#4E6057] dark:text-[#B3C8BC]">
                      {notice.body}
                    </p>
                    {audienceLabels.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="font-semibold text-[#5B6C64] dark:text-[#89A596]">প্রাপক:</span>
                        {audienceLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="rounded-md border border-[#CBE0D3] bg-[#F2F8F4] px-2 py-0.5 font-semibold text-[#064526] dark:border-[#274B39] dark:bg-[#162C22] dark:text-[#7CE0A8]"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <StatusBadge status={notice.status} />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F4F1] pt-3 dark:border-[#1E352A]">
                  <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
                    <button
                      type="button"
                      onClick={() => setActiveNotice(notice)}
                      className="cursor-pointer font-bold text-[#064526] hover:underline dark:text-[#6EE0A0]"
                    >
                      বিস্তারিত দেখুন
                    </button>
                    {notice.attachment && (
                      <button
                        type="button"
                        onClick={() => setToast(`সংযুক্তি: ${notice.attachment}`)}
                        className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#52645C] hover:text-[#064526] dark:text-[#9CB4A7] dark:hover:text-[#7CE0A8]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {notice.attachment}
                      </button>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateNotice(notice.id, { pinned: !notice.pinned })}
                        className="cursor-pointer rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold text-[#3B4C44] hover:bg-[#F2F8F4] dark:border-[#284839] dark:text-[#C5D8CE] dark:hover:bg-[#1B3429]"
                      >
                        {notice.pinned ? 'আনপিন' : 'পিন করুন'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNotice(notice.id)}
                        aria-label={`মুছুন: ${notice.title}`}
                        className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#5D2926] dark:text-[#FCA5A5] dark:hover:bg-[#3A1918]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      <ModalShell
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="নতুন নোটিশ তৈরি করুন"
        subtitle="নির্বাচিত প্রাপক ক্যাটাগরিগুলোর ড্যাশবোর্ডেই কেবল এই নোটিশটি প্রদর্শিত হবে।"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
              শিরোনাম *
            </label>
            <input
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="নোটিশের শিরোনাম লিখুন"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
              বিস্তারিত বিবরণ *
            </label>
            <textarea
              required
              rows={3}
              value={formBody}
              onChange={(e) => setFormBody(e.target.value)}
              placeholder="নোটিশের বিস্তারিত তথ্য..."
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                ক্যাটাগরি
              </label>
              <select
                value={formCat}
                onChange={(e) => setFormCat(e.target.value as NoticeRecord['category'])}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                {(['পরীক্ষা', 'একাডেমিক', 'ছুটি', 'সভা', 'সাধারণ', 'সিস্টেম'] as const).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                অবস্থা
              </label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as NoticeRecord['status'])}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              >
                <option value="Published">প্রকাশ করুন</option>
                <option value="Draft">খসড়া হিসেবে রাখুন</option>
                <option value="Scheduled">নির্ধারিত সময়</option>
              </select>
            </div>
          </div>

          {/* Multi-Select Recipient Audience Checkboxes */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                প্রাপক নির্বাচন (একাধিক নির্বাচন করুন) *
              </label>
              <button
                type="button"
                onClick={handleToggleAllAudiences}
                className="cursor-pointer text-[12px] font-bold text-[#064526] hover:underline dark:text-[#6EE0A0]"
              >
                {allAudiencesSelected ? 'সব বাতিল করুন' : 'সবাইকে নির্বাচন করুন'}
              </button>
            </div>
            <div
              role="group"
              aria-label="নোটিশের প্রাপক ক্যাটাগরি"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {NOTICE_AUDIENCE_OPTIONS.map((opt) => {
                const checked = selectedAudiences.includes(opt.label);
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors ${
                      checked
                        ? 'border-[#064526] bg-[#EDF8F1] text-[#064526] dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#8BE6B3]'
                        : 'border-[#D4DFD8] bg-white text-[#3B4C44] hover:bg-[#F5FAF7] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#B5CABE] dark:hover:bg-[#152920]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAudience(opt.label)}
                      className="h-4 w-4 cursor-pointer accent-[#064526]"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#5B6C64] dark:text-[#89A596]">
              নির্বাচিত ({toBengaliDigits(selectedAudiences.length)}/{toBengaliDigits(ALL_NOTICE_AUDIENCES.length)}):{' '}
              {selectedAudiences.length > 0 ? selectedAudiences.join(', ') : 'কোনোটি নির্বাচিত নয়'}
            </p>
            {formError && (
              <p className="mt-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-1.5 text-[12.5px] font-semibold text-[#B42318] dark:border-[#632D2A] dark:bg-[#3A1918] dark:text-[#FCA5A5]">
                {formError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                মেয়াদ (ঐচ্ছিক)
              </label>
              <input
                value={formExpires}
                onChange={(e) => setFormExpires(e.target.value)}
                placeholder="৩০ মার্চ ২০২৬"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                সংযুক্তি ফাইলের নাম (ঐচ্ছিক)
              </label>
              <input
                value={formAttachment}
                onChange={(e) => setFormAttachment(e.target.value)}
                placeholder="notice_2026.pdf"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold text-[#3B4C44] dark:border-[#284839] dark:text-[#C5D8CE] dark:hover:bg-[#1B3429]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
            >
              সংরক্ষণ করুন
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(activeNotice)}
        onClose={() => setActiveNotice(null)}
        title={activeNotice?.title ?? ''}
        subtitle={
          activeNotice
            ? `${activeNotice.category} · ${formatNoticeAudiences(resolveNoticeAudiences(activeNotice)) || activeNotice.targetAudience} · ${activeNotice.publishedAt}`
            : undefined
        }
      >
        {activeNotice && (
          <div className="space-y-4 text-[14.5px] leading-relaxed text-[#3B4C44] dark:text-[#C5D8CE]">
            <p>{activeNotice.body}</p>
            <div className="rounded-xl bg-[#F5FAF7] p-3.5 text-[12.5px] text-[#52645C] dark:bg-[#162B22] dark:text-[#9CB4A7]">
              <p>
                প্রকাশক:{' '}
                <strong className="text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {activeNotice.author}
                </strong>
              </p>
              {activeNotice.expiresAt && <p className="mt-1">মেয়াদ: {activeNotice.expiresAt}</p>}
              {activeNotice.attachment && <p className="mt-1">সংযুক্তি: {activeNotice.attachment}</p>}
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

export function AuditLogPanel({
  title,
  subtitle,
  scope,
}: {
  title: string;
  subtitle: string;
  scope: 'platform' | 'institution';
}) {
  const { auditLogs } = usePortal();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('সকল');
  const [onlySuspicious, setOnlySuspicious] = useState(false);
  const [selected, setSelected] = useState<AuditLogRecord | null>(null);

  const filtered = auditLogs.filter((log) => {
    if (scope === 'institution' && log.scope !== 'institution') return false;
    if (category !== 'সকল' && log.category !== category) return false;
    if (onlySuspicious && !log.suspicious) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        log.actor.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExport = () => {
    exportRowsToCsv(
      `academia_audit_${scope}.csv`,
      ['সময়', 'ব্যবহারকারী', 'কাজ', 'ধরন', 'বিস্তারিত', 'IP', 'ডিভাইস'],
      filtered.map((l) => [l.timestamp, l.actor, l.action, l.category, l.detail, l.ipAddress, l.device])
    );
  };

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#CFDAD3] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1A3126]"
          >
            <Download className="h-4 w-4" />
            CSV ডাউনলোড
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7D74] dark:text-[#89A596]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ব্যবহারকারী বা কার্যক্রম খুঁজুন..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2.5 pl-10 pr-3.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:placeholder:text-[#6E8B7C]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE]"
        >
          {['সকল', 'অনুমোদন', 'নিরাপত্তা', 'নম্বর', 'ফলাফল', 'ব্যবহারকারী', 'কাঠামো'].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#3B4C44] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#C5D8CE]">
          <input
            type="checkbox"
            checked={onlySuspicious}
            onChange={(e) => setOnlySuspicious(e.target.checked)}
            className="accent-[#B42318]"
          />
          সন্দেহজনক লগ
        </label>
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <table className="w-full min-w-[760px] text-left text-[13.5px]">
          <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <tr>
              <th className="px-4 py-3 font-semibold">তারিখ ও সময়</th>
              <th className="px-4 py-3 font-semibold">ব্যবহারকারী</th>
              <th className="px-4 py-3 font-semibold">কার্যক্রম</th>
              <th className="px-4 py-3 font-semibold">বিস্তারিত</th>
              <th className="px-4 py-3 font-semibold">IP ও ডিভাইস</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {filtered.map((log) => (
              <tr
                key={log.id}
                onClick={() => setSelected(log)}
                className="cursor-pointer transition-colors hover:bg-[#F7FBF8] dark:hover:bg-[#172C22]"
              >
                <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                  {log.timestamp}
                </td>
                <td className="px-4 py-3 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  <span>{log.actor}</span>
                  {log.actorRoleLabel && (
                    <span className="ml-1.5 inline-flex rounded bg-[#E9F5EE] px-1.5 py-0.5 text-[10.5px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#7CE0A8]">
                      {log.actorRoleLabel}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`font-semibold ${
                      log.suspicious
                        ? 'text-[#B42318] dark:text-[#FCA5A5]'
                        : 'text-[#064526] dark:text-[#6EE0A0]'
                    }`}
                  >
                    {log.action}
                  </span>
                </td>
                <td className="max-w-[300px] truncate px-4 py-3 text-[#4E6057] dark:text-[#B3C8BC]">
                  {log.detail}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-latin text-[12px] text-[#5B6C64] dark:text-[#89A596]">
                  {log.ipAddress} · {log.device}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ModalShell
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="অডিট লগের বিস্তারিত"
        subtitle={selected?.timestamp}
      >
        {selected && (
          <div className="space-y-3 text-[14px]">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F5FAF7] p-4 dark:bg-[#162B22]">
              <div>
                <p className="text-[11px] text-[#64756D] dark:text-[#89A596]">ব্যবহারকারী</p>
                <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.actor}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64756D] dark:text-[#89A596]">ধরন</p>
                <p className="font-bold text-[#064526] dark:text-[#6EE0A0]">{selected.category}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64756D] dark:text-[#89A596]">IP Address</p>
                <p className="font-latin font-semibold">{selected.ipAddress}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#64756D] dark:text-[#89A596]">ডিভাইস</p>
                <p className="font-latin font-semibold">{selected.device}</p>
              </div>
            </div>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{selected.action}</p>
            <p className="text-[#4E6057] dark:text-[#B3C8BC]">{selected.detail}</p>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

