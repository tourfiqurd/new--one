import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  ResultTableTemplate,
  StudentRecord,
  TeacherRecord,
} from '../data/portalTypes';
import {
  computeStudentTemplateResultCard,
  computeTemplateMeritMap,
  evaluateTemplateMarkReadiness,
  withMeritOnCard,
} from './resultCardSubmission';
import { DEFAULT_FINAL_CALC_RULES, DEFAULT_GRADE_SCALE } from './tableBuilder';

const classes: ClassRecord[] = [
  {
    id: 'cls-9',
    name: 'নবম',
    code: '09',
    level: 'মাধ্যমিক',
    sections: [
      { id: 'sec-ka', name: 'ক', code: 'A', capacity: 40, studentCount: 2, classTeacher: 'করিম স্যার' },
    ],
    subjects: [],
  },
];

const teachers: TeacherRecord[] = [
  {
    id: 't1',
    teacherId: 'T-01',
    name: 'মোঃ করিম উদ্দিন',
    designation: 'সিনিয়র শিক্ষক',
    department: 'বাংলা',
    qualification: 'এমএ',
    phone: '01700000001',
    email: 'karim@school.edu',
    assignments: [
      { className: 'নবম', section: 'ক', subject: 'বাংলা ১ম পত্র' },
      { className: 'নবম', section: 'ক', subject: 'বাংলা ২য় পত্র' },
    ],
  },
  {
    id: 't2',
    teacherId: 'T-02',
    name: 'সালমা খাতুন',
    designation: 'সহকারী শিক্ষক',
    department: 'গণিত',
    qualification: 'এমএসসি',
    phone: '01700000002',
    email: 'salma@school.edu',
    assignments: [{ className: 'নবম', section: 'ক', subject: 'সাধারণ গণিত' }],
  },
];

const students: StudentRecord[] = [
  {
    id: 's1',
    studentId: 'STU-2026-001',
    name: 'রাফসান আহমেদ',
    roll: 1,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-01-01',
    gender: 'ছাত্র',
    fatherName: 'বাবা',
    motherName: 'মা',
    guardianName: 'বাবা',
    guardianPhone: '01711111111',
    address: 'ঢাকা',
    previousSchool: 'স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 95,
  },
  {
    id: 's2',
    studentId: 'STU-2026-002',
    name: 'নুসরাত জাহান',
    roll: 2,
    className: 'নবম',
    section: 'ক',
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-02-02',
    gender: 'ছাত্রী',
    fatherName: 'বাবা',
    motherName: 'মা',
    guardianName: 'বাবা',
    guardianPhone: '01722222222',
    address: 'ঢাকা',
    previousSchool: 'স্কুল',
    status: 'Active',
    fourthSubject: '',
    attendanceRate: 97,
  },
];

