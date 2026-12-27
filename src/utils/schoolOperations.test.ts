import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  StudentAttendanceRecord,
  StudentFeeRecord,
  StudentRecord,
  TeacherAttendanceRecord,
  TeacherRecord,
  TeacherSalaryRecord,
} from '../data/portalTypes';
import {
  applyStudentPromotion,
  buildMeritListEntries,
  buildPromotionPreview,
  checkStudentDependencies,
  checkTeacherDependencies,
  computePaymentStatus,
  getClassTeacherSections,
  isTeacherClassTeacherFor,
  summarizeStudentAttendance,
  summarizeStudentFees,
  summarizeTeacherAttendance,
  summarizeTeacherSalaries,
} from './schoolOperations';

const classes: ClassRecord[] = [
  {
    id: 'cls-7',
    name: '৭ম',
    code: '07',
    level: 'মাধ্যমিক',
    sections: [
      { id: 's-a', name: 'ক', code: 'A', capacity: 40, studentCount: 2, classTeacher: 'করিম স্যার' },
      { id: 's-b', name: 'খ', code: 'B', capacity: 40, studentCount: 1, classTeacher: 'সালমা আপা' },
    ],
    subjects: [],
  },
];

const teachers: TeacherRecord[] = [
  {
    id: 't1',
    teacherId: 'TCH-1',
    name: 'করিম স্যার',
    designation: 'সিনিয়র শিক্ষক',
    department: 'গণিত',
    qualification: 'এমএসসি',
    phone: '01711111111',
    email: 'karim@school.edu',
    assignments: [],
  },
  {
    id: 't2',
    teacherId: 'TCH-2',
    name: 'রহিম স্যার',
    designation: 'সহকারী শিক্ষক',
    department: 'বাংলা',
    qualification: 'এমএ',
    phone: '01722222222',
    email: 'rahim@school.edu',
    assignments: [],
  },
];

const students: StudentRecord[] = [
  {
    id: 'st-1',
    studentId: 'STD-1',
    name: 'রাফি',
    roll: 1,
    className: '৭ম',
    section: 'ক',
    group: 'সাধারণ',
    session: '২০২৬',
    academicYear: '২০২৬',
    dob: '2012-01-01',
    gender: 'ছাত্র',
    fatherName: 'ব',
    motherName: 'ম',
    guardianName: 'ব',
    guardianPhone: '01700000001',
    address: 'ঢাকা',
    previousSchool: '',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 100,
  },
  {
    id: 'st-2',
    studentId: 'STD-2',
    name: 'মিনা',
    roll: 2,
    className: '৭ম',
    section: 'ক',
    group: 'সাধারণ',
    session: '২০২৬',
    academicYear: '২০২৬',
    dob: '2012-02-02',
    gender: 'ছাত্রী',
    fatherName: 'ব',
    motherName: 'ম',
    guardianName: 'ব',
    guardianPhone: '01700000002',
    address: 'ঢাকা',
    previousSchool: '',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 100,
  },
  {
    id: 'st-3',
    studentId: 'STD-3',
    name: 'সাকিব',
    roll: 1,
    className: '৭ম',
    section: 'খ',
    group: 'সাধারণ',
    session: '২০২৬',
    academicYear: '২০২৬',
    dob: '2012-03-03',
    gender: 'ছাত্র',
    fatherName: 'ব',
    motherName: 'ম',
    guardianName: 'ব',
    guardianPhone: '01700000003',
    address: 'ঢাকা',
    previousSchool: '',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 100,
  },
];

test('Class Teacher permission helpers isolate strictly to assigned class and section', () => {
  const scopes = getClassTeacherSections(teachers[0], classes);
  assert.deepEqual(scopes, [{ className: '৭ম', section: 'ক' }]);
  assert.equal(isTeacherClassTeacherFor(teachers[0], classes, '৭ম', 'ক'), true);
  assert.equal(isTeacherClassTeacherFor(teachers[0], classes, '৭ম', 'খ'), false);
  assert.equal(isTeacherClassTeacherFor(teachers[1], classes, '৭ম', 'ক'), false);
});

