import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSubjectGrade,
  calculateTranscriptGpa,
  formatBengaliGpa,
  formatBengaliOrdinal,
  toBengaliDigits,
  validateInstitutionForm,
  type SubjectMark,
} from './academic';

test('toBengaliDigits and formatBengaliGpa convert numbers accurately', () => {
  assert.equal(toBengaliDigits(1240), '১২৪০');
  assert.equal(toBengaliDigits('GPA 5.00'), 'GPA ৫.০০');
  assert.equal(formatBengaliGpa(5), '৫.০০');
  assert.equal(formatBengaliGpa(4.75), '৪.৭৫');
  assert.equal(formatBengaliOrdinal(1), '১ম');
  assert.equal(formatBengaliOrdinal(2), '২য়');
  assert.equal(formatBengaliOrdinal(3), '৩য়');
  assert.equal(formatBengaliOrdinal(4), '৪র্থ');
  assert.equal(formatBengaliOrdinal(5), '৫ম');
  assert.equal(formatBengaliOrdinal(6), '৬ষ্ঠ');
  assert.equal(formatBengaliOrdinal(10), '১০ম');
  assert.equal(formatBengaliOrdinal(11), '১১তম');
  assert.equal(formatBengaliOrdinal(0), '—');
});

test('calculateSubjectGrade maps marks to Bangladesh board grade scale', () => {
  assert.deepEqual(calculateSubjectGrade(168, 200), {
    percentage: 84,
    letter: 'A+',
    gpa: 5.0,
    passed: true,
  });
  assert.equal(calculateSubjectGrade(152, 200).letter, 'A');
  assert.equal(calculateSubjectGrade(60, 100).letter, 'A-');
  assert.equal(calculateSubjectGrade(32, 100).passed, false);
  assert.equal(calculateSubjectGrade(32, 100).letter, 'F');
});

test('calculateTranscriptGpa computes bonus and final GPA matching sample transcript', () => {
  const sampleSubjects: SubjectMark[] = [
    { id: 'bangla', name: 'বাংলা (১ম + ২য়)', obtained: 168, total: 200 },
    { id: 'english', name: 'ইংরেজি (১ম + ২য়)', obtained: 152, total: 200 },
    { id: 'math', name: 'সাধারণ গণিত', obtained: 94, total: 100 },
    { id: 'physics', name: 'পদার্থবিজ্ঞান', obtained: 87, total: 100 },
    { id: 'hmath', name: 'উচ্চতর গণিত · ৪র্থ বিষয়', obtained: 90, total: 100, isFourthSubject: true },
  ];

  const withBonus = calculateTranscriptGpa(sampleSubjects, true);
  assert.equal(withBonus.passed, true);
  assert.equal(withBonus.fourthBonus, 3.0);
  assert.equal(withBonus.baseGpa, 4.75);
  assert.equal(withBonus.finalGpa, 5.0);
  assert.equal(withBonus.rows[4]?.displayGrade, '+৩.০০');

  const withoutBonus = calculateTranscriptGpa(sampleSubjects, false);
  assert.equal(withoutBonus.finalGpa, 4.75);
});

test('calculateTranscriptGpa sets GPA to 0.00 if a compulsory subject fails', () => {
  const subjects: SubjectMark[] = [
    { id: 'bangla', name: 'বাংলা', obtained: 170, total: 200 },
    { id: 'math', name: 'গণিত', obtained: 25, total: 100 },
    { id: 'hmath', name: 'উচ্চতর গণিত', obtained: 95, total: 100, isFourthSubject: true },
  ];
  const result = calculateTranscriptGpa(subjects, true);
  assert.equal(result.passed, false);
  assert.equal(result.finalGpa, 0);
});

test('validateInstitutionForm accepts valid Bangla or English digits and flags invalid fields', () => {
  const valid = validateInstitutionForm({
    institutionName: 'আদর্শ উচ্চ বিদ্যালয় ও কলেজ',
    eiin: '১২০৪৫৬',
    contactName: 'মো. রফিকুল ইসলাম',
    phone: '০১৭১১-০০২২৩৩',
    email: 'principal@school.edu.bd',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});

  const invalid = validateInstitutionForm({
    institutionName: 'ক',
    eiin: '1234',
    contactName: '',
    phone: '12345',
    email: 'invalid-email',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.institutionName);
  assert.ok(invalid.errors.eiin);
  assert.ok(invalid.errors.contactName);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.email);
});