const exams: ExamRecord[] = [
  {
    id: 'exm-1',
    name: 'Quiz Examination',
    type: 'ক্লাস টেস্ট',
    session: '২০২৬',
    className: 'নবম',
    sections: ['ক'],
    subjects: ['বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'সাধারণ গণিত'],
    startDate: '২০২৬-০৩-০১',
    duration: '২ ঘণ্টা',
    instructions: '',
    admitPublished: true,
    resultStatus: 'Draft',
    routine: [],
  },
];

const baseTemplate: ResultTableTemplate = {
  id: 'rtbl-test-1',
  name: 'নবম (ক) চূড়ান্ত ফলাফল কার্ড',
  className: 'নবম',
  section: 'ক',
  academicYear: '২০২৬',
  status: 'Saved',
  updatedAt: '২০২৬-০৩-২০',
  calculationRules: {
    ...DEFAULT_FINAL_CALC_RULES,
    gradeScale: DEFAULT_GRADE_SCALE.map((b) => ({ ...b })),
  },
  groups: [
    {
      id: 'grp-q',
      name: 'Quiz Examination',
      type: 'exam',
      examId: 'exm-1',
      examName: 'Quiz Examination',
      weightPercent: 100,
      collapsed: false,
      columns: [],
      subgroups: [],
      rows: [
        {
          id: 'gsub-bn',
          type: 'group_subject',
          label: 'বাংলা',
          fullMarks: 200,
          passMarks: 66,
          groupPassRule: 'combined',
          memberRows: [
            { id: 'bn1', type: 'paper', label: 'বাংলা ১ম পত্র', fullMarks: 100, passMarks: 33 },
            { id: 'bn2', type: 'paper', label: 'বাংলা ২য় পত্র', fullMarks: 100, passMarks: 33 },
          ],
        },
        {
          id: 'math',
          type: 'subject',
          label: 'সাধারণ গণিত',
          subjectName: 'সাধারণ গণিত',
          fullMarks: 100,
          passMarks: 33,
        },
      ],
    },
  ],
};

function makeSheet(
  id: string,
  subject: string,
  teacherName: string,
  scores: Record<string, { w: number; m: number }>,
  status: MarkSheetRecord['status'] = 'Submitted'
): MarkSheetRecord {
  return {
    id,
    examId: 'exm-1',
    className: 'নবম',
    section: 'ক',
    subject,
    teacherName,
    fullMarks: 100,
    passMarks: 33,
    writtenMax: 70,
    mcqMax: 30,
    practicalMax: 0,
    passingSystem: 'combined',
    status,
    updatedAt: '২০২৬-০৩-২০',
    history: [],
    rows: Object.entries(scores).map(([studentId, sc]) => ({
      studentId,
      studentName: students.find((s) => s.studentId === studentId)?.name || '',
      roll: students.find((s) => s.studentId === studentId)?.roll || 1,
      written: sc.w,
      mcq: sc.m,
      practical: 0,
      absent: false,
    })),
  };
}

test('evaluateTemplateMarkReadiness blocks submit and reports exact missing class, section, subject, and teacher', () => {
  const sheets: MarkSheetRecord[] = [
    makeSheet('ms-bn1', 'বাংলা ১ম পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 50, m: 20 },
      'STU-2026-002': { w: 60, m: 25 },
    }),
    // bn2 missing entirely!
    // math only has 1 of 2 students!
    makeSheet('ms-math', 'সাধারণ গণিত', 'সালমা খাতুন', {
      'STU-2026-001': { w: 60, m: 25 },
    }),
  ];

  const r = evaluateTemplateMarkReadiness({
    template: baseTemplate,
    classes,
    teachers,
    students,
    markSheets: sheets,
    exams,
  });

  assert.equal(r.canSubmit, false);
  assert.equal(r.totalSlots, 3);
  assert.equal(r.completedSlots, 1);
  assert.equal(r.missingCount, 2);

  const bn2Missing = r.missingSlots.find((s) => s.subjectName === 'বাংলা ২য় পত্র');
  assert.ok(bn2Missing);
  assert.equal(bn2Missing.className, 'নবম');
  assert.equal(bn2Missing.section, 'ক');
  assert.equal(bn2Missing.parentGroupSubject, 'বাংলা');
  assert.equal(bn2Missing.teacherName, 'মোঃ করিম উদ্দিন');
  assert.equal(bn2Missing.state, 'Missing');

  const mathMissing = r.missingSlots.find((s) => s.subjectName === 'সাধারণ গণিত');
  assert.ok(mathMissing);
  assert.equal(mathMissing.teacherName, 'সালমা খাতুন');
  assert.equal(mathMissing.state, 'Partial');
  assert.equal(mathMissing.enteredCount, 1);
});

test('evaluateTemplateMarkReadiness unlocks submit when all subjects & Group Subject members are complete', () => {
  const sheets: MarkSheetRecord[] = [
    makeSheet('ms-bn1', 'বাংলা ১ম পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 50, m: 20 },
      'STU-2026-002': { w: 60, m: 25 },
    }),
    makeSheet('ms-bn2', 'বাংলা ২য় পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 40, m: 20 },
      'STU-2026-002': { w: 55, m: 25 },
    }),
    makeSheet('ms-math', 'সাধারণ গণিত', 'সালমা খাতুন', {
      'STU-2026-001': { w: 60, m: 25 },
      'STU-2026-002': { w: 55, m: 20 },
    }),
  ];

  const r = evaluateTemplateMarkReadiness({
    template: baseTemplate,
    classes,
    teachers,
    students,
    markSheets: sheets,
    exams,
  });

  assert.equal(r.canSubmit, true);
  assert.equal(r.missingCount, 0);
  assert.equal(r.completedSlots, 3);
});

