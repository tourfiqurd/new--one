import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import loginBackdrop from '../assets/images/login_campus_backdrop_1798109909154.jpg';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { useAuth } from '../context/AuthContext';
import { getDefaultTabPath, type PortalRoleId } from '../data/rolesConfig';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isAuthenticated,
    roleId,
    loading,
    loginWithEmail,
    authError,
    clearAuthError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bgFailed, setBgFailed] = useState(false);

  const fromPath =
    location.state &&
    typeof location.state === 'object' &&
    'from' in location.state &&
    typeof location.state.from === 'string'
      ? location.state.from
      : null;

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#072617] text-white">
        <div className="flex items-center gap-2.5 text-[15px] font-semibold">
          <Loader2 className="h-5 w-5 animate-spin text-[#7CE0A8]" />
          <span>সেশন যাচাই হচ্ছে...</span>
        </div>
      </div>
    );
  }

  if (isAuthenticated && roleId) {
    const allowedTarget =
      fromPath && fromPath.startsWith(`/dashboard/${roleId}/`)
        ? fromPath
        : getDefaultTabPath(roleId);
    return <Navigate to={allowedTarget} replace />;
  }

  const navigateForRole = (verifiedRoleId: PortalRoleId) => {
    const target =
      fromPath && fromPath.startsWith(`/dashboard/${verifiedRoleId}/`)
        ? fromPath
        : getDefaultTabPath(verifiedRoleId);
    navigate(target, { replace: true });
  };

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault();
    clearAuthError();
    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    if (!password) {
      setError('পাসওয়ার্ড লিখুন।');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const nextRole = await loginWithEmail(trimmedEmail, password);
      navigateForRole(nextRole);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'লগইন করা যায়নি। ইমেইল ও পাসওয়ার্ড যাচাই করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-clip bg-gradient-to-br from-[#042E1B] via-[#064526] to-[#0B1D15] text-white">
      {/* Generated Campus Background Image with CSS Fallback */}
      {!bgFailed && (
        <img
          src={loginBackdrop}
          alt=""
          aria-hidden="true"
          onError={() => setBgFailed(true)}
          className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover object-center select-none"
        />
      )}

      {/* Measured Dark Gradient Scrim for High Readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-br from-[#031910]/85 via-[#05291A]/72 to-[#091711]/88"
      />

      {/* Top Glass Header */}
      <header className="relative z-20 w-full border-b border-white/12 bg-[#041C11]/45 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-[1260px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3 whitespace-nowrap">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D7A43] text-white shadow-[0_6px_16px_-4px_rgba(0,0,0,0.4)]">
              <BookOpen className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-display text-[20px] font-bold text-white">
                একাডেমিয়া
              </span>
              <span className="text-[11px] font-medium text-[#CBEAD8]">
                শিক্ষা প্রতিষ্ঠানের ডিজিটাল সঙ্গী
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <ThemeToggleButton variant="glass" />
            <Link
              to="/"
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-white/20 sm:inline-flex"
            >
              <ArrowLeft className="h-4 w-4" />
              হোমপেজ
            </Link>
            <Link
              to="/register"
              className="whitespace-nowrap rounded-xl bg-white px-4 py-2 text-[13.5px] font-bold text-[#064526] transition-colors hover:bg-[#E8F6EE]"
            >
              নিবন্ধন করুন
            </Link>
          </div>
        </div>
      </header>

      {/* Main Centered Split Layout */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1260px] flex-1 items-center px-5 py-10 sm:px-8 lg:py-14">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,460px)] lg:gap-14">
          {/* Left Institutional Editorial Column (Visible prominently on Desktop) */}
          <div className="animate-fade-slide-up hidden max-w-[580px] space-y-6 lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#7CE0A8]/35 bg-[#0B4F2E]/55 px-4 py-1.5 text-[13px] font-semibold text-[#C8F5DA] backdrop-blur-sm">
              <Award className="h-4 w-4 text-[#7CE0A8]" />
              <span>নিরাপদ প্রাতিষ্ঠানিক পোর্টাল</span>
            </div>

            <h1 className="font-display text-[44px] font-extrabold leading-[1.14] tracking-[-0.02em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)] xl:text-[50px]">
              আধুনিক শিক্ষা প্রশাসনের
              <span className="block text-[#7CE0A8]">বিশ্বস্ত ও সুসংগঠিত কেন্দ্র।</span>
            </h1>

            <p className="max-w-[500px] text-[16px] leading-[1.7] text-[#DFECE4]">
              অধ্যক্ষ, শিক্ষক, শিক্ষার্থী ও অভিভাবক—প্রত্যেকের জন্য ভূমিকাভিত্তিক নির্ভুল ড্যাশবোর্ড। পরীক্ষা পরিচালনা, নম্বর এন্ট্রি, উপস্থিতি, ফি ব্যবস্থাপনা ও অফিসিয়াল ট্রান্সক্রিপ্ট এখন এক জায়গায়।
            </p>

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              {[
                'ভূমিকাভিত্তিক নিরাপদ প্রবেশাধিকার',
                'স্বয়ংক্রিয় রেজাল্ট কার্ড ও মেধা তালিকা',
                'রিয়েল-টাইম উপস্থিতি ও ফি হিসাব',
                'প্রিন্ট-প্রস্তুত A4 অ্যাডমিট ও মার্কশিট',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2.5 rounded-xl border border-white/14 bg-white/8 px-3.5 py-2.5 text-[13.5px] font-medium text-[#ECF7F0] backdrop-blur-sm"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#7CE0A8]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Elevated Login Card */}
          <div className="animate-fade-slide-up-delayed mx-auto w-full max-w-[460px]">
            <section
              aria-labelledby="login-heading"
              className="rounded-[24px] border border-white/40 bg-white/95 p-6 text-[#0E1B2A] shadow-[0_28px_70px_-20px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-colors sm:p-8 dark:border-[#2B4E3C]/80 dark:bg-[#0F1F18]/94 dark:text-[#EAF4EE]"
            >
              <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                <ShieldCheck className="h-4 w-4" />
                <span>নিরাপদ প্রবেশ</span>
              </div>
              <h2
                id="login-heading"
                className="mt-1.5 font-display text-[29px] font-extrabold leading-tight text-[#0E1B2A] sm:text-[33px] dark:text-[#EAF4EE]"
              >
                অ্যাকাউন্টে লগইন করুন
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#4E6057] dark:text-[#9CB4A7]">
                আপনার নিবন্ধিত ইমেইল ও পাসওয়ার্ড দিয়ে ড্যাশবোর্ডে প্রবেশ করুন। আপনার ভূমিকা স্বয়ংক্রিয়ভাবে নির্ধারিত হবে।
              </p>

              <form onSubmit={handleFormSubmit} className="mt-6 space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]"
                  >
                    ইমেইল ঠিকানা
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F7369] dark:text-[#86A495]" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@institution.edu.bd"
                      className="w-full rounded-xl border border-[#D4DFD8] bg-[#F8FBF9] py-2.5 pl-10 pr-3.5 text-[14.5px] text-[#0E1B2A] outline-none transition-colors focus:border-[#0B6B3A] focus:bg-white dark:border-[#264738] dark:bg-[#0B1712] dark:text-[#EAF4EE] dark:placeholder:text-[#668576] dark:focus:border-[#53C48A] dark:focus:bg-[#0D1C15]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#DCEBE2]"
                  >
                    পাসওয়ার্ড
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F7369] dark:text-[#86A495]" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="আপনার পাসওয়ার্ড"
                      className="w-full rounded-xl border border-[#D4DFD8] bg-[#F8FBF9] py-2.5 pl-10 pr-11 text-[14.5px] text-[#0E1B2A] outline-none transition-colors focus:border-[#0B6B3A] focus:bg-white dark:border-[#264738] dark:bg-[#0B1712] dark:text-[#EAF4EE] dark:placeholder:text-[#668576] dark:focus:border-[#53C48A] dark:focus:bg-[#0D1C15]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#5B6B64] transition-colors hover:bg-[#EDF5F0] hover:text-[#064526] dark:text-[#9CB4A7] dark:hover:bg-[#193327] dark:hover:text-[#7CE0A8]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {(error || authError) && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] font-medium text-[#B42318] dark:border-[#632D2A] dark:bg-[#3A1918] dark:text-[#FCA5A5]"
                  >
                    {error || authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#064526] px-5 py-3 text-[15px] font-semibold text-white shadow-[0_12px_24px_-10px_rgba(6,69,38,0.65)] transition-all hover:bg-[#095530] disabled:cursor-not-allowed disabled:opacity-70 dark:bg-[#0E7A43] dark:hover:bg-[#118C4E]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      লগইন হচ্ছে...
                    </>
                  ) : (
                    <>
                      লগইন করুন
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6EEE9] pt-4 text-[13.5px] dark:border-[#213A2E]">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 font-semibold text-[#52645C] hover:text-[#064526] sm:hidden dark:text-[#9CB4A7] dark:hover:text-[#7CE0A8]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  হোমপেজ
                </Link>
                <p className="w-full text-center text-[#52645C] sm:w-auto sm:flex-1 dark:text-[#9CB4A7]">
                  নতুন স্কুল বা কলেজ?{' '}
                  <Link
                    to="/register"
                    className="font-bold text-[#064526] hover:underline dark:text-[#6EE0A0]"
                  >
                    প্রতিষ্ঠান নিবন্ধন করুন
                  </Link>
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
