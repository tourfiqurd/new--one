import type {
  ClassExamConfig,
  ExamRecord,
  ExamRoutineEntry,
  MarkSheetComponentMeta,
  PassingSystem,
  QuestionPattern,
  SubjectExamConfig,
  SubjectItem,
} from '../data/portalTypes';
import { getClassConfigLabel } from './academicFilters';

export const QUESTION_PATTERN_LABELS: Record<QuestionPattern, string> = {
  mcq_only: 'শুধু MCQ',
  cq_only: 'শুধু CQ / সৃজনশীল',
  mcq_cq: 'MCQ + CQ (Combined)',
  written_only: 'লিখিত পরীক্ষা (Written)',
  practical_only: 'ব্যবহারিক পরীক্ষা (Practical)',
  mcq_cq_practical: 'MCQ + CQ + Practical',
  custom: 'Custom Mark Distribution',
};

export const PASSING_SYSTEM_LABELS: Record<PassingSystem, string> = {
  separate: 'আলাদা পাস (Separate Passing)',
  combined: 'সম্মিলিত পাস (Combined Passing)',
  custom: 'কাস্টম নিয়ম (Custom Passing Rules)',
};

export function generateExamCode(
  type: ExamRecord['type'],
  academicYear: string,
  existingCount: number
): string {
  const prefixMap: Record<ExamRecord['type'], string> = {
    অর্ধবার্ষিক: 'HY',
    বার্ষিক: 'FN',
    নির্বাচনী: 'TS',
    'মডেল টেস্ট': 'MT',
    'শ্রেণি মূল্যায়ন': 'CA',
    'ক্লাস টেস্ট': 'CT',
  };
  const asciiYear = academicYear.replace(/[০-৯]/g, (d) =>
    String('০১২৩৪৫৬৭৮৯'.indexOf(d))
  );
  const yearPart = asciiYear.match(/\d{4}/)?.[0] ?? '2026';
  const seq = String(existingCount + 1).padStart(3, '0');
  return `EXM-${yearPart}-${prefixMap[type] ?? 'GN'}-${seq}`;
}

export function applyPatternPreset(
  current: SubjectExamConfig,
  pattern: QuestionPattern
): SubjectExamConfig {
  const basePassPct = 0.33;
  const next: SubjectExamConfig = {
    ...current,
    pattern,
    mcq: { ...current.mcq, enabled: false },
    cq: { ...current.cq, enabled: false },
    written: { ...current.written, enabled: false },
    practical: { ...current.practical, enabled: false },
  };

  if (pattern === 'mcq_only') {
    const full = current.mcq.fullMarks > 0 ? current.mcq.fullMarks : 50;
    next.mcq = {
      ...next.mcq,
      enabled: true,
      fullMarks: full,
      passMarks: Math.round(full * basePassPct),
    };
  } else if (pattern === 'cq_only') {
    const full = current.cq.fullMarks > 0 ? current.cq.fullMarks : 70;
    next.cq = {
      ...next.cq,
      enabled: true,
      fullMarks: full,
      passMarks: Math.round(full * basePassPct),
    };
  } else if (pattern === 'mcq_cq') {
    next.mcq = { ...next.mcq, enabled: true, fullMarks: 30, passMarks: 10, separatePass: current.passingSystem === 'separate' };
    next.cq = { ...next.cq, enabled: true, fullMarks: 70, passMarks: 23, separatePass: current.passingSystem === 'separate' };
  } else if (pattern === 'written_only') {
    const full = current.written.fullMarks > 0 ? current.written.fullMarks : 100;
    next.written = {
      ...next.written,
      enabled: true,
      fullMarks: full,
      passMarks: Math.round(full * basePassPct),
    };
  } else if (pattern === 'practical_only') {
    const full = current.practical.fullMarks > 0 ? current.practical.fullMarks : 50;
    next.practical = {
      ...next.practical,
      enabled: true,
      fullMarks: full,
      passMarks: Math.round(full * basePassPct),
    };
  } else if (pattern === 'mcq_cq_practical') {
    next.mcq = { ...next.mcq, enabled: true, fullMarks: 25, passMarks: 8, separatePass: current.passingSystem === 'separate' };
    next.cq = { ...next.cq, enabled: true, fullMarks: 50, passMarks: 17, separatePass: current.passingSystem === 'separate' };
    next.practical = { ...next.practical, enabled: true, fullMarks: 25, passMarks: 8, separatePass: current.passingSystem === 'separate' };
  } else if (pattern === 'custom') {
    if (next.customComponents.length === 0) {
      next.customComponents = [
        {
          id: `comp-${Date.now()}-1`,
          name: 'Written / CQ',
          fullMarks: 60,
          passMarks: 20,
          separatePass: true,
          assignedTeacher: current.assignedTeacher,
          isMandatory: true,
        },
        {
          id: `comp-${Date.now()}-2`,
          name: 'MCQ',
          fullMarks: 20,
          passMarks: 7,
          separatePass: false,
          assignedTeacher: current.assignedTeacher,
          isMandatory: true,
        },
        {
          id: `comp-${Date.now()}-3`,
          name: 'Class Test / Viva',
          fullMarks: 20,
          passMarks: 6,
          separatePass: false,
          assignedTeacher: current.assignedTeacher,
          isMandatory: false,
        },
      ];
    }
  }

  return recalculateSubjectTotals(next);
}