test('computeStudentTemplateResultCard combines Group Subject into ONE Grade & GPA (70+60=130/200 -> A- / 3.50)', () => {
  const sheets: MarkSheetRecord[] = [
    makeSheet('ms-bn1', 'বাংলা ১ম পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 50, m: 20 }, // 70
      'STU-2026-002': { w: 50, m: 20 },
    }),
    makeSheet('ms-bn2', 'বাংলা ২য় পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 40, m: 20 }, // 60
      'STU-2026-002': { w: 50, m: 20 },
    }),
    makeSheet('ms-math', 'সাধারণ গণিত', 'সালমা খাতুন', {
      'STU-2026-001': { w: 60, m: 25 }, // 85 -> A+ / 5.00
      'STU-2026-002': { w: 55, m: 20 },
    }),
  ];

  const card = computeStudentTemplateResultCard({
    template: { ...baseTemplate, status: 'Published', publishedAt: '২০ মার্চ ২০২৬' },
    student: students[0],
    markSheets: sheets,
  });

  assert.equal(card.examSections.length, 1);
  const bnGroup = card.examSections[0].entries.find((e) => e.type === 'group_subject');
  assert.ok(bnGroup);
  assert.equal(bnGroup.obtainedMarks, 130);
  assert.equal(bnGroup.fullMarks, 200);
  assert.equal(bnGroup.percentage, 65);
  assert.equal(bnGroup.grade, 'A-');
  assert.equal(bnGroup.gpa, 3.5);
  assert.equal(bnGroup.members?.length, 2);

  // Final GPA averages ONLY 2 subjects (বাংলা Group = 3.50, গণিত = 5.00) -> 4.25 (A)
  assert.equal(card.finalGpa, 4.25);
  assert.equal(card.finalGrade, 'A');
  assert.equal(card.passed, true);
  assert.equal(card.totalObtained, 215);
  assert.equal(card.totalFullMarks, 300);
});

test('computeStudentTemplateResultCard enforces separate_members fail rule inside Group Subject', () => {
  const strictTemplate: ResultTableTemplate = {
    ...baseTemplate,
    groups: [
      {
        ...baseTemplate.groups[0],
        rows: [
          {
            ...baseTemplate.groups[0].rows[0],
            groupPassRule: 'separate_members',
          },
          baseTemplate.groups[0].rows[1],
        ],
      },
    ],
  };

  const sheets: MarkSheetRecord[] = [
    makeSheet('ms-bn1', 'বাংলা ১ম পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 60, m: 25 }, // 85 pass
    }),
    makeSheet('ms-bn2', 'বাংলা ২য় পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 10, m: 10 }, // 20 FAIL!
    }),
    makeSheet('ms-math', 'সাধারণ গণিত', 'সালমা খাতুন', {
      'STU-2026-001': { w: 60, m: 25 }, // 85 pass
    }),
  ];

  const card = computeStudentTemplateResultCard({
    template: strictTemplate,
    student: students[0],
    markSheets: sheets,
  });

  const bnGroup = card.examSections[0].entries.find((e) => e.type === 'group_subject');
  assert.ok(bnGroup);
  assert.equal(bnGroup.passed, false);
  assert.equal(bnGroup.grade, 'F');
  assert.equal(card.passed, false);
  assert.equal(card.finalGpa, 0);
  assert.equal(card.finalGrade, 'F');
});

