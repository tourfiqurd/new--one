import type { ClassRecord, TeacherRecord } from '../data/portalTypes';
import { normalizeYearKey, toEnglishDigits } from './academicSession';

export interface ClassUpgradeSelection {
  sourceClassId: string;
  includeSections?: string[]; // empty/undefined = all sections
  includeSubjectIds?: string[]; // empty/undefined = all subjects
}

export interface TeacherUpgradeAssignment {
  className: string;
  section: string;
  subject: string;
  isClassTeacher?: boolean;
}

export interface TeacherUpgradeSelection {
  sourceTeacherId: string;
  assignments: TeacherUpgradeAssignment[];
}

/**
 * Pure helper: checks whether a teacher identity already exists in a target year's
 * teacher roster (matching by Firebase uid, email, or teacherId) so upgrades NEVER
 * create duplicate login accounts.
 */
export function findExistingTeacherInYear(
  existingTargetTeachers: TeacherRecord[],
  sourceTeacher: TeacherRecord
): TeacherRecord | undefined {
  const srcUid = (sourceTeacher.uid || '').trim();
  const srcEmail = (sourceTeacher.email || '').trim().toLowerCase();
  const srcCode = (sourceTeacher.teacherId || '').trim().toLowerCase();

  return existingTargetTeachers.find((t) => {
    if (srcUid && t.uid && t.uid.trim() === srcUid) return true;
    if (srcEmail && t.email && t.email.trim().toLowerCase() === srcEmail) return true;
    if (srcCode && t.teacherId && t.teacherId.trim().toLowerCase() === srcCode) return true;
    return false;
  });
}

/**
 * Copies selected classes (and optionally filtered sections & subjects) from a source year
 * into a target academic year without mutating any source record. Avoids overwriting
 * classes that already exist by the same name in the target year (merges missing sections/subjects).
 */
export function buildUpgradedClassesForYear(params: {
  sourceClasses: ClassRecord[];
  existingTargetClasses: ClassRecord[];
  selections: ClassUpgradeSelection[];
  targetYear: string;
  suffix: string;
}): { toCreate: ClassRecord[]; toUpdate: ClassRecord[]; skippedCount: number } {
  const { sourceClasses, existingTargetClasses, selections, suffix } = params;
  const normTargetYear = normalizeYearKey(params.targetYear);
  const yearEng = toEnglishDigits(normTargetYear);

  const sourceById = new Map(sourceClasses.map((c) => [c.id, c]));
  const targetByName = new Map(
    existingTargetClasses.map((c) => [c.name.trim().toLowerCase(), c])
  );

  const toCreate: ClassRecord[] = [];
  const toUpdate: ClassRecord[] = [];
  let skippedCount = 0;

  selections.forEach((sel, idx) => {
    const src = sourceById.get(sel.sourceClassId);
    if (!src) {
      skippedCount += 1;
      return;
    }

    const secFilter =
      sel.includeSections && sel.includeSections.length > 0
        ? new Set(sel.includeSections.map((s) => s.trim()))
        : null;
    const subFilter =
      sel.includeSubjectIds && sel.includeSubjectIds.length > 0
        ? new Set(sel.includeSubjectIds)
        : null;

    const chosenSections = src.sections.filter(
      (s) => !secFilter || secFilter.has(s.name.trim())
    );
    const chosenSubjects = src.subjects.filter(
      (sub) => !subFilter || subFilter.has(sub.id)
    );

    const existing = targetByName.get(src.name.trim().toLowerCase());
    if (existing) {
      // Merge only missing sections & subjects into the target year's class
      const existingSecNames = new Set(existing.sections.map((s) => s.name.trim().toLowerCase()));
      const existingSubNames = new Set(existing.subjects.map((s) => s.name.trim().toLowerCase()));

      const addedSections = chosenSections
        .filter((s) => !existingSecNames.has(s.name.trim().toLowerCase()))
        .map((s, sIdx) => ({
          ...s,
          id: `sec-${yearEng}-${suffix}-${idx}-${sIdx}`,
          studentCount: 0,
          classTeacher: 'নির্ধারিত হয়নি',
        }));

      const addedSubjects = chosenSubjects
        .filter((sub) => !existingSubNames.has(sub.name.trim().toLowerCase()))
        .map((sub, subIdx) => ({
          ...sub,
          id: `sub-${yearEng}-${suffix}-${idx}-${subIdx}`,
          sections: sub.sections
            ? sub.sections.filter((sn) => !secFilter || secFilter.has(sn.trim()))
            : undefined,
        }));

      if (addedSections.length === 0 && addedSubjects.length === 0) {
        skippedCount += 1;
        return;
      }

      const updated: ClassRecord = {
        ...existing,
        academicYear: normTargetYear,
        sections: [...existing.sections, ...addedSections],
        subjects: [...existing.subjects, ...addedSubjects],
      };
      toUpdate.push(updated);
      return;
    }

    const created: ClassRecord = {
      ...src,
      id: `cls-${yearEng}-${suffix}-${idx}`,
      academicYear: normTargetYear,
      sections: chosenSections.map((s, sIdx) => ({
        ...s,
        id: `sec-${yearEng}-${suffix}-${idx}-${sIdx}`,
        studentCount: 0,
        classTeacher: 'নির্ধারিত হয়নি',
      })),
      subjects: chosenSubjects.map((sub, subIdx) => ({
        ...sub,
        id: `sub-${yearEng}-${suffix}-${idx}-${subIdx}`,
        sections: sub.sections
          ? sub.sections.filter((sn) => !secFilter || secFilter.has(sn.trim()))
          : undefined,
      })),
    };
    toCreate.push(created);
  });

  return { toCreate, toUpdate, skippedCount };
}

