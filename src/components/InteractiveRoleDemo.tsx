import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { ROLE_DASHBOARDS, type RoleId } from '../data/academiaData';
import type { ModalKind } from './Navbar';

interface InteractiveRoleDemoProps {
  activeRole: RoleId;
  onChangeRole: (role: RoleId) => void;
  onOpenModal: (kind: ModalKind) => void;
}

const ROLE_ORDER: RoleId[] = ['super-admin', 'principal', 'teacher', 'guardian'];

export function InteractiveRoleDemo({
  activeRole,
  onChangeRole,
  onOpenModal,
}: InteractiveRoleDemoProps) {
  const config = ROLE_DASHBOARDS[activeRole];

  return (
    <section
      id="roles"
      className="w-full scroll-mt-28 border-t border-[#E6EEE9] bg-white py-20 dark:border-[#233D30] dark:bg-[#0E1B15] sm:py-24"
    >
      <div className="mx-auto max-w-[1260px] px-5 sm:px-8">
        <div className="mx-auto max-w-[680px] text-center">
          <p className="text-[13px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
            ভূমিকাভিত্তিক ব্যবস্থা
          </p>
          <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[40px]">
            প্রতিটি ভূমিকার জন্য নিবেদিত ড্যাশবোর্ড
          </h2>
          <p className="mt-3 text-[16px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7]">
            ব্যবহারকারীর দায়িত্ব অনুযায়ী আলাদা প্রবেশাধিকার, নিরাপত্তা ও কাজের সুবিধা।
          </p>
        </div>

        <div className="mt-9 flex justify-center">
          <div
            role="tablist"
            aria-label="ব্যবহারকারীর ভূমিকা"
            className="inline-flex max-w-full flex-wrap justify-center gap-1.5 rounded-[16px] border border-[#DCE6DF] bg-[#F4F8F5] p-1.5 dark:border-[#233D30] dark:bg-[#162A21]"
          >
            {ROLE_ORDER.map((roleId) => {
              const role = ROLE_DASHBOARDS[roleId];
              const isActive = activeRole === roleId;
              return (
                <button
                  key={roleId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onChangeRole(roleId)}
                  className={`cursor-pointer whitespace-nowrap rounded-[12px] px-4 py-2.5 text-[14px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B6B3A] sm:px-5 ${
                    isActive
                      ? 'bg-[#064526] text-white shadow-[0_6px_14px_-6px_rgba(6,69,38,0.5)] dark:bg-[#118248]'
                      : 'text-[#394A42] hover:bg-white hover:text-[#064526] dark:text-[#BFD3C8] dark:hover:bg-[#112019] dark:hover:text-[#7CE0A8]'
                  }`}
                >
                  {role.tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-[1040px] overflow-hidden rounded-[22px] border border-[#DCE5DF] bg-[#FAFBF9] shadow-[0_24px_60px_-28px_rgba(6,69,38,0.16)] dark:border-[#233D30] dark:bg-[#0B1510]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EDE7] bg-white px-5 py-3.5 dark:border-[#233D30] dark:bg-[#112019] sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ED867C]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#EFC357]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#53BE81]" />
              </div>
              <span className="text-[12.5px] font-medium text-[#5B6C64] dark:text-[#9CB4A7]">
                {config.breadcrumb}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
              <ShieldCheck className="h-3.5 w-3.5" />
              অনুমোদনভিত্তিক প্রবেশ
            </span>
          </div>

          <div className="p-5 sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h3 className="font-display text-[24px] font-extrabold text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[28px]">
                  {config.title}
                </h3>
                <p className="mt-1 text-[15px] text-[#4E6057] dark:text-[#9CB4A7]">
                  {config.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenModal('login')}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#064526] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
              >
                পোর্টালে লগইন করুন
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {config.highlights.map((item) => (
                <div
                  key={item.title}
                  className="rounded-[16px] border border-[#E0E9E3] bg-white p-5 dark:border-[#233D30] dark:bg-[#112019]"
                >
                  <p className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                    {item.title}
                  </p>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5B6C64] dark:text-[#9CB4A7]">
                    {item.note}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 overflow-hidden rounded-[16px] border border-[#E0E9E3] bg-white dark:border-[#233D30] dark:bg-[#112019]">
              <div className="border-b border-[#EEF2EF] px-5 py-3.5 dark:border-[#233D30]">
                <h4 className="font-display text-[17px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                  {config.capabilitiesHeading}
                </h4>
              </div>

              <div className="divide-y divide-[#EFF3F0] dark:divide-[#1E352A]">
                {config.capabilities.map((cap) => (
                  <div key={cap.id} className="flex items-start gap-3 px-5 py-4">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B6B3A] dark:text-[#6EE0A0]" />
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]">
                        {cap.title}
                      </p>
                      <p className="mt-0.5 text-[13.5px] text-[#5B6C64] dark:text-[#9CB4A7]">
                        {cap.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
