import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  CAMPUS_PILLARS,
  CORE_FEATURES,
  HERO_STATS,
  WORKFLOW_STEPS,
} from '../data/academiaData';
import type { ModalKind } from './Navbar';

interface CampusAndFeaturesProps {
  onOpenModal: (kind: ModalKind) => void;
}

const FEATURE_ICONS = [
  ClipboardCheck,
  FileSpreadsheet,
  BookOpen,
  GraduationCap,
  Layers,
  ShieldCheck,
];

const PILLAR_ICONS = [CalendarClock, Users, ShieldCheck];

export function CampusAndFeatures({ onOpenModal }: CampusAndFeaturesProps) {
  return (
    <>
      {/* Trust Stats Strip */}
      <section
        aria-label="প্ল্যাটফর্মের মূল পরিসংখ্যান"
        className="w-full border-y border-[#E3ECE6] bg-white dark:border-[#233D30] dark:bg-[#0E1B15]"
      >
        <div className="mx-auto flex max-w-[1260px] flex-col items-start justify-between gap-8 px-5 py-10 sm:px-8 lg:flex-row lg:items-center">
          <p className="max-w-[320px] font-display text-[20px] font-bold leading-snug text-[#0E1B2A] dark:text-[#EAF4EE]">
            একটি প্রতিষ্ঠানের প্রতিটি গুরুত্বপূর্ণ ধাপে
          </p>

          <div className="grid w-full grid-cols-3 gap-4 sm:gap-10 lg:w-auto lg:min-w-[540px]">
            {HERO_STATS.map((stat, idx) => (
              <div
                key={stat.label}
                className={
                  idx > 0
                    ? 'border-l border-[#E3ECE6] pl-4 dark:border-[#233D30] sm:pl-10'
                    : ''
                }
              >
                <p className="tabular-nums font-display text-[32px] font-extrabold leading-none text-[#064526] dark:text-[#6EE0A0] sm:text-[38px]">
                  {stat.value}
                </p>
                <p className="mt-2 text-[13px] font-medium text-[#52645C] dark:text-[#9CB4A7] sm:text-[14px]">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Integrated Campus Section */}
      <section
        id="about"
        className="w-full scroll-mt-28 bg-[#FAFBF7] py-20 dark:bg-[#0B1510] sm:py-24"
      >
        <div className="mx-auto max-w-[1260px] px-5 sm:px-8">
          <div className="max-w-[680px]">
            <p className="text-[13px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
              একটি সমন্বিত ক্যাম্পাস
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[40px]">
              দেশের শিক্ষা প্রতিষ্ঠানের বাস্তব কর্মপ্রবাহ
            </h2>
            <p className="mt-3.5 text-[16px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7] sm:text-[17px]">
              শ্রেণিকক্ষ থেকে পরীক্ষার হল এবং কেন্দ্রীয় ফলাফল প্রকাশ পর্যন্ত—একটি গুছানো অভিজ্ঞতা।
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {CAMPUS_PILLARS.map((pillar, idx) => {
              const Icon = PILLAR_ICONS[idx] ?? ShieldCheck;
              return (
                <article
                  key={pillar.id}
                  className="flex flex-col justify-between rounded-[20px] border border-[#DCE5DF] bg-white p-6 transition-colors hover:border-[#B6CFC0] dark:border-[#233D30] dark:bg-[#112019] dark:hover:border-[#345C48]"
                >
                  {/* Visual mini preview panel */}
                  <div className="rounded-[14px] border border-[#E7EFEA] bg-[#F5FAF7] p-4 dark:border-[#233D30] dark:bg-[#162A21]">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#064526] text-white dark:bg-[#118248]">
                          <Icon className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <div className="leading-tight">
                          <p className="text-[12.5px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                            {pillar.visualTag}
                          </p>
                          <p className="text-[10.5px] text-[#5B6B64] dark:text-[#9CB4A7]">
                            {pillar.visualSub}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 space-y-2">
                      {pillar.rows.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#E4ECE7] bg-white px-3 py-2 text-[11.5px] dark:border-[#254134] dark:bg-[#112019]"
                        >
                          <span className="truncate font-semibold text-[#1B2B25] dark:text-[#DCECE3]">
                            {row.label}
                          </span>
                          <span className="shrink-0 font-medium text-[#0B6B3A] dark:text-[#6EE0A0]">
                            {row.meta}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-6">
                    <p className="text-[12px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      {pillar.number}
                    </p>
                    <h3 className="mt-1.5 font-display text-[21px] font-bold leading-snug text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-[14.5px] leading-[1.65] text-[#51625A] dark:text-[#9CB4A7]">
                      {pillar.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Core Features Section */}
      <section
        id="features"
        className="w-full scroll-mt-28 border-t border-[#E6EEE9] bg-white py-20 dark:border-[#233D30] dark:bg-[#0E1B15] sm:py-24"
      >
        <div className="mx-auto max-w-[1260px] px-5 sm:px-8">
          <div className="mx-auto max-w-[660px] text-center">
            <p className="text-[13px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
              প্রতিষ্ঠানের কাজ সহজ করতে
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[40px]">
              সবকিছু যা একটি প্রতিষ্ঠানের দরকার
            </h2>
            <p className="mt-3.5 text-[16px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7] sm:text-[17px]">
              ছয়টি মূল সুবিধা, একটি প্ল্যাটফর্মে—পরিকল্পনা থেকে ফলাফল প্রকাশ পর্যন্ত।
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_FEATURES.map((feature, idx) => {
              const Icon = FEATURE_ICONS[idx] ?? BookOpen;
              return (
                <article
                  key={feature.num}
                  className="group rounded-[18px] border border-[#E0E9E3] bg-[#FCFDFC] p-6 transition-colors hover:border-[#A8C9B5] hover:bg-[#F7FBF8] dark:border-[#233D30] dark:bg-[#112019] dark:hover:border-[#3A6A52] dark:hover:bg-[#162A21]"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F3E9] text-[#064526] transition-colors group-hover:bg-[#064526] group-hover:text-white dark:bg-[#163426] dark:text-[#6EE0A0] dark:group-hover:bg-[#118248] dark:group-hover:text-white">
                      <Icon className="h-5 w-5" strokeWidth={2} />
                    </span>
                    <span className="tabular-nums font-display text-[15px] font-bold text-[#6E8479] dark:text-[#6F8E7E]">
                      {feature.num}
                    </span>
                  </div>

                  <h3 className="mt-5 font-display text-[20px] font-bold leading-snug text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-[14.5px] leading-[1.68] text-[#51625A] dark:text-[#9CB4A7]">
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4-Step Workflow Section */}
      <section
        id="how-it-works"
        className="w-full scroll-mt-28 border-t border-[#E3ECE6] bg-[#F2F7F3] py-20 dark:border-[#233D30] dark:bg-[#0B1510] sm:py-24"
      >
        <div className="mx-auto max-w-[1260px] px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-[620px]">
              <p className="text-[13px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                সহজ কর্মপ্রবাহ
              </p>
              <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[40px]">
                নিবন্ধন থেকে ফলাফল প্রকাশ—চারটি ধাপে
              </h2>
              <p className="mt-3 text-[16px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7]">
                একটি পরিষ্কার প্রক্রিয়ায় গুছিয়ে নিন প্রতিষ্ঠানের একাডেমিক কাজ।
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
              <button
                type="button"
                onClick={() => onOpenModal('register')}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] bg-[#064526] px-6 py-3 text-[14.5px] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(6,69,38,0.5)] transition-colors hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
              >
                বিনামূল্যে শুরু করুন
                <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <p className="text-[12px] font-medium text-[#5A6C63] dark:text-[#9CB4A7]">
                এই প্রিভিউতে কোনো তথ্য জমা হয় না।
              </p>
            </div>
          </div>

          <div className="relative mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step) => (
              <article
                key={step.num}
                className="relative flex flex-col justify-between rounded-[18px] border border-[#DCE6DF] bg-white p-6 dark:border-[#233D30] dark:bg-[#112019]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums flex h-10 w-10 items-center justify-center rounded-xl bg-[#064526] font-display text-[15px] font-bold text-white dark:bg-[#118248]">
                      {step.num}
                    </span>
                    {step.badge ? (
                      <span className="text-[12px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                        {step.badge}
                      </span>
                    ) : (
                      <span className="text-[12px] font-semibold text-[#6E8077] dark:text-[#84A192]">
                        {step.stepLabel}
                      </span>
                    )}
                  </div>

                  <p className="mt-5 text-[12px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                    {step.stepLabel}
                  </p>
                  <h3 className="mt-1 font-display text-[20px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.65] text-[#52645C] dark:text-[#9CB4A7]">
                    {step.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