export function getActiveComponents(config: SubjectExamConfig): MarkSheetComponentMeta[] {
  const list: MarkSheetComponentMeta[] = [];
  if (config.pattern === 'custom') {
    config.customComponents.forEach((c) => {
      list.push({
        key: c.id,
        label: c.name,
        fullMarks: Number(c.fullMarks) || 0,
        passMarks: Number(c.passMarks) || 0,
        separatePass: config.passingSystem === 'separate' ? true : config.passingSystem === 'combined' ? false : c.separatePass,
        assignedTeacher: c.assignedTeacher || config.assignedTeacher,
      });
    });
    return list;
  }

  if (config.mcq.enabled) {
    list.push({
      key: 'mcq',
      label: 'MCQ',
      fullMarks: Number(config.mcq.fullMarks) || 0,
      passMarks: Number(config.mcq.passMarks) || 0,
      separatePass:
        config.passingSystem === 'separate'
          ? true
          : config.passingSystem === 'combined'
            ? false
            : config.mcq.separatePass,
      assignedTeacher: config.assignedTeacher,
    });
  }
  if (config.cq.enabled) {
    list.push({
      key: 'cq',
      label: 'CQ / সৃজনশীল',
      fullMarks: Number(config.cq.fullMarks) || 0,
      passMarks: Number(config.cq.passMarks) || 0,
      separatePass:
        config.passingSystem === 'separate'
          ? true
          : config.passingSystem === 'combined'
            ? false
            : config.cq.separatePass,
      assignedTeacher: config.assignedTeacher,
    });
  }
  if (config.written.enabled) {
    list.push({
      key: 'written',
      label: 'লিখিত',
      fullMarks: Number(config.written.fullMarks) || 0,
      passMarks: Number(config.written.passMarks) || 0,
      separatePass:
        config.passingSystem === 'separate'
          ? true
          : config.passingSystem === 'combined'
            ? false
            : config.written.separatePass,
      assignedTeacher: config.assignedTeacher,
    });
  }
  if (config.practical.enabled) {
    list.push({
      key: 'practical',
      label: 'ব্যবহারিক',
      fullMarks: Number(config.practical.fullMarks) || 0,
      passMarks: Number(config.practical.passMarks) || 0,
      separatePass:
        config.passingSystem === 'separate'
          ? true
          : config.passingSystem === 'combined'
            ? false
            : config.practical.separatePass,
      assignedTeacher: config.practical.assignedTeacher || config.assignedTeacher,
    });
  }
  return list;
}

export function recalculateSubjectTotals(config: SubjectExamConfig): SubjectExamConfig {
  const active = getActiveComponents(config);
  const totalFullMarks = active.reduce((acc, c) => acc + c.fullMarks, 0);

  let totalPassMarks = config.totalPassMarks;
  if (config.passingSystem === 'separate') {
    totalPassMarks = active.reduce((acc, c) => acc + c.passMarks, 0);
  } else if (config.passingSystem === 'custom') {
    const separateSum = active.filter((c) => c.separatePass).reduce((acc, c) => acc + c.passMarks, 0);
    totalPassMarks = Math.max(config.totalPassMarks, separateSum);
    if (totalPassMarks === 0 && totalFullMarks > 0) {
      totalPassMarks = Math.round(totalFullMarks * 0.33);
    }
  } else if (totalPassMarks <= 0 || totalPassMarks > totalFullMarks) {
    totalPassMarks = Math.round(totalFullMarks * 0.33);
  }

  return {
    ...config,
    totalFullMarks,
    totalPassMarks: Math.min(totalFullMarks, totalPassMarks),
  };
}

