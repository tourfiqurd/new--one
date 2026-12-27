import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  GripVertical,
  Layers,
  Plus,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
} from '../../../data/portalTypes';
import { toBengaliDigits } from '../../../utils/academic';
import {
  getExamSubjectsWithData,
  type ExamSubjectSnapshot,
} from '../../../utils/tableBuilder';

export type DragPalettePayload =
  | { kind: 'palette-exam'; examId: string; examName: string }
  | { kind: 'palette-exam-subject'; snapshot: ExamSubjectSnapshot }
  | { kind: 'palette-subject'; label: string; fullMarks: number; passMarks: number }
  | { kind: 'palette-paper'; label: string; fullMarks: number; passMarks: number };

export const DND_MIME = 'application/x-academia-table-builder';

const DEFAULT_PAPER_PRESETS = [
  { label: 'বাংলা ১ম পত্র', fullMarks: 100, passMarks: 33 },
  { label: 'বাংলা ২য় পত্র', fullMarks: 100, passMarks: 33 },
  { label: 'ইংরেজি ১ম পত্র', fullMarks: 100, passMarks: 33 },
  { label: 'ইংরেজি ২য় পত্র', fullMarks: 100, passMarks: 33 },
];

export function AvailableItemsPanel({
  className,
  section,
  classes,
  exams,
  markSheets,
  subjects,
  papers,
  usedExamIds,
  usedSubjectKeys,
  usedExamSubjectKeys,
  onQuickAddExam,
  onQuickAddExamSubject,
  onQuickAddItem,
  onAddCustomPaper,
}: {
  className: string;
  section: string;
  classes: ClassRecord[];
  exams: ExamRecord[];
  markSheets: MarkSheetRecord[];
  subjects: Array<{ name: string; fullMarks: number; passMarks: number }>;
  papers: Array<{ label: string; fullMarks: number; passMarks: number }>;
  usedExamIds: Set<string>;
  usedSubjectKeys: Set<string>;
  usedExamSubjectKeys: Set<string>;
  onQuickAddExam: (exam: ExamRecord, snapshots: ExamSubjectSnapshot[]) => void;
  onQuickAddExamSubject: (snapshot: ExamSubjectSnapshot) => void;
  onQuickAddItem: (item: {
    type: 'subject' | 'paper';
    label: string;
    fullMarks: number;
    passMarks: number;
  }) => void;
  onAddCustomPaper: (label: string, fullMarks: number) => void;
}) {
  const [query, setQuery] = useState('');
  const [showAllExams, setShowAllExams] = useState(false);
  const [expandedExamIds, setExpandedExamIds] = useState<Record<string, boolean>>({});
  const [newPaperName, setNewPaperName] = useState('');
  const [newPaperFull, setNewPaperFull] = useState(100);

  const q = query.trim().toLowerCase();

  const examEntries = useMemo(() => {
    const classFiltered = showAllExams
      ? exams
      : exams.filter((e) => !className || e.className === className);
    const list = classFiltered.length > 0 ? classFiltered : exams;
    return list
      .map((exam) => ({
        exam,
        snapshots: getExamSubjectsWithData({
          exam,
          className: showAllExams ? exam.className : className || exam.className,
          section,
          classes,
          markSheets,
        }),
      }))
      .filter(({ exam, snapshots }) => {
        if (!q) return true;
        if (exam.name.toLowerCase().includes(q)) return true;
        return snapshots.some((s) => s.subjectName.toLowerCase().includes(q));
      });
  }, [exams, className, section, classes, markSheets, showAllExams, q]);

  const visibleSubjects = useMemo(
    () => (q ? subjects.filter((s) => s.name.toLowerCase().includes(q)) : subjects),
    [subjects, q]
  );

  const mergedPapers = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ label: string; fullMarks: number; passMarks: number }> = [];
    for (const p of [...papers, ...DEFAULT_PAPER_PRESETS]) {
      const k = p.label.trim().toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(p);
      }
    }
    return q ? list.filter((p) => p.label.toLowerCase().includes(q)) : list;
  }, [papers, q]);

  const startDrag = (e: React.DragEvent, payload: DragPalettePayload) => {
    e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', payload.kind);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const isExamExpanded = (examId: string): boolean => {
    if (examId in expandedExamIds) return expandedExamIds[examId];
    return Boolean(q);
  };

  const toggleExam = (examId: string) => {
    setExpandedExamIds((prev) => ({
      ...prev,
      [examId]: !isExamExpanded(examId),
    }));
  };

  return (
    <aside
      aria-label="উপলব্ধ আইটেমসমূহ"
      className="flex flex-col rounded-[18px] border border-[#DCE5DF] bg-white lg:sticky lg:top-4 lg:max-h-[calc(100vh-110px)] dark:border-[#233D30] dark:bg-[#112019]"
    >
      <div className="border-b border-[#E6EEE9] px-4 py-3.5 dark:border-[#233D30]">
        <h2 className="font-display text-[15.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
          পরীক্ষা ও বিষয় তালিকা
        </h2>
        <p className="mt-0.5 text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
          {className} শ্রেণি · শাখা {section} — Drag করে টেমপ্লেটে যোগ করুন
        </p>
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D8077] dark:text-[#8FA89B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="পরীক্ষা, বিষয় বা পত্র খুঁজুন..."
            aria-label="আইটেম খুঁজুন"
            className="w-full rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] py-1.5 pl-8 pr-3 text-[12.5px] outline-none focus:border-[#064526] focus:bg-white dark:border-[#233D30] dark:bg-[#162920]"
          />
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
        {/* 1. Available Examinations (Structural Only — No Student Marks) */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              <FileText className="h-3.5 w-3.5" />
              পরীক্ষাসমূহ
              <span className="tabular-nums rounded bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] dark:bg-[#163626]">
                {toBengaliDigits(examEntries.length)}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setShowAllExams((v) => !v)}
              className="cursor-pointer text-[11px] font-semibold text-[#3B5146] hover:text-[#064526] hover:underline dark:text-[#B9CEC2]"
            >
              {showAllExams ? 'শুধু এই শ্রেণি' : 'সব পরীক্ষা'}
            </button>
          </div>
          <div className="space-y-2">
            {examEntries.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#DCE5DF] px-3 py-2 text-[12px] text-[#6D8077] dark:border-[#233D30] dark:text-[#8FA89B]">
                কোনো পরীক্ষা পাওয়া যায়নি।
              </p>
            ) : (
              examEntries.map(({ exam: ex, snapshots }) => {
                const isUsed = usedExamIds.has(ex.id);
                const expanded = isExamExpanded(ex.id);
                const filteredSnapshots = q
                  ? snapshots.filter(
                      (s) =>
                        s.subjectName.toLowerCase().includes(q) ||
                        ex.name.toLowerCase().includes(q)
                    )
                  : snapshots;

                return (
                  <div
                    key={ex.id}
                    className={`overflow-hidden rounded-xl border transition ${
                      expanded
                        ? 'border-[#064526]/50 bg-[#F8FBF9] dark:bg-[#162920]'
                        : 'border-[#DCE5DF] bg-[#F8FBF9] hover:border-[#064526] dark:border-[#233D30] dark:bg-[#162920]'
                    }`}
                  >
                    <div
                      draggable
                      onDragStart={(e) =>
                        startDrag(e, {
                          kind: 'palette-exam',
                          examId: ex.id,
                          examName: ex.name,
                        })
                      }
                      onClick={() => toggleExam(ex.id)}
                      role="button"
                      tabIndex={0}
                      aria-expanded={expanded}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleExam(ex.id);
                        }
                      }}
                      className="flex cursor-pointer items-center justify-between gap-1.5 px-2.5 py-2 text-[12px] hover:bg-[#EDF8F1] dark:hover:bg-[#1C382B]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#7A8E84]" />
                        {expanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#064526] dark:text-[#8DF0B8]" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#5B6C64] dark:text-[#9CB4A7]" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{ex.name}</p>
                          <p className="truncate text-[10.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                            {ex.className}
                            {ex.academicYear ? ` · ${ex.academicYear}` : ''} ·{' '}
                            {toBengaliDigits(snapshots.length)}টি বিষয়
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {isUsed && (
                          <span className="rounded bg-[#E5F4EB] px-1.5 py-0.5 text-[9.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                            যুক্ত
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAddExam(ex, snapshots);
                          }}
                          title="পরীক্ষা ও বিষয়সহ টেমপ্লেটে যোগ করুন"
                          aria-label={`${ex.name} টেমপ্লেটে যোগ করুন`}
                          className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-white p-1 text-[#064526] hover:bg-[#064526] hover:text-white dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="space-y-1 border-t border-[#E1EBE4] bg-white p-1.5 dark:bg-[#112019]">
                        {filteredSnapshots.length === 0 ? (
                          <p className="px-2 py-1.5 text-[11px] text-[#6D8077] dark:text-[#8FA89B]">
                            এই পরীক্ষায় এখনো কোনো বিষয় নেই।
                          </p>
                        ) : (
                          filteredSnapshots.map((snap) => {
                            const pairKey = `${snap.examId}::${snap.subjectName
                              .trim()
                              .toLowerCase()}`;
                            const pairUsed = usedExamSubjectKeys.has(pairKey);

                            return (
                              <div
                                key={pairKey}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  startDrag(e, {
                                    kind: 'palette-exam-subject',
                                    snapshot: snap,
                                  });
                                }}
                                onClick={() => onQuickAddExamSubject(snap)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    onQuickAddExamSubject(snap);
                                  }
                                }}
                                title="ক্লিক বা Drag করে সক্রিয় পরীক্ষায় বিষয় যোগ করুন"
                                className="flex cursor-pointer items-start justify-between gap-1.5 rounded-lg border border-[#DCE5DF] bg-[#FCFDFC] px-2 py-1 text-[11.5px] transition hover:border-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#13251D] dark:hover:bg-[#1C382B]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1">
                                    <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-[#8DA298]" />
                                    <span className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                                      {snap.subjectName}
                                    </span>
                                    {pairUsed && (
                                      <span className="shrink-0 rounded bg-[#E5F4EB] px-1 text-[9px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                                        যুক্ত
                                      </span>
                                    )}
                                  </div>
                                  <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-1 pl-4 text-[9.5px] leading-tight">
                                    <span className="rounded bg-[#F1F5F3] px-1 py-0.5 font-semibold text-[#3B5146] dark:bg-[#162920] dark:text-[#B9CEC2]">
                                      পূর্ণমান {toBengaliDigits(snap.fullMarks)}
                                    </span>
                                    {snap.writtenMax > 0 && (
                                      <span className="rounded bg-[#EEF5FF] px-1 py-0.5 font-semibold text-[#1D4ED8]">
                                        লিখিত {toBengaliDigits(snap.writtenMax)}
                                      </span>
                                    )}
                                    {snap.mcqMax > 0 && (
                                      <span className="rounded bg-[#F3F0FF] px-1 py-0.5 font-semibold text-[#6D28D9] dark:bg-[#241B40]">
                                        MCQ {toBengaliDigits(snap.mcqMax)}
                                      </span>
                                    )}
                                    {snap.hasPractical && (
                                      <span className="rounded bg-[#FEF3C7] px-1 py-0.5 font-bold text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]">
                                        ব্যবহারিক {toBengaliDigits(snap.practicalMax)}
                                      </span>
                                    )}
                                    {snap.passingSystem === 'separate' && (
                                      <span className="rounded bg-[#DCFCE7] px-1 py-0.5 font-bold text-[#166534]">
                                        আলাদা পাস
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onQuickAddExamSubject(snap);
                                  }}
                                  aria-label={`${ex.name} থেকে ${snap.subjectName} যোগ করুন`}
                                  className="mt-0.5 shrink-0 cursor-pointer rounded-md border border-[#C9E2D2] bg-white p-1 text-[#064526] hover:bg-[#064526] hover:text-white dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#8DF0B8]"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 2. Available Subjects */}
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
            <BookOpen className="h-3.5 w-3.5" />
            বিষয়সমূহ
            <span className="tabular-nums rounded bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] dark:bg-[#163626]">
              {toBengaliDigits(visibleSubjects.length)}
            </span>
          </h3>
          <div className="space-y-1.5">
            {visibleSubjects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#DCE5DF] px-3 py-2 text-[12px] text-[#6D8077] dark:border-[#233D30] dark:text-[#8FA89B]">
                এই শাখায় কোনো বিষয় যুক্ত নেই।
              </p>
            ) : (
              visibleSubjects.map((sub) => {
                const isUsed = usedSubjectKeys.has(sub.name.trim().toLowerCase());
                return (
                  <div
                    key={sub.name}
                    draggable
                    onDragStart={(e) =>
                      startDrag(e, {
                        kind: 'palette-subject',
                        label: sub.name,
                        fullMarks: sub.fullMarks,
                        passMarks: sub.passMarks,
                      })
                    }
                    className="flex cursor-grab items-center justify-between gap-2 rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] transition hover:border-[#064526] hover:bg-[#EDF8F1] active:cursor-grabbing dark:border-[#233D30] dark:bg-[#112019] dark:hover:bg-[#1C382B]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#7A8E84]" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{sub.name}</p>
                        <p className="tabular-nums text-[10.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                          পূর্ণমান: {toBengaliDigits(sub.fullMarks)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {isUsed && (
                        <span className="rounded bg-[#E5F4EB] px-1 py-0.5 text-[9.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                          যুক্ত
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onQuickAddItem({
                            type: 'subject',
                            label: sub.name,
                            fullMarks: sub.fullMarks,
                            passMarks: sub.passMarks,
                          })
                        }
                        title="সক্রিয় পরীক্ষায় বিষয় যোগ করুন"
                        aria-label={`${sub.name} যোগ করুন`}
                        className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-[#F8FBF9] p-1 text-[#064526] hover:bg-[#064526] hover:text-white dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 3. Subject Papers (for Group Subjects like বাংলা ১ম/২য় পত্র) */}
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
            <Layers className="h-3.5 w-3.5" />
            বিষয় পত্র (Group করার জন্য)
            <span className="tabular-nums rounded bg-[#EDF8F1] px-1.5 py-0.5 text-[10.5px] dark:bg-[#163626]">
              {toBengaliDigits(mergedPapers.length)}
            </span>
          </h3>
          <div className="space-y-1.5">
            {mergedPapers.map((p) => {
              const isUsed = usedSubjectKeys.has(p.label.trim().toLowerCase());
              return (
                <div
                  key={p.label}
                  draggable
                  onDragStart={(e) =>
                    startDrag(e, {
                      kind: 'palette-paper',
                      label: p.label,
                      fullMarks: p.fullMarks,
                      passMarks: p.passMarks,
                    })
                  }
                  className="flex cursor-grab items-center justify-between gap-2 rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] transition hover:border-[#064526] hover:bg-[#EDF8F1] active:cursor-grabbing dark:border-[#233D30] dark:bg-[#112019] dark:hover:bg-[#1C382B]"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#7A8E84]" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{p.label}</p>
                      <p className="tabular-nums text-[10.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                        পূর্ণমান: {toBengaliDigits(p.fullMarks)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {isUsed && (
                      <span className="rounded bg-[#E5F4EB] px-1 py-0.5 text-[9.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                        যুক্ত
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onQuickAddItem({
                          type: 'paper',
                          label: p.label,
                          fullMarks: p.fullMarks,
                          passMarks: p.passMarks,
                        })
                      }
                      title="সক্রিয় পরীক্ষায় পত্র যোগ করুন"
                      aria-label={`${p.label} যোগ করুন`}
                      className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-[#F8FBF9] p-1 text-[#064526] hover:bg-[#064526] hover:text-white dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPaperName.trim()) return;
              onAddCustomPaper(newPaperName.trim(), Number(newPaperFull) || 100);
              setNewPaperName('');
            }}
            className="mt-2.5 flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newPaperName}
              onChange={(e) => setNewPaperName(e.target.value)}
              placeholder="নতুন পত্রের নাম..."
              aria-label="নতুন পত্রের নাম"
              className="min-w-0 flex-1 rounded-lg border border-[#DCE5DF] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#064526] dark:border-[#233D30]"
            />
            <input
              type="number"
              min={10}
              max={200}
              value={newPaperFull}
              onChange={(e) => setNewPaperFull(Number(e.target.value))}
              aria-label="নতুন পত্রের পূর্ণমান"
              className="tabular-nums w-14 rounded-lg border border-[#DCE5DF] px-2 py-1.5 text-[12px] outline-none focus:border-[#064526] dark:border-[#233D30]"
            />
            <button
              type="submit"
              aria-label="কাস্টম পত্র যোগ করুন"
              className="cursor-pointer rounded-lg bg-[#064526] p-1.5 text-white hover:bg-[#095530]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      </div>
    </aside>
  );
}
