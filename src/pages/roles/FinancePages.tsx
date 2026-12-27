import {
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { UserAvatarPhoto } from '../../components/portal/MediaAvatar';
import { PaymentSlipModal } from '../../components/portal/PaymentSlipModal';
import {
  exportRowsToCsv,
  ModalShell,
  PageHeader,
  StatCard,
} from '../../components/portal/PortalUI';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type {
  PaymentStatus,
  StudentFeeRecord,
  TeacherSalaryRecord,
} from '../../data/portalTypes';
import { toBengaliDigits } from '../../utils/academic';
import { getSectionsForClass } from '../../utils/academicFilters';
import {
  BENGALI_MONTHS,
  computePaymentStatus,
  getMonthLabelBn,
  round2,
  summarizeStudentFees,
  summarizeTeacherSalaries,
} from '../../utils/schoolOperations';

const PAYMENT_BADGE: Record<PaymentStatus, { label: string; cls: string }> = {
  Paid: { label: 'পরিশোধিত (Paid)', cls: 'bg-[#D7F3E0] text-[#066B38] dark:bg-[#163626] dark:text-[#6EE0A0]' },
  Partial: { label: 'আংশিক (Partial)', cls: 'bg-[#FDEFC9] text-[#9A630A] dark:bg-[#3D2B0D] dark:text-[#FCD34D]' },
  Unpaid: { label: 'অপরিশোধিত (Unpaid)', cls: 'bg-[#EEF2EF] text-[#4C5D55] dark:bg-[#1C3328] dark:text-[#B9CEC2]' },
  Overdue: { label: 'বকেয়া মেয়াদোত্তীর্ণ (Overdue)', cls: 'bg-[#FEE4E2] text-[#B42318] dark:bg-[#461A17] dark:text-[#FCA5A5]' },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ────────────────────── 1. Student Fee & Payment History (Separate Module) ────────────────────── */

export function PrincipalStudentFeesPage() {
  const { profile } = useAuth();
  const {
    classes,
    students,
    studentFees,
    saveStudentFee,
    deleteStudentFee,
    selectedAcademicYear,
    settings,
  } = usePortal();

  const [selectedClass, setSelectedClass] = useState('সকল');
  const [selectedSection, setSelectedSection] = useState('সকল');
  const [filterMonth, setFilterMonth] = useState<number>(0); // 0 = all months
  const [filterStatus, setFilterStatus] = useState<'all' | PaymentStatus>('all');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');

  // Bulk Generate Modal
  const [genOpen, setGenOpen] = useState(false);
  const [genClass, setGenClass] = useState(classes[0]?.name || '');
  const [genMonth, setGenMonth] = useState(() => Number(todayIso().slice(5, 7)));
  const [genTitle, setGenTitle] = useState('মাসিক বেতন');
  const [genAmount, setGenAmount] = useState('1200');
  const [genDueDate, setGenDueDate] = useState(todayIso());

  // Add/Edit or Pay Installment Modal
  const [payTarget, setPayTarget] = useState<StudentFeeRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso());
  const [payMethod, setPayMethod] = useState<'নগদ' | 'বিকাশ' | 'নগদ (অ্যাপ)' | 'ব্যাংক' | 'চেক' | 'অন্যান্য'>('নগদ');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [editDueAmount, setEditDueAmount] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<StudentFeeRecord | null>(null);
  const [slipState, setSlipState] = useState<{
    record: StudentFeeRecord;
    highlightInstallmentId?: string;
  } | null>(null);

  const sectionOptions = useMemo(
    () => (selectedClass === 'সকল' ? [] : getSectionsForClass(classes, selectedClass)),
    [classes, selectedClass]
  );

  const studentById = useMemo(() => {
    const m = new Map<string, (typeof students)[number]>();
    for (const s of students) m.set(s.studentId, s);
    return m;
  }, [students]);

  const filtered = useMemo(() => {
    const today = todayIso();
    const q = query.trim().toLowerCase();
    return studentFees
      .filter((r) => {
        if (selectedClass !== 'সকল' && r.className !== selectedClass) return false;
        if (selectedSection !== 'সকল' && r.section !== selectedSection) return false;
        if (filterMonth > 0 && r.month !== filterMonth) return false;
        const st = computePaymentStatus(r.dueAmount, r.paidAmount, r.dueDate, today);
        if (filterStatus !== 'all' && st !== filterStatus) return false;
        if (q) {
          return (
            r.studentName.toLowerCase().includes(q) ||
            r.studentId.toLowerCase().includes(q) ||
            String(r.roll).includes(q) ||
            r.feeType.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.year - a.year) || (b.month - a.month) || (a.roll - b.roll));
  }, [studentFees, selectedClass, selectedSection, filterMonth, filterStatus, query]);

  const summary = useMemo(() => summarizeStudentFees(filtered), [filtered]);

  const handleBulkGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.max(0, Number(genAmount) || 0);
    if (!genClass || amount <= 0) return;
    const targets = students.filter(
      (s) =>
        s.className === genClass &&
        s.status !== 'Transferred' &&
        s.status !== 'Withdrawn'
    );
    const yearNum = Number(selectedAcademicYear.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))) || new Date().getFullYear();
    let created = 0;
    for (const st of targets) {
      const exists = studentFees.some(
        (f) =>
          f.studentId === st.studentId &&
          f.month === genMonth &&
          f.year === yearNum &&
          f.feeType.trim() === genTitle.trim()
      );
      if (exists) continue;
      saveStudentFee({
        id: `fee-${st.studentId}-${yearNum}-${genMonth}-${Date.now()}-${created}`,
        studentRecordId: st.id,
        studentId: st.studentId,
        studentName: st.name,
        className: st.className,
        section: st.section,
        roll: st.roll,
        academicYear: selectedAcademicYear,
        month: genMonth,
        year: yearNum,
        monthLabel: `${getMonthLabelBn(genMonth)} ${toBengaliDigits(yearNum)}`,
        feeType: genTitle.trim() || 'মাসিক বেতন',
        dueAmount: amount,
        paidAmount: 0,
        remainingAmount: amount,
        status: computePaymentStatus(amount, 0, genDueDate),
        dueDate: genDueDate,
        installments: [],
        updatedAt: new Date().toISOString(),
      });
      created += 1;
    }
    setGenOpen(false);
    setToast(`${toBengaliDigits(created)} জন শিক্ষার্থীর ${getMonthLabelBn(genMonth)} মাসের ফি তৈরি হয়েছে।`);
    setTimeout(() => setToast(''), 3500);
  };

  const openPayModal = (rec: StudentFeeRecord) => {
    setPayTarget(rec);
    const remaining = Math.max(0, round2(rec.dueAmount - rec.paidAmount));
    setPayAmount(remaining > 0 ? String(remaining) : '');
    setEditDueAmount(String(rec.dueAmount));
    setPayDate(todayIso());
    setPayRef('');
    setPayNote('');
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const updatedDue = Math.max(0, round2(Number(editDueAmount) || payTarget.dueAmount));
    const addAmt = Math.max(0, round2(Number(payAmount) || 0));
    const nextPaid = round2(payTarget.paidAmount + addAmt);
    const nextInstallments =
      addAmt > 0
        ? [
            ...(payTarget.installments ?? []),
            {
              id: `inst-${Date.now()}`,
              amount: addAmt,
              date: payDate,
              method: payMethod,
              receiptNo: payRef.trim() || undefined,
              note: payNote.trim() || undefined,
              recordedBy: profile?.name || 'অধ্যক্ষ',
            },
          ]
        : payTarget.installments ?? [];

    const updatedRecord: StudentFeeRecord = {
      ...payTarget,
      dueAmount: updatedDue,
      paidAmount: nextPaid,
      remainingAmount: Math.max(0, round2(updatedDue - nextPaid)),
      status: computePaymentStatus(updatedDue, nextPaid, payTarget.dueDate),
      lastPaymentDate: addAmt > 0 ? payDate : payTarget.lastPaymentDate,
      installments: nextInstallments,
      updatedAt: new Date().toISOString(),
    };
    saveStudentFee(updatedRecord);
    setPayTarget(null);
    if (addAmt > 0) {
      const latestInst = nextInstallments[nextInstallments.length - 1];
      setSlipState({ record: updatedRecord, highlightInstallmentId: latestInst?.id });
    }
    setToast('শিক্ষার্থী ফি ও পেমেন্ট ইতিহাস সফলভাবে হালনাগাদ হয়েছে।');
    setTimeout(() => setToast(''), 3500);
  };

  const handleExport = () => {
    exportRowsToCsv(
      'student_fees_report.csv',
      ['মাস', 'বছর', 'শিক্ষার্থী', 'ID', 'শ্রেণি', 'রোল', 'খাত', 'ধার্য টাকা', 'পরিশোধিত', 'বকেয়া', 'অবস্থা', 'সর্বশেষ তারিখ'],
      filtered.map((r) => [
        getMonthLabelBn(r.month),
        r.year,
        r.studentName,
        r.studentId,
        `${r.className} (${r.section})`,
        r.roll,
        r.feeType,
        r.dueAmount,
        r.paidAmount,
        Math.max(0, round2(r.dueAmount - r.paidAmount)),
        computePaymentStatus(r.dueAmount, r.paidAmount, r.dueDate),
        r.lastPaymentDate || '—',
      ])
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="শিক্ষার্থী ফি ও পেমেন্ট ইতিহাস"
        subtitle="মাসওয়ারী শিক্ষার্থী টিউশন ফি, আংশিক/কিস্তি পরিশোধ ও বকেয়া ট্র্যাকিং (শিক্ষক বেতন থেকে সম্পূর্ণ পৃথক মডিউল)।"
        action={
          <>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13px] font-semibold hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:hover:bg-[#1C382B]"
            >
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setGenClass(classes[0]?.name || '');
                setGenOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13px] font-bold text-white hover:bg-[#095530]"
            >
              <Plus className="h-4 w-4" />
              মাসিক ফি তৈরি করুন
            </button>
          </>
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="মোট ধার্য ফি" value={`৳ ${toBengaliDigits(summary.totalExpected)}`} />
        <StatCard
          label="মোট আদায়কৃত"
          value={`৳ ${toBengaliDigits(summary.totalPaid)}`}
          note={`পরিশোধিত মাস: ${toBengaliDigits(summary.paidMonths)}`}
          tone="green"
        />
        <StatCard
          label="মোট বকেয়া"
          value={`৳ ${toBengaliDigits(summary.totalDue)}`}
          note={`আংশিক: ${toBengaliDigits(summary.partialMonths)}`}
          tone="amber"
        />
        <StatCard
          label="বাকি / মেয়াদোত্তীর্ণ"
          value={`${toBengaliDigits(summary.pendingMonths)} টি`}
          note={`মেয়াদোত্তীর্ণ: ${toBengaliDigits(summary.overdueMonths)}`}
          tone="red"
        />
      </div>

      {/* Filters */}
      <section className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <select
          value={selectedClass}
          onChange={(e) => {
            setSelectedClass(e.target.value);
            setSelectedSection('সকল');
          }}
          className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-[13px] font-semibold dark:border-[#233D30]"
        >
          <option value="সকল">সকল শ্রেণি</option>
          {classes.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name} শ্রেণি
            </option>
          ))}
        </select>

        {sectionOptions.length > 0 && (
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-[13px] font-semibold dark:border-[#233D30]"
          >
            <option value="সকল">সকল শাখা</option>
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>
                শাখা {sec}
              </option>
            ))}
          </select>
        )}

        <select
          value={filterMonth}
          onChange={(e) => setFilterMonth(Number(e.target.value))}
          className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-[13px] font-semibold dark:border-[#233D30]"
        >
          <option value={0}>সকল মাস</option>
          {BENGALI_MONTHS.map((m, idx) => (
            <option key={m} value={idx + 1}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | PaymentStatus)}
          className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-[13px] font-semibold dark:border-[#233D30]"
        >
          <option value="all">সকল অবস্থা</option>
          <option value="Paid">পরিশোধিত (Paid)</option>
          <option value="Partial">আংশিক (Partial)</option>
          <option value="Unpaid">অপরিশোধিত (Unpaid)</option>
          <option value="Overdue">মেয়াদোত্তীর্ণ (Overdue)</option>
        </select>

        <div className="relative ml-auto min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D8077] dark:text-[#8FA89B]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="নাম, রোল বা ID..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#162920]"
          />
        </div>
      </section>

      {/* Ledger Table */}
      <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">
            কোনো শিক্ষার্থী ফি রেকর্ড নেই। &ldquo;মাসিক ফি তৈরি করুন&rdquo; বাটনে ক্লিক করে নতুন ফি জেনারেট করুন।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">মাস</th>
                  <th className="px-3 py-2.5 font-semibold">শিক্ষার্থী</th>
                  <th className="px-3 py-2.5 font-semibold">খাত</th>
                  <th className="px-3 py-2.5 text-right font-semibold">ধার্য (৳)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">পরিশোধিত (৳)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">বকেয়া (৳)</th>
                  <th className="px-3 py-2.5 font-semibold">অবস্থা</th>
                  <th className="px-3 py-2.5 font-semibold">তারিখ</th>
                  <th className="px-4 py-2.5 text-right font-semibold">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {filtered.map((rec) => {
                  const status = computePaymentStatus(rec.dueAmount, rec.paidAmount, rec.dueDate);
                  const due = Math.max(0, round2(rec.dueAmount - rec.paidAmount));
                  const stObj = studentById.get(rec.studentId);
                  return (
                    <tr key={rec.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                      <td className="px-4 py-2.5 font-semibold text-[#064526] dark:text-[#8DF0B8]">
                        {getMonthLabelBn(rec.month)}
                        <span className="block text-[11px] font-normal text-[#64756D] dark:text-[#9CB4A7]">
                          {toBengaliDigits(rec.year)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <UserAvatarPhoto
                            src={stObj?.photoUrl}
                            name={rec.studentName}
                            size="xs"
                            tone="mint"
                          />
                          <div>
                            <p className="font-bold">{rec.studentName}</p>
                            <p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">
                              {rec.className} ({rec.section}) · রোল {toBengaliDigits(rec.roll)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#3B4C44] dark:text-[#C5D8CD]">
                        {rec.feeType}
                        {(rec.installments?.length ?? 0) > 1 && (
                          <span className="block text-[10.5px] font-semibold text-[#0B6B3A] dark:text-[#6EE0A0]">
                            {toBengaliDigits(rec.installments.length)} কিস্তিতে পরিশোধিত
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-semibold">
                        {toBengaliDigits(rec.dueAmount)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-bold text-[#066B38] dark:text-[#6EE0A0]">
                        {toBengaliDigits(rec.paidAmount)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-bold text-[#B42318] dark:text-[#FCA5A5]">
                        {toBengaliDigits(due)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${PAYMENT_BADGE[status].cls}`}
                        >
                          {PAYMENT_BADGE[status].label}
                        </span>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
                        {rec.lastPaymentDate || `শেষ: ${rec.dueDate}`}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPayModal(rec)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#064526] px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-[#095530]"
                          >
                            <CreditCard className="h-3 w-3" />
                            পেমেন্ট / আপডেট
                          </button>
                          {rec.paidAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => setSlipState({ record: rec })}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#064526]/40 bg-[#EDF8F1] px-2.5 py-1 text-[11.5px] font-bold text-[#064526] hover:bg-[#DCF2E4] dark:border-[#34855A] dark:bg-[#163626] dark:text-[#7CE0A8]"
                            >
                              <Receipt className="h-3 w-3" />
                              রসিদ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            aria-label="মুছুন"
                            className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bulk Generate Modal */}
      <ModalShell
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="শ্রেণিভিত্তিক মাসিক ফি তৈরি করুন"
        subtitle="নির্বাচিত শ্রেণির সকল সক্রিয় শিক্ষার্থীর জন্য একসাথে মাসিক ফি জেনারেট হবে।"
        maxWidth="max-w-[480px]"
      >
        <form onSubmit={handleBulkGenerate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold">শ্রেণি</label>
              <select
                value={genClass}
                onChange={(e) => setGenClass(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} শ্রেণি
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">মাস</label>
              <select
                value={genMonth}
                onChange={(e) => setGenMonth(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              >
                {BENGALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">ফি-এর খাত</label>
            <input
              required
              value={genTitle}
              onChange={(e) => setGenTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-semibold">ধার্য পরিমাণ (৳)</label>
              <input
                type="number"
                min={1}
                required
                value={genAmount}
                onChange={(e) => setGenAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">পরিশোধের শেষ তারিখ</label>
              <input
                type="date"
                required
                value={genDueDate}
                onChange={(e) => setGenDueDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGenOpen(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white"
            >
              তৈরি করুন
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Pay / Installment / Edit Modal */}
      <ModalShell
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="পেমেন্ট গ্রহণ ও ফি হালনাগাদ"
        subtitle={
          payTarget
            ? `${payTarget.studentName} · ${getMonthLabelBn(payTarget.month)} ${toBengaliDigits(payTarget.year)} (${payTarget.feeType})`
            : undefined
        }
        maxWidth="max-w-[500px]"
      >
        {payTarget && (
          <form onSubmit={handleSavePayment} className="space-y-3.5">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F4FAF6] p-3 text-center text-[12px] dark:bg-[#162920]">
              <div>
                <span className="text-[#5B6C64] dark:text-[#9CB4A7]">মোট ধার্য</span>
                <p className="tabular-nums font-bold">৳ {toBengaliDigits(payTarget.dueAmount)}</p>
              </div>
              <div>
                <span className="text-[#5B6C64] dark:text-[#9CB4A7]">পরিশোধিত</span>
                <p className="tabular-nums font-bold text-[#066B38] dark:text-[#6EE0A0]">
                  ৳ {toBengaliDigits(payTarget.paidAmount)}
                </p>
              </div>
              <div>
                <span className="text-[#5B6C64] dark:text-[#9CB4A7]">বাকি</span>
                <p className="tabular-nums font-bold text-[#B42318] dark:text-[#FCA5A5]">
                  ৳ {toBengaliDigits(Math.max(0, round2(payTarget.dueAmount - payTarget.paidAmount)))}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold">নতুন কিস্তি/পেমেন্ট (৳)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold">ধার্য ফি সংশোধন (৳)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editDueAmount}
                  onChange={(e) => setEditDueAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold">পেমেন্ট তারিখ</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold">মাধ্যম</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                >
                  <option value="নগদ">নগদ</option>
                  <option value="বিকাশ">বিকাশ</option>
                  <option value="নগদ (অ্যাপ)">নগদ (অ্যাপ)</option>
                  <option value="ব্যাংক">ব্যাংক</option>
                  <option value="চেক">চেক</option>
                  <option value="অন্যান্য">অন্যান্য</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold">রসিদ নম্বর (ঐচ্ছিক)</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold">মন্তব্য</label>
                <input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
            </div>

            {(payTarget.installments?.length ?? 0) > 0 && (
              <div className="rounded-xl border border-[#E4ECE7] bg-[#FCFDFC] p-3 dark:border-[#233D30] dark:bg-[#13251D]">
                <p className="mb-1.5 text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">পূর্ববর্তী কিস্তির ইতিহাস</p>
                <ul className="space-y-1 text-[11.5px] text-[#4C5E56] dark:text-[#B9CEC2]">
                  {payTarget.installments.map((inst) => (
                    <li key={inst.id} className="flex justify-between">
                      <span>
                        {inst.date} · {inst.method}
                        {inst.receiptNo ? ` (#${inst.receiptNo})` : ''}
                      </span>
                      <span className="tabular-nums font-bold text-[#066B38] dark:text-[#6EE0A0]">
                        ৳ {toBengaliDigits(inst.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      <PaymentSlipModal
        record={slipState?.record ?? null}
        student={slipState ? studentById.get(slipState.record.studentId) : undefined}
        settings={settings}
        highlightInstallmentId={slipState?.highlightInstallmentId}
        onClose={() => setSlipState(null)}
      />

      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="ফি রেকর্ডটি মুছে ফেলবেন?"
        subtitle={deleteTarget ? `${deleteTarget.studentName} · ${getMonthLabelBn(deleteTarget.month)}` : undefined}
        maxWidth="max-w-[420px]"
      >
        <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
          এই মাসের ফি ও এর সকল কিস্তির ইতিহাস স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) deleteStudentFee(deleteTarget.id);
              setDeleteTarget(null);
            }}
            className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-bold text-white"
          >
            হ্যাঁ, মুছুন
          </button>
        </div>
      </ModalShell>
    </div>
  );
}

/* ────────────────────── 2. Teacher Salary & Payment History (Separate Module) ────────────────────── */

export function PrincipalTeacherSalariesPage() {
  const { profile } = useAuth();
  const {
    teachers,
    teacherSalaries,
    saveTeacherSalary,
    deleteTeacherSalary,
    selectedAcademicYear,
  } = usePortal();

  const [filterMonth, setFilterMonth] = useState<number>(0);
  const [filterStatus, setFilterStatus] = useState<'all' | PaymentStatus>('all');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');

  const [genOpen, setGenOpen] = useState(false);
  const [genMonth, setGenMonth] = useState(() => Number(todayIso().slice(5, 7)));
  const [genAmount, setGenAmount] = useState('25000');
  const [genDueDate, setGenDueDate] = useState(todayIso());

  const [payTarget, setPayTarget] = useState<TeacherSalaryRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [editSalaryAmount, setEditSalaryAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso());
  const [payMethod, setPayMethod] = useState<'নগদ' | 'বিকাশ' | 'নগদ (অ্যাপ)' | 'ব্যাংক' | 'চেক' | 'অন্যান্য'>('ব্যাংক');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<TeacherSalaryRecord | null>(null);

  const teacherById = useMemo(() => {
    const m = new Map<string, (typeof teachers)[number]>();
    for (const t of teachers) m.set(t.teacherId, t);
    return m;
  }, [teachers]);

  const filtered = useMemo(() => {
    const today = todayIso();
    const q = query.trim().toLowerCase();
    return teacherSalaries
      .filter((r) => {
        if (filterMonth > 0 && r.month !== filterMonth) return false;
        const st = computePaymentStatus(r.salaryAmount, r.paidAmount, r.dueDate, today);
        if (filterStatus !== 'all' && st !== filterStatus) return false;
        if (q) {
          return (
            r.teacherName.toLowerCase().includes(q) ||
            r.teacherId.toLowerCase().includes(q) ||
            r.designation.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.year - a.year) || (b.month - a.month) || a.teacherName.localeCompare(b.teacherName));
  }, [teacherSalaries, filterMonth, filterStatus, query]);

  const summary = useMemo(() => summarizeTeacherSalaries(filtered), [filtered]);

  const handleBulkGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.max(0, Number(genAmount) || 0);
    if (amount <= 0) return;
    const yearNum = Number(selectedAcademicYear.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))) || new Date().getFullYear();
    const activeTeachers = teachers;
    let created = 0;
    for (const t of activeTeachers) {
      const exists = teacherSalaries.some(
        (s) => s.teacherId === t.teacherId && s.month === genMonth && s.year === yearNum
      );
      if (exists) continue;
      saveTeacherSalary({
        id: `sal-${t.teacherId}-${yearNum}-${genMonth}-${Date.now()}-${created}`,
        teacherRecordId: t.id,
        teacherId: t.teacherId,
        teacherName: t.name,
        designation: t.designation,
        department: t.department,
        academicYear: selectedAcademicYear,
        month: genMonth,
        year: yearNum,
        monthLabel: `${getMonthLabelBn(genMonth)} ${toBengaliDigits(yearNum)}`,
        salaryAmount: amount,
        paidAmount: 0,
        remainingAmount: amount,
        status: computePaymentStatus(amount, 0, genDueDate),
        dueDate: genDueDate,
        installments: [],
        updatedAt: new Date().toISOString(),
      });
      created += 1;
    }
    setGenOpen(false);
    setToast(`${toBengaliDigits(created)} জন শিক্ষকের ${getMonthLabelBn(genMonth)} মাসের বেতন শিট তৈরি হয়েছে।`);
    setTimeout(() => setToast(''), 3500);
  };

  const openPayModal = (rec: TeacherSalaryRecord) => {
    setPayTarget(rec);
    const rem = Math.max(0, round2(rec.salaryAmount - rec.paidAmount));
    setPayAmount(rem > 0 ? String(rem) : '');
    setEditSalaryAmount(String(rec.salaryAmount));
    setPayDate(todayIso());
    setPayRef('');
    setPayNote('');
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const updatedSalary = Math.max(0, round2(Number(editSalaryAmount) || payTarget.salaryAmount));
    const addAmt = Math.max(0, round2(Number(payAmount) || 0));
    const nextPaid = round2(payTarget.paidAmount + addAmt);
    const nextInstallments =
      addAmt > 0
        ? [
            ...(payTarget.installments ?? []),
            {
              id: `salinst-${Date.now()}`,
              amount: addAmt,
              date: payDate,
              method: payMethod,
              receiptNo: payRef.trim() || undefined,
              note: payNote.trim() || undefined,
              recordedBy: profile?.name || 'অধ্যক্ষ',
            },
          ]
        : payTarget.installments ?? [];

    saveTeacherSalary({
      ...payTarget,
      salaryAmount: updatedSalary,
      paidAmount: nextPaid,
      remainingAmount: Math.max(0, round2(updatedSalary - nextPaid)),
      status: computePaymentStatus(updatedSalary, nextPaid, payTarget.dueDate),
      lastPaymentDate: addAmt > 0 ? payDate : payTarget.lastPaymentDate,
      installments: nextInstallments,
      updatedAt: new Date().toISOString(),
    });
    setPayTarget(null);
    setToast('শিক্ষক বেতন ও পেমেন্ট তথ্য হালনাগাদ হয়েছে।');
    setTimeout(() => setToast(''), 3500);
  };

  const handleExport = () => {
    exportRowsToCsv(
      'teacher_salaries_report.csv',
      ['মাস', 'বছর', 'শিক্ষক', 'ID', 'পদবি', 'নির্ধারিত বেতন', 'পরিশোধিত', 'বাকি', 'অবস্থা', 'তারিখ'],
      filtered.map((r) => [
        getMonthLabelBn(r.month),
        r.year,
        r.teacherName,
        r.teacherId,
        r.designation,
        r.salaryAmount,
        r.paidAmount,
        Math.max(0, round2(r.salaryAmount - r.paidAmount)),
        computePaymentStatus(r.salaryAmount, r.paidAmount, r.dueDate),
        r.lastPaymentDate || '—',
      ])
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="শিক্ষক বেতন ও পেমেন্ট ইতিহাস"
        subtitle="মাসওয়ারী শিক্ষক বেতন-ভাতা, আংশিক/পূর্ণ পরিশোধ ও বকেয়া ট্র্যাকিং (শিক্ষার্থী ফি থেকে সম্পূর্ণ পৃথক মডিউল)।"
        action={
          <>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-[13px] font-semibold hover:bg-[#F2F8F4] dark:border-[#233D30] dark:bg-[#112019] dark:hover:bg-[#1C382B]"
            >
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setGenOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#064526] px-4 py-2.5 text-[13px] font-bold text-white hover:bg-[#095530]"
            >
              <Plus className="h-4 w-4" />
              মাসিক বেতন শিট তৈরি করুন
            </button>
          </>
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[#C9E8D4] bg-[#EDF8F1] px-4 py-2.5 text-[13.5px] font-semibold text-[#064526] dark:border-[#2F5E45] dark:bg-[#163626] dark:text-[#8DF0B8]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="মোট নির্ধারিত বেতন" value={`৳ ${toBengaliDigits(summary.totalExpected)}`} />
        <StatCard
          label="পরিশোধিত বেতন"
          value={`৳ ${toBengaliDigits(summary.totalPaid)}`}
          note={`সম্পূর্ণ পরিশোধ: ${toBengaliDigits(summary.paidMonths)} মাস`}
          tone="green"
        />
        <StatCard
          label="মোট বকেয়া বেতন"
          value={`৳ ${toBengaliDigits(summary.totalDue)}`}
          note={`আংশিক পরিশোধ: ${toBengaliDigits(summary.partialMonths)}`}
          tone="amber"
        />
        <StatCard
          label="বাকি / বিলম্বিত"
          value={`${toBengaliDigits(summary.pendingMonths)} টি`}
          note={`মেয়াদোত্তীর্ণ: ${toBengaliDigits(summary.overdueMonths)}`}
          tone="red"
        />
      </div>

      <section className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[#DCE5DF] bg-white p-4 dark:border-[#233D30] dark:bg-[#112019]">
        <select
          value={filterMonth}
          onChange={(e) => setFilterMonth(Number(e.target.value))}
          className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-[13px] font-semibold dark:border-[#233D30]"
        >
          <option value={0}>সকল মাস</option>
          {BENGALI_MONTHS.map((m, idx) => (
            <option key={m} value={idx + 1}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | PaymentStatus)}
          className="rounded-xl border border-[#DCE5DF] px-3 py-2 text-[13px] font-semibold dark:border-[#233D30]"
        >
          <option value="all">সকল অবস্থা</option>
          <option value="Paid">পরিশোধিত (Paid)</option>
          <option value="Partial">আংশিক (Partial)</option>
          <option value="Unpaid">অপরিশোধিত (Unpaid)</option>
          <option value="Overdue">মেয়াদোত্তীর্ণ (Overdue)</option>
        </select>

        <div className="relative ml-auto min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D8077] dark:text-[#8FA89B]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="শিক্ষকের নাম বা ID..."
            className="w-full rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-[#064526] dark:border-[#233D30] dark:bg-[#162920]"
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-[18px] border border-[#DCE5DF] bg-white dark:border-[#233D30] dark:bg-[#112019]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-[14px] text-[#5B6C64] dark:text-[#9CB4A7]">
            কোনো বেতন রেকর্ড নেই। &ldquo;মাসিক বেতন শিট তৈরি করুন&rdquo; বাটন থেকে নতুন শিট তৈরি করুন।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[13px]">
              <thead className="border-b border-[#E6EEE9] bg-[#F6FAF7] text-[#52645C] dark:border-[#233D30] dark:bg-[#162920] dark:text-[#9CB4A7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">মাস</th>
                  <th className="px-3 py-2.5 font-semibold">শিক্ষক</th>
                  <th className="px-3 py-2.5 text-right font-semibold">বেতন (৳)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">পরিশোধিত (৳)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">বাকি (৳)</th>
                  <th className="px-3 py-2.5 font-semibold">অবস্থা</th>
                  <th className="px-3 py-2.5 font-semibold">তারিখ</th>
                  <th className="px-4 py-2.5 text-right font-semibold">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] dark:divide-[#1E352A]">
                {filtered.map((rec) => {
                  const status = computePaymentStatus(rec.salaryAmount, rec.paidAmount, rec.dueDate);
                  const due = Math.max(0, round2(rec.salaryAmount - rec.paidAmount));
                  const tObj = teacherById.get(rec.teacherId);
                  return (
                    <tr key={rec.id} className="hover:bg-[#F9FCFA] dark:hover:bg-[#1A3327]">
                      <td className="px-4 py-2.5 font-semibold text-[#064526] dark:text-[#8DF0B8]">
                        {getMonthLabelBn(rec.month)}
                        <span className="block text-[11px] font-normal text-[#64756D] dark:text-[#9CB4A7]">
                          {toBengaliDigits(rec.year)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <UserAvatarPhoto src={tObj?.photoUrl} name={rec.teacherName} size="xs" />
                          <div>
                            <p className="font-bold">{rec.teacherName}</p>
                            <p className="text-[11px] text-[#64756D] dark:text-[#9CB4A7]">{rec.designation}</p>
                          </div>
                        </div>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-semibold">
                        {toBengaliDigits(rec.salaryAmount)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-bold text-[#066B38] dark:text-[#6EE0A0]">
                        {toBengaliDigits(rec.paidAmount)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-bold text-[#B42318] dark:text-[#FCA5A5]">
                        {toBengaliDigits(due)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${PAYMENT_BADGE[status].cls}`}
                        >
                          {PAYMENT_BADGE[status].label}
                        </span>
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-[12px] text-[#52645C] dark:text-[#9CB4A7]">
                        {rec.lastPaymentDate || `শেষ: ${rec.dueDate}`}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPayModal(rec)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#064526] px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-[#095530]"
                          >
                            <Edit3 className="h-3 w-3" />
                            পরিশোধ / এডিট
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            aria-label="মুছুন"
                            className="cursor-pointer rounded-lg border border-[#FECACA] p-1.5 text-[#B42318] hover:bg-[#FEF3F2] dark:border-[#632925] dark:text-[#FCA5A5] dark:hover:bg-[#461A17]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ModalShell
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="মাসিক শিক্ষক বেতন শিট তৈরি করুন"
        maxWidth="max-w-[460px]"
      >
        <form onSubmit={handleBulkGenerate} className="space-y-3.5">
          <div>
            <label className="block text-[12.5px] font-semibold">মাস</label>
            <select
              value={genMonth}
              onChange={(e) => setGenMonth(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
            >
              {BENGALI_MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">প্রাথমিক নির্ধারিত বেতন (৳)</label>
            <input
              type="number"
              min={1}
              required
              value={genAmount}
              onChange={(e) => setGenAmount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
            />
            <p className="mt-1 text-[11px] text-[#64756D] dark:text-[#9CB4A7]">
              পরে প্রতিটি শিক্ষকের বেতন আলাদাভাবে সম্পাদনা করতে পারবেন।
            </p>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">পরিশোধের নির্ধারিত তারিখ</label>
            <input
              type="date"
              required
              value={genDueDate}
              onChange={(e) => setGenDueDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGenOpen(false)}
              className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white"
            >
              তৈরি করুন
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="বেতন পরিশোধ ও হালনাগাদ"
        subtitle={
          payTarget
            ? `${payTarget.teacherName} · ${getMonthLabelBn(payTarget.month)} ${toBengaliDigits(payTarget.year)}`
            : undefined
        }
        maxWidth="max-w-[490px]"
      >
        {payTarget && (
          <form onSubmit={handleSavePayment} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold">পরিশোধিত পরিমাণ (৳)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold">নির্ধারিত বেতন সংশোধন (৳)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editSalaryAmount}
                  onChange={(e) => setEditSalaryAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold">তারিখ</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold">মাধ্যম</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                >
                  <option value="ব্যাংক">ব্যাংক ট্রান্সফার</option>
                  <option value="নগদ">নগদ</option>
                  <option value="বিকাশ">বিকাশ</option>
                  <option value="নগদ (অ্যাপ)">নগদ (অ্যাপ)</option>
                  <option value="চেক">চেক</option>
                  <option value="অন্যান্য">অন্যান্য</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold">রেফারেন্স নং</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold">মন্তব্য</label>
                <input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4DFD8] px-3 py-2 text-[13.5px] dark:border-[#2A493A]"
                />
              </div>
            </div>

            {(payTarget.installments?.length ?? 0) > 0 && (
              <div className="rounded-xl border border-[#E4ECE7] bg-[#FCFDFC] p-3 dark:border-[#233D30] dark:bg-[#13251D]">
                <p className="mb-1.5 text-[11.5px] font-bold text-[#064526] dark:text-[#8DF0B8]">পেমেন্ট ইতিহাস</p>
                <ul className="space-y-1 text-[11.5px] text-[#4C5E56] dark:text-[#B9CEC2]">
                  {payTarget.installments.map((inst) => (
                    <li key={inst.id} className="flex justify-between">
                      <span>
                        {inst.date} · {inst.method}
                      </span>
                      <span className="tabular-nums font-bold text-[#066B38] dark:text-[#6EE0A0]">
                        ৳ {toBengaliDigits(inst.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#064526] px-5 py-2 text-[13px] font-bold text-white"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="বেতন রেকর্ডটি মুছে ফেলবেন?"
        subtitle={
          deleteTarget ? `${deleteTarget.teacherName} · ${getMonthLabelBn(deleteTarget.month)}` : undefined
        }
        maxWidth="max-w-[420px]"
      >
        <p className="text-[13.5px] text-[#4E6057] dark:text-[#B9CEC2]">
          এই মাসের বেতন ও এর সকল পেমেন্ট ইতিহাস স্থায়ীভাবে মুছে যাবে।
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="cursor-pointer rounded-xl border border-[#DCE5DF] px-4 py-2 text-[13px] font-semibold dark:border-[#233D30]"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) deleteTeacherSalary(deleteTarget.id);
              setDeleteTarget(null);
            }}
            className="cursor-pointer rounded-xl bg-[#B42318] px-4 py-2 text-[13px] font-bold text-white"
          >
            হ্যাঁ, মুছুন
          </button>
        </div>
      </ModalShell>
    </div>
  );
}
