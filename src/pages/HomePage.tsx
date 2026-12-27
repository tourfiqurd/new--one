import { ArrowRight, Check, Sparkles, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CampusAndFeatures } from '../components/CampusAndFeatures';
import { DashboardPreview } from '../components/DashboardPreview';
import { FaqAndFooter } from '../components/FaqAndFooter';
import { InteractiveRoleDemo } from '../components/InteractiveRoleDemo';
import { Navbar, type ModalKind } from '../components/Navbar';
import { PreviewModal } from '../components/PreviewModal';
import { TranscriptSpotlight } from '../components/TranscriptSpotlight';
import type { RoleId } from '../data/academiaData';

export function HomePage() {
  const navigate = useNavigate();
  const [activeModal, setActiveModal] = useState<ModalKind | null>(null);
  const [activeRole, setActiveRole] = useState<RoleId>('principal');

  const handleAction = (kind: ModalKind) => {
    if (kind === 'login') {
      navigate('/login');
      return;
    }
    if (kind === 'register') {
      navigate('/register');
      return;
    }
    setActiveModal(kind);
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#FAFBF7] text-[#0E1B2A] transition-colors dark:bg-[#0B1510] dark:text-[#EAF4EE]">
      <Navbar onOpenModal={handleAction} />

      <main id="main-content" className="w-full">
        {/* Hero Section */}
        <section
          id="home"
          aria-label="একাডেমিয়া প্রধান পরিচিতি"
          className="hero-radial-backdrop relative flex min-h-[calc(100vh-115px)] w-full scroll-mt-28 items-center"
        >
          <div className="mx-auto grid w-full max-w-[1260px] grid-cols-1 items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-10 lg:py-12">
            <div className="max-w-[610px]">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#CBE6D6] bg-[#E2F3E8] px-4 py-1.5 text-[13px] font-semibold text-[#0B5932] dark:border-[#27513C] dark:bg-[#143022] dark:text-[#7CE0A8]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#0B6B3A] dark:text-[#7CE0A8]" strokeWidth={2.2} />
                <span>বাংলাদেশের শিক্ষা প্রতিষ্ঠানের জন্য</span>
              </div>

              <h1 className="mt-6 font-display text-[38px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#0E1B2A] sm:text-[48px] lg:text-[53px] xl:text-[57px] dark:text-[#F0F8F3]">
                <span className="block lg:whitespace-nowrap">পরীক্ষা থেকে</span>
                <span className="block lg:whitespace-nowrap">
                  ফলাফল—<span className="text-[#066B38] dark:text-[#5FD995]">সবই হোক</span>
                </span>
                <span className="block lg:whitespace-nowrap">নির্ভুল, এক প্ল্যাটফর্মে।</span>
              </h1>

              <p className="mt-5 max-w-[515px] text-[16px] leading-[1.68] text-[#4C5E56] sm:text-[17px] dark:text-[#A9C2B4]">
                পরীক্ষা পরিচালনা, নম্বর এন্ট্রি ও শাখাভিত্তিক ফলাফল প্রকাশ—প্রতিটি ধাপ থাকুক আরও সহজ, স্বচ্ছ ও সমন্বিত।
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] bg-[#064526] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_22px_-10px_rgba(6,69,38,0.6)] transition-colors hover:bg-[#095530] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064526] dark:bg-[#0E7A43] dark:hover:bg-[#118C4E]"
                >
                  বিনামূল্যে শুরু করুন
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] border border-[#D4DFD8] bg-white px-5 py-3.5 text-[15px] font-semibold text-[#0E1B2A] shadow-[0_4px_12px_-6px_rgba(14,27,42,0.12)] transition-colors hover:border-[#B8CBC0] hover:bg-[#F7FAF8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B6B3A] dark:border-[#294A3A] dark:bg-[#12241C] dark:text-[#EAF4EE] dark:hover:bg-[#193327]"
                >
                  <Users className="h-4 w-4 text-[#1E2E27] dark:text-[#7CE0A8]" strokeWidth={2} />
                  পোর্টালে লগইন করুন
                </button>
              </div>

              <div className="mt-6 flex items-center gap-2.5 text-[13px] font-medium text-[#5B6C64] dark:text-[#9CB4A7]">
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E1F3E7] text-[#0B6B3A] dark:bg-[#163626] dark:text-[#7CE0A8]"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <p>
                  <span>ভূমিকাভিত্তিক নিরাপদ প্রবেশ</span>
                  <span className="mx-2 text-[#98AAA0] dark:text-[#4D6B5B]">·</span>
                  <span>স্বয়ংক্রিয় রেজাল্ট ও মেধা তালিকা</span>
                </p>
              </div>

              <a
                href="#how-it-works"
                className="group mt-7 inline-flex items-center gap-2.5 text-[14px] font-bold text-[#064526] transition-colors hover:text-[#0B6B3A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B6B3A] dark:text-[#6EE0A0] dark:hover:text-[#9BEBC0]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E1F3E7] text-[#064526] transition-transform duration-200 group-hover:translate-x-0.5 dark:bg-[#163626] dark:text-[#7CE0A8]"
                >
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                </span>
                <span>কীভাবে কাজ করে দেখুন</span>
              </a>
            </div>

            <DashboardPreview onOpenModal={handleAction} />
          </div>
        </section>

        <CampusAndFeatures onOpenModal={handleAction} />

        <InteractiveRoleDemo
          activeRole={activeRole}
          onChangeRole={setActiveRole}
          onOpenModal={handleAction}
        />

        <TranscriptSpotlight onOpenModal={handleAction} />

        <FaqAndFooter onOpenModal={handleAction} />
      </main>

      <PreviewModal kind={activeModal} onClose={() => setActiveModal(null)} />
    </div>
  );
}
