/**
 * Official administrative divisions (8) and districts (64) of Bangladesh.
 * Districts are strictly grouped under their parent division.
 */
export const BANGLADESH_DIVISIONS = [
  'ঢাকা',
  'চট্টগ্রাম',
  'রাজশাহী',
  'খুলনা',
  'বরিশাল',
  'সিলেট',
  'রংপুর',
  'ময়মনসিংহ',
] as const;

export type BangladeshDivision = (typeof BANGLADESH_DIVISIONS)[number];

export const BANGLADESH_DISTRICTS_BY_DIVISION: Record<BangladeshDivision, readonly string[]> = {
  ঢাকা: [
    'ঢাকা',
    'ফরিদপুর',
    'গাজীপুর',
    'গোপালগঞ্জ',
    'কিশোরগঞ্জ',
    'মাদারীপুর',
    'মানিকগঞ্জ',
    'মুন্সীগঞ্জ',
    'নারায়ণগঞ্জ',
    'নরসিংদী',
    'রাজবাড়ী',
    'শরীয়তপুর',
    'টাঙ্গাইল',
  ],
  চট্টগ্রাম: [
    'বান্দরবান',
    'ব্রাহ্মণবাড়িয়া',
    'চাঁদপুর',
    'চট্টগ্রাম',
    'কুমিল্লা',
    'কক্সবাজার',
    'ফেনী',
    'খাগড়াছড়ি',
    'লক্ষ্মীপুর',
    'নোয়াখালী',
    'রাঙ্গামাটি',
  ],
  রাজশাহী: [
    'বগুড়া',
    'চাঁপাইনবাবগঞ্জ',
    'জয়পুরহাট',
    'নওগাঁ',
    'নাটোর',
    'পাবনা',
    'রাজশাহী',
    'সিরাজগঞ্জ',
  ],
  খুলনা: [
    'বাগেরহাট',
    'চুয়াডাঙ্গা',
    'যশোর',
    'ঝিনাইদহ',
    'খুলনা',
    'কুষ্টিয়া',
    'মাগুরা',
    'মেহেরপুর',
    'নড়াইল',
    'সাতক্ষীরা',
  ],
  বরিশাল: [
    'বরগুনা',
    'বরিশাল',
    'ভোলা',
    'ঝালকাঠি',
    'পটুয়াখালী',
    'পিরোজপুর',
  ],
  সিলেট: [
    'হবিগঞ্জ',
    'মৌলভীবাজার',
    'সুনামগঞ্জ',
    'সিলেট',
  ],
  রংপুর: [
    'দিনাজপুর',
    'গাইবান্ধা',
    'কুড়িগ্রাম',
    'লালমনিরহাট',
    'নীলফামারী',
    'পঞ্চগড়',
    'রংপুর',
    'ঠাকুরগাঁও',
  ],
  ময়মনসিংহ: [
    'জামালপুর',
    'ময়মনসিংহ',
    'নেত্রকোনা',
    'শেরপুর',
  ],
};

export function isValidDivision(division: string): division is BangladeshDivision {
  return (BANGLADESH_DIVISIONS as readonly string[]).includes(division);
}

export function getDistrictsForDivision(division: string): readonly string[] {
  if (!isValidDivision(division)) return [];
  return BANGLADESH_DISTRICTS_BY_DIVISION[division];
}

export function isDistrictInDivision(division: string, district: string): boolean {
  return getDistrictsForDivision(division).includes(district);
}

export function composeBangladeshAddress(parts: {
  location?: string;
  upazila?: string;
  district?: string;
  division?: string;
}): string {
  const tokens = [
    parts.location?.trim(),
    parts.upazila?.trim() ? `উপজেলা: ${parts.upazila.trim()}` : '',
    parts.district?.trim() ? `জেলা: ${parts.district.trim()}` : '',
    parts.division?.trim() ? `বিভাগ: ${parts.division.trim()}` : '',
  ].filter(Boolean);
  return tokens.join(', ');
}

/**
 * Validates that an external image URL uses http:// or https:// safely.
 * Rejects javascript:, data:, vbscript:, or malformed URLs.
 */
export function isValidImageUrl(raw: string | undefined): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeOptionalImageUrl(raw: string | undefined): string | undefined {
  const value = (raw || '').trim();
  if (!value) return undefined;
  return isValidImageUrl(value) ? value : undefined;
}