test('evaluateTemplateMarkReadiness matches Bengali NFC variants, prefers filled Submitted sheet over empty Draft, and handles renamed paper rows', () => {
  // Precomposed \u09DF (য়) vs decomposed \u09AF\u09BC (য়) in template
  const sheets: MarkSheetRecord[] = [
    makeSheet('ms-bn1', 'বাংলা ১ম পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 50, m: 20 },
      'STU-2026-002': { w: 60, m: 25 },
    }),
    // Empty Draft sheet appears BEFORE the completed Submitted sheet
    makeSheet('ms-bn2-draft-empty', 'বাংলা ২\u09DF পত্র', 'মোঃ করিম উদ্দিন', {}, 'Draft'),
    makeSheet(
      'ms-bn2-submitted',
      'বাংলা ২\u09DF  পত্র',
      'মোঃ করিম উদ্দিন',
      {
        'STU-2026-001': { w: 45, m: 20 },
        'STU-2026-002': { w: 55, m: 25 },
      },
      'Submitted'
    ),
    makeSheet('ms-math', 'সাধারণ গণিত', 'সালমা খাতুন', {
      'STU-2026-001': { w: 60, m: 25 },
      'STU-2026-002': { w: 55, m: 20 },
    }),
  ];

  const renamedPaperTemplate: ResultTableTemplate = {
    ...baseTemplate,
    groups: [
      {
        ...baseTemplate.groups[0],
        rows: [
          {
            ...baseTemplate.groups[0].rows[0],
            memberRows: [
              { id: 'bn1', type: 'paper', label: 'বাংলা ১ম পত্র', subjectName: 'পুরনো নাম', paperName: 'বাংলা ১ম পত্র', fullMarks: 100, passMarks: 33 },
              { id: 'bn2', type: 'paper', label: 'বাংলা ২য় পত্র', fullMarks: 100, passMarks: 33 },
            ],
          },
          baseTemplate.groups[0].rows[1],
        ],
      },
    ],
  };

  const r = evaluateTemplateMarkReadiness({
    template: renamedPaperTemplate,
    classes,
    teachers,
    students,
    markSheets: sheets,
    exams,
  });

  assert.equal(r.canSubmit, true);
  assert.equal(r.missingCount, 0);
  assert.equal(r.completedSlots, 3);
  const bn2Slot = r.completedList.find((s) => s.subjectName === 'বাংলা ২য় পত্র');
  assert.equal(bn2Slot?.sheetId, 'ms-bn2-submitted');
});

test('evaluateTemplateMarkReadiness reports unmatched mark sheet subjects, other sections, and other exams as diagnostic hints', () => {
  const sheets: MarkSheetRecord[] = [
    makeSheet('ms-bn1', 'বাংলা ১ম পত্র', 'মোঃ করিম উদ্দিন', {
      'STU-2026-001': { w: 50, m: 20 },
      'STU-2026-002': { w: 60, m: 25 },
    }),
    // User saved marks under "Math" instead of template's "সাধারণ গণিত"
    makeSheet('ms-math-alt', 'Math', 'সালমা খাতুন', {
      'STU-2026-001': { w: 60, m: 25 },
      'STU-2026-002': { w: 55, m: 20 },
    }),
    // Template's "বাংলা ২য় পত্র" exists in another section "খ"
    {
      ...makeSheet('ms-bn2-other-sec', 'বাংলা ২য় পত্র', 'মোঃ করিম উদ্দিন', {
        'STU-2026-001': { w: 40, m: 20 },
      }),
      section: 'খ',
    },
    // Template's "সাধারণ গণিত" also exists under another exam "exm-other"
    {
      ...makeSheet('ms-math-other-exam', 'সাধারণ গণিত', 'সালমা খাতুন', {
        'STU-2026-001': { w: 60, m: 25 },
      }),
      examId: 'exm-other',
    },
  ];

  const r = evaluateTemplateMarkReadiness({
    template: baseTemplate,
    classes,
    teachers,
    students,
    markSheets: sheets,
    exams: [...exams, { ...exams[0], id: 'exm-other', name: 'Half Yearly' }],
  });

  assert.equal(r.canSubmit, false);
  const mathSlot = r.missingSlots.find((s) => s.subjectName === 'সাধারণ গণিত');
  assert.ok(mathSlot);
  assert.deepEqual(mathSlot.unmatchedSheetSubjects, ['Math']);
  assert.deepEqual(mathSlot.otherExamMatches, ['Half Yearly']);

  const bn2Slot = r.missingSlots.find((s) => s.subjectName === 'বাংলা ২য় পত্র');
  assert.ok(bn2Slot);
  assert.deepEqual(bn2Slot.otherSectionMatches, ['খ']);
});

