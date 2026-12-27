import { isValidImageUrl } from './bangladeshLocations';

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_DATA_URL_LENGTH = 300_000; // ~220KB base64 ceiling

/**
 * Allows either safe http/https URLs OR bounded, safe raster data URLs
 * produced by our client-side image compressor (png/jpeg/webp only).
 * Rejects SVG data URLs, javascript:, malformed URLs, and oversized blobs.
 */
export function isRenderableImageSrc(raw: string | undefined): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  if (isValidImageUrl(value)) return true;
  if (value.length <= MAX_DATA_URL_LENGTH && SAFE_DATA_IMAGE_RE.test(value)) {
    return true;
  }
  return false;
}

export function sanitizeOptionalPhotoSrc(raw: string | undefined): string | undefined {
  const value = (raw || '').trim();
  if (!value) return undefined;
  return isRenderableImageSrc(value) ? value : undefined;
}

/**
 * Reads an image File selected by the user, resizes it on a canvas, and returns
 * a compact JPEG data URL suitable for student photos in RTDB and print cards.
 */
export async function compressStudentPhotoFile(
  file: File,
  options?: { maxDim?: number; quality?: number }
): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('শুধুমাত্র JPG, PNG অথবা WEBP ছবি আপলোড করা যাবে।');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।');
  }

  const maxDim = options?.maxDim ?? 320;
  const quality = options?.quality ?? 0.78;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('ছবি পড়া যায়নি।'));
    };
    reader.onerror = () => reject(new Error('ছবি পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('অবৈধ ছবির ফাইল।'));
    el.src = dataUrl;
  });

  const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round((img.width || maxDim) * ratio));
  const targetH = Math.max(1, Math.round((img.height || maxDim) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ছবি প্রসেস করা যায়নি।');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const compressed = canvas.toDataURL('image/jpeg', quality);
  if (compressed.length > MAX_DATA_URL_LENGTH) {
    const smaller = canvas.toDataURL('image/jpeg', 0.58);
    if (smaller.length > MAX_DATA_URL_LENGTH) {
      throw new Error('ছবিটি অনেক বড়। দয়া করে ছোট আকারের ছবি নির্বাচন করুন।');
    }
    return smaller;
  }
  return compressed;
}