test('Attendance summaries calculate monthly and annual percentages accurately', () => {
  const sAtt: StudentAttendanceRecord[] = [
    {
      id: 'a1',
      date: '2026-01-10',
      academicYear: '২০২৬',
      className: '৭ম',
      section: 'ক',
      records: { 'STD-1': 'Present', 'STD-2': 'Absent' },
      markedByName: 'করিম স্যার',
      markedByRole: 'class-teacher',
      updatedAt: '',
    },
    {
      id: 'a2',
      date: '2026-01-11',
      academicYear: '২০২৬',
      className: '৭ম',
      section: 'ক',
      records: { 'STD-1': 'Late', 'STD-2': 'Present' },
      markedByName: 'করিম স্যার',
      markedByRole: 'class-teacher',
      updatedAt: '',
    },
    {
      id: 'a3',
      date: '2026-02-01',
      academicYear: '২০২৬',
      className: '৭ম',
      section: 'ক',
      records: { 'STD-1': 'Leave', 'STD-2': 'Present' },
      markedByName: 'করিম স্যার',
      markedByRole: 'class-teacher',
      updatedAt: '',
    },
  ];
  const jan = summarizeStudentAttendance(sAtt, 'STD-1', { monthPrefix: '2026-01' });
  assert.equal(jan.totalDays, 2);
  assert.equal(jan.presentDays, 1);
  assert.equal(jan.lateDays, 1);
  assert.equal(jan.percentage, 100);

  const annual = summarizeStudentAttendance(sAtt, 'STD-2', { yearPrefix: '2026' });
  assert.equal(annual.totalDays, 3);
  assert.equal(annual.presentDays, 2);
  assert.equal(annual.absentDays, 1);
  assert.equal(annual.percentage, 66.67);

  const tAtt: TeacherAttendanceRecord[] = [
    {
      id: 'ta1',
      date: '2026-01-10',
      academicYear: '২০২৬',
      records: { 'TCH-1': 'Present', 'TCH-2': 'Absent' },
      markedByName: 'অধ্যক্ষ',
      updatedAt: '',
    },
  ];
  const tSum = summarizeTeacherAttendance(tAtt, 'TCH-1', { yearPrefix: '2026' });
  assert.equal(tSum.totalDays, 1);
  assert.equal(tSum.presentDays, 1);
  assert.equal(tSum.percentage, 100);
});

test('Payment status and separate Student Fee vs Teacher Salary summaries work accurately', () => {
  assert.equal(computePaymentStatus(1500, 1500, '2026-01-10', '2026-02-01'), 'Paid');
  assert.equal(computePaymentStatus(1500, 500, '2026-01-10', '2026-02-01'), 'Partial');
  assert.equal(computePaymentStatus(1500, 0, '2026-01-10', '2026-02-01'), 'Overdue');
  assert.equal(computePaymentStatus(1500, 0, '2026-03-10', '2026-02-01'), 'Unpaid');

  const fees: StudentFeeRecord[] = [
    {
      id: 'f1',
      studentId: 'STD-1',
      studentRecordId: 'st-1',
      studentName: 'রাফি',
      className: '৭ম',
      section: 'ক',
      roll: 1,
      academicYear: '২০২৬',
      month: 1,
      year: 2026,
      monthLabel: 'জানুয়ারি',
      feeType: 'মাসিক বেতন',
      dueAmount: 1000,
      paidAmount: 1000,
      remainingAmount: 0,
      status: 'Paid',
      dueDate: '2026-01-10',
      installments: [],
      updatedAt: '',
    },
    {
      id: 'f2',
      studentId: 'STD-1',
      studentRecordId: 'st-1',
      studentName: 'রাফি',
      className: '৭ম',
      section: 'ক',
      roll: 1,
      academicYear: '২০২৬',
      month: 2,
      year: 2026,
      monthLabel: 'ফেব্রুয়ারি',
      feeType: 'মাসিক বেতন',
      dueAmount: 1000,
      paidAmount: 400,
      remainingAmount: 600,
      status: 'Partial',
      dueDate: '2026-02-10',
      installments: [],
      updatedAt: '',
    },
  ];
  const fSum = summarizeStudentFees(fees, '2026-03-01');
  assert.equal(fSum.totalExpected, 2000);
  assert.equal(fSum.totalPaid, 1400);
  assert.equal(fSum.totalDue, 600);
  assert.equal(fSum.paidMonths, 1);
  assert.equal(fSum.partialMonths, 1);

  const salaries: TeacherSalaryRecord[] = [
    {
      id: 'sal1',
      teacherId: 'TCH-1',
      teacherRecordId: 't1',
      teacherName: 'করিম স্যার',
      designation: 'সিনিয়র শিক্ষক',
      department: 'গণিত',
      academicYear: '২০২৬',
      month: 1,
      year: 2026,
      monthLabel: 'জানুয়ারি',
      salaryAmount: 25000,
      paidAmount: 0,
      remainingAmount: 25000,
      status: 'Overdue',
      dueDate: '2026-01-31',
      installments: [],
      updatedAt: '',
    },
  ];
  const sSum = summarizeTeacherSalaries(salaries, '2026-02-05');
  assert.equal(sSum.totalDue, 25000);
  assert.equal(sSum.overdueMonths, 1);
});

