import { CheckCircle2, Download, Loader2, Printer, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SchoolSettings, StudentFeeRecord, StudentRecord } from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import { isRenderableImageSrc } from '../../utils/imageUpload';
import { exportSingleElementToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import { computePaymentStatus, getMonthLabelBn, round2 } from '../../utils/schoolOperations';
import { SchoolLogoImage } from './MediaAvatar';
import { QrBadgeSvg } from './PortalUI';

export interface PaymentSlipSheetProps {
  record: StudentFeeRecord;
  student?: StudentRecord;
  settings: Pick<
    SchoolSettings,
    'schoolName' | 'address' | 'phone' | 'email' | 'eiin' | 'logoUrl' | 'academicYear'
  >;
  highlightInstallmentId?: string;
}

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  Paid: {
    label: 'পরিশোধিত (PAID)',
    cls: 'border-[#066B38]/40 bg-[#E7F6EC] text-[#066B38] dark:border-[#3A8F63] dark:bg-[#163626] dark:text-[#7CE0A8] print:border-[#066B38]/40 print:bg-[#E7F6EC] print:text-[#066B38]',
  },
  Partial: {
    label: 'আংশিক পরিশোধিত (PARTIAL)',
    cls: 'border-[#B45309]/40 bg-[#FEF6DF] text-[#9A630A] dark:border-[#9A630A] dark:bg-[#3D2B0D] dark:text-[#FCD34D] print:border-[#B45309]/40 print:bg-[#FEF6DF] print:text-[#9A630A]',
  },
  Unpaid: {
    label: 'অপরিশোধিত (UNPAID)',
    cls: 'border-[#6D8077]/40 bg-[#F2F5F3] text-[#4C5D55] dark:border-[#355346] dark:bg-[#1C3328] dark:text-[#B9CEC2] print:border-[#6D8077]/40 print:bg-[#F2F5F3] print:text-[#4C5D55]',
  },
  Overdue: {
    label: 'বকেয়া মেয়াদোত্তীর্ণ (OVERDUE)',
    cls: 'border-[#B42318]/40 bg-[#FEECEB] text-[#B42318] dark:border-[#8C2D25] dark:bg-[#461A17] dark:text-[#FCA5A5] print:border-[#B42318]/40 print:bg-[#FEECEB] print:text-[#B42318]',
  },
};

