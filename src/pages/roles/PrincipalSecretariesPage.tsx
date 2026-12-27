import { onValue, ref } from 'firebase/database';
import {
  Ban,
  CheckCircle2,
  KeyRound,
  Loader2,
  PowerOff,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  ManualPasswordResetModal,
  type ManualSecurityTarget,
} from '../../components/portal/ManualUserSecurityModal';
import { UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import {
  ModalShell,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import type { SecretaryRecord } from '../../data/portalTypes';
import { rtdb } from '../../lib/firebase';
import {
  createSecretaryAccount,
  removeSecretaryAccount,
  updateSecretaryStatus,
} from '../../services/authApi';
import { toBengaliDigits } from '../../utils/academic';
import type { SecretaryStatus } from '../../utils/authRoles';
import {
  isValidImageUrl,
  sanitizeOptionalImageUrl,
} from '../../utils/bangladeshLocations';
import { sanitizeRtdbKey } from '../../utils/rtdbHelpers';

const STATUS_FILTER_OPTIONS: Array<{ value: 'all' | SecretaryStatus; label: string }> = [
  { value: 'all', label: 'সকল অবস্থা' },
  { value: 'Active', label: 'সক্রিয় (Active)' },
  { value: 'Pending', label: 'অপেক্ষমাণ (Pending)' },
  { value: 'Blocked', label: 'ব্লকড (Blocked)' },
  { value: 'Disabled', label: 'নিষ্ক্রিয় (Disabled)' },
  { value: 'Denied', label: 'প্রত্যাখ্যাত (Denied)' },
];

export function PrincipalSecretariesPage() {
  const { firebaseUser, profile } = useAuth();

  const [secretaries, setSecretaries] = useState<SecretaryRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | SecretaryStatus>('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [initialStatus, setInitialStatus] = useState<'Active' | 'Pending'>('Active');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const [resetTarget, setResetTarget] = useState<ManualSecurityTarget | null>(null);
  const [removeTarget, setRemoveTarget] = useState<SecretaryRecord | null>(null);

  const institutionId = profile?.institutionId || '';

  useEffect(() => {
    if (!institutionId || profile?.role !== 'principal') {
      setSecretaries([]);
      setLoadingList(false);
      return;
    }

    const instKey = sanitizeRtdbKey(institutionId);
    const listRef = ref(rtdb, `institutions_data/${instKey}/secretaries`);
    setLoadingList(true);

    const unsub = onValue(
      listRef,
      (snap) => {
        const val = snap.val() as Record<string, Partial<SecretaryRecord>> | null;
        if (!val || typeof val !== 'object') {
          setSecretaries([]);
          setLoadingList(false);
          return;
        }
        const items: SecretaryRecord[] = Object.entries(val)
          .map(([id, s]) => ({
            id,
            uid: s.uid || id,
            name: s.name || s.email || 'সেক্রেটারি',
            email: s.email || '',
            phone: s.phone || '',
            photoUrl: s.photoUrl,
            status: (s.status as SecretaryStatus) || 'Pending',
            institutionId: s.institutionId || institutionId,
            createdByPrincipalUid: s.createdByPrincipalUid || '',
            createdAt: s.createdAt || '',
            updatedAt: s.updatedAt,
          }))
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        setSecretaries(items);
        setLoadingList(false);
      },
      () => {
        setSecretaries([]);
        setLoadingList(false);
      }
    );

    return unsub;
  }, [institutionId, profile?.role]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return secretaries.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
      );
    });
  }, [secretaries, statusFilter, search]);

  // Strict Principal-only guard: Secretary can NEVER access Secretary Management
  if (profile?.role !== 'principal') {
    return <Navigate to="/dashboard/principal/overview" replace />;
  }

  const notify = (msg: string) => {
    setErrorBanner('');
    setToast(msg);
    setTimeout(() => setToast(''), 4200);
  };

  const resetForm = () => {
    setName('');
    setEmail('');
    setPhone('');
    setPhotoUrl('');
    setInitialStatus('Active');
    setPassword('');
    setConfirmPassword('');
    setFormError('');
  };

  const pwRules = {
    len: password.length >= 8,
    alphaNum: /[A-Za-z]/.test(password) && /\d/.test(password),
    match: password.length > 0 && password === confirmPassword,
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!firebaseUser) {
      setFormError('অনুগ্রহ করে পুনরায় অধ্যক্ষ হিসেবে লগইন করুন।');
      return;
    }
    const cleanPhoto = photoUrl.trim();
    if (cleanPhoto && !isValidImageUrl(cleanPhoto)) {
      setFormError('ছবির জন্য বৈধ http:// বা https:// Image URL দিন।');
      return;
    }
    if (!pwRules.len || !pwRules.alphaNum) {
      setFormError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের এবং ইংরেজি অক্ষর ও সংখ্যা থাকতে হবে।');
      return;
    }
    if (!pwRules.match) {
      setFormError('পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      return;
    }

    setCreating(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await createSecretaryAccount(idToken, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        ...(sanitizeOptionalImageUrl(cleanPhoto)
          ? { photoUrl: sanitizeOptionalImageUrl(cleanPhoto) }
          : {}),
        password,
        confirmPassword,
        status: initialStatus,
      });
      if (!res.ok) {
        setFormError(res.message);
        return;
      }
      resetForm();
      setShowCreate(false);
      notify(res.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'সেক্রেটারি অ্যাকাউন্ট তৈরি করা যায়নি।');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (sec: SecretaryRecord, nextStatus: SecretaryStatus) => {
    if (!firebaseUser) return;
    setBusyUid(sec.uid);
    setErrorBanner('');
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await updateSecretaryStatus(idToken, sec.uid, nextStatus);
      if (!res.ok) {
        setErrorBanner(res.message);
        return;
      }
      notify(res.message);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'অবস্থা আপডেট করা যায়নি।');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!firebaseUser || !removeTarget) return;
    setBusyUid(removeTarget.uid);
    setErrorBanner('');
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await removeSecretaryAccount(idToken, removeTarget.uid);
      if (!res.ok) {
        setErrorBanner(res.message);
        return;
      }
      notify(res.message);
      setRemoveTarget(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'সেক্রেটারি অপসারণ করা যায়নি।');
    } finally {
      setBusyUid(null);
    }
  };

  const activeCount = secretaries.filter((s) => s.status === 'Active').length;
  const pendingCount = secretaries.filter((s) => s.status === 'Pending').length;
  const restrictedCount = secretaries.filter((s) =>
    ['Blocked', 'Disabled', 'Denied'].includes(s.status)
  ).length;

  return (
    <div>
      <PageHeader
        title="সেক্রেটারি ম্যানেজমেন্ট"
        subtitle="প্রতিষ্ঠানের দৈনন্দিন প্রশাসনিক কাজের জন্য এক বা একাধিক সেক্রেটারি নিয়োগ ও সম্পূর্ণ অ্যাক্সেস নিয়ন্ত্রণ করুন। শুধুমাত্র অধ্যক্ষ এই পাতা পরিচালনা করতে পারবেন।"
        action={
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowCreate(true);
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530]"
          >
            <UserPlus className="h-4 w-4" />
            নতুন সেক্রেটারি তৈরি করুন
          </button>
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#DCE5DF] bg-[#F4FAF6] px-4 py-3 text-[13px] text-[#1F342A] dark:border-[#233D30] dark:bg-[#162920]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#064526] dark:text-[#8DF0B8]" />
        <p>
          <strong>নিরাপত্তা নীতি:</strong> সেক্রেটারি শুধুমাত্র <strong>Active</strong> অবস্থায় লগইন ও কাজ করতে পারবেন।
          কোনো সেক্রেটারি কখনোই অধ্যক্ষ বা অন্য সেক্রেটারির অ্যাকাউন্ট পরিবর্তন, ব্লক, পাসওয়ার্ড রিসেট বা অপসারণ করতে পারবেন না।
          ব্লক, নিষ্ক্রিয় বা ডিনাই করার সাথে সাথেই তার চলমান সেশন বাতিল হয়ে যাবে।
        </p>
      </div>

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {errorBanner && (
        <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
          {errorBanner}
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="মোট সেক্রেটারি" value={toBengaliDigits(secretaries.length)} />
        <StatCard label="সক্রিয় (Active)" value={toBengaliDigits(activeCount)} tone="green" />
        <StatCard label="অপেক্ষমাণ (Pending)" value={toBengaliDigits(pendingCount)} tone="amber" />
        <StatCard
          label="সীমিত / বাতিল"
          value={toBengaliDigits(restrictedCount)}
          tone={restrictedCount > 0 ? 'red' : 'default'}
        />
      </div>

      <div className="mb-5 flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="নাম, ইমেইল বা মোবাইল নম্বর খুঁজুন..."
          className="min-w-[240px] flex-1 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | SecretaryStatus)}
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
        >
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <table className="w-full min-w-[820px] text-left text-[13.5px]">
          <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <tr>
              <th className="px-4 py-3 font-semibold">সেক্রেটারি</th>
              <th className="px-4 py-3 font-semibold">যোগাযোগ</th>
              <th className="px-4 py-3 font-semibold">অবস্থা</th>
              <th className="px-4 py-3 text-right font-semibold">অ্যাক্সেস নিয়ন্ত্রণ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {loadingList ? (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-[#5B6C64] dark:text-[#9CB4A7]">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    তালিকা লোড হচ্ছে...
                  </span>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-[#5B6C64] dark:text-[#9CB4A7]">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="h-6 w-6 text-[#98AAA0]" />
                    <span className="text-[14px] font-semibold">
                      কোনো সেক্রেটারি অ্যাকাউন্ট পাওয়া যায়নি।
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((sec) => {
                const isBusy = busyUid === sec.uid;
                return (
                  <tr key={sec.uid} className="hover:bg-[#F8FBF9] dark:hover:bg-[#1A3327]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatarPhoto src={sec.photoUrl} name={sec.name} size="sm" />
                        <div>
                          <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{sec.name}</p>
                          <p className="text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">সেক্রেটারি অ্যাকাউন্ট</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-latin text-[12.5px] text-[#4E6057] dark:text-[#B9CEC2]">
                      <p className="font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">{sec.email}</p>
                      <p>{sec.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={sec.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {sec.status !== 'Active' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(sec, 'Active')}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#C9E8D4] bg-[#EDF8F1] px-2.5 py-1 text-[12px] font-semibold text-[#064526] hover:bg-[#DCF1E3] disabled:opacity-60 dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            সক্রিয় করুন
                          </button>
                        )}
                        {sec.status !== 'Blocked' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(sec, 'Blocked')}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-2.5 py-1 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEE4E2] disabled:opacity-60 dark:bg-[#3A1614] dark:text-[#FCA5A5] dark:hover:bg-[#52201C]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            ব্লক
                          </button>
                        )}
                        {sec.status !== 'Disabled' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(sec, 'Disabled')}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-2.5 py-1 text-[12px] font-semibold text-[#B54708] hover:bg-[#FEF0C7] disabled:opacity-60 dark:border-[#78531A] dark:bg-[#33240B] dark:text-[#FCD34D] dark:hover:bg-[#3D2B0D]"
                          >
                            <PowerOff className="h-3.5 w-3.5" />
                            নিষ্ক্রিয়
                          </button>
                        )}
                        {sec.status !== 'Denied' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(sec, 'Denied')}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#4E6057] hover:bg-[#F3F5F4] disabled:opacity-60 dark:border-[#233D30] dark:bg-[#112019] dark:text-[#B9CEC2]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            ডিনাই
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setResetTarget({
                              uid: sec.uid,
                              name: sec.name,
                              email: sec.email,
                              roleLabel: 'সেক্রেটারি',
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#1B2B25] hover:bg-[#F2F8F4] disabled:opacity-60 dark:border-[#233D30] dark:bg-[#112019] dark:text-[#D1E3D8] dark:hover:bg-[#1C382B]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          রিসেট
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setRemoveTarget(sec)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FECDCA] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-60 dark:bg-[#112019] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          অপসারণ
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create Secretary Modal */}
      <ModalShell
        open={showCreate}
        onClose={() => {
          setShowCreate(false);
          resetForm();
        }}
        title="নতুন সেক্রেটারি অ্যাকাউন্ট তৈরি করুন"
        subtitle="সেক্রেটারি প্রতিষ্ঠানের দৈনন্দিন প্রশাসনিক কাজে সহায়তা করবেন, তবে কখনোই অধ্যক্ষকে নিয়ন্ত্রণ করতে পারবেন না।"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold">পূর্ণ নাম *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="সেক্রেটারির পূর্ণ নাম"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold">ইমেইল *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="secretary@institution.edu.bd"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 font-latin text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold">মোবাইল নম্বর *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 font-latin text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold">প্রোফাইল ছবির URL (ঐচ্ছিক)</label>
            <div className="mt-1 flex items-center gap-3">
              <UserAvatarPhoto src={photoUrl} name={name || 'সেক্রেটারি'} size="sm" />
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://example.com/secretary-photo.jpg"
                className="w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 font-latin text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-semibold">প্রাথমিক অবস্থা</label>
            <select
              value={initialStatus}
              onChange={(e) => setInitialStatus(e.target.value as 'Active' | 'Pending')}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] dark:border-[#2A493A] dark:bg-[#112019]"
            >
              <option value="Active">সক্রিয় (Active — সাথে সাথে লগইন করতে পারবেন)</option>
              <option value="Pending">অপেক্ষমাণ (Pending — অধ্যক্ষ সক্রিয় না করা পর্যন্ত লগইন বন্ধ)</option>
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold">পাসওয়ার্ড *</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="কমপক্ষে ৮ অক্ষর"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[13px] font-semibold">পাসওয়ার্ড নিশ্চিত করুন *</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2.5 text-[14px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-[12px]">
            <span className={pwRules.len ? 'font-semibold text-[#064526] dark:text-[#8DF0B8]' : 'text-[#6B7D74] dark:text-[#8FA89B]'}>
              {pwRules.len ? '✓' : '○'} কমপক্ষে ৮ অক্ষর
            </span>
            <span className={pwRules.alphaNum ? 'font-semibold text-[#064526] dark:text-[#8DF0B8]' : 'text-[#6B7D74] dark:text-[#8FA89B]'}>
              {pwRules.alphaNum ? '✓' : '○'} ইংরেজি অক্ষর ও সংখ্যা
            </span>
            <span className={pwRules.match ? 'font-semibold text-[#064526] dark:text-[#8DF0B8]' : 'text-[#6B7D74] dark:text-[#8FA89B]'}>
              {pwRules.match ? '✓' : '○'} দুই পাসওয়ার্ড একই
            </span>
          </div>
          {formError && (
            <p className="rounded-lg bg-[#FEF3F2] px-3.5 py-2 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={creating}
              onClick={() => {
                setShowCreate(false);
                resetForm();
              }}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-semibold text-white disabled:opacity-70"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  তৈরি হচ্ছে...
                </>
              ) : (
                'সেক্রেটারি তৈরি করুন'
              )}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Confirm Permanent Remove Modal */}
      <ModalShell
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="সেক্রেটারি স্থায়ীভাবে অপসারণ করবেন?"
        subtitle="এই কাজটি সম্পন্ন হলে সেক্রেটারির অ্যাক্সেস সাথে সাথে বাতিল হবে এবং অ্যাকাউন্টটি মুছে যাবে।"
      >
        {removeTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-[13.5px] text-[#7A271A] dark:bg-[#3A1614]">
              <p className="font-bold">{removeTarget.name}</p>
              <p className="font-latin text-[12.5px]">{removeTarget.email}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={() => setRemoveTarget(null)}
                className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold dark:border-[#233D30]"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={handleConfirmRemove}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#B42318] px-5 py-2 text-[13.5px] font-semibold text-white disabled:opacity-70"
              >
                {busyUid ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    অপসারণ হচ্ছে...
                  </>
                ) : (
                  'হ্যাঁ, স্থায়ীভাবে অপসারণ করুন'
                )}
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <ManualPasswordResetModal
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(msg) => notify(msg)}
      />
    </div>
  );
}
