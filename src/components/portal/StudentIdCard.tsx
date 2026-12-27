import { Download, Loader2, Printer, Scissors, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SchoolSettings, StudentRecord } from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import { isRenderableImageSrc } from '../../utils/imageUpload';
import { exportElementsToPdf, exportSingleElementToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import { SchoolLogoImage, UserAvatarPhoto } from './MediaAvatar';
import { QrBadgeSvg } from './PortalUI';

export interface StudentIdCardSheetProps {
  student: StudentRecord;
  settings: Pick<
    SchoolSettings,
    'schoolName' | 'address' | 'phone' | 'email' | 'eiin' | 'logoUrl' | 'academicYear'
  >;
}

/**
 * Front side of the Official Student ID Card.
 */
export function StudentIdCardFront({ student, settings }: StudentIdCardSheetProps) {
  const [wmFailed, setWmFailed] = useState(false);
  const showWatermark = isRenderableImageSrc(settings.logoUrl) && !wmFailed;
  const sessionLabel = student.academicYear || student.session || settings.academicYear || '২০২৬';
  const bloodGroup = (student as StudentRecord & { bloodGroup?: string }).bloodGroup;

  return (
    <article
      className="relative flex h-full min-h-[452px] w-full flex-col justify-between overflow-hidden rounded-[18px] border-2 border-[#064526] bg-white text-[#0E1B2A] shadow-sm dark:border-[#2C724D] dark:bg-[#112019] dark:text-[#EAF4EE] print:rounded-[14px] print:border-[2px] print:border-[#064526] print:bg-white print:text-[#0E1B2A] print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      {/* Subtle School Logo Watermark */}
      {showWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
        >
          <img
            src={settings.logoUrl!.trim()}
            alt=""
            onError={() => setWmFailed(true)}
            className="h-[190px] w-[190px] object-contain opacity-[0.08] print:opacity-[0.09]"
          />
        </div>
      )}

      {/* Top Official Emerald Banner */}
      <div className="relative z-10 bg-[#064526] px-4 py-3 text-center text-white">
        <div className="flex items-center justify-center gap-2.5">
          <div className="shrink-0 rounded-xl bg-white p-1 shadow-sm">
            <SchoolLogoImage src={settings.logoUrl} schoolName={settings.schoolName} size="sm" />
          </div>
          <div className="min-w-0 text-left">
            <h3 className="font-display text-[14.5px] font-extrabold leading-snug text-white">
              {settings.schoolName}
            </h3>
            {settings.address && (
              <p className="truncate text-[10px] font-medium text-[#CFEAD9]">{settings.address}</p>
            )}
            {settings.eiin && (
              <p className="font-latin text-[9.5px] font-semibold text-[#A7DFBD]">
                EIIN: {settings.eiin}
              </p>
            )}
          </div>
        </div>
        <div className="mt-2 inline-block rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-bold tracking-wide text-white">
          শিক্ষার্থী পরিচয়পত্র · সম্মুখভাগ (FRONT)
        </div>
      </div>

      {/* Student Photo + Identity */}
      <div className="relative z-10 flex-1 px-4 pb-3 pt-3.5">
        <div className="flex flex-col items-center text-center">
          <div className="rounded-2xl border-[3px] border-[#064526]/25 bg-[#F4FAF6] p-1 dark:border-[#347853] dark:bg-[#173025] print:border-[#064526]/30 print:bg-[#F4FAF6]">
            <UserAvatarPhoto src={student.photoUrl} name={student.name} size="lg" tone="mint" />
          </div>
          <h4 className="mt-2 font-display text-[18px] font-extrabold leading-tight text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
            {student.name}
          </h4>
          <p className="font-latin mt-0.5 rounded-md bg-[#EDF8F1] px-2.5 py-0.5 text-[11px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#9BE8BC] print:bg-[#EDF8F1] print:text-[#064526]">
            ID: {student.studentId}
          </p>
        </div>

        <dl className="mt-3 divide-y divide-[#E6EEE9] rounded-xl border border-[#DCE5DF] bg-[#F8FBF9]/80 px-3 text-[11.5px] dark:divide-[#213B2E] dark:border-[#244133] dark:bg-[#0D1A14]/80 print:divide-[#E6EEE9] print:border-[#DCE5DF] print:bg-[#F8FBF9]/80">
          <div className="flex items-center justify-between gap-2 py-1.5">
            <dt className="font-semibold text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              শ্রেণি ও শাখা
            </dt>
            <dd className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {student.className} · শাখা {student.section}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-1.5">
            <dt className="font-semibold text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              রোল নম্বর
            </dt>
            <dd className="tabular-nums font-extrabold text-[#064526] dark:text-[#6EE0A0] print:text-[#064526]">
              {toBengaliDigits(student.roll)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-1.5">
            <dt className="font-semibold text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              বিভাগ / শিক্ষাবর্ষ
            </dt>
            <dd className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {student.group || 'সাধারণ'} · {sessionLabel}
            </dd>
          </div>
          {student.fatherName && (
            <div className="flex items-center justify-between gap-2 py-1.5">
              <dt className="font-semibold text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
                পিতার নাম
              </dt>
              <dd className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                {student.fatherName}
              </dd>
            </div>
          )}
          {bloodGroup && (
            <div className="flex items-center justify-between gap-2 py-1.5">
              <dt className="font-semibold text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
                রক্তের গ্রুপ
              </dt>
              <dd className="font-latin font-extrabold text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]">
                {bloodGroup}
              </dd>
            </div>
          )}
        </dl>

        {/* Signature Row */}
        <div className="mt-3.5 flex items-end justify-between gap-2 border-t border-[#E6EEE9] pt-2.5 dark:border-[#213B2E] print:border-[#E6EEE9]">
          <div className="text-[9.5px] leading-snug text-[#5B6C64] dark:text-[#9CB4A7] print:text-[#5B6C64]">
            <p className="font-bold text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
              বৈধ শিক্ষার্থী কার্ড
            </p>
            <p className="font-latin">Session {sessionLabel}</p>
          </div>
          <div className="text-center">
            <div className="mb-1 h-4 w-24 border-b border-dashed border-[#064526]/60 dark:border-[#6EE0A0]/60 print:border-[#064526]/60" />
            <span className="text-[10px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              অধ্যক্ষের স্বাক্ষর
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Accent Strip */}
      <div className="relative z-10 flex items-center justify-between bg-[#064526] px-4 py-1.5 text-[9.5px] font-semibold text-[#DCEFE3]">
        <span>জরুরি: {settings.phone || 'অফিসে যোগাযোগ'}</span>
        <span>শিক্ষাবর্ষ {sessionLabel}</span>
      </div>
    </article>
  );
}

