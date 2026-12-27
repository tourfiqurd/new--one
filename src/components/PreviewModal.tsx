import { FileText, X } from 'lucide-react';
import { useEffect } from 'react';
import type { ModalKind } from './Navbar';

interface PreviewModalProps {
  kind: ModalKind | null;
  onClose: () => void;
}

export function PreviewModal({ kind, onClose }: PreviewModalProps) {
  useEffect(() => {
    if (!kind) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onClose]);

  if (!kind) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1D15]/45 p-4 backdrop-blur-[2px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[88vh] w-full max-w-[500px] overflow-y-auto rounded-[20px] border border-[#DCE5DF] bg-white p-6 shadow-[0_24px_60px_-18px_rgba(6,69,38,0.28)] dark:border-[#233D30] dark:bg-[#112019]">
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2EBE5] text-[#4C5D55] transition-colors hover:bg-[#ECF7F0] hover:text-[#064526] dark:border-[#2A493A] dark:text-[#9CB4A7] dark:hover:bg-[#162A21] dark:hover:text-[#7CE0A8]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-10">
          <h2
            id="info-modal-title"
            className="font-display text-[22px] font-bold text-[#0E1B2A] dark:text-[#EAF4EE]"
          >
            ডিজিটাল মার্কশিট ও প্রিন্ট
          </h2>
          <p className="mt-1 text-[13.5px] text-[#55665E] dark:text-[#9CB4A7]">
            পোর্টালে লগইন করে শ্রেণি ও শাখাভিত্তিক মার্কশিট দেখুন ও প্রিন্ট করুন।
          </p>
        </div>

        <div className="mt-5 rounded-xl border border-[#E5ECE7] bg-[#F8FAF8] p-4 text-[14px] leading-relaxed text-[#3B4C44] dark:border-[#233D30] dark:bg-[#162A21] dark:text-[#BFD3C8]">
          <p className="flex items-start gap-2.5">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#0B6B3A] dark:text-[#6EE0A0]" />
            <span>
              একক ও বাল্ক A4 মার্কশিট, প্রবেশপত্র এবং ট্যাবুলেশন শিট আপনার প্রতিষ্ঠানের অনুমোদিত ড্যাশবোর্ড থেকে সরাসরি ডাউনলোড ও প্রিন্ট করা যাবে।
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
