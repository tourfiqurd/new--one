import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

export type PdfOrientation = 'portrait' | 'landscape';

export interface PdfPlacement {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

/**
 * Computes aspect-ratio-preserving placement centered inside an A4 (or custom) page
 * minus safe print margins so cards never stretch or clip.
 */
export function computePdfPlacement(
  imgWidthPx: number,
  imgHeightPx: number,
  pageWidthMm: number,
  pageHeightMm: number,
  marginMm: number
): PdfPlacement {
  const safeW = Math.max(10, pageWidthMm - marginMm * 2);
  const safeH = Math.max(10, pageHeightMm - marginMm * 2);
  const safeImgW = Math.max(1, imgWidthPx);
  const safeImgH = Math.max(1, imgHeightPx);

  const scale = Math.min(safeW / safeImgW, safeH / safeImgH);
  const widthMm = safeImgW * scale;
  const heightMm = safeImgH * scale;

  return {
    xMm: marginMm + (safeW - widthMm) / 2,
    yMm: marginMm + (safeH - heightMm) / 2,
    widthMm,
    heightMm,
  };
}

/**
 * Builds a clean, filesystem-safe PDF filename ending with ".pdf".
 */
export function sanitizePdfFilename(raw: string, fallback = 'document'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  const base = cleaned || fallback;
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function getPageDimensionsMm(
  orientation: PdfOrientation,
  format: 'a4' | [number, number]
): { widthMm: number; heightMm: number } {
  if (Array.isArray(format)) {
    const [a, b] = format;
    return orientation === 'landscape'
      ? { widthMm: Math.max(a, b), heightMm: Math.min(a, b) }
      : { widthMm: Math.min(a, b), heightMm: Math.max(a, b) };
  }
  // Standard ISO A4 dimensions in mm
  return orientation === 'landscape'
    ? { widthMm: 297, heightMm: 210 }
    : { widthMm: 210, heightMm: 297 };
}

function isCrossOriginExternalSrc(rawSrc: string): boolean {
  const src = rawSrc.trim();
  if (!src || src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/')) {
    return false;
  }
  try {
    const url = new URL(src, window.location.href);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== window.location.origin;
  } catch {
    return false;
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert blob to data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

async function fetchImageAsDataUrl(rawSrc: string, idToken: string | null): Promise<string | null> {
  const src = rawSrc.trim();
  if (!src) return null;
  if (src.startsWith('data:')) return src;

  // 1) For same-origin or blob URLs, fetch directly
  if (!isCrossOriginExternalSrc(src)) {
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) return null;
      return await blobToDataUrl(blob);
    } catch {
      return null;
    }
  }

  // 2) For cross-origin external URLs, prefer our authenticated SSRF-safe server proxy
  //    so logos, student photos, and watermarks NEVER vanish due to missing CORS headers.
  if (idToken) {
    try {
      const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(src)}`;
      const res = await fetch(proxyUrl, {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.type.startsWith('image/')) {
          return await blobToDataUrl(blob);
        }
      }
    } catch {
      // Fall through to direct CORS attempt
    }
  }

  // 3) Fallback direct CORS fetch (in case the remote CDN already sends Access-Control-Allow-Origin)
  try {
    const res = await fetch(src, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.type.startsWith('image/')) {
        return await blobToDataUrl(blob);
      }
    }
  } catch {
    return null;
  }

  return null;
}

async function waitForImgDecode(img: HTMLImageElement): Promise<void> {
  if (img.complete && img.naturalWidth > 0) {
    try {
      await img.decode();
    } catch {
      // already loaded or SVG
    }
    return;
  }
  await new Promise<void>((resolve) => {
    const done = () => resolve();
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
    setTimeout(done, 2500);
  });
}

interface RestorableImg {
  img: HTMLImageElement;
  prevSrc: string | null;
  prevCrossOrigin: string | null;
}

/**
 * Inlines every <img> inside `root` (including logos, student photos, and centered
 * watermarks) as base64 data URLs before html-to-image capture so canvas never taints
 * and images never disappear in exported PDFs. Returns a cleanup function restoring original DOM attributes.
 */
async function inlineElementImages(
  root: HTMLElement,
  cache: Map<string, string | null>,
  idToken: string | null
): Promise<() => void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  const restores: RestorableImg[] = [];

  await Promise.all(
    imgs.map(async (img) => {
      const rawSrc = img.getAttribute('src') || img.currentSrc || img.src || '';
      if (!rawSrc || rawSrc.startsWith('data:')) {
        await waitForImgDecode(img);
        return;
      }

      if (!cache.has(rawSrc)) {
        const dataUrl = await fetchImageAsDataUrl(rawSrc, idToken);
        cache.set(rawSrc, dataUrl);
      }

      const inlined = cache.get(rawSrc) ?? null;
      if (inlined) {
        restores.push({
          img,
          prevSrc: img.getAttribute('src'),
          prevCrossOrigin: img.getAttribute('crossorigin'),
        });
        img.removeAttribute('crossorigin');
        img.src = inlined;
        await waitForImgDecode(img);
      }
    })
  );

  return () => {
    for (const item of restores) {
      if (item.prevSrc === null) item.img.removeAttribute('src');
      else item.img.setAttribute('src', item.prevSrc);
      if (item.prevCrossOrigin === null) item.img.removeAttribute('crossorigin');
      else item.img.setAttribute('crossorigin', item.prevCrossOrigin);
    }
  };
}

async function captureElementAsPng(
  el: HTMLElement,
  imgCache: Map<string, string | null>,
  idToken: string | null,
  captureWidthPx?: number,
  captureMinHeightPx?: number,
  pixelRatio = 2
): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const prevWidth = el.style.width;
  const prevMinWidth = el.style.minWidth;
  const prevMaxWidth = el.style.maxWidth;
  const prevMinHeight = el.style.minHeight;
  const prevDisplay = el.style.display;
  const prevFlexDir = el.style.flexDirection;
  const prevBoxSizing = el.style.boxSizing;

  if (captureWidthPx && captureWidthPx > 0) {
    el.style.width = `${captureWidthPx}px`;
    el.style.minWidth = `${captureWidthPx}px`;
    el.style.maxWidth = 'none';
    el.style.boxSizing = 'border-box';
  }
  if (captureMinHeightPx && captureMinHeightPx > 0) {
    el.style.minHeight = `${captureMinHeightPx}px`;
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
  }

  const restoreImages = await inlineElementImages(el, imgCache, idToken);
  try {
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => setTimeout(resolve, 1500)),
        ]);
      } catch {
        // ignore font loading timeout
      }
    }
    // Allow browser layout/paint of newly inlined data URLs & locked A4 dimensions
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const width = Math.max(1, captureWidthPx || el.scrollWidth || el.offsetWidth || 800);
    const height = Math.max(1, el.scrollHeight || el.offsetHeight || captureMinHeightPx || 600);

    const commonOptions = {
      backgroundColor: '#FFFFFF',
      pixelRatio,
      width,
      height,
      cacheBust: false,
      skipAutoScale: true,
      style: {
        margin: '0',
        boxShadow: 'none',
      },
    };

    try {
      const dataUrl = await toPng(el, commonOptions);
      return { dataUrl, width, height };
    } catch {
      // Only skip images that could not be converted to data URLs (still broken CORS/404)
      const dataUrl = await toPng(el, {
        ...commonOptions,
        filter: (node) => {
          if (node instanceof HTMLImageElement) {
            const s = node.getAttribute('src') || '';
            if (isCrossOriginExternalSrc(s)) return false;
          }
          return true;
        },
      });
      return { dataUrl, width, height };
    }
  } finally {
    restoreImages();
    el.style.width = prevWidth;
    el.style.minWidth = prevMinWidth;
    el.style.maxWidth = prevMaxWidth;
    el.style.minHeight = prevMinHeight;
    el.style.display = prevDisplay;
    el.style.flexDirection = prevFlexDir;
    el.style.boxSizing = prevBoxSizing;
  }
}

export interface ExportElementsToPdfOptions {
  filename: string;
  orientation?: PdfOrientation;
  format?: 'a4' | [number, number];
  marginMm?: number;
  alignTop?: boolean;
  captureWidthPx?: number;
  captureMinHeightPx?: number;
  onProgress?: (current: number, total: number) => void;
}

/**
 * Exports one or multiple DOM elements into a single downloadable PDF file.
 * Forces light paper styling AND pre-inlines all external images (logos, student photos,
 * watermarks) via authenticated backend proxy so every PDF preserves crisp visuals.
 */
export async function exportElementsToPdf(
  elements: HTMLElement[],
  options: ExportElementsToPdfOptions
): Promise<void> {
  if (!elements.length) {
    throw new Error('ডাউনলোডের জন্য কোনো পৃষ্ঠা পাওয়া যায়নি।');
  }

  const orientation = options.orientation ?? 'portrait';
  const format = options.format ?? 'a4';
  const marginMm = options.marginMm ?? (Array.isArray(format) ? 2 : 7);
  const filename = sanitizePdfFilename(options.filename);
  const { widthMm: pageW, heightMm: pageH } = getPageDimensionsMm(orientation, format);

  const htmlEl = document.documentElement;
  const wasDark = htmlEl.classList.contains('dark');
  const hadCaptureClass = htmlEl.classList.contains('pdf-capture-active');
  const idToken = await import('../lib/firebase')
    .then(({ auth }) =>
      auth.currentUser ? auth.currentUser.getIdToken().catch(() => null) : null
    )
    .catch(() => null);
  const imgCache = new Map<string, string | null>();
  const pixelRatio = elements.length === 1 ? 2.5 : 2;

  // Temporarily force light paper styling & landscape PDF grid rules during capture
  if (wasDark) {
    htmlEl.classList.remove('dark');
  }
  htmlEl.classList.add('pdf-capture-active');

  try {
    // Wait two frames so CSS light-paper & landscape capture styles settle before rasterizing
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format,
      compress: true,
    });

    for (let i = 0; i < elements.length; i += 1) {
      const el = elements[i];
      options.onProgress?.(i + 1, elements.length);

      const { dataUrl, width, height } = await captureElementAsPng(
        el,
        imgCache,
        idToken,
        options.captureWidthPx,
        options.captureMinHeightPx,
        pixelRatio
      );
      const placement = computePdfPlacement(width, height, pageW, pageH, marginMm);
      const yMm = options.alignTop ? marginMm : placement.yMm;

      if (i > 0) {
        pdf.addPage(format, orientation);
      }

      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, pageW, pageH, 'F');
      pdf.addImage(dataUrl, 'PNG', placement.xMm, yMm, placement.widthMm, placement.heightMm, undefined, 'FAST');
    }

    pdf.save(filename);
  } finally {
    if (!hadCaptureClass) {
      htmlEl.classList.remove('pdf-capture-active');
    }
    if (wasDark) {
      htmlEl.classList.add('dark');
    }
  }
}

/**
 * Convenience wrapper for exporting a single DOM element to a crisp PDF file.
 */
export async function exportSingleElementToPdf(
  element: HTMLElement,
  options: ExportElementsToPdfOptions
): Promise<void> {
  return exportElementsToPdf([element], options);
}
