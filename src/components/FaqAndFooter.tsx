import { ArrowRight, BookOpen, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { FAQ_ITEMS } from '../data/academiaData';
import type { ModalKind } from './Navbar';

interface FaqAndFooterProps {
  onOpenModal: (kind: ModalKind) => void;
}

export function FaqAndFooter({ onOpenModal }: FaqAndFooterProps) {
  const [openId, setOpenId] = useState<string | null>('faq-1');

  return (
    <>
      {/* FAQ Section */}
      <section
        id="faq"
        className="w-full scroll-mt-28 border-t border-[#E6EEE9] bg-white py-20 dark:border-[#233D30] dark:bg-[#0E1B15] sm:py-24"
      >
        <div className="mx-auto grid max-w-[1260px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <p className="text-[13px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
              আপনার প্রশ্ন
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[40px]">
              সাধারণ জিজ্ঞাসা
            </h2>
            <p className="mt-3 text-[16px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7]">
              প্ল্যাটফর্ম, অ্যাকাউন্ট নিরাপত্তা ও ফলাফল ব্যবস্থাপনা সম্পর্কিত সাধারণ প্রশ্নোত্তর।
            </p>

            <div className="mt-7 rounded-[16px] border border-[#DDE8E1] bg-[#F4F9F6] p-5 dark:border-[#233D30] dark:bg-[#112019]">
              <p className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                আরও জানতে চান?
              </p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#4E6057] dark:text-[#9CB4A7]">
                প্রতিষ্ঠান নিবন্ধন ও কর্মপ্রবাহ দেখে নিন।
              </p>
              <a
                href="#how-it-works"
                className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#064526] hover:text-[#0B6B3A] dark:text-[#6EE0A0] dark:hover:text-[#98E8B9]"
              >
                কীভাবে কাজ করে দেখুন
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="divide-y divide-[#E4ECE7] overflow-hidden rounded-[20px] border border-[#E0E9E3] bg-[#FCFDFC] dark:divide-[#1E352A] dark:border-[#233D30] dark:bg-[#112019]">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-[#F5FAF7] dark:hover:bg-[#162A21]"
                  >
                    <span className="font-display text-[17px] font-bold leading-snug text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#0B6B3A] transition-transform duration-200 dark:text-[#6EE0A0] ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-[15px] leading-[1.7] text-[#4C5E56] dark:text-[#9CB4A7]">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Dark Forest Green CTA Banner */}
      <section className="w-full bg-white px-5 pb-20 dark:bg-[#0E1B15] sm:px-8">
        <div className="relative mx-auto max-w-[1260px] overflow-hidden rounded-[28px] bg-[#043F22] px-6 py-16 text-center text-white shadow-sm dark:border dark:border-[#1E4B35] sm:px-12 sm:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full bg-[#0C6A3B]/40 blur-3xl"
          />

          <div className="relative mx-auto max-w-[680px]">
            <p className="text-[13px] font-bold text-[#F1D57A]">আপনার প্রতিষ্ঠানের জন্য</p>
            <h2 className="mt-2.5 font-display text-[32px] font-extrabold leading-[1.15] tracking-[-0.02em] sm:text-[42px]">
              আজই ফলাফল ব্যবস্থাপনাকে আরও গুছিয়ে নিন
            </h2>
            <p className="mx-auto mt-4 max-w-[540px] text-[16px] leading-[1.7] text-[#D7EAE0]">
              কাগজের ট্যাবুলেশনের ভুল ও সময়ক্ষেপণ কমিয়ে আনুন—একটি সমন্বিত ডিজিটাল কর্মপ্রবাহে।
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => onOpenModal('register')}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] bg-white px-6 py-3.5 text-[15px] font-bold text-[#043F22] shadow-sm transition-colors hover:bg-[#EDF7F1]"
              >
                প্রতিষ্ঠান নিবন্ধন করুন
                <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => onOpenModal('login')}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] border border-white/30 bg-white/10 px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-white/20"
              >
                পোর্টালে লগইন করুন
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full border-t border-[#E3ECE6] bg-[#FAFBF7] text-[#1B2B25] dark:border-[#233D30] dark:bg-[#0B1510] dark:text-[#DCECE3]">
        <div className="mx-auto max-w-[1260px] px-5 py-16 sm:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
            <div>
              <a href="#home" className="inline-flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#064526] text-white dark:bg-[#118248]">
                  <BookOpen className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="font-display text-[20px] font-bold text-[#064526] dark:text-[#6EE0A0]">
                    একাডেমিয়া
                  </span>
                  <span className="text-[11px] font-medium text-[#5B6B64] dark:text-[#9CB4A7]">
                    শিক্ষা প্রতিষ্ঠানের ডিজিটাল সঙ্গী
                  </span>
                </span>
              </a>
              <p className="mt-4 max-w-[360px] text-[14px] leading-[1.7] text-[#52645C] dark:text-[#9CB4A7]">
                বাংলাদেশের স্কুল, কলেজ ও মাদ্রাসার জন্য পরীক্ষা, নম্বর এন্ট্রি, ট্যাবুলেশন ও ডিজিটাল মার্কশিট ব্যবস্থাপনার সমন্বিত প্ল্যাটফর্ম।
              </p>
            </div>

            <div>
              <h3 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                প্ল্যাটফর্ম
              </h3>
              <ul className="mt-4 space-y-2.5 text-[14px] text-[#4E6057] dark:text-[#9CB4A7]">
                <li>
                  <a href="#home" className="hover:text-[#064526] dark:hover:text-[#6EE0A0]">
                    হোম
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-[#064526] dark:hover:text-[#6EE0A0]">
                    সুবিধাসমূহ
                  </a>
                </li>
                <li>
                  <a href="#roles" className="hover:text-[#064526] dark:hover:text-[#6EE0A0]">
                    ভূমিকাসমূহ
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('register')}
                    className="cursor-pointer hover:text-[#064526] dark:hover:text-[#6EE0A0]"
                  >
                    প্রতিষ্ঠান নিবন্ধন
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-[16px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                প্রতিষ্ঠান
              </h3>
              <ul className="mt-4 space-y-2.5 text-[14px] text-[#4E6057] dark:text-[#9CB4A7]">
                <li>
                  <a href="#about" className="hover:text-[#064526] dark:hover:text-[#6EE0A0]">
                    আমাদের সম্পর্কে
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[#064526] dark:hover:text-[#6EE0A0]">
                    সাধারণ জিজ্ঞাসা
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[#064526] dark:hover:text-[#6EE0A0]">
                    কীভাবে কাজ করে
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('login')}
                    className="cursor-pointer hover:text-[#064526] dark:hover:text-[#6EE0A0]"
                  >
                    ড্যাশবোর্ড লগইন
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#E3ECE6] pt-6 text-[13px] text-[#5B6C64] dark:border-[#233D30] dark:text-[#84A192] sm:flex-row sm:items-center">
            <p>© ২০২৬ একাডেমিয়া। সর্বস্বত্ব সংরক্ষিত।</p>
            <p>নিরাপদ অ্যাকাউন্ট ও ভূমিকাভিত্তিক প্রবেশাধিকার সুরক্ষিত।</p>
          </div>
        </div>
      </footer>
    </>
  );
}