test('computeTemplateMeritMap supports both section-wise and class-wise ranking across sections', () => {
  const secBStudent: StudentRecord = {
    ...students[0],
    id: 'st-3',
    studentId: 'STU-2026-003',
    name: 'সাব্বির',
    section: 'খ',
    roll: 1,
  };
  const allStudents = [...students, secBStudent];

  const sheets: MarkSheetRecord[] = [
    // Section ক
    makeSheet('ms-bn1-a', 'বাংলা ১ম পত্র', 'করিম', {
      'STU-2026-001': { w: 50, m: 20 },
      'STU-2026-002': { w: 60, m: 25 },
    }),
    makeSheet('ms-bn2-a', 'বাংলা ২য় পত্র', 'করিম', {
      'STU-2026-001': { w: 40, m: 20 },
      'STU-2026-002': { w: 50, m: 20 },
    }),
    makeSheet('ms-math-a', 'সাধারণ গণিত', 'সালমা', {
      'STU-2026-001': { w: 45, m: 20 },
      'STU-2026-002': { w: 55, m: 20 },
    }),
    // Section খ — highest scorer in the class
    {
      ...makeSheet('ms-bn1-b', 'বাংলা ১ম পত্র', 'করিম', {
        'STU-2026-003': { w: 65, m: 25 },
      }),
      section: 'খ',
    },
    {
      ...makeSheet('ms-bn2-b', 'বাংলা ২য় পত্র', 'করিম', {
        'STU-2026-003': { w: 60, m: 25 },
      }),
      section: 'খ',
    },
    {
      ...makeSheet('ms-math-b', 'সাধারণ গণিত', 'সালমা', {
        'STU-2026-003': { w: 65, m: 25 },
      }),
      section: 'খ',
    },
  ];

  // Section-wise: STU-2026-002 is 1st of 2 in Section ক
  const sectionTemplate: ResultTableTemplate = {
    ...baseTemplate,
    calculationRules: { ...baseTemplate.calculationRules!, meritScope: 'section' },
  };
  const secMap = computeTemplateMeritMap({
    template: sectionTemplate,
    students: allStudents,
    markSheets: sheets,
  });
  assert.equal(secMap.get('stu-2026-002')?.rank, 1);
  assert.equal(secMap.get('stu-2026-002')?.totalStudents, 2);
  assert.equal(secMap.get('stu-2026-001')?.rank, 2);
  assert.equal(secMap.has('stu-2026-003'), false);

  // Class-wise: STU-2026-003 (Section খ) is 1st of 3 across the whole class
  const classTemplate: ResultTableTemplate = {
    ...baseTemplate,
    calculationRules: { ...baseTemplate.calculationRules!, meritScope: 'class' },
  };
  const clsMap = computeTemplateMeritMap({
    template: classTemplate,
    students: allStudents,
    markSheets: sheets,
  });
  assert.equal(clsMap.get('stu-2026-003')?.rank, 1);
  assert.equal(clsMap.get('stu-2026-003')?.totalStudents, 3);
  assert.equal(clsMap.get('stu-2026-002')?.rank, 2);
  assert.equal(clsMap.get('stu-2026-001')?.rank, 3);

  const st2Card = withMeritOnCard(
    computeStudentTemplateResultCard({ template: classTemplate, student: students[1], markSheets: sheets }),
    students[1],
    clsMap,
    'class'
  );
  assert.equal(st2Card.meritRank, 2);
  assert.equal(st2Card.meritTotalStudents, 3);
  assert.equal(st2Card.meritScope, 'class');
});