export function buildDefaultSubjectConfig(
  subject: SubjectItem,
  assignedTeacher: string,
  defaultDate: string,
  defaultRoom: string,
  defaultCenter: string
): SubjectExamConfig {
  let pattern: QuestionPattern = 'mcq_cq';
  if (subject.writtenMax > 0 && subject.mcqMax > 0 && subject.practicalMax > 0) {
    pattern = 'mcq_cq_practical';
  } else if (subject.writtenMax > 0 && subject.mcqMax === 0 && subject.practicalMax === 0) {
    pattern = 'written_only';
  } else if (subject.writtenMax === 0 && subject.mcqMax > 0 && subject.practicalMax === 0) {
    pattern = 'mcq_only';
  } else if (subject.writtenMax === 0 && subject.mcqMax === 0 && subject.practicalMax > 0) {
    pattern = 'practical_only';
  }

  const base: SubjectExamConfig = {
    subjectId: subject.id,
    subjectCode: subject.code,
    subjectName: subject.name,
    isOptional: subject.isOptional,
    isFourthSubject: subject.isOptional,
    pattern,
    passingSystem: 'separate',
    mcq: {
      enabled: subject.mcqMax > 0,
      fullMarks: subject.mcqMax,
      passMarks: Math.round(subject.mcqMax * 0.33),
      separatePass: true,
      questionCount: subject.mcqMax,
      marksPerQuestion: 1,
      negativeMarking: false,
      negativeMarkValue: 0.25,
    },
    cq: {
      enabled: pattern !== 'written_only' && subject.writtenMax > 0,
      fullMarks: pattern !== 'written_only' ? subject.writtenMax : 0,
      passMarks: pattern !== 'written_only' ? Math.round(subject.writtenMax * 0.33) : 0,
      separatePass: true,
      questionCount: Math.max(1, Math.round(subject.writtenMax / 10)),
      marksPerQuestion: 10,
      questionTypeNote: 'সৃজনশীল (ক, খ, গ, ঘ)',
    },
    written: {
      enabled: pattern === 'written_only',
      fullMarks: pattern === 'written_only' ? subject.writtenMax : 0,
      passMarks: pattern === 'written_only' ? Math.round(subject.writtenMax * 0.33) : 0,
      separatePass: true,
    },
    practical: {
      enabled: subject.practicalMax > 0,
      fullMarks: subject.practicalMax,
      passMarks: Math.round(subject.practicalMax * 0.33),
      separatePass: true,
      date: defaultDate,
      time: 'সকাল ১০:০০ - ১২:০০',
      examType: 'ল্যাব ব্যবহারিক',
      assignedTeacher,
    },
    customComponents: [],
    totalFullMarks: subject.fullMarks,
    totalPassMarks: subject.passMarks,
    assignedTeacher,
    schedule: {
      date: defaultDate,
      startTime: '10:00',
      endTime: '13:00',
      duration: '৩ ঘণ্টা',
      mcqTime: subject.mcqMax > 0 ? '৩০ মিনিট' : '',
      cqTime: subject.writtenMax > 0 ? '২ ঘণ্টা ৩০ মিনিট' : '',
      practicalTime: subject.practicalMax > 0 ? '২ ঘণ্টা' : '',
      separateDayMcqCq: false,
      room: defaultRoom,
      center: defaultCenter,
      instructions: '',
    },
  };

  return recalculateSubjectTotals(base);
}

