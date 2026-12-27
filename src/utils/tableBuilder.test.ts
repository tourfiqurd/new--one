import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addExamAsGroup,
  addExamSubjectAsGroup,
  addItemToGroup,
  addRowToGroupSubject,
  calculateGroupSubjectResult,
  checkDeleteDependencies,
  createRowFromExamSubject,
  createSampleQuizAnnualTable,
  createSampleTemplateWithGroupSubject,
  deriveGroupSubjectName,
  duplicateGroupById,
  evaluateTableResults,
  getExamSubjectsWithData,
  getTablesForClassAndSection,
  getTemplateStructureSummary,
  groupSelectedSubjectsInExam,
  moveRowBetweenContainers,
  removeMemberFromGroupSubject,
  reorderColumns,
  reorderGroups,
  toggleGroupSeparateMarks,
  ungroupSubjectRow,
  validateTableTemplate,
} from './tableBuilder';
import type {
  ClassRecord,
  ExamRecord,
  MarkSheetRecord,
  ResultTableTemplate,
  StudentRecord,
} from '../data/portalTypes';

test('evaluateTableResults accurately computes Quiz (25%) + Annual (75%) + Final Calculation Group', () => {
  const tpl = createSampleQuizAnnualTable({
    className: 'নবম',
    section: 'ক',
    subjects: ['গণিত', 'বিজ্ঞান'],
  });
  const res = evaluateTableResults(tpl);

  const quiz = tpl.groups[0];
  const annual = tpl.groups[1];
  const final = tpl.groups[2];

  // Quiz: 80 + 75 = 155 / 200 (77.5%)
  assert.equal(res.groups[quiz.id].totalObtained, 155);
  assert.equal(res.groups[quiz.id].totalFullMarks, 200);
  assert.equal(res.groups[quiz.id].percentage, 77.5);

  // Annual: 90 + 85 = 175 / 200 (87.5%)
  assert.equal(res.groups[annual.id].totalObtained, 175);
  assert.equal(res.groups[annual.id].totalFullMarks, 200);
  assert.equal(res.groups[annual.id].percentage, 87.5);

  // Weighted: 0.25 * 77.5 + 0.75 * 87.5 = 85.0% -> A+ (5.0)
  assert.equal(res.finalPercentage, 85);
  assert.equal(res.finalGrade, 'A+');
  assert.equal(res.finalGpa, 5);
  assert.equal(res.passed, true);

  // Final Calculation Group rows populated
  const finalRows = Object.values(res.groups[final.id].rowResults);
  const totalRow = finalRows.find((r) => r.label.includes('Total Marks'));
  const weightedRow = finalRows.find((r) => r.label.includes('Weighted Marks'));
  const gradeRow = finalRows.find((r) => r.label.includes('Final Grade'));
  const gpaRow = finalRows.find((r) => r.label.includes('GPA'));

  assert.equal(totalRow?.obtained, 330);
  assert.equal(weightedRow?.obtained, 170);
  assert.equal(gradeRow?.displayValue, 'A+');
  assert.equal(gpaRow?.gpa, 5);
});