test('Merit List ranks section-wise and class-wise with tie-breaking rules', () => {
  const exam: ExamRecord = {
    id: 'exm-1',
    name: 'বার্ষিক পরীক্ষা',
    type: 'বার্ষিক',
    session: '২০২৬',
    className: '৭ম',
    sections: ['ক', 'খ'],
    subjects: ['গণিত'],
    startDate: '2026-12-01',
    duration: '৩ ঘণ্টা',
    instructions: '',
    admitPublished: true,
    resultStatus: 'Published',
    routine: [],
  };
  const sheets: MarkSheetRecord[] = [
    {
      id: 'ms1',
      examId: 'exm-1',
      className: '৭ম',
      section: 'ক',
      subject: 'গণিত',
      teacherName: 'করিম স্যার',
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 70,
      mcqMax: 30,
      practicalMax: 0,
      passingSystem: 'combined',
      status: 'Submitted',
      updatedAt: '',
      history: [],
      rows: [
        { studentId: 'STD-1', studentName: 'রাফি', roll: 1, written: 60, mcq: 25, practical: 0, absent: false }, // 85
        { studentId: 'STD-2', studentName: 'মিনা', roll: 2, written: 60, mcq: 25, practical: 0, absent: false }, // 85 (tie!)
      ],
    },
    {
      id: 'ms2',
      examId: 'exm-1',
      className: '৭ম',
      section: 'খ',
      subject: 'গণিত',
      teacherName: 'করিম স্যার',
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 70,
      mcqMax: 30,
      practicalMax: 0,
      passingSystem: 'combined',
      status: 'Submitted',
      updatedAt: '',
      history: [],
      rows: [
        { studentId: 'STD-3', studentName: 'সাকিব', roll: 1, written: 65, mcq: 28, practical: 0, absent: false }, // 93
      ],
    },
  ];

  const secA = buildMeritListEntries({
    students,
    exam,
    markSheets: sheets,
    className: '৭ম',
    section: 'ক',
  });
  assert.equal(secA.length, 2);
  assert.equal(secA[0].rank, 1);
  assert.equal(secA[1].rank, 1);
  assert.equal(secA[0].tiedWithCount, 2);

  const wholeClass = buildMeritListEntries({
    students,
    exam,
    markSheets: sheets,
    className: '৭ম',
    section: 'সকল',
  });
  assert.equal(wholeClass[0].student.studentId, 'STD-3');
  assert.equal(wholeClass[0].rank, 1);
  assert.equal(wholeClass[1].rank, 2);
  assert.equal(wholeClass[2].rank, 2);
});

