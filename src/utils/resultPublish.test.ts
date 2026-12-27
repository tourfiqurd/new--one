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
  buildDetailedStudentMarks,
  evaluateExamPublishReadiness,
  examMatchesStudent,
  getPublishedTeacherResultGroups,
} from './resultPublish';
import { calculateTranscriptGpa } from './academic';

const baseClasses: ClassRecord[] = [
  {
    id: 'cls-9',
    name: 'নবম',
    code: '09',
    level: 'মাধ্যমিক',
    sections: [
      { id: 'sec-a', name: 'ক', code: 'A', capacity: 60, studentCount: 2, classTeacher: 'কামরুল হাসান' },
      { id: 'sec-b', name: 'খ', code: 'B', capacity: 60, studentCount: 0, classTeacher: 'ফারজানা নূর' },
    ],
    subjects: [
      {
        id: 's-bn',
        name: 'বাংলা',
        code: '101',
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
        id: 's-mt',
        name: 'গণিত',
        code: '109',
        isOptional: false,
        group: 'সকল',
        sections: ['ক'],
        fullMarks: 100,
        passMarks: 33,
        writtenMax: 70,
        mcqMax: 30,
        practicalMax: 0,
      },
    ],
  },
];

const baseTeachers: TeacherRecord[] = [
  {
    id: 't1',
    teacherId: 'T-01',
    name: 'কামরুল হাসান',
    designation: 'সহকারী শিক্ষক',
    department: 'গণিত',
    qualification: 'MSc',
    phone: '01700000001',
    email: 't1@school.edu.bd',
    assignments: [
      { className: 'নবম', section: 'ক', subject: 'গণিত', isClassTeacher: true },
    ],
  },
  {
    id: 't2',
    teacherId: 'T-02',
    name: 'ফারজানা নূর',
    designation: 'সহকারী শিক্ষক',
    department: 'বাংলা',
    qualification: 'MA',
    phone: '01700000002',
    email: 't2@school.edu.bd',
    assignments: [
      { className: 'নবম', section: 'ক', subject: 'বাংলা', isClassTeacher: false },
    ],
  },
];

const baseStudents: StudentRecord[] = [
  {
    id: 'st1',
    studentId: 'STU-1',
    name: 'রাফি',
    roll: 1,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-01-01',
    gender: 'ছাত্র',
    fatherName: 'পিতা',
    motherName: 'মাতা',
    guardianName: 'অভিভাবক',
    guardianPhone: '01711111111',
    address: 'ঢাকা',
    previousSchool: 'স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 95,
  },
  {
    id: 'st2',
    studentId: 'STU-2',
    name: 'মিম',
    roll: 2,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-02-02',
    gender: 'ছাত্রী',
    fatherName: 'পিতা',
    motherName: 'মাতা',
    guardianName: 'অভিভাবক',
    guardianPhone: '01722222222',
    address: 'ঢাকা',
    previousSchool: 'স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 92,
  },
];

const baseExam: ExamRecord = {
  id: 'ex-1',
  name: 'অর্ধবার্ষিক ২০২৬',
  type: 'অর্ধবার্ষিক',
  session: '২০২৬',
  className: 'নবম',
  sections: ['ক', 'খ'],
  subjects: ['বাংলা', 'গণিত'],
  startDate: '2026-06-01',
  duration: '৩ ঘণ্টা',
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
          subjectId: 's-bn',
          subjectCode: '101',
          subjectName: 'বাংলা',
          isOptional: false,
          isFourthSubject: false,
          assignedTeacher: 'ফারজানা নূর',
          pattern: 'mcq_cq',
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          passingSystem: 'separate',
          schedule: { date: '2026-06-01', startTime: '10:00', endTime: '13:00', duration: '৩ ঘণ্টা', room: '101', center: 'ক্যাম্পাস' },
        },
        {
          subjectId: 's-mt',
          subjectCode: '109',
          subjectName: 'গণিত',
          isOptional: false,
          isFourthSubject: false,
          assignedTeacher: 'কামরুল হাসান',
          pattern: 'mcq_cq',
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          passingSystem: 'separate',
          schedule: { date: '2026-06-03', startTime: '10:00', endTime: '13:00', duration: '৩ ঘণ্টা', room: '101', center: 'ক্যাম্পাস' },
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
          subjectId: 's-bn',
          subjectCode: '101',
          subjectName: 'বাংলা',
          isOptional: false,
          isFourthSubject: false,
          assignedTeacher: 'ফারজানা নূর',
          pattern: 'mcq_cq',
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          passingSystem: 'separate',
          schedule: { date: '2026-06-01', startTime: '10:00', endTime: '13:00', duration: '৩ ঘণ্টা', room: '102', center: 'ক্যাম্পাস' },
        },
      ],
    },
  ],
};

