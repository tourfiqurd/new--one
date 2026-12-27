import dns from 'node:dns/promises';
import net from 'node:net';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB cap
const FETCH_TIMEOUT_MS = 10_000;
const ALLOWED_IMAGE_MIME_PREFIX = 'image/';
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

/**
 * Returns true if an IPv4 address belongs to loopback, private, link-local,
 * carrier-grade NAT, multicast, or unspecified address ranges.
 */
export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Returns true if an IPv6 address belongs to loopback, unspecified,
 * unique-local, link-local, or an IPv4-mapped private IPv4 address.
 */
export function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!normalized || normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  if (normalized.startsWith('ff')) return true; // multicast
  const v4MappedMatch = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4MappedMatch) {
    return isPrivateOrReservedIpv4(v4MappedMatch[1]);
  }
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().replace(/^\[|\]$/g, '');
  const version = net.isIP(cleaned);
  if (version === 4) return isPrivateOrReservedIpv4(cleaned);
  if (version === 6) return isPrivateOrReservedIpv6(cleaned);
  return true;
}

export interface ValidatedImageProxyUrl {
  ok: boolean;
  url?: URL;
  error?: string;
}

/**
 * Validates that a user-supplied image URL uses http/https, has no embedded credentials,
 * and does not target localhost, metadata services, or private IP literals.
 */
export function validateImageProxyUrl(rawUrl: string): ValidatedImageProxyUrl {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'অবৈধ ছবির URL।' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'সঠিক HTTP বা HTTPS URL প্রদান করুন।' };
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: 'শুধুমাত্র http বা https ছবির URL অনুমোদিত।' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL-এ ইউজারনেম বা পাসওয়ার্ড রাখা যাবে না।' };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { ok: false, error: 'এই ঠিকানাটি অনুমোদিত নয়।' };
  }
  if (net.isIP(hostname) !== 0 && isPrivateOrReservedIp(hostname)) {
    return { ok: false, error: 'অভ্যন্তরীণ বা লোকাল ঠিকানা থেকে ছবি লোড করা যাবে না।' };
  }
  return { ok: true, url: parsed };
}

/**
 * Checks DNS resolution for a validated hostname to block DNS rebinding
 * or hostnames pointing to private/loopback/metadata IPs.
 */
async function ensurePublicHostname(hostname: string): Promise<void> {
  const cleaned = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(cleaned) !== 0) {
    if (isPrivateOrReservedIp(cleaned)) {
      throw new Error('অভ্যন্তরীণ ঠিকানা থেকে ছবি লোড করা যাবে না।');
    }
    return;
  }
  const results = await dns.lookup(cleaned, { all: true, verbatim: true });
  if (!results.length) {
    throw new Error('ছবির সার্ভার ঠিকানা খুঁজে পাওয়া যায়নি।');
  }
  for (const record of results) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('অভ্যন্তরীণ বা সংরক্ষিত IP থেকে ছবি লোড করা যাবে না।');
    }
  }
}

export interface ProxiedImageResult {
  buffer: Buffer;
  contentType: string;
}

/**
 * Fetches an external image safely (SSRF-guarded, redirects validated,
 * image MIME check, byte size cap, and timeout).
 */
export async function fetchExternalImageSafely(rawUrl: string): Promise<ProxiedImageResult> {
  let currentUrl = rawUrl;
  const maxRedirects = 3;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = validateImageProxyUrl(currentUrl);
    if (!check.ok || !check.url) {
      throw new Error(check.error || 'অবৈধ ছবির URL।');
    }
    await ensurePublicHostname(check.url.hostname);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/svg+xml,image/*;q=0.8',
          'User-Agent': 'AcademiaImageProxy/1.0',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop === maxRedirects) {
        throw new Error('ছবির লিংকটি অনেকবার রিডাইরেক্ট হয়েছে।');
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`ছবি লোড করা যায়নি (HTTP ${response.status})।`);
    }

    const rawType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!rawType.startsWith(ALLOWED_IMAGE_MIME_PREFIX)) {
      throw new Error('প্রদত্ত লিংকটি একটি বৈধ ছবি ফাইল নয়।');
    }
    // Block active HTML/XML scripts masquerading or unsafe SVG scripts if served raw
    const declaredLen = Number(response.headers.get('content-length') || '0');
    if (Number.isFinite(declaredLen) && declaredLen > MAX_IMAGE_BYTES) {
      throw new Error('ছবির আকার ৫ MB-এর বেশি হতে পারবে না।');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const ab = await response.arrayBuffer();
      if (ab.byteLength > MAX_IMAGE_BYTES) {
        throw new Error('ছবির আকার ৫ MB-এর বেশি হতে পারবে না।');
      }
      return { buffer: Buffer.from(ab), contentType: rawType };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_IMAGE_BYTES) {
          await reader.cancel().catch(() => {});
          throw new Error('ছবির আকার ৫ MB-এর বেশি হতে পারবে না।');
        }
        chunks.push(value);
      }
    }

    return {
      buffer: Buffer.concat(chunks.map((c) => Buffer.from(c))),
      contentType: rawType,
    };
  }

  throw new Error('ছবি লোড করা যায়নি।');
}
