import {
  ChevronDown,
  ChevronRight,
  Copy,
  GripVertical,
  Layers,
  Plus,
  Trash2,
  Ungroup,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ExamRecord,
  GroupSubjectPassRule,
  TableBuilderGroup,
  TableBuilderRow,
} from '../../../data/portalTypes';
import { toBengaliDigits } from '../../../utils/academic';
import { getRowEffectiveFullMarks } from '../../../utils/tableBuilder';
import { DND_MIME, type DragPalettePayload } from './AvailableItemsPanel';

export type BuilderDragPayload =
  | DragPalettePayload
  | { kind: 'group'; groupId: string }
  | { kind: 'row'; groupId: string; rowId: string }
  | { kind: 'member'; groupId: string; groupRowId: string; memberId: string };

export function parseBuilderDrag(e: React.DragEvent): BuilderDragPayload | null {
  try {
    const raw = e.dataTransfer.getData(DND_MIME);
    if (!raw) return null;
    return JSON.parse(raw) as BuilderDragPayload;
  } catch {
    return null;
  }
}

export function setBuilderDrag(e: React.DragEvent, payload: BuilderDragPayload) {
  e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
  e.dataTransfer.setData('text/plain', payload.kind);
  e.dataTransfer.effectAllowed = 'move';
}

