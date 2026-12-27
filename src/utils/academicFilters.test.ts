import assert from 'node:assert/strict';
import test from 'node:test';
import type { ClassExamConfig, ClassRecord } from '../data/portalTypes';
import {
  getClassConfigKey,
  getClassConfigLabel,
  getOptionalSubjectsForClassAndSection,
  getSectionsForClass,
  getSubjectsForClassAndSection,
  splitClassConfigsBySection,
} from './academicFilters';

const sampleClasses: ClassRecord[] = [
  {
    id: 'cls-8',
    name: 'অষ্টম',
    code: 'CLS-08',
    level: 'নিম্ন মাধ্যমিক',
    sections: [
      { id: 'sec-8a', name: 'ক', code: '8A', capacity: 60, studentCount: 40, classTeacher: 'A' },
      { id: 'sec-8b', name: 'খ', code: '8B', capacity: 60, studentCount: 38, classTeacher: 'B' },
    ],
    subjects: [
      {
        id: 's1',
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
        id: 's2',
        code: '134',
        name: 'কৃষিশিক্ষা',
        isOptional: true,
        group: 'সকল',
        sections: ['খ'],
        fullMarks: 100,
        passMarks: 33,
        writtenMax: 70,
        mcqMax: 30,
        practicalMax: 0,
      },
      {
        id: 's3',
        code: '126',
        name: 'উচ্চতর গণিত',
        isOptional: true,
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
  {
    id: 'cls-9',
    name: 'নবম',
    code: 'CLS-09',
    level: 'মাধ্যমিক',
    sections: [
      { id: 'sec-9a', name: 'বিজ্ঞান-ক', code: '9A', capacity: 50, studentCount: 45, classTeacher: 'C' },
    ],
    subjects: [
      {
        id: 's4',
        code: '136',
        name: 'পদার্থবিজ্ঞান',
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
];

test('getSectionsForClass returns only sections of selected class with no hardcoded fallback', () => {
  assert.deepEqual(getSectionsForClass(sampleClasses, 'অষ্টম'), ['ক', 'খ']);
  assert.deepEqual(getSectionsForClass(sampleClasses, 'নবম'), ['বিজ্ঞান-ক']);
  assert.deepEqual(getSectionsForClass(sampleClasses, 'দশম'), []);
});

test('getSubjectsForClassAndSection filters subjects strictly by class and section', () => {
  const secA = getSubjectsForClassAndSection(sampleClasses, 'অষ্টম', 'ক').map((s) => s.name);
  const secB = getSubjectsForClassAndSection(sampleClasses, 'অষ্টম', 'খ').map((s) => s.name);
  assert.deepEqual(secA, ['বাংলা', 'উচ্চতর গণিত']);
  assert.deepEqual(secB, ['বাংলা', 'কৃষিশিক্ষা']);

  // Legacy subject with no `sections` applies to all sections of that class
  const sec9 = getSubjectsForClassAndSection(sampleClasses, 'নবম', 'বিজ্ঞান-ক').map((s) => s.name);
  assert.deepEqual(sec9, ['পদার্থবিজ্ঞান']);
});

test('getOptionalSubjectsForClassAndSection returns only optional subjects for exact class and section', () => {
  assert.deepEqual(
    getOptionalSubjectsForClassAndSection(sampleClasses, 'অষ্টম', 'ক').map((s) => s.name),
    ['উচ্চতর গণিত']
  );
  assert.deepEqual(
    getOptionalSubjectsForClassAndSection(sampleClasses, 'অষ্টম', 'খ').map((s) => s.name),
    ['কৃষিশিক্ষা']
  );
  assert.deepEqual(getOptionalSubjectsForClassAndSection(sampleClasses, 'নবম', 'বিজ্ঞান-ক'), []);
});

test('getClassConfigKey and getClassConfigLabel distinguish separate sections cleanly', () => {
  assert.equal(getClassConfigKey({ classId: 'cls-8', sectionName: 'ক' }), 'cls-8__ক');
  assert.equal(getClassConfigKey({ classId: 'cls-8', sectionName: 'খ' }), 'cls-8__খ');
  assert.equal(getClassConfigKey({ classId: 'cls-8' }), 'cls-8');
  assert.equal(
    getClassConfigLabel({ className: 'অষ্টম', sectionName: 'ক', sections: ['ক'] }),
    'অষ্টম · শাখা ক'
  );
});

test('splitClassConfigsBySection separates combined configs and keeps section-specific subjects isolated', () => {
  const combined: ClassExamConfig[] = [
    {
      classId: 'cls-8',
      className: 'অষ্টম',
      sections: ['ক', 'খ'],
      subjects: [
        {
          subjectId: 's1',
          subjectCode: '101',
          subjectName: 'বাংলা',
          isOptional: false,
          isFourthSubject: false,
          pattern: 'mcq_cq',
          passingSystem: 'separate',
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false, negativeMarkValue: 0 },
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          assignedTeacher: 'T1',
          schedule: { date: '2026-06-10', startTime: '10:00', endTime: '13:00', duration: '3h', room: '101', center: 'C1' },
        },
        {
          subjectId: 's2',
          subjectCode: '134',
          subjectName: 'কৃষিশিক্ষা',
          isOptional: true,
          isFourthSubject: true,
          pattern: 'mcq_cq',
          passingSystem: 'separate',
          mcq: { enabled: true, fullMarks: 30, passMarks: 10, separatePass: true, negativeMarking: false, negativeMarkValue: 0 },
          cq: { enabled: true, fullMarks: 70, passMarks: 23, separatePass: true },
          written: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          practical: { enabled: false, fullMarks: 0, passMarks: 0, separatePass: false },
          customComponents: [],
          totalFullMarks: 100,
          totalPassMarks: 33,
          assignedTeacher: 'T2',
          schedule: { date: '2026-06-12', startTime: '10:00', endTime: '13:00', duration: '3h', room: '102', center: 'C1' },
        },
      ],
    },
  ];

  const split = splitClassConfigsBySection(combined, sampleClasses);
  assert.equal(split.length, 2);
  assert.equal(split[0].sectionName, 'ক');
  assert.deepEqual(
    split[0].subjects.map((s) => s.subjectName),
    ['বাংলা']
  );
  assert.equal(split[1].sectionName, 'খ');
  assert.deepEqual(
    split[1].subjects.map((s) => s.subjectName),
    ['বাংলা', 'কৃষিশিক্ষা']
  );
});
