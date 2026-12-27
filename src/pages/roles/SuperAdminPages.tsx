import {
  CheckCircle2,
  Eye,
  KeyRound,
  Loader2,
  Lock,
  Search,
  Unlock,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ManualPasswordResetModal,
  type ManualSecurityTarget,
} from '../../components/portal/ManualUserSecurityModal';
import {
  AuditLogPanel,
  ModalShell,
  NoticeBoardPanel,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type { InstitutionRecord, InstitutionStatus, PlatformUser } from '../../data/portalTypes';
import { getRoleConfig } from '../../data/rolesConfig';
import {
  approveInstitutionRequest,
  createAdminUserAccount,
  rejectInstitutionRequest,
} from '../../services/authApi';
import {
  rejectPendingInstitution,
  subscribeInstitutions,
  updateApprovedInstitutionStatus,
  type InstitutionBucketSnapshot,
} from '../../services/institutionService';
import {
  subscribeAllPlatformUsers,
  updatePlatformUserStatusInRtdb,
} from '../../services/schoolService';
import { toBengaliDigits } from '../../utils/academic';

export function SuperAdminOverviewPage() {
  const { auditLogs, notices } = usePortal();
  const [rtdbBuckets, setRtdbBuckets] = useState<InstitutionBucketSnapshot>({
    pending: [],
    approved: [],
    rejected: [],
  });

  useEffect(() => {
    const unsub = subscribeInstitutions(
      (snapshot) => setRtdbBuckets(snapshot),
      () => {}
    );
    return unsub;
  }, []);

  const institutions = useMemo(
    () => [...rtdbBuckets.pending, ...rtdbBuckets.approved, ...rtdbBuckets.rejected],
    [rtdbBuckets]
  );

  const approved = institutions.filter((i) => i.status === 'Approved').length;
  const pending = institutions.filter((i) => i.status === 'Pending').length;
  const rejected = institutions.filter((i) => i.status === 'Rejected').length;
  const suspended = institutions.filter((i) => i.status === 'Suspended').length;
  const totalStudents = institutions.reduce((sum, i) => sum + i.studentCount, 0);
  const totalTeachers = institutions.reduce((sum, i) => sum + i.teacherCount, 0);

  const statusBars = [
    { label: 'অনুমোদিত', count: approved },
    { label: 'অপেক্ষমাণ', count: pending },
    { label: 'স্থগিত', count: suspended },
    { label: 'প্রত্যাখ্যাত', count: rejected },
  ];
  const maxBar = Math.max(...statusBars.map((b) => b.count), 1);

  return (
    <div>
      <PageHeader
        title="এডমিন ড্যাশবোর্ড (সারসংক্ষেপ)"
        subtitle="পুরো প্ল্যাটফর্মের নিবন্ধিত প্রতিষ্ঠান, ব্যবহারকারী, সাম্প্রতিক কার্যক্রম ও গুরুত্বপূর্ণ আপডেট এক নজরে।"
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="মোট নিবন্ধিত প্রতিষ্ঠান" value={toBengaliDigits(institutions.length)} note="সকল বিভাগ" />
        <StatCard label="মোট অনুমোদিত প্রতিষ্ঠান" value={toBengaliDigits(approved)} note="সক্রিয় অ্যাক্সেস" tone="green" />
        <StatCard label="অনুমোদনের অপেক্ষায়" value={toBengaliDigits(pending)} note="যাচাই বাকি" tone="amber" />
        <StatCard label="প্রত্যাখ্যাত প্রতিষ্ঠান" value={toBengaliDigits(rejected)} note="সংশোধনযোগ্য" tone="red" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="মোট শিক্ষার্থী" value={toBengaliDigits(totalStudents.toLocaleString('en-US'))} note="নিবন্ধিত প্রতিষ্ঠানে" />
        <StatCard label="মোট শিক্ষক" value={toBengaliDigits(totalTeachers)} note="সক্রিয় শিক্ষক তালিকা" />
        <StatCard label="স্থগিত প্রতিষ্ঠান" value={toBengaliDigits(suspended)} note="পুনর্বিবেচনাযোগ্য" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Live registration status breakdown chart */}
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                প্রতিষ্ঠান অবস্থাভিত্তিক পরিসংখ্যান
              </h2>
              <p className="text-[12.5px] text-[#5B6C64] dark:text-[#9CB4A7]">ডাটাবেসে থাকা প্রতিষ্ঠানের বাস্তব চিত্র</p>
            </div>
          </div>

          {institutions.length === 0 ? (
            <p className="py-12 text-center text-[13.5px] text-[#64756D] dark:text-[#9CB4A7]">
              এখনো কোনো প্রতিষ্ঠান নিবন্ধিত হয়নি।
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-4 items-end gap-3 pt-4" style={{ height: 190 }}>
              {statusBars.map((bar) => {
                const pct = Math.round((bar.count / maxBar) * 100);
                return (
                  <div key={bar.label} className="flex h-full flex-col items-center justify-end gap-2">
                    <span className="tabular-nums text-[12px] font-bold text-[#064526] dark:text-[#8DF0B8]">
                      {toBengaliDigits(bar.count)}
                    </span>
                    <div
                      className="w-full max-w-[56px] rounded-t-lg bg-[#064526]/85 transition-all hover:bg-[#0B6B3A]"
                      style={{ height: `${bar.count > 0 ? Math.max(12, pct * 0.78) : 4}%` }}
                    />
                    <span className="text-[12px] font-medium text-[#52645C] dark:text-[#9CB4A7]">{bar.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent admin activity */}
        <div className="rounded-[18px] border border-[#DCE5DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]">
          <h2 className="font-display text-[19px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
            সাম্প্রতিক অ্যাডমিন কার্যক্রম
          </h2>
          <div className="mt-4 divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{log.action}</p>
                  <span className="shrink-0 text-[11px] text-[#6E8077] dark:text-[#8FA89B]">{log.timestamp}</span>
                </div>
                <p className="mt-0.5 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">{log.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent registrations */}
        <div className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
            <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              সাম্প্রতিক প্রতিষ্ঠান রেজিস্ট্রেশন
            </h2>
          </div>
          <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {institutions.slice(0, 5).map((inst) => (
              <div key={inst.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{inst.name}</p>
                  <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    {inst.division} বিভাগ · EIIN {toBengaliDigits(inst.eiin)} · {inst.registeredAt}
                  </p>
                </div>
                <StatusBadge status={inst.status} />
              </div>
            ))}
          </div>
        </div>

        {/* Latest notices */}
        <div className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
          <div className="border-b border-[#E6EEE9] px-5 py-4 dark:border-[#233D30]">
            <h2 className="font-display text-[18px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
              সর্বশেষ গুরুত্বপূর্ণ নোটিশ ও আপডেট
            </h2>
          </div>
          <div className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {notices.slice(0, 4).map((notice) => (
              <div key={notice.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">{notice.category}</span>
                  <span className="text-[11px] text-[#6E8077] dark:text-[#8FA89B]">{notice.publishedAt}</span>
                </div>
                <p className="mt-1 text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{notice.title}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SuperAdminInstitutionsPage() {
  const { isAuthenticated, firebaseUser } = useAuth();
  const { updateInstitutionStatus, updateInstitutionDetails } = usePortal();
  const [rtdbBuckets, setRtdbBuckets] = useState<InstitutionBucketSnapshot>({
    pending: [],
    approved: [],
    rejected: [],
  });
  const [rtdbError, setRtdbError] = useState('');
  const [filterStatus, setFilterStatus] = useState<'All' | InstitutionStatus>('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<InstitutionRecord | null>(null);
  const [approveTarget, setApproveTarget] = useState<InstitutionRecord | null>(null);
  const [approveNeedsPassword, setApproveNeedsPassword] = useState(false);
  const [approveFallbackPassword, setApproveFallbackPassword] = useState('');
  const [approveFallbackConfirm, setApproveFallbackConfirm] = useState('');
  const [approveError, setApproveError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<InstitutionRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [infoTarget, setInfoTarget] = useState<InstitutionRecord | null>(null);
  const [infoNote, setInfoNote] = useState('');
  const [editTarget, setEditTarget] = useState<InstitutionRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const unsub = subscribeInstitutions(
      (snapshot) => {
        setRtdbBuckets(snapshot);
        setRtdbError('');
      },
      (msg) => {
        if (isAuthenticated) {
          setRtdbError(msg);
        }
      }
    );
    return unsub;
  }, [isAuthenticated]);

  const firebaseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of [
      ...rtdbBuckets.pending,
      ...rtdbBuckets.approved,
      ...rtdbBuckets.rejected,
    ]) {
      ids.add(item.id);
    }
    return ids;
  }, [rtdbBuckets]);

  const institutions = useMemo(
    () => [...rtdbBuckets.pending, ...rtdbBuckets.approved, ...rtdbBuckets.rejected],
    [rtdbBuckets]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3600);
  };

  const filtered = institutions.filter((inst) => {
    if (filterStatus !== 'All' && inst.status !== filterStatus) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        inst.name.toLowerCase().includes(q) ||
        inst.eiin.includes(q) ||
        inst.institutionId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const closeApproveModal = () => {
    setApproveTarget(null);
    setApproveNeedsPassword(false);
    setApproveFallbackPassword('');
    setApproveFallbackConfirm('');
    setApproveError('');
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget || !firebaseUser) return;
    setApproveError('');

    let fallbackCreds: { password: string; confirmPassword: string } | undefined;
    if (approveNeedsPassword) {
      if (
        approveFallbackPassword.length < 8 ||
        !/[A-Za-z]/.test(approveFallbackPassword) ||
        !/\d/.test(approveFallbackPassword)
      ) {
        setApproveError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের এবং অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।');
        return;
      }
      if (approveFallbackPassword !== approveFallbackConfirm) {
        setApproveError('পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
        return;
      }
      fallbackCreds = {
        password: approveFallbackPassword,
        confirmPassword: approveFallbackConfirm,
      };
    }

    setActionBusy(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const result = await approveInstitutionRequest(idToken, approveTarget.id, fallbackCreds);
      if (!result.ok) {
        if (result.code === 'NEEDS_PASSWORD') {
          setApproveNeedsPassword(true);
        }
        setApproveError(result.message);
        return;
      }
      showToast(result.message);
      closeApproveModal();
    } catch (err) {
      setApproveError(
        err instanceof Error
          ? err.message
          : 'অনুমোদন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="প্রতিষ্ঠান অনুমোদন ও কন্ট্রোল"
        subtitle="নতুন স্কুল, কলেজ ও মাদ্রাসার আবেদন যাচাই, ডকুমেন্ট পর্যালোচনা, অনুমোদন, প্রত্যাখ্যান ও স্থগিতকরণ।"
      />

      {rtdbError && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {rtdbError}
        </div>
      )}

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Status category tabs */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[#DCE5DF] bg-white p-1 dark:border-[#233D30] dark:bg-[#112019]">
          {(['All', 'Pending', 'Approved', 'Rejected', 'Suspended'] as const).map((st) => {
            const labels: Record<string, string> = {
              All: 'সকল',
              Pending: 'Pending',
              Approved: 'Approved',
              Rejected: 'Rejected',
              Suspended: 'Suspended',
            };
            const active = filterStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                  active ? 'bg-[#064526] text-white' : 'text-[#4E6057] hover:bg-[#F2F8F4] dark:text-[#B9CEC2] dark:hover:bg-[#1C382B]'
                }`}
              >
                {labels[st]}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[230px] flex-1 sm:max-w-[300px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7D74] dark:text-[#8FA89B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, EIIN বা ID খুঁজুন..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2 pl-10 pr-3.5 text-[13.5px] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <table className="w-full min-w-[880px] text-left text-[13.5px]">
          <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <tr>
              <th className="px-4 py-3 font-semibold">Institution ID</th>
              <th className="px-4 py-3 font-semibold">প্রতিষ্ঠানের নাম ও ধরন</th>
              <th className="px-4 py-3 font-semibold">প্রধান ও যোগাযোগ</th>
              <th className="px-4 py-3 font-semibold">রেজিস্ট্রেশন</th>
              <th className="px-4 py-3 font-semibold">অবস্থা</th>
              <th className="px-4 py-3 text-right font-semibold">পদক্ষেপ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[13.5px] text-[#64756D] dark:text-[#9CB4A7]">
                  এই মুহূর্তে কোনো প্রতিষ্ঠান তালিকাভুক্ত নেই।
                </td>
              </tr>
            )}
            {filtered.map((inst) => (
              <tr key={inst.id} className="hover:bg-[#F8FBF9] dark:hover:bg-[#1A3327]">
                <td className="whitespace-nowrap px-4 py-3 font-latin text-[12.5px] font-semibold text-[#064526] dark:text-[#8DF0B8]">
                  {inst.institutionId}
                </td>
                <td className="px-4 py-3">
                  <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{inst.name}</p>
                  <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                    {inst.type} · EIIN {toBengaliDigits(inst.eiin)} · {inst.division}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">{inst.principalName}</p>
                  <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">{inst.principalPhone}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                  {inst.registeredAt}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={inst.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelected(inst)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold text-[#1B2B25] hover:bg-[#F2F8F4] dark:border-[#233D30] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      বিস্তারিত
                    </button>
                    {inst.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (firebaseIds.has(inst.id)) {
                              setApproveTarget(inst);
                              setApproveNeedsPassword(inst.hasRegistrationPassword === false);
                              setApproveFallbackPassword('');
                              setApproveFallbackConfirm('');
                              setApproveError('');
                            } else {
                              updateInstitutionStatus(inst.id, 'Approved');
                              showToast(`${inst.name} অনুমোদিত হয়েছে।`);
                            }
                          }}
                          className="cursor-pointer rounded-lg bg-[#064526] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#095530]"
                        >
                          অনুমোদন
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(inst);
                            setRejectReason('');
                          }}
                          className="cursor-pointer rounded-lg border border-[#FECACA] px-2.5 py-1 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                        >
                          প্রত্যাখ্যান
                        </button>
                      </>
                    )}
                    {inst.status === 'Approved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (firebaseIds.has(inst.id)) {
                            try {
                              await updateApprovedInstitutionStatus(inst.id, 'Suspended');
                              showToast(`${inst.name} স্থগিত করা হয়েছে।`);
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'স্থগিত করা যায়নি।'
                              );
                            }
                          } else {
                            updateInstitutionStatus(inst.id, 'Suspended');
                            showToast(`${inst.name} স্থগিত করা হয়েছে।`);
                          }
                        }}
                        className="cursor-pointer rounded-lg border border-[#FDE68A] px-2.5 py-1 text-[12px] font-semibold text-[#9A630A] hover:bg-[#FFFBEB] dark:border-[#78531A] dark:hover:bg-[#3D2B0D]"
                      >
                        Suspend
                      </button>
                    )}
                    {(inst.status === 'Suspended' || inst.status === 'Rejected') && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (firebaseIds.has(inst.id) && inst.status === 'Suspended') {
                            try {
                              await updateApprovedInstitutionStatus(inst.id, 'Approved');
                              showToast(`${inst.name} পুনরায় চালু হয়েছে।`);
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'পুনরায় চালু করা যায়নি।'
                              );
                            }
                          } else if (!firebaseIds.has(inst.id)) {
                            updateInstitutionStatus(inst.id, 'Approved');
                            showToast(`${inst.name} পুনরায় চালু হয়েছে।`);
                          }
                        }}
                        className="cursor-pointer rounded-lg bg-[#0B6B3A] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#064526]"
                      >
                        চালু করুন
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      <ModalShell
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={selected ? `${selected.institutionId} · EIIN ${toBengaliDigits(selected.eiin)}` : undefined}
      >
        {selected && (
          <div className="space-y-4 text-[13.5px]">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F5FAF7] p-4 dark:bg-[#162920]">
              <div><p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">ধরন</p><p className="font-bold">{selected.type}</p></div>
              <div><p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">অবস্থা</p><StatusBadge status={selected.status} /></div>
              <div><p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">প্রধান</p><p className="font-bold">{selected.principalName}</p></div>
              <div><p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">ফোন</p><p className="font-semibold">{selected.principalPhone}</p></div>
              <div className="col-span-2"><p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">ঠিকানা</p><p className="font-medium">{selected.address}</p></div>
              <div className="col-span-2"><p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">ইমেইল</p><p className="font-latin font-medium">{selected.email}</p></div>
            </div>

            <div>
              <p className="mb-2 font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">জমা দেওয়া ডকুমেন্টসমূহ</p>
              <div className="flex flex-wrap gap-2">
                {selected.documents.map((doc) => (
                  <span key={doc} className="rounded-lg border border-[#DCE5DF] bg-[#FCFDFC] px-3 py-1.5 text-[12.5px] font-medium text-[#064526] dark:border-[#233D30] dark:bg-[#13251D] dark:text-[#8DF0B8]">
                    {doc}
                  </span>
                ))}
              </div>
            </div>

            {selected.rejectionReason && (
              <p className="rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
                মন্তব্য / কারণ: {selected.rejectionReason}
              </p>
            )}
            {selected.infoRequestNote && (
              <p className="rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-[13px] text-[#9A630A] dark:bg-[#33240B]">
                অতিরিক্ত তথ্যের অনুরোধ: {selected.infoRequestNote}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditTarget(selected);
                  setEditName(selected.name);
                  setEditAddress(selected.address);
                  setSelected(null);
                }}
                className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold hover:bg-[#F2F8F4] dark:border-[#233D30] dark:hover:bg-[#1C382B]"
              >
                তথ্য এডিট করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  setInfoTarget(selected);
                  setInfoNote('');
                  setSelected(null);
                }}
                className="cursor-pointer rounded-xl border border-[#FDE68A] px-4 py-2 text-[13px] font-semibold text-[#9A630A] hover:bg-[#FFFBEB] dark:border-[#78531A] dark:hover:bg-[#3D2B0D]"
              >
                অতিরিক্ত তথ্য চান
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Approve Institution & Create Principal Account */}
      <ModalShell
        open={Boolean(approveTarget)}
        onClose={closeApproveModal}
        title="প্রতিষ্ঠান অনুমোদন করুন"
        subtitle={approveTarget ? `${approveTarget.name} · ${approveTarget.email}` : undefined}
      >
        <div className="space-y-4">
          <p className="text-[13.5px] leading-relaxed text-[#4E6057] dark:text-[#B3C8BC]">
            অনুমোদন নিশ্চিত করলে প্রতিষ্ঠানটি অনুমোদিত তালিকায় স্থানান্তর হবে এবং{' '}
            <strong className="font-latin text-[#0E1B2A] dark:text-[#EAF4EE]">{approveTarget?.email}</strong> ইমেইলের
            জন্য অধ্যক্ষের অ্যাকাউন্ট তৈরি ও সক্রিয় করা হবে।
            {!approveNeedsPassword && (
              <> নিবন্ধনের সময় নির্ধারিত পাসওয়ার্ড দিয়েই অধ্যক্ষ সরাসরি লগইন করতে পারবেন।</>
            )}
          </p>

          {approveNeedsPassword && (
            <div className="space-y-3 rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] p-4 dark:border-[#233D30] dark:bg-[#162A21]">
              <p className="text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                অধ্যক্ষের জন্য পাসওয়ার্ড নির্ধারণ করুন (পুরোনো আবেদন)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[12px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                    নতুন পাসওয়ার্ড *
                  </label>
                  <input
                    type="password"
                    value={approveFallbackPassword}
                    onChange={(e) => setApproveFallbackPassword(e.target.value)}
                    placeholder="কমপক্ষে ৮ অক্ষর"
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">
                    পাসওয়ার্ড নিশ্চিত করুন *
                  </label>
                  <input
                    type="password"
                    value={approveFallbackConfirm}
                    onChange={(e) => setApproveFallbackConfirm(e.target.value)}
                    placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                    className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] text-[#0E1B2A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
                  />
                </div>
              </div>
            </div>
          )}

          {approveError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3.5 py-2 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5]">
              {approveError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={actionBusy}
              onClick={closeApproveModal}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmApprove}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] disabled:opacity-70"
            >
              {actionBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  অনুমোদন ও অ্যাকাউন্ট তৈরি হচ্ছে...
                </>
              ) : (
                'অনুমোদন ও অ্যাকাউন্ট তৈরি করুন'
              )}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Reject Reason Modal */}
      <ModalShell
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="আবেদন প্রত্যাখ্যান করুন"
        subtitle={rejectTarget?.name}
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="প্রত্যাখ্যানের স্পষ্ট কারণ লিখুন..."
            className="w-full rounded-xl border border-[#D4DFD8] p-3 text-[14px] outline-none focus:border-[#B42318] dark:border-[#2A493A]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setRejectTarget(null)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={async () => {
                if (!rejectTarget) return;
                if (firebaseIds.has(rejectTarget.id) && rejectTarget.status === 'Pending') {
                  setActionBusy(true);
                  try {
                    const reasonText = rejectReason || 'তথ্য অসম্পূর্ণ।';
                    if (firebaseUser) {
                      const idToken = await firebaseUser.getIdToken();
                      const res = await rejectInstitutionRequest(
                        idToken,
                        rejectTarget.id,
                        reasonText
                      );
                      if (!res.ok) {
                        showToast(res.message);
                        return;
                      }
                      showToast(res.message);
                    } else {
                      await rejectPendingInstitution(rejectTarget.id, reasonText);
                      showToast(`${rejectTarget.name} প্রত্যাখ্যাত হয়েছে এবং আর্কাইভে সরানো হয়েছে।`);
                    }
                    setRejectTarget(null);
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'প্রত্যাখ্যান করা যায়নি।');
                  } finally {
                    setActionBusy(false);
                  }
                } else {
                  updateInstitutionStatus(rejectTarget.id, 'Rejected', {
                    rejectionReason: rejectReason || 'তথ্য অসম্পূর্ণ।',
                  });
                  showToast(`${rejectTarget.name} প্রত্যাখ্যাত হয়েছে।`);
                  setRejectTarget(null);
                }
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-70"
            >
              {actionBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  সংরক্ষণ হচ্ছে...
                </>
              ) : (
                'প্রত্যাখ্যান নিশ্চিত করুন'
              )}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Request Extra Info Modal */}
      <ModalShell
        open={Boolean(infoTarget)}
        onClose={() => setInfoTarget(null)}
        title="অতিরিক্ত তথ্য বা ডকুমেন্টের অনুরোধ"
        subtitle={infoTarget?.name}
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={infoNote}
            onChange={(e) => setInfoNote(e.target.value)}
            placeholder="কোন তথ্য বা ডকুমেন্ট প্রয়োজন তা লিখুন..."
            className="w-full rounded-xl border border-[#D4DFD8] p-3 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setInfoTarget(null)} className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]">বাতিল</button>
            <button
              type="button"
              onClick={() => {
                if (!infoTarget) return;
                updateInstitutionStatus(infoTarget.id, infoTarget.status, {
                  infoRequestNote: infoNote || 'হালনাগাদ EIIN কপি সংযুক্ত করুন।',
                });
                showToast('অতিরিক্ত তথ্যের অনুরোধ পাঠানো হয়েছে।');
                setInfoTarget(null);
              }}
              className="cursor-pointer rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white"
            >
              অনুরোধ পাঠান
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Edit Approved Details Modal */}
      <ModalShell
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="প্রতিষ্ঠানের তথ্য সম্পাদনা"
      >
        <div className="space-y-3">
          <div>
            <label className="text-[13px] font-semibold">প্রতিষ্ঠানের নাম</label>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div>
            <label className="text-[13px] font-semibold">ঠিকানা</label>
            <input
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTarget(null)} className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]">বাতিল</button>
            <button
              type="button"
              onClick={() => {
                if (!editTarget) return;
                updateInstitutionDetails(editTarget.id, { name: editName, address: editAddress });
                showToast('তথ্য হালনাগাদ করা হয়েছে।');
                setEditTarget(null);
              }}
              className="cursor-pointer rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white"
            >
              সংরক্ষণ করুন
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}

export function SuperAdminUsersPage() {
  const { isAuthenticated, firebaseUser } = useAuth();
  const [rtdbUsers, setRtdbUsers] = useState<PlatformUser[]>([]);
  const [rtdbLoading, setRtdbLoading] = useState(false);
  const [rtdbError, setRtdbError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [resetTarget, setResetTarget] = useState<ManualSecurityTarget | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [inviteRole, setInviteRole] = useState<
    'super_admin' | 'principal' | 'teacher' | 'student' | 'guardian'
  >('super_admin');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) {
      setRtdbUsers([]);
      setRtdbError('');
      setRtdbLoading(false);
      return;
    }
    setRtdbLoading(true);
    setRtdbError('');
    const unsub = subscribeAllPlatformUsers(
      (list) => {
        setRtdbUsers(list);
        setRtdbLoading(false);
      },
      (msg) => {
        setRtdbError(msg);
        setRtdbLoading(false);
      }
    );
    return unsub;
  }, [isAuthenticated]);

  const users = rtdbUsers;

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4200);
  };

  const handleStatusChange = async (user: PlatformUser, next: PlatformUser['status']) => {
    setRtdbError('');
    setBusyId(user.id);
    try {
      await updatePlatformUserStatusInRtdb(user.id, next);
      notify(
        next === 'Blocked'
          ? `${user.name} সাময়িকভাবে ব্লক করা হয়েছে।`
          : `${user.name} এখন ${next === 'Active' ? 'সক্রিয়' : 'লকড'}।`
      );
    } catch (err) {
      setRtdbError(err instanceof Error ? err.message : 'স্ট্যাটাস আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleInviteSubmit = async () => {
    if (!firebaseUser) return;
    setInviteError('');
    if (!inviteName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      setInviteError('সঠিক নাম ও ইমেইল ঠিকানা দিন।');
      return;
    }
    if (invitePassword.length < 8 || !/[A-Za-z]/.test(invitePassword) || !/[0-9]/.test(invitePassword)) {
      setInviteError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং ইংরেজি অক্ষর ও সংখ্যা থাকতে হবে।');
      return;
    }
    if (invitePassword !== inviteConfirmPassword) {
      setInviteError('পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      return;
    }
    setInviteBusy(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const result = await createAdminUserAccount(idToken, {
        name: inviteName.trim(),
        email: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
        password: invitePassword,
        confirmPassword: inviteConfirmPassword,
      });
      if (!result.ok) {
        setInviteError(result.message);
        return;
      }
      notify(result.message);
      setInviteOpen(false);
      setInviteName('');
      setInviteEmail('');
      setInvitePassword('');
      setInviteConfirmPassword('');
      setInviteRole('super_admin');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'ব্যবহারকারী তৈরি করা যায়নি।');
    } finally {
      setInviteBusy(false);
    }
  };

  const filtered = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        u.institution.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div>
      <PageHeader
        title="ইউজার ও পাসওয়ার্ড কন্ট্রোল"
        subtitle="সকল ব্যবহারকারীর Role, অ্যাকাউন্ট স্ট্যাটাস, নতুন অ্যাকাউন্ট তৈরি ও নিরাপত্তা নিয়ন্ত্রণ।"
        action={
          <button
            type="button"
            onClick={() => {
              setInviteError('');
              setInviteOpen(true);
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
          >
            <KeyRound className="h-4 w-4" />
            নতুন ব্যবহারকারী তৈরি করুন
          </button>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {rtdbError && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
        >
          {rtdbError}
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7D74] dark:text-[#8FA89B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, ইমেইল, প্রতিষ্ঠান বা User ID..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2.5 pl-10 pr-3.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
        >
          <option value="all">সকল Role</option>
          <option value="super-admin">সুপার এডমিন</option>
          <option value="principal">অধ্যক্ষ</option>
          <option value="teacher">শিক্ষক</option>
          <option value="student">শিক্ষার্থী</option>
          <option value="guardian">অভিভাবক</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <table className="w-full min-w-[900px] text-left text-[13.5px]">
          <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <tr>
              <th className="px-4 py-3 font-semibold">ব্যবহারকারী</th>
              <th className="px-4 py-3 font-semibold">প্রতিষ্ঠান</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">শেষ লগইন ও চেষ্টা</th>
              <th className="px-4 py-3 font-semibold">অবস্থা</th>
              <th className="px-4 py-3 text-right font-semibold">নিরাপত্তা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {rtdbLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[#5B6C64] dark:text-[#9CB4A7]">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0B6B3A] dark:text-[#6EE0A0]" />
                    ডাটাবেস থেকে ব্যবহারকারী তালিকা লোড হচ্ছে...
                  </span>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  কোনো ব্যবহারকারী পাওয়া যায়নি।
                </td>
              </tr>
            ) : (
              filtered.map((user) => {
                const isBusy = busyId === user.id;
                return (
                  <tr key={user.id} className="hover:bg-[#F8FBF9] dark:hover:bg-[#1A3327]">
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{user.name}</p>
                      <p className="font-latin text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                        {user.userId} · {user.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#4E6057] dark:text-[#B9CEC2]">{user.institution}</td>
                    <td className="px-4 py-3 font-semibold text-[#064526] dark:text-[#8DF0B8]">
                      {getRoleConfig(user.role)?.label ?? user.role}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">
                      <p>{user.lastLogin}</p>
                      <p className={user.failedAttempts >= 3 ? 'font-bold text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#6E8077] dark:text-[#8FA89B]'}>
                        ব্যর্থ চেষ্টা: {toBengaliDigits(user.failedAttempts)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={user.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setResetTarget({
                              uid: user.id,
                              name: user.name,
                              email: user.email,
                              roleLabel: getRoleConfig(user.role)?.label ?? user.role,
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold hover:bg-[#F2F8F4] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#233D30] dark:hover:bg-[#1C382B]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          পাসওয়ার্ড রিসেট
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleStatusChange(user, user.status === 'Active' ? 'Locked' : 'Active')
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] px-2.5 py-1 text-[12px] font-semibold hover:bg-[#F2F8F4] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#233D30] dark:hover:bg-[#1C382B]"
                        >
                          {user.status === 'Active' ? (
                            <><Lock className="h-3.5 w-3.5" />লক</>
                          ) : (
                            <><Unlock className="h-3.5 w-3.5" />আনলক</>
                          )}
                        </button>
                        {user.status !== 'Blocked' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(user, 'Blocked')}
                            className="cursor-pointer rounded-lg border border-[#FECACA] px-2.5 py-1 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                          >
                            Block
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ManualPasswordResetModal
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(msg) => notify(msg)}
      />

      <ModalShell
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="নতুন ব্যবহারকারী তৈরি করুন"
        subtitle="সরাসরি ইমেইল ও পাসওয়ার্ড নির্ধারণ করে অ্যাকাউন্টটি সক্রিয় করুন।"
      >
        <div className="space-y-4">
          <div>
            <label className="text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">পূর্ণ নাম *</label>
            <input
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="ব্যবহারকারীর পূর্ণ নাম"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            />
          </div>
          <div>
            <label className="text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">ইমেইল ঠিকানা *</label>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="name@institution.edu.bd"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 font-latin text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">পাসওয়ার্ড *</label>
              <input
                type="password"
                value={invitePassword}
                onChange={(e) => setInvitePassword(e.target.value)}
                placeholder="কমপক্ষে ৮ অক্ষর (অক্ষর + সংখ্যা)"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">পাসওয়ার্ড নিশ্চিত করুন *</label>
              <input
                type="password"
                value={inviteConfirmPassword}
                onChange={(e) => setInviteConfirmPassword(e.target.value)}
                placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
              />
            </div>
          </div>
          <div>
            <label className="text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]">ভূমিকা (Role) *</label>
            <select
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(
                  e.target.value as
                    | 'super_admin'
                    | 'principal'
                    | 'teacher'
                    | 'student'
                    | 'guardian'
                )
              }
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2 text-[14px] font-semibold text-[#0E1B2A] outline-none focus:border-[#0B6B3A] dark:border-[#274637] dark:bg-[#0E1B15] dark:text-[#EAF4EE]"
            >
              <option value="super_admin">সুপার এডমিন (super_admin)</option>
              <option value="principal">অধ্যক্ষ (principal)</option>
              <option value="teacher">শিক্ষক (teacher)</option>
              <option value="student">শিক্ষার্থী (student)</option>
              <option value="guardian">অভিভাবক (guardian)</option>
            </select>
          </div>
          {inviteError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3.5 py-2 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1918] dark:text-[#FCA5A5]">
              {inviteError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={inviteBusy}
              onClick={() => setInviteOpen(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold text-[#1B2B25] dark:border-[#284839] dark:text-[#DCEBE2]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={inviteBusy}
              onClick={() => void handleInviteSubmit()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] disabled:opacity-70 dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              {inviteBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  তৈরি হচ্ছে...
                </>
              ) : (
                'অ্যাকাউন্ট তৈরি করুন'
              )}
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}

export function SuperAdminNoticesPage() {
  return (
    <NoticeBoardPanel
      title="সেন্ট্রাল নোটিশ বোর্ড"
      subtitle="সকল প্রতিষ্ঠান অথবা নির্দিষ্ট প্রতিষ্ঠানের জন্য কেন্দ্রীয় নোটিশ প্রকাশ, সংযুক্তি ও সময়সূচি পরিচালনা।"
      scope="platform"
      canManage
      authorName="একাডেমিয়া কেন্দ্রীয় প্রশাসন"
    />
  );
}

export function SuperAdminAuditLogsPage() {
  return (
    <AuditLogPanel
      title="অডিট ও নিরাপত্তা লগ"
      subtitle="সকল অ্যাডমিন কার্যক্রম, প্রতিষ্ঠান অনুমোদন, পাসওয়ার্ড রিসেট ও সন্দেহজনক লগইন চেষ্টার রেকর্ড।"
      scope="platform"
    />
  );
}
