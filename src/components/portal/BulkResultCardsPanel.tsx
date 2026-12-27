import {
  CheckSquare,
  Download,
  Eye,
  FileText,
  Loader2,
  Printer,
  Search,
  Square,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { usePortal } from '../../context/PortalContext';
import type { ResultTableTemplate, StudentRecord } from '../../data/portalTypes';
import { formatBengaliGpa, formatBengaliOrdinal, toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass } from '../../utils/academicFilters';
import { exportElementsToPdf } from '../../utils/pdfExport';
import { triggerPrintWithOrientation, usePrintPageOrientation } from '../../utils/printPage';
import {
  computeStudentTemplateResultCard,
  computeTemplateMeritMap,
  withMeritOnCard,
  type StudentTemplateResultCard,
} from '../../utils/resultCardSubmission';
import { getTablesForClassAndSection } from '../../utils/tableBuilder';
import {
  PublishedTemplateResultCardModal,
  PublishedTemplateResultCardSheet,
} from './PublishedTemplateResultCard';
import { UserAvatarPhoto } from './MediaAvatar';

interface ComputedStudentEntry {
  student: StudentRecord;
  card: StudentTemplateResultCard;
}

export function BulkResultCardsPanel() {
  const { classes, students, markSheets, resultTables, settings } = usePortal();

  const initialClass = resultTables[0]?.className || classes[0]?.name || 'নবম';
  const initialSections = getSectionsForClass(classes, initialClass);
  const initialSection = resultTables[0]?.section || initialSections[0] || 'ক';

  const [selectedClass, setSelectedClass] = useState(initialClass);
  const [selectedSection, setSelectedSection] = useState(initialSection);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [singlePreview, setSinglePreview] = useState<ComputedStudentEntry | null>(null);
  const [bulkPreviewList, setBulkPreviewList] = useState<ComputedStudentEntry[] | null>(null);
  const bulkSheetRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [bulkDownloading, setBulkDownloading] = useState(false);
  const [bulkProgressText, setBulkProgressText] = useState('');
  const [bulkPdfError, setBulkPdfError] = useState('');
  usePrintPageOrientation(Boolean(bulkPreviewList), 'landscape', 5);

  const sectionOptions = useMemo(
    () => getSectionsForClass(classes, selectedClass),
    [classes, selectedClass]
  );

  const sectionTemplates = useMemo<ResultTableTemplate[]>(() => {
    const list = getTablesForClassAndSection(resultTables, selectedClass, selectedSection);
    // Prioritize Published templates first
    return [...list].sort((a, b) => {
      if (a.status === 'Published' && b.status !== 'Published') return -1;
      if (b.status === 'Published' && a.status !== 'Published') return 1;
      return 0;
    });
  }, [resultTables, selectedClass, selectedSection]);

  const activeTemplate = useMemo<ResultTableTemplate | null>(() => {
    if (!sectionTemplates.length) return null;
    return (
      sectionTemplates.find((t) => t.id === selectedTemplateId) ?? sectionTemplates[0]
    );
  }, [sectionTemplates, selectedTemplateId]);

  const sectionStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.className.trim() === selectedClass.trim() &&
            s.section.trim() === selectedSection.trim() &&
            s.status !== 'Transferred'
        )
        .sort((a, b) => a.roll - b.roll),
    [students, selectedClass, selectedSection]
  );

  const computedEntries = useMemo<ComputedStudentEntry[]>(() => {
    if (!activeTemplate) return [];
    const meritScope = activeTemplate.calculationRules?.meritScope ?? 'section';
    const meritMap = computeTemplateMeritMap({
      template: activeTemplate,
      students,
      markSheets,
    });
    return sectionStudents.map((student) => {
      const baseCard = computeStudentTemplateResultCard({
        template: activeTemplate,
        student,
        markSheets,
      });
      return {
        student,
        card: withMeritOnCard(baseCard, student, meritMap, meritScope),
      };
    });
  }, [activeTemplate, sectionStudents, students, markSheets]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return computedEntries;
    return computedEntries.filter(
      ({ student }) =>
        student.name.toLowerCase().includes(q) ||
        student.studentId.toLowerCase().includes(q) ||
        String(student.roll).includes(q) ||
        toBengaliDigits(student.roll).includes(q)
    );
  }, [computedEntries, query]);

  const validSelectedIds = useMemo(
    () =>
      selectedIds.filter((id) =>
        filteredEntries.some((e) => e.student.studentId === id)
      ),
    [selectedIds, filteredEntries]
  );

  const allSelected =
    filteredEntries.length > 0 && validSelectedIds.length === filteredEntries.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredEntries.map((e) => e.student.studentId));
    }
  };

  const toggleOne = (studentId: string) => {
    setSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleClassChange = (nextClass: string) => {
    const nextSections = getSectionsForClass(classes, nextClass);
    setSelectedClass(nextClass);
    setSelectedSection(nextSections[0] || 'ক');
    setSelectedTemplateId('');
    setSelectedIds([]);
  };

  const handleSectionChange = (nextSec: string) => {
    setSelectedSection(nextSec);
    setSelectedTemplateId('');
    setSelectedIds([]);
  };

  const openBulkPrint = () => {
    const targets =
      validSelectedIds.length > 0
        ? filteredEntries.filter((e) => validSelectedIds.includes(e.student.studentId))
        : filteredEntries;
    if (targets.length === 0) return;
    setBulkPdfError('');
    setBulkPreviewList(targets);
  };

  const handleBulkPdfDownload = async () => {
    if (!bulkPreviewList || !activeTemplate) return;
    const els = bulkSheetRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    if (!els.length) return;
    setBulkPdfError('');
    setBulkDownloading(true);
    try {
      await exportElementsToPdf(els, {
        filename: `Result_Cards_${selectedClass}_${selectedSection}_${bulkPreviewList.length}`,
        orientation: 'landscape',
        format: 'a4',
        marginMm: 5,
        captureWidthPx: 1122,
        captureMinHeightPx: 780,
        onProgress: (cur, total) => {
          setBulkProgressText(`${toBengaliDigits(cur)} / ${toBengaliDigits(total)}`);
        },
      });
    } catch (err) {
      setBulkPdfError(err instanceof Error ? err.message : 'Bulk PDF ডাউনলোড করা যায়নি।');
    } finally {
      setBulkDownloading(false);
      setBulkProgressText('');
    }
  };

  const bulkTargetCount =
    validSelectedIds.length > 0 ? validSelectedIds.length : filteredEntries.length;

  const passedCount = filteredEntries.filter((e) => e.card.passed).length;

  return (
    <div className="space-y-4">
      {/* Filter & Bulk Action Bar */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-4 sm:p-5 dark:border-[#233D30] dark:bg-[#112019] print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="bulk-rc-class"
                className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]"
              >
                শ্রেণি
              </label>
              <select
                id="bulk-rc-class"
                value={selectedClass}
                onChange={(e) => handleClassChange(e.target.value)}
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-semibold text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:focus:border-[#6EE0A0]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} শ্রেণি
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bulk-rc-section"
                className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]"
              >
                শাখা
              </label>
              <select
                id="bulk-rc-section"
                value={selectedSection}
                onChange={(e) => handleSectionChange(e.target.value)}
                className="rounded-xl border border-[#C9E2D2] bg-[#F4FAF6] px-3.5 py-2 text-[13.5px] font-bold text-[#064526] outline-none focus:border-[#064526] dark:border-[#2A5942] dark:bg-[#163022] dark:text-[#7CE0A8] dark:focus:border-[#6EE0A0]"
              >
                {(sectionOptions.length > 0 ? sectionOptions : ['ক']).map((sec) => (
                  <option key={sec} value={sec}>
                    শাখা {sec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bulk-rc-template"
                className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]"
              >
                রেজাল্ট কার্ড টেমপ্লেট ({toBengaliDigits(sectionTemplates.length)})
              </label>
              <select
                id="bulk-rc-template"
                value={activeTemplate?.id ?? ''}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                disabled={sectionTemplates.length === 0}
                className="min-w-[230px] rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-semibold text-[#0E1B2A] outline-none focus:border-[#064526] disabled:bg-[#F5F7F6] disabled:text-[#7A8E84] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:disabled:bg-[#14231C] dark:disabled:text-[#6B8778]"
              >
                {sectionTemplates.length === 0 ? (
                  <option value="">কোনো টেমপ্লেট নেই</option>
                ) : (
                  sectionTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.status === 'Published' ? '(প্রকাশিত)' : '(খসড়া)'}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!activeTemplate || bulkTargetCount === 0}
            onClick={openBulkPrint}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#118248] dark:hover:bg-[#149654]"
          >
            <Download className="h-4 w-4" />
            {validSelectedIds.length > 0
              ? `নির্বাচিত (${toBengaliDigits(validSelectedIds.length)}) প্রিন্ট / PDF`
              : `বাল্ক ডাউনলোড / প্রিন্ট (${toBengaliDigits(bulkTargetCount)})`}
          </button>
        </div>

        {activeTemplate && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF2EF] pt-3 dark:border-[#233D30]">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span
                className={`rounded-lg px-2.5 py-1 font-bold ${
                  activeTemplate.status === 'Published'
                    ? 'bg-[#EDF8F1] text-[#064526] dark:bg-[#163827] dark:text-[#7CE0A8]'
                    : 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#3B2E10] dark:text-[#FCD34D]'
                }`}
              >
                {activeTemplate.status === 'Published'
                  ? `প্রকাশিত${activeTemplate.publishedAt ? ` · ${activeTemplate.publishedAt}` : ''}`
                  : 'খসড়া টেমপ্লেট (এখনো প্রকাশিত হয়নি)'}
              </span>
              <span className="tabular-nums rounded-lg bg-[#F4FAF6] px-2.5 py-1 font-semibold text-[#3B5146] dark:bg-[#162A21] dark:text-[#BFD3C8]">
                মোট শিক্ষার্থী: {toBengaliDigits(filteredEntries.length)} · উত্তীর্ণ:{' '}
                {toBengaliDigits(passedCount)} · অকৃতকার্য:{' '}
                {toBengaliDigits(filteredEntries.length - passedCount)}
              </span>
              <span className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 font-semibold text-[#064526] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#7CE0A8]">
                মেরিট:{' '}
                {(activeTemplate.calculationRules?.meritScope ?? 'section') === 'class'
                  ? 'শ্রেণিভিত্তিক (Class-wise)'
                  : 'শাখাভিত্তিক (Section-wise)'}
              </span>
            </div>

            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D8077] dark:text-[#84A192]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="নাম, রোল বা আইডি খুঁজুন..."
                aria-label="শিক্ষার্থী খুঁজুন"
                className="w-full rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] py-1.5 pl-8 pr-3 text-[12.5px] outline-none focus:border-[#064526] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Empty States */}
      {!activeTemplate ? (
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center dark:border-[#233D30] dark:bg-[#112019] print:hidden">
          <FileText className="mx-auto h-10 w-10 text-[#9EB0A6] dark:text-[#5F7F6E]" />
          <p className="mt-3 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            {selectedClass} শ্রেণি (শাখা {selectedSection})-এর জন্য কোনো রেজাল্ট কার্ড টেমপ্লেট পাওয়া যায়নি
          </p>
          <p className="mt-1 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
            প্রথমে &ldquo;ফলাফল অনুমোদন ও প্রকাশ&rdquo; মডিউলে এই শ্রেণি ও শাখার জন্য একটি রেজাল্ট কার্ড টেমপ্লেট তৈরি করুন।
          </p>
          <Link
            to="/dashboard/principal/results"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
          >
            রেজাল্ট কার্ড টেমপ্লেট তৈরি করুন
          </Link>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center text-[14px] text-[#5B6C64] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#9CB4A7] print:hidden">
          {selectedClass} শ্রেণি (শাখা {selectedSection})-এ কোনো শিক্ষার্থী পাওয়া যায়নি।
        </div>
      ) : (
        /* Student Result Cards Table */
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019] print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] bg-[#F6FAF7] px-4 py-2.5 dark:border-[#233D30] dark:bg-[#162A21]">
            <button
              type="button"
              onClick={toggleAll}
              className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-bold text-[#064526] dark:text-[#7CE0A8]"
            >
              {allSelected ? (
                <CheckSquare className="h-4 w-4" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              {allSelected ? 'সব নির্বাচন বাতিল করুন' : 'সব শিক্ষার্থী নির্বাচন করুন'}
            </button>
            <span className="text-[12px] font-medium text-[#52645C] dark:text-[#9CB4A7]">
              শিক্ষার্থী ড্যাশবোর্ডের হুবহু একই রেজাল্ট কার্ড প্রদর্শিত ও প্রিন্ট হবে
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#FCFDFC] text-[#52645C] dark:border-[#233D30] dark:bg-[#0E1B15] dark:text-[#9CB4A7]">
                <tr>
                  <th className="w-10 px-4 py-2.5">
                    <span className="sr-only">নির্বাচন</span>
                  </th>
                  <th className="px-3 py-2.5 font-semibold">রোল</th>
                  <th className="px-3 py-2.5 font-semibold">শিক্ষার্থী</th>
                  <th className="px-3 py-2.5 font-semibold">মোট প্রাপ্ত / পূর্ণমান</th>
                  <th className="px-3 py-2.5 font-semibold">শতকরা</th>
                  <th className="px-3 py-2.5 font-semibold">GPA</th>
                  <th className="px-3 py-2.5 font-semibold">মেরিট</th>
                  <th className="px-3 py-2.5 font-semibold">গ্রেড ও অবস্থা</th>
                  <th className="px-4 py-2.5 text-right font-semibold">একক রেজাল্ট কার্ড</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {filteredEntries.map((entry) => {
                  const { student, card } = entry;
                  const checked = validSelectedIds.includes(student.studentId);
                  return (
                    <tr
                      key={student.studentId}
                      className={
                        checked
                          ? 'bg-[#EDF8F1]/60 dark:bg-[#173325]'
                          : 'hover:bg-[#F9FCFA] dark:hover:bg-[#162A21]/60'
                      }
                    >
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOne(student.studentId)}
                          aria-label={`${student.name} নির্বাচন করুন`}
                          className="h-4 w-4 cursor-pointer accent-[#064526] dark:accent-[#118248]"
                        />
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {toBengaliDigits(student.roll)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <UserAvatarPhoto
                            src={student.photoUrl}
                            name={student.name}
                            size="xs"
                            tone="mint"
                          />
                          <div>
                            <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {student.name}
                            </p>
                            <p className="font-latin text-[11px] text-[#6D8077] dark:text-[#84A192]">
                              {student.studentId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                        {toBengaliDigits(card.totalObtained)} /{' '}
                        {toBengaliDigits(card.totalFullMarks)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">
                        {toBengaliDigits(card.finalPercentage)}%
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-extrabold text-[#064526] dark:text-[#6EE0A0]">
                        {formatBengaliGpa(card.finalGpa)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-[12.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {card.passed && card.meritRank
                          ? `${formatBengaliOrdinal(card.meritRank)}${
                              card.meritTotalStudents
                                ? ` / ${toBengaliDigits(card.meritTotalStudents)}`
                                : ''
                            }`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-bold ${
                            card.passed
                              ? 'bg-[#EDF8F1] text-[#064526] dark:bg-[#163827] dark:text-[#7CE0A8]'
                              : 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#3A1717] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {card.finalGrade} · {card.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSinglePreview(entry)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#064526] hover:border-[#064526] hover:bg-[#EDF8F1] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#7CE0A8] dark:hover:bg-[#163022]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            দেখুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setSinglePreview(entry)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#064526] px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            প্রিন্ট / PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Single Result Card Modal — IDENTICAL to Student Dashboard */}
      {singlePreview && (
        <PublishedTemplateResultCardModal
          card={singlePreview.card}
          student={singlePreview.student}
          schoolName={settings.schoolName}
          schoolAddress={settings.address}
          schoolLogoUrl={settings.logoUrl}
          onClose={() => setSinglePreview(null)}
        />
      )}

      {/* Bulk Result Cards Printable Preview Modal */}
      {bulkPreviewList && activeTemplate && (() => {
        const bulkModal = (
          <div
            className="print-modal-portal fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/60 p-4 backdrop-blur-[2px] print:static print:block print:bg-white print:p-0 print:backdrop-blur-none"
            role="dialog"
            aria-modal="true"
            aria-label="বাল্ক রেজাল্ট কার্ড প্রিন্ট প্রিভিউ"
            onClick={(e) => {
              if (e.target === e.currentTarget) setBulkPreviewList(null);
            }}
          >
            <div className="flex max-h-[94vh] w-full max-w-[1200px] flex-col rounded-2xl border border-[#DCE5DF] bg-[#F4F8F5] shadow-2xl dark:border-[#233D30] dark:bg-[#0B1510] print:max-h-none print:max-w-none print:rounded-none print:border-0 print:bg-white print:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-[#DCE5DF] bg-white px-5 py-3.5 dark:border-[#233D30] dark:bg-[#112019] print:hidden">
                <div>
                  <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    বাল্ক রেজাল্ট কার্ড প্রিভিউ — {selectedClass} শ্রেণি (শাখা {selectedSection})
                  </h3>
                  <p className="text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
                    মোট {toBengaliDigits(bulkPreviewList.length)}টি রেজাল্ট কার্ড প্রস্তুত · প্রতিটি পৃষ্ঠায় আলাদা শিক্ষার্থীর কার্ড
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkDownloading}
                    onClick={() => void handleBulkPdfDownload()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526] bg-[#EDF8F1] px-4 py-2 text-[13px] font-bold text-[#064526] hover:bg-[#DCF2E4] disabled:opacity-60 dark:border-[#34855A] dark:bg-[#153425] dark:text-[#7CE0A8] dark:hover:bg-[#1B422F]"
                  >
                    {bulkDownloading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    {bulkDownloading
                      ? `PDF তৈরি হচ্ছে ${bulkProgressText}...`
                      : `Bulk PDF ডাউনলোড (${toBengaliDigits(bulkPreviewList.length)})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerPrintWithOrientation('landscape', 5)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
                  >
                    <Printer className="h-4 w-4" />
                    সবগুলো প্রিন্ট ({toBengaliDigits(bulkPreviewList.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkPreviewList(null)}
                    aria-label="বাল্ক প্রিভিউ বন্ধ করুন"
                    className="cursor-pointer rounded-lg p-1.5 text-[#5B6C64] hover:bg-[#F2F7F4] dark:text-[#9CB4A7] dark:hover:bg-[#1C3328]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {bulkPdfError && (
                <p className="mx-5 mt-3 rounded-lg bg-[#FEF3F2] px-3 py-2 text-[12.5px] font-semibold text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5] print:hidden">
                  {bulkPdfError}
                </p>
              )}

              <div className="space-y-6 overflow-y-auto p-5 print:space-y-0 print:overflow-visible print:p-0">
                {bulkPreviewList.map(({ student, card }, idx) => (
                  <div
                    key={student.studentId}
                    ref={(el) => {
                      bulkSheetRefs.current[idx] = el;
                    }}
                    className={`flex flex-col ${
                      idx < bulkPreviewList.length - 1 ? 'print-page-break' : ''
                    }`}
                  >
                    <PublishedTemplateResultCardSheet
                      card={card}
                      student={student}
                      schoolName={settings.schoolName}
                      schoolAddress={settings.address}
                      schoolLogoUrl={settings.logoUrl}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
        return typeof document === 'undefined' ? bulkModal : createPortal(bulkModal, document.body);
      })()}
    </div>
  );
}