export function validateSubjectConfig(config: SubjectExamConfig): string[] {
  const errors: string[] = [];
  const active = getActiveComponents(config);

  if (active.length === 0) {
    errors.push(`${config.subjectName}: কমপক্ষে একটি প্রশ্নের অংশ (Component) সক্রিয় করুন।`);
    return errors;
  }

  const componentSum = active.reduce((acc, c) => acc + c.fullMarks, 0);
  if (componentSum <= 0) {
    errors.push(`${config.subjectName}: মোট পূর্ণমান অবশ্যই ০-এর বেশি হতে হবে।`);
  }
  if (config.totalFullMarks !== componentSum) {
    errors.push(`${config.subjectName}: অংশগুলোর পূর্ণমানের যোগফল (${componentSum}) মোট পূর্ণমানের (${config.totalFullMarks}) সমান নয়।`);
  }

  active.forEach((comp) => {
    if (comp.fullMarks <= 0) {
      errors.push(`${config.subjectName} (${comp.label}): পূর্ণমান অবশ্যই ০-এর বেশি হতে হবে।`);
    }
    if (comp.passMarks > comp.fullMarks) {
      errors.push(`${config.subjectName} (${comp.label}): পাস নম্বর (${comp.passMarks}) পূর্ণমান (${comp.fullMarks})-এর বেশি হতে পারবে না।`);
    }
    if (comp.separatePass && comp.passMarks <= 0) {
      errors.push(`${config.subjectName} (${comp.label}): আলাদা পাস নম্বর চালু থাকলে পাস নম্বর নির্ধারণ করতে হবে।`);
    }
  });

  if (config.mcq.enabled && config.mcq.negativeMarking) {
    if ((config.mcq.negativeMarkValue ?? 0) <= 0) {
      errors.push(`${config.subjectName} (MCQ): নেগেটিভ মার্কিং চালু থাকলে নম্বর নির্ধারণ করুন।`);
    }
  }

  if (config.passingSystem === 'combined' && config.totalPassMarks <= 0) {
    errors.push(`${config.subjectName}: Combined Passing System-এর জন্য মোট পাস নম্বর নির্ধারণ করুন।`);
  }

  if (config.totalPassMarks > config.totalFullMarks) {
    errors.push(`${config.subjectName}: মোট পাস নম্বর মোট পূর্ণমানের বেশি হতে পারবে না।`);
  }

  return errors;
}

export function evaluateSubjectPass(
  config: SubjectExamConfig,
  scores: Record<string, number>
): { total: number; passed: boolean; failedComponents: string[] } {
  const active = getActiveComponents(config);
  let total = 0;
  const failedComponents: string[] = [];

  active.forEach((comp) => {
    const val = Math.max(0, Math.min(comp.fullMarks, Number(scores[comp.key] ?? 0)));
    total += val;
    if (comp.separatePass && val < comp.passMarks) {
      failedComponents.push(comp.label);
    }
  });

  const passedTotal = total >= config.totalPassMarks;
  const passed =
    config.passingSystem === 'combined'
      ? passedTotal
      : passedTotal && failedComponents.length === 0;

  return { total, passed, failedComponents };
}

function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function detectExamConflicts(
  candidateId: string | undefined,
  classConfigs: ClassExamConfig[],
  existingExams: ExamRecord[]
): string[] {
  const warnings: string[] = [];

  // Internal overlap within the same exam & class/section
  classConfigs.forEach((cc) => {
    const label = getClassConfigLabel(cc);
    for (let i = 0; i < cc.subjects.length; i++) {
      for (let j = i + 1; j < cc.subjects.length; j++) {
        const a = cc.subjects[i];
        const b = cc.subjects[j];
        if (!a.schedule.date || a.schedule.date !== b.schedule.date) continue;
        const aStart = parseTimeToMinutes(a.schedule.startTime);
        const aEnd = parseTimeToMinutes(a.schedule.endTime);
        const bStart = parseTimeToMinutes(b.schedule.startTime);
        const bEnd = parseTimeToMinutes(b.schedule.endTime);
        if (aStart !== null && aEnd !== null && bStart !== null && bEnd !== null) {
          if (aStart < bEnd && bStart < aEnd) {
            warnings.push(
              `${label}-এ "${a.subjectName}" এবং "${b.subjectName}" একই দিনে (${a.schedule.date}) একই সময়ে পড়েছে।`
            );
          }
        }
      }
    }
  });

  // External overlap with other exams
  existingExams
    .filter((ex) => ex.id !== candidateId && ex.classConfigs)
    .forEach((other) => {
      classConfigs.forEach((cc) => {
        const matchingOtherClasses = (other.classConfigs ?? []).filter(
          (oc) => oc.className === cc.className
        );
        matchingOtherClasses.forEach((otherClass) => {
          const sharedSections = cc.sections.filter((s) => otherClass.sections.includes(s));
          if (sharedSections.length === 0) return;

          cc.subjects.forEach((sub) => {
            otherClass.subjects.forEach((osub) => {
              if (!sub.schedule.date || sub.schedule.date !== osub.schedule.date) return;
              const aStart = parseTimeToMinutes(sub.schedule.startTime);
              const aEnd = parseTimeToMinutes(sub.schedule.endTime);
              const bStart = parseTimeToMinutes(osub.schedule.startTime);
              const bEnd = parseTimeToMinutes(osub.schedule.endTime);
              if (aStart !== null && aEnd !== null && bStart !== null && bEnd !== null) {
                if (aStart < bEnd && bStart < aEnd) {
                  warnings.push(
                    `সংঘর্ষ সতর্কতা: "${other.name}" পরীক্ষার ${cc.className} (${sharedSections.join(', ')}) শাখার "${osub.subjectName}"-এর সাথে "${sub.subjectName}" একই সময়ে (${sub.schedule.date}) নির্ধারিত।`
                  );
                }
              }
            });
          });
        });
      });
    });

  return warnings;
}

