import { Check, CheckCircle2 } from 'lucide-react';
import { toBengaliDigits } from '../utils/academic';
import type { ModalKind } from './Navbar';

interface TranscriptSpotlightProps {
  onOpenModal: (kind: ModalKind) => void;
}

const HIGHLIGHTS = [
  '১ম ও ২য় পত্রের সমন্বিত গ্রেড হিসাব',
  'CQ, MCQ ও ব্যবহারিকের আলাদা পাস নম্বর যাচাই',
  '৪র্থ বিষয়ের বোনাস পয়েন্ট (GPA − ২.০০) নিয়ম',
  'অফিসিয়াল A4 মার্কশিট একক ও বাল্ক প্রিন্ট',
];

const GRADE_SCALE = [
  { range: '৮০–১০০', letter: 'A+', point: '৫.০০' },
  { range: '৭০–৭৯', letter: 'A', point: '৪.০০' },
  { range: '৬০–৬৯', letter: 'A-', point: '৩.৫০' },
  { range: '৫০–৫৯', letter: 'B', point: '৩.০০' },
  { range: '৪০–৪৯', letter: 'C', point: '২.০০' },
  { range: '৩৩–৩৯', letter: 'D', point: '১.০০' },
  { range: '০–৩২', letter: 'F', point: '০.০০' },
];

export function TranscriptSpotlight({ onOpenModal }: TranscriptSpotlightProps) {
  return (
    <section className="w-full border-t border-[#E3ECE6] bg-[#FAFBF7] py-20 dark:border-[#233D30] dark:bg-[#0B1510] sm:py-24">
      <div className="mx-auto grid max-w-[1260px] grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-16">
        <div>
          <p className="text-[13px] font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
            নির্ভুল ফলাফল, পরিষ্কার উপস্থাপন
          </p>
          <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#0E1B2A] dark:text-[#EAF4EE] sm:text-[38px]">
            সমন্বিত বিষয় ও ৪র্থ বিষয়সহ স্বয়ংক্রিয় GPA গণনা
          </h2>
          <p className="mt-4 text-[16px] leading-[1.7] text-[#4E6057] dark:text-[#9CB4A7]">
            নিজের প্রতিষ্ঠানের রেজাল্ট কার্ড কাঠামো তৈরি করুন—একাধিক পরীক্ষা ও পত্র একত্র করে চূড়ান্ত গ্রেড ও GPA প্রস্তুত হবে স্বয়ংক্রিয়ভাবে।
          </p>

          <ul className="mt-7 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-center gap-3 text-[15px] font-semibold text-[#1B2B25] dark:text-[#DCECE3]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#DCF2E4] text-[#0B6B3A] dark:bg-[#163426] dark:text-[#6EE0A0]">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-7">
            <button
              type="button"
              onClick={() => onOpenModal('register')}
              className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[14px] bg-[#064526] px-5 py-3 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#095530] dark:bg-[#118248] dark:hover:bg-[#149654]"
            >
              প্রতিষ্ঠান নিবন্ধন করুন
            </button>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[590px]">
          <div className="relative overflow-hidden rounded-[22px] border border-[#D8E3DC] bg-white p-6 shadow-[0_26px_65px_-24px_rgba(6,69,38,0.16)] dark:border-[#233D30] dark:bg-[#112019] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBF0EC] pb-4 dark:border-[#233D30]">
              <div>
                <p className="text-[11px] font-semibold text-[#64756D] dark:text-[#84A192]">
                  মানসম্মত গ্রেডিং কাঠামো
                </p>
                <h3 className="mt-1 font-display text-[21px] font-extrabold text-[#064526] dark:text-[#6EE0A0] sm:text-[23px]">
                  বাংলাদেশ শিক্ষা বোর্ড গ্রেড স্কেল
                </h3>
                <p className="text-[12.5px] font-medium text-[#55665E] dark:text-[#9CB4A7]">
                  সর্বোচ্চ পয়েন্ট {toBengaliDigits(5)}.০০ · কাস্টম সমন্বয় সমর্থিত
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#D7F3E0] px-3 py-1 text-[12px] font-bold text-[#096937] dark:bg-[#163426] dark:text-[#6EE0A0]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                স্বয়ংক্রিয়
              </span>
            </div>

            <div className="mt-5 overflow-hidden rounded-xl border border-[#E6EEE9] dark:border-[#233D30]">
              <div className="grid grid-cols-3 bg-[#F6FAF7] px-4 py-2.5 text-[11.5px] font-semibold text-[#5A6B63] dark:bg-[#162A21] dark:text-[#9CB4A7]">
                <span>নম্বর পরিসর (%)</span>
                <span className="text-center">লেটার গ্রেড</span>
                <span className="text-right">গ্রেড পয়েন্ট</span>
              </div>

              <div className="divide-y divide-[#EEF2EF] text-[13.5px] dark:divide-[#1E352A]">
                {GRADE_SCALE.map((row) => (
                  <div
                    key={row.letter}
                    className="grid grid-cols-3 items-center px-4 py-2.5"
                  >
                    <span className="tabular-nums font-semibold text-[#0E1B2A] dark:text-[#EAF4EE]">
                      {row.range}
                    </span>
                    <span className="text-center font-bold text-[#0B6B3A] dark:text-[#6EE0A0]">
                      {row.letter}
                    </span>
                    <span className="tabular-nums text-right font-semibold text-[#51625A] dark:text-[#9CB4A7]">
                      {row.point}
                    </span>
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
