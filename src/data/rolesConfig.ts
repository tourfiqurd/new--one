export type PortalRoleId =
  | 'super-admin'
  | 'principal'
  | 'teacher'
  | 'student'
  | 'guardian';

export type PortalIconKey =
  | 'layout-dashboard'
  | 'building-2'
  | 'users-round'
  | 'megaphone'
  | 'shield-check'
  | 'layers'
  | 'user-cog'
  | 'graduation-cap'
  | 'clipboard-list'
  | 'file-pen'
  | 'badge-check'
  | 'file-spreadsheet'
  | 'settings'
  | 'book-open-check'
  | 'award'
  | 'notebook-pen'
  | 'trophy'
  | 'calendar-check'
  | 'user-check'
  | 'wallet'
  | 'banknote'
  | 'arrow-up-circle';

export interface PortalTab {
  slug: string;
  label: string;
  icon: PortalIconKey;
}

export interface PortalRoleConfig {
  id: PortalRoleId;
  label: string;
  subtitle: string;
  shortBadge: string;
  defaultTab: string;
  tabs: PortalTab[];
}

export const PORTAL_ROLES: PortalRoleConfig[] = [
  {
    id: 'super-admin',
    label: 'সুপার এডমিন',
    subtitle: 'প্ল্যাটফর্ম ও প্রতিষ্ঠান অনুমোদন',
    shortBadge: 'SA',
    defaultTab: 'overview',
    tabs: [
      {
        slug: 'overview',
        label: 'এডমিন ড্যাশবোর্ড (সারসংক্ষেপ)',
        icon: 'layout-dashboard',
      },
      {
        slug: 'institutions',
        label: 'প্রতিষ্ঠান অনুমোদন ও কন্ট্রোল',
        icon: 'building-2',
      },
      {
        slug: 'users',
        label: 'ইউজার ও পাসওয়ার্ড কন্ট্রোল',
        icon: 'users-round',
      },
      {
        slug: 'notices',
        label: 'সেন্ট্রাল নোটিশ বোর্ড',
        icon: 'megaphone',
      },
      {
        slug: 'audit-logs',
        label: 'অডিট ও নিরাপত্তা লগ',
        icon: 'shield-check',
      },
    ],
  },
  {
    id: 'principal',
    label: 'অধ্যক্ষ',
    subtitle: 'শ্রেণি, পরীক্ষা ও ফলাফল প্রকাশ',
    shortBadge: 'অ',
    defaultTab: 'overview',
    tabs: [
      {
        slug: 'overview',
        label: 'অধ্যক্ষ ড্যাশবোর্ড (স্কুল কন্ট্রোল)',
        icon: 'layout-dashboard',
      },
      {
        slug: 'classes',
        label: 'শ্রেণি, শাখা ও বিষয় নিয়ন্ত্রণ',
        icon: 'layers',
      },
      {
        slug: 'teachers',
        label: 'শিক্ষক ও ক্লাস-বিষয় বণ্টন',
        icon: 'user-cog',
      },
      {
        slug: 'students',
        label: 'শিক্ষার্থী ব্যবস্থাপনা ও ভর্তি',
        icon: 'graduation-cap',
      },
      {
        slug: 'exams',
        label: 'পরীক্ষা ও প্রবেশপত্র তৈরি',
        icon: 'clipboard-list',
      },
      {
        slug: 'marks',
        label: 'নম্বর এন্ট্রি ও ড্রাফট',
        icon: 'file-pen',
      },
      {
        slug: 'results',
        label: 'ফলাফল অনুমোদন ও প্রকাশ',
        icon: 'badge-check',
      },
      {
        slug: 'tabulation',
        label: 'ট্যাবুলেশন শিট ও মার্কশিট',
        icon: 'file-spreadsheet',
      },
      {
        slug: 'merit-list',
        label: 'মেধা তালিকা ও র‍্যাংকিং',
        icon: 'trophy',
      },
      {
        slug: 'student-attendance',
        label: 'শিক্ষার্থী উপস্থিতি',
        icon: 'calendar-check',
      },
      {
        slug: 'teacher-attendance',
        label: 'শিক্ষক উপস্থিতি',
        icon: 'user-check',
      },
      {
        slug: 'student-fees',
        label: 'শিক্ষার্থী ফি ও পেমেন্ট',
        icon: 'wallet',
      },
      {
        slug: 'teacher-salaries',
        label: 'শিক্ষক বেতন ও পেমেন্ট',
        icon: 'banknote',
      },
      {
        slug: 'promotion',
        label: 'শিক্ষার্থী প্রমোশন ও আপগ্রেড',
        icon: 'arrow-up-circle',
      },
      {
        slug: 'notices',
        label: 'প্রাতিষ্ঠানিক নোটিশ বোর্ড',
        icon: 'megaphone',
      },
      {
        slug: 'passwords',
        label: 'পাসওয়ার্ড রিসেট ও সহায়তা',
        icon: 'users-round',
      },
      {
        slug: 'secretaries',
        label: 'সেক্রেটারি ম্যানেজমেন্ট',
        icon: 'user-cog',
      },
      {
        slug: 'settings',
        label: '৪র্থ বিষয় ও স্কুল সেটিংস',
        icon: 'settings',
      },
      {
        slug: 'audit-logs',
        label: 'অডিট ও নিরাপত্তা লগ',
        icon: 'shield-check',
      },
    ],
  },
  {
    id: 'teacher',
    label: 'শিক্ষক',
    subtitle: 'নম্বর এন্ট্রি ও অ্যাসাইনমেন্ট',
    shortBadge: 'শি',
    defaultTab: 'overview',
    tabs: [
      {
        slug: 'overview',
        label: 'শিক্ষক ড্যাশবোর্ড (ক্লাস ও শাখা)',
        icon: 'layout-dashboard',
      },
      {
        slug: 'assignments',
        label: 'অ্যাসাইনমেন্ট ও হোমওয়ার্ক',
        icon: 'notebook-pen',
      },
      {
        slug: 'marks',
        label: 'নির্ধারিত বিষয়ের নম্বর এন্ট্রি',
        icon: 'file-pen',
      },
      {
        slug: 'student-attendance',
        label: 'শ্রেণির উপস্থিতি (Class Teacher)',
        icon: 'calendar-check',
      },
      {
        slug: 'teacher-attendance',
        label: 'আমার উপস্থিতি রিপোর্ট',
        icon: 'user-check',
      },
      {
        slug: 'notices',
        label: 'নোটিশ বোর্ড',
        icon: 'megaphone',
      },
    ],
  },
  {
    id: 'student',
    label: 'শিক্ষার্থী',
    subtitle: 'প্রবেশপত্র ও প্রকাশিত মার্কশিট',
    shortBadge: 'ছা',
    defaultTab: 'results',
    tabs: [
      {
        slug: 'results',
        label: 'আমার ফলাফল ও মার্কশিট',
        icon: 'award',
      },
      {
        slug: 'assignments',
        label: 'আমার অ্যাসাইনমেন্টসমূহ',
        icon: 'book-open-check',
      },
      {
        slug: 'notices',
        label: 'নোটিশ বোর্ড',
        icon: 'megaphone',
      },
    ],
  },
  {
    id: 'guardian',
    label: 'অভিভাবক',
    subtitle: 'প্রবেশপত্র ও প্রকাশিত মার্কশিট',
    shortBadge: 'অভ',
    defaultTab: 'results',
    tabs: [
      {
        slug: 'results',
        label: 'সন্তানের ফলাফল ও মার্কশিট',
        icon: 'award',
      },
      {
        slug: 'assignments',
        label: 'অ্যাসাইনমেন্ট ও হোমওয়ার্ক',
        icon: 'notebook-pen',
      },
      {
        slug: 'notices',
        label: 'নোটিশ বোর্ড',
        icon: 'megaphone',
      },
    ],
  },
];

export function getRoleConfig(roleId: string | undefined): PortalRoleConfig | undefined {
  if (!roleId) return undefined;
  return PORTAL_ROLES.find((role) => role.id === roleId);
}

export function getTabConfig(
  roleId: string | undefined,
  tabSlug: string | undefined
): PortalTab | undefined {
  const role = getRoleConfig(roleId);
  if (!role || !tabSlug) return undefined;
  return role.tabs.find((tab) => tab.slug === tabSlug);
}

export function getDefaultTabPath(roleId: PortalRoleId): string {
  const role = getRoleConfig(roleId);
  if (!role) return '/dashboard/super-admin/overview';
  return `/dashboard/${role.id}/${role.defaultTab}`;
}
