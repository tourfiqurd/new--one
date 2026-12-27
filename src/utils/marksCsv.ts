import type { MarkSheetComponentMeta, StudentMarkRow } from '../data/portalTypes';
import { toBengaliDigits } from './academic';
import { getScoreValue } from './marksOverview';

const BN_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function toNumericString(raw: string): string {
  return String(raw ?? '').replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d).trim();
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Splits a single CSV line handling quoted cells and escaped double-quotes.
 */
export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Builds a sample downloadable CSV template pre-populated with current roster rows
 * so teachers can fill marks offline and re-upload cleanly.
 */
export function buildMarkSheetCsvTemplate(
  rows: StudentMarkRow[],
  components: MarkSheetComponentMeta[]
): string {
  const headers = [
    'Student ID',
    'Roll',
    'Student Name',
    ...components.map((c) => c.label),
    'Absent',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    const cols: Array<string | number> = [
      r.studentId,
      r.roll,
      r.studentName,
      ...components.map((c) => (r.absent ? 0 : getScoreValue(r, c.key))),
      r.absent ? 'yes' : 'no',
    ];
    lines.push(cols.map(escapeCsvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

export interface CsvImportResult {
  updatedRows: StudentMarkRow[];
  matchedCount: number;
  skippedCount: number;
  errors: string[];
}

function normalizeHeader(h: string): string {
  return h.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchComponentColumn(
  headers: string[],
  comp: MarkSheetComponentMeta
): number {
  const labelNorm = normalizeHeader(comp.label);
  const keyNorm = comp.key.toLowerCase();

  // Exact match first
  const exact = headers.findIndex(
    (h) => h === labelNorm || h === keyNorm || h.startsWith(`${labelNorm} (`)
  );
  if (exact >= 0) return exact;

  // Common synonym fallback
  return headers.findIndex((h) => {
    if (keyNorm === 'written' || keyNorm === 'cq') {
      return h.includes('written') || h.includes('cq') || h.includes('লিখিত') || h.includes('তত্ত্ব');
    }
    if (keyNorm === 'mcq') {
      return h.includes('mcq') || h.includes('বহুনির্বাচ') || h.includes('নৈর্ব্যক্তিক');
    }
    if (keyNorm === 'practical') {
      return h.includes('practical') || h.includes('ব্যবহারিক');
    }
    return h.includes(labelNorm);
  });
}

/**
 * Parses uploaded CSV text and maps marks into the existing student roster rows
 * by Student ID (preferred) or Roll number. All component scores are clamped to [0, fullMarks].
 */
export function parseMarkSheetCsvImport(
  csvText: string,
  baseRows: StudentMarkRow[],
  components: MarkSheetComponentMeta[]
): CsvImportResult {
  const cleaned = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const nonEmptyLines = cleaned.split('\n').filter((l) => l.trim().length > 0);
  if (nonEmptyLines.length < 2) {
    return {
      updatedRows: baseRows,
      matchedCount: 0,
      skippedCount: 0,
      errors: ['CSV ফাইলে শিরোনাম (header) ও অন্তত একটি শিক্ষার্থীর তথ্য থাকতে হবে।'],
    };
  }

  const headers = parseCsvLine(nonEmptyLines[0]).map(normalizeHeader);
  const idIdx = headers.findIndex(
    (h) => h === 'student id' || h === 'studentid' || h === 'id' || h.includes('আইডি')
  );
  const rollIdx = headers.findIndex(
    (h) => h === 'roll' || h === 'roll no' || h.includes('রোল')
  );
  const absentIdx = headers.findIndex(
    (h) => h === 'absent' || h.includes('অনুপস্থিত')
  );

  const compIndexes = components.map((comp) => ({
    comp,
    idx: matchComponentColumn(headers, comp),
  }));

  if (idIdx < 0 && rollIdx < 0) {
    return {
      updatedRows: baseRows,
      matchedCount: 0,
      skippedCount: nonEmptyLines.length - 1,
      errors: ['CSV ফাইলে "Student ID" অথবা "Roll" কলাম পাওয়া যায়নি।'],
    };
  }

  if (compIndexes.every((c) => c.idx < 0)) {
    return {
      updatedRows: baseRows,
      matchedCount: 0,
      skippedCount: nonEmptyLines.length - 1,
      errors: ['CSV ফাইলে কোনো নম্বরের কলাম (যেমন: লিখিত/CQ, MCQ, ব্যবহারিক) মেলেনি।'],
    };
  }

  const nextRows = baseRows.map((r) => ({
    ...r,
    customScores: r.customScores ? { ...r.customScores } : undefined,
  }));
  const rowById = new Map<string, number>();
  const rowByRoll = new Map<number, number>();
  nextRows.forEach((r, idx) => {
    rowById.set(r.studentId.trim().toLowerCase(), idx);
    rowByRoll.set(Number(r.roll), idx);
  });

  let matchedCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  for (let i = 1; i < nonEmptyLines.length; i += 1) {
    const cells = parseCsvLine(nonEmptyLines[i]);
    const rawId = idIdx >= 0 ? (cells[idIdx] || '').trim().toLowerCase() : '';
    const rawRoll = rollIdx >= 0 ? Number(toNumericString(cells[rollIdx] || '')) : NaN;

    let targetIndex = rawId && rowById.has(rawId) ? rowById.get(rawId)! : -1;
    if (targetIndex < 0 && Number.isFinite(rawRoll) && rowByRoll.has(rawRoll)) {
      targetIndex = rowByRoll.get(rawRoll)!;
    }

    if (targetIndex < 0) {
      skippedCount += 1;
      continue;
    }

    const row = nextRows[targetIndex];
    const absentRaw = absentIdx >= 0 ? (cells[absentIdx] || '').trim().toLowerCase() : '';
    const isAbsent =
      absentRaw === 'yes' ||
      absentRaw === 'y' ||
      absentRaw === 'true' ||
      absentRaw === '1' ||
      absentRaw === 'হ্যাঁ' ||
      absentRaw === 'absent';

    if (isAbsent) {
      row.absent = true;
      row.written = 0;
      row.mcq = 0;
      row.practical = 0;
      row.customScores = {};
      matchedCount += 1;
      continue;
    }

    row.absent = false;
    for (const { comp, idx } of compIndexes) {
      if (idx < 0) continue;
      const cellVal = toNumericString(cells[idx] || '');
      if (cellVal === '') continue;
      const parsed = Number(cellVal);
      if (!Number.isFinite(parsed)) {
        errors.push(`সারি ${toBengaliDigits(i + 1)}: "${comp.label}"-এ অবৈধ নম্বর (${cells[idx]})।`);
        continue;
      }
      const clamped = Math.max(0, Math.min(comp.fullMarks, parsed));
      if (comp.key === 'written' || comp.key === 'cq') row.written = clamped;
      else if (comp.key === 'mcq') row.mcq = clamped;
      else if (comp.key === 'practical') row.practical = clamped;
      else {
        row.customScores = { ...(row.customScores ?? {}), [comp.key]: clamped };
      }
    }
    matchedCount += 1;
  }

  return { updatedRows: nextRows, matchedCount, skippedCount, errors };
}

export const ALLOWED_MARKSHEET_EXTENSIONS = new Set([
  'pdf',
  'csv',
  'xlsx',
  'xls',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);

export const MAX_MARKSHEET_ATTACHMENT_BYTES = 1.5 * 1024 * 1024; // 1.5 MB safe RTDB cap

export function validateMarkSheetAttachmentFile(file: {
  name: string;
  size: number;
  type?: string;
}): { ok: boolean; error?: string; safeName?: string } {
  const rawName = String(file.name || '').trim();
  const safeName = rawName.replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_').slice(0, 120);
  const ext = safeName.includes('.') ? safeName.split('.').pop()!.toLowerCase() : '';
  if (!ext || !ALLOWED_MARKSHEET_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'শুধুমাত্র PDF, CSV, Excel (.xlsx/.xls), PNG, JPG বা WEBP ফাইল আপলোড করা যাবে।',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'ফাইলটি খালি।' };
  }
  if (file.size > MAX_MARKSHEET_ATTACHMENT_BYTES) {
    return { ok: false, error: 'ফাইলের আকার সর্বোচ্চ ১.৫ MB হতে পারবে।' };
  }
  return { ok: true, safeName };
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