function makeCompleteSheet(id: string, subject: string, teacherName: string, status: MarkSheetRecord['status'] = 'Submitted'): MarkSheetRecord {
  return {
    id,
    examId: 'ex-1',
    className: 'নবম',
    section: 'ক',
    subject,
    teacherName,
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 70,
    mcqMax: 30,
    practicalMax: 0,
    passingSystem: 'separate',
    status,
    updatedAt: '2026-06-10',
    rows: [
      { studentId: 'STU-1', studentName: 'রাফি', roll: 1, written: 55, mcq: 25, practical: 0, absent: false },
      { studentId: 'STU-2', studentName: 'মিম', roll: 2, written: 60, mcq: 27, practical: 0, absent: false },
    ],
    history: [],
  };
}

test('blocks publish when any teacher/subject marks sheet is missing, Draft, Returned, or partial', () => {
  const onlyOneSubmitted = [makeCompleteSheet('m1', 'বাংলা', 'ফারজানা নূর', 'Submitted')];
  const rMissing = evaluateExamPublishReadiness({
    exam: baseExam,
    classes: baseClasses,
    teachers: baseTeachers,
    students: baseStudents,
    markSheets: onlyOneSubmitted,
  });
  assert.equal(rMissing.canPublish, false);
  assert.equal(rMissing.totalActiveSlots, 2);
  assert.equal(rMissing.completedActiveSlots, 1);
  assert.equal(rMissing.pendingSlots.length, 1);
  assert.equal(rMissing.pendingSlots[0].subject, 'গণিত');

  const draftSecond = [
    ...onlyOneSubmitted,
    makeCompleteSheet('m2', 'গণিত', 'কামরুল হাসান', 'Draft'),
  ];
  assert.equal(
    evaluateExamPublishReadiness({
      exam: baseExam,
      classes: baseClasses,
      teachers: baseTeachers,
      students: baseStudents,
      markSheets: draftSecond,
    }).canPublish,
    false
  );

  const returnedSecond = [
    ...onlyOneSubmitted,
    makeCompleteSheet('m2', 'গণিত', 'কামরুল হাসান', 'Returned'),
  ];
  assert.equal(
    evaluateExamPublishReadiness({
      exam: baseExam,
      classes: baseClasses,
      teachers: baseTeachers,
      students: baseStudents,
      markSheets: returnedSecond,
    }).canPublish,
    false
  );

  const partialSecond: MarkSheetRecord = {
    ...makeCompleteSheet('m2', 'গণিত', 'কামরুল হাসান', 'Submitted'),
    rows: [{ studentId: 'STU-1', studentName: 'রাফি', roll: 1, written: 50, mcq: 20, practical: 0, absent: false }],
  };
  const rPartial = evaluateExamPublishReadiness({
    exam: baseExam,
    classes: baseClasses,
    teachers: baseTeachers,
    students: baseStudents,
    markSheets: [...onlyOneSubmitted, partialSecond],
  });
  assert.equal(rPartial.canPublish, false);
  assert.equal(rPartial.pendingSlots[0].remainingCount, 1);
});

