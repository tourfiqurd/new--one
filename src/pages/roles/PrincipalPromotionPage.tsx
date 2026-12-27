import {
  AlertTriangle,
  ArrowRight,
  ArrowUpCircle,
  CheckCircle2,
  History,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AcademicYearUpgradePanel } from '../../components/portal/AcademicYearUpgradePanel';
import { UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  ModalShell,
  PageHeader,
  StatCard,
} from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type { PromotionAction, PromotionDecision } from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass } from '../../utils/academicFilters';
import {
  applyStudentPromotion,
  buildPromotionPreview,
} from '../../utils/schoolOperations';

export function PrincipalPromotionPage() {
  const { profile } = useAuth();
  const {
    academicSessions,
    selectedAcademicYear,
    classes,
    students,
    promotionBatches,
    executeBulkPromotion,
  } = usePortal();

  const defaultTargetYear = useMemo(() => {
    const other = academicSessions.find((s) => s.year !== selectedAcademicYear);
    if (other) return other.year;
    const num = Number(selectedAcademicYear);
    if (Number.isFinite(num) && num > 2000) return String(num + 1);
    return '2027';
  }, [academicSessions, selectedAcademicYear]);

  const [sourceYear, setSourceYear] = useState(selectedAcademicYear);
  const [targetYear, setTargetYear] = useState(defaultTargetYear);
  const [sourceClass, setSourceClass] = useState(classes[0]?.name || '');
  const [targetClass, setTargetClass] = useState(classes[1]?.name || classes[0]?.name || '');
  const [note, setNote] = useState('');
  const [decisions, setDecisions] = useState<Record<string, PromotionDecision>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [upgradeTab, setUpgradeTab] = useState<'students' | 'classes' | 'teachers'>('students');

  const effectiveSourceClass = sourceClass || classes[0]?.name || '';
  const effectiveTargetClass = targetClass || classes[1]?.name || effectiveSourceClass;

  const targetSections = useMemo(
    () => getSectionsForClass(classes, effectiveTargetClass),
    [classes, effectiveTargetClass]
  );

  const eligibleStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.className.trim() === effectiveSourceClass.trim() &&
            (s.academicYear === sourceYear || s.session === sourceYear || !s.academicYear) &&
            s.status !== 'Transferred' &&
            s.status !== 'Withdrawn'
        )
        .sort((a, b) => a.section.localeCompare(b.section) || a.roll - b.roll),
    [students, effectiveSourceClass, sourceYear]
  );

  const getDecision = (st: (typeof students)[number]): PromotionDecision =>
    decisions[st.id] ?? {
      studentRecordId: st.id,
      action: 'promote',
      targetSection: targetSections.includes(st.section)
        ? st.section
        : targetSections[0] || st.section,
      targetRoll: st.roll,
    };

  const setStudentDecision = (
    st: (typeof students)[number],
    patch: Partial<PromotionDecision>
  ) => {
    setDecisions((prev) => ({
      ...prev,
      [st.id]: {
        ...getDecision(st),
        ...patch,
      },
    }));
  };

  const setBulkAction = (action: PromotionAction) => {
    const next: Record<string, PromotionDecision> = { ...decisions };
    for (const st of eligibleStudents) {
      next[st.id] = {
        ...getDecision(st),
        action,
        excludeStatus: action === 'exclude' ? 'Withdrawn' : undefined,
      };
    }
    setDecisions(next);
  };

  const autoAssignSequentialRolls = () => {
    const counters: Record<string, number> = {};
    const next: Record<string, PromotionDecision> = { ...decisions };
    for (const st of eligibleStudents) {
      const dec = getDecision(st);
      if (dec.action === 'exclude') continue;
      const secKey = dec.targetSection || st.section;
      counters[secKey] = (counters[secKey] ?? 0) + 1;
      next[st.id] = { ...dec, targetRoll: counters[secKey] };
    }
    setDecisions(next);
  };

  const resolvedDecisions = useMemo(() => {
    const map: Record<string, PromotionDecision> = {};
    for (const st of eligibleStudents) {
      map[st.id] = getDecision(st);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligibleStudents, decisions, targetSections]);

  const preview = useMemo(
    () =>
      buildPromotionPreview({
        students,
        sourceYear,
        sourceClass: effectiveSourceClass,
        targetYear,
        targetClass: effectiveTargetClass,
        decisions: resolvedDecisions,
        existingBatches: promotionBatches,
      }),
    [
      students,
      sourceYear,
      effectiveSourceClass,
      targetYear,
      effectiveTargetClass,
      resolvedDecisions,
      promotionBatches,
    ]
  );

  const handleExecutePromotion = () => {
    if (!preview.canExecute) return;
    const { touchedStudents, batch } = applyStudentPromotion({
      students,
      preview,
      sourceYear,
      sourceClass: effectiveSourceClass,
      targetYear,
      targetClass: effectiveTargetClass,
      executedBy: profile?.name || profile?.email || 'অধ্যক্ষ',
      note: note.trim() || undefined,
    });
    executeBulkPromotion(touchedStudents, batch);
    setConfirmOpen(false);
    setNote('');
    setDecisions({});
    setToast(
      `সফলভাবে সম্পন্ন! উন্নীত: ${toBengaliDigits(batch.promotedCount)}, একই শ্রেণিতে: ${toBengaliDigits(batch.retainedCount)}, বাদ: ${toBengaliDigits(batch.excludedCount)}। পূর্ববর্তী শিক্ষাবর্ষের সকল তথ্য সংরক্ষিত আছে।`
    );
    setTimeout(() => setToast(''), 5000);
  };

  const yearOptions = useMemo(() => {
    const set = new Set<string>(academicSessions.map((s) => s.year));
    set.add(sourceYear);
    set.add(targetYear);
    return Array.from(set).sort();
  }, [academicSessions, sourceYear, targetYear]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="শিক্ষাবর্ষ আপগ্রেড ও শিক্ষার্থী প্রমোশন"
        subtitle="পূর্ববর্তী শিক্ষাবর্ষের কোনো তথ্য মুছে না ফেলেই শিক্ষার্থী প্রমোশন, শ্রেণি-শাখা-বিষয় কপি এবং একই অ্যাকাউন্টে শিক্ষক আপগ্রেড সম্পন্ন করুন।"
        action={
          upgradeTab === 'students' ? (
            <button
              type="button"
              disabled={!preview.canExecute}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-bold text-white hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowUpCircle className="h-4 w-4" />
              প্রিভিউ ও প্রমোশন নিশ্চিত করুন
            </button>
          ) : undefined
        }
      />

      {/* 3-Tab Switcher */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#DCE5DF] bg-white p-1.5 dark:border-[#233D30] dark:bg-[#112019]">
        {(
          [
            { id: 'students', label: 'শিক্ষার্থী প্রমোশন' },
            { id: 'classes', label: 'শ্রেণি, শাখা ও বিষয় আপগ্রেড' },
            { id: 'teachers', label: 'শিক্ষক আপগ্রেড (একই অ্যাকাউন্ট)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setUpgradeTab(tab.id)}
            className={`cursor-pointer rounded-xl px-4 py-2 text-[13px] font-bold transition-colors ${
              upgradeTab === tab.id
                ? 'bg-[#064526] text-white dark:bg-[#118248]'
                : 'text-[#4C5E56] hover:bg-[#F2F8F4] dark:text-[#9CB4A7] dark:hover:bg-[#1A3327]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {upgradeTab === 'classes' && <AcademicYearUpgradePanel mode="classes" />}
      {upgradeTab === 'teachers' && <AcademicYearUpgradePanel mode="teachers" />}

      {upgradeTab === 'students' && (
      <div className="space-y-5">

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-3 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Safety Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#C9E2D2] bg-[#F4FAF6] px-4 py-3 text-[12.5px] text-[#2D4739] dark:border-[#2F5E45] dark:bg-[#162920]">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#064526] dark:text-[#8DF0B8]" />
        <p>
          <strong>ইতিহাস সংরক্ষণ গ্যারান্টি:</strong> প্রমোশন সম্পন্ন হলেও প্রতিটি শিক্ষার্থীর পূর্ববর্তী শিক্ষাবর্ষের শ্রেণি, শাখা, রোল ও বিভাগ স্থায়ীভাবে <code>academicHistory</code>-তে সংরক্ষিত থাকে। পুরোনো বছরের রেজাল্ট কার্ড, উপস্থিতি ও পেমেন্ট ইতিহাস কখনোই মুছে যাবে না এবং একই শিক্ষার্থীকে একই শিক্ষাবর্ষে দুবার প্রমোট করা যাবে না।
        </p>
      </div>

      {/* Config Panel */}
      <section className="rounded-[18px] border border-[#DCE5DF] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#E4ECE7] bg-[#FCFDFC] p-4 dark:border-[#233D30] dark:bg-[#13251D]">
            <p className="mb-2.5 text-[12px] font-bold text-[#52645C] dark:text-[#9CB4A7]">উৎস (বর্তমান শিক্ষাবর্ষ ও শ্রেণি)</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#4C5E56] dark:text-[#B9CEC2]">
                  বর্তমান শিক্ষাবর্ষ
                </label>
                <select
                  value={sourceYear}
                  onChange={(e) => {
                    setSourceYear(e.target.value);
                    setDecisions({});
                  }}
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-bold dark:border-[#233D30] dark:bg-[#112019]"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#4C5E56] dark:text-[#B9CEC2]">
                  বর্তমান শ্রেণি
                </label>
                <select
                  value={effectiveSourceClass}
                  onChange={(e) => {
                    setSourceClass(e.target.value);
                    setDecisions({});
                  }}
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-[13px] font-bold dark:border-[#233D30] dark:bg-[#112019]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} শ্রেণি
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#C9E2D2] bg-[#F4FAF6] p-4 dark:border-[#2F5E45] dark:bg-[#162920]">
            <p className="mb-2.5 flex items-center gap-1.5 text-[12px] font-bold text-[#064526] dark:text-[#8DF0B8]">
              <ArrowRight className="h-3.5 w-3.5" />
              লক্ষ্য (পরবর্তী শিক্ষাবর্ষ ও শ্রেণি)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#2D4739]">
                  পরবর্তী শিক্ষাবর্ষ
                </label>
                <input
                  type="text"
                  value={targetYear}
                  onChange={(e) => setTargetYear(e.target.value)}
                  placeholder="2027"
                  className="mt-1 w-full rounded-xl border border-[#BBD8C7] bg-white px-3 py-2 text-[13px] font-bold text-[#064526] dark:bg-[#112019] dark:text-[#8DF0B8]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#2D4739]">
                  উন্নীত শ্রেণি
                </label>
                <select
                  value={effectiveTargetClass}
                  onChange={(e) => setTargetClass(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#BBD8C7] bg-white px-3 py-2 text-[13px] font-bold text-[#064526] dark:bg-[#112019] dark:text-[#8DF0B8]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} শ্রেণি
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="উন্নীত (Promote)"
            value={toBengaliDigits(preview.promoteList.length)}
            tone="green"
          />
          <StatCard
            label="একই শ্রেণিতে (Retain)"
            value={toBengaliDigits(preview.retainList.length)}
            tone="amber"
          />
          <StatCard
            label="বাদ / নিষ্ক্রিয় (Exclude)"
            value={toBengaliDigits(preview.excludeList.length)}
            tone="red"
          />
          <StatCard
            label="পূর্বেই প্রমোটেড (সুরক্ষিত)"
            value={toBengaliDigits(preview.alreadyPromotedIds.length)}
            note="ডুপ্লিকেট প্রমোশন প্রতিরোধিত"
          />
        </div>

        {preview.blockReason && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[13px] font-semibold text-[#92400E] dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {preview.blockReason}
          </div>
        )}
      </section>

      {/* Per-student Table */}
      <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEE9] bg-[#F6FAF7] px-4 py-3 dark:border-[#233D30] dark:bg-[#162920]">
          <p className="text-[13px] font-bold text-[#064526] dark:text-[#8DF0B8]">
            শিক্ষার্থী তালিকা ও সিদ্ধান্ত ({toBengaliDigits(eligibleStudents.length)} জন)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBulkAction('promote')}
              className="cursor-pointer rounded-lg border border-[#C9E2D2] bg-[#EDF8F1] px-2.5 py-1 text-[12px] font-bold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
            >
              সবাই প্রমোট
            </button>
            <button
              type="button"
              onClick={() => setBulkAction('retain')}
              className="cursor-pointer rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-[12px] font-bold text-[#92400E] dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D]"
            >
              সবাই একই শ্রেণি
            </button>
            <button
              type="button"
              onClick={autoAssignSequentialRolls}
              className="cursor-pointer rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-bold text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
            >
              নতুন ক্রমিক রোল অটো-বসানো
            </button>
          </div>
        </div>

        {eligibleStudents.length === 0 ? (
          <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">
            নির্বাচিত শিক্ষাবর্ষ ও শ্রেণিতে প্রমোশনের উপযোগী কোনো শিক্ষার্থী পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#FCFDFC] text-[#52645C] dark:border-[#233D30] dark:bg-[#13251D] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">বর্তমান রোল</th>
                  <th className="px-3 py-2.5 font-semibold">শিক্ষার্থী</th>
                  <th className="px-3 py-2.5 font-semibold">সিদ্ধান্ত</th>
                  <th className="px-3 py-2.5 font-semibold">নতুন শাখা</th>
                  <th className="px-3 py-2.5 font-semibold">নতুন রোল</th>
                  <th className="px-4 py-2.5 font-semibold">বাদ দেওয়ার কারণ / অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {eligibleStudents.map((st) => {
                  const isAlready = preview.alreadyPromotedIds.includes(st.studentId);
                  const dec = getDecision(st);
                  return (
                    <tr
                      key={st.id}
                      className={isAlready ? 'bg-[#F5F7F6] opacity-65 dark:bg-[#14251D]' : 'hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]'}
                    >
                      <td className="tabular-nums px-4 py-2.5 font-bold">
                        {toBengaliDigits(st.roll)}
                        <span className="block text-[10.5px] font-normal text-[#64756D] dark:text-[#9CB4A7]">
                          শাখা {st.section}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <UserAvatarPhoto
                            src={st.photoUrl}
                            name={st.name}
                            size="xs"
                            tone="mint"
                          />
                          <div>
                            <p className="font-bold">{st.name}</p>
                            <p className="font-latin text-[11px] text-[#64756D] dark:text-[#9CB4A7]">
                              {st.studentId}
                              {isAlready ? ' · ইতোমধ্যে প্রমোটেড' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          disabled={isAlready}
                          value={dec.action}
                          onChange={(e) => {
                            const act = e.target.value as PromotionAction;
                            setStudentDecision(st, {
                              action: act,
                              excludeStatus: act === 'exclude' ? 'Withdrawn' : undefined,
                            });
                          }}
                          className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12.5px] font-bold dark:border-[#233D30] dark:bg-[#112019]"
                        >
                          <option value="promote">উন্নীত ({effectiveTargetClass})</option>
                          <option value="retain">একই শ্রেণিতে রাখা ({effectiveSourceClass})</option>
                          <option value="exclude">প্রমোশন থেকে বাদ</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          disabled={isAlready || dec.action === 'exclude'}
                          value={dec.targetSection}
                          onChange={(e) =>
                            setStudentDecision(st, { targetSection: e.target.value })
                          }
                          className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12.5px] font-semibold disabled:bg-[#F3F5F4] dark:border-[#233D30] dark:bg-[#112019]"
                        >
                          {(targetSections.length > 0 ? targetSections : [st.section]).map(
                            (sec) => (
                              <option key={sec} value={sec}>
                                শাখা {sec}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={1}
                          disabled={isAlready || dec.action === 'exclude'}
                          value={dec.targetRoll}
                          onChange={(e) =>
                            setStudentDecision(st, {
                              targetRoll: Math.max(1, Number(e.target.value) || st.roll),
                            })
                          }
                          className="w-20 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[12.5px] font-bold disabled:bg-[#F3F5F4] dark:border-[#233D30] dark:bg-[#112019]"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        {dec.action === 'exclude' && !isAlready ? (
                          <select
                            value={dec.excludeStatus || 'Withdrawn'}
                            onChange={(e) =>
                              setStudentDecision(st, {
                                excludeStatus: e.target.value as
                                  | 'Inactive'
                                  | 'Transferred'
                                  | 'Withdrawn',
                              })
                            }
                            className="rounded-lg border border-[#FECACA] bg-[#FEF3F2] px-2.5 py-1.5 text-[12px] font-bold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
                          >
                            <option value="Withdrawn">Withdrawn (প্রত্যাহৃত)</option>
                            <option value="Transferred">Transferred (স্থানান্তরিত)</option>
                            <option value="Inactive">Inactive (নিষ্ক্রিয়)</option>
                          </select>
                        ) : (
                          <span className="text-[12px] text-[#7A8E84]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Promotion Batch History */}
      <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <div className="flex items-center gap-2 border-b border-[#E6EEE9] bg-[#F6FAF7] px-4 py-3 text-[13px] font-bold text-[#064526] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#8DF0B8]">
          <History className="h-4 w-4" />
          পূর্ববর্তী প্রমোশন ব্যাচ ইতিহাস ({toBengaliDigits(promotionBatches.length)})
        </div>
        {promotionBatches.length === 0 ? (
          <div className="p-8 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
            এখনো কোনো প্রমোশন ব্যাচ চালানো হয়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#FCFDFC] text-[#52645C] dark:border-[#233D30] dark:bg-[#13251D] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">তারিখ</th>
                  <th className="px-3 py-2.5 font-semibold">পরিবর্তন</th>
                  <th className="px-3 py-2.5 text-center font-semibold">উন্নীত</th>
                  <th className="px-3 py-2.5 text-center font-semibold">একই শ্রেণি</th>
                  <th className="px-3 py-2.5 text-center font-semibold">বাদ</th>
                  <th className="px-4 py-2.5 font-semibold">সম্পাদনকারী</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {promotionBatches.map((b) => (
                  <tr key={b.id}>
                    <td className="tabular-nums px-4 py-2.5 font-semibold">{b.executedAt}</td>
                    <td className="px-3 py-2.5 font-semibold text-[#064526] dark:text-[#8DF0B8]">
                      {b.sourceClass} ({b.sourceYear}) → {b.targetClass} ({b.targetYear})
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#066B38] dark:text-[#6EE0A0]">
                      {toBengaliDigits(b.promotedCount)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#9A630A]">
                      {toBengaliDigits(b.retainedCount)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-center font-bold text-[#B42318] dark:text-[#FCA5A5]">
                      {toBengaliDigits(b.excludedCount)}
                    </td>
                    <td className="px-4 py-2.5 text-[#52645C] dark:text-[#9CB4A7]">{b.executedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Preview & Confirm Modal */}
      <ModalShell
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="প্রমোশন চূড়ান্ত নিশ্চিতকরণ"
        subtitle={`${effectiveSourceClass} (${sourceYear}) → ${effectiveTargetClass} (${targetYear})`}
        maxWidth="max-w-[540px]"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-[#EDF8F1] p-3 dark:bg-[#163626]">
              <p className="text-[11px] font-bold text-[#066B38] dark:text-[#6EE0A0]">উন্নীত</p>
              <p className="tabular-nums font-display text-[22px] font-extrabold text-[#064526] dark:text-[#8DF0B8]">
                {toBengaliDigits(preview.promoteList.length)}
              </p>
            </div>
            <div className="rounded-xl bg-[#FFFBEB] p-3 dark:bg-[#33240B]">
              <p className="text-[11px] font-bold text-[#92400E] dark:text-[#FCD34D]">একই শ্রেণি</p>
              <p className="tabular-nums font-display text-[22px] font-extrabold text-[#9A630A]">
                {toBengaliDigits(preview.retainList.length)}
              </p>
            </div>
            <div className="rounded-xl bg-[#FEF3F2] p-3 dark:bg-[#3A1614]">
              <p className="text-[11px] font-bold text-[#B42318] dark:text-[#FCA5A5]">বাদ</p>
              <p className="tabular-nums font-display text-[22px] font-extrabold text-[#B42318] dark:text-[#FCA5A5]">
                {toBengaliDigits(preview.excludeList.length)}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
              প্রশাসনিক মন্তব্য (ঐচ্ছিক)
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="বার্ষিক পরীক্ষার ফলাফল অনুযায়ী প্রমোশন"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[13.5px] dark:border-[#2A493A]"
            />
          </div>

          <p className="rounded-xl bg-[#F4FAF6] p-3 text-[12px] text-[#3B5146] dark:bg-[#162920] dark:text-[#B9CEC2]">
            নিশ্চিত করলে পূর্ববর্তী শিক্ষাবর্ষের ({sourceYear}) সকল রেকর্ড অক্ষত রেখে শিক্ষার্থীদের প্রোফাইলে নতুন শিক্ষাবর্ষ ({targetYear}) ও নতুন রোল/শাখা আপডেট হবে।
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handleExecutePromotion}
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#095530]"
            >
              নিশ্চিত করে প্রমোশন সম্পন্ন করুন
            </button>
          </div>
        </div>
      </ModalShell>
      </div>
      )}
    </div>
  );
}
