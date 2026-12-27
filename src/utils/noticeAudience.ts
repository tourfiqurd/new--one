export const NOTICE_AUDIENCE_OPTIONS = [
  { id: 'teacher', label: 'শিক্ষক' },
  { id: 'student', label: 'শিক্ষার্থী' },
  { id: 'guardian', label: 'অভিভাবক' },
  { id: 'staff', label: 'অধ্যক্ষ ও প্রশাসন' },
] as const;

export type NoticeAudienceLabel = (typeof NOTICE_AUDIENCE_OPTIONS)[number]['label'];

export const ALL_NOTICE_AUDIENCES: NoticeAudienceLabel[] = NOTICE_AUDIENCE_OPTIONS.map(
  (o) => o.label
);

interface NoticeAudienceLike {
  targetAudience?: string;
  targetAudiences?: string[];
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Extracts normalized audience labels from a notice record, supporting both the
 * new multi-select `targetAudiences` array and legacy comma-separated `targetAudience` text.
 */
export function resolveNoticeAudiences(notice: NoticeAudienceLike): string[] {
  if (Array.isArray(notice.targetAudiences) && notice.targetAudiences.length > 0) {
    return Array.from(
      new Set(notice.targetAudiences.map((a) => a.trim()).filter(Boolean))
    );
  }

  const legacy = (notice.targetAudience ?? '').trim();
  if (!legacy) return [];

  if (
    legacy === 'সকল' ||
    legacy.includes('সকল ব্যবহারকারী') ||
    legacy.includes('সকল প্রতিষ্ঠান')
  ) {
    return [...ALL_NOTICE_AUDIENCES];
  }

  const parts = legacy
    .split(/[,/·|]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const matched = new Set<string>();
  for (const part of parts) {
    const low = normalizeToken(part);
    if (low.includes('শিক্ষক')) matched.add('শিক্ষক');
    if (low.includes('শিক্ষার্থী') || low.includes('ছাত্র')) matched.add('শিক্ষার্থী');
    if (low.includes('অভিভাবক')) matched.add('অভিভাবক');
    if (
      low.includes('অধ্যক্ষ') ||
      low.includes('প্রশাসন') ||
      low.includes('সেক্রেটারি') ||
      low.includes('প্রধান') ||
      low.includes('কর্মকর্তা')
    ) {
      matched.add('অধ্যক্ষ ও প্রশাসন');
    }
  }

  if (matched.size > 0) return Array.from(matched);
  return parts;
}

/**
 * Formats selected audience categories for compact display and legacy field sync.
 */
export function formatNoticeAudiences(audiences: string[]): string {
  const unique = Array.from(new Set(audiences.map((a) => a.trim()).filter(Boolean)));
  if (unique.length === 0) return '';
  if (ALL_NOTICE_AUDIENCES.every((lbl) => unique.includes(lbl))) {
    return 'সকল ব্যবহারকারী (শিক্ষক, শিক্ষার্থী, অভিভাবক, অধ্যক্ষ ও প্রশাসন)';
  }
  return unique.join(', ');
}

/**
 * Returns true if the given viewer category should see this notice on their dashboard.
 * When `viewerCategory` is omitted/empty (e.g. managing all notices as Principal/SuperAdmin), returns true.
 */
export function matchesNoticeAudience(
  notice: NoticeAudienceLike,
  viewerCategory?: string
): boolean {
  const targetFilter = (viewerCategory ?? '').trim();
  if (!targetFilter) return true;

  // Prefer explicit multi-select array when present (strict matching)
  if (Array.isArray(notice.targetAudiences) && notice.targetAudiences.length > 0) {
    const normalizedFilter = normalizeToken(targetFilter);
    return notice.targetAudiences.some((entry) => {
      const n = normalizeToken(entry);
      if (n === normalizedFilter) return true;
      if (
        normalizedFilter.includes('অধ্যক্ষ') &&
        (n.includes('অধ্যক্ষ') || n.includes('প্রশাসন') || n.includes('সেক্রেটারি'))
      ) {
        return true;
      }
      return false;
    });
  }

  // Backward-compatible fallback for legacy free-text `targetAudience`
  const legacy = (notice.targetAudience ?? '').trim();
  if (!legacy) return false;
  if (
    legacy.includes('সকল') &&
    !legacy.includes('শুধু')
  ) {
    return true;
  }

  const normalizedFilter = normalizeToken(targetFilter);
  const resolved = resolveNoticeAudiences(notice);
  if (resolved.some((r) => normalizeToken(r) === normalizedFilter)) {
    return true;
  }
  return normalizeToken(legacy).includes(normalizedFilter);
}
