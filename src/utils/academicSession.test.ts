import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneClassesForSession,
  cloneTeachersForSession,
  computeSessionCountsByYear,
  filterPortalDataByAcademicYear,
  normalizeYearKey,
  resolveAvailableSessions,
  suggestNextAcademicYear,
  validateNewSessionInput,
  type SessionScopedCollections,
} from './academicSession';
import type { SchoolSettings } from '../data/portalTypes';

const BASE_SETTINGS: SchoolSettings = {
  schoolName: 'আদর্শ বিদ্যালয়',
  eiin: '108422',
  address: 'ঢাকা',
  phone: '01711',
  email: 'p@school.edu',
  academicYear: '২০২৬',
  session: 'জানুয়ারি – ডিসেম্বর',
  idFormat: 'STU-{YEAR}-{ROLL}',
  fourthBonusEnabled: true,
  fourthBonusThreshold: 2,
  defaultPassPercent: 33,
  admitTemplate: 'ক্লাসিক A4',
  marksheetTemplate: 'বোর্ড স্ট্যান্ডার্ড A4',
  language: 'বাংলা',
  notifySms: true,
  notifyEmail: true,
  notifyGuardian: true,
  optionalSubjectsByClass: {},
};

function makeSampleData(): SessionScopedCollections {
  return {
    classes: [
      {
        id: 'cls-2026-9',
        name: 'নবম',
        code: '9',
        level: 'মাধ্যমিক',
        sections: [
          {
            id: 'sec-k',
            name: 'ক',
            code: 'A',
            capacity: 45,
            studentCount: 2,
            classTeacher: 'করিম স্যার',
          },
        ],
        subjects: [
          {
            id: 'sub-bn',
            code: '101',
            name: 'বাংলা',
            isOptional: false,
            group: 'সকল',
            fullMarks: 100,
            passMarks: 33,
            writtenMax: 70,
            mcqMax: 30,
            practicalMax: 0,
          },
        ],
      },
      {
        id: 'cls-2027-9',
        name: 'একাদশ',
        code: '11',
        level: 'উচ্চ মাধ্যমিক',
        academicYear: '২০২৭',
        sections: [],
        subjects: [],
      },
    ],
    teachers: [
      {
        id: 'tch-1',
        teacherId: 'TCH-1',
        name: 'করিম স্যার',
        designation: 'শিক্ষক',
        department: 'বাংলা',
        qualification: 'এমএ',
        phone: '017',
        email: 'k@school.edu',
        assignments: [{ className: 'নবম', section: 'ক', subject: 'বাংলা' }],
      },
    ],
    students: [
      {
        id: 'std-1',
        studentId: 'STU-2026-01',
        name: 'সাব্বির',
        roll: 1,
        className: 'নবম',
        section: 'ক',
        group: 'বিজ্ঞান',
        session: '২০২৬',
        dob: '2011-01-01',
        gender: 'ছাত্র',
        fatherName: 'পিতা',
        motherName: 'মাতা',
        guardianName: 'পিতা',
        guardianPhone: '017',
        address: 'ঢাকা',
        previousSchool: 'স্কুল',
        status: 'Active',
        fourthSubject: '',
        attendanceRate: 95,
      },
      {
        id: 'std-2',
        studentId: 'STU-2027-01',
        name: 'নাবিলা',
        roll: 1,
        className: 'একাদশ',
        section: 'ক',
        group: 'বিজ্ঞান',
        session: '২০২৭',
        academicYear: '২০২৭',
        dob: '2010-01-01',
        gender: 'ছাত্রী',
        fatherName: 'পিতা',
        motherName: 'মাতা',
        guardianName: 'পিতা',
        guardianPhone: '018',
        address: 'ঢাকা',
        previousSchool: 'স্কুল',
        status: 'Active',
        fourthSubject: '',
        attendanceRate: 98,
      },
    ],
    exams: [
      {
        id: 'exm-2026',
        name: 'অর্ধবার্ষিক ২০২৬',
        type: 'অর্ধবার্ষিক',
        session: '২০২৬',
        className: 'নবম',
        sections: ['ক'],
        subjects: ['বাংলা'],
        startDate: '2026-06-10',
        duration: '৩ ঘন্টা',
        instructions: '',
        admitPublished: true,
        resultStatus: 'Published',
        routine: [],
      },
      {
        id: 'exm-2027',
        name: 'অর্ধবার্ষিক ২০২৭',
        type: 'অর্ধবার্ষিক',
        academicYear: '2027',
        session: 'জানুয়ারি – ডিসেম্বর',
        className: 'একাদশ',
        sections: ['ক'],
        subjects: ['বাংলা'],
        startDate: '2027-06-10',
        duration: '৩ ঘন্টা',
        instructions: '',
        admitPublished: false,
        resultStatus: 'Draft',
        routine: [],
      },
    ],
    markSheets: [
      {
        id: 'mk-2026',
        examId: 'exm-2026',
        className: 'নবম',
        section: 'ক',
        subject: 'বাংলা',
        teacherName: 'করিম স্যার',
        fullMarks: 100,
        passMarks: 33,
        writtenMax: 70,
        mcqMax: 30,
        practicalMax: 0,
        status: 'Submitted',
        updatedAt: 'আজ',
        rows: [],
        history: [],
      },
      {
        id: 'mk-2027',
        examId: 'exm-2027',
        className: 'একাদশ',
        section: 'ক',
        subject: 'বাংলা',
        teacherName: 'করিম স্যার',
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
    ],
    assignments: [
      {
        id: 'asg-2026',
        title: 'হোমওয়ার্ক ২০২৬',
        instructions: '',
        className: 'নবম',
        section: 'ক',
        subject: 'বাংলা',
        teacherName: 'করিম স্যার',
        assignedAt: 'আজ',
        dueDate: 'কাল',
        maxMarks: 20,
        status: 'Published',
        submissions: [],
      },
    ],
    notices: [
      {
        id: 'n-inst-2026',
        title: 'স্কুল নোটিশ ২০২৬',
        body: '',
        category: 'সাধারণ',
        scope: 'institution',
        targetAudience: 'সকল',
        publishedAt: 'আজ',
        status: 'Published',
        author: 'অধ্যক্ষ',
      },
      {
        id: 'n-platform',
        title: 'প্ল্যাটফর্ম নোটিশ',
        body: '',
        category: 'সিস্টেম',
        scope: 'platform',
        targetAudience: 'সকল',
        publishedAt: 'আজ',
        status: 'Published',
        author: 'এডমিন',
      },
    ],
    auditLogs: [
      {
        id: 'log-inst-2026',
        timestamp: 'আজ',
        actor: 'অধ্যক্ষ',
        role: 'principal',
        scope: 'institution',
        action: 'ভর্তি',
        category: 'ব্যবহারকারী',
        detail: '',
        ipAddress: '',
        device: '',
      },
      {
        id: 'log-platform',
        timestamp: 'আজ',
        actor: 'এডমিন',
        role: 'super-admin',
        scope: 'platform',
        action: 'অনুমোদন',
        category: 'অনুমোদন',
        detail: '',
        ipAddress: '',
        device: '',
      },
    ],
    resultConfigs: [
      {
        id: 'rc-2026',
        name: 'কনফিগ ২০২৬',
        academicYear: '২০২৬',
        className: 'নবম',
        section: 'সকল',
        examMode: 'weighted',
        examWeights: [],
        subjectCombinations: [],
        subjectRules: [],
        gradingScale: [],
        fourthSubjectEnabled: true,
        fourthSubjectThreshold: 2,
        fourthSubjectMode: 'bonus',
        failIfAnyCompulsoryFails: true,
        maxGpa: 5,
        updatedAt: 'আজ',
        isActive: true,
      },
    ],
    resultTables: [
      {
        id: 'rt-2026',
        name: 'টেবিল ২০২৬',
        className: 'নবম',
        section: 'ক',
        academicYear: '২০২৬',
        groups: [],
        status: 'Published',
        updatedAt: 'আজ',
      },
    ],
  };
}

test('normalizeYearKey handles English and Bengali digits identically', () => {
  assert.equal(normalizeYearKey('2027'), '২০২৭');
  assert.equal(normalizeYearKey(' ২০২৭ '), '২০২৭');
  assert.equal(normalizeYearKey('2026'), '২০২৬');
});

test('validateNewSessionInput rejects empty, non-4-digit, and duplicate years', () => {
  assert.equal(validateNewSessionInput({ year: '', existingYears: ['২০২৬'] }).valid, false);
  assert.equal(validateNewSessionInput({ year: '202', existingYears: ['২০২৬'] }).valid, false);
  assert.equal(validateNewSessionInput({ year: '2026', existingYears: ['২০২৬'] }).valid, false);
  const ok = validateNewSessionInput({ year: '2027', label: 'জুলাই – জুন', existingYears: ['২০২৬'] });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedYear, '২০২৭');
  assert.equal(ok.normalizedLabel, 'জুলাই – জুন');
});

