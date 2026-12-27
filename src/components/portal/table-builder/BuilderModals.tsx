import { AlertTriangle, Layers, LayoutTemplate, Printer, X } from 'lucide-react';
import { Fragment } from 'react';
import type {
  FinalCalculationRules,
  ResultTableTemplate,
} from '../../../data/portalTypes';
import { formatBengaliGpa, toBengaliDigits } from '../../../utils/academic';
import {
  DEFAULT_FINAL_CALC_RULES,
  getRowEffectiveFullMarks,
  type DependencyWarning,
} from '../../../utils/tableBuilder';

export function DeleteDependencyModal({
  targetLabel,
  dependencies,
  onConfirm,
  onCancel,
}: {
  targetLabel: string;
  dependencies: DependencyWarning[];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="নির্ভরশীলতা সতর্কবার্তা"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#F3D59B] bg-white shadow-xl dark:bg-[#112019]">
        <div className="flex items-start gap-3 rounded-t-2xl border-b border-[#F3E2BA] bg-[#FFFBEB] px-5 py-4 dark:bg-[#33240B]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309] dark:text-[#FCD34D]" />
          <div>
            <h3 className="font-display text-[16px] font-bold text-[#92400E] dark:text-[#FCD34D]">
              সতর্কবার্তা
            </h3>
            <p className="mt-0.5 text-[13px] text-[#92400E] dark:text-[#FCD34D]">
              &ldquo;{targetLabel}&rdquo; মুছে ফেললে নিচের অংশগুলো প্রভাবিত হবে:
            </p>
          </div>
        </div>
        <div className="space-y-2 p-5">
          {dependencies.map((d) => (
            <div
              key={`${d.groupId}-${d.rowId}`}
              className="rounded-xl border border-[#F3D59B] bg-[#FFFDF5] px-3.5 py-2 text-[13px] dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D]"
            >
              <strong className="text-[#0E1B2A] dark:text-[#EAF4EE]">{d.dependentRowLabel}</strong>
              <span className="text-[#5B6C64] dark:text-[#9CB4A7]"> ({d.dependentGroupName})</span>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 rounded-b-2xl border-t border-[#E6EEE9] bg-[#F8FBF9] px-5 py-3.5 dark:border-[#233D30] dark:bg-[#162920]">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-xl border border-[#DCE5DF] bg-white px-4 py-2 text-[13px] font-semibold text-[#3B5146] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2]"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#912018]"
          >
            মুছে ফেলুন
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Pure Structure-Only Result Card Template Preview.
 * Contains ZERO student names, ZERO obtained marks, and ZERO actual GPA values.
 */
export function TemplatePreviewModal({
  template,
  schoolName,
  onClose,
}: {
  template: ResultTableTemplate;
  schoolName: string;
  onClose: () => void;
}) {
  const rules: FinalCalculationRules = {
    ...DEFAULT_FINAL_CALC_RULES,
    ...template.calculationRules,
  };
  const examGroups = template.groups.filter((g) => g.type !== 'calculation');

  const combinationLabel =
    rules.subjectCombinationMode === 'weighted'
      ? 'ওজনকৃত সমন্বয় (Weighted)'
      : rules.subjectCombinationMode === 'sum'
        ? 'সরাসরি যোগফল (Sum)'
        : 'গড় (Average)';

  const optionalLabel = !rules.optionalSubjectEnabled
    ? 'নিষ্ক্রিয়'
    : rules.optionalSubjectMode === 'bonus'
      ? `বোনাস (> ${formatBengaliGpa(rules.optionalSubjectThreshold)})`
      : rules.optionalSubjectMode === 'exclude'
        ? 'GPA-তে বাদ'
        : 'সাধারণ বিষয়ের মতো যুক্ত';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061E13]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="রেজাল্ট কার্ড টেমপ্লেট প্রিভিউ"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-[#DCE5DF] bg-white shadow-2xl dark:border-[#233D30] dark:bg-[#112019]">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] px-5 py-3.5 print:hidden dark:border-[#233D30]">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-5 w-5 text-[#064526] dark:text-[#8DF0B8]" />
            <h3 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              Result Card Template Preview
            </h3>
            <span className="rounded-md bg-[#EDF8F1] px-2 py-0.5 text-[11px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
              শুধু কাঠামো (কোনো নম্বর নয়)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#095530]"
            >
              <Printer className="h-4 w-4" />
              প্রিন্ট করুন
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="প্রিভিউ বন্ধ করুন"
              className="cursor-pointer rounded-lg p-1.5 text-[#5B6C64] hover:bg-[#F2F7F4] dark:text-[#9CB4A7]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Skeleton Body */}
        <div className="space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {/* Card Header Skeleton */}
          <div className="rounded-2xl border border-[#DCE5DF] bg-[#F7FBF8] px-5 py-3.5 dark:border-[#233D30] dark:bg-[#162920]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold text-[#064526] dark:text-[#8DF0B8]">{schoolName}</p>
                <h2 className="font-display text-[20px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {template.name}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                  শ্রেণি: <strong>{template.className}</strong> · শাখা:{' '}
                  <strong>{template.section}</strong> · শিক্ষাবর্ষ:{' '}
                  <strong>{template.academicYear}</strong>
                </p>
              </div>
              <div className="rounded-xl border border-dashed border-[#B7CEC0] bg-white px-3.5 py-2 text-[12px] text-[#52645C] dark:bg-[#112019] dark:text-[#9CB4A7]">
                <p>শিক্ষার্থীর নাম: ___________________</p>
                <p className="mt-0.5">রোল: _______ · আইডি: ___________</p>
              </div>
            </div>
          </div>

          {/* Examinations & Subjects Structure */}
          {examGroups.map((group) => {
            const rows = group.rows.filter((r) => r.type !== 'calculation');
            const totalFull = rows.reduce((s, r) => s + getRowEffectiveFullMarks(r), 0);

            return (
              <div
                key={group.id}
                className="overflow-hidden rounded-xl border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EDF8F1] px-4 py-2.5 text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                  <span className="font-display text-[15px] font-bold">
                    {group.name}
                  </span>
                  <div className="tabular-nums flex items-center gap-3 text-[12px] font-bold">
                    <span>ওজন: {toBengaliDigits(group.weightPercent ?? 0)}%</span>
                    <span>পূর্ণমান: {toBengaliDigits(totalFull)}</span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-[#E6EEE9] bg-[#F8FBF9] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                      <tr>
                        <th className="px-4 py-2 font-semibold">বিষয় / পত্র</th>
                        <th className="px-3 py-2 font-semibold">ধরন</th>
                        <th className="px-3 py-2 font-semibold">পূর্ণমান</th>
                        <th className="px-3 py-2 font-semibold">প্রাপ্ত নম্বর</th>
                        <th className="px-3 py-2 font-semibold">গ্রেড</th>
                        <th className="px-3 py-2 font-semibold">GPA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                      {rows.map((row) => {
                        if (row.type === 'group_subject') {
                          const members = row.memberRows ?? [];
                          const combinedFull = getRowEffectiveFullMarks(row);
                          return (
                            <Fragment key={row.id}>
                              {members.map((m) => (
                                <tr key={m.id} className="bg-[#FAFDFB] dark:bg-[#13251D]">
                                  <td className="px-4 py-1.5 pl-8 text-[#3B5146] dark:text-[#B9CEC2]">
                                    • {m.label}
                                  </td>
                                  <td className="px-3 py-1.5 text-[11px] text-[#6D8077] dark:text-[#8FA89B]">
                                    সদস্য পত্র
                                  </td>
                                  <td className="tabular-nums px-3 py-1.5 text-[#3B5146] dark:text-[#B9CEC2]">
                                    {toBengaliDigits(m.fullMarks ?? 100)}
                                  </td>
                                  <td className="px-3 py-1.5 text-[#9AA8A1]">[ — ]</td>
                                  <td className="px-3 py-1.5 text-[11px] text-[#8DA298]">
                                    গ্রুপে যুক্ত
                                  </td>
                                  <td className="px-3 py-1.5 text-[11px] text-[#8DA298]">
                                    আলাদা নয়
                                  </td>
                                </tr>
                              ))}
                              <tr className="bg-[#EDF8F1] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                                <td className="px-4 py-2">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Layers className="h-3.5 w-3.5" />
                                    {row.label} (Combined Total)
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-[11px]">
                                  Group Subject
                                </td>
                                <td className="tabular-nums px-3 py-2">
                                  {toBengaliDigits(combinedFull)}
                                </td>
                                <td className="px-3 py-2">[ যোগফল ]</td>
                                <td className="px-3 py-2">[ — ]</td>
                                <td className="px-3 py-2">[ — ]</td>
                              </tr>
                            </Fragment>
                          );
                        }
                        return (
                          <tr key={row.id}>
                            <td className="px-4 py-2 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {row.label}
                              {row.isOptional && (
                                <span className="ml-1.5 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]">
                                  ৪র্থ বিষয়
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                              Normal Subject
                            </td>
                            <td className="tabular-nums px-3 py-2 text-[#0E1B2A] dark:text-[#EAF4EE]">
                              {toBengaliDigits(row.fullMarks ?? 100)}
                            </td>
                            <td className="px-3 py-2 text-[#9AA8A1]">[ — ]</td>
                            <td className="px-3 py-2 text-[#9AA8A1]">[ — ]</td>
                            <td className="px-3 py-2 text-[#9AA8A1]">[ — ]</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          {/* Final Calculation Rules Summary Skeleton */}
          <div className="rounded-2xl bg-[#064526] px-6 py-4 text-white">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[12px] font-semibold text-[#C8E7D4]">
                  চূড়ান্ত ফলাফল ক্যালকুলেশন নিয়মাবলি
                </p>
                <p className="text-[13px] font-medium">
                  সমন্বয়: <strong>{combinationLabel}</strong> · পাস হার:{' '}
                  <strong>{toBengaliDigits(rules.defaultPassPercent)}%</strong> · ৪র্থ বিষয়:{' '}
                  <strong>{optionalLabel}</strong> · মেরিট:{' '}
                  <strong>
                    {(rules.meritScope ?? 'section') === 'class'
                      ? 'শ্রেণিভিত্তিক (Class-wise)'
                      : 'শাখাভিত্তিক (Section-wise)'}
                  </strong>
                </p>
              </div>
              <div className="tabular-nums rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-right text-[13px] font-bold">
                <p>মোট নম্বর: [ ___ / ___ ]</p>
                <p>গ্রেড: [ __ ] · GPA: [ _.__ ] · মেরিট: [ __ ]</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
