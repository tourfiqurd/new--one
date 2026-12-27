import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  LayoutGrid,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import type { ModalKind } from './Navbar';

type SidebarTab = 'overview' | 'students' | 'exams' | 'results';

interface DashboardPreviewProps {
  onOpenModal: (kind: ModalKind) => void;
}

const SIDEBAR_ITEMS: Array<{
  id: SidebarTab;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'overview', label: 'ওভারভিউ', icon: LayoutGrid },
  { id: 'students', label: 'শিক্ষার্থী', icon: GraduationCap },
  { id: 'exams', label: 'পরীক্ষা', icon: BookOpen },
  { id: 'results', label: 'ফলাফল', icon: TrendingUp },
];

const TAB_CONTENT: Record<
  SidebarTab,
  {
    eyebrow: string;
    heading: string;
    badge: string;
    highlights: Array<{ label: string; desc: string }>;
    moduleTitle: string;
    moduleSubtitle: string;
    steps: Array<{ title: string; detail: string; tag: string }>;
  }
> = {
  overview: {
    eyebrow: 'কেন্দ্রীয় ব্যবস্থাপনা',
    heading: 'এক পর্দায় প্রতিষ্ঠানের সকল কাজ',
    badge: 'শিক্ষাবর্ষভিত্তিক',
    highlights: [
      { label: 'শ্রেণি ও শাখা', desc: 'সমন্বিত কাঠামো' },
      { label: 'শিক্ষক বণ্টন', desc: 'বিষয়ভিত্তিক দায়িত্ব' },
      { label: 'ফলাফল প্রকাশ', desc: 'অনুমোদন প্রবাহ' },
    ],
    moduleTitle: 'মূল কর্মপ্রবাহ',
    moduleSubtitle: 'ধাপে ধাপে নিরাপদ পরিচালনা',
    steps: [
      {
        title: 'শিক্ষাবর্ষ ও শ্রেণি কাঠামো',
        detail: 'প্রতিটি শিক্ষাবর্ষের তথ্য সম্পূর্ণ আলাদা ও সংরক্ষিত',
        tag: 'সুরক্ষিত',
      },
      {
        title: 'ভূমিকাভিত্তিক প্রবেশাধিকার',
        detail: 'সুপার এডমিন, অধ্যক্ষ, শিক্ষক ও শিক্ষার্থী প্যানেল',
        tag: 'নিরাপদ লগইন',
      },
    ],
  },
  students: {
    eyebrow: 'শিক্ষার্থী ও শিক্ষক',
    heading: 'তালিকা ও অ্যাকাউন্ট ব্যবস্থাপনা',
    badge: 'তাৎক্ষণিক সক্রিয়',
    highlights: [
      { label: 'নতুন অ্যাকাউন্ট', desc: 'সরাসরি পাসওয়ার্ডসহ' },
      { label: 'ID কার্ড তৈরি', desc: 'একক ও বাল্ক PDF' },
      { label: 'শাখা বিন্যাস', desc: 'রোল ও শ্রেণি ভিত্তিক' },
    ],
    moduleTitle: 'অ্যাকাউন্ট নিরাপত্তা',
    moduleSubtitle: 'প্রতিটি ব্যবহারকারীর জন্য আলাদা লগইন',
    steps: [
      {
        title: 'সরাসরি অ্যাকাউন্ট সক্রিয়করণ',
        detail: 'ভর্তির সাথে সাথেই আলাদা ইমেইল ও পাসওয়ার্ড তৈরি হয়',
        tag: 'তাৎক্ষণিক',
      },
      {
        title: 'পাসওয়ার্ড রিসেট সুবিধা',
        detail: 'প্রয়োজনে অধ্যক্ষ বা অ্যাডমিন থেকে নিরাপদ রিসেট',
        tag: 'নিয়ন্ত্রিত',
      },
    ],
  },
  exams: {
    eyebrow: 'পরীক্ষা পরিচালনা',
    heading: 'কাস্টম নম্বর বণ্টন ও রুটিন',
    badge: 'নমনীয় নিয়ম',
    highlights: [
      { label: 'CQ ও MCQ', desc: 'আলাদা পাস নম্বর' },
      { label: 'ব্যবহারিক', desc: 'পত্রভিত্তিক হিসাব' },
      { label: 'খসড়া সংরক্ষণ', desc: 'শিক্ষকের নম্বর এন্ট্রি' },
    ],
    moduleTitle: 'পরীক্ষার ধাপসমূহ',
    moduleSubtitle: 'তৈরি থেকে অনুমোদন পর্যন্ত',
    steps: [
      {
        title: 'বিষয়ভিত্তিক শিক্ষক বরাদ্দ',
        detail: 'প্রতিটি শিক্ষক শুধু নিজের বিষয়ের নম্বর দেবেন',
        tag: 'নিয়ন্ত্রিত',
      },
      {
        title: 'অনুপূর্ণ নম্বর শনাক্তকরণ',
        detail: 'চূড়ান্ত প্রকাশের আগে বাকি তালিকা দেখায়',
        tag: 'স্বয়ংক্রিয়',
      },
    ],
  },
  results: {
    eyebrow: 'ট্যাবুলেশন ও মার্কশিট',
    heading: 'ডাইনামিক রেজাল্ট কার্ড বিল্ডার',
    badge: 'A4 প্রিন্ট',
    highlights: [
      { label: '১ম ও ২য় পত্র', desc: 'স্বয়ংক্রিয় সমন্বয়' },
      { label: '৪র্থ বিষয়', desc: 'বোনাস পয়েন্ট নিয়ম' },
      { label: 'বাল্ক ডাউনলোড', desc: 'শ্রেণি ও শাখা ভিত্তিক' },
    ],
    moduleTitle: 'ফলাফল প্রকাশ',
    moduleSubtitle: 'শিক্ষার্থীর ড্যাশবোর্ডে সরাসরি প্রদর্শন',
    steps: [
      {
        title: 'একক ও বাল্ক মার্কশিট',
        detail: 'অধ্যক্ষ ও শিক্ষার্থীর প্যানেলে একই ডিজাইন',
        tag: 'প্রিন্ট প্রস্তুত',
      },
      {
        title: 'একাধিক পরীক্ষার সমন্বয়',
        detail: 'শতকরা ওজন নির্ধারণ করে চূড়ান্ত GPA',
        tag: 'কনফিগারযোগ্য',
      },
    ],
  },
};

