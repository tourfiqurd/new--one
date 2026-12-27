import {
  ArrowRight,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePortal } from '../../context/PortalContext';
import type { ClassRecord, TeacherRecord } from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import { normalizeYearKey } from '../../utils/academicSession';
import {
  findExistingTeacherInYear,
  type ClassUpgradeSelection,
  type TeacherUpgradeAssignment,
  type TeacherUpgradeSelection,
} from '../../utils/academicYearUpgrade';

function filterClassesByYear(
  allClasses: ClassRecord[],
  year: string,
  defaultYear: string
): ClassRecord[] {
  const norm = normalizeYearKey(year);
  return allClasses.filter((c) => {
    const cy = normalizeYearKey(c.academicYear || '');
    return cy ? cy === norm : norm === normalizeYearKey(defaultYear);
  });
}

function filterTeachersByYear(
  allTeachers: TeacherRecord[],
  year: string,
  defaultYear: string
): TeacherRecord[] {
  const norm = normalizeYearKey(year);
  return allTeachers.filter((t) => {
    const ty = normalizeYearKey(t.academicYear || '');
    return ty ? ty === norm : norm === normalizeYearKey(defaultYear);
  });
}

export function AcademicYearUpgradePanel({ mode }: { mode: 'classes' | 'teachers' }) {
  const {
    academicSessions,
    selectedAcademicYear,
    settings,
    allClasses,
    allTeachers,
    createAcademicSession,
    upgradeAcademicYearStructure,
    setSelectedAcademicYear,
  } = usePortal();

  const defaultYear = normalizeYearKey(settings.academicYear) || '২০২৬';
  const nextSuggestedYear = useMemo(() => {
    const other = academicSessions.find((s) => s.year !== selectedAcademicYear);
    if (other) return other.year;
    const eng = selectedAcademicYear.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
    const num = Number(eng);
    return Number.isFinite(num) && num > 2000 ? toBengaliDigits(num + 1) : '২০২৭';
  }, [academicSessions, selectedAcademicYear]);

  const [sourceYear, setSourceYear] = useState(selectedAcademicYear);
  const [targetYear, setTargetYear] = useState(nextSuggestedYear);
  const [newYearInput, setNewYearInput] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Class Upgrade selections
  const [selectedClassIds, setSelectedClassIds] = useState<Record<string, boolean>>({});
  const [selectedSectionsByClass, setSelectedSectionsByClass] = useState<Record<string, string[]>>({});
  const [selectedSubjectsByClass, setSelectedSubjectsByClass] = useState<Record<string, string[]>>({});

  // Teacher Upgrade selections
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<Record<string, boolean>>({});
  const [teacherDraftAssignments, setTeacherDraftAssignments] = useState<
    Record<string, TeacherUpgradeAssignment[]>
  >({});

  const sessionYears = useMemo(() => {
    const set = new Set<string>(academicSessions.map((s) => s.year));
    set.add(sourceYear);
    if (targetYear) set.add(targetYear);
    return Array.from(set);
  }, [academicSessions, sourceYear, targetYear]);

  const sourceClasses = useMemo(
    () => filterClassesByYear(allClasses, sourceYear, defaultYear),
    [allClasses, sourceYear, defaultYear]
  );
  const targetClasses = useMemo(
    () => filterClassesByYear(allClasses, targetYear, defaultYear),
    [allClasses, targetYear, defaultYear]
  );
  const sourceTeachers = useMemo(
    () => filterTeachersByYear(allTeachers, sourceYear, defaultYear),
    [allTeachers, sourceYear, defaultYear]
  );
  const targetTeachers = useMemo(
    () => filterTeachersByYear(allTeachers, targetYear, defaultYear),
    [allTeachers, targetYear, defaultYear]
  );

  const notify = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 5000);
  };

  const handleQuickCreateSession = () => {
    const yr = newYearInput.trim();
    if (!yr) return;
    const res = createAcademicSession({ year: yr, makeActive: false });
    if (!res.ok) {
      notify('err', res.error || 'নতুন শিক্ষাবর্ষ তৈরি করা যায়নি।');
      return;
    }
    if (res.session) {
      setTargetYear(res.session.year);
      setNewYearInput('');
      notify('ok', `নতুন শিক্ষাবর্ষ "${res.session.year}" তৈরি হয়েছে।`);
    }
  };

  const toggleAllClasses = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    for (const c of sourceClasses) next[c.id] = checked;
    setSelectedClassIds(next);
  };

  const toggleAllTeachers = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    const draftMap: Record<string, TeacherUpgradeAssignment[]> = { ...teacherDraftAssignments };
    for (const t of sourceTeachers) {
      next[t.id] = checked;
      if (checked && !draftMap[t.id]) {
        draftMap[t.id] = t.assignments.map((a) => ({ ...a }));
      }
    }
    setSelectedTeacherIds(next);
    setTeacherDraftAssignments(draftMap);
  };

  const handleExecuteClassUpgrade = () => {
    if (normalizeYearKey(sourceYear) === normalizeYearKey(targetYear)) {
      notify('err', 'উৎস এবং লক্ষ্য শিক্ষাবর্ষ একই হতে পারবে না।');
      return;
    }
    const chosen: ClassUpgradeSelection[] = sourceClasses
      .filter((c) => selectedClassIds[c.id])
      .map((c) => ({
        sourceClassId: c.id,
        includeSections: selectedSectionsByClass[c.id],
        includeSubjectIds: selectedSubjectsByClass[c.id],
      }));
    if (chosen.length === 0) {
      notify('err', 'আপগ্রেড করার জন্য অন্তত একটি শ্রেণি নির্বাচন করুন।');
      return;
    }
    const res = upgradeAcademicYearStructure({
      sourceYear,
      targetYear,
      classSelections: chosen,
    });
    notify(
      'ok',
      `${sourceYear} → ${targetYear}: নতুন শ্রেণি তৈরি ${toBengaliDigits(res.classesCreated)} টি, আপডেট ${toBengaliDigits(res.classesUpdated)} টি। পূর্ববর্তী শিক্ষাবর্ষের সকল তথ্য অপরিবর্তিত রয়েছে।`
    );
  };

  const handleExecuteTeacherUpgrade = () => {
    if (normalizeYearKey(sourceYear) === normalizeYearKey(targetYear)) {
      notify('err', 'উৎস এবং লক্ষ্য শিক্ষাবর্ষ একই হতে পারবে না।');
      return;
    }
    const chosen: TeacherUpgradeSelection[] = sourceTeachers
      .filter((t) => selectedTeacherIds[t.id])
      .map((t) => ({
        sourceTeacherId: t.id,
        assignments: teacherDraftAssignments[t.id] ?? t.assignments.map((a) => ({ ...a })),
      }));
    if (chosen.length === 0) {
      notify('err', 'আপগ্রেড করার জন্য অন্তত একজন শিক্ষক নির্বাচন করুন।');
      return;
    }
    const res = upgradeAcademicYearStructure({
      sourceYear,
      targetYear,
      teacherSelections: chosen,
    });
    notify(
      'ok',
      `${sourceYear} → ${targetYear}: নতুন বর্ষে যুক্ত ${toBengaliDigits(res.teachersCreated)} জন, আপডেট ${toBengaliDigits(res.teachersUpdated)} জন (একই ইমেইল ও অ্যাকাউন্ট ব্যবহৃত হয়েছে — কোনো ডুপ্লিকেট অ্যাকাউন্ট তৈরি হয়নি)।`
    );
  };

  const addDraftRow = (teacher: TeacherRecord) => {
    const firstCls = targetClasses[0] ?? sourceClasses[0];
    const firstSec = firstCls?.sections[0]?.name ?? '';
    const firstSub = firstCls?.subjects[0]?.name ?? '';
    setTeacherDraftAssignments((prev) => ({
      ...prev,
      [teacher.id]: [
        ...(prev[teacher.id] ?? teacher.assignments.map((a) => ({ ...a }))),
        {
          className: firstCls?.name ?? '',
          section: firstSec,
          subject: firstSub,
          isClassTeacher: false,
        },
      ],
    }));
  };

  const updateDraftRow = (
    teacher: TeacherRecord,
    idx: number,
    patch: Partial<TeacherUpgradeAssignment>
  ) => {
    setTeacherDraftAssignments((prev) => {
      const base = [...(prev[teacher.id] ?? teacher.assignments.map((a) => ({ ...a })))];
      base[idx] = { ...base[idx], ...patch };
      return { ...prev, [teacher.id]: base };
    });
  };

  const removeDraftRow = (teacher: TeacherRecord, idx: number) => {
    setTeacherDraftAssignments((prev) => {
      const base = [...(prev[teacher.id] ?? teacher.assignments.map((a) => ({ ...a })))];
      return { ...prev, [teacher.id]: base.filter((_, i) => i !== idx) };
    });
  };

  const selectedClassCount = sourceClasses.filter((c) => selectedClassIds[c.id]).length;
  const selectedTeacherCount = sourceTeachers.filter((t) => selectedTeacherIds[t.id]).length;

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-[13.5px] font-semibold ${
            toast.kind === 'err'
              ? 'border-[#FECACA] bg-[#FEF3F2] text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]'
              : 'border-[#C9E8D4] bg-[#EDF8F1] text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Year Mapping & Quick New Session Creator */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto_1fr_auto] lg:items-end">
          <div>
            <label className="block text-[12px] font-bold text-[#4C5E56] dark:text-[#B9CEC2]">
              উৎস শিক্ষাবর্ষ (পূর্ববর্তী)
            </label>
            <select
              value={sourceYear}
              onChange={(e) => {
                setSourceYear(e.target.value);
                setSelectedClassIds({});
                setSelectedTeacherIds({});
              }}
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13.5px] font-bold dark:border-[#2A493A] dark:bg-[#162920]"
            >
              {sessionYears.map((y) => (
                <option key={y} value={y}>
                  শিক্ষাবর্ষ {y}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden pb-2 text-[#064526] lg:block dark:text-[#6EE0A0]">
            <ArrowRight className="h-5 w-5" />
          </div>

          <div>
            <label className="block text-[12px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              লক্ষ্য শিক্ষাবর্ষ (নতুন)
            </label>
            <select
              value={targetYear}
              onChange={(e) => setTargetYear(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#064526]/40 bg-[#EDF8F1]/60 px-3 py-2 text-[13.5px] font-bold text-[#064526] dark:border-[#34855A] dark:bg-[#163626] dark:text-[#8DF0B8]"
            >
              {sessionYears.map((y) => (
                <option key={y} value={y}>
                  শিক্ষাবর্ষ {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div>
              <label className="block text-[11.5px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                নতুন বর্ষ যোগ করুন
              </label>
              <input
                value={newYearInput}
                onChange={(e) => setNewYearInput(e.target.value)}
                placeholder="যেমন: ২০২৭"
                className="mt-1 w-28 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-semibold dark:border-[#2A493A] dark:bg-[#162920]"
              />
            </div>
            <button
              type="button"
              onClick={handleQuickCreateSession}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#064526] bg-white px-3 py-2 text-[12.5px] font-bold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#34855A] dark:bg-[#162920] dark:text-[#7CE0A8]"
            >
              <CalendarPlus className="h-4 w-4" />
              তৈরি
            </button>
          </div>
        </div>
        <p className="mt-3 text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
          পূর্ববর্তী শিক্ষাবর্ষের ({sourceYear}) সকল রেকর্ড সম্পূর্ণ অক্ষত থাকবে। আপগ্রেড সম্পন্ন হলে{' '}
          <button
            type="button"
            onClick={() => setSelectedAcademicYear(targetYear)}
            className="cursor-pointer font-bold text-[#064526] underline dark:text-[#6EE0A0]"
          >
            {targetYear} শিক্ষাবর্ষে সুইচ করুন
          </button>
          ।
        </p>
      </section>

      {/* Mode A: Class / Section / Subject Upgrade */}
      {mode === 'classes' && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EEE9] bg-[#F6FAF7] px-5 py-3.5 dark:border-[#233D30] dark:bg-[#162920]">
            <div>
              <h3 className="inline-flex items-center gap-2 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                <BookOpen className="h-4 w-4 text-[#064526] dark:text-[#6EE0A0]" />
                শ্রেণি, শাখা ও বিষয় আপগ্রেড ({toBengaliDigits(sourceClasses.length)} টি শ্রেণি)
              </h3>
              <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                সব অথবা নির্বাচিত শ্রেণি, শাখা ও বিষয় {targetYear} শিক্ষাবর্ষে কপি করে স্বাধীনভাবে পরিবর্তন করুন।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleAllClasses(true)}
                className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12px] font-bold dark:border-[#2A493A] dark:bg-[#112019]"
              >
                সব নির্বাচন
              </button>
              <button
                type="button"
                onClick={() => toggleAllClasses(false)}
                className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12px] font-bold dark:border-[#2A493A] dark:bg-[#112019]"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleExecuteClassUpgrade}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[12.5px] font-bold text-white hover:bg-[#095530]"
              >
                নির্বাচিত শ্রেণি আপগ্রেড ({toBengaliDigits(selectedClassCount)})
              </button>
            </div>
          </div>

          {sourceClasses.length === 0 ? (
            <p className="p-8 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              শিক্ষাবর্ষ {sourceYear}-এ কোনো শ্রেণি পাওয়া যায়নি।
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {sourceClasses.map((cls) => {
                const checked = Boolean(selectedClassIds[cls.id]);
                const alreadyInTarget = targetClasses.some(
                  (tc) => tc.name.trim().toLowerCase() === cls.name.trim().toLowerCase()
                );
                const chosenSecs =
                  selectedSectionsByClass[cls.id] ?? cls.sections.map((s) => s.name);
                const chosenSubs =
                  selectedSubjectsByClass[cls.id] ?? cls.subjects.map((sub) => sub.id);

                return (
                  <div key={cls.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2.5 text-[14.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedClassIds((prev) => ({
                              ...prev,
                              [cls.id]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#064526]"
                        />
                        <span>{cls.name} শ্রেণি</span>
                        <span className="font-latin text-[12px] font-semibold text-[#5B6C64] dark:text-[#9CB4A7]">
                          ({cls.code})
                        </span>
                      </label>
                      {alreadyInTarget ? (
                        <span className="rounded-lg bg-[#E1F3E7] px-2.5 py-0.5 text-[11px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                          {targetYear}-এ বিদ্যমান (শুধু নতুন শাখা/বিষয় যুক্ত হবে)
                        </span>
                      ) : (
                        <span className="rounded-lg bg-[#F4FAF6] px-2.5 py-0.5 text-[11px] font-semibold text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                          নতুনভাবে যুক্ত হবে
                        </span>
                      )}
                    </div>

                    {checked && (
                      <div className="grid grid-cols-1 gap-3 pl-6 md:grid-cols-2">
                        <div className="rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] p-3 dark:border-[#244133] dark:bg-[#0D1A14]">
                          <p className="mb-1.5 text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                            শাখাসমূহ ({toBengaliDigits(chosenSecs.length)}/{toBengaliDigits(cls.sections.length)})
                          </p>
                          {cls.sections.length === 0 ? (
                            <p className="text-[11.5px] text-[#6E8077]">এই শ্রেণিতে শাখা নেই।</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {cls.sections.map((sec) => {
                                const secOn = chosenSecs.includes(sec.name);
                                return (
                                  <label
                                    key={sec.id}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold dark:border-[#2A493A] dark:bg-[#112019]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={secOn}
                                      onChange={(e) => {
                                        const next = e.target.checked
                                          ? [...chosenSecs, sec.name]
                                          : chosenSecs.filter((n) => n !== sec.name);
                                        setSelectedSectionsByClass((p) => ({
                                          ...p,
                                          [cls.id]: next,
                                        }));
                                      }}
                                      className="accent-[#064526]"
                                    />
                                    {sec.name}
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] p-3 dark:border-[#244133] dark:bg-[#0D1A14]">
                          <p className="mb-1.5 text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                            বিষয়সমূহ ({toBengaliDigits(chosenSubs.length)}/{toBengaliDigits(cls.subjects.length)})
                          </p>
                          {cls.subjects.length === 0 ? (
                            <p className="text-[11.5px] text-[#6E8077]">কোনো বিষয় নেই।</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {cls.subjects.map((sub) => {
                                const subOn = chosenSubs.includes(sub.id);
                                return (
                                  <label
                                    key={sub.id}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold dark:border-[#2A493A] dark:bg-[#112019]"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={subOn}
                                      onChange={(e) => {
                                        const next = e.target.checked
                                          ? [...chosenSubs, sub.id]
                                          : chosenSubs.filter((id) => id !== sub.id);
                                        setSelectedSubjectsByClass((p) => ({
                                          ...p,
                                          [cls.id]: next,
                                        }));
                                      }}
                                      className="accent-[#064526]"
                                    />
                                    {sub.name}
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Mode B: Teacher Upgrade (Same Account Reused!) */}
      {mode === 'teachers' && (
        <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6EEE9] bg-[#F6FAF7] px-5 py-3.5 dark:border-[#233D30] dark:bg-[#162920]">
            <div>
              <h3 className="inline-flex items-center gap-2 font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                <Users className="h-4 w-4 text-[#064526] dark:text-[#6EE0A0]" />
                শিক্ষক আপগ্রেড — একই অ্যাকাউন্ট ({toBengaliDigits(sourceTeachers.length)} জন)
              </h3>
              <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                কোনো নতুন অ্যাকাউন্ট বা পাসওয়ার্ড তৈরি হবে না — শিক্ষকের বিদ্যমান ইমেইল/আইডি দিয়েই {targetYear} শিক্ষাবর্ষে নতুন ক্লাস ও বিষয় বণ্টন হবে।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleAllTeachers(true)}
                className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12px] font-bold dark:border-[#2A493A] dark:bg-[#112019]"
              >
                সব নির্বাচন
              </button>
              <button
                type="button"
                onClick={() => toggleAllTeachers(false)}
                className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-[12px] font-bold dark:border-[#2A493A] dark:bg-[#112019]"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleExecuteTeacherUpgrade}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[12.5px] font-bold text-white hover:bg-[#095530]"
              >
                নির্বাচিত শিক্ষক আপগ্রেড ({toBengaliDigits(selectedTeacherCount)})
              </button>
            </div>
          </div>

          {sourceTeachers.length === 0 ? (
            <p className="p-8 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
              শিক্ষাবর্ষ {sourceYear}-এ কোনো শিক্ষক পাওয়া যায়নি।
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
              {sourceTeachers.map((teacher) => {
                const checked = Boolean(selectedTeacherIds[teacher.id]);
                const alreadyInTarget = Boolean(findExistingTeacherInYear(targetTeachers, teacher));
                const rows =
                  teacherDraftAssignments[teacher.id] ??
                  teacher.assignments.map((a) => ({ ...a }));
                const clsSource = targetClasses.length > 0 ? targetClasses : sourceClasses;

                return (
                  <div key={teacher.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            setSelectedTeacherIds((prev) => ({
                              ...prev,
                              [teacher.id]: nextChecked,
                            }));
                            if (nextChecked && !teacherDraftAssignments[teacher.id]) {
                              setTeacherDraftAssignments((p) => ({
                                ...p,
                                [teacher.id]: teacher.assignments.map((a) => ({ ...a })),
                              }));
                            }
                          }}
                          className="h-4 w-4 accent-[#064526]"
                        />
                        <div>
                          <p className="text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            {teacher.name}
                          </p>
                          <p className="font-latin text-[11.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                            {teacher.email} · {teacher.teacherId}
                          </p>
                        </div>
                      </label>

                      {alreadyInTarget ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#E1F3E7] px-2.5 py-1 text-[11px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#8DF0B8]">
                          <UserCheck className="h-3.5 w-3.5" />
                          {targetYear}-এ যুক্ত (একই অ্যাকাউন্ট)
                        </span>
                      ) : (
                        <span className="rounded-lg bg-[#F4FAF6] px-2.5 py-1 text-[11px] font-semibold text-[#52645C] dark:bg-[#162920] dark:text-[#9CB4A7]">
                          একই অ্যাকাউন্টে যুক্ত হবে
                        </span>
                      )}
                    </div>

                    {checked && (
                      <div className="space-y-2 pl-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                            {targetYear} শিক্ষাবর্ষের ক্লাস, শাখা ও বিষয় বণ্টন (সম্পাদনাযোগ্য):
                          </p>
                          <button
                            type="button"
                            onClick={() => addDraftRow(teacher)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#064526]/40 bg-[#EDF8F1] px-2.5 py-1 text-[11.5px] font-bold text-[#064526] dark:border-[#34855A] dark:bg-[#163626] dark:text-[#7CE0A8]"
                          >
                            <Plus className="h-3 w-3" /> দায়িত্ব যোগ
                          </button>
                        </div>

                        {rows.length === 0 ? (
                          <p className="text-[12px] text-[#6E8077]">
                            কোনো বণ্টন যুক্ত করা হয়নি (চাইলে খালি রেখেও শিক্ষক আপগ্রেড করতে পারেন)।
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {rows.map((r, idx) => {
                              const clsObj = clsSource.find((c) => c.name === r.className);
                              const secs = clsObj?.sections.map((s) => s.name) ?? [];
                              const subs = clsObj?.subjects.map((s) => s.name) ?? [];
                              return (
                                <div
                                  key={idx}
                                  className="grid grid-cols-1 gap-2 rounded-xl border border-[#E6EEE9] bg-[#F8FBF9] p-2.5 sm:grid-cols-[1fr_0.9fr_1.1fr_auto_auto] sm:items-center dark:border-[#244133] dark:bg-[#0D1A14]"
                                >
                                  <select
                                    value={r.className}
                                    onChange={(e) => {
                                      const nextCls = e.target.value;
                                      const nextObj = clsSource.find((c) => c.name === nextCls);
                                      updateDraftRow(teacher, idx, {
                                        className: nextCls,
                                        section: nextObj?.sections[0]?.name ?? '',
                                        subject: nextObj?.subjects[0]?.name ?? '',
                                      });
                                    }}
                                    className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold dark:border-[#2A493A] dark:bg-[#112019]"
                                  >
                                    {clsSource.map((c) => (
                                      <option key={c.id} value={c.name}>
                                        {c.name}
                                      </option>
                                    ))}
                                  </select>

                                  {secs.length > 0 ? (
                                    <select
                                      value={secs.includes(r.section) ? r.section : secs[0]}
                                      onChange={(e) =>
                                        updateDraftRow(teacher, idx, { section: e.target.value })
                                      }
                                      className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold dark:border-[#2A493A] dark:bg-[#112019]"
                                    >
                                      {secs.map((s) => (
                                        <option key={s} value={s}>
                                          {s}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className="text-center text-[11px] text-[#6E8077]">শাখা নেই</span>
                                  )}

                                  {subs.length > 0 ? (
                                    <select
                                      value={subs.includes(r.subject) ? r.subject : subs[0]}
                                      onChange={(e) =>
                                        updateDraftRow(teacher, idx, { subject: e.target.value })
                                      }
                                      className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] font-semibold dark:border-[#2A493A] dark:bg-[#112019]"
                                    >
                                      {subs.map((s) => (
                                        <option key={s} value={s}>
                                          {s}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      value={r.subject}
                                      onChange={(e) =>
                                        updateDraftRow(teacher, idx, { subject: e.target.value })
                                      }
                                      placeholder="বিষয়ের নাম"
                                      className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12px] dark:border-[#2A493A] dark:bg-[#112019]"
                                    />
                                  )}

                                  <label className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-[11.5px] font-semibold">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(r.isClassTeacher)}
                                      onChange={(e) =>
                                        updateDraftRow(teacher, idx, {
                                          isClassTeacher: e.target.checked,
                                        })
                                      }
                                      className="accent-[#064526]"
                                    />
                                    শ্রেণিশিক্ষক
                                  </label>

                                  <button
                                    type="button"
                                    onClick={() => removeDraftRow(teacher, idx)}
                                    aria-label="দায়িত্ব সরান"
                                    className="cursor-pointer rounded-lg p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:text-[#FCA5A5]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