export function detectScheduleDateWarnings(
  startDate: string,
  endDate: string,
  classConfigs: ClassExamConfig[]
): string[] {
  const warnings: string[] = [];
  if (!startDate || !endDate) return warnings;

  if (endDate < startDate) {
    warnings.push('পরীক্ষার শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না।');
    return warnings;
  }

  classConfigs.forEach((cc) => {
    const label = getClassConfigLabel(cc);
    cc.subjects.forEach((sub) => {
      if (sub.schedule.date && (sub.schedule.date < startDate || sub.schedule.date > endDate)) {
        warnings.push(
          `${label} — ${sub.subjectName}: পরীক্ষার তারিখ (${sub.schedule.date}) মূল পরীক্ষার সময়সীমার (${startDate} – ${endDate}) বাইরে।`
        );
      }
      const s = parseTimeToMinutes(sub.schedule.startTime);
      const e = parseTimeToMinutes(sub.schedule.endTime);
      if (s !== null && e !== null && e <= s) {
        warnings.push(
          `${label} — ${sub.subjectName}: শেষের সময় শুরুর সময়ের পরে হতে হবে।`
        );
      }
    });
  });

  return warnings;
}

export function validateExaminationForPublish(classConfigs: ClassExamConfig[]): string[] {
  const errors: string[] = [];
  if (classConfigs.length === 0) {
    errors.push('কমপক্ষে একটি ক্লাস ও সেকশন নির্বাচন করুন।');
    return errors;
  }

  classConfigs.forEach((cc) => {
    const label = getClassConfigLabel(cc);
    if (cc.sections.length === 0) {
      errors.push(`${label}-এর জন্য কমপক্ষে একটি সেকশন নির্বাচন করুন।`);
    }
    if (cc.subjects.length === 0) {
      errors.push(`${label}-এর জন্য কমপক্ষে একটি বিষয় নির্বাচন করুন।`);
    }
    cc.subjects.forEach((sub) => {
      errors.push(...validateSubjectConfig(sub));
    });
  });

  return errors;
}

export function deriveLegacyExamFields(classConfigs: ClassExamConfig[]): {
  className: string;
  sections: string[];
  subjects: string[];
  routine: ExamRoutineEntry[];
} {
  const primary = classConfigs[0];
  const allSections = Array.from(new Set(classConfigs.flatMap((c) => c.sections)));
  const allSubjects = Array.from(
    new Set(classConfigs.flatMap((c) => c.subjects.map((s) => s.subjectName)))
  );
  const routine: ExamRoutineEntry[] = classConfigs.flatMap((cc) =>
    cc.subjects.map((s) => ({
      subject: s.subjectName,
      className: cc.className,
      date: s.schedule.date || 'নির্ধারিত হয়নি',
      time:
        s.schedule.startTime && s.schedule.endTime
          ? `${s.schedule.startTime} – ${s.schedule.endTime}`
          : s.schedule.duration || 'সকাল ১০:০০',
      room: s.schedule.room || 'কক্ষ নির্ধারিত হয়নি',
      center: s.schedule.center,
      mcqTime: s.schedule.mcqTime,
      cqTime: s.schedule.cqTime,
      practicalTime: s.schedule.practicalTime,
    }))
  );

  return {
    className: primary?.className ?? 'নবম',
    sections: allSections,
    subjects: allSubjects,
    routine,
  };
}