export function DashboardPreview({ onOpenModal }: DashboardPreviewProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>('overview');
  const view = TAB_CONTENT[activeTab];

  return (
    <div className="relative mx-auto w-full max-w-[630px] pt-6 pb-8 lg:ml-auto lg:mr-0 lg:pt-4 lg:pb-10">
      <div
        aria-hidden="true"
        className="hero-ring absolute left-1/2 top-1/2 hidden h-[490px] w-[490px] -translate-x-1/2 -translate-y-1/2 sm:block"
      />
      <div
        aria-hidden="true"
        className="hero-ring absolute left-1/2 top-1/2 hidden h-[610px] w-[610px] -translate-x-1/2 -translate-y-1/2 lg:block"
      />

      <div className="relative">
        <div
          className="mockup-tilt relative overflow-hidden rounded-[22px] border border-[#DCE5DF] bg-white shadow-[0_28px_65px_-22px_rgba(6,69,38,0.18),0_10px_24px_-12px_rgba(14,27,42,0.08)] dark:border-[#233D30] dark:bg-[#112019] dark:shadow-[0_28px_65px_-22px_rgba(0,0,0,0.6)]"
          data-testid="dashboard-preview-window"
        >
          {/* Window header */}
          <div className="relative flex h-[40px] items-center border-b border-[#EBF0EC] bg-[#FAFCFA] px-4 dark:border-[#233D30] dark:bg-[#0E1B15]">
            <div className="flex items-center gap-[6px]" aria-hidden="true">
              <span className="h-[8px] w-[8px] rounded-full bg-[#ED867C]" />
              <span className="h-[8px] w-[8px] rounded-full bg-[#EFC357]" />
              <span className="h-[8px] w-[8px] rounded-full bg-[#53BE81]" />
            </div>
            <div className="mx-auto rounded-full border border-[#E5ECE7] bg-[#F1F5F2] px-6 py-[3px] text-[10.5px] font-semibold text-[#5B6B64] dark:border-[#254134] dark:bg-[#162A21] dark:text-[#9CB4A7]">
              একাডেমিয়া পোর্টাল
            </div>
            <div className="w-[36px]" />
          </div>

          <div className="flex min-h-[372px] flex-col sm:flex-row">
            <aside className="flex shrink-0 flex-row items-center justify-between gap-2 border-b border-[#ECF1EE] bg-[#F8FAF8] px-3 py-2.5 dark:border-[#233D30] dark:bg-[#0E1B15] sm:w-[148px] sm:flex-col sm:items-stretch sm:border-r sm:border-b-0 sm:px-3 sm:py-4">
              <div className="flex flex-row items-center gap-2 sm:flex-col sm:items-stretch sm:gap-5">
                <div className="hidden items-center gap-2 px-1 sm:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#064526] text-white dark:bg-[#118248]">
                    <BookOpen className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </span>
                  <span className="font-display text-[13.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    একাডেমিয়া
                  </span>
                </div>

                <div className="flex flex-row gap-1 sm:flex-col sm:gap-1.5" role="tablist" aria-label="প্ল্যাটফর্ম মডিউল">
                  {SIDEBAR_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(item.id)}
                        className={`flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[10px] px-2.5 py-2 text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0B6B3A] ${
                          isActive
                            ? 'bg-[#D8F0E0] font-bold text-[#064526] dark:bg-[#163827] dark:text-[#7CE0A8]'
                            : 'font-medium text-[#5A6B63] hover:bg-[#EDF5F0] hover:text-[#1A2B23] dark:text-[#9CB4A7] dark:hover:bg-[#162A21] dark:hover:text-[#EAF4EE]'
                        }`}
                      >
                        <Icon className="h-[14px] w-[14px] shrink-0" strokeWidth={isActive ? 2.2 : 1.9} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="hidden items-center gap-1.5 px-2 pt-3 text-[10px] font-medium text-[#6B7B74] dark:text-[#84A192] sm:flex">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#497B60] dark:text-[#6EE0A0]" strokeWidth={2} />
                <span className="truncate">সুরক্ষিত প্রবেশ</span>
              </div>
            </aside>

            <div className="flex flex-1 flex-col justify-between bg-white px-5 py-4 dark:bg-[#112019]">
              <div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[10.5px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      {view.eyebrow}
                    </p>
                    <h2 className="mt-0.5 font-display text-[17.5px] font-extrabold leading-tight text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[18.5px]">
                      {view.heading}
                    </h2>
                  </div>
                  <span className="shrink-0 whitespace-nowrap rounded-md bg-[#EDF8F1] px-2 py-0.5 text-[10px] font-bold text-[#064526] dark:bg-[#163426] dark:text-[#7CE0A8]">
                    {view.badge}
                  </span>
                </div>

                <div className="my-3.5 h-px w-full bg-[#EEF2EF] dark:bg-[#233D30]" />

                <div className="grid grid-cols-3 gap-2.5">
                  {view.highlights.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-[12px] border border-[#E5ECE7] bg-[#FAFBF9] px-3 py-3 dark:border-[#233D30] dark:bg-[#162A21]"
                    >
                      <p className="text-[11.5px] font-bold leading-snug text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-[#5B6C64] dark:text-[#9CB4A7]">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 overflow-hidden rounded-[12px] border border-[#E5ECE7] bg-white dark:border-[#233D30] dark:bg-[#0E1B15]">
                  <div className="flex items-center justify-between border-b border-[#EEF2EF] px-3.5 py-2.5 dark:border-[#233D30]">
                    <div>
                      <p className="text-[12.5px] font-bold leading-tight text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {view.moduleTitle}
                      </p>
                      <p className="text-[9.5px] text-[#74837C] dark:text-[#84A192]">
                        {view.moduleSubtitle}
                      </p>
                    </div>
                    <ClipboardCheck className="h-4 w-4 text-[#0B6B3A] dark:text-[#6EE0A0]" />
                  </div>

                  <div className="divide-y divide-[#F0F4F1] dark:divide-[#1E352A]">
                    {view.steps.map((step) => (
                      <div
                        key={step.title}
                        className="flex items-center justify-between gap-3 px-3.5 py-3 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            {step.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[#5A6A63] dark:text-[#9CB4A7]">
                            {step.detail}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center rounded-[6px] bg-[#D7F3E0] px-2 py-[2px] text-[9.5px] font-bold text-[#096937] dark:bg-[#163827] dark:text-[#7CE0A8]">
                          {step.tag}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 text-[10.5px] font-medium text-[#5B6B64] dark:text-[#9CB4A7]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0B6B3A] dark:text-[#6EE0A0]" strokeWidth={2} />
                  <span>নিরাপদ পাসওয়ার্ড ও ভূমিকাভিত্তিক অ্যাক্সেস</span>
                </span>
                <button
                  type="button"
                  onClick={() => onOpenModal('login')}
                  className="cursor-pointer whitespace-nowrap font-bold text-[#064526] hover:underline dark:text-[#6EE0A0]"
                >
                  লগইন করুন
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="animate-float-slow absolute -right-1 -top-4 z-20 hidden items-center gap-2.5 rounded-[16px] border border-[#E1EAE4] bg-white px-3.5 py-2.5 shadow-[0_14px_30px_-10px_rgba(6,69,38,0.16)] dark:border-[#233D30] dark:bg-[#162A21] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.5)] sm:-right-9 sm:-top-7 sm:flex sm:px-4 sm:py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#DCF2E4] text-[#0B6B3A] dark:bg-[#1E4431] dark:text-[#7CE0A8] sm:h-9 sm:w-9">
            <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          <div className="leading-tight">
            <p className="whitespace-nowrap text-[12.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[13px]">
              সুরক্ষিত অ্যাকাউন্ট
            </p>
            <p className="mt-0.5 whitespace-nowrap text-[10.5px] font-medium text-[#6A7972] dark:text-[#9CB4A7]">
              অনুমোদনভিত্তিক প্রবেশ
            </p>
          </div>
        </div>

        <div className="animate-float-delayed absolute -bottom-5 -left-1 z-20 hidden items-center gap-2.5 rounded-[16px] border border-[#E1EAE4] bg-white px-3.5 py-2.5 shadow-[0_14px_30px_-10px_rgba(14,27,42,0.14)] dark:border-[#233D30] dark:bg-[#162A21] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.5)] sm:-bottom-5 sm:-left-10 sm:flex sm:px-4 sm:py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#F7EECA] font-latin text-[12.5px] font-bold text-[#7A5710] dark:bg-[#3A3012] dark:text-[#F5D678]">
            A+
          </span>
          <div className="leading-tight">
            <p className="whitespace-nowrap text-[12.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[13px]">
              বোর্ড স্কেল <span className="font-latin">GPA</span>
            </p>
            <p className="mt-0.5 whitespace-nowrap text-[10.5px] font-medium text-[#6A7972] dark:text-[#9CB4A7]">
              সমন্বিত মার্কশিট
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