/**
 * Back side of the Official Student ID Card.
 */
export function StudentIdCardBack({ student, settings }: StudentIdCardSheetProps) {
  const [wmFailed, setWmFailed] = useState(false);
  const showWatermark = isRenderableImageSrc(settings.logoUrl) && !wmFailed;
  const sessionLabel = student.academicYear || student.session || settings.academicYear || '২০২৬';
  const bloodGroup = (student as StudentRecord & { bloodGroup?: string }).bloodGroup;
  const validityYear = (() => {
    const eng = sessionLabel.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
    const match = eng.match(/\d{4}/);
    return match ? `৩১ ডিসেম্বর ${toBengaliDigits(match[0])}` : `শিক্ষাবর্ষ ${sessionLabel}`;
  })();

  return (
    <article
      className="relative flex h-full min-h-[452px] w-full flex-col justify-between overflow-hidden rounded-[18px] border-2 border-[#064526] bg-white text-[#0E1B2A] shadow-sm dark:border-[#2C724D] dark:bg-[#112019] dark:text-[#EAF4EE] print:rounded-[14px] print:border-[2px] print:border-[#064526] print:bg-white print:text-[#0E1B2A] print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      {/* Subtle School Logo Watermark */}
      {showWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
        >
          <img
            src={settings.logoUrl!.trim()}
            alt=""
            onError={() => setWmFailed(true)}
            className="h-[190px] w-[190px] object-contain opacity-[0.08] print:opacity-[0.09]"
          />
        </div>
      )}

      {/* Top Back Header */}
      <div className="relative z-10 bg-[#0B5A33] px-4 py-2.5 text-center text-white">
        <div className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-bold tracking-wide text-white">
          শিক্ষার্থী পরিচয়পত্র · পিছনভাগ (BACK)
        </div>
        <h3 className="mt-1 font-display text-[13.5px] font-extrabold leading-snug text-white">
          নির্দেশাবলি ও জরুরি যোগাযোগ
        </h3>
      </div>

      {/* Back Body */}
      <div className="relative z-10 flex flex-1 flex-col justify-between gap-3 px-4 py-3.5 text-[11px]">
        {/* Emergency & Guardian Details */}
        <div className="rounded-xl border border-[#DCE5DF] bg-[#F8FBF9]/85 p-3 dark:border-[#244133] dark:bg-[#0D1A14]/85 print:border-[#DCE5DF] print:bg-[#F8FBF9]/85">
          <p className="mb-1.5 text-[10.5px] font-extrabold text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
            জরুরি তথ্য ও অভিভাবকের যোগাযোগ
          </p>
          <dl className="space-y-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">অভিভাবকের ফোন:</dt>
              <dd className="font-latin font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                {student.guardianPhone || '—'}
              </dd>
            </div>
            {student.motherName && (
              <div className="flex justify-between gap-2">
                <dt className="text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">মাতার নাম:</dt>
                <dd className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
                  {student.motherName}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">রক্তের গ্রুপ:</dt>
              <dd className="font-latin font-extrabold text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]">
                {bloodGroup || 'উল্লেখ নেই'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">মেয়াদকাল:</dt>
              <dd className="font-bold text-[#064526] dark:text-[#6EE0A0] print:text-[#064526]">
                {validityYear}
              </dd>
            </div>
          </dl>
        </div>

        {/* Rules List */}
        <div className="space-y-1 rounded-xl border border-[#E6EEE9] bg-white/80 p-3 dark:border-[#213B2E] dark:bg-[#14251D]/80 print:border-[#E6EEE9] print:bg-white/80">
          <p className="text-[10.5px] font-extrabold text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
            ব্যবহারের নিয়মাবলি
          </p>
          <ul className="list-disc space-y-1 pl-4 text-[10px] leading-relaxed text-[#3B5146] dark:text-[#B3C8BC] print:text-[#3B5146]">
            <li>প্রতিষ্ঠানে অবস্থানকালে এই পরিচয়পত্র সঙ্গে রাখা বাধ্যতামূলক।</li>
            <li>এই কার্ডটি হস্তান্তরযোগ্য নয় এবং শুধুমাত্র উল্লিখিত শিক্ষার্থীর জন্য প্রযোজ্য।</li>
            <li>কার্ডটি হারিয়ে গেলে তাৎক্ষণিকভাবে বিদ্যালয় অফিসে জানাতে হবে।</li>
          </ul>
        </div>

        {/* Lost & Found Notice */}
        <div className="rounded-lg border border-dashed border-[#064526]/45 bg-[#EDF8F1]/85 px-3 py-2 text-center text-[10px] font-semibold leading-snug text-[#064526] dark:border-[#3A8F63]/60 dark:bg-[#163626]/85 dark:text-[#8DF0B8] print:border-[#064526]/45 print:bg-[#EDF8F1]/85 print:text-[#064526]">
          এই কার্ডটি কোথাও পাওয়া গেলে অনুগ্রহ করে বিদ্যালয় অফিসে ফেরত দিন।
          <span className="mt-0.5 block font-latin text-[9px] font-medium opacity-85">
            If found, please return to the school office.
          </span>
        </div>

        {/* QR Verification & School Contact */}
        <div className="flex items-center justify-between gap-2.5 border-t border-[#E6EEE9] pt-2.5 dark:border-[#213B2E] print:border-[#E6EEE9]">
          <div className="min-w-0 flex-1 text-[9.5px] leading-snug text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
            <p className="truncate font-extrabold text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
              {settings.schoolName}
            </p>
            {settings.address && <p className="truncate">{settings.address}</p>}
            {settings.phone && <p className="font-latin font-semibold">ফোন: {settings.phone}</p>}
            {settings.email && <p className="font-latin truncate">{settings.email}</p>}
            {settings.eiin && <p className="font-latin font-semibold">EIIN: {settings.eiin}</p>}
          </div>
          <div className="shrink-0 text-center">
            <QrBadgeSvg seed={`ID-${student.studentId}-${sessionLabel}`} />
            <p className="font-latin mt-0.5 text-[8.5px] font-bold text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              {student.studentId}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Accent Strip */}
      <div className="relative z-10 flex items-center justify-between bg-[#0B5A33] px-4 py-1.5 text-[9.5px] font-semibold text-[#DCEFE3]">
        <span>শিক্ষাবর্ষ: {student.academicYear || student.session || sessionLabel}</span>
        <span>যাচাইকৃত রেকর্ড</span>
      </div>
    </article>
  );
}

/**
 * Combined Front + Back Student ID Card laid out SIDE-BY-SIDE inside ONE A4 Landscape page,
 * ready to print, cut along the dashed guide, and fold/laminate.
 */
export function StudentIdCardSheet({ student, settings }: StudentIdCardSheetProps) {
  return (
    <div
      className="print-landscape mx-auto w-full max-w-[820px] rounded-2xl border border-[#D4E6DA] bg-white p-5 text-[#0E1B2A] shadow-sm dark:border-[#244133] dark:bg-[#0D1913] dark:text-[#EAF4EE] print:max-w-none print:rounded-none print:border-0 print:bg-white print:p-6 print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      <div className="mb-3 flex items-center justify-between border-b border-dashed border-[#9BB7A6] pb-2 text-[10.5px] font-semibold text-[#52645C] dark:border-[#2C4F3E] dark:text-[#9CB4A7] print:border-[#9BB7A6] print:text-[#52645C]">
        <span className="inline-flex items-center gap-1.5">
          <Scissors className="h-3.5 w-3.5" />
          কাটার দাগ বরাবর কেটে দুই পাশ একত্রে ল্যামিনেট করুন
        </span>
        <span className="font-latin">
          {student.name} · {student.studentId}
        </span>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 print:grid-cols-2 print:gap-6">
        <div className="rounded-[20px] border border-dashed border-[#8EA999] p-2 dark:border-[#345C48] print:border-[#8EA999]">
          <StudentIdCardFront student={student} settings={settings} />
        </div>
        <div className="rounded-[20px] border border-dashed border-[#8EA999] p-2 dark:border-[#345C48] print:border-[#8EA999]">
          <StudentIdCardBack student={student} settings={settings} />
        </div>
      </div>
    </div>
  );
}

/**
 * Single Student ID Card Preview Modal (Front + Back side-by-side on ONE A4 Landscape page).
 */
export function StudentIdCardModal({
  student,
  settings,
  onClose,
}: {
  student: StudentRecord | null;
  settings: StudentIdCardSheetProps['settings'];
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  usePrintPageOrientation(Boolean(student), 'landscape', 5);

  if (!student) return null;

  const handleDownloadPdf = async () => {
    if (!cardRef.current) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportSingleElementToPdf(cardRef.current, {
        filename: `ID_Card_${student.studentId}_${student.name}`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 12,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF ডাউনলোড করা যায়নি।');
    } finally {
      setDownloading(false);
    }
  };

  const modal = (
    <div
      className="print-modal-portal fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/65 p-4 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="শিক্ষার্থী ID কার্ড প্রিভিউ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-[#DCE5DF] bg-white shadow-2xl dark:border-[#243E31] dark:bg-[#112019] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none">
        <div className="flex items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-3.5 dark:border-[#233D30] print:hidden">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              শিক্ষার্থী ID কার্ড (সম্মুখ ও পিছনভাগ)
            </h3>
            <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              {student.name} · {student.studentId} — এক A4 পৃষ্ঠায় পাশাপাশি প্রিন্ট ও PDF প্রস্তুত
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ID কার্ড বন্ধ করুন"
            className="cursor-pointer rounded-lg p-1.5 text-[#5B6C64] hover:bg-[#F2F7F4] dark:text-[#9CB4A7] dark:hover:bg-[#1C3328]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto bg-[#F1F6F3] p-5 dark:bg-[#0B1510] print:overflow-visible print:bg-white print:p-0">
          <div className="print-card-page print-landscape flex justify-center">
            <div ref={cardRef} className="w-full max-w-[820px] print:max-w-none">
              <StudentIdCardSheet student={student} settings={settings} />
            </div>
          </div>
          {pdfError && (
            <p className="mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-center text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
              {pdfError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E6EEE9] bg-white px-5 py-3.5 dark:border-[#233D30] dark:bg-[#112019] print:hidden">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2 text-[13px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {downloading ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড (A4)'}
          </button>
          <button
            type="button"
            onClick={() => triggerPrintWithOrientation('landscape', 5)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
          >
            <Printer className="h-4 w-4" />
            প্রিন্ট করুন (A4 Landscape)
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document === 'undefined' ? modal : createPortal(modal, document.body);
}

/**
 * Bulk Student ID Cards Modal: renders ONE student's Front + Back pair side-by-side
 * per A4 Landscape page, supporting one-click Bulk PDF and Bulk Print.
 */
export function BulkStudentIdCardsModal({
  students,
  settings,
  onClose,
}: {
  students: StudentRecord[] | null;
  settings: StudentIdCardSheetProps['settings'];
  onClose: () => void;
}) {
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [downloading, setDownloading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [pdfError, setPdfError] = useState('');
  usePrintPageOrientation(Boolean(students && students.length > 0), 'landscape', 5);

  if (!students || students.length === 0) return null;

  const handleBulkPdf = async () => {
    const els = cardRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    if (!els.length) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportElementsToPdf(els, {
        filename: `Student_ID_Cards_Front_Back_${students.length}_students`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 12,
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

  const modal = (
    <div
      className="print-modal-portal fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/65 p-4 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="বাল্ক শিক্ষার্থী ID কার্ড"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-[980px] flex-col overflow-hidden rounded-2xl border border-[#DCE5DF] bg-[#F4F8F5] shadow-2xl dark:border-[#233D30] dark:bg-[#0B1510] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5DF] bg-white px-5 py-3.5 dark:border-[#233D30] dark:bg-[#112019] print:hidden">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              বাল্ক শিক্ষার্থী ID কার্ড ({toBengaliDigits(students.length)} জন)
            </h3>
            <p className="text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
              প্রতিটি A4 পৃষ্ঠায় একজন শিক্ষার্থীর সম্মুখ ও পিছনভাগ পাশাপাশি — এক ক্লিকে Bulk PDF অথবা Print করুন
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleBulkPdf()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2 text-[13px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {downloading
                ? `PDF তৈরি হচ্ছে ${progressText}...`
                : `Bulk PDF ডাউনলোড (${toBengaliDigits(students.length)})`}
            </button>
            <button
              type="button"
              onClick={() => triggerPrintWithOrientation('landscape', 5)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Printer className="h-4 w-4" />
              সবগুলো প্রিন্ট ({toBengaliDigits(students.length)})
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="বাল্ক ID কার্ড বন্ধ করুন"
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

        <div className="space-y-6 overflow-y-auto p-5 print:space-y-0 print:overflow-visible print:p-0">
          {students.map((st, idx) => (
            <div
              key={st.id}
              className={`print-card-page print-landscape flex justify-center ${
                idx < students.length - 1 ? 'print-page-break' : ''
              }`}
            >
              <div
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                className="w-full max-w-[820px] print:max-w-none"
              >
                <StudentIdCardSheet student={st} settings={settings} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return typeof document === 'undefined' ? modal : createPortal(modal, document.body);
}
