import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  LayoutGrid,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type {
  ExamRecord,
  FinalCalculationRules,
  ResultTableTemplate,
  TableBuilderGroup,
  TableBuilderRow,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import {
  getSectionsForClass,
  getSubjectsForClassAndSection,
} from '../../utils/academicFilters';
import {
  addRowToGroupSubject,
  checkDeleteDependencies,
  createEmptyResultTable,
  createSampleTemplateWithGroupSubject,
  duplicateGroupById,
  getTablesForClassAndSection,
  getTemplateStructureSummary,
  groupSelectedSubjectsInExam,
  nextBuilderId,
  removeMemberFromGroupSubject,
  reorderGroupSubjectMembers,
  reorderGroups,
  reorderRowsWithin,
  ungroupSubjectRow,
  validateTableTemplate,
  type DependencyWarning,
  type ExamSubjectSnapshot,
} from '../../utils/tableBuilder';
import { evaluateTemplateMarkReadiness } from '../../utils/resultCardSubmission';
import { PageHeader } from './PortalUI';
import {
  AvailableItemsPanel,
  DND_MIME,
  type DragPalettePayload,
} from './table-builder/AvailableItemsPanel';
import {
  DeleteDependencyModal,
  TemplatePreviewModal,
} from './table-builder/BuilderModals';
import { FinalCalculationConfigPanel } from './table-builder/FinalCalculationConfigPanel';
import { FinalSubmitPanel } from './table-builder/FinalSubmitPanel';
import { GroupCard, parseBuilderDrag } from './table-builder/GroupCard';

type BuilderWorkspaceTab = 'structure' | 'rules' | 'submit';

function structuralRowFromSnapshot(snap: ExamSubjectSnapshot): TableBuilderRow {
  const isPaper = snap.subjectName.includes('পত্র');
  return {
    id: nextBuilderId('row'),
    type: isPaper ? 'paper' : 'subject',
    label: snap.subjectName,
    subjectName: isPaper ? undefined : snap.subjectName,
    paperName: isPaper ? snap.subjectName : undefined,
    examId: snap.examId,
    examName: snap.examName,
    fullMarks: snap.fullMarks || 100,
    passMarks: snap.passMarks || Math.round((snap.fullMarks || 100) * 0.33),
    writtenMax: snap.writtenMax || undefined,
    mcqMax: snap.mcqMax || undefined,
    practicalMax: snap.hasPractical ? snap.practicalMax : undefined,
    passingSystem: snap.passingSystem,
    hasSeparateMarks: snap.hasSeparateMarks,
  };
}

export function ResultTableBuilderModule() {
  const { profile } = useAuth();
  const {
    classes,
    teachers,
    students,
    exams,
    markSheets,
    resultTables,
    settings,
    selectedAcademicYear,
    saveResultTable,
    deleteResultTable,
  } = usePortal();

  const initialClass = resultTables[0]?.className || classes[0]?.name || 'নবম';
  const initialSections = getSectionsForClass(classes, initialClass);
  const initialSection = resultTables[0]?.section || initialSections[0] || 'ক';

  const [selectedClass, setSelectedClass] = useState(initialClass);
  const [selectedSection, setSelectedSection] = useState(initialSection);
  const [activeTableId, setActiveTableId] = useState<string>(() => {
    const existing = getTablesForClassAndSection(
      resultTables,
      initialClass,
      initialSection
    )[0];
    return existing?.id ?? '';
  });
  const [draft, setDraft] = useState<ResultTableTemplate>(() => {
    const existing = getTablesForClassAndSection(
      resultTables,
      initialClass,
      initialSection
    )[0];
    if (existing) return existing;
    return createEmptyResultTable({
      className: initialClass,
      section: initialSection,
      academicYear: selectedAcademicYear || settings.academicYear || '২০২৬',
    });
  });

  const unsavedDraftsRef = useRef<Record<string, ResultTableTemplate>>({});
  const [workspaceTab, setWorkspaceTab] = useState<BuilderWorkspaceTab>('structure');
  const [activeGroupId, setActiveGroupId] = useState<string>('');
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({});
  const [customPapers, setCustomPapers] = useState<
    Array<{ label: string; fullMarks: number; passMarks: number }>
  >([]);
  const [newGroupDropActive, setNewGroupDropActive] = useState(false);
  const [toast, setToast] = useState('');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    label: string;
    dependencies: DependencyWarning[];
    execute: () => void;
  } | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const sectionOptions = useMemo(
    () => getSectionsForClass(classes, selectedClass),
    [classes, selectedClass]
  );

  const sectionTables = useMemo(
    () => getTablesForClassAndSection(resultTables, selectedClass, selectedSection),
    [resultTables, selectedClass, selectedSection]
  );

  const sectionSubjects = useMemo(() => {
    const fromClass = getSubjectsForClassAndSection(
      classes,
      selectedClass,
      selectedSection
    ).map((s) => ({
      name: s.name,
      fullMarks: s.fullMarks || 100,
      passMarks: s.passMarks || 33,
    }));
    const seen = new Set(fromClass.map((s) => s.name.trim().toLowerCase()));
    for (const ms of markSheets) {
      if (
        ms.className === selectedClass &&
        (!ms.section || ms.section === selectedSection) &&
        !seen.has(ms.subject.trim().toLowerCase())
      ) {
        seen.add(ms.subject.trim().toLowerCase());
        fromClass.push({
          name: ms.subject,
          fullMarks: ms.fullMarks || 100,
          passMarks: ms.passMarks || 33,
        });
      }
    }
    return fromClass;
  }, [classes, markSheets, selectedClass, selectedSection]);

  const detectedPapers = useMemo(() => {
    const detected = sectionSubjects
      .filter((s) => s.name.includes('পত্র'))
      .map((s) => ({
        label: s.name,
        fullMarks: s.fullMarks,
        passMarks: s.passMarks,
      }));
    return [...customPapers, ...detected];
  }, [sectionSubjects, customPapers]);

  // Preserve in-progress drafts when switching between Class / Section
  const switchToClassAndSection = (nextClass: string, nextSec: string) => {
    const prevKey = `${selectedClass}::${selectedSection}`;
    unsavedDraftsRef.current[prevKey] = draft;

    setSelectedClass(nextClass);
    setSelectedSection(nextSec);
    setSelectedByGroup({});

    const nextKey = `${nextClass}::${nextSec}`;
    const cached = unsavedDraftsRef.current[nextKey];
    const found = getTablesForClassAndSection(resultTables, nextClass, nextSec);
    if (cached && cached.className === nextClass && cached.section === nextSec) {
      setActiveTableId(cached.id);
      setDraft(cached);
      setActiveGroupId(cached.groups[0]?.id ?? '');
    } else if (found[0]) {
      setActiveTableId(found[0].id);
      setDraft(found[0]);
      setActiveGroupId(found[0].groups[0]?.id ?? '');
    } else {
      const fresh = createEmptyResultTable({
        className: nextClass,
        section: nextSec,
        academicYear: selectedAcademicYear || settings.academicYear || '২০২৬',
      });
      setActiveTableId(fresh.id);
      setDraft(fresh);
      setActiveGroupId('');
    }
  };

  const handleSelectClass = (nextClass: string) => {
    const nextSections = getSectionsForClass(classes, nextClass);
    const nextSec = nextSections[0] || 'ক';
    switchToClassAndSection(nextClass, nextSec);
  };

  const handleSelectSection = (nextSec: string) => {
    switchToClassAndSection(selectedClass, nextSec);
  };

  useEffect(() => {
    if (!activeTableId && sectionTables[0]) {
      setActiveTableId(sectionTables[0].id);
      setDraft(sectionTables[0]);
      setActiveGroupId(sectionTables[0].groups[0]?.id ?? '');
    }
  }, [activeTableId, sectionTables]);

  const examGroups = useMemo(
    () => draft.groups.filter((g) => g.type !== 'calculation'),
    [draft.groups]
  );

  const summary = useMemo(() => getTemplateStructureSummary(draft), [draft]);
  const validation = useMemo(() => validateTableTemplate(draft), [draft]);
  const readiness = useMemo(
    () =>
      evaluateTemplateMarkReadiness({
        template: draft,
        classes,
        teachers,
        students,
        markSheets,
        exams,
      }),
    [draft, classes, teachers, students, markSheets, exams]
  );

  const usedExamIds = useMemo(
    () => new Set(examGroups.map((g) => g.examId).filter(Boolean) as string[]),
    [examGroups]
  );

  const usedSubjectKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const g of examGroups) {
      for (const r of g.rows) {
        if (r.type === 'group_subject') {
          for (const m of r.memberRows ?? []) {
            keys.add((m.subjectName || m.paperName || m.label).trim().toLowerCase());
          }
        } else if (r.type === 'subject' || r.type === 'paper') {
          keys.add((r.subjectName || r.paperName || r.label).trim().toLowerCase());
        }
      }
    }
    return keys;
  }, [examGroups]);

  const usedExamSubjectKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const g of examGroups) {
      for (const r of g.rows) {
        const list = r.type === 'group_subject' ? r.memberRows ?? [] : [r];
        for (const item of list) {
          if (item.type !== 'subject' && item.type !== 'paper') continue;
          const eid = item.examId || g.examId;
          const sname = (item.subjectName || item.paperName || item.label)
            .trim()
            .toLowerCase();
          if (eid && sname) keys.add(`${eid}::${sname}`);
        }
      }
    }
    return keys;
  }, [examGroups]);

  const ensureTargetGroup = (): string => {
    if (activeGroupId && examGroups.some((g) => g.id === activeGroupId)) {
      return activeGroupId;
    }
    return examGroups[0]?.id ?? '';
  };

  const handleCreateTable = (mode: 'empty' | 'sample') => {
    const next =
      mode === 'sample'
        ? createSampleTemplateWithGroupSubject({
            className: selectedClass,
            section: selectedSection,
            academicYear: selectedAcademicYear || settings.academicYear || '২০২৬',
            exams: exams.filter((e) => e.className === selectedClass),
          })
        : createEmptyResultTable({
            className: selectedClass,
            section: selectedSection,
            academicYear: selectedAcademicYear || settings.academicYear || '২০২৬',
          });
    setDraft(next);
    setActiveTableId(next.id);
    setActiveGroupId(next.groups[0]?.id ?? '');
    setSelectedByGroup({});
    saveResultTable(next);
    notify(
      mode === 'sample'
        ? `শাখা ${selectedSection}-এর জন্য প্রাথমিক রেজাল্ট কার্ড কাঠামো তৈরি হয়েছে।`
        : `শাখা ${selectedSection}-এর জন্য নতুন ফাঁকা টেমপ্লেট তৈরি হয়েছে।`
    );
  };

  const handleDuplicateTable = () => {
    const copy: ResultTableTemplate = {
      ...draft,
      id: nextBuilderId('rtbl'),
      name: `${draft.name} (কপি)`,
      status: 'Draft',
      updatedAt: new Date().toLocaleDateString('bn-BD'),
    };
    saveResultTable(copy);
    setDraft(copy);
    setActiveTableId(copy.id);
    setSelectedByGroup({});
    notify('টেমপ্লেটের কপি তৈরি হয়েছে।');
  };

  const handleSaveTable = () => {
    const toSave: ResultTableTemplate = {
      ...draft,
      className: selectedClass,
      section: selectedSection,
      status: draft.status === 'Published' ? 'Published' : 'Saved',
      updatedAt: new Date().toLocaleDateString('bn-BD'),
    };
    saveResultTable(toSave);
    setDraft(toSave);
    setActiveTableId(toSave.id);
    unsavedDraftsRef.current[`${selectedClass}::${selectedSection}`] = toSave;
    notify(
      validation.valid
        ? `"${toSave.name}" সফলভাবে সংরক্ষিত হয়েছে।`
        : `সংরক্ষিত হয়েছে, তবে ${toBengaliDigits(validation.errors.length)}টি ত্রুটি সমাধান করুন।`
    );
  };

  const handleAddExamSection = (
    exam?: ExamRecord,
    snapshots?: ExamSubjectSnapshot[]
  ) => {
    const rows: TableBuilderRow[] = (snapshots ?? []).map(structuralRowFromSnapshot);
    const nextGroup: TableBuilderGroup = {
      id: nextBuilderId('grp'),
      name: exam?.name || `পরীক্ষা ${toBengaliDigits(examGroups.length + 1)}`,
      type: 'exam',
      examId: exam?.id,
      examName: exam?.name,
      weightPercent: examGroups.length === 0 ? 100 : 0,
      collapsed: false,
      columns: [],
      rows,
      subgroups: [],
    };
    setDraft((prev) => ({
      ...prev,
      groups: [...prev.groups, nextGroup],
    }));
    setActiveGroupId(nextGroup.id);
    setWorkspaceTab('structure');
    if (exam) {
      const isDup = usedExamIds.has(exam.id);
      notify(
        isDup
          ? `সতর্কবার্তা: "${exam.name}" ইতিমধ্যে টেমপ্লেটে যুক্ত আছে।`
          : `"${exam.name}" (${toBengaliDigits(rows.length)}টি বিষয়সহ) টেমপ্লেটে যুক্ত হয়েছে।`
      );
    }
  };

  const handleQuickAddItem = (
    item: { type: 'subject' | 'paper'; label: string; fullMarks: number; passMarks: number },
    explicitGroupId?: string
  ) => {
    const targetGroupId = explicitGroupId || ensureTargetGroup();
    const row: TableBuilderRow = {
      id: nextBuilderId('row'),
      type: item.type,
      label: item.label,
      subjectName: item.type === 'subject' ? item.label : undefined,
      paperName: item.type === 'paper' ? item.label : undefined,
      fullMarks: item.fullMarks || 100,
      passMarks: item.passMarks || Math.round((item.fullMarks || 100) * 0.33),
    };

    if (!targetGroupId) {
      const grp: TableBuilderGroup = {
        id: nextBuilderId('grp'),
        name: `পরীক্ষা ১`,
        type: 'exam',
        weightPercent: 100,
        collapsed: false,
        columns: [],
        rows: [row],
        subgroups: [],
      };
      setDraft((prev) => ({ ...prev, groups: [...prev.groups, grp] }));
      setActiveGroupId(grp.id);
      return;
    }

    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === targetGroupId
          ? {
              ...g,
              collapsed: false,
              rows: [...g.rows, { ...row, examId: g.examId, examName: g.examName }],
            }
          : g
      ),
    }));
    setActiveGroupId(targetGroupId);
  };

  const handleQuickAddExamSubject = (
    snapshot: ExamSubjectSnapshot,
    explicitGroupId?: string
  ) => {
    const targetGroupId = explicitGroupId || ensureTargetGroup();
    const row = structuralRowFromSnapshot(snapshot);

    if (!targetGroupId) {
      const grp: TableBuilderGroup = {
        id: nextBuilderId('grp'),
        name: snapshot.examName || 'নতুন পরীক্ষা',
        type: 'exam',
        examId: snapshot.examId,
        examName: snapshot.examName,
        weightPercent: 100,
        collapsed: false,
        columns: [],
        rows: [row],
        subgroups: [],
      };
      setDraft((prev) => ({ ...prev, groups: [...prev.groups, grp] }));
      setActiveGroupId(grp.id);
      notify(`"${snapshot.examName}" থেকে "${snapshot.subjectName}" যুক্ত হয়েছে।`);
      return;
    }

    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== targetGroupId) return g;
        const snapKey = snapshot.subjectName.trim().toLowerCase();
        const existingIdx = g.rows.findIndex(
          (r) =>
            r.type !== 'group_subject' &&
            r.type !== 'calculation' &&
            (r.subjectName || r.paperName || r.label).trim().toLowerCase() === snapKey
        );
        const nextRows =
          existingIdx >= 0
            ? g.rows.map((r, i) => (i === existingIdx ? { ...row, id: r.id } : r))
            : [...g.rows, row];
        return {
          ...g,
          collapsed: false,
          examId: g.examId ?? snapshot.examId,
          examName: g.examName ?? snapshot.examName,
          rows: nextRows,
        };
      }),
    }));
    setActiveGroupId(targetGroupId);
    notify(`"${snapshot.subjectName}" (${snapshot.examName}) কাঠামোতে যুক্ত হয়েছে।`);
  };

  const handleDropPaletteOnGroup = (
    groupId: string,
    payload: DragPalettePayload
  ) => {
    if (payload.kind === 'palette-exam-subject') {
      handleQuickAddExamSubject(payload.snapshot, groupId);
      return;
    }
    if (payload.kind === 'palette-exam') {
      setDraft((prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === groupId
            ? { ...g, examId: payload.examId, examName: payload.examName }
            : g
        ),
      }));
      notify(`"${payload.examName}" এই পরীক্ষার সাথে সংযুক্ত হয়েছে।`);
      return;
    }
    handleQuickAddItem(
      {
        type: payload.kind === 'palette-paper' ? 'paper' : 'subject',
        label: payload.label,
        fullMarks: payload.fullMarks,
        passMarks: payload.passMarks,
      },
      groupId
    );
  };

  const handleMoveRowBetweenGroups = (
    fromGroupId: string,
    toGroupId: string,
    rowId: string
  ) => {
    if (fromGroupId === toGroupId) return;
    setDraft((prev) => {
      const fromGrp = prev.groups.find((g) => g.id === fromGroupId);
      const moving = fromGrp?.rows.find((r) => r.id === rowId);
      if (!moving) return prev;
      return {
        ...prev,
        groups: prev.groups.map((g) => {
          if (g.id === fromGroupId) {
            return { ...g, rows: g.rows.filter((r) => r.id !== rowId) };
          }
          if (g.id === toGroupId) {
            return {
              ...g,
              collapsed: false,
              rows: [...g.rows, { ...moving, examId: g.examId, examName: g.examName }],
            };
          }
          return g;
        }),
      };
    });
    setSelectedByGroup((prev) => ({
      ...prev,
      [fromGroupId]: (prev[fromGroupId] ?? []).filter((id) => id !== rowId),
    }));
  };

  const toggleRowSelection = (groupId: string, rowId: string) => {
    setSelectedByGroup((prev) => {
      const current = prev[groupId] ?? [];
      const next = current.includes(rowId)
        ? current.filter((id) => id !== rowId)
        : [...current, rowId];
      return { ...prev, [groupId]: next };
    });
  };

  const handleGroupSelected = (groupId: string, customName?: string) => {
    const ids = selectedByGroup[groupId] ?? [];
    if (ids.length < 2) return;
    setDraft((prev) => groupSelectedSubjectsInExam(prev, groupId, ids, customName));
    setSelectedByGroup((prev) => ({ ...prev, [groupId]: [] }));
    notify(
      `${toBengaliDigits(ids.length)}টি বিষয় একত্রিত করে একটি Group Subject তৈরি হয়েছে (যোগফলে এক GPA)।`
    );
  };

  const executeDeleteGroup = (groupId: string) => {
    setDraft((prev) => ({
      ...prev,
      groups: prev.groups.filter((g) => g.id !== groupId),
    }));
    if (activeGroupId === groupId) setActiveGroupId('');
    setSelectedByGroup((prev) => {
      const next = { ...prev };
      delete next[groupId];
      return next;
    });
    notify('পরীক্ষাটি টেমপ্লেট থেকে সরানো হয়েছে।');
  };

  const requestDeleteGroup = (group: TableBuilderGroup) => {
    const deps = checkDeleteDependencies(draft, { kind: 'group', groupId: group.id });
    if (deps.length > 0) {
      setPendingDelete({
        label: group.name,
        dependencies: deps,
        execute: () => {
          executeDeleteGroup(group.id);
          setPendingDelete(null);
        },
      });
    } else {
      executeDeleteGroup(group.id);
    }
  };

  const requestDeleteRow = (groupId: string, rowId: string, label: string) => {
    const deps = checkDeleteDependencies(draft, { kind: 'row', rowId });
    const doDelete = () => {
      setDraft((prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === groupId ? { ...g, rows: g.rows.filter((r) => r.id !== rowId) } : g
        ),
      }));
      setSelectedByGroup((prev) => ({
        ...prev,
        [groupId]: (prev[groupId] ?? []).filter((id) => id !== rowId),
      }));
    };
    if (deps.length > 0) {
      setPendingDelete({
        label,
        dependencies: deps,
        execute: () => {
          doDelete();
          setPendingDelete(null);
        },
      });
    } else {
      doDelete();
    }
  };

  const handleUpdateRules = (nextRules: FinalCalculationRules) => {
    setDraft((prev) => ({ ...prev, calculationRules: nextRules }));
  };

  const handleFinalSubmit = (submissionNote: string) => {
    if (!readiness.canSubmit) return;
    const publishedTemplate: ResultTableTemplate = {
      ...draft,
      className: selectedClass,
      section: selectedSection,
      status: 'Published',
      publishedAt: new Date().toLocaleDateString('bn-BD'),
      publishedBy: profile?.name || 'অধ্যক্ষ',
      submissionNote: submissionNote || undefined,
      updatedAt: new Date().toLocaleDateString('bn-BD'),
    };
    saveResultTable(publishedTemplate);
    setDraft(publishedTemplate);
    setActiveTableId(publishedTemplate.id);
    unsavedDraftsRef.current[`${selectedClass}::${selectedSection}`] = publishedTemplate;
    notify(
      `"${publishedTemplate.name}" সফলভাবে চূড়ান্ত জমা ও প্রকাশ হয়েছে! ${toBengaliDigits(
        readiness.activeStudentCount
      )} জন শিক্ষার্থী এখন ড্যাশবোর্ডে রেজাল্ট কার্ড দেখতে পারবেন।`
    );
  };

  const handleUnpublish = () => {
    const reverted: ResultTableTemplate = {
      ...draft,
      status: 'Saved',
      publishedAt: undefined,
      publishedBy: undefined,
      updatedAt: new Date().toLocaleDateString('bn-BD'),
    };
    saveResultTable(reverted);
    setDraft(reverted);
    setActiveTableId(reverted.id);
    unsavedDraftsRef.current[`${selectedClass}::${selectedSection}`] = reverted;
    notify('ফলাফল প্রকাশ প্রত্যাহার করা হয়েছে।');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="ফলাফল অনুমোদন ও প্রকাশ"
        subtitle="Result Card Template Builder — পরীক্ষা ও বিষয়ের কাঠামো সাজান, Group Subject তৈরি করুন এবং চূড়ান্ত ক্যালকুলেশন নিয়ম নির্ধারণ করুন (কোনো শিক্ষার্থীর নম্বর এখানে দেখানো হবে না)।"
      />

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#BFE3CC] bg-[#EDF8F1] px-4 py-2.5 text-[13px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Controls: Class, Section, Template Switcher & Actions */}
      <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="tb-class-select"
                className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]"
              >
                শ্রেণি
              </label>
              <select
                id="tb-class-select"
                value={selectedClass}
                onChange={(e) => handleSelectClass(e.target.value)}
                className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-semibold text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE]"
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
                htmlFor="tb-section-select"
                className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]"
              >
                শাখা (আলাদা টেবিল)
              </label>
              <select
                id="tb-section-select"
                value={selectedSection}
                onChange={(e) => handleSelectSection(e.target.value)}
                className="rounded-xl border border-[#C9E2D2] bg-[#F4FAF6] px-3.5 py-2 text-[13.5px] font-bold text-[#064526] outline-none focus:border-[#064526] dark:border-[#2F5E45] dark:bg-[#162920] dark:text-[#8DF0B8]"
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
                htmlFor="tb-template-select"
                className="mb-1 block text-[11.5px] font-bold text-[#52645C] dark:text-[#9CB4A7]"
              >
                শাখা {selectedSection}-এর সংরক্ষিত টেমপ্লেট (
                {toBengaliDigits(sectionTables.length)})
              </label>
              <select
                id="tb-template-select"
                value={draft.id}
                onChange={(e) => {
                  const found = sectionTables.find((t) => t.id === e.target.value);
                  if (found) {
                    setDraft(found);
                    setActiveTableId(found.id);
                    setActiveGroupId(found.groups[0]?.id ?? '');
                    setSelectedByGroup({});
                  }
                }}
                className="min-w-[230px] rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-semibold outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#112019]"
              >
                {!sectionTables.some((t) => t.id === draft.id) && (
                  <option value={draft.id}>{draft.name} (অসংরক্ষিত)</option>
                )}
                {sectionTables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCreateTable('empty')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[12.5px] font-semibold text-[#1B2B25] hover:bg-[#F4FAF6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
            >
              <Plus className="h-3.5 w-3.5" />
              নতুন ফাঁকা টেবিল
            </button>
            <button
              type="button"
              onClick={() => handleCreateTable('sample')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C9E2D2] bg-[#EDF8F1] px-3 py-2 text-[12.5px] font-semibold text-[#064526] hover:bg-[#DCF1E4] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
            >
              প্রাথমিক কাঠামো
            </button>
            <button
              type="button"
              onClick={handleDuplicateTable}
              title="টেমপ্লেট ডুপ্লিকেট করুন"
              aria-label="টেমপ্লেট ডুপ্লিকেট করুন"
              className="cursor-pointer rounded-xl border border-[#DCE5DF] bg-white p-2 text-[#1B2B25] hover:bg-[#F4FAF6] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
            >
              <Copy className="h-4 w-4" />
            </button>
            {sectionTables.some((t) => t.id === draft.id) && (
              <button
                type="button"
                onClick={() => {
                  deleteResultTable(draft.id);
                  const remaining = sectionTables.filter((t) => t.id !== draft.id);
                  if (remaining[0]) {
                    setDraft(remaining[0]);
                    setActiveTableId(remaining[0].id);
                  } else {
                    const fresh = createEmptyResultTable({
                      className: selectedClass,
                      section: selectedSection,
                      academicYear: selectedAcademicYear || settings.academicYear || '২০২৬',
                    });
                    setDraft(fresh);
                    setActiveTableId(fresh.id);
                  }
                  setSelectedByGroup({});
                  notify('টেমপ্লেটটি মুছে ফেলা হয়েছে।');
                }}
                title="টেমপ্লেট মুছে ফেলুন"
                aria-label="টেমপ্লেট মুছে ফেলুন"
                className="cursor-pointer rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] p-2 text-[#B42318] hover:bg-[#FEE4E2] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveTable}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530]"
            >
              <Save className="h-4 w-4" />
              সংরক্ষণ করুন
            </button>
          </div>
        </div>

        {/* Editable Template Name + Pure Structural Summary Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF2EF] pt-3 dark:border-[#1E352A]">
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
            aria-label="রেজাল্ট কার্ড টেমপ্লেটের নাম"
            className="font-display min-w-[260px] flex-1 rounded-xl border border-transparent bg-[#F8FBF9] px-3 py-1.5 text-[15px] font-bold text-[#0E1B2A] outline-none hover:border-[#DCE5DF] focus:border-[#064526] focus:bg-white dark:bg-[#162920] dark:text-[#EAF4EE]"
          />

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="tabular-nums rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] px-3 py-1.5 font-semibold text-[#3B5146] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2]">
              পরীক্ষা: {toBengaliDigits(summary.examCount)} · Normal Subject:{' '}
              {toBengaliDigits(summary.normalSubjectCount)} · Group Subject:{' '}
              {toBengaliDigits(summary.groupSubjectCount)}
            </span>

            <button
              type="button"
              onClick={() => setShowValidation((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold ${
                !validation.valid
                  ? 'border-[#F5C2C7] bg-[#FFF5F5] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]'
                  : validation.warnings.length > 0
                    ? 'border-[#F3D59B] bg-[#FFFBEB] text-[#92400E] dark:bg-[#33240B] dark:text-[#FCD34D]'
                    : 'border-[#BFE3CC] bg-[#EDF8F1] text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]'
              }`}
            >
              {validation.valid && validation.warnings.length === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              <span className="tabular-nums">
                {!validation.valid
                  ? `ত্রুটি: ${toBengaliDigits(validation.errors.length)}`
                  : validation.warnings.length > 0
                    ? `সতর্কতা: ${toBengaliDigits(validation.warnings.length)}`
                    : `বৈধ · ওজন ${toBengaliDigits(summary.totalWeight)}%`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064526] bg-white px-3 py-1.5 font-bold text-[#064526] hover:bg-[#EDF8F1] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
            >
              <Eye className="h-3.5 w-3.5" />
              টেমপ্লেট প্রিভিউ
            </button>
          </div>
        </div>

        {/* Inline Validation Drawer */}
        {(showValidation || validation.errors.length > 0) &&
          (validation.errors.length > 0 || validation.warnings.length > 0) && (
            <div className="mt-3 space-y-1.5 rounded-xl border border-[#F3D59B] bg-[#FFFBEB] p-3 text-[12.5px] dark:bg-[#33240B]">
              {validation.errors.map((err) => (
                <p
                  key={err.id}
                  className="flex items-center gap-2 font-semibold text-[#B42318] dark:text-[#FCA5A5]"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>ত্রুটি: {err.message}</span>
                </p>
              ))}
              {validation.warnings.map((warn) => (
                <p
                  key={warn.id}
                  className="flex items-center gap-2 font-medium text-[#92400E] dark:text-[#FCD34D]"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>সতর্কবার্তা: {warn.message}</span>
                </p>
              ))}
            </div>
          )}

        {/* Workspace Mode Switch: Structure vs Final Calculation Rules */}
        <div
          role="tablist"
          aria-label="টেমপ্লেট বিল্ডার অংশ"
          className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EEF2EF] pt-3 dark:border-[#1E352A]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'structure'}
            onClick={() => setWorkspaceTab('structure')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold transition ${
              workspaceTab === 'structure'
                ? 'bg-[#064526] text-white'
                : 'border border-[#DCE5DF] bg-[#F8FBF9] text-[#3B5146] hover:bg-[#EDF8F1] hover:text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            টেবিল কাঠামো
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'rules'}
            onClick={() => setWorkspaceTab('rules')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold transition ${
              workspaceTab === 'rules'
                ? 'bg-[#064526] text-white'
                : 'border border-[#DCE5DF] bg-[#F8FBF9] text-[#3B5146] hover:bg-[#EDF8F1] hover:text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            ক্যালকুলেশন নিয়ম
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceTab === 'submit'}
            onClick={() => setWorkspaceTab('submit')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-bold transition ${
              workspaceTab === 'submit'
                ? 'bg-[#064526] text-white'
                : 'border border-[#DCE5DF] bg-[#F8FBF9] text-[#3B5146] hover:bg-[#EDF8F1] hover:text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            চূড়ান্ত জমা ও প্রকাশ
            {readiness.missingCount > 0 && (
              <span
                className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${
                  workspaceTab === 'submit'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]'
                }`}
              >
                {toBengaliDigits(readiness.missingCount)} বাকি
              </span>
            )}
            {readiness.canSubmit && draft.status === 'Published' && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${
                  workspaceTab === 'submit'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#DCFCE7] text-[#166534]'
                }`}
              >
                প্রকাশিত
              </span>
            )}
          </button>
          <span className="ml-auto hidden rounded-lg bg-[#F4FAF6] px-2.5 py-1 text-[11.5px] font-semibold text-[#064526] sm:inline-block dark:bg-[#162920] dark:text-[#8DF0B8]">
            {workspaceTab === 'submit'
              ? 'নম্বর এন্ট্রি সম্পূর্ণ হলে চূড়ান্ত ফলাফল প্রকাশ করুন'
              : 'শুধু কাঠামো ও নিয়ম — কোনো শিক্ষার্থীর প্রাপ্ত নম্বর বা GPA এখানে নেই'}
          </span>
        </div>
      </div>

      {/* Main Split Workspace: Left Structural Palette (structure tab) + Right Structure/Rules/Submit */}
      {workspaceTab === 'submit' ? (
        <FinalSubmitPanel
          template={draft}
          readiness={readiness}
          onFinalSubmit={handleFinalSubmit}
          onUnpublish={handleUnpublish}
          onLinkSlotSubject={(groupId, rowId, newSubjectName) => {
            const nextTemplate: ResultTableTemplate = {
              ...draft,
              groups: draft.groups.map((g) => {
                if (g.id !== groupId) return g;
                return {
                  ...g,
                  rows: g.rows.map((r) => {
                    if (r.type === 'group_subject' && r.memberRows) {
                      return {
                        ...r,
                        memberRows: r.memberRows.map((m) =>
                          m.id === rowId
                            ? {
                                ...m,
                                label: newSubjectName,
                                subjectName: m.type === 'subject' ? newSubjectName : undefined,
                                paperName: m.type === 'paper' ? newSubjectName : undefined,
                              }
                            : m
                        ),
                      };
                    }
                    if (r.id === rowId) {
                      return {
                        ...r,
                        label: newSubjectName,
                        subjectName: r.type === 'subject' ? newSubjectName : undefined,
                        paperName: r.type === 'paper' ? newSubjectName : undefined,
                      };
                    }
                    return r;
                  }),
                };
              }),
              updatedAt: new Date().toLocaleDateString('bn-BD'),
            };
            setDraft(nextTemplate);
            saveResultTable(nextTemplate);
            unsavedDraftsRef.current[`${selectedClass}::${selectedSection}`] = nextTemplate;
            notify(`"${newSubjectName}" নম্বরপত্রের সাথে সফলভাবে মিলানো হয়েছে।`);
          }}
          onRemoveSlot={(groupId, rowId, label) => {
            const nextTemplate: ResultTableTemplate = {
              ...draft,
              groups: draft.groups.map((g) => {
                if (g.id !== groupId) return g;
                return {
                  ...g,
                  rows: g.rows
                    .map((r) => {
                      if (r.type === 'group_subject' && r.memberRows) {
                        const filtered = r.memberRows.filter((m) => m.id !== rowId);
                        if (filtered.length === 0) return null;
                        return { ...r, memberRows: filtered };
                      }
                      return r.id === rowId ? null : r;
                    })
                    .filter((r): r is TableBuilderRow => Boolean(r)),
                };
              }),
              updatedAt: new Date().toLocaleDateString('bn-BD'),
            };
            setDraft(nextTemplate);
            saveResultTable(nextTemplate);
            unsavedDraftsRef.current[`${selectedClass}::${selectedSection}`] = nextTemplate;
            notify(`"${label}" রেজাল্ট কাঠামো থেকে সরানো হয়েছে।`);
          }}
        />
      ) : workspaceTab === 'rules' ? (
        <FinalCalculationConfigPanel
          template={draft}
          onUpdateRules={handleUpdateRules}
          onUpdateExamWeight={(groupId, weightPercent) =>
            setDraft((prev) => ({
              ...prev,
              groups: prev.groups.map((g) =>
                g.id === groupId ? { ...g, weightPercent } : g
              ),
            }))
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[282px_1fr]">
          <AvailableItemsPanel
            className={selectedClass}
            section={selectedSection}
            classes={classes}
            exams={exams}
            markSheets={markSheets}
            subjects={sectionSubjects}
            papers={detectedPapers}
            usedExamIds={usedExamIds}
            usedSubjectKeys={usedSubjectKeys}
            usedExamSubjectKeys={usedExamSubjectKeys}
            onQuickAddExam={(exam, snapshots) => handleAddExamSection(exam, snapshots)}
            onQuickAddExamSubject={(snap) => handleQuickAddExamSubject(snap)}
            onQuickAddItem={(item) => handleQuickAddItem(item)}
            onAddCustomPaper={(label, fullMarks) => {
              setCustomPapers((prev) => [
                { label, fullMarks, passMarks: Math.round(fullMarks * 0.33) },
                ...prev,
              ]);
              notify(`"${label}" বিষয় পত্র তালিকায় যোগ হয়েছে।`);
            }}
          />

          <section aria-label="টেমপ্লেট ওয়ার্কস্পেস" className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#DCE5DF] bg-white px-4 py-3 dark:border-[#233D30] dark:bg-[#112019]">
                <div>
                  <h2 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    Result Card Structure Workspace
                  </h2>
                  <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    শাখা {selectedSection} · একাধিক বিষয়ের চেকবক্স নির্বাচন করে &ldquo;Group Selected Subjects&rdquo; তৈরি করুন
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddExamSection()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#064526] px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#095530]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    নতুন পরীক্ষা যোগ করুন
                  </button>
                </div>
              </div>

              {examGroups.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  isActive={activeGroupId === group.id}
                  exams={exams}
                  selectedRowIds={selectedByGroup[group.id] ?? []}
                  onSelect={() => setActiveGroupId(group.id)}
                  onToggleRowSelection={(rowId) => toggleRowSelection(group.id, rowId)}
                  onClearSelection={() =>
                    setSelectedByGroup((prev) => ({ ...prev, [group.id]: [] }))
                  }
                  onGroupSelected={(customName) =>
                    handleGroupSelected(group.id, customName)
                  }
                  onUpdateGroup={(patch) =>
                    setDraft((prev) => ({
                      ...prev,
                      groups: prev.groups.map((g) =>
                        g.id === group.id ? { ...g, ...patch } : g
                      ),
                    }))
                  }
                  onDuplicateGroup={() => {
                    setDraft((prev) => duplicateGroupById(prev, group.id));
                    notify(`"${group.name}" ডুপ্লিকেট করা হয়েছে।`);
                  }}
                  onDeleteGroup={() => requestDeleteGroup(group)}
                  onAddSubjectRow={() =>
                    handleQuickAddItem(
                      {
                        type: 'subject',
                        label: 'নতুন বিষয়',
                        fullMarks: 100,
                        passMarks: 33,
                      },
                      group.id
                    )
                  }
                  onAddPaperRow={() =>
                    handleQuickAddItem(
                      {
                        type: 'paper',
                        label: 'নতুন পত্র',
                        fullMarks: 100,
                        passMarks: 33,
                      },
                      group.id
                    )
                  }
                  onUpdateRow={(rowId, patch) =>
                    setDraft((prev) => ({
                      ...prev,
                      groups: prev.groups.map((g) =>
                        g.id === group.id
                          ? {
                              ...g,
                              rows: g.rows.map((r) =>
                                r.id === rowId ? { ...r, ...patch } : r
                              ),
                            }
                          : g
                      ),
                    }))
                  }
                  onDeleteRow={(rowId) => {
                    const rowObj = group.rows.find((r) => r.id === rowId);
                    requestDeleteRow(group.id, rowId, rowObj?.label ?? 'বিষয়');
                  }}
                  onUngroupSubject={(groupRowId) => {
                    setDraft((prev) => ungroupSubjectRow(prev, group.id, groupRowId));
                    notify('Group Subject আনগ্রুপ করে সাধারণ বিষয়ে ফিরিয়ে আনা হয়েছে।');
                  }}
                  onRemoveMember={(groupRowId, memberId) => {
                    setDraft((prev) =>
                      removeMemberFromGroupSubject(prev, group.id, groupRowId, memberId)
                    );
                    notify('সদস্য বিষয়টি গ্রুপ থেকে আলাদা করা হয়েছে।');
                  }}
                  onAddRowToGroupSubject={(groupRowId, rowId) => {
                    setDraft((prev) =>
                      addRowToGroupSubject(prev, group.id, groupRowId, rowId)
                    );
                    setSelectedByGroup((prev) => ({
                      ...prev,
                      [group.id]: (prev[group.id] ?? []).filter((id) => id !== rowId),
                    }));
                    notify('বিষয়টি Group Subject-এর ভেতরে যুক্ত হয়েছে।');
                  }}
                  onReorderMembers={(groupRowId, fromMemberId, toMemberId) =>
                    setDraft((prev) =>
                      reorderGroupSubjectMembers(
                        prev,
                        group.id,
                        groupRowId,
                        fromMemberId,
                        toMemberId
                      )
                    )
                  }
                  onDropPaletteOnGroup={(payload) =>
                    handleDropPaletteOnGroup(group.id, payload)
                  }
                  onReorderGroup={(fromId, toId) =>
                    setDraft((prev) => reorderGroups(prev, fromId, toId))
                  }
                  onReorderRow={(fromRowId, toRowId) =>
                    setDraft((prev) =>
                      reorderRowsWithin(prev, group.id, null, fromRowId, toRowId)
                    )
                  }
                  onMoveRowBetweenGroups={handleMoveRowBetweenGroups}
                />
              ))}

              {/* Dropzone to add a new Examination section directly */}
              <div
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes(DND_MIME)) return;
                  e.preventDefault();
                  setNewGroupDropActive(true);
                }}
                onDragLeave={() => setNewGroupDropActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setNewGroupDropActive(false);
                  const payload = parseBuilderDrag(e);
                  if (!payload) return;
                  if (payload.kind === 'palette-exam') {
                    const match = exams.find((x) => x.id === payload.examId);
                    if (match) handleAddExamSection(match);
                  } else if (payload.kind === 'palette-exam-subject') {
                    handleQuickAddExamSubject(payload.snapshot);
                  } else if (
                    payload.kind === 'palette-subject' ||
                    payload.kind === 'palette-paper'
                  ) {
                    handleQuickAddItem({
                      type: payload.kind === 'palette-paper' ? 'paper' : 'subject',
                      label: payload.label,
                      fullMarks: payload.fullMarks,
                      passMarks: payload.passMarks,
                    });
                  }
                }}
                className={`rounded-[16px] border-2 border-dashed px-4 py-5 text-center text-[13px] font-semibold transition ${
                  newGroupDropActive
                    ? 'border-[#064526] bg-[#EDF8F1] text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]'
                    : 'border-[#C9DDD1] bg-[#F8FBF9] text-[#5B6C64] dark:bg-[#162920] dark:text-[#9CB4A7]'
                }`}
              >
                বাম পাশের তালিকা থেকে যেকোনো পরীক্ষা, বিষয় বা পত্র এখানে Drag করে নতুন অংশ তৈরি করুন
              </div>
          </section>
        </div>
      )}

      {/* Modals */}
      {showPreviewModal && (
        <TemplatePreviewModal
          template={draft}
          schoolName={settings.schoolName || ''}
          onClose={() => setShowPreviewModal(false)}
        />
      )}

      {pendingDelete && (
        <DeleteDependencyModal
          targetLabel={pendingDelete.label}
          dependencies={pendingDelete.dependencies}
          onConfirm={pendingDelete.execute}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