test('suggestNextAcademicYear returns max year + 1 in Bengali digits', () => {
  assert.equal(suggestNextAcademicYear(['২০২৫', '২০২৬']), '২০২৭');
  assert.equal(suggestNextAcademicYear(['2028', '২০২৬']), '২০২৯');
});

test('filterPortalDataByAcademicYear strictly isolates selected session including inherited markSheets', () => {
  const data = makeSampleData();
  const y2026 = filterPortalDataByAcademicYear(data, '২০২৬', '২০২৬');
  assert.deepEqual(y2026.classes.map((c) => c.name), ['নবম']);
  assert.deepEqual(y2026.teachers.map((t) => t.name), ['করিম স্যার']);
  assert.deepEqual(y2026.students.map((s) => s.name), ['সাব্বির']);
  assert.deepEqual(y2026.exams.map((e) => e.id), ['exm-2026']);
  assert.deepEqual(y2026.markSheets.map((m) => m.id), ['mk-2026']);
  assert.deepEqual(y2026.assignments.map((a) => a.id), ['asg-2026']);
  assert.equal(y2026.notices.length, 2);
  assert.equal(y2026.resultConfigs.length, 1);
  assert.equal(y2026.resultTables.length, 1);

  const y2027 = filterPortalDataByAcademicYear(data, '2027', '২০২৬');
  assert.deepEqual(y2027.classes.map((c) => c.name), ['একাদশ']);
  assert.equal(y2027.teachers.length, 0);
  assert.deepEqual(y2027.students.map((s) => s.name), ['নাবিলা']);
  assert.deepEqual(y2027.exams.map((e) => e.id), ['exm-2027']);
  assert.deepEqual(y2027.markSheets.map((m) => m.id), ['mk-2027']);
  assert.equal(y2027.assignments.length, 0);
  assert.equal(y2027.notices.length, 0);
  assert.equal(y2027.auditLogs.length, 0);
  assert.equal(y2027.resultConfigs.length, 0);
  assert.equal(y2027.resultTables.length, 0);

  const y2028 = filterPortalDataByAcademicYear(data, '২০২৮', '২০২৬');
  assert.equal(y2028.classes.length, 0);
  assert.equal(y2028.teachers.length, 0);
  assert.equal(y2028.students.length, 0);
  assert.equal(y2028.exams.length, 0);
  assert.equal(y2028.markSheets.length, 0);
  assert.equal(y2028.assignments.length, 0);
  assert.equal(y2028.resultConfigs.length, 0);
  assert.equal(y2028.resultTables.length, 0);
});

