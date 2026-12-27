import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCircle2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDefaultTabPath } from '../data/rolesConfig';
import { ThemeToggleButton } from './ThemeToggleButton';
import { UserAvatarPhoto } from './portal/MediaAvatar';

export type ModalKind =
  | 'login'
  | 'register'
  | 'guardian-demo'
  | 'pdf-info'
  | 'results';

interface NavbarProps {
  onOpenModal: (kind: ModalKind) => void;
}

const NAV_ITEMS = [
  { label: 'হোম', href: '#home' },
  { label: 'আমাদের সম্পর্কে', href: '#about' },
  { label: 'সুবিধাসমূহ', href: '#features' },
  { label: 'কীভাবে কাজ করে', href: '#how-it-works' },
  { label: 'ভূমিকাসমূহ', href: '#roles' },
];

export function Navbar({ onOpenModal }: NavbarProps) {
  const navigate = useNavigate();
  const { isAuthenticated, loading, profile, firebaseUser, roleId, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const showLoggedIn = !loading && isAuthenticated;
  const displayName =
    profile?.name?.trim() ||
    firebaseUser?.displayName?.trim() ||
    profile?.email?.trim() ||
    firebaseUser?.email?.trim() ||
    'ব্যবহারকারী';
  const dashboardPath = roleId ? getDefaultTabPath(roleId) : '/login';

  useEffect(() => {
    if (!accountOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [accountOpen]);

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FAFBF7]/95 backdrop-blur-md transition-colors dark:bg-[#0B1510]/95 print:hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#064526] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none"
      >
        মূল অংশে যান
      </a>

      <div className="mx-auto flex h-[76px] max-w-[1260px] items-center justify-between gap-4 px-5 sm:px-8">
        <a
          href="#home"
          className="flex shrink-0 items-center gap-3 whitespace-nowrap text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B6B3A]"
        >
          <span className="flex h-[42px] w-[42px] items-center justify-center rounded-[13px] bg-[#064526] text-white shadow-[0_6px_14px_-6px_rgba(6,69,38,0.45)] dark:bg-[#0E6A3C]">
            <BookOpen className="h-[20px] w-[20px]" strokeWidth={2} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-[21px] font-bold tracking-[-0.01em] text-[#064526] dark:text-[#6EE0A0]">
              একাডেমিয়া
            </span>
            <span className="text-[11px] font-medium text-[#5B6B64] dark:text-[#9CB4A7]">
              শিক্ষা প্রতিষ্ঠানের ডিজিটাল সঙ্গী
            </span>
          </span>
        </a>

        <nav aria-label="প্রধান নেভিগেশন" className="hidden items-center gap-7 lg:flex">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 whitespace-nowrap text-[14.5px] font-semibold text-[#1B2B25] transition-colors hover:text-[#0B6B3A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B6B3A] dark:text-[#DCEBE2] dark:hover:text-[#6EE0A0]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          <ThemeToggleButton />

          {showLoggedIn ? (
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((prev) => !prev)}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                data-testid="navbar-user-menu-btn"
                className="inline-flex max-w-[230px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] border border-[#CFE0D6] bg-[#F2F8F4] px-3 py-2 text-[14px] font-bold text-[#064526] transition-colors hover:bg-[#E1F3E7] dark:border-[#274B39] dark:bg-[#132920] dark:text-[#7CE0A8] dark:hover:bg-[#1A382B]"
              >
                {profile?.photoUrl ? (
                  <UserAvatarPhoto src={profile.photoUrl} name={displayName} size="xs" />
                ) : (
                  <UserCircle2 className="h-5 w-5 shrink-0" />
                )}
                <span className="truncate">{displayName}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${accountOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {accountOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-[#DCE5DF] bg-white p-1.5 shadow-[0_18px_40px_-14px_rgba(6,69,38,0.28)] dark:border-[#244234] dark:bg-[#112019]"
                >
                  <div className="border-b border-[#EEF3F0] px-3 py-2 dark:border-[#1E352A]">
                    <p className="truncate text-[13.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {displayName}
                    </p>
                    {(profile?.email || firebaseUser?.email) && (
                      <p className="truncate font-latin text-[11.5px] text-[#5B6C64] dark:text-[#89A596]">
                        {profile?.email || firebaseUser?.email}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate(dashboardPath);
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold text-[#1B2B25] hover:bg-[#EDF7F0] hover:text-[#064526] dark:text-[#DCEBE2] dark:hover:bg-[#1A3428] dark:hover:text-[#7CE0A8]"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    ড্যাশবোর্ডে যান
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    data-testid="navbar-logout-btn"
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-semibold text-[#B42318] hover:bg-[#FEF3F2] dark:text-[#FCA5A5] dark:hover:bg-[#3A1918]"
                  >
                    <LogOut className="h-4 w-4" />
                    লগআউট
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenModal('login')}
                data-testid="navbar-login-btn"
                className="shrink-0 cursor-pointer whitespace-nowrap px-2 text-[14.5px] font-semibold text-[#111D18] transition-colors hover:text-[#0B6B3A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B6B3A] dark:text-[#EAF4EE] dark:hover:text-[#6EE0A0]"
              >
                লগইন
              </button>
              <button
                type="button"
                onClick={() => onOpenModal('register')}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-[#064526] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(6,69,38,0.55)] transition-colors hover:bg-[#095530] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064526] dark:bg-[#0E7A43] dark:hover:bg-[#118C4E]"
              >
                নিবন্ধন করুন
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggleButton />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#DCE5DF] bg-white text-[#111D18] transition-colors hover:bg-[#ECF7F0] dark:border-[#233D30] dark:bg-[#112019] dark:text-[#EAF4EE] dark:hover:bg-[#1A3327]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div className="h-px w-full bg-[#E6EEE9] dark:bg-[#1E352A]" />

      {mobileOpen && (
        <div className="border-b border-[#DCE5DF] bg-white px-5 pb-5 pt-3 shadow-lg dark:border-[#233D30] dark:bg-[#0F1E17] lg:hidden">
          <nav aria-label="মোবাইল নেভিগেশন" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-left text-[15px] font-semibold text-[#1B2B25] transition-colors hover:bg-[#ECF7F0] hover:text-[#064526] dark:text-[#DCEBE2] dark:hover:bg-[#1A3327] dark:hover:text-[#7CE0A8]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#E6EEE9] pt-4 dark:border-[#1E352A]">
            {showLoggedIn ? (
              <>
                <div className="flex items-center gap-2.5 rounded-xl bg-[#F2F8F4] px-3.5 py-2.5 dark:bg-[#142A20]">
                  {profile?.photoUrl ? (
                    <UserAvatarPhoto src={profile.photoUrl} name={displayName} size="xs" />
                  ) : (
                    <UserCircle2 className="h-5 w-5 shrink-0 text-[#064526] dark:text-[#7CE0A8]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-[#064526] dark:text-[#7CE0A8]">
                      {displayName}
                    </p>
                    {(profile?.email || firebaseUser?.email) && (
                      <p className="truncate font-latin text-[11.5px] text-[#5B6C64] dark:text-[#89A596]">
                        {profile?.email || firebaseUser?.email}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate(dashboardPath);
                  }}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-[#095530]"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  ড্যাশবোর্ডে যান
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-2.5 text-[15px] font-semibold text-[#B42318] dark:border-[#632D2A] dark:bg-[#3A1918] dark:text-[#FCA5A5]"
                >
                  <LogOut className="h-4 w-4" />
                  লগআউট
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenModal('login');
                  }}
                  className="w-full cursor-pointer rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[15px] font-semibold text-[#111D18] transition-colors hover:bg-[#F3F8F5] dark:border-[#244033] dark:bg-[#13241D] dark:text-[#EAF4EE] dark:hover:bg-[#1A3327]"
                >
                  লগইন
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenModal('register');
                  }}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#064526] px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#095530] dark:bg-[#0E7A43]"
                >
                  নিবন্ধন করুন
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
