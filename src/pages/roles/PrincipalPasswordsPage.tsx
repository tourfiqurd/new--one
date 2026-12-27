import { onValue, ref } from 'firebase/database';
import { CheckCircle2, KeyRound, Search, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ManualPasswordResetModal,
  type ManualSecurityTarget,
} from '../../components/portal/ManualUserSecurityModal';
import { PageHeader, StatCard } from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import { rtdb } from '../../lib/firebase';
import { toBengaliDigits } from '../../utils/academic';
import type { DbUserProfile } from '../../utils/authRoles';

interface UnifiedInstitutionUser {
  key: string;
  uid?: string;
  name: string;
  email: string;
  phone: string;
  role: 'teacher' | 'student' | 'guardian';
  roleLabel: string;
  meta: string;
  status?: DbUserProfile['status'];
}

export function PrincipalPasswordsPage() {
  const { teachers, students } = usePortal();
  const { firebaseUser, profile } = useAuth();

  const [roleFilter, setRoleFilter] = useState<'all' | 'teacher' | 'student' | 'guardian'>('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [resetTarget, setResetTarget] = useState<ManualSecurityTarget | null>(null);
  const [extraRtdbUsers, setExtraRtdbUsers] = useState<UnifiedInstitutionUser[]>([]);

  const institutionId = profile?.institutionId || '';

  // Also include institution-scoped guardian/user accounts from RTDB `users/` if permitted by rules.
  useEffect(() => {
    if (!institutionId) {
      setExtraRtdbUsers([]);
      return;
    }
    const unsub = onValue(
      ref(rtdb, 'users'),
      (snap) => {
        const val = snap.val() as Record<string, Partial<DbUserProfile>> | null;
        if (!val || typeof val !== 'object') {
          setExtraRtdbUsers([]);
          return;
        }
        const scoped: UnifiedInstitutionUser[] = Object.entries(val)
          .filter(([, u]) => {
            const role = String(u.role || '').toLowerCase();
            return (
              u.institutionId === institutionId &&
              (role === 'teacher' || role === 'student' || role === 'guardian')
            );
          })
          .map(([uid, u]) => {
            const role = String(u.role || 'guardian').toLowerCase() as
              | 'teacher'
              | 'student'
              | 'guardian';
            return {
              key: `uid-${uid}`,
              uid,
              name: u.name || u.email || 'ব্যবহারকারী',
              email: (u.email || '').trim().toLowerCase(),
              phone: u.phone || '',
              role,
              roleLabel:
                role === 'teacher' ? 'শিক্ষক' : role === 'student' ? 'শিক্ষার্থী' : 'অভিভাবক',
              meta: u.institutionName || 'প্রতিষ্ঠানের অ্যাকাউন্ট',
              status: u.status,
            };
          });
        setExtraRtdbUsers(scoped);
      },
      () => {
        setExtraRtdbUsers([]);
      }
    );
    return unsub;
  }, [institutionId]);

  const users = useMemo<UnifiedInstitutionUser[]>(() => {
    const byEmail = new Map<string, UnifiedInstitutionUser>();
    const extras: UnifiedInstitutionUser[] = [];

    for (const t of teachers) {
      const email = (t.email || '').trim().toLowerCase();
      const row: UnifiedInstitutionUser = {
        key: `teacher-${t.id}`,
        uid: t.uid,
        name: t.name,
        email,
        phone: t.phone || '',
        role: 'teacher',
        roleLabel: 'শিক্ষক',
        meta: `${t.teacherId} · ${t.designation || t.department}`,
      };
      if (email) byEmail.set(email, row);
      else extras.push(row);
    }

    for (const s of students) {
      const email = (s.email || '').trim().toLowerCase();
      const row: UnifiedInstitutionUser = {
        key: `student-${s.id}`,
        uid: s.uid,
        name: s.name,
        email,
        phone: s.guardianPhone || '',
        role: 'student',
        roleLabel: 'শিক্ষার্থী',
        meta: `${s.studentId} · ${s.className} (${s.section}) · রোল ${toBengaliDigits(s.roll)}`,
      };
      if (email) byEmail.set(email, row);
      else extras.push(row);
    }

    for (const u of extraRtdbUsers) {
      if (u.email && byEmail.has(u.email)) {
        const existing = byEmail.get(u.email)!;
        if (!existing.uid && u.uid) existing.uid = u.uid;
        if (u.status) existing.status = u.status;
      } else if (u.email) {
        byEmail.set(u.email, u);
      } else {
        extras.push(u);
      }
    }

    return [...byEmail.values(), ...extras];
  }, [teachers, students, extraRtdbUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.meta.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const teacherCount = users.filter((u) => u.role === 'teacher').length;
  const studentCount = users.filter((u) => u.role === 'student').length;
  const guardianCount = users.filter((u) => u.role === 'guardian').length;

  return (
    <div>
      <PageHeader
        title="পাসওয়ার্ড রিসেট ও ইউজার সহায়তা"
        subtitle="কোনো শিক্ষক, শিক্ষার্থী বা অভিভাবক পাসওয়ার্ড ভুলে গেলে এখান থেকে সহজেই রিসেট লিংক পাঠান বা নতুন পাসওয়ার্ড সেট করে দিন।"
        action={
          profile?.role === 'principal' && profile?.email ? (
            <button
              type="button"
              onClick={() =>
                setResetTarget({
                  uid: firebaseUser?.uid,
                  name: profile.name || 'অধ্যক্ষ',
                  email: profile.email,
                  roleLabel: 'অধ্যক্ষ (নিজস্ব অ্যাকাউন্ট)',
                })
              }
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#C9D9CF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] hover:bg-[#EDF8F1] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
            >
              <KeyRound className="h-4 w-4" />
              নিজের পাসওয়ার্ড রিসেট
            </button>
          ) : undefined
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="মোট অ্যাকাউন্ট" value={toBengaliDigits(users.length)} />
        <StatCard label="শিক্ষক" value={toBengaliDigits(teacherCount)} tone="green" />
        <StatCard label="শিক্ষার্থী" value={toBengaliDigits(studentCount)} />
        <StatCard label="অভিভাবক" value={toBengaliDigits(guardianCount)} />
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7D74] dark:text-[#8FA89B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, ইমেইল, মোবাইল বা রোল নম্বর দিয়ে খুঁজুন..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2.5 pl-10 pr-3.5 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) =>
            setRoleFilter(e.target.value as 'all' | 'teacher' | 'student' | 'guardian')
          }
          className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13.5px] font-semibold outline-none focus:border-[#0B6B3A] dark:border-[#233D30] dark:bg-[#112019]"
        >
          <option value="all">সকল ব্যবহারকারী</option>
          <option value="teacher">শিক্ষক</option>
          <option value="student">শিক্ষার্থী</option>
          <option value="guardian">অভিভাবক</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        <table className="w-full min-w-[680px] text-left text-[13.5px]">
          <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
            <tr>
              <th className="px-4 py-3 font-semibold">ব্যবহারকারী</th>
              <th className="px-4 py-3 font-semibold">ভূমিকা</th>
              <th className="px-4 py-3 font-semibold">তথ্য</th>
              <th className="px-4 py-3 text-right font-semibold">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-[#5B6C64] dark:text-[#9CB4A7]">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="h-6 w-6 text-[#98AAA0]" />
                    <span className="text-[14px] font-semibold">
                      কোনো ব্যবহারকারী পাওয়া যায়নি।
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.key} className="hover:bg-[#F8FBF9] dark:hover:bg-[#1A3327]">
                  <td className="px-4 py-3">
                    <p className="font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">{row.name}</p>
                    <p className="font-latin text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                      {row.email || 'ইমেইল যোগ করা হয়নি'}
                      {row.phone ? ` · ${row.phone}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#064526] dark:text-[#8DF0B8]">{row.roleLabel}</td>
                  <td className="px-4 py-3 text-[12.5px] text-[#52645C] dark:text-[#9CB4A7]">{row.meta}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setResetTarget({
                          uid: row.uid,
                          name: row.name,
                          email: row.email,
                          roleLabel: row.roleLabel,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#064526] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#095530]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      পাসওয়ার্ড রিসেট
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ManualPasswordResetModal
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(msg) => notify(msg)}
      />
    </div>
  );
}