test('resolveAvailableSessions merges default, saved, and discovered data years in descending order', () => {
  const data = makeSampleData();
  const sessions = resolveAvailableSessions({
    settings: BASE_SETTINGS,
    savedSessions: [
      { id: 'sess-2028', year: '2028', label: 'জানুয়ারি – ডিসেম্বর', createdAt: 'আজ' },
    ],
    data,
  });
  assert.deepEqual(sessions.map((s) => s.year), ['২০২৮', '২০২৭', '২০২৬']);
  assert.equal(sessions.find((s) => s.year === '২০২৬')?.isDefault, true);

  const counts = computeSessionCountsByYear(sessions, data, '২০২৬');
  assert.equal(counts['২০২৬'].students, 1);
  assert.equal(counts['২০২৭'].students, 1);
  assert.equal(counts['২০২৮'].students, 0);
});

test('cloneClassesForSession and cloneTeachersForSession reset year-specific runtime counts and assignments', () => {
  const data = makeSampleData();
  const clonedClasses = cloneClassesForSession(data.classes.slice(0, 1), '২০২৭', 'abc');
  assert.equal(clonedClasses[0].academicYear, '২০২৭');
  assert.notEqual(clonedClasses[0].id, data.classes[0].id);
  assert.equal(clonedClasses[0].sections[0].studentCount, 0);
  assert.equal(clonedClasses[0].sections[0].classTeacher, 'নির্ধারিত হয়নি');

  const clonedTeachers = cloneTeachersForSession(data.teachers, '২০২৭', 'abc');
  assert.equal(clonedTeachers[0].academicYear, '২০২৭');
  assert.notEqual(clonedTeachers[0].id, data.teachers[0].id);
  assert.deepEqual(clonedTeachers[0].assignments, []);
});