test('allows publish when all active slots are complete even if an empty section has 0 students', () => {
  const allComplete = [
    makeCompleteSheet('m1', 'বাংলা', 'ফারজানা নূর', 'Submitted'),
    makeCompleteSheet('m2', 'গণিত', 'কামরুল হাসান', 'Verified'),
  ];
  const r = evaluateExamPublishReadiness({
    exam: baseExam,
    classes: baseClasses,
    teachers: baseTeachers,
    students: baseStudents,
    markSheets: allComplete,
  });
  assert.equal(r.canPublish, true);
  assert.equal(r.totalActiveSlots, 2);
  assert.equal(r.completedActiveSlots, 2);
  assert.equal(r.pendingSlots.length, 0);
  assert.equal(r.emptySlots.length, 1);
});

test('blocks publish when there are zero active students/slots', () => {
  const r = evaluateExamPublishReadiness({
    exam: baseExam,
    classes: baseClasses,
    teachers: baseTeachers,
    students: [],
    markSheets: [],
  });
  assert.equal(r.canPublish, false);
  assert.equal(r.totalActiveSlots, 0);
});

test('examMatchesStudent respects per-section classConfigs and legacy exams', () => {
  assert.equal(examMatchesStudent(baseExam, baseStudents[0]), true);
  const otherClassStudent: StudentRecord = { ...baseStudents[0], id: 'st3', className: 'অষ্টম', section: 'ক' };
  assert.equal(examMatchesStudent(baseExam, otherClassStudent), false);
  const legacyExam: ExamRecord = { ...baseExam, classConfigs: undefined, className: 'নবম', sections: ['ক'] };
  assert.equal(examMatchesStudent(legacyExam, baseStudents[0]), true);
  assert.equal(examMatchesStudent(legacyExam, { ...baseStudents[0], section: 'খ' }), false);
});

test('getPublishedTeacherResultGroups hides unpublished exams and scopes strictly to teacher slots', () => {
  const sheets = [
    makeCompleteSheet('m1', 'বাংলা', 'ফারজানা নূর', 'Submitted'),
    makeCompleteSheet('m2', 'গণিত', 'কামরুল হাসান', 'Verified'),
  ];
  assert.equal(getPublishedTeacherResultGroups([baseExam], baseTeachers[0], sheets).length, 0);

  const publishedExam: ExamRecord = { ...baseExam, resultStatus: 'Published' };
  const groups = getPublishedTeacherResultGroups([publishedExam], baseTeachers[0], sheets);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].slots.length, 1);
  assert.equal(groups[0].slots[0].subject, 'গণিত');
});

test('buildDetailedStudentMarks enforces separate-pass failure and includes component breakdown', () => {
  const sheet: MarkSheetRecord = {
    id: 'm-sep',
    examId: 'ex-1',
    className: 'নবম',
    section: 'ক',
    subject: 'গণিত',
    teacherName: 'কামরুল হাসান',
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 70,
    mcqMax: 30,
    practicalMax: 0,
    passingSystem: 'separate',
    components: [
      { key: 'written', label: 'লিখিত', fullMarks: 70, passMarks: 23, separatePass: true },
      { key: 'mcq', label: 'MCQ', fullMarks: 30, passMarks: 10, separatePass: true },
    ],
    status: 'Verified',
    updatedAt: '2026-06-10',
    rows: [
      { studentId: 'STU-1', studentName: 'রাফি', roll: 1, written: 45, mcq: 5, practical: 0, absent: false },
    ],
    history: [],
  };
  const detailed = buildDetailedStudentMarks(baseStudents[0], 'ex-1', [sheet]);
  assert.equal(detailed.length, 1);
  assert.equal(detailed[0].obtained, 50);
  assert.equal(detailed[0].passedOverride, false);
  assert.equal(detailed[0].letterOverride, 'F');
  assert.equal(detailed[0].componentBreakdown?.length, 2);

  const summary = calculateTranscriptGpa(detailed, true);
  assert.equal(summary.passed, false);
  assert.equal(summary.finalGpa, 0);
});