/**
 * Upgrades selected teachers to a target academic year while strictly preserving
 * the SAME uid, email, and teacherId (zero duplicate auth accounts created) and
 * keeping the source year's TeacherRecord and assignments completely untouched.
 */
export function buildUpgradedTeachersForYear(params: {
  sourceTeachers: TeacherRecord[];
  existingTargetTeachers: TeacherRecord[];
  selections: TeacherUpgradeSelection[];
  targetYear: string;
  suffix: string;
}): { toCreate: TeacherRecord[]; toUpdate: TeacherRecord[]; skippedCount: number } {
  const { sourceTeachers, existingTargetTeachers, selections, suffix } = params;
  const normTargetYear = normalizeYearKey(params.targetYear);
  const yearEng = toEnglishDigits(normTargetYear);

  const sourceById = new Map(sourceTeachers.map((t) => [t.id, t]));
  const toCreate: TeacherRecord[] = [];
  const toUpdate: TeacherRecord[] = [];
  let skippedCount = 0;

  selections.forEach((sel, idx) => {
    const src = sourceById.get(sel.sourceTeacherId);
    if (!src) {
      skippedCount += 1;
      return;
    }

    const cleanAssignments = sel.assignments
      .map((a) => ({
        className: a.className.trim(),
        section: a.section.trim(),
        subject: a.subject.trim(),
        isClassTeacher: Boolean(a.isClassTeacher),
      }))
      .filter((a) => a.className && a.subject);

    const existing = findExistingTeacherInYear(existingTargetTeachers, src);
    if (existing) {
      // Merge assignments without duplicates — keep same account record ID, uid & email
      const seen = new Set(
        existing.assignments.map((a) => `${a.className}::${a.section}::${a.subject}`)
      );
      const merged = [...existing.assignments];
      for (const next of cleanAssignments) {
        const key = `${next.className}::${next.section}::${next.subject}`;
        if (!seen.has(key)) {
          merged.push(next);
          seen.add(key);
        }
      }
      toUpdate.push({
        ...existing,
        academicYear: normTargetYear,
        assignments: merged,
      });
      return;
    }

    toCreate.push({
      ...src,
      id: `tch-${yearEng}-${suffix}-${idx}`,
      // Strictly preserve original login identity so no new account is needed
      uid: src.uid,
      email: src.email,
      teacherId: src.teacherId,
      academicYear: normTargetYear,
      assignments: cleanAssignments,
    });
  });

  return { toCreate, toUpdate, skippedCount };
}

/**
 * Resolves the effective teacher assignment rule for Class Teacher:
 * - If a class has NO sections, at most 1 Class Teacher is allowed for the whole class.
 * - If a class HAS sections, at most 1 Class Teacher is allowed per (className, section).
 */
export function findClassTeacherConflict(params: {
  teachers: TeacherRecord[];
  targetTeacherId: string;
  className: string;
  section: string;
  hasSections: boolean;
}): { teacherName: string; className: string; section: string } | null {
  const normClass = params.className.trim();
  const normSec = params.section.trim();

  for (const t of params.teachers) {
    if (t.id === params.targetTeacherId) continue;
    for (const a of t.assignments) {
      if (!a.isClassTeacher) continue;
      if (a.className.trim() !== normClass) continue;
      if (!params.hasSections) {
        return { teacherName: t.name, className: a.className, section: a.section };
      }
      if (a.section.trim() === normSec) {
        return { teacherName: t.name, className: a.className, section: a.section };
      }
    }
  }
  return null;
}

/**
 * Deduplicates teacher assignments by (className, section, subject), keeping the latest
 * `isClassTeacher` flag when identical entries are merged.
 */
export function mergeTeacherAssignments(
  existing: TeacherRecord['assignments'],
  incoming: TeacherRecord['assignments']
): TeacherRecord['assignments'] {
  const map = new Map<string, TeacherRecord['assignments'][number]>();
  for (const a of existing) {
    const key = `${a.className.trim()}::${a.section.trim()}::${a.subject.trim()}`;
    map.set(key, {
      className: a.className.trim(),
      section: a.section.trim(),
      subject: a.subject.trim(),
      isClassTeacher: Boolean(a.isClassTeacher),
    });
  }
  for (const a of incoming) {
    const cls = a.className.trim();
    const sub = a.subject.trim();
    if (!cls || !sub) continue;
    const sec = a.section.trim();
    const key = `${cls}::${sec}::${sub}`;
    map.set(key, {
      className: cls,
      section: sec,
      subject: sub,
      isClassTeacher: Boolean(a.isClassTeacher),
    });
  }
  return Array.from(map.values());
}
