import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  StudentRecord,
  TeacherRecord,
} from '../data/portalTypes';
import {
  buildMarksOverviewEntries,
  evaluateMarkRow,
  getSubjectsForManualEntry,
  resolveManualEntrySpec,
  summarizeTeacherProgress,
} from './marksOverview';

const CLASSES: ClassRecord[] = [
  {
    id: 'cls-9',
    name: 'নবম',
    code: 'CLS-09',
    level: 'মাধ্যমিক',
    sections: [
      { id: 'sec-a', name: 'ক', code: 'A', capacity: 60, studentCount: 2, classTeacher: 'কামরুল' },
      { id: 'sec-b', name: 'খ', code: 'B', capacity: 60, studentCount: 1, classTeacher: 'সাবরিনা' },
    ],
    subjects: [
      {
        id: 'sub-bn',
        code: '101',
        name: 'বাংলা',
        isOptional: false,
        group: 'সকল',
        sections: ['ক', 'খ'],
        fullMarks: 100,
        passMarks: 33,
        writtenMax: 70,
        mcqMax: 30,
        practicalMax: 0,
      },
      {
        id: 'sub-phy',
        code: '136',
        name: 'পদার্থবিজ্ঞান',
        isOptional: false,
        group: 'বিজ্ঞান',
        sections: ['ক'],
        fullMarks: 100,
        passMarks: 33,
        writtenMax: 50,
        mcqMax: 25,
        practicalMax: 25,
      },
    ],
  },
];

const TEACHERS: TeacherRecord[] = [
  {
    id: 't1',
    teacherId: 'TCH-01',
    name: 'কামরুল হাসান',
    designation: 'শিক্ষক',
    department: 'বিজ্ঞান',
    qualification: 'MSc',
    phone: '01700',
    email: 'k@example.com',
    assignments: [
      { className: 'নবম', section: 'ক', subject: 'বাংলা' },
      { className: 'নবম', section: 'ক', subject: 'পদার্থবিজ্ঞান' },
    ],
  },
  {
    id: 't2',
    teacherId: 'TCH-02',
    name: 'সাবরিনা জাহান',
    designation: 'শিক্ষক',
    department: 'বাংলা',
    qualification: 'MA',
    phone: '01800',
    email: 's@example.com',
    assignments: [{ className: 'নবম', section: 'খ', subject: 'বাংলা' }],
  },
];

const STUDENTS: StudentRecord[] = [
  {
    id: 'st1',
    studentId: 'STU-1',
    name: 'রাফসান',
    roll: 1,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-01-01',
    gender: 'ছাত্র',
    fatherName: 'পিতা ১',
    motherName: 'মাতা ১',
    guardianName: 'পিতা ১',
    guardianPhone: '01711111111',
    address: 'ঢাকা',
    previousSchool: 'ক স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 95,
  },
  {
    id: 'st2',
    studentId: 'STU-2',
    name: 'তানিয়া',
    roll: 2,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-02-02',
    gender: 'ছাত্রী',
    fatherName: 'পিতা ২',
    motherName: 'মাতা ২',
    guardianName: 'পিতা ২',
    guardianPhone: '01722222222',
    address: 'ঢাকা',
    previousSchool: 'খ স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 98,
  },
  {
    id: 'st3',
    studentId: 'STU-3',
    name: 'নাদিম',
    roll: 1,
    className: 'নবম',
    section: 'খ',
    group: 'মানবিক',
    session: '২০২৬',
    dob: '2011-03-03',
    gender: 'ছাত্র',
    fatherName: 'পিতা ৩',
    motherName: 'মাতা ৩',
    guardianName: 'পিতা ৩',
    guardianPhone: '01733333333',
    address: 'ঢাকা',
    previousSchool: 'গ স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 90,
  },
];

