import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  MarkSheetAttachment,
  MarkSheetComponentMeta,
  StudentMarkRow,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import {
  buildMarkSheetCsvTemplate,
  parseMarkSheetCsvImport,
  triggerTextDownload,
  validateMarkSheetAttachmentFile,
} from '../../utils/marksCsv';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${toBengaliDigits(bytes)} B`;
  if (bytes < 1024 * 1024) return `${toBengaliDigits(Math.round(bytes / 1024))} KB`;
  return `${toBengaliDigits((bytes / (1024 * 1024)).toFixed(2))} MB`;
}

function isImageMime(att: MarkSheetAttachment): boolean {
  return att.mimeType.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(att.name);
}

function isPdfMime(att: MarkSheetAttachment): boolean {
  return att.mimeType === 'application/pdf' || /\.pdf$/i.test(att.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ফাইলটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('CSV ফাইলটি পড়া যায়নি।'));
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * Reusable panel for Mark Sheet CSV Template Download / CSV Import
 * and uploading, viewing, downloading, printing, and deleting mark sheet files.
 */
export function MarkSheetAttachmentsPanel({
  sheetLabel,
  rows,
  components,
  attachments,
  uploaderName,
  onCsvImportRows,
  onAttachmentsChange,
  readOnly = false,
}: {
  sheetLabel: string;
  rows?: StudentMarkRow[];
  components?: MarkSheetComponentMeta[];
  attachments: MarkSheetAttachment[];
  uploaderName: string;
  onCsvImportRows?: (nextRows: StudentMarkRow[], summary: string) => void;
  onAttachmentsChange?: (next: MarkSheetAttachment[]) => void;
  readOnly?: boolean;
}) {
  const csvInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [previewItem, setPreviewItem] = useState<MarkSheetAttachment | null>(null);

  const handleDownloadTemplate = () => {
    if (!rows || !components || components.length === 0) return;
    const csv = buildMarkSheetCsvTemplate(rows, components);
    const safeName = sheetLabel.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_');
    triggerTextDownload(`MarkSheet_Template_${safeName}.csv`, csv);
  };

  const handleCsvFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !rows || !components || !onCsvImportRows) return;
    if (!/\.csv$/i.test(file.name)) {
      setFeedback({ kind: 'err', text: 'অনুগ্রহ করে .csv ফরম্যাটের ফাইল নির্বাচন করুন।' });
      return;
    }
    try {
      const text = await readFileAsText(file);
      const res = parseMarkSheetCsvImport(text, rows, components);
      if (res.matchedCount === 0 && res.errors.length > 0) {
        setFeedback({ kind: 'err', text: res.errors[0] });
        return;
      }
      const msg = [
        `${toBengaliDigits(res.matchedCount)} জন শিক্ষার্থীর নম্বর CSV থেকে যুক্ত হয়েছে।`,
        res.skippedCount > 0 ? `${toBengaliDigits(res.skippedCount)} টি সারি মেলেনি।` : '',
        res.errors.length > 0 ? `সতর্কতা: ${res.errors[0]}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      onCsvImportRows(res.updatedRows, msg);
      setFeedback({ kind: res.errors.length > 0 ? 'err' : 'ok', text: msg });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'CSV ইম্পোর্ট করা যায়নি।',
      });
    }
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onAttachmentsChange) return;
    const check = validateMarkSheetAttachmentFile(file);
    if (!check.ok) {
      setFeedback({ kind: 'err', text: check.error || 'অবৈধ ফাইল।' });
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const nextItem: MarkSheetAttachment = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: check.safeName || file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl,
        uploadedAt: new Date().toLocaleDateString('bn-BD'),
        uploadedBy: uploaderName,
      };
      onAttachmentsChange([...attachments, nextItem]);
      setFeedback({
        kind: 'ok',
        text: `"${nextItem.name}" সংযুক্ত হয়েছে — সংরক্ষণ করতে "ড্রাফট সেভ" অথবা "অধ্যক্ষের কাছে পাঠান" বাটনে ক্লিক করুন।`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ফাইল আপলোড করা যায়নি।',
      });
    }
  };

  const handleDeleteAttachment = (id: string) => {
    if (!onAttachmentsChange) return;
    onAttachmentsChange(attachments.filter((a) => a.id !== id));
    setFeedback({ kind: 'ok', text: 'সংযুক্ত ফাইলটি তালিকা থেকে সরানো হয়েছে।' });
  };

  const canDoCsv = !readOnly && Boolean(rows && components && components.length > 0 && onCsvImportRows);

  return (
    <div className="space-y-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h3 className="inline-flex items-center gap-1.5 font-display text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            <Paperclip className="h-4 w-4 text-[#064526] dark:text-[#6EE0A0]" />
            মার্কশিট ফাইল আপলোড ও CSV ইম্পোর্ট
          </h3>
          <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            CSV দিয়ে একসাথে নম্বর পূরণ করুন অথবা PDF/Excel/ছবি আকারে মূল মার্কশিট ফাইল সংযুক্ত করুন (সর্বোচ্চ ১.৫ MB)।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canDoCsv && (
            <>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] px-3 py-1.5 text-[12px] font-bold text-[#0E1B2A] hover:bg-[#EDF8F1] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#EAF4EE] dark:hover:bg-[#1B3A2C]"
              >
                <Download className="h-3.5 w-3.5" />
                CSV টেমপ্লেট
              </button>
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526]/40 bg-[#EDF8F1] px-3 py-1.5 text-[12px] font-bold text-[#064526] hover:bg-[#DCF2E4] dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                CSV থেকে নম্বর তুলুন
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => void handleCsvFileSelected(e)}
              />
            </>
          )}

          {!readOnly && onAttachmentsChange && (
            <>
              <button
                type="button"
                onClick={() => attachInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3 py-1.5 text-[12px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
              >
                <Upload className="h-3.5 w-3.5" />
                শিট ফাইল আপলোড
              </button>
              <input
                ref={attachInputRef}
                type="file"
                accept=".pdf,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => void handleAttachFile(e)}
              />
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2 text-[12.5px] font-semibold ${
            feedback.kind === 'err'
              ? 'border border-[#FECACA] bg-[#FEF3F2] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]'
              : 'border border-[#C9E8D4] bg-[#EDF8F1] text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {attachments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#D4E0D8] bg-[#F8FBF9] px-4 py-3 text-center text-[12.5px] text-[#64756D] dark:border-[#264234] dark:bg-[#0E1B15] dark:text-[#8FA89B]">
          এখনো কোনো মার্কশিট ফাইল সংযুক্ত করা হয়নি।
        </p>
      ) : (
        <ul className="divide-y divide-[#EEF2EF] rounded-xl border border-[#DCE5DF] bg-[#FCFEFD] dark:divide-[#1F372B] dark:border-[#244133] dark:bg-[#0E1B15]">
          {attachments.map((att) => {
            const isImg = isImageMime(att);
            const isPdf = isPdfMime(att);
            return (
              <li
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6F4EB] text-[#064526] dark:bg-[#163626] dark:text-[#7CE0A8]">
                    {isImg ? (
                      <ImageIcon className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {att.name}
                    </p>
                    <p className="text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      {formatBytes(att.sizeBytes)} · আপলোড: {att.uploadedBy} ({att.uploadedAt})
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(isImg || isPdf) && (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(att)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#2A493A] dark:bg-[#162920] dark:text-[#7CE0A8]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      দেখুন / প্রিন্ট
                    </button>
                  )}
                  <a
                    href={att.dataUrl}
                    download={att.name}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#064526]/40 bg-[#EDF8F1] px-2.5 py-1 text-[11.5px] font-bold text-[#064526] hover:bg-[#DCF2E4] dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    ডাউনলোড
                  </a>
                  {!readOnly && onAttachmentsChange && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAttachment(att.id)}
                      aria-label="সংযুক্তি মুছুন"
                      className="cursor-pointer rounded-lg border border-[#FECACA] p-1 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Inline Preview & Print Modal for image/PDF attachments */}
      {previewItem &&
        createPortal(
          <div
            className="print-modal-portal fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/70 p-4 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
            role="dialog"
            aria-modal="true"
            aria-label="সংযুক্ত ফাইল প্রিভিউ"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewItem(null);
            }}
          >
            <div className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-[#DCE5DF] bg-white shadow-2xl dark:border-[#243E31] dark:bg-[#112019] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
              <div className="flex items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-3 dark:border-[#233D30] print:hidden">
                <p className="truncate font-display text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {previewItem.name}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-1.5 text-[12.5px] font-bold text-white"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    প্রিন্ট
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    aria-label="বন্ধ করুন"
                    className="cursor-pointer rounded-lg p-1.5 text-[#5B6C64] hover:bg-[#F2F7F4] dark:text-[#9CB4A7]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto bg-[#F4F8F5] p-4 dark:bg-[#0B1510] print:bg-white print:p-0">
                {isImageMime(previewItem) ? (
                  <img
                    src={previewItem.dataUrl}
                    alt={previewItem.name}
                    className="mx-auto max-h-[75vh] w-auto rounded-lg object-contain print:max-h-none print:w-full"
                  />
                ) : (
                  <iframe
                    src={previewItem.dataUrl}
                    title={previewItem.name}
                    className="h-[75vh] w-full rounded-lg border border-[#DCE5DF] bg-white"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
