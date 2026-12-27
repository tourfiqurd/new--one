import { Download, Printer, Search, Trophy, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SchoolLogoImage, UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  exportRowsToCsv,
  PageHeader,
  StatCard,
} from '../../components/portal/PortalUI';
import { usePortal } from '../../context/PortalContext';
import { formatBengaliGpa, toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass } from '../../utils/academicFilters';
import { isRenderableImageSrc } from '../../utils/imageUpload';
import { buildMeritListEntries } from '../../utils/schoolOperations';
import { triggerPrintWithOrientation } from '../../utils/printPage';

export function MeritListPage() {
  const {
    classes,
    students,
    exams,
    markSheets,
    resultTables,
    settings,
    selectedAcademicYear,
  } = usePortal();

  const initialClass = classes[0]?.name || students[0]?.className || '';
  const [selectedClass, setSelectedClass] = useState(initialClass);
  const [mode, setMode] = useState<'section' | 'class'>('section');
  const [selectedSection, setSelectedSection] = useState('ক');
  const [sourceType, setSourceType] = useState<'template' | 'exam'>(
    resultTables.length > 0 ? 'template' : 'exam'
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [query, setQuery] = useState('');
  const [wmFailed, setWmFailed] = useState(false);

  const effectiveClass = selectedClass || classes[0]?.name || students[0]?.className || '';
  const sectionOptions = useMemo(
    () => getSectionsForClass(classes, effectiveClass),
    [classes, effectiveClass]
  );
  const effectiveSection = sectionOptions.includes(selectedSection)
    ? selectedSection
    : sectionOptions[0] || 'ক';

  const matchingTemplates = useMemo(() => {
    const list = resultTables.filter(
      (t) =>
        t.className.trim() === effectiveClass.trim() &&
        (mode === 'class' || t.section.trim() === effectiveSection.trim())
    );
    return [...list].sort((a, b) => {
      if (a.status === 'Published' && b.status !== 'Published') return -1;
      if (b.status === 'Published' && a.status !== 'Published') return 1;
      return 0;
    });
  }, [resultTables, effectiveClass, effectiveSection, mode]);

  const activeTemplate = useMemo(
    () => matchingTemplates.find((t) => t.id === selectedTemplateId) ?? matchingTemplates[0] ?? null,
    [matchingTemplates, selectedTemplateId]
  );

  const activeExam = useMemo(
    () => exams.find((ex) => ex.id === selectedExamId) ?? exams[0] ?? null,
    [exams, selectedExamId]
  );

  const entries = useMemo(() => {
    if (!effectiveClass) return [];
    const useTemplate = sourceType === 'template' && activeTemplate;
    return buildMeritListEntries({
      students,
      markSheets,
      exam: useTemplate ? null : activeExam,
      template: useTemplate ? activeTemplate : null,
      className: effectiveClass,
      section: mode === 'section' ? effectiveSection : 'সকল',
      fourthBonusEnabled: settings.fourthBonusEnabled,
    });
  }, [
    effectiveClass,
    sourceType,
    activeTemplate,
    activeExam,
    students,
    markSheets,
    mode,
    effectiveSection,
    settings.fourthBonusEnabled,
  ]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.student.name.toLowerCase().includes(q) ||
        e.student.studentId.toLowerCase().includes(q) ||
        String(e.student.roll).includes(q) ||
        toBengaliDigits(e.student.roll).includes(q)
    );
  }, [entries, query]);

  const passedCount = entries.filter((e) => e.passed).length;
  const tiedCount = entries.filter((e) => e.tiedWithCount > 1).length;
  const topGpa = entries[0]?.gpa ?? 0;
  const showWatermark = isRenderableImageSrc(settings.logoUrl) && !wmFailed;

  const activeTitleLabel =
    sourceType === 'template' && activeTemplate
      ? activeTemplate.name
      : activeExam?.name || 'নির্ধারিত পরীক্ষা নেই';

  const handleExportCsv = () => {
    exportRowsToCsv(
      `merit_list_${effectiveClass}_${mode === 'section' ? effectiveSection : 'all'}.csv`,
      ['মেধা স্থান', 'রোল', 'শিক্ষার্থীর নাম', 'ID', 'শাখা', 'GPA', 'মোট প্রাপ্ত', 'পূর্ণমান', 'শতকরা', 'গ্রেড', 'অবস্থা'],
      filteredEntries.map((e) => [
        e.rank,
        e.student.roll,
        e.student.name,
        e.student.studentId,
        e.student.section,
        e.gpa.toFixed(2),
        e.totalObtained,
        e.totalFullMarks,
        `${e.percentage}%`,
        e.letterGrade,
        e.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য',
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <PageHeader
          title="মেধা তালিকা ও র‍্যাংকিং (Merit List)"
          subtitle="শাখাভিত্তিক (Section-wise) এবং শ্রেণিভিত্তিক (Class-wise) স্বয়ংক্রিয় মেধা ক্রম ও টাই-ব্রেকিং র‍্যাংকিং।"
          action={
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredEntries.length === 0}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] disabled:opacity-45 dark:border-[#2A493A] dark:bg-[#162A21] dark:text-[#EAF4EE] dark:hover:bg-[#1E3A2D]"
              >
                <Download className="h-4 w-4" />
                CSV এক্সপোর্ট
              </button>
              <button
                type="button"
                onClick={() => triggerPrintWithOrientation('landscape', 5)}
                disabled={filteredEntries.length === 0}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13px] font-bold text-white hover:bg-[#095530] disabled:opacity-45 dark:bg-[#118248] dark:hover:bg-[#149654]"
              >
                <Printer className="h-4 w-4" />
                প্রিন্ট / PDF
              </button>
            </>
          }
        />

        {/* Stats */}
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="মোট পরীক্ষার্থী"
            value={toBengaliDigits(entries.length)}
            note={mode === 'section' ? `শাখা ${effectiveSection}` : 'সম্পূর্ণ শ্রেণি'}
          />
          <StatCard
            label="উত্তীর্ণ শিক্ষার্থী"
            value={toBengaliDigits(passedCount)}
            note={`অকৃতকার্য: ${toBengaliDigits(Math.max(0, entries.length - passedCount))}`}
            tone="green"
          />
          <StatCard
            label="সর্বোচ্চ GPA"
            value={formatBengaliGpa(topGpa)}
            note={entries[0] ? `১ম: ${entries[0].student.name}` : 'তথ্য নেই'}
            tone="green"
          />
          <StatCard
            label="যৌথ / সমান স্থান (Tie)"
            value={toBengaliDigits(tiedCount)}
            note="সমান GPA ও মোট নম্বরে একই স্থান"
            tone={tiedCount > 0 ? 'amber' : 'default'}
          />
        </div>

        {/* Filter Bar */}
        <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019] sm:p-5">
          <div className="flex flex-wrap items-end gap-3">
            {/* Mode Toggle */}
            <div>
              <span className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">
                তালিকার ধরন
              </span>
              <div className="inline-flex rounded-xl border border-[#DCE5DF] bg-[#F4F8F5] p-1 dark:border-[#233D30] dark:bg-[#162A21]">
                <button
                  type="button"
                  onClick={() => setMode('section')}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition ${
                    mode === 'section'
                      ? 'bg-[#064526] text-white dark:bg-[#118248]'
                      : 'text-[#4C5E56] hover:text-[#064526] dark:text-[#BFD3C8] dark:hover:text-[#7CE0A8]'
                  }`}
                >
                  শাখাভিত্তিক
                </button>
                <button
                  type="button"
                  onClick={() => setMode('class')}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition ${
                    mode === 'class'
                      ? 'bg-[#064526] text-white dark:bg-[#118248]'
                      : 'text-[#4C5E56] hover:text-[#064526] dark:text-[#BFD3C8] dark:hover:text-[#7CE0A8]'
                  }`}
                >
                  শ্রেণিভিত্তিক
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">
                শ্রেণি
              </label>
              <select
                value={effectiveClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setSelectedTemplateId('');
                }}
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:focus:border-[#6EE0A0]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} শ্রেণি
                  </option>
                ))}
              </select>
            </div>

            {mode === 'section' && (
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">
                  শাখা
                </label>
                <select
                  value={effectiveSection}
                  onChange={(e) => {
                    setSelectedSection(e.target.value);
                    setSelectedTemplateId('');
                  }}
                  className="rounded-xl border border-[#C9E2D2] bg-[#F4FAF6] px-3.5 py-2 text-[13px] font-bold text-[#064526] outline-none focus:border-[#064526] dark:border-[#2A5942] dark:bg-[#163022] dark:text-[#7CE0A8] dark:focus:border-[#6EE0A0]"
                >
                  {(sectionOptions.length > 0 ? sectionOptions : ['ক']).map((sec) => (
                    <option key={sec} value={sec}>
                      শাখা {sec}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">
                গণনার উৎস
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as 'template' | 'exam')}
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:focus:border-[#6EE0A0]"
              >
                <option value="template">রেজাল্ট কার্ড টেমপ্লেট</option>
                <option value="exam">পরীক্ষার নম্বরপত্র</option>
              </select>
            </div>

            {sourceType === 'template' ? (
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">
                  টেমপ্লেট নির্বাচন
                </label>
                <select
                  value={activeTemplate?.id ?? ''}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  disabled={matchingTemplates.length === 0}
                  className="min-w-[210px] rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] disabled:bg-[#F5F7F6] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:disabled:bg-[#14231C]"
                >
                  {matchingTemplates.length === 0 ? (
                    <option value="">কোনো টেমপ্লেট নেই</option>
                  ) : (
                    matchingTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} {t.status === 'Published' ? '(প্রকাশিত)' : '(খসড়া)'}
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]">
                  পরীক্ষা নির্বাচন
                </label>
                <select
                  value={activeExam?.id ?? ''}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  disabled={exams.length === 0}
                  className="min-w-[210px] rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] disabled:bg-[#F5F7F6] dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:disabled:bg-[#14231C]"
                >
                  {exams.length === 0 ? (
                    <option value="">কোনো পরীক্ষা নেই</option>
                  ) : (
                    exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div className="relative ml-auto min-w-[210px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D8077] dark:text-[#84A192]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="নাম, রোল বা ID খুঁজুন..."
                className="w-full rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-[#064526] focus:bg-white dark:border-[#2A493A] dark:bg-[#0E1B15] dark:text-[#EAF4EE] dark:placeholder-[#6B8778] dark:focus:border-[#6EE0A0] dark:focus:bg-[#112019]"
              />
            </div>
          </div>
          <p className="mt-3 border-t border-[#EEF2EF] pt-2.5 text-[11.5px] text-[#5B6C64] dark:border-[#233D30] dark:text-[#9CB4A7]">
            মেধা ক্রম নির্ধারণের নিয়ম: উত্তীর্ণ শিক্ষার্থী অগ্রাধিকার → কম অকৃতকার্য বিষয় → সর্বোচ্চ GPA → মোট প্রাপ্ত নম্বর → শতকরা হার → রোল। সমান GPA ও মোট নম্বর হলে উভয়কে একই যৌথ স্থান (Tie) দেওয়া হয়।
          </p>
        </section>
      </div>

      {/* Printable Merit List Sheet (always crisp white paper for print fidelity) */}
      <section className="print-landscape relative overflow-hidden rounded-[18px] border-2 border-[#064526]/20 bg-white p-5 text-[#0E1B2A] dark:border-[#2A5942] sm:p-6 print:rounded-none print:border-[#064526] print:p-4 dark:bg-[#112019] dark:text-[#EAF4EE]">
        {showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
          >
            <img
              src={settings.logoUrl!.trim()}
              alt=""
              onError={() => setWmFailed(true)}
              className="h-64 w-64 object-contain opacity-[0.055]"
            />
          </div>
        )}

        <div className="relative z-10">
          {/* Official Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#064526] pb-3.5">
            <div className="flex items-center gap-3">
              <SchoolLogoImage
                src={settings.logoUrl}
                schoolName={settings.schoolName}
                size="md"
              />
              <div>
                <h2 className="font-display text-[20px] font-extrabold text-[#064526] dark:text-[#8DF0B8]">
                  {settings.schoolName}
                </h2>
                {settings.address && (
                  <p className="text-[12px] text-[#52645C] dark:text-[#9CB4A7]">{settings.address}</p>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-[#064526] px-3 py-1 text-[12px] font-bold text-white">
                <Trophy className="h-3.5 w-3.5" />
                {mode === 'section' ? 'শাখাভিত্তিক মেধা তালিকা' : 'শ্রেণিভিত্তিক মেধা তালিকা'}
              </p>
              <p className="mt-1 text-[12px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                {activeTitleLabel} · শিক্ষাবর্ষ {selectedAcademicYear}
              </p>
              <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                {effectiveClass} শ্রেণি
                {mode === 'section' ? ` · শাখা ${effectiveSection}` : ' · সকল শাখা সমন্বিত'}
              </p>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD8D0] bg-[#F8FBF9] p-10 text-center dark:border-[#2A493A] dark:bg-[#162920]">
              <Users className="mx-auto h-9 w-9 text-[#92A59B]" />
              <p className="mt-2 font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                মেধা তালিকা তৈরির মতো তথ্য পাওয়া যায়নি
              </p>
              <p className="mt-1 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
                অনুগ্রহ করে অন্য শ্রেণি, শাখা অথবা পরীক্ষা/টেমপ্লেট নির্বাচন করুন।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse border border-[#B8CBBF] text-left text-[12.5px]">
                <thead className="bg-[#064526] text-white">
                  <tr>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      মেধা স্থান
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 font-bold">
                      শিক্ষার্থী (ছবি ও নাম)
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      রোল
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      শাখা ও বিভাগ
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      প্রাপ্ত / পূর্ণমান
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      শতকরা
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      GPA
                    </th>
                    <th className="border border-[#0C5A34] px-3 py-2.5 text-center font-bold">
                      গ্রেড / মন্তব্য
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((entry, idx) => {
                    const isTop3 = entry.passed && entry.rank <= 3;
                    return (
                      <tr
                        key={entry.student.id}
                        className={
                          !entry.passed
                            ? 'bg-[#FEF3F2]/60 dark:bg-[#3A1614]/80'
                            : idx % 2 === 1
                              ? 'bg-[#F6FAF7] dark:bg-[#162920]'
                              : 'bg-white dark:bg-[#112019]'
                        }
                      >
                        <td className="border border-[#CBD8D0] px-3 py-2 text-center dark:border-[#2A493A]">
                          <span
                            className={`inline-flex min-w-[34px] items-center justify-center rounded-md px-2 py-0.5 font-display text-[13.5px] font-extrabold ${
                              isTop3
                                ? 'bg-[#FDE68A] text-[#78350F] dark:bg-[#523A12]'
                                : entry.passed
                                  ? 'bg-[#E3F4EA] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                                  : 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {toBengaliDigits(entry.rank)}
                          </span>
                          {entry.tiedWithCount > 1 && (
                            <span className="mt-0.5 block text-[10px] font-bold text-[#9A630A]">
                              যৌথ স্থান
                            </span>
                          )}
                        </td>
                        <td className="border border-[#CBD8D0] px-3 py-2 dark:border-[#2A493A]">
                          <div className="flex items-center gap-2.5">
                            <UserAvatarPhoto
                              src={entry.student.photoUrl}
                              name={entry.student.name}
                              size="xs"
                              tone="mint"
                            />
                            <div>
                              <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{entry.student.name}</p>
                              <p className="font-latin text-[10.5px] text-[#64756D] dark:text-[#9CB4A7]">
                                {entry.student.studentId}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="tabular-nums border border-[#CBD8D0] px-3 py-2 text-center font-bold dark:border-[#2A493A]">
                          {toBengaliDigits(entry.student.roll)}
                        </td>
                        <td className="border border-[#CBD8D0] px-3 py-2 text-center text-[12px] dark:border-[#2A493A]">
                          <span className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            শাখা {entry.student.section}
                          </span>
                          <span className="block text-[10.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                            {entry.student.group}
                          </span>
                        </td>
                        <td className="tabular-nums border border-[#CBD8D0] px-3 py-2 text-center font-semibold dark:border-[#2A493A]">
                          {toBengaliDigits(entry.totalObtained)} /{' '}
                          {toBengaliDigits(entry.totalFullMarks)}
                        </td>
                        <td className="tabular-nums border border-[#CBD8D0] px-3 py-2 text-center text-[#52645C] dark:border-[#2A493A] dark:text-[#9CB4A7]">
                          {toBengaliDigits(entry.percentage)}%
                        </td>
                        <td className="tabular-nums border border-[#CBD8D0] px-3 py-2 text-center font-display text-[15px] font-extrabold text-[#064526] dark:border-[#2A493A] dark:text-[#8DF0B8]">
                          {formatBengaliGpa(entry.gpa)}
                        </td>
                        <td className="border border-[#CBD8D0] px-3 py-2 text-center dark:border-[#2A493A]">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                              entry.passed
                                ? 'bg-[#D7F3E0] text-[#066B38] dark:text-[#6EE0A0]'
                                : 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
                            }`}
                          >
                            {entry.letterGrade} · {entry.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                          </span>
                          {!entry.passed && entry.failedSubjects > 0 && (
                            <span className="mt-0.5 block text-[10px] font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                              {toBengaliDigits(entry.failedSubjects)} বিষয়ে ফেল
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Print Signatures */}
          <div className="mt-10 hidden items-end justify-between px-4 text-[11.5px] font-semibold text-[#3B4C44] print:flex dark:text-[#C5D8CD]">
            <div className="border-t border-[#4C5D55] px-6 pt-1">শ্রেণি শিক্ষকের স্বাক্ষর</div>
            <div className="border-t border-[#4C5D55] px-6 pt-1">পরীক্ষা নিয়ন্ত্রক</div>
            <div className="border-t border-[#4C5D55] px-6 pt-1">অধ্যক্ষের স্বাক্ষর ও সিল</div>
          </div>
        </div>
      </section>
    </div>
  );
}