const EXAM: ExamRecord = {
  id: 'ex-1',
  name: 'অর্ধবার্ষিক ২০২৬',
  type: 'অর্ধবার্ষিক',
  session: '২০২৬',
  className: 'নবম',
  sections: ['ক', 'খ'],
  subjects: ['বাংলা', 'পদার্থবিজ্ঞান'],
  startDate: '2026-06-01',
  duration: '২ ঘণ্টা',
  instructions: '',
  admitPublished: true,
  resultStatus: 'Draft',
  routine: [],
  classConfigs: [
    {
      classId: 'cls-9',
      className: 'নবম',
      sectionName: 'ক',
      sections: ['ক'],
      subjects: [
        {
          subjectId: 'sub-bn',
          subjectCode: '101',
          subjectName: 'বাংলা',
          isOptional: false,
          isFourthSubject: false,
          pattern: 'mcq_cq',
          passingSystem: 'separate',
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false },
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          assignedTeacher: 'কামরুল হাসান',
          schedule: { date: '', startTime: '', endTime: '', duration: '', room: '', center: '' },
        },
        {
          subjectId: 'sub-phy',
          subjectCode: '136',
          subjectName: 'পদার্থবিজ্ঞান',
          isOptional: false,
          isFourthSubject: false,
          pattern: 'mcq_cq_practical',
          passingSystem: 'separate',
          mcq: { enabled: true, fullMarks: 25, passMarks: 8, separatePass: true, negativeMarking: false },
          cq: { enabled: true, fullMarks: 50, passMarks: 17, separatePass: true },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: true, fullMarks: 25, passMarks: 8, separatePass: true },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          assignedTeacher: 'কামরুল হাসান',
          schedule: { date: '', startTime: '', endTime: '', duration: '', room: '', center: '' },
        },
      ],
    },
    {
      classId: 'cls-9',
      className: 'নবম',
      sectionName: 'খ',
      sections: ['খ'],
      subjects: [
        {
          subjectId: 'sub-bn',
          subjectCode: '101',
          subjectName: 'বাংলা',
          isOptional: false,
          isFourthSubject: false,
          pattern: 'mcq_cq',
          passingSystem: 'separate',
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false },
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          assignedTeacher: 'সাবরিনা জাহান',
          schedule: { date: '', startTime: '', endTime: '', duration: '', room: '', center: '' },
        },
      ],
    },
  ],
};

const SHEETS: MarkSheetRecord[] = [
  {
    id: 'mk-1',
    examId: 'ex-1',
    className: 'নবম',
    section: 'ক',
    subject: 'বাংলা',
    teacherName: 'কামরুল হাসান',
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 70,
    mcqMax: 30,
    practicalMax: 0,
    passingSystem: 'separate',
    status: 'Submitted',
    updatedAt: 'আজ',
    rows: [
      { studentId: 'STU-1', studentName: 'রাফসান', roll: 1, written: 55, mcq: 25, practical: 0, absent: false },
      { studentId: 'STU-2', studentName: 'তানিয়া', roll: 2, written: 60, mcq: 26, practical: 0, absent: false },
    ],
    history: [],
  },
  {
    id: 'mk-2',
    examId: 'ex-1',
    className: 'নবম',
    section: 'ক',
    subject: 'পদার্থবিজ্ঞান',
    teacherName: 'কামরুল হাসান',
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 50,
    mcqMax: 25,
    practicalMax: 25,
    passingSystem: 'separate',
    status: 'Draft',
    updatedAt: 'আজ',
    rows: [
      { studentId: 'STU-1', studentName: 'রাফসান', roll: 1, written: 40, mcq: 20, practical: 20, absent: false },
      { studentId: 'STU-2', studentName: 'তানিয়া', roll: 2, written: 0, mcq: 0, practical: 0, absent: false },
    ],
    history: [],
  },
];