test('Automatic Student Promotion preserves history and blocks duplicate promotion in same year', () => {
  const preview = buildPromotionPreview({
    students,
    sourceYear: '২০২৬',
    sourceClass: '৭ম',
    targetYear: '২০২৭',
    targetClass: '৮ম',
    decisions: {
      'st-1': { studentRecordId: 'st-1', action: 'promote', targetSection: 'ক', targetRoll: 1 },
      'st-2': { studentRecordId: 'st-2', action: 'retain', targetSection: 'ক', targetRoll: 1 },
      'st-3': { studentRecordId: 'st-3', action: 'exclude', targetSection: 'খ', targetRoll: 1, excludeStatus: 'Withdrawn' },
    },
    existingBatches: [],
  });
  assert.equal(preview.canExecute, true);
  assert.equal(preview.promoteList.length, 1);
  assert.equal(preview.retainList.length, 1);
  assert.equal(preview.excludeList.length, 1);

  const applied = applyStudentPromotion({
    students,
    preview,
    sourceYear: '২০২৬',
    sourceClass: '৭ম',
    targetYear: '২০২৭',
    targetClass: '৮ম',
    executedBy: 'অধ্যক্ষ',
  });

  const raf = applied.updatedStudents.find((s) => s.id === 'st-1')!;
  assert.equal(raf.className, '৮ম');
  assert.equal(raf.academicYear, '২০২৭');
  assert.equal(raf.academicHistory?.length, 1);
  assert.equal(raf.academicHistory?.[0].className, '৭ম');
  assert.equal(raf.academicHistory?.[0].academicYear, '২০২৬');
  assert.equal(raf.academicHistory?.[0].outcome, 'Promoted');

  const mina = applied.updatedStudents.find((s) => s.id === 'st-2')!;
  assert.equal(mina.className, '৭ম');
  assert.equal(mina.academicYear, '২০২৭');
  assert.equal(mina.academicHistory?.[0].outcome, 'Retained');

  const sakib = applied.updatedStudents.find((s) => s.id === 'st-3')!;
  assert.equal(sakib.status, 'Withdrawn');

  // Re-running same promotion batch blocks duplicates!
  const dupPreview = buildPromotionPreview({
    students: applied.updatedStudents,
    sourceYear: '২০২৬',
    sourceClass: '৭ম',
    targetYear: '২০২৭',
    targetClass: '৮ম',
    decisions: {},
    existingBatches: [applied.batch],
  });
  assert.equal(dupPreview.alreadyPromotedIds.length, 2);
});

test('Dependency checks detect linked marks, attendance, fees, salaries, and academic history', () => {
  const sDep = checkStudentDependencies(
    { ...students[0], academicHistory: [{ id: 'h1', academicYear: '২০২৫', className: '৬ষ্ঠ', section: 'ক', roll: 1, group: 'সাধারণ', status: 'Active', outcome: 'Promoted', recordedAt: '' }] },
    [{ id: 'm1', examId: 'e1', className: '৭ম', section: 'ক', subject: 'গণিত', teacherName: '', fullMarks: 100, passMarks: 33, writtenMax: 70, mcqMax: 30, practicalMax: 0, status: 'Submitted', updatedAt: '', history: [], rows: [{ studentId: 'STD-1', studentName: 'রাফি', roll: 1, written: 50, mcq: 20, practical: 0, absent: false }] }],
    [{ id: 'a1', date: '2026-01-01', academicYear: '২০২৬', className: '৭ম', section: 'ক', records: { 'STD-1': 'Present' }, markedByName: '', markedByRole: 'principal', updatedAt: '' }],
    []
  );
  assert.equal(sDep.hasDependencies, true);
  assert.equal(sDep.reasons.length, 3);

  const tDep = checkTeacherDependencies(teachers[0], [], [], [
    { id: 'sal1', teacherId: 'TCH-1', teacherRecordId: 't1', teacherName: 'করিম স্যার', designation: '', department: '', academicYear: '২০২৬', month: 1, year: 2026, monthLabel: 'জানুয়ারি', salaryAmount: 20000, paidAmount: 20000, remainingAmount: 0, status: 'Paid', dueDate: '2026-01-31', installments: [], updatedAt: '' },
  ]);
  assert.equal(tDep.hasDependencies, true);
  assert.equal(tDep.reasons.length, 1);
});