export function PaymentSlipSheet({
  record,
  student,
  settings,
  highlightInstallmentId,
}: PaymentSlipSheetProps) {
  const [wmFailed, setWmFailed] = useState(false);
  const showWatermark = isRenderableImageSrc(settings.logoUrl) && !wmFailed;
  const installments = record.installments ?? [];
  const latestInstallment = highlightInstallmentId
    ? installments.find((inst) => inst.id === highlightInstallmentId) ??
      installments[installments.length - 1]
    : installments[installments.length - 1];

  const remaining = Math.max(0, round2(record.dueAmount - record.paidAmount));
  const status = computePaymentStatus(record.dueAmount, record.paidAmount, record.dueDate);
  const statusInfo = STATUS_LABEL[status] ?? STATUS_LABEL.Unpaid;
  const receiptNo =
    latestInstallment?.receiptNo ||
    `RCP-${record.year}${String(record.month).padStart(2, '0')}-${record.id.slice(-5).toUpperCase()}`;
  const payDate = latestInstallment?.date || record.lastPaymentDate || new Date().toISOString().slice(0, 10);

  return (
    <article
      className="print-portrait relative mx-auto w-full max-w-[720px] overflow-hidden rounded-2xl border-2 border-[#064526] bg-white p-6 text-[#0E1B2A] shadow-sm dark:border-[#2C724D] dark:bg-[#112019] dark:text-[#EAF4EE] print:max-w-none print:rounded-none print:border-[2px] print:border-[#064526] print:bg-white print:p-6 print:text-[#0E1B2A] print:shadow-none"
      style={{ printColorAdjust: 'exact' }}
    >
      {/* Centered Watermark */}
      {showWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
        >
          <img
            src={settings.logoUrl!.trim()}
            alt=""
            onError={() => setWmFailed(true)}
            className="h-[290px] w-[290px] object-contain opacity-[0.08] print:opacity-[0.09]"
          />
        </div>
      )}

      <div className="relative z-10 space-y-4">
        {/* Official Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#064526] pb-3.5 dark:border-[#3A8F63] print:border-[#064526]">
          <div className="flex items-center gap-3">
            <SchoolLogoImage src={settings.logoUrl} schoolName={settings.schoolName} size="md" />
            <div>
              <p className="text-[10.5px] font-bold tracking-wide text-[#0B6B3A] dark:text-[#6EE0A0] print:text-[#0B6B3A]">
                অফিসিয়াল ফি জমার রসিদ (PAYMENT SLIP)
              </p>
              <h2 className="mt-0.5 font-display text-[20px] font-extrabold leading-tight text-[#064526] dark:text-[#EAF4EE] print:text-[#064526]">
                {settings.schoolName}
              </h2>
              <p className="text-[11px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
                {[settings.address, settings.phone ? `ফোন: ${settings.phone}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="text-right">
            <span
              className={`inline-block rounded-lg border px-2.5 py-1 text-[10.5px] font-extrabold ${statusInfo.cls}`}
            >
              {statusInfo.label}
            </span>
            <p className="font-latin mt-1.5 text-[11px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              রসিদ নং: {receiptNo}
            </p>
            <p className="tabular-nums text-[11px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              তারিখ: {payDate}
            </p>
          </div>
        </header>

        {/* Student & Payment Meta */}
        <section className="grid grid-cols-2 gap-3 rounded-xl border border-[#CBE0D3] bg-[#F4FAF6]/80 p-3.5 text-[12.5px] sm:grid-cols-3 dark:border-[#244736] dark:bg-[#162C22]/80 print:border-[#CBE0D3] print:bg-[#F4FAF6]/80">
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              শিক্ষার্থীর নাম
            </p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {record.studentName}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              Student ID
            </p>
            <p className="font-latin font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {record.studentId}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              শ্রেণি, শাখা ও রোল
            </p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {record.className} ({record.section}) · রোল {toBengaliDigits(record.roll)}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              মাস ও শিক্ষাবর্ষ
            </p>
            <p className="font-bold text-[#064526] dark:text-[#8DF0B8] print:text-[#064526]">
              {getMonthLabelBn(record.month)} {toBengaliDigits(record.year)}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              ফি-এর খাত
            </p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {record.feeType}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              পেমেন্ট মাধ্যম
            </p>
            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
              {latestInstallment?.method || 'নগদ'}
              {student?.guardianPhone ? ` · ${student.guardianPhone}` : ''}
            </p>
          </div>
        </section>

        {/* Summary Amount Table */}
        <section className="overflow-hidden rounded-xl border border-[#9BB7A6] dark:border-[#2A533E] print:rounded-none print:border-[#9BB7A6]">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-[#064526] text-white print:bg-[#064526]">
              <tr>
                <th className="px-4 py-2 text-left font-bold">বিবরণ</th>
                <th className="px-4 py-2 text-right font-bold">পরিমাণ (৳)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE5DF] bg-white/75 dark:divide-[#213B2E] dark:bg-[#112019]/75 print:divide-[#DCE5DF] print:bg-white/75">
              <tr>
                <td className="px-4 py-2.5 font-semibold">
                  {record.feeType} — {getMonthLabelBn(record.month)} {toBengaliDigits(record.year)}
                </td>
                <td className="tabular-nums px-4 py-2.5 text-right font-bold">
                  ৳ {toBengaliDigits(record.dueAmount)}
                </td>
              </tr>
              {latestInstallment && installments.length > 0 && (
                <tr className="bg-[#F0F9F3]/80 dark:bg-[#152E22]/80 print:bg-[#F0F9F3]/80">
                  <td className="px-4 py-2 font-semibold text-[#066B38] dark:text-[#7CE0A8] print:text-[#066B38]">
                    এই রসিদে জমাকৃত পরিমাণ ({latestInstallment.date})
                    {latestInstallment.note ? ` · ${latestInstallment.note}` : ''}
                  </td>
                  <td className="tabular-nums px-4 py-2 text-right font-extrabold text-[#066B38] dark:text-[#7CE0A8] print:text-[#066B38]">
                    ৳ {toBengaliDigits(latestInstallment.amount)}
                  </td>
                </tr>
              )}
              <tr>
                <td className="px-4 py-2.5 font-bold">মোট পরিশোধিত (সর্বমোট জমা)</td>
                <td className="tabular-nums px-4 py-2.5 text-right font-extrabold text-[#066B38] dark:text-[#7CE0A8] print:text-[#066B38]">
                  ৳ {toBengaliDigits(record.paidAmount)}
                </td>
              </tr>
              <tr className="bg-[#FFF9F2]/80 dark:bg-[#2F2112]/70 print:bg-[#FFF9F2]/80">
                <td className="px-4 py-2.5 font-bold">অবশিষ্ট বকেয়া (Due)</td>
                <td
                  className={`tabular-nums px-4 py-2.5 text-right text-[15px] font-extrabold ${
                    remaining > 0
                      ? 'text-[#B42318] dark:text-[#FCA5A5] print:text-[#B42318]'
                      : 'text-[#066B38] dark:text-[#7CE0A8] print:text-[#066B38]'
                  }`}
                >
                  ৳ {toBengaliDigits(remaining)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Installment History */}
        {installments.length > 0 && (
          <section className="space-y-1.5">
            <h4 className="text-[11.5px] font-extrabold text-[#064526] dark:text-[#7CE0A8] print:text-[#064526]">
              কিস্তি / জমার ইতিহাস ({toBengaliDigits(installments.length)} টি)
            </h4>
            <div className="overflow-x-auto rounded-lg border border-[#D4E6DA] dark:border-[#244736] print:border-[#D4E6DA]">
              <table className="w-full text-left text-[11.5px]">
                <thead className="bg-[#EBF6EF] text-[#064526] dark:bg-[#163325] dark:text-[#8DF0B8] print:bg-[#EBF6EF] print:text-[#064526]">
                  <tr>
                    <th className="px-3 py-1.5 font-bold">তারিখ</th>
                    <th className="px-3 py-1.5 font-bold">মাধ্যম</th>
                    <th className="px-3 py-1.5 font-bold">রসিদ/রেফারেন্স</th>
                    <th className="px-3 py-1.5 font-bold">গ্রহণকারী</th>
                    <th className="px-3 py-1.5 text-right font-bold">টাকা (৳)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EEE9] bg-white/75 dark:divide-[#213B2E] dark:bg-[#112019]/75 print:divide-[#E6EEE9] print:bg-white/75">
                  {installments.map((inst) => (
                    <tr
                      key={inst.id}
                      className={
                        inst.id === latestInstallment?.id
                          ? 'bg-[#EDF8F1]/80 font-semibold dark:bg-[#173627]/80 print:bg-[#EDF8F1]/80'
                          : ''
                      }
                    >
                      <td className="tabular-nums px-3 py-1.5">{inst.date}</td>
                      <td className="px-3 py-1.5">{inst.method}</td>
                      <td className="font-latin px-3 py-1.5">{inst.receiptNo || '—'}</td>
                      <td className="px-3 py-1.5">{inst.recordedBy || 'অফিস'}</td>
                      <td className="tabular-nums px-3 py-1.5 text-right font-bold">
                        ৳ {toBengaliDigits(inst.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Verification + Signatures */}
        <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-[#DCE5DF] pt-5 dark:border-[#233D30] print:border-[#DCE5DF]">
          <div className="flex items-center gap-2.5">
            <QrBadgeSvg seed={`${receiptNo}-${record.studentId}-${record.paidAmount}`} />
            <div className="text-[10px] leading-snug text-[#52645C] dark:text-[#9CB4A7] print:text-[#52645C]">
              <p className="inline-flex items-center gap-1 font-bold text-[#066B38] dark:text-[#7CE0A8] print:text-[#066B38]">
                <CheckCircle2 className="h-3 w-3" />
                যাচাইকৃত ডিজিটাল রসিদ
              </p>
              <p className="font-latin">{receiptNo}</p>
              <p>ভবিষ্যৎ প্রয়োজনে এই রসিদ সংরক্ষণ করুন।</p>
            </div>
          </div>

          <div className="flex items-end gap-8 text-center text-[11px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE] print:text-[#0E1B2A]">
            <div>
              <div className="mb-1 h-5 w-28 border-b border-dashed border-[#064526]/60 dark:border-[#6EE0A0]/60 print:border-[#064526]/60" />
              <span>হিসাবরক্ষক / ক্যাশিয়ার</span>
            </div>
            <div>
              <div className="mb-1 h-5 w-28 border-b border-dashed border-[#064526]/60 dark:border-[#6EE0A0]/60 print:border-[#064526]/60" />
              <span>অধ্যক্ষের স্বাক্ষর ও সিল</span>
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}

export function PaymentSlipModal({
  record,
  student,
  settings,
  highlightInstallmentId,
  onClose,
}: {
  record: StudentFeeRecord | null;
  student?: StudentRecord;
  settings: PaymentSlipSheetProps['settings'];
  highlightInstallmentId?: string;
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  usePrintPageOrientation(Boolean(record), 'portrait', 7);

  if (!record) return null;

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setPdfError('');
    setDownloading(true);
    try {
      await exportSingleElementToPdf(sheetRef.current, {
        filename: `Payment_Slip_${record.studentId}_${record.year}_${record.month}`,
        orientation: 'portrait',
        format: 'a4',
        marginMm: 10,
        alignTop: true,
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
      aria-label="পেমেন্ট স্লিপ প্রিভিউ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border border-[#DCE5DF] bg-white shadow-2xl dark:border-[#243E31] dark:bg-[#112019] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-3.5 dark:border-[#233D30] print:hidden">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              পেমেন্ট স্লিপ / ফি জমার রসিদ
            </h3>
            <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              {record.studentName} ({record.studentId}) — {getMonthLabelBn(record.month)}{' '}
              {toBengaliDigits(record.year)}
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
              {downloading ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}
            </button>
            <button
              type="button"
              onClick={() => triggerPrintWithOrientation('portrait', 7)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-1.5 text-[13px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              <Printer className="h-4 w-4" />
              প্রিন্ট করুন
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="পেমেন্ট স্লিপ বন্ধ করুন"
              className="cursor-pointer rounded-lg p-1.5 text-[#5B6C64] hover:bg-[#F2F7F4] dark:text-[#9CB4A7] dark:hover:bg-[#1C3328]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto bg-[#F1F6F3] p-5 dark:bg-[#0B1510] print:overflow-visible print:bg-white print:p-0">
          <div ref={sheetRef}>
            <PaymentSlipSheet
              record={record}
              student={student}
              settings={settings}
              highlightInstallmentId={highlightInstallmentId}
            />
          </div>
          {pdfError && (
            <p className="mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-center text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
              {pdfError}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document === 'undefined' ? modal : createPortal(modal, document.body);
}