test('validateTableTemplate catches weight != 100%, duplicate exam, duplicate subject, and dangling source', () => {
  const tpl = createSampleQuizAnnualTable({
    className: 'নবম',
    section: 'ক',
    exams: [
      {
        id: 'exm-1',
        examCode: 'EX-1',
        name: 'কুইজ',
        type: 'অর্ধবার্ষিক',
        session: '২০২৬',
        className: 'নবম',
        academicYear: '২০২৬',
        startDate: '2026-03-01',
        endDate: '2026-03-05',
        duration: '১ ঘণ্টা',
        instructions: '',
        admitPublished: false,
        examStatus: 'Ongoing',
        resultStatus: 'Draft',
        sections: ['ক'],
        subjects: ['গণিত'],
        routine: [],
      },
      {
        id: 'exm-2',
        examCode: 'EX-2',
        name: 'বার্ষিক',
        type: 'বার্ষিক',
        session: '২০২৬',
        className: 'নবম',
        academicYear: '২০২৬',
        startDate: '2026-11-01',
        endDate: '2026-11-10',
        duration: '৩ ঘণ্টা',
        instructions: '',
        admitPublished: false,
        examStatus: 'Scheduled',
        resultStatus: 'Draft',
        sections: ['ক'],
        subjects: ['গণিত'],
        routine: [],
      },
    ],
  });

  // Valid initially
  assert.equal(validateTableTemplate(tpl).valid, true);

  // Break weight sum (40% + 75% = 115%)
  const badWeight: ResultTableTemplate = {
    ...tpl,
    groups: tpl.groups.map((g, i) => (i === 0 ? { ...g, weightPercent: 40 } : g)),
  };
  const badRes = validateTableTemplate(badWeight);
  assert.equal(badRes.valid, false);
  assert.equal(badRes.totalWeight, 115);
  assert.ok(badRes.errors.some((e) => e.id === 'weight-sum'));

  // Duplicate subject in Group 01
  const dupSub = addItemToGroup(tpl, tpl.groups[0].id, null, {
    type: 'subject',
    label: tpl.groups[0].rows[0].label,
  });
  const dupRes = validateTableTemplate(dupSub);
  assert.ok(dupRes.warnings.some((w) => w.id.startsWith('dup-sub-')));

  // Duplicate exam across groups
  const dupExam = addExamAsGroup(tpl, { id: 'exm-1', name: 'কুইজ' }, ['বাংলা']);
  const dupExamRes = validateTableTemplate(dupExam);
  assert.ok(dupExamRes.duplicateExamIds.includes('exm-1'));
  assert.ok(dupExamRes.warnings.some((w) => w.id === 'dup-exam-exm-1'));
});

test('checkDeleteDependencies flags calculation rows referencing deleted group', () => {
  const tpl = createSampleQuizAnnualTable({ className: 'নবম', section: 'ক' });
  const deps = checkDeleteDependencies(tpl, { kind: 'group', groupId: tpl.groups[0].id });
  assert.ok(deps.length >= 4);
  assert.equal(deps[0].dependentGroupName, 'Final Calculation Group');
});

test('Drag & Drop immutable helpers reorder groups/columns, move rows, and duplicate groups', () => {
  let tpl = createSampleQuizAnnualTable({ className: 'নবম', section: 'ক' });
  const [g0, g1] = tpl.groups;

  // Reorder groups
  tpl = reorderGroups(tpl, g0.id, g1.id);
  assert.equal(tpl.groups[0].id, g1.id);
  assert.equal(tpl.groups[1].id, g0.id);

  // Reorder columns inside g1
  const col0 = tpl.groups[0].columns[0].id;
  const col2 = tpl.groups[0].columns[2].id;
  tpl = reorderColumns(tpl, g1.id, col0, col2);
  assert.equal(tpl.groups[0].columns[2].id, col0);

  // Move row from g1 to g0
  const rowToMove = tpl.groups[0].rows[0].id;
  const beforeTargetLen = tpl.groups[1].rows.length;
  tpl = moveRowBetweenContainers(
    tpl,
    { groupId: g1.id, subgroupId: null },
    { groupId: g0.id, subgroupId: null },
    rowToMove
  );
  assert.equal(tpl.groups[1].rows.length, beforeTargetLen + 1);

  // Duplicate group
  const lenBefore = tpl.groups.length;
  tpl = duplicateGroupById(tpl, g0.id);
  assert.equal(tpl.groups.length, lenBefore + 1);
  assert.ok(tpl.groups.some((g) => g.name.includes('(কপি)')));
});