test('buildMarksOverviewEntries tracks complete, partial, and not-started slots per section', () => {
  const entries = buildMarksOverviewEntries({
    exams: [EXAM],
    classes: CLASSES,
    teachers: TEACHERS,
    students: STUDENTS,
    markSheets: SHEETS,
  });

  assert.equal(entries.length, 3);
  const bnA = entries.find((e) => e.section === 'ক' && e.subject === 'বাংলা')!;
  const phyA = entries.find((e) => e.section === 'ক' && e.subject === 'পদার্থবিজ্ঞান')!;
  const bnB = entries.find((e) => e.section === 'খ' && e.subject === 'বাংলা')!;

  assert.equal(bnA.completionState, 'Complete');
  assert.equal(bnA.enteredCount, 2);
  assert.equal(bnA.remainingCount, 0);

  assert.equal(phyA.completionState, 'Partial');
  assert.equal(phyA.enteredCount, 1);
  assert.equal(phyA.remainingCount, 1);

  assert.equal(bnB.completionState, 'NotStarted');
  assert.equal(bnB.enteredCount, 0);
  assert.equal(bnB.remainingCount, 1);
});

test('summarizeTeacherProgress aggregates assigned subjects and remaining students per teacher', () => {
  const entries = buildMarksOverviewEntries({
    exams: [EXAM],
    classes: CLASSES,
    teachers: TEACHERS,
    students: STUDENTS,
    markSheets: SHEETS,
  });
  const summaries = summarizeTeacherProgress(entries);
  const kamrul = summaries.find((t) => t.teacherName === 'কামরুল হাসান')!;
  const sabrina = summaries.find((t) => t.teacherName === 'সাবরিনা জাহান')!;

  assert.equal(kamrul.totalSubjects, 2);
  assert.equal(kamrul.completedSubjects, 1);
  assert.equal(kamrul.partialSubjects, 1);
  assert.equal(kamrul.enteredStudents, 3);
  assert.equal(kamrul.remainingStudents, 1);

  assert.equal(sabrina.totalSubjects, 1);
  assert.equal(sabrina.notStartedSubjects, 1);
  assert.equal(sabrina.remainingStudents, 1);
});

test('getSubjectsForManualEntry isolates section subjects cleanly', () => {
  assert.deepEqual(getSubjectsForManualEntry(CLASSES, EXAM, 'নবম', 'ক'), ['বাংলা', 'পদার্থবিজ্ঞান']);
  assert.deepEqual(getSubjectsForManualEntry(CLASSES, EXAM, 'নবম', 'খ'), ['বাংলা']);
});

test('resolveManualEntrySpec resolves configured exam components and suggested teacher', () => {
  const spec = resolveManualEntrySpec({
    exam: EXAM,
    classes: CLASSES,
    teachers: TEACHERS,
    className: 'নবম',
    section: 'খ',
    subjectName: 'বাংলা',
    markSheets: SHEETS,
  });
  assert.equal(spec.suggestedTeacherName, 'সাবরিনা জাহান');
  assert.equal(spec.fullMarks, 100);
  assert.equal(spec.mcqMax, 30);
  assert.equal(spec.writtenMax, 70);
  assert.equal(spec.components.length, 2);
});

test('evaluateMarkRow enforces separate pass rule and absent status', () => {
  const components = [
    { key: 'written', label: 'লিখিত', fullMarks: 70, passMarks: 23, separatePass: true },
    { key: 'mcq', label: 'MCQ', fullMarks: 30, passMarks: 10, separatePass: true },
  ];
  const failedMcq = evaluateMarkRow(
    { studentId: 'STU-1', studentName: 'রাফসান', roll: 1, written: 50, mcq: 8, practical: 0, absent: false },
    components,
    100,
    33,
    'separate'
  );
  assert.equal(failedMcq.passed, false);
  assert.equal(failedMcq.grade.letter, 'F');
  assert.equal(failedMcq.reason, 'MCQ-এ ফেল');

  const absentRow = evaluateMarkRow(
    { studentId: 'STU-1', studentName: 'রাফসান', roll: 1, written: 0, mcq: 0, practical: 0, absent: true },
    components,
    100,
    33,
    'separate'
  );
  assert.equal(absentRow.passed, false);
  assert.equal(absentRow.reason, 'অনুপস্থিত');
});
