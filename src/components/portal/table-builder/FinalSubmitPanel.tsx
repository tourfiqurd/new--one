import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  RotateCcw,
  Send,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ResultTableTemplate } from '../../../data/portalTypes';
import { toBengaliDigits } from '../../../utils/academic';
import type { TemplateMarkReadiness } from '../../../utils/resultCardSubmission';

export function FinalSubmitPanel({
  template,
  readiness,
  onFinalSubmit,
  onUnpublish,
  onLinkSlotSubject,
  onRemoveSlot,
}: {
  template: ResultTableTemplate;
  readiness: TemplateMarkReadiness;
  onFinalSubmit: (note: string) => void;
  onUnpublish: () => void;
  onLinkSlotSubject?: (groupId: string, rowId: string, newSubjectName: string) => void;
  onRemoveSlot?: (groupId: string, rowId: string, label: string) => void;
}) {
  const [note, setNote] = useState(template.submissionNote ?? '');
  const isPublished = template.status === 'Published';
  const progressPct =
    readiness.totalSlots > 0
      ? Math.round((readiness.completedSlots / readiness.totalSlots) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Published Banner */}
      {isPublished && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#064526]/30 bg-[#EDF8F1] px-5 py-4 dark:bg-[#163626]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#064526] text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-[16px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                চূড়ান্ত ফলাফল প্রকাশিত হয়েছে
              </p>
              <p className="mt-0.5 text-[12.5px] text-[#2F4E3E] dark:text-[#B9CEC2]">
                প্রকাশের তারিখ: <strong>{template.publishedAt || 'আজ'}</strong> ·{' '}
                {template.className} শ্রেণি (শাখা {template.section})-এর সকল{' '}
                <strong>{toBengaliDigits(readiness.activeStudentCount)} জন</strong>{' '}
                শিক্ষার্থী ও অভিভাবক এখন তাদের ড্যাশবোর্ডে রেজাল্ট কার্ড দেখতে ও প্রিন্ট করতে পারবেন।
              </p>
              {template.submissionNote && (
                <p className="mt-1 text-[12px] text-[#3B5146] dark:text-[#B9CEC2]">
                  নোট: {template.submissionNote}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onUnpublish}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9E2D2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#B42318] hover:border-[#F5C2C7] hover:bg-[#FFF5F5] dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#FCA5A5]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            প্রকাশ প্রত্যাহার করুন
          </button>
        </div>
      )}

      {/* Readiness Summary & Progress */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              <ClipboardCheck className="h-5 w-5 text-[#064526] dark:text-[#8DF0B8]" />
              চূড়ান্ত ফলাফল জমার প্রস্তুতি যাচাই
            </h2>
            <p className="mt-1 text-[13px] text-[#52645C] dark:text-[#9CB4A7]">{readiness.summaryReason}</p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12.5px] font-bold ${
              readiness.canSubmit
                ? 'border-[#BFE3CC] bg-[#EDF8F1] text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]'
                : 'border-[#F5C2C7] bg-[#FFF5F5] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]'
            }`}
          >
            {readiness.canSubmit ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {readiness.canSubmit ? 'চূড়ান্ত জমার জন্য প্রস্তুত' : 'নম্বর এন্ট্রি বাকি'}
          </span>
        </div>

        {/* Stat Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] p-3 dark:border-[#233D30] dark:bg-[#162920]">
            <p className="text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">মোট বিষয় / পত্র</p>
            <p className="tabular-nums font-display text-[22px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE]">
              {toBengaliDigits(readiness.totalSlots)}
            </p>
          </div>
          <div className="rounded-xl border border-[#C9E2D2] bg-[#EDF8F1] p-3 dark:border-[#2F5E45] dark:bg-[#163626]">
            <p className="text-[11.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">সম্পূর্ণ</p>
            <p className="tabular-nums font-display text-[22px] font-extrabold text-[#064526] dark:text-[#8DF0B8]">
              {toBengaliDigits(readiness.completedSlots)}
            </p>
          </div>
          <div
            className={`rounded-xl border p-3 ${
              readiness.missingCount > 0
                ? 'border-[#F5C2C7] bg-[#FFF5F5] dark:border-[#632925] dark:bg-[#3A1614]'
                : 'border-[#E6EEE9] bg-[#F8FBF9] dark:border-[#233D30] dark:bg-[#162920]'
            }`}
          >
            <p
              className={`text-[11.5px] font-semibold ${
                readiness.missingCount > 0 ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#5B6C64] dark:text-[#9CB4A7]'
              }`}
            >
              বাকি আছে
            </p>
            <p
              className={`tabular-nums font-display text-[22px] font-extrabold ${
                readiness.missingCount > 0 ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#0E1B2A] dark:text-[#EAF4EE]'
              }`}
            >
              {toBengaliDigits(readiness.missingCount)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] p-3 dark:border-[#233D30] dark:bg-[#162920]">
            <p className="text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">সক্রিয় শিক্ষার্থী</p>
            <p className="tabular-nums font-display text-[22px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE]">
              {toBengaliDigits(readiness.activeStudentCount)}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
            <span>নম্বর এন্ট্রি অগ্রগতি</span>
            <span className="tabular-nums text-[#064526] dark:text-[#8DF0B8]">
              {toBengaliDigits(progressPct)}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAF1EC]">
            <div
              className={`h-full rounded-full transition-all ${
                readiness.canSubmit ? 'bg-[#064526]' : 'bg-[#D97706]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Template Structural Errors */}
        {readiness.templateErrors.length > 0 && (
          <div className="mt-4 space-y-1.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] p-3.5 text-[12.5px] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
            {readiness.templateErrors.map((err, i) => (
              <p key={i} className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{err}</span>
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Missing Number Entries Table */}
      {readiness.missingSlots.length > 0 && (
        <section className="overflow-hidden rounded-[18px] border border-[#F5C2C7] bg-white dark:border-[#632925] dark:bg-[#112019]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F8D7DA] bg-[#FFF5F5] px-5 py-3.5 dark:bg-[#3A1614]">
            <div>
              <h3 className="flex items-center gap-2 font-display text-[15.5px] font-bold text-[#B42318] dark:text-[#FCA5A5]">
                <AlertTriangle className="h-4 w-4" />
                অসম্পূর্ণ / বাকি থাকা নম্বর এন্ট্রি তালিকা ({toBengaliDigits(readiness.missingSlots.length)})
              </h3>
              <p className="mt-0.5 text-[12px] text-[#912018]">
                নিচের শ্রেণি, শাখা ও বিষয়ের নির্ধারিত শিক্ষককে নম্বর এন্ট্রি সম্পূর্ণ করতে বলুন।
              </p>
            </div>
            <Link
              to="/dashboard/principal/marks"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B42318] px-3.5 py-2 text-[12.5px] font-bold text-white hover:bg-[#912018]"
            >
              নম্বর এন্ট্রি ও ড্রাফট খুলুন
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-[13px]">
              <thead className="border-b border-[#EEF2EF] bg-[#FCFDFC] text-[#52645C] dark:border-[#1E352A] dark:bg-[#13251D] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">পরীক্ষা</th>
                  <th className="px-4 py-2.5 font-semibold">শ্রেণি ও শাখা</th>
                  <th className="px-4 py-2.5 font-semibold">বিষয় / পত্র</th>
                  <th className="px-4 py-2.5 font-semibold">নির্ধারিত শিক্ষক</th>
                  <th className="px-4 py-2.5 font-semibold">অগ্রগতি</th>
                  <th className="px-4 py-2.5 font-semibold">অবস্থা</th>
                  <th className="px-4 py-2.5 text-right font-semibold">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F3]">
                {readiness.missingSlots.map((slot) => (
                  <tr key={slot.key} className="hover:bg-[#FFFCFC]">
                    <td className="px-4 py-2.5 font-medium text-[#3B5146] dark:text-[#B9CEC2]">
                      {slot.examName}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {slot.className} শ্রেণি · শাখা {slot.section}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{slot.subjectName}</span>
                      {slot.parentGroupSubject && (
                        <span className="ml-1.5 rounded bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                          {slot.parentGroupSubject} গ্রুপ
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                        <UserCheck className="h-3.5 w-3.5 text-[#064526] dark:text-[#8DF0B8]" />
                        {slot.teacherName}
                      </span>
                    </td>
                    <td className="tabular-nums px-4 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">
                      {toBengaliDigits(slot.enteredCount)} /{' '}
                      {toBengaliDigits(slot.totalStudents)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            slot.state === 'Missing'
                              ? 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
                              : 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]'
                          }`}
                        >
                          {slot.state === 'Missing'
                            ? 'এন্ট্রি নেই'
                            : slot.sheetStatus === 'Returned'
                              ? 'ফেরত পাঠানো'
                              : 'আংশিক'}
                        </span>
                        {slot.missingReason && (
                          <span className="text-[11px] leading-snug text-[#6E3B36]">
                            {slot.missingReason}
                          </span>
                        )}
                        {slot.unmatchedSheetSubjects && slot.unmatchedSheetSubjects.length > 0 && (
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-[#064526] dark:text-[#8DF0B8]">
                            <span className="font-semibold">
                              এই পরীক্ষায় থাকা অন্যান্য নম্বরপত্র:
                            </span>
                            {slot.unmatchedSheetSubjects.map((alt) =>
                              onLinkSlotSubject ? (
                                <button
                                  key={alt}
                                  type="button"
                                  onClick={() =>
                                    onLinkSlotSubject(slot.examGroupId, slot.rowId, alt)
                                  }
                                  className="cursor-pointer rounded border border-[#BFE3CC] bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] font-bold text-[#064526] hover:bg-[#D8F0E1] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
                                  title={`"${slot.subjectName}" পরিবর্তন করে "${alt}"-এর সাথে মিলান`}
                                >
                                  {alt} — মিলান
                                </button>
                              ) : (
                                <span
                                  key={alt}
                                  className="rounded border border-[#BFE3CC] bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] font-bold dark:border-[#2F5E45] dark:bg-[#163626]"
                                >
                                  {alt}
                                </span>
                              )
                            )}
                          </div>
                        )}
                        {slot.otherSectionMatches && slot.otherSectionMatches.length > 0 && (
                          <span className="text-[11px] text-[#92400E] dark:text-[#FCD34D]">
                            নম্বর পাওয়া গেছে ভিন্ন শাখায়: {slot.otherSectionMatches.join(', ')}
                          </span>
                        )}
                        {slot.otherExamMatches && slot.otherExamMatches.length > 0 && (
                          <span className="text-[11px] text-[#92400E] dark:text-[#FCD34D]">
                            নম্বর পাওয়া গেছে ভিন্ন পরীক্ষায়: {slot.otherExamMatches.join(', ')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Link
                          to="/dashboard/principal/marks"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11.5px] font-bold text-[#064526] hover:border-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
                        >
                          নম্বর দিন
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                        {slot.state === 'Missing' && !slot.sheetId && onRemoveSlot && (
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveSlot(slot.examGroupId, slot.rowId, slot.subjectName)
                            }
                            className="cursor-pointer rounded-lg border border-[#F5C2C7] bg-[#FFF5F5] px-2 py-1 text-[11px] font-bold text-[#B42318] hover:bg-[#FEE4E2] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
                          >
                            সরান
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Completed Slots Summary */}
      {readiness.completedList.length > 0 && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="border-b border-[#E6EEE9] bg-[#F6FAF7] px-5 py-3 dark:border-[#233D30] dark:bg-[#162920]">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              <CheckCircle2 className="h-4 w-4" />
              সম্পূর্ণ নম্বর এন্ট্রি তালিকা ({toBengaliDigits(readiness.completedList.length)})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-[13px]">
              <thead className="border-b border-[#EEF2EF] bg-[#FCFDFC] text-[#52645C] dark:border-[#1E352A] dark:bg-[#13251D] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2 font-semibold">পরীক্ষা</th>
                  <th className="px-4 py-2 font-semibold">শ্রেণি ও শাখা</th>
                  <th className="px-4 py-2 font-semibold">বিষয় / পত্র</th>
                  <th className="px-4 py-2 font-semibold">শিক্ষক</th>
                  <th className="px-4 py-2 text-right font-semibold">শিক্ষার্থী</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F3]">
                {readiness.completedList.map((slot) => (
                  <tr key={slot.key}>
                    <td className="px-4 py-2 text-[#3B5146] dark:text-[#B9CEC2]">{slot.examName}</td>
                    <td className="px-4 py-2 font-medium text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {slot.className} · শাখা {slot.section}
                    </td>
                    <td className="px-4 py-2 font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {slot.subjectName}
                      {slot.parentGroupSubject && (
                        <span className="ml-1.5 rounded bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                          {slot.parentGroupSubject}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-[#3B5146] dark:text-[#B9CEC2]">{slot.teacherName}</td>
                    <td className="tabular-nums px-4 py-2 text-right font-bold text-[#064526] dark:text-[#8DF0B8]">
                      {toBengaliDigits(slot.enteredCount)} /{' '}
                      {toBengaliDigits(slot.totalStudents)} ✓
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Final Submit Action Card */}
      <section className="rounded-[18px] border border-[#064526]/25 bg-white p-5 dark:bg-[#112019]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex-1">
            <label
              htmlFor="final-submit-note"
              className="mb-1.5 block text-[12.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]"
            >
              চূড়ান্ত ফলাফল প্রকাশের নোট (ঐচ্ছিক)
            </label>
            <input
              id="final-submit-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="যেমন: ২০২৬ শিক্ষাবর্ষের সমন্বিত চূড়ান্ত ফলাফল প্রকাশিত"
              className="w-full rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] px-3.5 py-2.5 text-[13.5px] outline-none focus:border-[#064526] focus:bg-white dark:border-[#233D30] dark:bg-[#162920]"
            />
            {!readiness.canSubmit && (
              <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                সকল নির্ধারিত বিষয়ের নম্বর এন্ট্রি সম্পূর্ণ না হওয়া পর্যন্ত চূড়ান্ত জমা বাটনটি নিষ্ক্রিয় থাকবে।
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!readiness.canSubmit}
            onClick={() => onFinalSubmit(note.trim())}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#064526] px-6 py-3 text-[14px] font-bold text-white shadow-sm transition hover:bg-[#095530] disabled:cursor-not-allowed disabled:bg-[#9FB2A7] disabled:opacity-75"
          >
            <Send className="h-4 w-4" />
            {isPublished
              ? 'ফলাফল পুনরায় জমা ও হালনাগাদ করুন'
              : 'চূড়ান্ত ফলাফল জমা ও প্রকাশ করুন'}
          </button>
        </div>
      </section>
    </div>
  );
}
