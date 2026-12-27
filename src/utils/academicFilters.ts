import type { ClassExamConfig, ClassRecord, SubjectItem } from '../data/portalTypes';

/**
 * Return exact section names defined for a given class name (never hardcoded fallbacks).
 */
export function getSectionsForClass(classes: ClassRecord[], className: string): string[] {
  const cls = classes.find((c) => c.name === className || c.id === className);
  if (!cls) return [];
  return cls.sections.map((s) => s.name);
}

/**
 * Check whether a subject applies to a specific section.
 * Legacy subjects without a `sections` restriction apply to all sections of their class.
 */
export function subjectMatchesSection(subject: SubjectItem, sectionName: string): boolean {
  if (!sectionName) return true;
  if (!subject.sections || subject.sections.length === 0) return true;
  return subject.sections.includes(sectionName);
}

/**
 * Return all subjects belonging to a specific class AND section.
 */
export function getSubjectsForClassAndSection(
  classes: ClassRecord[],
  className: string,
  sectionName: string
): SubjectItem[] {
  const cls = classes.find((c) => c.name === className || c.id === className);
  if (!cls) return [];
  if (cls.sections.length > 0 && !sectionName) return [];
  return cls.subjects.filter((sub) => subjectMatchesSection(sub, sectionName));
}

/**
 * Return ONLY optional (4th) subjects belonging to a specific class AND section.
 */
export function getOptionalSubjectsForClassAndSection(
  classes: ClassRecord[],
  className: string,
  sectionName: string
): SubjectItem[] {
  return getSubjectsForClassAndSection(classes, className, sectionName).filter(
    (sub) => sub.isOptional
  );
}

/**
 * Stable unique key for a ClassExamConfig entry (unique per class + section).
 */
export function getClassConfigKey(cfg: Pick<ClassExamConfig, 'classId' | 'sectionName'>): string {
  return cfg.sectionName ? `${cfg.classId}__${cfg.sectionName}` : cfg.classId;
}

/**
 * Human-readable Bengali label for a ClassExamConfig entry.
 */
export function getClassConfigLabel(
  cfg: Pick<ClassExamConfig, 'className' | 'sectionName' | 'sections'>
): string {
  if (cfg.sectionName) {
    return `${cfg.className} · শাখা ${cfg.sectionName}`;
  }
  if (cfg.sections.length === 1) {
    return `${cfg.className} · শাখা ${cfg.sections[0]}`;
  }
  if (cfg.sections.length > 1) {
    return `${cfg.className} শ্রেণি (শাখা: ${cfg.sections.join(', ')})`;
  }
  return `${cfg.className} শ্রেণি`;
}

/**
 * Expand legacy combined ClassExamConfig objects (multiple sections in one entry)
 * into separate per-section entries, filtering each section's subjects strictly.
 */
export function splitClassConfigsBySection(
  configs: ClassExamConfig[],
  classes: ClassRecord[]
): ClassExamConfig[] {
  const result: ClassExamConfig[] = [];

  for (const cfg of configs) {
    if (cfg.sectionName || cfg.sections.length <= 1) {
      const inferredSection = cfg.sectionName ?? cfg.sections[0];
      result.push({
        ...cfg,
        sectionName: inferredSection,
        sections: inferredSection ? [inferredSection] : cfg.sections,
      });
      continue;
    }

    const cls = classes.find((c) => c.id === cfg.classId || c.name === cfg.className);
    for (const secName of cfg.sections) {
      const filteredSubjects = cls
        ? cfg.subjects.filter((subCfg) => {
            const meta = cls.subjects.find(
              (s) => s.id === subCfg.subjectId || s.name === subCfg.subjectName
            );
            return meta ? subjectMatchesSection(meta, secName) : true;
          })
        : cfg.subjects;

      result.push({
        ...cfg,
        sectionName: secName,
        sections: [secName],
        subjects: filteredSubjects,
      });
    }
  }

  return result;
}
