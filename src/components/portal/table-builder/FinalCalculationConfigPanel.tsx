import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  Scale,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import type {
  FinalCalculationRules,
  GradingScaleBand,
  GroupSubjectPassRule,
  ResultTableTemplate,
} from '../../../data/portalTypes';
import { formatBengaliGpa, toBengaliDigits } from '../../../utils/academic';
import {
  DEFAULT_FINAL_CALC_RULES,
  DEFAULT_GRADE_SCALE,
} from '../../../utils/tableBuilder';

export function FinalCalculationConfigPanel({
  template,
  onUpdateRules,
  onUpdateExamWeight,
}: {
  template: ResultTableTemplate;
  onUpdateRules: (next: FinalCalculationRules) => void;
  onUpdateExamWeight: (groupId: string, weightPercent: number) => void;
}) {
  const rules: FinalCalculationRules = {
    ...DEFAULT_FINAL_CALC_RULES,
    ...template.calculationRules,
    gradeScale:
      template.calculationRules?.gradeScale?.length
        ? template.calculationRules.gradeScale
        : DEFAULT_GRADE_SCALE,
  };

  const examGroups = template.groups.filter((g) => g.type !== 'calculation');
  const totalWeight = examGroups.reduce(
    (sum, g) => sum + (Number(g.weightPercent) || 0),
    0
  );
  const weightOk = examGroups.length === 0 || Math.abs(totalWeight - 100) < 0.01;

  const updateScaleBand = (index: number, patch: Partial<GradingScaleBand>) => {
    const nextScale = rules.gradeScale.map((b, i) =>
      i === index ? { ...b, ...patch } : b
    );
    onUpdateRules({ ...rules, gradeScale: nextScale });
  };

  const patchRules = (patch: Partial<FinalCalculationRules>) =>
    onUpdateRules({ ...rules, ...patch });

  return (
    <div className="space-y-4">
      <div className="rounded-[18px] border border-[#DCE5DF] bg-[#F4FAF6] px-5 py-3.5 text-[13px] text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]">
        <p className="font-bold">
          Final Calculation Configuration — শুধুই ক্যালকুলেশন নিয়ম (কোনো শিক্ষার্থীর ফলাফল নয়)
        </p>
        <p className="mt-0.5 text-[12px] text-[#3B5146] dark:text-[#B9CEC2]">
          পরবর্তীতে নম্বর এন্ট্রি হওয়ার পর সিস্টেম স্বয়ংক্রিয়ভাবে নিচের নিয়মগুলো অনুসরণ করে চূড়ান্ত ফলাফল তৈরি করবে।
        </p>
      </div>

      {/* 1. Examination Weight Percentage */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-[15.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            <Scale className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            Examination Weight Percentage
          </h3>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-bold tabular-nums ${
              weightOk
                ? 'bg-[#EDF8F1] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                : 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
            }`}
          >
            {weightOk ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            মোট ওজন: {toBengaliDigits(totalWeight)}%
          </span>
        </div>

        {examGroups.length === 0 ? (
          <p className="text-[12.5px] text-[#6D8077] dark:text-[#8FA89B]">
            এখনো কোনো পরীক্ষা যোগ করা হয়নি।
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {examGroups.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] px-3.5 py-2.5 dark:border-[#233D30] dark:bg-[#162920]"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {g.name}
                  </p>
                  <p className="text-[11px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    {toBengaliDigits(
                      g.rows.filter((r) => r.type !== 'calculation').length
                    )}{' '}
                    টি বিষয়/গ্রুপ
                  </p>
                </div>
                <label className="flex shrink-0 items-center gap-1 text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={g.weightPercent ?? 0}
                    onChange={(e) =>
                      onUpdateExamWeight(g.id, Number(e.target.value) || 0)
                    }
                    aria-label={`${g.name} ওজন শতাংশ`}
                    className="tabular-nums w-16 rounded-lg border border-[#C9E2D2] bg-white px-2 py-1 text-center outline-none focus:border-[#064526] dark:border-[#2F5E45] dark:bg-[#112019]"
                  />
                  <span>%</span>
                </label>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2–5. Combination, Group Subject, Full Marks & Pass Marks Rules */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 space-y-3 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            <Settings2 className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            Subject Combination & Full Marks
          </h3>
          <div>
            <label className="mb-1 block text-[12px] font-bold text-[#4E6158] dark:text-[#B9CEC2]">
              একাধিক পরীক্ষার একই বিষয় সমন্বয় পদ্ধতি
            </label>
            <select
              value={rules.subjectCombinationMode}
              onChange={(e) =>
                patchRules({
                  subjectCombinationMode: e.target
                    .value as FinalCalculationRules['subjectCombinationMode'],
                })
              }
              className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
            >
              <option value="weighted">ওজনকৃত সমন্বয় (Weighted %)</option>
              <option value="sum">সরাসরি যোগফল (Sum)</option>
              <option value="average">গড় হিসাব (Average)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-bold text-[#4E6158] dark:text-[#B9CEC2]">
              Full Marks Calculation
            </label>
            <select
              value={rules.fullMarksMode}
              onChange={(e) =>
                patchRules({
                  fullMarksMode: e.target
                    .value as FinalCalculationRules['fullMarksMode'],
                })
              }
              className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
            >
              <option value="sum">সব বিষয়ের পূর্ণমানের যোগফল</option>
              <option value="weighted_scale">পরীক্ষার ওজন অনুযায়ী পূর্ণমান</option>
              <option value="normalized_100">প্রতি বিষয় ১০০ নম্বরে রূপান্তর</option>
            </select>
          </div>
        </section>

        <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 space-y-3 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            <Layers className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            Group Subject Rules
          </h3>
          <div className="rounded-xl border border-[#C9E2D2] bg-[#EDF8F1] px-3.5 py-2.5 text-[12px] text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
            <strong>বাধ্যতামূলক নিয়ম:</strong> গ্রুপের সব সদস্য বিষয়ের প্রাপ্ত নম্বর ও পূর্ণমান প্রথমে যোগ হবে → যোগফল থেকে একটি Combined Grade ও GPA তৈরি হবে। সদস্য বিষয়ের জন্য আলাদা GPA হিসাব হবে না এবং চূড়ান্ত ফলাফলে গ্রুপটি একবারই যুক্ত হবে।
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-bold text-[#4E6158] dark:text-[#B9CEC2]">
              Group Subject পাস নিয়ম (ডিফল্ট)
            </label>
            <select
              value={rules.groupSubjectPassRule}
              onChange={(e) =>
                patchRules({
                  groupSubjectPassRule: e.target.value as GroupSubjectPassRule,
                })
              }
              className="w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
            >
              <option value="combined">মোট যোগফলের ভিত্তিতে পাস (Combined)</option>
              <option value="separate_members">প্রতিটি সদস্য পত্রে আলাদা পাস বাধ্যতামূলক</option>
            </select>
          </div>
        </section>

        <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 space-y-3 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            <ShieldCheck className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            Pass Marks Rules
          </h3>
          <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] px-3 py-2 text-[12.5px] font-semibold dark:border-[#233D30] dark:bg-[#162920]">
            <span>ডিফল্ট পাস শতাংশ (%)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={rules.defaultPassPercent}
              onChange={(e) =>
                patchRules({ defaultPassPercent: Number(e.target.value) || 33 })
              }
              className="tabular-nums w-16 rounded-lg border border-[#DCE5DF] bg-white px-2 py-1 text-center outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-[#1B2B25] dark:text-[#D1E3D8]">
            <input
              type="checkbox"
              checked={rules.separateTheoryPracticalPass}
              onChange={(e) =>
                patchRules({ separateTheoryPracticalPass: e.target.checked })
              }
              className="h-4 w-4 accent-[#064526]"
            />
            তত্ত্বীয় (লিখিত+MCQ) ও ব্যবহারিকে আলাদা পাস নিয়ম প্রয়োগ করুন
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-[#1B2B25] dark:text-[#D1E3D8]">
            <input
              type="checkbox"
              checked={rules.failOnAnyCompulsoryFail}
              onChange={(e) =>
                patchRules({ failOnAnyCompulsoryFail: e.target.checked })
              }
              className="h-4 w-4 accent-[#064526]"
            />
            যেকোনো আবশ্যিক বিষয়ে ফেল করলে চূড়ান্ত ফলাফল অকৃতকার্য (F) হবে
          </label>
        </section>

        <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 space-y-3 dark:border-[#233D30] dark:bg-[#112019]">
          <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            <SlidersHorizontal className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
            GPA Calculation & Optional Subject Rules
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#4E6158] dark:text-[#B9CEC2]">
                সর্বোচ্চ GPA স্কেল
              </label>
              <input
                type="number"
                step="0.5"
                min={4}
                max={10}
                value={rules.maxGpa}
                onChange={(e) =>
                  patchRules({ maxGpa: Number(e.target.value) || 5 })
                }
                className="tabular-nums w-full rounded-xl border border-[#DCE5DF] px-3 py-1.5 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-bold text-[#4E6158] dark:text-[#B9CEC2]">
                দশমিক প্রদর্শন
              </label>
              <select
                value={rules.gpaRounding}
                onChange={(e) =>
                  patchRules({
                    gpaRounding: e.target
                      .value as FinalCalculationRules['gpaRounding'],
                  })
                }
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[13px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
              >
                <option value="2_decimal">২ দশমিক (যেমন ৩.৫০)</option>
                <option value="1_decimal">১ দশমিক (যেমন ৩.৫)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#EEF2EF] pt-2.5 dark:border-[#1E352A]">
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              <input
                type="checkbox"
                checked={rules.optionalSubjectEnabled}
                onChange={(e) =>
                  patchRules({ optionalSubjectEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#064526]"
              />
              ঐচ্ছিক / ৪র্থ বিষয়ের নিয়ম সক্রিয় রাখুন
            </label>
            {rules.optionalSubjectEnabled && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px]">
                <select
                  value={rules.optionalSubjectMode}
                  onChange={(e) =>
                    patchRules({
                      optionalSubjectMode: e.target
                        .value as FinalCalculationRules['optionalSubjectMode'],
                    })
                  }
                  className="rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12.5px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
                >
                  <option value="bonus">থ্রেশহোল্ডের অতিরিক্ত পয়েন্ট বোনাস</option>
                  <option value="exclude">GPA হিসাব থেকে বাদ রাখুন</option>
                  <option value="include">সাধারণ বিষয়ের মতো যুক্ত করুন</option>
                </select>
                {rules.optionalSubjectMode === 'bonus' && (
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={4}
                    value={rules.optionalSubjectThreshold}
                    onChange={(e) =>
                      patchRules({
                        optionalSubjectThreshold: Number(e.target.value) || 2,
                      })
                    }
                    aria-label="৪র্থ বিষয় থ্রেশহোল্ড"
                    className="tabular-nums rounded-xl border border-[#DCE5DF] px-2.5 py-1.5 text-center text-[12.5px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30]"
                  />
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 5b. Merit Calculation Mode (Section-wise vs Class-wise) */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <h3 className="flex items-center gap-2 font-display text-[15.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
          <Trophy className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
          মেরিট নির্ধারণের নিয়ম (Merit Calculation Rule)
        </h3>
        <p className="mt-1 text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
          নির্বাচিত অপশন অনুযায়ী রেজাল্ট কার্ডে শিক্ষার্থীর মেধাক্রম (Merit Position) স্বয়ংক্রিয়ভাবে গণনা ও প্রদর্শন করা হবে।
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              value: 'section' as const,
              title: 'শাখাভিত্তিক মেরিট (Section-wise Merit)',
              desc: `শুধু একই শ্রেণির নিজ শাখার (${template.section}) শিক্ষার্থীদের মধ্যে তুলনা করে মেধাক্রম নির্ধারণ হবে।`,
            },
            {
              value: 'class' as const,
              title: 'শ্রেণিভিত্তিক মেরিট (Class-wise Merit)',
              desc: `একই শ্রেণির (${template.className}) সকল শাখার শিক্ষার্থীদের একত্রে তুলনা করে মেধাক্রম নির্ধারণ হবে।`,
            },
          ].map((opt) => {
            const active = (rules.meritScope ?? 'section') === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                  active
                    ? 'border-[#064526] bg-[#EDF8F1] dark:border-[#4EA97A] dark:bg-[#163626]'
                    : 'border-[#DCE5DF] bg-[#F8FBF9] hover:border-[#A4C4B2] dark:border-[#233D30] dark:bg-[#162920] dark:hover:border-[#39624C]'
                }`}
              >
                <input
                  type="radio"
                  name="meritScope"
                  value={opt.value}
                  checked={active}
                  onChange={() => patchRules({ meritScope: opt.value })}
                  className="mt-0.5 h-4 w-4 accent-[#064526]"
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {opt.title}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-[#52645C] dark:text-[#9CB4A7]">
                    {opt.desc}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* 6. Grade Scale */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <h3 className="mb-3 font-display text-[15.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
          Grade Scale (গ্রেড ও পয়েন্ট তালিকা)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#E6EEE9] bg-[#F8FBF9] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
              <tr>
                <th className="px-3 py-2 font-semibold">সর্বনিম্ন (%)</th>
                <th className="px-3 py-2 font-semibold">সর্বোচ্চ (%)</th>
                <th className="px-3 py-2 font-semibold">লেটার গ্রেড</th>
                <th className="px-3 py-2 font-semibold">গ্রেড পয়েন্ট (GPA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {rules.gradeScale.map((band, idx) => (
                <tr key={`${band.letter}-${idx}`}>
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={band.minPercent}
                      onChange={(e) =>
                        updateScaleBand(idx, { minPercent: Number(e.target.value) })
                      }
                      className="tabular-nums w-20 rounded-lg border border-[#DCE5DF] px-2 py-1 text-[12.5px] outline-none focus:border-[#064526] dark:border-[#233D30]"
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={band.maxPercent}
                      onChange={(e) =>
                        updateScaleBand(idx, { maxPercent: Number(e.target.value) })
                      }
                      className="tabular-nums w-20 rounded-lg border border-[#DCE5DF] px-2 py-1 text-[12.5px] outline-none focus:border-[#064526] dark:border-[#233D30]"
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <span
                      className={`inline-flex rounded-md px-2.5 py-0.5 font-bold ${
                        band.letter === 'F'
                          ? 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
                          : 'bg-[#EDF8F1] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                      }`}
                    >
                      {band.letter}
                    </span>
                  </td>
                  <td className="tabular-nums px-3 py-1.5 font-bold text-[#064526] dark:text-[#8DF0B8]">
                    {formatBengaliGpa(band.gpa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 7. Final Result Calculation Pipeline */}
      <section className="rounded-[18px] border border-[#064526]/20 bg-[#064526] p-5 text-white">
        <h3 className="font-display text-[15.5px] font-bold">
          Final Result Calculation — ধাপসমূহ
        </h3>
        <ol className="mt-3 grid grid-cols-1 gap-2 text-[12.5px] text-[#E4F4EA] sm:grid-cols-5">
          {[
            '১. প্রতিটি পরীক্ষার অধীনে বিষয়গুলোর নম্বর হিসাব হবে।',
            '২. Group Subject-এর সদস্যদের নম্বর যোগ করে একক বিষয় তৈরি হবে।',
            '৩. প্রতিটি পরীক্ষার নির্ধারিত Weight (%) অনুযায়ী সমন্বয় হবে।',
            '৪. একই বিষয়ের একাধিক পরীক্ষার নম্বর একত্র হবে।',
            '৫. চূড়ান্ত নম্বর অনুযায়ী Grade ও GPA হিসাব হবে।',
          ].map((step) => (
            <li
              key={step}
              className="rounded-xl border border-white/15 bg-white/10 p-3 font-medium leading-snug"
            >
              {step}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
