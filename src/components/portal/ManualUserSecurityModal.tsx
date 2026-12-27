import { sendPasswordResetEmail } from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';
import { adminResetUserPassword } from '../../services/authApi';
import { mapFirebaseAuthErrorToBengali } from '../../utils/authRoles';
import { ModalShell } from './PortalUI';

export interface ManualSecurityTarget {
  uid?: string;
  name: string;
  email: string;
  roleLabel: string;
}

export function ManualPasswordResetModal({
  target,
  onClose,
  onSuccess,
}: {
  target: ManualSecurityTarget | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const { firebaseUser } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<'link' | 'direct' | null>(null);
  const [error, setError] = useState('');

  if (!target) return null;

  const resetFormAndClose = () => {
    setPassword('');
    setConfirmPassword('');
    setError('');
    setShowPw(false);
    onClose();
  };

  const handleSendFirebaseResetLink = async () => {
    if (!target.email) {
      setError('এই ব্যবহারকারীর ইমেইল ঠিকানা পাওয়া যায়নি।');
      return;
    }
    setBusy('link');
    setError('');
    try {
      await sendPasswordResetEmail(auth, target.email.trim().toLowerCase());
      onSuccess(`${target.email} ঠিকানায় Firebase পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।`);
      resetFormAndClose();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code
          : undefined;
      setError(mapFirebaseAuthErrorToBengali(code));
    } finally {
      setBusy(null);
    }
  };

  const handleDirectPasswordUpdate = async () => {
    if (!firebaseUser) {
      setError('অনুমোদিত সেশন পাওয়া যায়নি। আবার লগইন করুন।');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অন্তত একটি ইংরেজি অক্ষর ও একটি সংখ্যা থাকতে হবে।');
      return;
    }
    if (password !== confirmPassword) {
      setError('পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      return;
    }

    setBusy('direct');
    setError('');
    try {
      const idToken = await firebaseUser.getIdToken();
      const result = await adminResetUserPassword(idToken, {
        uid: target.uid,
        email: target.email,
        password,
        confirmPassword,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onSuccess(`${target.name} (${target.email})-এর পাসওয়ার্ড নিরাপদে আপডেট হয়েছে।`);
      resetFormAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পাসওয়ার্ড আপডেট করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  const ruleLen = password.length >= 8;
  const ruleLetter = /[A-Za-z]/.test(password);
  const ruleDigit = /[0-9]/.test(password);
  const ruleMatch = password.length > 0 && password === confirmPassword;

  return (
    <ModalShell
      open={Boolean(target)}
      onClose={resetFormAndClose}
      title="পাসওয়ার্ড রিসেট (ম্যানুয়াল ও ইমেইল লিংক)"
      subtitle={`${target.name} · ${target.roleLabel}${target.email ? ` · ${target.email}` : ''}`}
    >
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] font-medium text-[#B42318] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {/* Option 1: Instant Firebase Reset Email */}
        <div className="rounded-2xl border border-[#C9E2D2] bg-[#F4FAF6] p-4 dark:border-[#2F5E45] dark:bg-[#162920]">
          <div className="flex items-start gap-3">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#064526] dark:text-[#8DF0B8]" />
            <div className="flex-1">
              <p className="text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                পদ্ধতি ১: Firebase রিসেট লিংক পাঠান (তাৎক্ষণিক)
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#4E6057] dark:text-[#B9CEC2]">
                কোনো অতিরিক্ত API Key ছাড়াই সরাসরি ব্যবহারকারীর ইমেইলে নিরাপদ পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।
              </p>
              <button
                type="button"
                disabled={busy !== null || !target.email}
                onClick={() => void handleSendFirebaseResetLink()}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy === 'link' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    পাঠানো হচ্ছে...
                  </>
                ) : (
                  <>
                    <MailCheck className="h-3.5 w-3.5" />
                    রিসেট লিংক পাঠান
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Option 2: Direct Manual Password Override via Server Admin SDK */}
        <div className="rounded-2xl border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#0B6B3A] dark:text-[#6EE0A0]" />
            <div>
              <p className="text-[14px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                পদ্ধতি ২: সরাসরি নতুন পাসওয়ার্ড সেট করুন
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#5B6C64] dark:text-[#9CB4A7]">
                সার্ভারের মাধ্যমে নিরাপদ হ্যাশিংসহ (scrypt) সরাসরি নতুন পাসওয়ার্ড নির্ধারণ করুন।
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                নতুন পাসওয়ার্ড
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7D74] dark:text-[#8FA89B]" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="কমপক্ষে ৮ অক্ষর"
                  className="w-full rounded-xl border border-[#D4DFD8] py-2 pl-9 pr-10 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => !p)}
                  aria-label={showPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-[#5B6B64] hover:bg-[#EDF5F0] dark:text-[#9CB4A7]"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
                পাসওয়ার্ড নিশ্চিত করুন
              </label>
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="পুনরায় লিখুন"
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3.5 py-2 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
              />
            </div>

            <ul className="space-y-1 rounded-xl bg-[#F4F8F5] px-3 py-2 text-[11.5px] dark:bg-[#162920]">
              {[
                { ok: ruleLen, text: 'কমপক্ষে ৮ অক্ষর' },
                { ok: ruleLetter, text: 'অন্তত একটি ইংরেজি অক্ষর' },
                { ok: ruleDigit, text: 'অন্তত একটি সংখ্যা' },
                { ok: ruleMatch, text: 'উভয় পাসওয়ার্ড একই' },
              ].map((r) => (
                <li
                  key={r.text}
                  className={`flex items-center gap-1.5 font-medium ${
                    r.ok ? 'text-[#064526] dark:text-[#8DF0B8]' : 'text-[#66766E]'
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${r.ok ? 'text-[#0B6B3A] dark:text-[#6EE0A0]' : 'text-[#B8C4BE]'}`}
                  />
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleDirectPasswordUpdate()}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#064526] bg-white px-4 py-2 text-[13px] font-bold text-[#064526] hover:bg-[#EDF8F1] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#112019] dark:text-[#8DF0B8] dark:hover:bg-[#1C382B]"
            >
              {busy === 'direct' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  সংরক্ষণ হচ্ছে...
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" />
                  নতুন পাসওয়ার্ড সংরক্ষণ করুন
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
