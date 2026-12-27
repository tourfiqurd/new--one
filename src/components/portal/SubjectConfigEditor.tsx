import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import type {
  CustomMarkComponent,
  PassingSystem,
  QuestionPattern,
  SubjectExamConfig,
  TeacherRecord,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import {
  applyPatternPreset,
  PASSING_SYSTEM_LABELS,
  QUESTION_PATTERN_LABELS,
  recalculateSubjectTotals,
  validateSubjectConfig,
} from '../../utils/examConfig';

const PATTERN_OPTIONS: QuestionPattern[] = [
  'mcq_only',
  'cq_only',
  'mcq_cq',
  'written_only',
  'practical_only',
  'mcq_cq_practical',
  'custom',
];

const PASSING_OPTIONS: PassingSystem[] = ['separate', 'combined', 'custom'];

export function SubjectConfigEditor({
  config,
  teachers,
  onChange,
}: {
  config: SubjectExamConfig;
  teachers: TeacherRecord[];
  onChange: (next: SubjectExamConfig) => void;
}) {
  const errors = validateSubjectConfig(config);

  const update = (patch: Partial<SubjectExamConfig>) => {
    onChange(recalculateSubjectTotals({ ...config, ...patch }));
  };

  const addCustomComponent = () => {
    const newComp: CustomMarkComponent = {
      id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: 'Class Test',
      fullMarks: 20,
      passMarks: 7,
      separatePass: false,
      assignedTeacher: config.assignedTeacher,
      isMandatory: true,
    };
    update({ customComponents: [...config.customComponents, newComp] });
  };

  const updateCustomComponent = (id: string, patch: Partial<CustomMarkComponent>) => {
    update({
      customComponents: config.customComponents.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    });
  };

  const removeCustomComponent = (id: string) => {
    update({
      customComponents: config.customComponents.filter((c) => c.id !== id),
    });
  };

  const showMcq = config.pattern !== 'custom' && config.mcq.enabled;
  const showCq = config.pattern !== 'custom' && config.cq.enabled;
  const showWritten = config.pattern !== 'custom' && config.written.enabled;
  const showPractical = config.pattern !== 'custom' && config.practical.enabled;

  return (
    <div className="space-y-5 rounded-[18px] border border-[#DCE5DF] bg-[#FCFDFC] p-5 dark:border-[#233D30] dark:bg-[#13251D]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7EFEA] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-latin rounded-md bg-[#E8F5ED] px-2 py-0.5 text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              {config.subjectCode}
            </span>
            <h4 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              {config.subjectName}
            </h4>
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                config.isOptional
                  ? 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3D2B0D]'
                  : 'bg-[#EEF2EF] text-[#4C5D55] dark:text-[#B9CEC2]'
              }`}
            >
              {config.isOptional ? 'ঐচ্ছিক / ৪র্থ বিষয়' : 'বাধ্যতামূলক'}
            </span>
          </div>
          <p className="mt-1 text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            এই বিষয়ের প্রশ্নের ধরন, Component নম্বর বণ্টন ও পাস করার নিয়ম নির্ধারণ করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-white">
          <div className="text-right">
            <p className="text-[10.5px] text-[#BFE0CD]">মোট পূর্ণমান</p>
            <p className="tabular-nums font-display text-[19px] font-extrabold leading-none">
              {toBengaliDigits(config.totalFullMarks)}
            </p>
          </div>
          <span className="mx-1 h-7 w-px bg-white/25" aria-hidden="true" />
          <div className="text-right">
            <p className="text-[10.5px] text-[#BFE0CD]">মোট পাস</p>
            <p className="tabular-nums font-display text-[19px] font-extrabold leading-none">
              {toBengaliDigits(config.totalPassMarks)}
            </p>
          </div>
        </div>
      </div>

      {/* Pattern, Passing System & Assigned Teacher */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
            প্রশ্নের ধরন নির্বাচন
          </label>
          <select
            value={config.pattern}
            onChange={(e) =>
              onChange(applyPatternPreset(config, e.target.value as QuestionPattern))
            }
            className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] font-semibold outline-none focus:border-[#0B6B3A] dark:border-[#2A493A] dark:bg-[#112019]"
          >
            {PATTERN_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {QUESTION_PATTERN_LABELS[p]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
            পাস করার নিয়ম (Passing System)
          </label>
          <select
            value={config.passingSystem}
            onChange={(e) => {
              const sys = e.target.value as PassingSystem;
              const nextMcq = {
                ...config.mcq,
                separatePass: sys === 'separate' ? true : sys === 'combined' ? false : config.mcq.separatePass,
              };
              const nextCq = {
                ...config.cq,
                separatePass: sys === 'separate' ? true : sys === 'combined' ? false : config.cq.separatePass,
              };
              const nextWritten = {
                ...config.written,
                separatePass: sys === 'separate' ? true : sys === 'combined' ? false : config.written.separatePass,
              };
              const nextPractical = {
                ...config.practical,
                separatePass: sys === 'separate' ? true : sys === 'combined' ? false : config.practical.separatePass,
              };
              update({
                passingSystem: sys,
                mcq: nextMcq,
                cq: nextCq,
                written: nextWritten,
                practical: nextPractical,
              });
            }}
            className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] font-semibold outline-none focus:border-[#0B6B3A] dark:border-[#2A493A] dark:bg-[#112019]"
          >
            {PASSING_OPTIONS.map((ps) => (
              <option key={ps} value={ps}>
                {PASSING_SYSTEM_LABELS[ps]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
            দায়িত্বপ্রাপ্ত শিক্ষক
          </label>
          <select
            value={config.assignedTeacher}
            onChange={(e) => update({ assignedTeacher: e.target.value })}
            className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A] dark:bg-[#112019]"
          >
            {teachers.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name} ({t.department})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Combined Total Pass Mark Input */}
      {(config.passingSystem === 'combined' || config.passingSystem === 'custom') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFE4D6] bg-[#EDF8F1] p-3.5 dark:bg-[#163626]">
          <div>
            <p className="text-[13px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              {config.passingSystem === 'combined'
                ? 'Combined Passing System সক্রিয়'
                : 'Custom Passing Rules সক্রিয়'}
            </p>
            <p className="text-[12px] text-[#3E584B]">
              {config.passingSystem === 'combined'
                ? 'কোনো অংশে আলাদা পাস বাধ্যতামূলক নয়; শুধু মোট নম্বরের ভিত্তিতে পাস/ফেল।'
                : 'নিচে প্রতিটি অংশে আলাদা পাস চালু বা বন্ধ করুন এবং মোট পাস নম্বর নির্ধারণ করুন।'}
            </p>
          </div>
          <label className="flex items-center gap-2 text-[13px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
            <span>মোট পাস নম্বর:</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, config.totalFullMarks)}
              value={config.totalPassMarks}
              onChange={(e) =>
                update({ totalPassMarks: Math.max(0, Number(e.target.value) || 0) })
              }
              className="tabular-nums w-20 rounded-lg border border-[#A8CEB6] bg-white px-2.5 py-1.5 text-[14px] font-bold text-[#064526] dark:bg-[#112019] dark:text-[#8DF0B8]"
            />
          </label>
        </div>
      )}

      {/* B. MCQ Configuration */}
      {showMcq && (
        <div className="rounded-xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h5 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              MCQ Configuration
            </h5>
            {config.passingSystem === 'custom' && (
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                <input
                  type="checkbox"
                  checked={config.mcq.separatePass}
                  onChange={(e) =>
                    update({ mcq: { ...config.mcq, separatePass: e.target.checked } })
                  }
                  className="accent-[#064526]"
                />
                আলাদা MCQ পাস বাধ্যতামূলক
              </label>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">MCQ Full Marks</label>
              <input
                type="number"
                min={0}
                value={config.mcq.fullMarks}
                onChange={(e) =>
                  update({ mcq: { ...config.mcq, fullMarks: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                MCQ Pass Marks {config.passingSystem === 'combined' ? '(প্রযোজ্য নয়)' : ''}
              </label>
              <input
                type="number"
                min={0}
                disabled={config.passingSystem === 'combined' || (config.passingSystem === 'custom' && !config.mcq.separatePass)}
                value={config.mcq.passMarks}
                onChange={(e) =>
                  update({ mcq: { ...config.mcq, passMarks: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] disabled:bg-[#F3F5F4] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">প্রশ্ন সংখ্যা (ঐচ্ছিক)</label>
              <input
                type="number"
                min={0}
                value={config.mcq.questionCount ?? 0}
                onChange={(e) =>
                  update({ mcq: { ...config.mcq, questionCount: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">প্রতি প্রশ্নের নম্বর</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={config.mcq.marksPerQuestion ?? 1}
                onChange={(e) =>
                  update({ mcq: { ...config.mcq, marksPerQuestion: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
              <input
                type="checkbox"
                checked={config.mcq.negativeMarking}
                onChange={(e) =>
                  update({ mcq: { ...config.mcq, negativeMarking: e.target.checked } })
                }
                className="accent-[#064526]"
              />
              নেগেটিভ মার্কিং চালু করুন
            </label>
            {config.mcq.negativeMarking && (
              <label className="flex items-center gap-2 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                <span>প্রতি ভুল উত্তরে কাটা:</span>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  value={config.mcq.negativeMarkValue ?? 0.25}
                  onChange={(e) =>
                    update({
                      mcq: { ...config.mcq, negativeMarkValue: Number(e.target.value) || 0 },
                    })
                  }
                  className="tabular-nums w-20 rounded-lg border border-[#D4DFD8] px-2.5 py-1 text-[13px] dark:border-[#2A493A]"
                />
              </label>
            )}
          </div>
        </div>
      )}

      {/* C. CQ Configuration */}
      {showCq && (
        <div className="rounded-xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h5 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              CQ / সৃজনশীল Configuration
            </h5>
            {config.passingSystem === 'custom' && (
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                <input
                  type="checkbox"
                  checked={config.cq.separatePass}
                  onChange={(e) =>
                    update({ cq: { ...config.cq, separatePass: e.target.checked } })
                  }
                  className="accent-[#064526]"
                />
                আলাদা CQ পাস বাধ্যতামূলক
              </label>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">CQ Full Marks</label>
              <input
                type="number"
                min={0}
                value={config.cq.fullMarks}
                onChange={(e) =>
                  update({ cq: { ...config.cq, fullMarks: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                CQ Pass Marks {config.passingSystem === 'combined' ? '(প্রযোজ্য নয়)' : ''}
              </label>
              <input
                type="number"
                min={0}
                disabled={config.passingSystem === 'combined' || (config.passingSystem === 'custom' && !config.cq.separatePass)}
                value={config.cq.passMarks}
                onChange={(e) =>
                  update({ cq: { ...config.cq, passMarks: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] disabled:bg-[#F3F5F4] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">CQ প্রশ্ন সংখ্যা</label>
              <input
                type="number"
                min={0}
                value={config.cq.questionCount ?? 7}
                onChange={(e) =>
                  update({ cq: { ...config.cq, questionCount: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">প্রতি প্রশ্নের নম্বর</label>
              <input
                type="number"
                min={0}
                value={config.cq.marksPerQuestion ?? 10}
                onChange={(e) =>
                  update({ cq: { ...config.cq, marksPerQuestion: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">প্রশ্নের ধরন / বিভাগ (ঐচ্ছিক)</label>
            <input
              value={config.cq.questionTypeNote ?? ''}
              onChange={(e) =>
                update({ cq: { ...config.cq, questionTypeNote: e.target.value } })
              }
              placeholder="যেমন: ক-বিভাগ থেকে ৫টি, খ-বিভাগ থেকে ২টি"
              className="mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13px] dark:border-[#2A493A]"
            />
          </div>
        </div>
      )}

      {/* Written-only Configuration */}
      {showWritten && (
        <div className="rounded-xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
          <h5 className="mb-3 font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            লিখিত (Written) Configuration
          </h5>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">Written Full Marks</label>
              <input
                type="number"
                min={0}
                value={config.written.fullMarks}
                onChange={(e) =>
                  update({ written: { ...config.written, fullMarks: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">Written Pass Marks</label>
              <input
                type="number"
                min={0}
                disabled={config.passingSystem === 'combined'}
                value={config.written.passMarks}
                onChange={(e) =>
                  update({ written: { ...config.written, passMarks: Number(e.target.value) || 0 } })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] disabled:bg-[#F3F5F4] dark:border-[#2A493A]"
              />
            </div>
          </div>
        </div>
      )}

      {/* D. Practical Configuration */}
      {showPractical && (
        <div className="rounded-xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h5 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              ব্যবহারিক (Practical) Configuration
            </h5>
            {config.passingSystem === 'custom' && (
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                <input
                  type="checkbox"
                  checked={config.practical.separatePass}
                  onChange={(e) =>
                    update({
                      practical: { ...config.practical, separatePass: e.target.checked },
                    })
                  }
                  className="accent-[#064526]"
                />
                আলাদা Practical পাস বাধ্যতামূলক
              </label>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">Practical Full Marks</label>
              <input
                type="number"
                min={0}
                value={config.practical.fullMarks}
                onChange={(e) =>
                  update({
                    practical: { ...config.practical, fullMarks: Number(e.target.value) || 0 },
                  })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">Practical Pass Marks</label>
              <input
                type="number"
                min={0}
                disabled={config.passingSystem === 'combined' || (config.passingSystem === 'custom' && !config.practical.separatePass)}
                value={config.practical.passMarks}
                onChange={(e) =>
                  update({
                    practical: { ...config.practical, passMarks: Number(e.target.value) || 0 },
                  })
                }
                className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13.5px] disabled:bg-[#F3F5F4] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">ব্যবহারিক তারিখ</label>
              <input
                type="date"
                value={config.practical.date ?? ''}
                onChange={(e) =>
                  update({ practical: { ...config.practical, date: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">সময়</label>
              <input
                value={config.practical.time ?? ''}
                onChange={(e) =>
                  update({ practical: { ...config.practical, time: e.target.value } })
                }
                placeholder="সকাল ১০:০০ - ১২:০০"
                className="mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">ব্যবহারিক ধরন</label>
              <input
                value={config.practical.examType ?? ''}
                onChange={(e) =>
                  update({ practical: { ...config.practical, examType: e.target.value } })
                }
                placeholder="ল্যাব পরীক্ষা / ভাইভা"
                className="mt-1 w-full rounded-lg border border-[#D4DFD8] px-3 py-2 text-[13px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">নম্বর এন্ট্রি শিক্ষক</label>
              <select
                value={config.practical.assignedTeacher ?? config.assignedTeacher}
                onChange={(e) =>
                  update({
                    practical: { ...config.practical, assignedTeacher: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-3 py-2 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* E. Custom Mark Distribution */}
      {config.pattern === 'custom' && (
        <div className="rounded-xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                Custom Mark Components
              </h5>
              <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                Written, MCQ, CQ, Practical, Viva, Assignment, Class Test, Attendance ইত্যাদি যোগ করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={addCustomComponent}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#064526] px-3 py-1.5 text-[12.5px] font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              বিভাগ যোগ করুন
            </button>
          </div>

          <div className="space-y-3">
            {config.customComponents.map((comp) => (
              <div
                key={comp.id}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E6EEE9] bg-[#F9FCFA] p-3 sm:grid-cols-12 sm:items-end dark:border-[#233D30] dark:bg-[#162920]"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">বিভাগের নাম</label>
                  <input
                    value={comp.name}
                    onChange={(e) => updateCustomComponent(comp.id, { name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">পূর্ণমান</label>
                  <input
                    type="number"
                    min={0}
                    value={comp.fullMarks}
                    onChange={(e) =>
                      updateCustomComponent(comp.id, { fullMarks: Number(e.target.value) || 0 })
                    }
                    className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">পাস নম্বর</label>
                  <input
                    type="number"
                    min={0}
                    value={comp.passMarks}
                    onChange={(e) =>
                      updateCustomComponent(comp.id, { passMarks: Number(e.target.value) || 0 })
                    }
                    className="tabular-nums mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2.5 py-1.5 text-[13px] dark:border-[#2A493A] dark:bg-[#112019]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">শিক্ষক</label>
                  <select
                    value={comp.assignedTeacher ?? config.assignedTeacher}
                    onChange={(e) =>
                      updateCustomComponent(comp.id, { assignedTeacher: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D4DFD8] bg-white px-2 py-1.5 text-[12.5px] dark:border-[#2A493A] dark:bg-[#112019]"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold">
                    <input
                      type="checkbox"
                      checked={comp.separatePass}
                      onChange={(e) =>
                        updateCustomComponent(comp.id, { separatePass: e.target.checked })
                      }
                      className="accent-[#064526]"
                    />
                    আলাদা পাস
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold">
                    <input
                      type="checkbox"
                      checked={comp.isMandatory}
                      onChange={(e) =>
                        updateCustomComponent(comp.id, { isMandatory: e.target.checked })
                      }
                      className="accent-[#064526]"
                    />
                    বাধ্যতামূলক
                  </label>
                </div>
                <div className="flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeCustomComponent(comp.id)}
                    aria-label="মুছুন"
                    className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Validation Errors */}
      {errors.length > 0 && (
        <div className="space-y-1 rounded-xl border border-[#FECACA] bg-[#FEF3F2] p-3.5 text-[12.5px] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {errors.map((err, i) => (
            <p key={i} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{err}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
