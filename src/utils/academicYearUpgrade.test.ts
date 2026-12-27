import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClassRecord, TeacherRecord } from '../data/portalTypes';
import {
  buildUpgradedClassesForYear,
  buildUpgradedTeachersForYear,
  findClassTeacherConflict,
  findExistingTeacherInYear,
  mergeTeacherAssignments,
} from './academicYearUpgrade';

const SRC_CLASSES: ClassRecord[] = [
  {
    id: 'cls-2026-7',
    name: '৭ম',
    code: 'CLS-7',
    level: 'মাধ্যমিক',
    academicYear: '২০২৬',
    sections: [
      { id: 's1', name: 'ক', code: 'A', capacity: 40, studentCount: 32, classTeacher: 'রহিম স্যার' },
      { id: 's2', name: 'খ', code: 'B', capacity: 40, studentCount: 30, classTeacher: 'করিম স্যার' },
    ],
    subjects: [
      { id: 'sub1', name: 'বাংলা', code: '101', isOptional: false, group: 'সকল', fullMarks: 100, passMarks: 33, writtenMax: 70, mcqMax: 30, practicalMax: 0 },
      { id: 'sub2', name: 'গণিত', code: '109', isOptional: false, group: 'সকল', fullMarks: 100, passMarks: 33, writtenMax: 70, mcqMax: 30, practicalMax: 0 },
    ],
  },
];

const SRC_TEACHERS: TeacherRecord[] = [
  {
    id: 'tch-2026-1',
    teacherId: 'TCH-2026-001',
    uid: 'firebase-uid-rahim',
    name: 'রহিম স্যার',
    designation: 'সিনিয়র শিক্ষক',
    department: 'বিজ্ঞান',
    qualification: 'এমএসসি',
    phone: '01700000001',
    email: 'rahim@school.edu.bd',
    academicYear: '২০২৬',
    assignments: [
      { className: '৭ম', section: 'ক', subject: 'গণিত', isClassTeacher: true },
    ],
  },
];

test('buildUpgradedClassesForYear selectively copies sections/subjects without mutating source', () => {
  const res = buildUpgradedClassesForYear({
    sourceClasses: SRC_CLASSES,
    existingTargetClasses: [],
    selections: [{ sourceClassId: 'cls-2026-7', includeSections: ['ক'], includeSubjectIds: ['sub2'] }],
    targetYear: '২০২৭',
    suffix: 'x1',
  });

  assert.equal(res.toCreate.length, 1);
  assert.equal(res.toCreate[0].academicYear, '২০২৭');
  assert.equal(res.toCreate[0].sections.length, 1);
  assert.equal(res.toCreate[0].sections[0].name, 'ক');
  assert.equal(res.toCreate[0].sections[0].studentCount, 0);
  assert.equal(res.toCreate[0].subjects.length, 1);
  assert.equal(res.toCreate[0].subjects[0].name, 'গণিত');
  // Source stays untouched
  assert.equal(SRC_CLASSES[0].sections.length, 2);
  assert.equal(SRC_CLASSES[0].subjects.length, 2);
});

test('buildUpgradedTeachersForYear preserves uid/email/teacherId and avoids duplicate accounts', () => {
  const res1 = buildUpgradedTeachersForYear({
    sourceTeachers: SRC_TEACHERS,
    existingTargetTeachers: [],
    selections: [
      {
        sourceTeacherId: 'tch-2026-1',
        assignments: [{ className: '৮ম', section: 'ক', subject: 'গণিত', isClassTeacher: true }],
      },
    ],
    targetYear: '২০২৭',
    suffix: 't1',
  });

  assert.equal(res1.toCreate.length, 1);
  assert.equal(res1.toCreate[0].uid, 'firebase-uid-rahim');
  assert.equal(res1.toCreate[0].email, 'rahim@school.edu.bd');
  assert.equal(res1.toCreate[0].teacherId, 'TCH-2026-001');
  assert.equal(res1.toCreate[0].academicYear, '২০২৭');
  assert.equal(res1.toCreate[0].assignments[0].className, '৮ম');
  // Source assignment untouched
  assert.equal(SRC_TEACHERS[0].assignments[0].className, '৭ম');

  // Re-upgrading updates the existing target record instead of creating a duplicate
  const res2 = buildUpgradedTeachersForYear({
    sourceTeachers: SRC_TEACHERS,
    existingTargetTeachers: res1.toCreate,
    selections: [
      {
        sourceTeacherId: 'tch-2026-1',
        assignments: [{ className: '৮ম', section: 'খ', subject: 'বিজ্ঞান', isClassTeacher: false }],
      },
    ],
    targetYear: '২০২৭',
    suffix: 't2',
  });
  assert.equal(res2.toCreate.length, 0);
  assert.equal(res2.toUpdate.length, 1);
  assert.equal(res2.toUpdate[0].assignments.length, 2);
  assert.ok(findExistingTeacherInYear(res1.toCreate, SRC_TEACHERS[0]));
});

test('findClassTeacherConflict enforces max 1 per section (or whole class if no sections)', () => {
  assert.ok(
    findClassTeacherConflict({
      teachers: SRC_TEACHERS,
      targetTeacherId: 'other-teacher',
      className: '৭ম',
      section: 'ক',
      hasSections: true,
    })
  );
  assert.equal(
    findClassTeacherConflict({
      teachers: SRC_TEACHERS,
      targetTeacherId: 'other-teacher',
      className: '৭ম',
      section: 'খ',
      hasSections: true,
    }),
    null
  );
  // Same teacher updating self is allowed
  assert.equal(
    findClassTeacherConflict({
      teachers: SRC_TEACHERS,
      targetTeacherId: 'tch-2026-1',
      className: '৭ম',
      section: 'ক',
      hasSections: true,
    }),
    null
  );
  // When no sections exist, any class teacher conflicts on the whole class
  assert.ok(
    findClassTeacherConflict({
      teachers: SRC_TEACHERS,
      targetTeacherId: 'other-teacher',
      className: '৭ম',
      section: '',
      hasSections: false,
    })
  );
});

test('mergeTeacherAssignments deduplicates identical class+section+subject entries', () => {
  const merged = mergeTeacherAssignments(
    [{ className: '৭ম', section: 'ক', subject: 'গণিত', isClassTeacher: false }],
    [
      { className: '৭ম', section: 'ক', subject: 'গণিত', isClassTeacher: true },
      { className: '৮ম', section: 'খ', subject: 'বাংলা', isClassTeacher: false },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].isClassTeacher, true);
});
