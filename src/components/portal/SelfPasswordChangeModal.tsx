import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';
import { mapFirebaseAuthErrorToBengali } from '../../utils/authRoles';
import { ModalShell } from './PortalUI';

export function SelfPasswordChangeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { firebaseUser, profile } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const resetForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setSuccess('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('বর্তমান পাসওয়ার্ড লিখুন।');
      return;
    }
    if (newPassword.length < 8) {
      setError('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword === currentPassword) {
      setError('নতুন পাসওয়ার্ড অবশ্যই বর্তমান পাসওয়ার্ড থেকে ভিন্ন হতে হবে।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }

    const user = auth.currentUser ?? firebaseUser;
    const email = user?.email || profile?.email;
    if (!user || !email) {
      setError('আপনার লগইন সেশন পাওয়া যায়নি। পুনরায় লগইন করে চেষ্টা করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const credential = EmailAuthProvider.credential(email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      setSuccess('আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code
          : undefined;
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setError('বর্তমান পাসওয়ার্ডটি সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।');
      } else if (code === 'auth/weak-password') {
        setError('পাসওয়ার্ডটি আরও শক্তিশালী করুন (কমপক্ষে ৮ অক্ষর, সংখ্যা ও চিহ্নসহ)।');
      } else if (code === 'auth/too-many-requests') {
        setError('অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
      } else {
        setError(mapFirebaseAuthErrorToBengali(code));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title="পাসওয়ার্ড পরিবর্তন করুন"
      subtitle="নিরাপত্তার স্বার্থে আপনার বর্তমান পাসওয়ার্ড যাচাই করে নতুন পাসওয়ার্ড সেট করুন।"
      maxWidth="max-w-[460px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-[#DCE5DF] bg-[#F4FAF6] px-3.5 py-2.5 text-[12px] text-[#3B5146] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#B9CEC2]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#064526] dark:text-[#8DF0B8]" />
          <span>
            পাসওয়ার্ড কখনো সাধারণ টেক্সট আকারে সংরক্ষণ করা হয় না। এটি সরাসরি Firebase Auth এনক্রিপ্টেড সিস্টেমে আপডেট হয়।
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-3.5 py-2.5 text-[13px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="self-pw-current"
            className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
          >
            বর্তমান পাসওয়ার্ড *
          </label>
          <div className="relative mt-1">
            <input
              id="self-pw-current"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              placeholder="আপনার বর্তমান পাসওয়ার্ড লিখুন"
              className="w-full rounded-xl border border-[#D4DFD8] py-2.5 pl-3.5 pr-10 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              aria-label={showCurrent ? 'লুকান' : 'দেখুন'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#5B6C64] hover:text-[#064526] dark:text-[#9CB4A7]"
            >
              {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="self-pw-new"
            className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
          >
            নতুন পাসওয়ার্ড *
          </label>
          <div className="relative mt-1">
            <input
              id="self-pw-new"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড"
              className="w-full rounded-xl border border-[#D4DFD8] py-2.5 pl-3.5 pr-10 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              aria-label={showNew ? 'লুকান' : 'দেখুন'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#5B6C64] hover:text-[#064526] dark:text-[#9CB4A7]"
            >
              {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="self-pw-confirm"
            className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
          >
            নতুন পাসওয়ার্ড নিশ্চিত করুন *
          </label>
          <div className="relative mt-1">
            <input
              id="self-pw-confirm"
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="পুনরায় নতুন পাসওয়ার্ড লিখুন"
              className="w-full rounded-xl border border-[#D4DFD8] py-2.5 pl-3.5 pr-10 text-[14px] outline-none focus:border-[#0B6B3A] dark:border-[#2A493A]"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((p) => !p)}
              aria-label={showConfirm ? 'লুকান' : 'দেখুন'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#5B6C64] hover:text-[#064526] dark:text-[#9CB4A7]"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13.5px] font-semibold text-[#3B4C44] dark:border-[#233D30] dark:text-[#C5D8CD]"
          >
            বন্ধ করুন
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2 text-[13.5px] font-bold text-white hover:bg-[#095530] disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            পাসওয়ার্ড আপডেট করুন
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
