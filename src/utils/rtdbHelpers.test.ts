import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExamRecord, MarkSheetRecord, StudentRecord, TeacherRecord } from '../data/portalTypes';
import {
  buildRealSubjectMarksForStudent,
  getTeacherSlotsForExam,
  mergeStudentsIntoMarkRows,
  resolveActiveStudent,
  resolveActiveTeacher,
  sanitizeRtdbKey,
  stripUndefinedDeep,
} from './rtdbHelpers';

test('sanitizeRtdbKey removes forbidden Firebase key characters', () => {
  assert.equal(sanitizeRtdbKey('INS-2026/01.test #1'), 'INS-2026_01_test_1');
});

test('stripUndefinedDeep removes undefined fields recursively without breaking arrays', () => {
  const cleaned = stripUndefinedDeep({
    a: 1,
    b: undefined,
    nested: { x: 'ok', y: undefined },
    list: [{ k: 1, m: undefined }],
  });
  assert.deepEqual(cleaned, { a: 1, nested: { x: 'ok' }, list: [{ k: 1 }] });
});

test('resolveActiveTeacher and resolveActiveStudent match by uid, email, or name', () => {
  const teachers: TeacherRecord[] = [
    {
      id: 't1',
      uid: 'uid-t1',
      teacherId: 'TCH-1',
      name: 'রহিম স্যার',
      designation: 'শিক্ষক',
      department: 'গণিত',
      qualification: 'MSc',
      phone: '017',
      email: 'rahim@school.edu.bd',
      assignments: [],
    },
  ];
  assert.equal(resolveActiveTeacher(teachers, { uid: 'uid-t1' })?.id, 't1');
  assert.equal(resolveActiveTeacher(teachers, { email: 'RAHIM@school.edu.bd' })?.id, 't1');
  assert.equal(resolveActiveTeacher(teachers, { uid: 'other' }), null);

  const students: StudentRecord[] = [
    {
      id: 's1',
      uid: 'uid-s1',
      email: 'rafi@school.edu.bd',
      studentId: 'STU-1',
      name: 'রাফি',
      roll: 1,
      className: 'নবম',
      section: 'ক',
      group: 'বিজ্ঞান',
      session: '২০২৬',
      dob: '',
      gender: 'ছাত্র',
      fatherName: '',
      motherName: '',
      guardianName: '',
      guardianPhone: '',
      address: '',
      previousSchool: '',
      status: 'Active',
      fourthSubject: 'উচ্চতর গণিত',
      attendanceRate: 100,
    },
  ];
  assert.equal(resolveActiveStudent(students, { uid: 'uid-s1' })?.id, 's1');
  assert.equal(resolveActiveStudent(students, { email: 'rafi@school.edu.bd' })?.id, 's1');
  assert.equal(resolveActiveStudent(students, { uid: 'other' }), null);
});

test('getTeacherSlotsForExam returns assigned class/section/subject slots only for that teacher', () => {
  const teacher: TeacherRecord = {
    id: 't1',
    uid: 'uid-t1',
    teacherId: 'TCH-1',
    name: 'কামরুল হাসান',
    designation: 'সহকারী শিক্ষক',
    department: 'গণিত',
    qualification: 'MSc',
    phone: '017',
    email: 'kamrul@school.edu.bd',
    assignments: [{ className: 'নবম', section: 'ক', subject: 'গণিত' }],
  };
  const exam: ExamRecord = {
    id: 'exm-1',
    name: 'অর্ধবার্ষিক ২০২৬',
    type: 'অর্ধবার্ষিক',
    session: '২০২৬',
    className: 'নবম',
    sections: ['ক', 'খ'],
    subjects: ['গণিত', 'বাংলা'],
    startDate: '২০২৬-০৬-০১',
    duration: '৩ ঘণ্টা',
    instructions: '',
    admitPublished: false,
    resultStatus: 'Draft',
    routine: [],
  };
  const sheets: MarkSheetRecord[] = [
    {
      id: 'mk-1',
      examId: 'exm-1',
      className: 'নবম',
      section: 'ক',
      subject: 'গণিত',
      teacherName: 'কামরুল হাসান',
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 70,
      mcqMax: 30,
      practicalMax: 0,
      status: 'Draft',
      updatedAt: 'আজ',
      rows: [],
      history: [],
    },
    {
      id: 'mk-2',
      examId: 'exm-1',
      className: 'নবম',
      section: 'খ',
      subject: 'বাংলা',
      teacherName: 'অন্য শিক্ষক',
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 70,
      mcqMax: 30,
      practicalMax: 0,
      status: 'Draft',
      updatedAt: 'আজ',
      rows: [],
      history: [],
    },
  ];
  const slots = getTeacherSlotsForExam(exam, teacher, sheets);
  assert.equal(slots.length, 1);
  assert.equal(slots[0].subject, 'গণিত');
  assert.equal(slots[0].section, 'ক');
});

test('mergeStudentsIntoMarkRows keeps entered marks and adds newly admitted students', () => {
  const students: StudentRecord[] = [
    {
      id: 's1',
      studentId: 'STU-1',
      name: 'এক',
      roll: 1,
      className: 'নবম',
      section: 'ক',
      group: 'বিজ্ঞান',
      session: '২০২৬',
      dob: '',
      gender: 'ছাত্র',
      fatherName: '',
      motherName: '',
      guardianName: '',
      guardianPhone: '',
      address: '',
      previousSchool: '',
      status: 'Active',
      fourthSubject: '',
      attendanceRate: 100,
    },
    {
      id: 's2',
      studentId: 'STU-2',
      name: 'দুই',
      roll: 2,
      className: 'নবম',
      section: 'ক',
      group: 'বিজ্ঞান',
      session: '২০২৬',
      dob: '',
      gender: 'ছাত্র',
      fatherName: '',
      motherName: '',
      guardianName: '',
      guardianPhone: '',
      address: '',
      previousSchool: '',
      status: 'Active',
      fourthSubject: '',
      attendanceRate: 100,
    },
  ];
  const merged = mergeStudentsIntoMarkRows(
    [{ studentId: 'STU-1', studentName: 'এক', roll: 1, written: 55, mcq: 25, practical: 0, absent: false }],
    students,
    'নবম',
    'ক'
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].written, 55);
  assert.equal(merged[1].studentId, 'STU-2');
});

test('buildRealSubjectMarksForStudent sums written, mcq, practical, and custom scores', () => {
  const student: StudentRecord = {
    id: 's1',
    studentId: 'STU-1',
    name: 'এক',
    roll: 1,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '',
    gender: 'ছাত্র',
    fatherName: '',
    motherName: '',
    guardianName: '',
    guardianPhone: '',
    address: '',
    previousSchool: '',
    status: 'Active',
    fourthSubject: 'উচ্চতর গণিত',
    attendanceRate: 100,
  };
  const sheets: MarkSheetRecord[] = [
    {
      id: 'mk-1',
      examId: 'exm-1',
      className: 'নবম',
      section: 'ক',
      subject: 'পদার্থবিজ্ঞান',
      teacherName: 'শিক্ষক',
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 50,
      mcqMax: 25,
      practicalMax: 25,
      status: 'Submitted',
      updatedAt: 'আজ',
      rows: [
        {
          studentId: 'STU-1',
          studentName: 'এক',
          roll: 1,
          written: 42,
          mcq: 21,
          practical: 24,
          customScores: {},
          absent: false,
        },
      ],
      history: [],
    },
  ];
  const marks = buildRealSubjectMarksForStudent(student, 'exm-1', sheets, true);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].obtained, 87);
  assert.equal(marks[0].total, 100);
});