export function GroupCard({
  group,
  isActive,
  exams,
  selectedRowIds,
  onSelect,
  onToggleRowSelection,
  onClearSelection,
  onGroupSelected,
  onUpdateGroup,
  onDuplicateGroup,
  onDeleteGroup,
  onAddSubjectRow,
  onAddPaperRow,
  onUpdateRow,
  onDeleteRow,
  onUngroupSubject,
  onRemoveMember,
  onAddRowToGroupSubject,
  onReorderMembers,
  onDropPaletteOnGroup,
  onReorderGroup,
  onReorderRow,
  onMoveRowBetweenGroups,
}: {
  group: TableBuilderGroup;
  isActive: boolean;
  exams: ExamRecord[];
  selectedRowIds: string[];
  onSelect: () => void;
  onToggleRowSelection: (rowId: string) => void;
  onClearSelection: () => void;
  onGroupSelected: (customName?: string) => void;
  onUpdateGroup: (patch: Partial<TableBuilderGroup>) => void;
  onDuplicateGroup: () => void;
  onDeleteGroup: () => void;
  onAddSubjectRow: () => void;
  onAddPaperRow: () => void;
  onUpdateRow: (rowId: string, patch: Partial<TableBuilderRow>) => void;
  onDeleteRow: (rowId: string) => void;
  onUngroupSubject: (groupRowId: string) => void;
  onRemoveMember: (groupRowId: string, memberId: string) => void;
  onAddRowToGroupSubject: (groupRowId: string, rowId: string) => void;
  onReorderMembers: (groupRowId: string, fromMemberId: string, toMemberId: string) => void;
  onDropPaletteOnGroup: (payload: DragPalettePayload) => void;
  onReorderGroup: (fromGroupId: string, toGroupId: string) => void;
  onReorderRow: (fromRowId: string, toRowId: string) => void;
  onMoveRowBetweenGroups: (fromGroupId: string, toGroupId: string, rowId: string) => void;
}) {
  const [groupDropActive, setGroupDropActive] = useState(false);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const [dragOverGroupSubId, setDragOverGroupSubId] = useState<string | null>(null);
  const [customGroupName, setCustomGroupName] = useState('');

  const dataRows = group.rows.filter((r) => r.type !== 'calculation');
  const normalCount = dataRows.filter((r) => r.type !== 'group_subject').length;
  const groupSubCount = dataRows.filter((r) => r.type === 'group_subject').length;
  const totalFullMarks = dataRows.reduce((s, r) => s + getRowEffectiveFullMarks(r), 0);

  const validSelected = selectedRowIds.filter((id) =>
    dataRows.some((r) => r.id === id && r.type !== 'group_subject')
  );

  const handleContainerDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setGroupDropActive(false);
    const payload = parseBuilderDrag(e);
    if (!payload) return;

    if (payload.kind === 'group') {
      if (payload.groupId !== group.id) onReorderGroup(payload.groupId, group.id);
      return;
    }
    if (payload.kind === 'row') {
      if (payload.groupId !== group.id) {
        onMoveRowBetweenGroups(payload.groupId, group.id, payload.rowId);
      }
      return;
    }
    if (
      payload.kind === 'palette-exam' ||
      payload.kind === 'palette-exam-subject' ||
      payload.kind === 'palette-subject' ||
      payload.kind === 'palette-paper'
    ) {
      onDropPaletteOnGroup(payload);
    }
  };

  const handleRowDrop = (e: React.DragEvent, targetRow: TableBuilderRow) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverRowId(null);
    setDragOverGroupSubId(null);
    const payload = parseBuilderDrag(e);
    if (!payload) return;

    if (payload.kind === 'row') {
      if (payload.groupId === group.id) {
        if (payload.rowId === targetRow.id) return;
        // Dropping a normal row into a Group Subject card nests it inside
        if (targetRow.type === 'group_subject' && e.currentTarget.getAttribute('data-drop-zone') === 'nest') {
          onAddRowToGroupSubject(targetRow.id, payload.rowId);
          return;
        }
        onReorderRow(payload.rowId, targetRow.id);
      } else {
        onMoveRowBetweenGroups(payload.groupId, group.id, payload.rowId);
      }
      return;
    }
    if (
      payload.kind === 'palette-exam-subject' ||
      payload.kind === 'palette-subject' ||
      payload.kind === 'palette-paper'
    ) {
      onDropPaletteOnGroup(payload);
    }
  };

  const renderStructureTags = (row: TableBuilderRow) => (
    <div className="tabular-nums flex flex-wrap items-center gap-1 text-[10px]">
      {row.writtenMax && row.writtenMax > 0 ? (
        <span className="rounded bg-[#EEF5FF] px-1.5 py-0.5 font-semibold text-[#1D4ED8]">
          লিখিত {toBengaliDigits(row.writtenMax)}
        </span>
      ) : null}
      {row.mcqMax && row.mcqMax > 0 ? (
        <span className="rounded bg-[#F3F0FF] px-1.5 py-0.5 font-semibold text-[#6D28D9] dark:bg-[#241B40]">
          MCQ {toBengaliDigits(row.mcqMax)}
        </span>
      ) : null}
      {row.practicalMax && row.practicalMax > 0 ? (
        <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-bold text-[#92400E] dark:bg-[#3D2B0D] dark:text-[#FCD34D]">
          ব্যবহারিক {toBengaliDigits(row.practicalMax)}
        </span>
      ) : null}
      {row.passingSystem === 'separate' ? (
        <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 font-bold text-[#166534]">
          আলাদা পাস
        </span>
      ) : null}
    </div>
  );

  return (
    <div
      onClick={onSelect}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DND_MIME)) return;
        e.preventDefault();
        setGroupDropActive(true);
      }}
      onDragLeave={() => setGroupDropActive(false)}
      onDrop={handleContainerDrop}
      data-testid="table-builder-group"
      className={`overflow-hidden rounded-[18px] border bg-white transition dark:bg-[#112019] ${
        groupDropActive
          ? 'border-[#064526] bg-[#F2FBF6] ring-2 ring-[#064526]/40 dark:border-[#3A8F63] dark:bg-[#163626] dark:ring-[#3A8F63]/40'
          : isActive
            ? 'border-[#064526]/60 shadow-sm dark:border-[#3A8F63]'
            : 'border-[#DCE5DF] dark:border-[#233D30]'
      }`}
    >
      {/* Examination Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E6EEE9] bg-[#F6FAF7] px-4 py-3 dark:border-[#233D30] dark:bg-[#162920]">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              setBuilderDrag(e, { kind: 'group', groupId: group.id });
            }}
            title="পরীক্ষার ক্রম পরিবর্তন করতে টেনে নিন"
            aria-label={`${group.name} ড্র্যাগ হ্যান্ডেল`}
            className="cursor-grab rounded p-1 text-[#6D8077] hover:bg-[#E5EEE8] active:cursor-grabbing dark:text-[#8FA89B]"
          >
            <GripVertical className="h-4 w-4" />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateGroup({ collapsed: !group.collapsed });
            }}
            aria-expanded={!group.collapsed}
            aria-label={group.collapsed ? 'পরীক্ষা খুলুন' : 'পরীক্ষা বন্ধ করুন'}
            className="cursor-pointer rounded-lg p-1 text-[#064526] hover:bg-[#E3EFE8] dark:text-[#8DF0B8]"
          >
            {group.collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={group.name}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateGroup({ name: e.target.value })}
              aria-label="পরীক্ষার নাম"
              className="font-display w-full max-w-md rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[15.5px] font-bold text-[#0E1B2A] outline-none hover:border-[#C5D8CD] focus:border-[#064526] focus:bg-white dark:text-[#EAF4EE]"
            />
            <div className="mt-0.5 flex flex-wrap items-center gap-2 px-1.5 text-[11px]">
              <span className="rounded bg-[#E5F4EB] px-1.5 py-0.5 font-semibold text-[#064526] dark:text-[#8DF0B8]">
                পরীক্ষা কাঠামো
              </span>
              <select
                value={group.examId ?? ''}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const ex = exams.find((x) => x.id === e.target.value);
                  onUpdateGroup({
                    examId: ex?.id || undefined,
                    examName: ex?.name || undefined,
                  });
                }}
                aria-label={`${group.name} পরীক্ষা সংযোগ`}
                className="rounded-md border border-[#DCE5DF] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1B2B25] outline-none dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8]"
              >
                <option value="">পরীক্ষা নির্বাচন করুন</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Weight % + Card Actions */}
        <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <label className="flex items-center gap-1.5 rounded-lg border border-[#C9E2D2] bg-white px-2.5 py-1 text-[12px] font-bold text-[#064526] dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#8DF0B8]">
            <span>ওজন</span>
            <input
              type="number"
              min={0}
              max={100}
              value={group.weightPercent ?? 0}
              onChange={(e) => onUpdateGroup({ weightPercent: Number(e.target.value) })}
              aria-label={`${group.name} ওজন শতাংশ`}
              className="tabular-nums w-12 rounded border border-[#DCE5DF] px-1.5 py-0.5 text-center text-[12px] font-bold outline-none focus:border-[#064526] dark:border-[#233D30]"
            />
            <span>%</span>
          </label>
          <button
            type="button"
            onClick={onDuplicateGroup}
            title="পরীক্ষা ডুপ্লিকেট করুন"
            aria-label={`${group.name} ডুপ্লিকেট করুন`}
            className="inline-flex cursor-pointer items-center rounded-lg border border-[#DCE5DF] bg-white p-1.5 text-[#1B2B25] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteGroup}
            title="পরীক্ষা মুছে ফেলুন"
            aria-label={`${group.name} মুছে ফেলুন`}
            className="inline-flex cursor-pointer items-center rounded-lg border border-[#F5C2C7] bg-[#FFF5F5] p-1.5 text-[#B42318] hover:bg-[#FEE4E2] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Group Card Body */}
      {!group.collapsed && (
        <div className="p-3.5 space-y-2.5">
          {/* Subject Selection Action Bar for Group Subject Creation */}
          {validSelected.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#064526]/40 bg-[#EDF8F1] px-3.5 py-2.5 dark:bg-[#163626]"
            >
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <Layers className="h-4 w-4 text-[#064526] dark:text-[#8DF0B8]" />
                <span className="font-bold text-[#064526] dark:text-[#8DF0B8]">
                  {toBengaliDigits(validSelected.length)}টি বিষয় নির্বাচিত
                </span>
                {validSelected.length === 1 ? (
                  <span className="text-[11.5px] text-[#3B5146] dark:text-[#B9CEC2]">
                    — Group Subject তৈরি করতে আরও অন্তত ১টি বিষয় নির্বাচন করুন
                  </span>
                ) : (
                  <input
                    type="text"
                    value={customGroupName}
                    onChange={(e) => setCustomGroupName(e.target.value)}
                    placeholder="গ্রুপের নাম (ঐচ্ছিক, যেমন: বাংলা)"
                    aria-label="নতুন Group Subject-এর নাম"
                    className="rounded-lg border border-[#BFE3CC] bg-white px-2.5 py-1 text-[12px] font-medium outline-none focus:border-[#064526] dark:border-[#2F5E45] dark:bg-[#112019]"
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={validSelected.length < 2}
                  onClick={() => {
                    onGroupSelected(customGroupName.trim() || undefined);
                    setCustomGroupName('');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-3.5 py-1.5 text-[12.5px] font-bold text-white transition hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Group Selected Subjects ({validSelected.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearSelection();
                    setCustomGroupName('');
                  }}
                  aria-label="নির্বাচন বাতিল করুন"
                  className="cursor-pointer rounded-lg border border-[#C9E2D2] bg-white p-1.5 text-[#3B5146] hover:bg-[#F8FBF9] dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#B9CEC2] dark:hover:bg-[#1A3327]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Subject & Group Subject Ordered List */}
          {dataRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE5DF] bg-[#F8FBF9] px-4 py-6 text-center text-[12.5px] text-[#6D8077] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8FA89B]">
              বাম পাশ থেকে বিষয় বা পত্র এখানে Drag করে ছাড়ুন অথবা নিচে &ldquo;+ বিষয় যোগ করুন&rdquo; বাটনে ক্লিক করুন।
            </div>
          ) : (
            <div className="space-y-2">
              {dataRows.map((row) => {
                if (row.type === 'group_subject') {
                  const members = row.memberRows ?? [];
                  const combinedFull = getRowEffectiveFullMarks(row);
                  const passRule: GroupSubjectPassRule = row.groupPassRule ?? 'combined';

                  return (
                    <div
                      key={row.id}
                      draggable
                      data-drop-zone="nest"
                      data-testid="group-subject-card"
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setBuilderDrag(e, { kind: 'row', groupId: group.id, rowId: row.id });
                      }}
                      onDragOver={(e) => {
                        if (!e.dataTransfer.types.includes(DND_MIME)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOverGroupSubId(row.id);
                      }}
                      onDragLeave={() =>
                        setDragOverGroupSubId((cur) => (cur === row.id ? null : cur))
                      }
                      onDrop={(e) => handleRowDrop(e, row)}
                      className={`overflow-hidden rounded-xl border-2 transition ${
                        dragOverGroupSubId === row.id
                          ? 'border-[#064526] bg-[#E8F6EE]'
                          : 'border-[#B8DEC6] bg-[#F6FBF8] dark:border-[#2A493A] dark:bg-[#162920]'
                      }`}
                    >
                      {/* Group Subject Header */}
                      <div className="flex flex-col gap-2 border-b border-[#D4EADF] bg-[#EAF6EF] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[#064526]/70" />
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#064526] px-2 py-0.5 text-[10.5px] font-bold text-white">
                              <Layers className="h-3 w-3" />
                              Group Subject
                            </span>
                            <input
                              type="text"
                              value={row.label}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => onUpdateRow(row.id, { label: e.target.value })}
                              aria-label="Group Subject-এর নাম"
                              className="font-display min-w-[110px] max-w-[220px] flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[14.5px] font-bold text-[#0E1B2A] outline-none hover:border-[#A8D5B9] focus:border-[#064526] focus:bg-white dark:text-[#EAF4EE]"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pl-6">
                            <span className="tabular-nums shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#064526] dark:bg-[#112019] dark:text-[#8DF0B8]">
                              মোট পূর্ণমান: {toBengaliDigits(combinedFull)}
                            </span>
                            <span className="shrink-0 rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[10.5px] font-semibold text-[#166534]">
                              {toBengaliDigits(members.length)}টি বিষয় · যোগফলে এক GPA
                            </span>
                          </div>
                        </div>

                        <div
                          className="flex shrink-0 flex-wrap items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            value={passRule}
                            onChange={(e) =>
                              onUpdateRow(row.id, {
                                groupPassRule: e.target.value as GroupSubjectPassRule,
                              })
                            }
                            aria-label={`${row.label} পাস নিয়ম`}
                            className="rounded-lg border border-[#BFE3CC] bg-white px-2 py-1 text-[11px] font-semibold text-[#064526] outline-none dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#8DF0B8]"
                          >
                            <option value="combined">মোট যোগফলে পাস</option>
                            <option value="separate_members">প্রতি পত্রে আলাদা পাস</option>
                          </select>

                          <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#BFE3CC] bg-white px-2 py-1 text-[11px] font-semibold text-[#3B5146] dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#B9CEC2]">
                            <input
                              type="checkbox"
                              checked={Boolean(row.isOptional)}
                              onChange={(e) =>
                                onUpdateRow(row.id, { isOptional: e.target.checked })
                              }
                              className="accent-[#064526]"
                            />
                            ৪র্থ
                          </label>

                          <button
                            type="button"
                            onClick={() => onUngroupSubject(row.id)}
                            title="সদস্য বিষয়গুলো আলাদা সাধারণ বিষয়ে ফিরিয়ে আনুন"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#BFE3CC] bg-white px-2 py-1 text-[11px] font-bold text-[#064526] hover:bg-[#064526] hover:text-white dark:border-[#2F5E45] dark:bg-[#112019] dark:text-[#8DF0B8]"
                          >
                            <Ungroup className="h-3 w-3" />
                            আনগ্রুপ
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteRow(row.id)}
                            aria-label={`${row.label} মুছে ফেলুন`}
                            className="cursor-pointer rounded-lg p-1 text-[#B42318] hover:bg-[#FEE4E2] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Member Subjects Inside Group Subject */}
                      <div className="divide-y divide-[#E4EFE8] bg-white/80 px-3 py-1 dark:bg-[#112019]">
                        {members.map((member) => (
                          <div
                            key={member.id}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setBuilderDrag(e, {
                                kind: 'member',
                                groupId: group.id,
                                groupRowId: row.id,
                                memberId: member.id,
                              });
                            }}
                            onDragOver={(e) => {
                              if (!e.dataTransfer.types.includes(DND_MIME)) return;
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const p = parseBuilderDrag(e);
                              if (
                                p?.kind === 'member' &&
                                p.groupId === group.id &&
                                p.groupRowId === row.id &&
                                p.memberId !== member.id
                              ) {
                                onReorderMembers(row.id, p.memberId, member.id);
                              } else if (p?.kind === 'row' && p.groupId === group.id) {
                                onAddRowToGroupSubject(row.id, p.rowId);
                              }
                            }}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 pl-3"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#8DA298]" />
                              <span className="truncate text-[13px] font-medium text-[#1B2B25] dark:text-[#D1E3D8]">
                                {member.label}
                              </span>
                              {renderStructureTags(member)}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums rounded bg-[#F1F5F3] px-2 py-0.5 text-[11px] font-semibold text-[#3B5146] dark:bg-[#162920] dark:text-[#B9CEC2]">
                                পূর্ণমান: {toBengaliDigits(member.fullMarks ?? 100)}
                              </span>
                              <span className="rounded bg-[#F8FBF9] px-2 py-0.5 text-[10px] font-medium text-[#6D8077] dark:bg-[#162920] dark:text-[#8FA89B]">
                                আলাদা GPA নেই
                              </span>
                              <button
                                type="button"
                                onClick={() => onRemoveMember(row.id, member.id)}
                                title="গ্রুপ থেকে আলাদা করুন"
                                className="cursor-pointer rounded-md border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#3B5146] hover:border-[#064526] hover:text-[#064526] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2]"
                              >
                                আলাদা করুন
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Combined Rule Explanation Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D4EADF] bg-[#EDF8F1] px-3 py-1.5 text-[11px] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                        <span className="font-semibold">
                          নিয়ম: সব সদস্যের নম্বর ও পূর্ণমান যোগ → সম্মিলিত শতাংশ থেকে একটি Grade ও GPA
                        </span>
                        <span className="font-bold">Final Result-এ ১ বার যুক্ত হবে</span>
                      </div>
                    </div>
                  );
                }

                // Normal Subject Row (Checkbox + Drag Handle + Structure ONLY)
                const isSelected = validSelected.includes(row.id);
                return (
                  <div
                    key={row.id}
                    draggable
                    data-testid="normal-subject-row"
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setBuilderDrag(e, { kind: 'row', groupId: group.id, rowId: row.id });
                    }}
                    onDragOver={(e) => {
                      if (!e.dataTransfer.types.includes(DND_MIME)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverRowId(row.id);
                    }}
                    onDragLeave={() => setDragOverRowId((cur) => (cur === row.id ? null : cur))}
                    onDrop={(e) => handleRowDrop(e, row)}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                      dragOverRowId === row.id
                        ? 'border-[#064526] bg-[#E8F6EE] ring-2 ring-[#064526]/30'
                        : isSelected
                          ? 'border-[#064526] bg-[#EDF8F1] dark:bg-[#163626]'
                          : 'border-[#DCE5DF] bg-white hover:border-[#B8CBBF] hover:bg-[#FAFDFB] dark:border-[#233D30] dark:bg-[#112019]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onToggleRowSelection(row.id)}
                        aria-label={`${row.label} নির্বাচন করুন`}
                        className="h-4 w-4 shrink-0 cursor-pointer rounded accent-[#064526]"
                      />
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[#8DA298] active:cursor-grabbing" />
                      <input
                        type="text"
                        value={row.label}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateRow(row.id, {
                            label: e.target.value,
                            subjectName: row.type === 'subject' ? e.target.value : undefined,
                            paperName: row.type === 'paper' ? e.target.value : undefined,
                          })
                        }
                        aria-label="বিষয়ের নাম"
                        className="min-w-[120px] max-w-[260px] flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[13.5px] font-semibold text-[#0E1B2A] outline-none hover:border-[#DCE5DF] focus:border-[#064526] focus:bg-white dark:text-[#EAF4EE]"
                      />
                      <span className="shrink-0 rounded bg-[#F1F5F3] px-1.5 py-0.5 text-[10px] font-semibold text-[#4E6158] dark:bg-[#162920] dark:text-[#B9CEC2]">
                        {row.type === 'paper' ? 'পত্র' : 'Normal Subject'}
                      </span>
                      {renderStructureTags(row)}
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <label className="flex items-center gap-1 text-[11.5px] font-semibold text-[#52645C] dark:text-[#9CB4A7]">
                        <span>পূর্ণমান</span>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={row.fullMarks ?? 100}
                          onChange={(e) => {
                            const full = Number(e.target.value) || 100;
                            onUpdateRow(row.id, {
                              fullMarks: full,
                              passMarks: Math.round(full * 0.33),
                            });
                          }}
                          aria-label={`${row.label} পূর্ণমান`}
                          className="tabular-nums w-14 rounded-lg border border-[#DCE5DF] bg-white px-1.5 py-0.5 text-center text-[12px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-[#F8FBF9] px-2 py-0.5 text-[11px] font-semibold text-[#3B5146] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2]">
                        <input
                          type="checkbox"
                          checked={Boolean(row.isOptional)}
                          onChange={(e) =>
                            onUpdateRow(row.id, { isOptional: e.target.checked })
                          }
                          className="accent-[#064526]"
                        />
                        ৪র্থ
                      </label>

                      <button
                        type="button"
                        onClick={() => onDeleteRow(row.id)}
                        aria-label={`${row.label} মুছে ফেলুন`}
                        className="cursor-pointer rounded-md p-1 text-[#B42318] hover:bg-[#FEE4E2] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Structural Footer (NO student marks, NO GPA/Grade) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6EEE9] pt-2.5 dark:border-[#233D30]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onAddSubjectRow}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
              >
                <Plus className="h-3.5 w-3.5" />
                বিষয় যোগ করুন
              </button>
              <button
                type="button"
                onClick={onAddPaperRow}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#C9E2D2] bg-[#F4FAF6] px-2.5 py-1.5 text-[12px] font-semibold text-[#064526] hover:bg-[#E4F4EA] dark:border-[#2F5E45] dark:bg-[#162920] dark:text-[#8DF0B8]"
              >
                <Layers className="h-3.5 w-3.5" />
                পত্র যোগ করুন
              </button>
            </div>
            <div className="tabular-nums flex flex-wrap items-center gap-3 text-[11.5px] font-semibold text-[#4E6158] dark:text-[#B9CEC2]">
              <span>Normal Subject: {toBengaliDigits(normalCount)}</span>
              <span>Group Subject: {toBengaliDigits(groupSubCount)}</span>
              <span className="rounded bg-[#EDF8F1] px-2 py-0.5 font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                মোট পূর্ণমান: {toBengaliDigits(totalFullMarks)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
