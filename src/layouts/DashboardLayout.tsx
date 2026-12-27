import {
  ArrowUpCircle,
  Award,
  BadgeCheck,
  Banknote,
  BookOpen,
  BookOpenCheck,
  Building2,
  Calendar,
  CalendarCheck,
  ClipboardList,
  FilePen,
  FileSpreadsheet,
  GraduationCap,
  Home,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Trophy,
  UserCheck,
  UserCog,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { useState, type ComponentType } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { UserAvatarPhoto } from '../components/portal/MediaAvatar';
import { SelfPasswordChangeModal } from '../components/portal/SelfPasswordChangeModal';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import {
  getDefaultTabPath,
  getRoleConfig,
  getTabConfig,
  type PortalIconKey,
} from '../data/rolesConfig';
import { canAccessRoleDashboard } from '../utils/authRoles';

const ICON_MAP: Record<PortalIconKey, ComponentType<{ className?: string; strokeWidth?: number }>> = {
  'layout-dashboard': LayoutDashboard,
  'building-2': Building2,
  'users-round': UsersRound,
  megaphone: Megaphone,
  'shield-check': ShieldCheck,
  layers: Layers,
  'user-cog': UserCog,
  'graduation-cap': GraduationCap,
  'clipboard-list': ClipboardList,
  'file-pen': FilePen,
  'badge-check': BadgeCheck,
  'file-spreadsheet': FileSpreadsheet,
  settings: Settings,
  'book-open-check': BookOpenCheck,
  award: Award,
  'notebook-pen': NotebookPen,
  trophy: Trophy,
  'calendar-check': CalendarCheck,
  'user-check': UserCheck,
  wallet: Wallet,
  banknote: Banknote,
  'arrow-up-circle': ArrowUpCircle,
};

export function DashboardLayout() {
  const { role: roleParam, tab: tabParam } = useParams<{ role: string; tab: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, roleId, loading, logout, profile } = useAuth();
  const { academicSessions, selectedAcademicYear, setSelectedAcademicYear } = usePortal();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#FAFBF7] text-[#064526] dark:bg-[#0B1510] dark:text-[#6EE0A0]">
        <div className="flex items-center gap-2.5 text-[15px] font-semibold">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>ড্যাশবোর্ড লোড হচ্ছে...</span>
        </div>
      </div>
    );
  }

  const roleConfig = getRoleConfig(roleParam);
  if (!roleConfig) {
    return <Navigate to="/login" replace />;
  }

  // Strictly redirect unauthenticated users to /login while preserving destination route
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // Strict role isolation for authenticated Firebase users: never allow another role's dashboard
  if (!canAccessRoleDashboard(roleId, roleConfig.id)) {
    return <Navigate to={roleId ? getDefaultTabPath(roleId) : '/login'} replace />;
  }

  const activeTab = getTabConfig(roleConfig.id, tabParam);
  if (!activeTab) {
    return <Navigate to={getDefaultTabPath(roleConfig.id)} replace />;
  }

  const isSecretary = profile?.role === 'secretary';
  if (isSecretary && roleConfig.id === 'principal' && activeTab.slug === 'secretaries') {
    return <Navigate to="/dashboard/principal/overview" replace />;
  }

  const displayRoleLabel = isSecretary ? 'সেক্রেটারি' : roleConfig.label;
  const visibleTabs = isSecretary
    ? roleConfig.tabs.filter((t) => t.slug !== 'secretaries')
    : roleConfig.tabs;

  const showSessionSwitcher = roleConfig.id === 'principal' || roleConfig.id === 'teacher';

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const sidebarContent = (isMobile = false) => {
    const showLabels = isMobile || !collapsed;

    return (
      <div className="flex h-full flex-col bg-white dark:bg-[#0F1E17]">
        {/* Sidebar Brand & Collapse Row */}
        <div
          className={`flex h-[68px] shrink-0 items-center border-b border-[#E6EEE9] dark:border-[#1E352A] ${
            showLabels ? 'justify-between px-4' : 'justify-center px-2'
          }`}
        >
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 overflow-hidden"
            title="একাডেমিয়া — হোমপেজ"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#064526] text-white dark:bg-[#0E6A3C]">
              <BookOpen className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            {showLabels && (
              <span className="truncate font-display text-[19px] font-bold text-[#064526] dark:text-[#6EE0A0]">
                একাডেমিয়া
              </span>
            )}
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="সাইডবার বন্ধ করুন"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#4E6057] hover:bg-[#EDF5F0] dark:text-[#9CB4A7] dark:hover:bg-[#193025]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Active Role Info */}
        {showLabels ? (
          <div className="shrink-0 border-b border-[#EEF3F0] px-4 py-3.5 dark:border-[#1E352A]">
            <p className="text-[11px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
              {displayRoleLabel}
            </p>
            <p className="mt-0.5 truncate text-[12px] text-[#5B6B64] dark:text-[#9CB4A7]">
              {isSecretary ? 'প্রশাসনিক সহযোগী অ্যাক্সেস' : roleConfig.subtitle}
            </p>
          </div>
        ) : (
          <div
            className="flex shrink-0 justify-center border-b border-[#EEF3F0] py-3 dark:border-[#1E352A]"
            title={`${displayRoleLabel} — ${roleConfig.subtitle}`}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E1F3E7] font-display text-[13px] font-bold text-[#064526] dark:bg-[#163626] dark:text-[#7CE0A8]">
              {isSecretary ? 'সে' : roleConfig.shortBadge}
            </span>
          </div>
        )}

        {/* Scrollable tab list with right-facing transparent scrollbar */}
        <nav
          aria-label={`${displayRoleLabel} মেনু`}
          className="sidebar-scroll-transparent flex-1 space-y-1 px-2.5 py-3"
        >
          {visibleTabs.map((tab) => {
            const Icon = ICON_MAP[tab.icon];
            return (
              <NavLink
                key={tab.slug}
                to={`/dashboard/${roleConfig.id}/${tab.slug}`}
                onClick={() => setMobileOpen(false)}
                title={!showLabels ? tab.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors ${
                    !showLabels ? 'justify-center px-2' : ''
                  } ${
                    isActive
                      ? 'bg-[#D8F0E0] font-bold text-[#064526] dark:bg-[#163B28] dark:text-[#7CE0A8]'
                      : 'font-medium text-[#46574F] hover:bg-[#F1F7F3] hover:text-[#0E1B2A] dark:text-[#A5BBB0] dark:hover:bg-[#162C22] dark:hover:text-[#EAF4EE]'
                  }`
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
                {showLabels && <span className="truncate">{tab.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom actions */}
        <div className="shrink-0 space-y-1 border-t border-[#E6EEE9] p-2.5 dark:border-[#1E352A]">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            title={!showLabels ? 'হোমপেজ' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[#46574F] transition-colors hover:bg-[#F1F7F3] hover:text-[#0E1B2A] dark:text-[#A5BBB0] dark:hover:bg-[#162C22] dark:hover:text-[#EAF4EE] ${
              !showLabels ? 'justify-center px-2' : ''
            }`}
          >
            <Home className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
            {showLabels && <span className="truncate">হোমপেজে ফিরুন</span>}
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title={!showLabels ? 'লগআউট' : undefined}
            className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-semibold text-[#912018] transition-colors hover:bg-[#FEF3F2] dark:text-[#FCA5A5] dark:hover:bg-[#3A1918] ${
              !showLabels ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
            {showLabels && <span className="truncate">লগআউট</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FAFBF7] text-[#0E1B2A] dark:bg-[#0B1510] dark:text-[#EAF4EE] print:block print:h-auto print:overflow-visible print:bg-white print:text-[#0E1B2A]">
      {/* Desktop collapsible sidebar */}
      <aside
        data-testid="dashboard-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={`hidden h-full shrink-0 border-r border-[#DCE5DF] bg-white transition-[width] duration-200 ease-out dark:border-[#1E352A] dark:bg-[#0F1E17] lg:block print:hidden ${
          collapsed ? 'w-[76px]' : 'w-[280px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="মোবাইল সাইডবার"
        >
          <div
            className="fixed inset-0 bg-[#0B1D15]/45 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] border-r border-[#DCE5DF] bg-white shadow-xl dark:border-[#1E352A] dark:bg-[#0F1E17]">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible">
        {/* Top Workspace Bar */}
        <header className="flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-[#DCE5DF] bg-white px-4 sm:px-6 dark:border-[#1E352A] dark:bg-[#0F1E17] print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile menu trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="সাইডবার খুলুন"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#DCE5DF] text-[#1B2B25] hover:bg-[#F2F7F4] dark:border-[#244033] dark:text-[#DCEBE2] dark:hover:bg-[#193025] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop collapse/expand toggle */}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'সাইডবার প্রসারিত করুন' : 'সাইডবার সংকুচিত করুন'}
              data-testid="sidebar-collapse-toggle"
              className="hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#DCE5DF] text-[#1B2B25] transition-colors hover:bg-[#EDF5F0] hover:text-[#064526] dark:border-[#244033] dark:text-[#DCEBE2] dark:hover:bg-[#193025] dark:hover:text-[#7CE0A8] lg:flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {/* Breadcrumb */}
            <div className="flex min-w-0 items-center gap-2 text-[13.5px]">
              <span className="hidden shrink-0 font-medium text-[#66766E] dark:text-[#8FA89B] sm:inline">
                {displayRoleLabel}
              </span>
              <span className="hidden text-[#A2B1A8] dark:text-[#446353] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                {activeTab.label}
              </span>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex shrink-0 items-center gap-2">
            {showSessionSwitcher && (
              <div className="flex items-center gap-1.5 rounded-xl border border-[#CFE0D6] bg-[#F4FAF6] px-2.5 py-1.5 text-[#064526] dark:border-[#254435] dark:bg-[#142A20] dark:text-[#7CE0A8]">
                <Calendar className="h-4 w-4 shrink-0 text-[#0B6B3A] dark:text-[#6EE0A0]" aria-hidden="true" />
                <label htmlFor="academic-session-switcher" className="sr-only">
                  শিক্ষাবর্ষ পরিবর্তন করুন
                </label>
                <select
                  id="academic-session-switcher"
                  value={selectedAcademicYear}
                  onChange={(e) => setSelectedAcademicYear(e.target.value)}
                  className="cursor-pointer bg-transparent pr-1 text-[13px] font-bold text-[#064526] outline-none dark:text-[#7CE0A8]"
                >
                  {academicSessions.map((sess) => (
                    <option key={sess.id} value={sess.year}>
                      শিক্ষাবর্ষ {sess.year}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <ThemeToggleButton variant="compact" />

            <button
              type="button"
              onClick={() => setPwModalOpen(true)}
              title="নিজের পাসওয়ার্ড পরিবর্তন করুন"
              aria-label="নিজের পাসওয়ার্ড পরিবর্তন করুন"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#CFE0D6] bg-white text-[#064526] transition hover:bg-[#EDF8F1] dark:border-[#244234] dark:bg-[#13241D] dark:text-[#A7E6C1] dark:hover:bg-[#1B3429]"
            >
              <KeyRound className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 rounded-xl border border-[#CFE0D6] bg-[#F2F8F4] px-2.5 py-1.5 text-[13px] font-semibold text-[#064526] dark:border-[#254435] dark:bg-[#142A20] dark:text-[#7CE0A8]">
              {profile?.photoUrl && (
                <UserAvatarPhoto
                  src={profile.photoUrl}
                  name={profile.name || displayRoleLabel}
                  size="xs"
                />
              )}
              <span className="max-w-[160px] truncate">
                {profile?.name || profile?.email || displayRoleLabel}
              </span>
            </div>
          </div>
        </header>

        {/* Nested Route Outlet */}
        <main className="flex-1 overflow-y-auto p-5 sm:p-8 print:overflow-visible print:p-0">
          <div className="mx-auto w-full max-w-[1280px] print:max-w-none">
            <Outlet key={showSessionSwitcher ? selectedAcademicYear : 'default'} />
          </div>
        </main>
      </div>

      <SelfPasswordChangeModal
        open={pwModalOpen}
        onClose={() => setPwModalOpen(false)}
      />
    </div>
  );
}