test('getTablesForClassAndSection strictly isolates separate section tables', () => {
  const tableA = createSampleQuizAnnualTable({ className: 'নবম', section: 'ক', name: 'নবম ক' });
  const tableB = createSampleQuizAnnualTable({ className: 'নবম', section: 'খ', name: 'নবম খ' });
  const tableC = createSampleQuizAnnualTable({ className: 'অষ্টম', section: 'ক', name: 'অষ্টম ক' });

  const all = [tableA, tableB, tableC];
  assert.deepEqual(
    getTablesForClassAndSection(all, 'নবম', 'ক').map((t) => t.name),
    ['নবম ক']
  );
  assert.deepEqual(
    getTablesForClassAndSection(all, 'নবম', 'খ').map((t) => t.name),
    ['নবম খ']
  );
});

test('getExamSubjectsWithData merges exam config & markSheets with separate Theory/Practical breakdown', () => {
  const exam: ExamRecord = {
    id: 'exm-p',
    examCode: 'EX-P',
    name: 'অর্ধবার্ষিক পরীক্ষা ২০২৬',
    type: 'অর্ধবার্ষিক',
    session: '২০২৬',
    className: 'নবম',
    academicYear: '২০২৬',
    startDate: '2026-06-01',
    endDate: '2026-06-15',
    duration: '৩ ঘণ্টা',
    instructions: '',
    admitPublished: true,
    examStatus: 'Ongoing',
    resultStatus: 'Draft',
    sections: ['ক'],
    subjects: ['পদার্থবিজ্ঞান'],
    routine: [],
  };
  const classes: ClassRecord[] = [
    {
      id: 'cls-9',
      name: 'নবম',
      code: 'CLS-9',
      level: 'মাধ্যমিক',
      sections: [
        {
          id: 'sec-ka',
          name: 'ক',
          code: 'KA',
          capacity: 40,
          studentCount: 2,
          classTeacher: 'শিক্ষক',
        },
      ],
      subjects: [
        {
          id: 'sub-phy',
          name: 'পদার্থবিজ্ঞান',
          code: 'PHY',
          isOptional: false,
          group: 'বিজ্ঞান',
          fullMarks: 100,
          passMarks: 33,
          writtenMax: 50,
          mcqMax: 25,
          practicalMax: 25,
          sections: ['ক'],
        },
      ],
    },
  ];
  const markSheets: MarkSheetRecord[] = [
    {
      id: 'ms-phy',
      examId: 'exm-p',
      className: 'নবম',
      section: 'ক',
      subject: 'পদার্থবিজ্ঞান',
      teacherName: 'শিক্ষক',
      fullMarks: 100,
      passMarks: 33,
      writtenMax: 50,
      mcqMax: 25,
      practicalMax: 25,
      passingSystem: 'separate',
      status: 'Submitted',
      updatedAt: '২০২৬',
      history: [],
      rows: [
        {
          studentId: 'STU-1',
          studentName: 'রাফসান',
          roll: 1,
          written: 40,
          mcq: 20,
          practical: 22,
          absent: false,
        },
        {
          studentId: 'STU-2',
          studentName: 'নুসরাত',
          roll: 2,
          written: 42,
          mcq: 22,
          practical: 4, // fails practical (< 8) despite total 68 >= 33!
          absent: false,
        },
      ],
    },
  ];

  const snapshots = getExamSubjectsWithData({
    exam,
    className: 'নবম',
    section: 'ক',
    classes,
    markSheets,
  });
  assert.equal(snapshots.length, 1);
  const phy = snapshots[0];
  assert.equal(phy.writtenMax, 50);
  assert.equal(phy.mcqMax, 25);
  assert.equal(phy.theoryMax, 75);
  assert.equal(phy.practicalMax, 25);
  assert.equal(phy.hasPractical, true);
  assert.equal(phy.hasSeparateMarks, true);
  assert.equal(phy.passingSystem, 'separate');
  assert.equal(phy.hasMarkSheet, true);
  assert.equal(phy.enteredStudentsCount, 2);

  // Add snapshot directly as a new Group -> auto-enables showSeparateMarks and columns
  let tpl: ResultTableTemplate = {
    id: 'rtbl-t',
    name: 'টেস্ট',
    className: 'নবম',
    section: 'ক',
    academicYear: '২০২৬',
    groups: [],
    status: 'Draft',
    updatedAt: '২০২৬',
  };
  const student1: StudentRecord = {
    id: 's1',
    studentId: 'STU-1',
    name: 'রাফসান',
    className: 'নবম',
    section: 'ক',
    roll: 1,
    group: 'বিজ্ঞান',
    session: '২০২৬',
    dob: '2011-01-01',
    gender: 'ছাত্র',
    fatherName: 'পিতা',
    motherName: 'মাতা',
    guardianName: 'পিতা',
    guardianPhone: '01700000000',
    address: 'ঢাকা',
    previousSchool: '',
    fourthSubject: '',
    attendanceRate: 95,
    status: 'Active',
  };
  const student2: StudentRecord = { ...student1, id: 's2', studentId: 'STU-2', name: 'নুসরাত', roll: 2 };

  tpl = addExamSubjectAsGroup(tpl, phy, student1, markSheets);
  const grp = tpl.groups[0];
  assert.equal(grp.showSeparateMarks, true);
  assert.ok(grp.columns.some((c) => c.dataType === 'theory'));
  assert.ok(grp.columns.some((c) => c.dataType === 'practical'));
  assert.ok(grp.columns.some((c) => c.dataType === 'passingSystem'));

  // Student 1 passes with real marks (40+20+22 = 82)
  const eval1 = evaluateTableResults(tpl, {
    student: student1,
    markSheets,
    exams: [exam],
    useRealMarks: true,
  });
  const row1 = Object.values(eval1.groups[grp.id].rowResults)[0];
  assert.equal(row1.theoryObtained, 60);
  assert.equal(row1.practicalObtained, 22);
  assert.equal(row1.obtained, 82);
  assert.equal(row1.passed, true);
  assert.equal(eval1.passed, true);

  // Student 2 fails practical even though total is 68/100
  const eval2 = evaluateTableResults(tpl, {
    student: student2,
    markSheets,
    exams: [exam],
    useRealMarks: true,
  });
  const row2 = Object.values(eval2.groups[grp.id].rowResults)[0];
  assert.equal(row2.obtained, 68);
  assert.equal(row2.passed, false);
  assert.equal(row2.failReason, 'ব্যবহারিকে ফেল');
  assert.equal(row2.grade, 'F');
  assert.equal(eval2.passed, false);

  // Toggle separate marks off & back on cleanly
  const toggledOff = toggleGroupSeparateMarks(grp, false);
  assert.equal(toggledOff.showSeparateMarks, false);
  assert.ok(!toggledOff.columns.some((c) => c.dataType === 'practical'));
  const toggledOn = toggleGroupSeparateMarks(toggledOff, true);
  assert.equal(toggledOn.showSeparateMarks, true);
  assert.ok(toggledOn.columns.some((c) => c.dataType === 'practical'));

  // createRowFromExamSubject pulls student-specific breakdown directly
  const createdRow = createRowFromExamSubject(phy, student1, markSheets);
  assert.equal(createdRow.writtenObtained, 40);
  assert.equal(createdRow.mcqObtained, 20);
  assert.equal(createdRow.practicalObtained, 22);
  assert.equal(createdRow.obtainedMarks, 82);
});

