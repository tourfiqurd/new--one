import { CalendarPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { usePortal } from '../../context/PortalContext';
import { suggestNextAcademicYear } from '../../utils/academicSession';
import { ModalShell } from './PortalUI';

interface CreateAcademicSessionModalProps {
  onClose: () => void;
  onCreated?: (year: string) => void;
}

export function CreateAcademicSessionModal({
  onClose,
  onCreated,
}: CreateAcademicSessionModalProps) {
  const { academicSessions, settings, createAcademicSession } = usePortal();

  const existingYears = academicSessions.map((s) => s.year);
  const [year, setYear] = useState(() =>
    suggestNextAcademicYear(existingYears, settings.academicYear || '২০২৬')
  );
  const [label, setLabel] = useState(settings.session || 'জানুয়ারি – ডিসেম্বর');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [copyClasses, setCopyClasses] = useState(false);
  const [copyClassesFrom, setCopyClassesFrom] = useState(
    academicSessions[0]?.year || settings.academicYear || '২০২৬'
  );
  const [copyTeachers, setCopyTeachers] = useState(false);
  const [copyTeachersFrom, setCopyTeachersFrom] = useState(
    academicSessions[0]?.year || settings.academicYear || '২০২৬'
  );
  const [makeActive, setMakeActive] = useState(true);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const result = createAcademicSession({
      year,
      label,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      copyClassesFrom: copyClasses ? copyClassesFrom : undefined,
      copyTeachersFrom: copyTeachers ? copyTeachersFrom : undefined,
      makeActive,
    });
    if (!result.ok || !result.session) {
      setError(result.error || 'নতুন শিক্ষাবর্ষ তৈরি করা যায়নি।');
      return;
    }
    onCreated?.(result.session.year);
    onClose();
  };

  return (
    <ModalShell
      open={true}
      title="নতুন শিক্ষাবর্ষ (সেশন) তৈরি করুন"
      subtitle="প্রতিটি শিক্ষাবর্ষের শিক্ষার্থী, পরীক্ষা, নম্বরপত্র ও ফলাফল সম্পূর্ণ আলাদাভাবে সংরক্ষিত থাকবে।"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FECACA] bg-[#FEF3F2] px-4 py-2.5 text-[13.5px] font-semibold text-[#B42318] dark:border-[#632925] dark:bg-[#3A1614] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="new-session-year"
              className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
            >
              শিক্ষাবর্ষ (বছর) *
            </label>
            <input
              id="new-session-year"
              type="text"
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                if (error) setError('');
              }}
              placeholder="যেমন: ২০২৭ বা 2027"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] font-semibold text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]"
            />
          </div>

          <div>
            <label
              htmlFor="new-session-label"
              className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
            >
              সেশনের মেয়াদ / লেবেল
            </label>
            <input
              id="new-session-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="যেমন: জানুয়ারি – ডিসেম্বর"
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="new-session-start"
              className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
            >
              শুরুর তারিখ (ঐচ্ছিক)
            </label>
            <input
              id="new-session-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]"
            />
          </div>

          <div>
            <label
              htmlFor="new-session-end"
              className="block text-[13px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]"
            >
              শেষের তারিখ (ঐচ্ছিক)
            </label>
            <input
              id="new-session-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-[14px] text-[#0E1B2A] outline-none focus:border-[#064526] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#E2EBE5] bg-[#F7FAF8] p-4 dark:bg-[#162920]">
          <p className="text-[12.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">ঐচ্ছিক ডেটা কপি অপশন</p>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-[#1B2B25] dark:text-[#D1E3D8]">
              <input
                type="checkbox"
                checked={copyClasses}
                onChange={(e) => setCopyClasses(e.target.checked)}
                className="mt-1 accent-[#064526]"
              />
              <span>
                <strong className="font-semibold">
                  পূর্ববর্তী শিক্ষাবর্ষের শ্রেণি, শাখা ও বিষয়ের কাঠামো কপি করুন
                </strong>
                <span className="mt-0.5 block text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  বন্ধ রাখলে নতুন শিক্ষাবর্ষ সম্পূর্ণ খালি অবস্থা থেকে শুরু হবে।
                </span>
              </span>
            </label>

            {copyClasses && (
              <div className="pl-6">
                <label
                  htmlFor="copy-classes-from"
                  className="mb-1 block text-[12px] font-semibold text-[#4E6057] dark:text-[#B9CEC2]"
                >
                  কোন শিক্ষাবর্ষ থেকে কপি করবেন?
                </label>
                <select
                  id="copy-classes-from"
                  value={copyClassesFrom}
                  onChange={(e) => setCopyClassesFrom(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] font-semibold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]"
                >
                  {academicSessions.map((s) => (
                    <option key={s.id} value={s.year}>
                      শিক্ষাবর্ষ {s.year} ({s.label})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[#E6EEE9] pt-2.5 dark:border-[#233D30]">
            <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-[#1B2B25] dark:text-[#D1E3D8]">
              <input
                type="checkbox"
                checked={copyTeachers}
                onChange={(e) => setCopyTeachers(e.target.checked)}
                className="mt-1 accent-[#064526]"
              />
              <span>
                <strong className="font-semibold">
                  পূর্ববর্তী শিক্ষাবর্ষের শিক্ষক তালিকা কপি করুন (বণ্টন ছাড়া)
                </strong>
                <span className="mt-0.5 block text-[12px] text-[#5B6C64] dark:text-[#9CB4A7]">
                  নতুন সেশনে শিক্ষকেরা থাকবেন, তবে ক্লাস-বিষয় নতুনভাবে বণ্টন করতে হবে।
                </span>
              </span>
            </label>

            {copyTeachers && (
              <div className="pl-6">
                <label
                  htmlFor="copy-teachers-from"
                  className="mb-1 block text-[12px] font-semibold text-[#4E6057] dark:text-[#B9CEC2]"
                >
                  কোন শিক্ষাবর্ষ থেকে শিক্ষক তালিকা কপি করবেন?
                </label>
                <select
                  id="copy-teachers-from"
                  value={copyTeachersFrom}
                  onChange={(e) => setCopyTeachersFrom(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white px-3 py-2 text-[13.5px] font-semibold text-[#0E1B2A] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#EAF4EE]"
                >
                  {academicSessions.map((s) => (
                    <option key={s.id} value={s.year}>
                      শিক্ষাবর্ষ {s.year} ({s.label})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] font-semibold text-[#1B2B25] dark:text-[#D1E3D8]">
          <input
            type="checkbox"
            checked={makeActive}
            onChange={(e) => setMakeActive(e.target.checked)}
            className="accent-[#064526]"
          />
          তৈরি করার পর সাথে সাথে এই শিক্ষাবর্ষে স্যুইচ করুন
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E6EEE9] pt-4 dark:border-[#233D30]">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#CFDAD3] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#1B2B25] hover:bg-[#F2F7F4] dark:border-[#2A493A] dark:bg-[#112019] dark:text-[#D1E3D8]"
          >
            বাতিল
          </button>
          <button
            type="submit"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-5 py-2.5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#0B6B3A]"
          >
            <CalendarPlus className="h-4 w-4" />
            শিক্ষাবর্ষ তৈরি করুন
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
