import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Layers,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePortal } from '../../context/PortalContext';
import type {
  GradingScaleBand,
  PaperCombinationRule,
  ResultCalcSubjectType,
  ResultCalculationConfig,
  SubjectCalculationRule,
} from '../../data/portalTypes';
import { formatBengaliGpa, toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass, getSubjectsForClassAndSection } from '../../utils/academicFilters';
import {
  DEFAULT_GRADING_SCALE,
  SUBJECT_TYPE_LABELS,
  buildSamplePreviewScores,
  calculateResultFromScores,
  createDefaultResultConfig,
  getTotalExamWeight,
  validateResultConfig,
  type RawSubjectExamScore,
} from '../../utils/resultCalculation';

const WIZARD_STEPS = [
  { id: 1, label: 'সাধারণ তথ্য' },
  { id: 2, label: 'পরীক্ষা নির্বাচন' },
  { id: 3, label: 'বিষয় ও পত্র সমন্বয়' },
  { id: 4, label: 'বিষয়ভিত্তিক নিয়ম' },
  { id: 5, label: 'গ্রেডিং সিস্টেম' },
  { id: 6, label: 'প্রিভিউ ও যাচাই' },
  { id: 7, label: 'সেভ ও অ্যাপ্লাই' },
] as const;

export function ResultCalculationConfigModule({
  onAppliedExam,
}: {
  onAppliedExam?: (examId: string) => void;
}) {
  const {
    classes,
    exams,
    settings,
    resultConfigs,
    academicSessions,
    selectedAcademicYear,
    saveResultConfig,
    deleteResultConfig,
    applyResultConfigToExam,
  } = usePortal();

  const academicYears = useMemo(
    () => academicSessions.map((s) => s.year),
    [academicSessions]
  );

  const [classFilter, setClassFilter] = useState('সকল');
  const [yearFilter, setYearFilter] = useState('সকল');
  const [editing, setEditing] = useState<ResultCalculationConfig | null>(null);
  const [step, setStep] = useState(1);
  const [previewScores, setPreviewScores] = useState<RawSubjectExamScore[]>([]);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const filteredConfigs = useMemo(
    () =>
      resultConfigs.filter((c) => {
        if (classFilter !== 'সকল' && c.className !== classFilter) return false;
        if (yearFilter !== 'সকল' && c.academicYear !== yearFilter) return false;
        return true;
      }),
    [resultConfigs, classFilter, yearFilter]
  );

  const openNewWizard = () => {
    const draft = createDefaultResultConfig({
      academicYear: selectedAcademicYear || settings.academicYear || '২০২৬',
      className: classes[0]?.name || 'নবম',
      section: 'সকল',
      exams,
    });
    setEditing(draft);
    setPreviewScores(buildSamplePreviewScores(draft));
    setStep(1);
  };

  const openEditWizard = (cfg: ResultCalculationConfig) => {
    const clone: ResultCalculationConfig = JSON.parse(JSON.stringify(cfg));
    setEditing(clone);
    setPreviewScores(buildSamplePreviewScores(clone));
    setStep(1);
  };

  const handleDuplicate = (cfg: ResultCalculationConfig) => {
    const copy: ResultCalculationConfig = {
      ...JSON.parse(JSON.stringify(cfg)),
      id: `rc-${Date.now()}`,
      name: `${cfg.name} (কপি)`,
      appliedExamId: undefined,
      updatedAt: new Date().toLocaleDateString('bn-BD'),
    };
    saveResultConfig(copy);
    showToast(`"${copy.name}" তৈরি করা হয়েছে।`);
  };

  const handleDelete = (cfg: ResultCalculationConfig) => {
    deleteResultConfig(cfg.id);
    showToast(`"${cfg.name}" মুছে ফেলা হয়েছে।`);
  };

  if (editing) {
    return (
      <ResultConfigWizard
        config={editing}
        step={step}
        onStepChange={(next) => {
          if (next === 6) {
            setPreviewScores((prev) => {
              const generated = buildSamplePreviewScores(editing);
              return generated.map((g) => {
                const existing = prev.find(
                  (p) => p.examId === g.examId && p.subjectName === g.subjectName
                );
                return existing ? { ...g, obtained: existing.obtained } : g;
              });
            });
          }
          setStep(next);
        }}
        onChange={setEditing}
        previewScores={previewScores}
        onPreviewScoresChange={setPreviewScores}
        onCancel={() => setEditing(null)}
        onSave={(targetExamId) => {
          const toSave: ResultCalculationConfig = {
            ...editing,
            appliedExamId: targetExamId || editing.appliedExamId,
          };
          saveResultConfig(toSave);
          if (targetExamId) {
            applyResultConfigToExam(toSave.id, targetExamId);
            onAppliedExam?.(targetExamId);
          }
          setEditing(null);
          showToast(
            targetExamId
              ? `"${toSave.name}" সংরক্ষণ করে পরীক্ষায় প্রয়োগ করা হয়েছে।`
              : `"${toSave.name}" সফলভাবে সংরক্ষিত হয়েছে।`
          );
        }}
      />
    );
  }

  // Pick a featured config for the visual 4-step pipeline chart
  const featured = filteredConfigs[0] ?? resultConfigs[0];
  const featuredCombo = featured?.subjectCombinations[0];

  return (
    <div className="space-y-5">
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Visual 4-Step Result Calculation Chart */}
      <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              রেজাল্ট ক্যালকুলেশন চার্ট
            </h2>
            <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              একাধিক পরীক্ষা ও পত্র একত্র করে একবার নিয়ম সেট করলেই স্বয়ংক্রিয়ভাবে চূড়ান্ত ফলাফল তৈরি হবে।
            </p>
          </div>
          <button
            type="button"
            onClick={openNewWizard}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
          >
            <Plus className="h-4 w-4" />
            নতুন কনফিগারেশন তৈরি করুন
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7FBF8] p-4 dark:border-[#233D30] dark:bg-[#162920]">
            <p className="text-[11px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">ধাপ ১ — পরীক্ষার সমন্বয়</p>
            <div className="mt-2 space-y-1.5 text-[13px]">
              {featured && featured.examWeights.length > 0 ? (
                <>
                  {featured.examWeights.slice(0, 2).map((ew) => (
                    <div key={ew.examId} className="flex justify-between gap-2">
                      <span className="truncate text-[#1F3129]">{ew.examName}</span>
                      <span className="tabular-nums shrink-0 font-bold text-[#064526] dark:text-[#8DF0B8]">
                        {featured.examMode === 'direct'
                          ? 'সরাসরি'
                          : `${toBengaliDigits(ew.weightPercent)}%`}
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-[#DCE5DF] pt-1.5 flex justify-between font-bold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]">
                    <span>মোট ওজন</span>
                    <span className="tabular-nums">
                      {featured.examMode === 'direct'
                        ? 'সরাসরি যোগ'
                        : `${toBengaliDigits(getTotalExamWeight(featured))}%`}
                    </span>
                  </div>
                </>
              ) : (
                <div className="space-y-1 text-[#52645C] dark:text-[#9CB4A7]">
                  <div className="flex justify-between">
                    <span>কুইজ পরীক্ষা</span>
                    <span className="font-bold text-[#064526] dark:text-[#8DF0B8]">২৫%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>বার্ষিক পরীক্ষা</span>
                    <span className="font-bold text-[#064526] dark:text-[#8DF0B8]">৭৫%</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7FBF8] p-4 dark:border-[#233D30] dark:bg-[#162920]">
            <p className="text-[11px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">ধাপ ২ — বিষয় ও পত্র সমন্বয়</p>
            <div className="mt-2 space-y-1.5 text-[13px]">
              {featuredCombo ? (
                <>
                  {featuredCombo.papers.slice(0, 2).map((p) => (
                    <div key={p.subjectName} className="flex justify-between">
                      <span className="truncate text-[#1F3129]">{p.subjectName}</span>
                      <span className="tabular-nums font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {toBengaliDigits(p.fullMarks)}
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-[#DCE5DF] pt-1.5 flex justify-between font-bold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]">
                    <span>{featuredCombo.combinedSubjectName}</span>
                    <span className="tabular-nums">
                      {toBengaliDigits(
                        featuredCombo.papers.reduce((a, p) => a + p.fullMarks, 0)
                      )}
                    </span>
                  </div>
                </>
              ) : (
                <div className="space-y-1 text-[#52645C] dark:text-[#9CB4A7]">
                  <div className="flex justify-between">
                    <span>বাংলা ১ম পত্র</span>
                    <span className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">৮০</span>
                  </div>
                  <div className="flex justify-between">
                    <span>বাংলা ২য় পত্র</span>
                    <span className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">৭০</span>
                  </div>
                  <div className="border-t border-[#DCE5DF] pt-1 flex justify-between font-bold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]">
                    <span>বাংলা (সমন্বিত)</span>
                    <span>১৫০</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7FBF8] p-4 dark:border-[#233D30] dark:bg-[#162920]">
            <p className="text-[11px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">ধাপ ৩ — বিষয়ভিত্তিক ক্যালকুলেশন</p>
            <ul className="mt-2 space-y-1 text-[12.5px] text-[#354840]">
              <li>• সাধারণ: প্রাপ্ত নম্বর ও পূর্ণমান</li>
              <li>• ব্যবহারিক: তত্ত্বীয় + ব্যবহারিক</li>
              <li>• কোর্স: নির্ধারিত শর্ত ও পাস মার্ক</li>
              <li>• ঐচ্ছিক: বোনাস পয়েন্ট নিয়ম</li>
            </ul>
          </div>

          <div className="flex flex-col justify-between rounded-2xl bg-[#064526] p-4 text-white">
            <p className="text-[11px] font-bold text-[#B7DAC5]">ধাপ ৪ — চূড়ান্ত ফলাফল</p>
            <div className="mt-2">
              <p className="font-display text-[32px] font-extrabold leading-none">A+</p>
              <p className="mt-1 text-[12px] text-[#D7ECE0]">
                সর্বোচ্চ GPA {formatBengaliGpa(featured?.maxGpa ?? 5.0)} · স্বয়ংক্রিয় সমন্বয়
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#42554D]">
            <SlidersHorizontal className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            ফিল্টার:
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="শ্রেণি ফিল্টার"
            className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
          >
            <option value="সকল">সকল শ্রেণি</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="শিক্ষাবর্ষ ফিল্টার"
            className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
          >
            <option value="সকল">সকল শিক্ষাবর্ষ</option>
            {academicYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <p className="text-[12.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
          মোট কনফিগারেশন: {toBengaliDigits(filteredConfigs.length)}টি
        </p>
      </div>

      {/* Saved Configurations Grid */}
      {filteredConfigs.length === 0 ? (
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-10 text-center dark:border-[#233D30] dark:bg-[#112019]">
          <Calculator className="mx-auto h-9 w-9 text-[#8FA399]" />
          <p className="mt-3 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            কোনো রেজাল্ট ক্যালকুলেশন কনফিগারেশন পাওয়া যায়নি
          </p>
          <p className="mt-1 text-[13px] text-[#5B6C64] dark:text-[#9CB4A7]">
            উপরের বাটন থেকে নতুন একটি ৭-ধাপের কনফিগারেশন তৈরি করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredConfigs.map((cfg) => {
            const appliedExam = exams.find((e) => e.id === cfg.appliedExamId);
            const totalWeight = getTotalExamWeight(cfg);
            const validation = validateResultConfig(cfg);
            return (
              <div
                key={cfg.id}
                className="flex flex-col justify-between rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {cfg.name}
                      </h3>
                      <p className="mt-0.5 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                        শ্রেণি: {cfg.className} · শাখা: {cfg.section} · শিক্ষাবর্ষ: {cfg.academicYear}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2.5 py-0.5 text-[11.5px] font-bold ${
                        appliedExam
                          ? 'bg-[#DCF5E5] text-[#064526] dark:text-[#8DF0B8]'
                          : validation.valid
                            ? 'bg-[#EEF4F0] text-[#355444]'
                            : 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]'
                      }`}
                    >
                      {appliedExam ? 'প্রয়োগকৃত' : validation.valid ? 'প্রস্তুত' : 'অসম্পূর্ণ'}
                    </span>
                  </div>

                  {cfg.description && (
                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#4C5F56]">
                      {cfg.description}
                    </p>
                  )}

                  <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl bg-[#F4F9F6] p-3 text-center text-[12px] dark:bg-[#162920]">
                    <div>
                      <p className="text-[#5B6C64] dark:text-[#9CB4A7]">পরীক্ষা</p>
                      <p className="tabular-nums font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {toBengaliDigits(cfg.examWeights.length)}টি (
                        {cfg.examMode === 'direct'
                          ? 'সরাসরি'
                          : `${toBengaliDigits(totalWeight)}%`}
                        )
                      </p>
                    </div>
                    <div>
                      <p className="text-[#5B6C64] dark:text-[#9CB4A7]">পত্র সমন্বয়</p>
                      <p className="tabular-nums font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {toBengaliDigits(cfg.subjectCombinations.length)}টি
                      </p>
                    </div>
                    <div>
                      <p className="text-[#5B6C64] dark:text-[#9CB4A7]">বিষয় নিয়ম</p>
                      <p className="tabular-nums font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {toBengaliDigits(cfg.subjectRules.length)}টি
                      </p>
                    </div>
                  </div>

                  {cfg.examWeights.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {cfg.examWeights.map((ew) => (
                        <span
                          key={ew.examId}
                          className="rounded-md border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#1D3529] dark:border-[#233D30] dark:bg-[#112019]"
                        >
                          {ew.examName}:{' '}
                          {cfg.examMode === 'direct'
                            ? 'সরাসরি যোগ'
                            : `${toBengaliDigits(ew.weightPercent)}%`}
                        </span>
                      ))}
                    </div>
                  )}

                  {appliedExam && (
                    <p className="mt-3 text-[12.5px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      প্রয়োগকৃত পরীক্ষা: {appliedExam.name}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2EF] pt-3.5 dark:border-[#1E352A]">
                  <div className="flex items-center gap-2">
                    <select
                      value={cfg.appliedExamId ?? ''}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        applyResultConfigToExam(cfg.id, e.target.value);
                        onAppliedExam?.(e.target.value);
                        const ex = exams.find((x) => x.id === e.target.value);
                        showToast(`"${cfg.name}" পরীক্ষায় প্রয়োগ করা হয়েছে: ${ex?.name ?? ''}`);
                      }}
                      aria-label="পরীক্ষায় প্রয়োগ করুন"
                      className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#064526] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8]"
                    >
                      <option value="">পরীক্ষায় প্রয়োগ করুন…</option>
                      {exams
                        .filter((e) => !e.className || e.className === cfg.className)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name} ({e.className})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditWizard(cfg)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(cfg)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
                      title="ডুপ্লিকেট করুন"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(cfg)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF3F2] px-2.5 py-1.5 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEE4E2] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
                      title="মুছুন"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ───────────────────── 7-Step Wizard ───────────────────── */
function ResultConfigWizard({
  config,
  step,
  onStepChange,
  onChange,
  previewScores,
  onPreviewScoresChange,
  onCancel,
  onSave,
}: {
  config: ResultCalculationConfig;
  step: number;
  onStepChange: (step: number) => void;
  onChange: (next: ResultCalculationConfig) => void;
  previewScores: RawSubjectExamScore[];
  onPreviewScoresChange: (next: RawSubjectExamScore[]) => void;
  onCancel: () => void;
  onSave: (targetExamId?: string) => void;
}) {
  const { classes, exams, academicSessions } = usePortal();
  const academicYears = useMemo(
    () => academicSessions.map((s) => s.year),
    [academicSessions]
  );
  const [targetExamId, setTargetExamId] = useState(config.appliedExamId ?? '');

  const classSections = useMemo(
    () => getSectionsForClass(classes, config.className),
    [classes, config.className]
  );

  const classSubjects = useMemo(
    () =>
      getSubjectsForClassAndSection(
        classes,
        config.className,
        config.section === 'সকল' ? '' : config.section
      ),
    [classes, config.className, config.section]
  );

  const validation = useMemo(() => validateResultConfig(config), [config]);
  const totalWeight = useMemo(() => getTotalExamWeight(config), [config]);

  const previewResult = useMemo(
    () =>
      calculateResultFromScores({
        studentId: 'SAMPLE-01',
        studentName: 'প্রিভিউ হিসাব',
        roll: 1,
        section: config.section === 'সকল' ? 'ক' : config.section,
        config,
        rawScores: previewScores,
      }),
    [config, previewScores]
  );

  const toggleExam = (examId: string, examName: string) => {
    const exists = config.examWeights.some((w) => w.examId === examId);
    const nextWeights = exists
      ? config.examWeights.filter((w) => w.examId !== examId)
      : [
          ...config.examWeights,
          { examId, examName, weightPercent: 0, mode: config.examMode },
        ];
    onChange({ ...config, examWeights: nextWeights });
  };

  const distributeWeightsEvenly = () => {
    const n = config.examWeights.length;
    if (n === 0) return;
    const base = Math.floor(100 / n);
    const remainder = 100 - base * n;
    onChange({
      ...config,
      examWeights: config.examWeights.map((w, idx) => ({
        ...w,
        weightPercent: base + (idx === n - 1 ? remainder : 0),
      })),
    });
  };

  const addPaperCombination = () => {
    const nextCombo: PaperCombinationRule = {
      id: `combo-${Date.now()}`,
      combinedSubjectName: 'বাংলা',
      papers: [
        { subjectName: 'বাংলা ১ম পত্র', fullMarks: 80, passMarks: 26 },
        { subjectName: 'বাংলা ২য় পত্র', fullMarks: 70, passMarks: 23 },
      ],
      sumPapers: true,
      combinedGrading: true,
      separatePaperPass: false,
    };
    onChange({
      ...config,
      subjectCombinations: [...config.subjectCombinations, nextCombo],
    });
  };

  const updateCombo = (id: string, patch: Partial<PaperCombinationRule>) => {
    onChange({
      ...config,
      subjectCombinations: config.subjectCombinations.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    });
  };

  const addSubjectRule = (preset?: Partial<SubjectCalculationRule>) => {
    const nextRule: SubjectCalculationRule = {
      id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      subjectName: preset?.subjectName ?? '',
      type: preset?.type ?? 'regular',
      fullMarks: preset?.fullMarks ?? 100,
      passMarks: preset?.passMarks ?? 33,
      theoryFullMarks: preset?.theoryFullMarks,
      theoryPassMarks: preset?.theoryPassMarks,
      practicalFullMarks: preset?.practicalFullMarks,
      practicalPassMarks: preset?.practicalPassMarks,
      courseCode: preset?.courseCode,
      coursePassCondition: preset?.coursePassCondition,
      separatePassRequired: preset?.separatePassRequired ?? false,
      countsTowardGpa: preset?.countsTowardGpa ?? true,
    };
    onChange({ ...config, subjectRules: [...config.subjectRules, nextRule] });
  };

  const importClassSubjectsAsRules = () => {
    const existingNames = new Set(config.subjectRules.map((r) => r.subjectName.trim()));
    const toAdd: SubjectCalculationRule[] = classSubjects
      .filter((s) => !existingNames.has(s.name.trim()))
      .map((s, idx) => {
        const hasPractical = (s.practicalMax ?? 0) > 0;
        const type: ResultCalcSubjectType = s.isOptional
          ? 'optional'
          : hasPractical
            ? 'practical'
            : 'regular';
        return {
          id: `sr-imp-${Date.now()}-${idx}`,
          subjectName: s.name,
          type,
          fullMarks: s.fullMarks || 100,
          passMarks: s.passMarks || 33,
          theoryFullMarks: hasPractical ? s.fullMarks - s.practicalMax : undefined,
          theoryPassMarks: hasPractical ? Math.round((s.fullMarks - s.practicalMax) * 0.33) : undefined,
          practicalFullMarks: hasPractical ? s.practicalMax : undefined,
          practicalPassMarks: hasPractical ? Math.round(s.practicalMax * 0.33) : undefined,
          separatePassRequired: hasPractical,
          countsTowardGpa: true,
        };
      });
    if (toAdd.length > 0) {
      onChange({ ...config, subjectRules: [...config.subjectRules, ...toAdd] });
    }
  };

  const updateRule = (id: string, patch: Partial<SubjectCalculationRule>) => {
    onChange({
      ...config,
      subjectRules: config.subjectRules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const updateBand = (idx: number, patch: Partial<GradingScaleBand>) => {
    onChange({
      ...config,
      gradingScale: config.gradingScale.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + back button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
          >
            <ArrowLeft className="h-4 w-4" />
            তালিকায় ফিরুন
          </button>
          <div>
            <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              {config.name || 'নতুন রেজাল্ট ক্যালকুলেশন কনফিগারেশন'}
            </h2>
            <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
              ধাপ {toBengaliDigits(step)} / ৭ — {WIZARD_STEPS[step - 1].label}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSave(targetExamId || undefined)}
          disabled={!validation.valid}
          title={!validation.valid ? validation.errors[0] : undefined}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          সংরক্ষণ করুন
        </button>
      </div>

      {/* 7-Step Progress Bar */}
      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white p-3 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex min-w-[780px] items-center gap-2">
          {WIZARD_STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onStepChange(s.id)}
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#064526] text-white'
                    : done
                      ? 'bg-[#E5F4EB] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                      : 'bg-[#F5F8F6] text-[#5B6C64] hover:bg-[#EBF2EE] dark:bg-[#162920] dark:text-[#9CB4A7] dark:hover:bg-[#1C382B]'
                }`}
              >
                <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/20 text-[11px] font-bold">
                  {done ? <Check className="h-3.5 w-3.5" /> : toBengaliDigits(s.id)}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 sm:p-6 dark:border-[#233D30] dark:bg-[#112019]">
        {/* Step 1: General Info */}
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              ১. সাধারণ তথ্য
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-1.5 block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                  কনফিগারেশনের নাম *
                </label>
                <input
                  type="text"
                  value={config.name}
                  onChange={(e) => onChange({ ...config, name: e.target.value })}
                  placeholder="যেমন: নবম শ্রেণি বার্ষিক সমন্বিত ফলাফল ২০২৬"
                  className="w-full rounded-xl border border-[#DCE5DF] px-4 py-2.5 text-[14px] outline-none focus:border-[#064526] dark:border-[#233D30]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                  শিক্ষাবর্ষ *
                </label>
                <select
                  value={config.academicYear}
                  onChange={(e) => onChange({ ...config, academicYear: e.target.value })}
                  className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[14px] dark:border-[#233D30] dark:bg-[#112019]"
                >
                  {academicYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                  শ্রেণি *
                </label>
                <select
                  value={config.className}
                  onChange={(e) =>
                    onChange({ ...config, className: e.target.value, section: 'সকল' })
                  }
                  className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[14px] dark:border-[#233D30] dark:bg-[#112019]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                  শাখা
                </label>
                <select
                  value={config.section}
                  onChange={(e) => onChange({ ...config, section: e.target.value })}
                  className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[14px] dark:border-[#233D30] dark:bg-[#112019]"
                >
                  <option value="সকল">সকল শাখা</option>
                  {classSections.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="mb-1.5 block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                  বিবরণ (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={config.description ?? ''}
                  onChange={(e) => onChange({ ...config, description: e.target.value })}
                  placeholder="এই রেজাল্ট ক্যালকুলেশন নিয়মের সংক্ষিপ্ত ব্যাখ্যা লিখুন..."
                  className="w-full rounded-xl border border-[#DCE5DF] px-4 py-2.5 text-[13.5px] outline-none focus:border-[#064526] dark:border-[#233D30]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Exam Combination & Weight */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  ২. পরীক্ষা নির্বাচন ও ওজন (Weight)
                </h3>
                <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  একটি চূড়ান্ত ফলাফলের অধীনে কোন কোন পরীক্ষা থাকবে এবং প্রতিটি পরীক্ষার শতাংশ নির্ধারণ করুন।
                </p>
              </div>
              <div
                className={`rounded-xl px-4 py-2 text-[13px] font-bold ${
                  config.examMode === 'direct'
                    ? 'bg-[#E5F4EB] text-[#064526] dark:text-[#8DF0B8]'
                    : Math.abs(totalWeight - 100) <= 0.01
                      ? 'bg-[#DCF5E5] text-[#064526] dark:text-[#8DF0B8]'
                      : 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
                }`}
              >
                {config.examMode === 'direct'
                  ? 'সরাসরি যোগ মোড সক্রিয়'
                  : `মোট ওজন: ${toBengaliDigits(totalWeight)}% / ১০০%`}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[#F4F9F6] p-3 dark:bg-[#162920]">
              <button
                type="button"
                onClick={() => onChange({ ...config, examMode: 'weighted' })}
                className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-[13px] font-semibold ${
                  config.examMode === 'weighted'
                    ? 'bg-[#064526] text-white'
                    : 'border border-[#DCE5DF] bg-white text-[#33483F] dark:border-[#233D30] dark:bg-[#112019]'
                }`}
              >
                শতাংশ অনুযায়ী হিসাব (Weighted %)
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...config, examMode: 'direct' })}
                className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-[13px] font-semibold ${
                  config.examMode === 'direct'
                    ? 'bg-[#064526] text-white'
                    : 'border border-[#DCE5DF] bg-white text-[#33483F] dark:border-[#233D30] dark:bg-[#112019]'
                }`}
              >
                সরাসরি নম্বর যোগ (Direct Sum)
              </button>
              {config.examMode === 'weighted' && config.examWeights.length > 0 && (
                <button
                  type="button"
                  onClick={distributeWeightsEvenly}
                  className="ml-auto cursor-pointer rounded-lg border border-[#C9E8D4] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                >
                  সমানভাবে ১০০% ভাগ করুন
                </button>
              )}
            </div>

            <div className="divide-y divide-[#EEF2EF] rounded-2xl border border-[#DCE5DF] dark:divide-[#1E352A] dark:border-[#233D30]">
              {exams.length === 0 ? (
                <p className="p-6 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  কোনো পরীক্ষা পাওয়া যায়নি। প্রথমে পরীক্ষা তৈরি করুন।
                </p>
              ) : (
                exams.map((ex) => {
                  const selected = config.examWeights.find((w) => w.examId === ex.id);
                  return (
                    <div
                      key={ex.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <label className="flex cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={Boolean(selected)}
                          onChange={() => toggleExam(ex.id, ex.name)}
                          className="h-4 w-4 accent-[#064526]"
                        />
                        <div>
                          <p className="text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{ex.name}</p>
                          <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                            {ex.type} · শ্রেণি: {ex.className} · শিক্ষাবর্ষ: {ex.session}
                          </p>
                        </div>
                      </label>
                      {selected && config.examMode === 'weighted' && (
                        <div className="flex items-center gap-2">
                          <span className="text-[12.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">ওজন (%)</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={selected.weightPercent}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              onChange({
                                ...config,
                                examWeights: config.examWeights.map((w) =>
                                  w.examId === ex.id ? { ...w, weightPercent: val } : w
                                ),
                              });
                            }}
                            className="tabular-nums w-24 rounded-lg border border-[#DCE5DF] px-3 py-1.5 text-right text-[14px] font-bold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]"
                          />
                        </div>
                      )}
                      {selected && config.examMode === 'direct' && (
                        <span className="rounded-md bg-[#E5F4EB] px-2.5 py-1 text-[12px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                          সরাসরি যোগ হবে
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Step 3: Subject & Paper Combination */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  ৩. বিষয় ও পত্র সমন্বয়
                </h3>
                <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  একাধিক পত্র একত্র করে (যেমন বাংলা ১ম পত্র + ২য় পত্র → বাংলা) একটি সমন্বিত বিষয় তৈরি করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={addPaperCombination}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#095530]"
              >
                <Plus className="h-4 w-4" />
                নতুন সমন্বিত বিষয় যোগ করুন
              </button>
            </div>

            {config.subjectCombinations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#C7D6CE] bg-[#F8FBF9] p-8 text-center dark:bg-[#162920]">
                <Layers className="mx-auto h-8 w-8 text-[#8BA196]" />
                <p className="mt-2 text-[14px] font-semibold text-[#33483F]">
                  এখনো কোনো পত্র সমন্বয় যোগ করা হয়নি
                </p>
                <p className="mt-1 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  চাইলে বাংলা ১ম+২য় বা ইংরেজি ১ম+২য় পত্র একত্র করতে উপরের বাটনে ক্লিক করুন, অথবা সরাসরি পরের ধাপে যান।
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {config.subjectCombinations.map((combo) => {
                  const totalFull = combo.papers.reduce((a, p) => a + (Number(p.fullMarks) || 0), 0);
                  return (
                    <div
                      key={combo.id}
                      className="rounded-2xl border border-[#DCE5DF] bg-[#F9FCFA] p-4 dark:border-[#233D30] dark:bg-[#162920]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-1 flex-wrap items-center gap-3">
                          <div className="min-w-[220px] flex-1">
                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                              সমন্বিত মূল বিষয়ের নাম
                            </label>
                            <input
                              type="text"
                              value={combo.combinedSubjectName}
                              onChange={(e) =>
                                updateCombo(combo.id, { combinedSubjectName: e.target.value })
                              }
                              className="w-full rounded-lg border border-[#DCE5DF] bg-white px-3 py-2 text-[14px] font-bold dark:border-[#233D30] dark:bg-[#112019]"
                            />
                          </div>
                          <div className="rounded-xl bg-[#064526] px-3.5 py-2 text-center text-white">
                            <p className="text-[10.5px] text-[#C6E3D2]">মোট পূর্ণমান</p>
                            <p className="tabular-nums font-display text-[17px] font-extrabold">
                              {toBengaliDigits(totalFull)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...config,
                              subjectCombinations: config.subjectCombinations.filter(
                                (c) => c.id !== combo.id
                              ),
                            })
                          }
                          className="cursor-pointer rounded-lg border border-[#FECACA] bg-[#FEF3F2] p-2 text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
                          title="মুছুন"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 space-y-2">
                        {combo.papers.map((paper, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-1 gap-2 rounded-xl border border-[#E4ECE7] bg-white p-3 sm:grid-cols-[1.5fr_0.7fr_0.7fr_auto] dark:border-[#233D30] dark:bg-[#112019]"
                          >
                            <input
                              type="text"
                              value={paper.subjectName}
                              onChange={(e) =>
                                updateCombo(combo.id, {
                                  papers: combo.papers.map((p, i) =>
                                    i === idx ? { ...p, subjectName: e.target.value } : p
                                  ),
                                })
                              }
                              placeholder="পত্রের নাম (যেমন: বাংলা ১ম পত্র)"
                              className="rounded-lg border border-[#DCE5DF] px-3 py-1.5 text-[13px] dark:border-[#233D30]"
                            />
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">পূর্ণমান</span>
                              <input
                                type="number"
                                min={1}
                                value={paper.fullMarks}
                                onChange={(e) =>
                                  updateCombo(combo.id, {
                                    papers: combo.papers.map((p, i) =>
                                      i === idx
                                        ? { ...p, fullMarks: Number(e.target.value) || 0 }
                                        : p
                                    ),
                                  })
                                }
                                className="tabular-nums w-full rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[13px] font-semibold dark:border-[#233D30]"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">পাস</span>
                              <input
                                type="number"
                                min={0}
                                value={paper.passMarks}
                                onChange={(e) =>
                                  updateCombo(combo.id, {
                                    papers: combo.papers.map((p, i) =>
                                      i === idx
                                        ? { ...p, passMarks: Number(e.target.value) || 0 }
                                        : p
                                    ),
                                  })
                                }
                                className="tabular-nums w-full rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[13px] font-semibold dark:border-[#233D30]"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateCombo(combo.id, {
                                  papers: combo.papers.filter((_, i) => i !== idx),
                                })
                              }
                              disabled={combo.papers.length <= 1}
                              className="cursor-pointer rounded-lg px-2 py-1 text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-40 dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateCombo(combo.id, {
                              papers: [
                                ...combo.papers,
                                { subjectName: '', fullMarks: 100, passMarks: 33 },
                              ],
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          আরও পত্র যুক্ত করুন
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-4 border-t border-[#E4ECE7] pt-3 text-[12.5px] font-medium text-[#2A3F36] dark:border-[#233D30]">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={combo.sumPapers}
                            onChange={(e) =>
                              updateCombo(combo.id, { sumPapers: e.target.checked })
                            }
                            className="accent-[#064526]"
                          />
                          পত্রগুলোর নম্বর যোগ করে মোট তৈরি হবে
                        </label>
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={combo.combinedGrading}
                            onChange={(e) =>
                              updateCombo(combo.id, { combinedGrading: e.target.checked })
                            }
                            className="accent-[#064526]"
                          />
                          সম্মিলিত নম্বরের ভিত্তিতে গ্রেড
                        </label>
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={combo.separatePaperPass}
                            onChange={(e) =>
                              updateCombo(combo.id, { separatePaperPass: e.target.checked })
                            }
                            className="accent-[#064526]"
                          />
                          প্রতিটি পত্রে আলাদা পাস বাধ্যতামূলক
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Step 4: Subject Calculation Rules */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  ৪. বিষয়ভিত্তিক ক্যালকুলেশন নিয়ম
                </h3>
                <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  সাধারণ, দুই পত্রের, ব্যবহারিক, কোর্সভিত্তিক এবং ঐচ্ছিক বিষয়ের জন্য আলাদা পূর্ণমান ও পাস নিয়ম নির্ধারণ করুন।
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {classSubjects.length > 0 && (
                  <button
                    type="button"
                    onClick={importClassSubjectsAsRules}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-3.5 py-2 text-[12.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
                  >
                    শ্রেণির বিষয় যুক্ত করুন ({toBengaliDigits(classSubjects.length)})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => addSubjectRule()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-2 text-[12.5px] font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  নতুন নিয়ম যোগ করুন
                </button>
              </div>
            </div>

            {config.subjectRules.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#C7D6CE] bg-[#F8FBF9] p-8 text-center text-[13.5px] text-[#5B6C64] dark:bg-[#162920] dark:text-[#9CB4A7]">
                এখনো কোনো বিষয়ভিত্তিক নিয়ম যোগ হয়নি। উপরের বাটন থেকে শ্রেণির বিষয়গুলো এক ক্লিকে যুক্ত করতে পারেন।
              </div>
            ) : (
              <div className="space-y-3">
                {config.subjectRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-2xl border border-[#DCE5DF] bg-[#F9FCFA] p-4 dark:border-[#233D30] dark:bg-[#162920]"
                  >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.4fr_1.1fr_0.7fr_0.7fr_auto]">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                          বিষয়ের নাম
                        </label>
                        <input
                          type="text"
                          value={rule.subjectName}
                          onChange={(e) => updateRule(rule.id, { subjectName: e.target.value })}
                          placeholder="যেমন: পদার্থবিজ্ঞান"
                          className="w-full rounded-lg border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                          বিষয়ের ধরন
                        </label>
                        <select
                          value={rule.type}
                          onChange={(e) =>
                            updateRule(rule.id, { type: e.target.value as ResultCalcSubjectType })
                          }
                          className="w-full rounded-lg border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
                        >
                          {(Object.keys(SUBJECT_TYPE_LABELS) as ResultCalcSubjectType[]).map((t) => (
                            <option key={t} value={t}>
                              {SUBJECT_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                          পূর্ণমান
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={rule.fullMarks}
                          onChange={(e) =>
                            updateRule(rule.id, { fullMarks: Number(e.target.value) || 0 })
                          }
                          className="tabular-nums w-full rounded-lg border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                          পাস নম্বর
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={rule.passMarks}
                          onChange={(e) =>
                            updateRule(rule.id, { passMarks: Number(e.target.value) || 0 })
                          }
                          className="tabular-nums w-full rounded-lg border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
                        />
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...config,
                              subjectRules: config.subjectRules.filter((r) => r.id !== rule.id),
                            })
                          }
                          className="cursor-pointer rounded-lg border border-[#FECACA] bg-[#FEF3F2] p-2 text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {rule.type === 'practical' && (
                      <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-[#E4ECE7] bg-white p-3 md:grid-cols-5 dark:border-[#233D30] dark:bg-[#112019]">
                        <div>
                          <label className="mb-1 block text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">তত্ত্বীয় পূর্ণমান</label>
                          <input
                            type="number"
                            value={rule.theoryFullMarks ?? 75}
                            onChange={(e) =>
                              updateRule(rule.id, { theoryFullMarks: Number(e.target.value) || 0 })
                            }
                            className="tabular-nums w-full rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[13px] dark:border-[#233D30]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">তত্ত্বীয় পাস</label>
                          <input
                            type="number"
                            value={rule.theoryPassMarks ?? 25}
                            onChange={(e) =>
                              updateRule(rule.id, { theoryPassMarks: Number(e.target.value) || 0 })
                            }
                            className="tabular-nums w-full rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[13px] dark:border-[#233D30]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">ব্যবহারিক পূর্ণমান</label>
                          <input
                            type="number"
                            value={rule.practicalFullMarks ?? 25}
                            onChange={(e) =>
                              updateRule(rule.id, {
                                practicalFullMarks: Number(e.target.value) || 0,
                              })
                            }
                            className="tabular-nums w-full rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[13px] dark:border-[#233D30]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">ব্যবহারিক পাস</label>
                          <input
                            type="number"
                            value={rule.practicalPassMarks ?? 8}
                            onChange={(e) =>
                              updateRule(rule.id, {
                                practicalPassMarks: Number(e.target.value) || 0,
                              })
                            }
                            className="tabular-nums w-full rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[13px] dark:border-[#233D30]"
                          />
                        </div>
                        <label className="flex cursor-pointer items-center gap-2 self-end pb-1.5 text-[12px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                          <input
                            type="checkbox"
                            checked={Boolean(rule.separatePassRequired)}
                            onChange={(e) =>
                              updateRule(rule.id, { separatePassRequired: e.target.checked })
                            }
                            className="accent-[#064526]"
                          />
                          আলাদা পাস বাধ্যতামূলক
                        </label>
                      </div>
                    )}

                    {rule.type === 'course' && (
                      <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-[#E4ECE7] bg-white p-3 md:grid-cols-2 dark:border-[#233D30] dark:bg-[#112019]">
                        <div>
                          <label className="mb-1 block text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">কোর্স কোড</label>
                          <input
                            type="text"
                            value={rule.courseCode ?? ''}
                            onChange={(e) => updateRule(rule.id, { courseCode: e.target.value })}
                            placeholder="যেমন: ICT-101"
                            className="w-full rounded-lg border border-[#DCE5DF] px-3 py-1.5 text-[13px] dark:border-[#233D30]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">
                            কোর্সভিত্তিক পাসের শর্ত
                          </label>
                          <input
                            type="text"
                            value={rule.coursePassCondition ?? ''}
                            onChange={(e) =>
                              updateRule(rule.id, { coursePassCondition: e.target.value })
                            }
                            placeholder="যেমন: ন্যূনতম ৪০% নম্বর ও প্রজেক্ট জমা আবশ্যক"
                            className="w-full rounded-lg border border-[#DCE5DF] px-3 py-1.5 text-[13px] dark:border-[#233D30]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center gap-4 text-[12px] font-medium text-[#354840]">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={rule.countsTowardGpa}
                          onChange={(e) =>
                            updateRule(rule.id, { countsTowardGpa: e.target.checked })
                          }
                          className="accent-[#064526]"
                        />
                        চূড়ান্ত GPA হিসাবে যুক্ত হবে
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 5: Grading System */}
        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  ৫. গ্রেডিং সিস্টেম ও GPA নিয়ম
                </h3>
                <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  নম্বরের পরিসর, লেটার গ্রেড, গ্রেড পয়েন্ট এবং ৪র্থ বিষয়ের নিয়ম প্রতিষ্ঠানের চাহিদা অনুযায়ী সাজান।
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...config,
                    gradingScale: DEFAULT_GRADING_SCALE.map((b) => ({ ...b })),
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                ডিফল্ট বোর্ড স্কেল
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-[#233D30]">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">সর্বনিম্ন (%)</th>
                    <th className="px-4 py-2.5 font-semibold">সর্বোচ্চ (%)</th>
                    <th className="px-4 py-2.5 font-semibold">গ্রেড</th>
                    <th className="px-4 py-2.5 font-semibold">Grade Point</th>
                    <th className="px-4 py-2.5 text-right font-semibold">অপশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] bg-white dark:divide-[#1E352A] dark:bg-[#112019]">
                  {config.gradingScale.map((band, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          value={band.minPercent}
                          onChange={(e) =>
                            updateBand(idx, { minPercent: Number(e.target.value) || 0 })
                          }
                          className="tabular-nums w-24 rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 dark:border-[#233D30]"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          value={band.maxPercent}
                          onChange={(e) =>
                            updateBand(idx, { maxPercent: Number(e.target.value) || 0 })
                          }
                          className="tabular-nums w-24 rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 dark:border-[#233D30]"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="text"
                          value={band.letter}
                          onChange={(e) => updateBand(idx, { letter: e.target.value })}
                          className="w-20 rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 font-bold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          step="0.25"
                          value={band.gpa}
                          onChange={(e) => updateBand(idx, { gpa: Number(e.target.value) || 0 })}
                          className="tabular-nums w-24 rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 font-semibold dark:border-[#233D30]"
                        />
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...config,
                              gradingScale: config.gradingScale.filter((_, i) => i !== idx),
                            })
                          }
                          className="cursor-pointer rounded-lg p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={() =>
                onChange({
                  ...config,
                  gradingScale: [
                    ...config.gradingScale,
                    { minPercent: 0, maxPercent: 0, letter: 'G', gpa: 0 },
                  ],
                })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
            >
              <Plus className="h-3.5 w-3.5" />
              নতুন গ্রেড ধাপ যোগ করুন
            </button>

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#DCE5DF] bg-[#F7FBF8] p-4 md:grid-cols-2 dark:border-[#233D30] dark:bg-[#162920]">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-bold text-[#1B2B25] dark:text-[#D1E3D8]">
                  ৪র্থ / ঐচ্ছিক বিষয়ের নিয়ম
                </label>
                <select
                  value={config.fourthSubjectMode}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      fourthSubjectMode: e.target.value as ResultCalculationConfig['fourthSubjectMode'],
                    })
                  }
                  className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
                >
                  <option value="bonus">বোনাস পয়েন্ট যোগ (নির্ধারিত থ্রেশহোল্ডের উপরে)</option>
                  <option value="exclude">GPA হিসাবের বাইরে থাকবে</option>
                  <option value="include">আবশ্যিক বিষয়ের মতো সরাসরি যুক্ত হবে</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-bold text-[#1B2B25] dark:text-[#D1E3D8]">
                    বোনাস থ্রেশহোল্ড
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={5}
                    value={config.fourthSubjectThreshold}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        fourthSubjectThreshold: Number(e.target.value) || 0,
                      })
                    }
                    className="tabular-nums w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-bold dark:border-[#233D30] dark:bg-[#112019]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-bold text-[#1B2B25] dark:text-[#D1E3D8]">
                    সর্বোচ্চ GPA
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={5}
                    value={config.maxGpa}
                    onChange={(e) =>
                      onChange({ ...config, maxGpa: Number(e.target.value) || 5 })
                    }
                    className="tabular-nums w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-bold dark:border-[#233D30] dark:bg-[#112019]"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                <input
                  type="checkbox"
                  checked={config.fourthSubjectEnabled}
                  onChange={(e) =>
                    onChange({ ...config, fourthSubjectEnabled: e.target.checked })
                  }
                  className="accent-[#064526]"
                />
                ৪র্থ / ঐচ্ছিক বিষয়ের নিয়ম সক্রিয় রাখুন
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                <input
                  type="checkbox"
                  checked={config.failIfAnyCompulsoryFails}
                  onChange={(e) =>
                    onChange({ ...config, failIfAnyCompulsoryFails: e.target.checked })
                  }
                  className="accent-[#064526]"
                />
                যেকোনো আবশ্যিক বিষয়ে ফেল করলে চূড়ান্ত ফলাফল F হবে
              </label>
            </div>
          </div>
        )}

        {/* Step 6: Live Preview & Verify */}
        {step === 6 && (
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                ৬. সূত্র প্রিভিউ ও যাচাই
              </h3>
              <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                নিচের পরীক্ষামূলক মান পরিবর্তন করে দেখুন কীভাবে একাধিক পরীক্ষা ও পত্র একত্র হয়ে চূড়ান্ত গ্রেড ও GPA তৈরি হয়।
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-[#233D30]">
              <table className="w-full min-w-[600px] text-left text-[13px]">
                <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">পরীক্ষা</th>
                    <th className="px-4 py-2.5 font-semibold">বিষয় / পত্র</th>
                    <th className="px-4 py-2.5 font-semibold">পূর্ণমান</th>
                    <th className="px-4 py-2.5 font-semibold">পরীক্ষামূলক প্রাপ্ত নম্বর</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF] bg-white dark:divide-[#1E352A] dark:bg-[#112019]">
                  {previewScores.map((row, idx) => (
                    <tr key={`${row.examId}-${row.subjectName}-${idx}`}>
                      <td className="px-4 py-2 text-[#52645C] dark:text-[#9CB4A7]">{row.examName}</td>
                      <td className="px-4 py-2 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{row.subjectName}</td>
                      <td className="tabular-nums px-4 py-2 text-[#5B6C64] dark:text-[#9CB4A7]">
                        {toBengaliDigits(row.fullMarks)}
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          min={0}
                          max={row.fullMarks}
                          value={row.obtained}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(row.fullMarks, Number(e.target.value) || 0)
                            );
                            onPreviewScoresChange(
                              previewScores.map((r, i) =>
                                i === idx ? { ...r, obtained: val } : r
                              )
                            );
                          }}
                          className="tabular-nums w-24 rounded-lg border border-[#DCE5DF] px-2.5 py-1 font-bold text-[#064526] dark:border-[#233D30] dark:text-[#8DF0B8]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7FBF8] p-4 dark:border-[#233D30] dark:bg-[#162920]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#064526] px-5 py-3.5 text-white">
                <div>
                  <p className="text-[12px] text-[#C9E5D4]">
                    চূড়ান্ত ফলাফল: {previewResult.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'} · মোট:{' '}
                    {toBengaliDigits(previewResult.totalObtained)} /{' '}
                    {toBengaliDigits(previewResult.totalFullMarks)} (
                    {toBengaliDigits(previewResult.percentage)}%)
                  </p>
                  <p className="text-[11.5px] text-[#A8CEB8]">
                    মূল GPA: {formatBengaliGpa(previewResult.baseGpa)} · ৪র্থ বোনাস: +
                    {formatBengaliGpa(previewResult.fourthBonus)}
                  </p>
                </div>
                <p className="tabular-nums font-display text-[28px] font-extrabold">
                  {previewResult.finalLetter} (GPA {formatBengaliGpa(previewResult.finalGpa)})
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E4ECE7] bg-white dark:border-[#233D30] dark:bg-[#112019]">
                <table className="w-full min-w-[560px] text-left text-[13px]">
                  <thead className="bg-[#F6FAF7] text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                    <tr>
                      <th className="px-4 py-2 font-semibold">বিষয়</th>
                      <th className="px-4 py-2 font-semibold">ধরন</th>
                      <th className="px-4 py-2 font-semibold">সমন্বিত প্রাপ্ত / পূর্ণমান</th>
                      <th className="px-4 py-2 font-semibold">GPA</th>
                      <th className="px-4 py-2 text-right font-semibold">গ্রেড</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                    {previewResult.subjects.map((sub) => (
                      <tr key={sub.key}>
                        <td className="px-4 py-2 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                          {sub.subjectName}
                          {sub.paperDetails && (
                            <p className="text-[11px] font-normal text-[#5B6C64] dark:text-[#9CB4A7]">
                              {sub.paperDetails
                                .map(
                                  (p) =>
                                    `${p.subjectName}: ${toBengaliDigits(p.obtained)}/${toBengaliDigits(p.fullMarks)}`
                                )
                                .join(' + ')}
                            </p>
                          )}
                          {!sub.passed && sub.failReason && (
                            <p className="text-[11px] font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                              {sub.failReason}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2 text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
                          {SUBJECT_TYPE_LABELS[sub.type]}
                        </td>
                        <td className="tabular-nums px-4 py-2 font-semibold">
                          {toBengaliDigits(sub.obtained)} / {toBengaliDigits(sub.fullMarks)}
                        </td>
                        <td className="tabular-nums px-4 py-2">{formatBengaliGpa(sub.gpa)}</td>
                        <td
                          className={`px-4 py-2 text-right font-bold ${
                            sub.passed ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B42318] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {sub.isFourthSubject && config.fourthSubjectMode === 'bonus'
                            ? `+${formatBengaliGpa(sub.bonusPoint)}`
                            : sub.letter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Step 7: Save & Apply */}
        {step === 7 && (
          <div className="space-y-4">
            <h3 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              ৭. সেভ ও অ্যাপ্লাই
            </h3>

            {!validation.valid ? (
              <div className="rounded-2xl border border-[#FECACA] bg-[#FEF3F2] p-4 dark:border-[#632925] dark:bg-[#3A1614]">
                <div className="flex items-center gap-2 font-bold text-[#B42318] dark:text-[#FCA5A5]">
                  <AlertTriangle className="h-5 w-5" />
                  সংরক্ষণের আগে নিচের বিষয়গুলো ঠিক করুন
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-[#912018]">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#BFE3CC] bg-[#EDF8F1] p-4 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5" />
                  কনফিগারেশনটি সম্পূর্ণ বৈধ ও সংরক্ষণের জন্য প্রস্তুত।
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCE5DF] bg-[#F8FBF9] p-4 text-[13px] md:grid-cols-4 dark:border-[#233D30] dark:bg-[#162920]">
              <div>
                <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">নাম</p>
                <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{config.name || '—'}</p>
              </div>
              <div>
                <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">শ্রেণি · শাখা</p>
                <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {config.className} · {config.section}
                </p>
              </div>
              <div>
                <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">নির্বাচিত পরীক্ষা</p>
                <p className="tabular-nums font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {toBengaliDigits(config.examWeights.length)}টি (
                  {config.examMode === 'direct'
                    ? 'সরাসরি যোগ'
                    : `${toBengaliDigits(totalWeight)}%`}
                  )
                </p>
              </div>
              <div>
                <p className="text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">পত্র সমন্বয় / বিষয় নিয়ম</p>
                <p className="tabular-nums font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {toBengaliDigits(config.subjectCombinations.length)} /{' '}
                  {toBengaliDigits(config.subjectRules.length)}টি
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
              <label className="mb-1.5 block text-[13px] font-bold text-[#1B2B25] dark:text-[#D1E3D8]">
                কোন পরীক্ষার ফলাফলে এই কনফিগারেশন প্রয়োগ করবেন? (ঐচ্ছিক)
              </label>
              <select
                value={targetExamId}
                onChange={(e) => setTargetExamId(e.target.value)}
                className="w-full max-w-[420px] rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold dark:border-[#233D30] dark:bg-[#112019]"
              >
                <option value="">আপাতত শুধু সংরক্ষণ করুন</option>
                {exams
                  .filter((e) => !e.className || e.className === config.className)
                  .map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.className})
                    </option>
                  ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Wizard Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (step > 1 ? onStepChange(step - 1) : onCancel())}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0E1B2A] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1C382B]"
        >
          <ArrowLeft className="h-4 w-4" />
          {step > 1 ? 'পূর্ববর্তী ধাপ' : 'বাতিল করুন'}
        </button>

        {step < 7 ? (
          <button
            type="button"
            onClick={() => onStepChange(step + 1)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
          >
            পরবর্তী ধাপ
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSave(targetExamId || undefined)}
            disabled={!validation.valid}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {targetExamId ? 'সংরক্ষণ ও পরীক্ষায় প্রয়োগ করুন' : 'কনফিগারেশন সংরক্ষণ করুন'}
          </button>
        )}
      </div>
    </div>
  );
}