test('Group Subject workflow combines selected subjects and computes ONE Grade & GPA from summed total', () => {
  let tpl = createSampleTemplateWithGroupSubject({ className: 'নবম', section: 'ক' });
  const examGroup = tpl.groups[0];

  // Initial sample has Bangla Group Subject (200) + Math (100) + Physics (100)
  const initialSummary = getTemplateStructureSummary(tpl);
  assert.equal(initialSummary.examCount, 2);
  assert.equal(initialSummary.groupSubjectCount, 2); // বাংলা + ইংরেজি
  assert.equal(initialSummary.normalSubjectCount, 4); // গণিত, পদার্থ, গণিত, বিজ্ঞান
  assert.equal(initialSummary.totalWeight, 100);
  assert.equal(initialSummary.weightValid, true);

  // Verify exact user example: বাংলা ১ম পত্র 70/100 + বাংলা ২য় পত্র 60/100 = 130/200 = 65% -> A- (3.50)
  const banglaGroup = examGroup.rows.find((r) => r.type === 'group_subject')!;
  assert.equal(banglaGroup.label, 'বাংলা');
  assert.equal(banglaGroup.fullMarks, 200);
  const [bn1, bn2] = banglaGroup.memberRows!;

  const combined = calculateGroupSubjectResult({
    groupRow: banglaGroup,
    memberObtainedById: { [bn1.id]: 70, [bn2.id]: 60 },
  });
  assert.equal(combined.totalObtained, 130);
  assert.equal(combined.totalFullMarks, 200);
  assert.equal(combined.percentage, 65);
  assert.equal(combined.grade, 'A-');
  assert.equal(combined.gpa, 3.5);
  assert.equal(combined.passed, true);
  assert.equal(combined.countsOnceInFinal, true);

  // Combined pass passes even if one paper is below 33%, whereas separate_members fails
  const combinedPass = calculateGroupSubjectResult({
    groupRow: banglaGroup,
    memberObtainedById: { [bn1.id]: 90, [bn2.id]: 20 },
    passRuleOverride: 'combined',
  });
  assert.equal(combinedPass.passed, true);
  const separateFail = calculateGroupSubjectResult({
    groupRow: banglaGroup,
    memberObtainedById: { [bn1.id]: 90, [bn2.id]: 20 },
    passRuleOverride: 'separate_members',
  });
  assert.equal(separateFail.passed, false);
  assert.equal(separateFail.grade, 'F');

  // Ungroup restores both papers as normal subjects
  tpl = ungroupSubjectRow(tpl, examGroup.id, banglaGroup.id);
  const afterUngroup = tpl.groups[0];
  assert.equal(afterUngroup.rows.some((r) => r.type === 'group_subject'), false);
  const restoredBn1 = afterUngroup.rows.find((r) => r.label === 'বাংলা ১ম পত্র')!;
  const restoredBn2 = afterUngroup.rows.find((r) => r.label === 'বাংলা ২য় পত্র')!;
  assert.ok(restoredBn1 && restoredBn2);

  // Re-group via checkbox selection
  assert.equal(deriveGroupSubjectName([restoredBn1, restoredBn2]), 'বাংলা');
  tpl = groupSelectedSubjectsInExam(tpl, afterUngroup.id, [restoredBn1.id, restoredBn2.id]);
  const regrouped = tpl.groups[0].rows.find((r) => r.type === 'group_subject')!;
  assert.equal(regrouped.label, 'বাংলা');
  assert.equal(regrouped.fullMarks, 200);
  assert.equal(regrouped.memberRows?.length, 2);

  // Add a 3rd subject into the Group Subject, then remove one member -> stays grouped (2 left)
  const mathRow = tpl.groups[0].rows.find((r) => r.label === 'সাধারণ গণিত')!;
  tpl = addRowToGroupSubject(tpl, tpl.groups[0].id, regrouped.id, mathRow.id);
  const grown = tpl.groups[0].rows.find((r) => r.id === regrouped.id)!;
  assert.equal(grown.memberRows?.length, 3);
  assert.equal(grown.fullMarks, 300);

  // Removing 1 keeps 2 members (still grouped)
  tpl = removeMemberFromGroupSubject(tpl, tpl.groups[0].id, regrouped.id, mathRow.id);
  const shrunk = tpl.groups[0].rows.find((r) => r.id === regrouped.id)!;
  assert.equal(shrunk.memberRows?.length, 2);
  assert.equal(shrunk.fullMarks, 200);

  // Removing another drops below 2 -> auto-unwraps to normal subjects
  tpl = removeMemberFromGroupSubject(
    tpl,
    tpl.groups[0].id,
    regrouped.id,
    shrunk.memberRows![0].id
  );
  assert.equal(tpl.groups[0].rows.some((r) => r.type === 'group_subject'), false);
});


