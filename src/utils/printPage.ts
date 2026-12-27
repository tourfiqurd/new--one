import { useEffect } from 'react';

export type PrintOrientation = 'landscape' | 'portrait';

const STYLE_TAG_ID = 'academia-dynamic-page-rule';
const stack: Array<{ id: number; css: string }> = [];
let nextId = 1;

/**
 * Generates an unnamed root @page CSS rule so Chrome, Edge, Firefox, and Safari
 * immediately switch Print Preview to exact A4 paper & orientation (overriding
 * OS defaults like Portrait Legal or Letter).
 */
export function buildPageRuleCss(orientation: PrintOrientation, marginMm = 5): string {
  const safeMargin = Math.max(0, Math.min(25, Number.isFinite(marginMm) ? marginMm : 5));
  return `@page { size: A4 ${orientation}; margin: ${safeMargin}mm; }`;
}

function syncStyleTag(): void {
  if (typeof document === 'undefined' || !document.head) return;
  const active = stack[stack.length - 1];
  let el = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
  if (!active) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_TAG_ID;
    el.setAttribute('type', 'text/css');
    document.head.appendChild(el);
  }
  el.textContent = active.css;
}

/**
 * Pushes an unnamed root @page rule onto the document stack and returns a cleanup
 * callback that restores the previous rule (safe for nested modals).
 */
export function applyPrintPageOrientation(
  orientation: PrintOrientation,
  marginMm = orientation === 'landscape' ? 5 : 7
): () => void {
  const entry = {
    id: nextId++,
    css: buildPageRuleCss(orientation, marginMm),
  };
  stack.push(entry);
  syncStyleTag();

  return () => {
    const idx = stack.findIndex((item) => item.id === entry.id);
    if (idx !== -1) {
      stack.splice(idx, 1);
      syncStyleTag();
    }
  };
}

/**
 * Ensures the exact A4 orientation rule is active in <head> right before invoking
 * window.print(), then restores the previous rule on afterprint (or safe fallback).
 */
export function triggerPrintWithOrientation(
  orientation: PrintOrientation,
  marginMm = orientation === 'landscape' ? 5 : 7
): void {
  if (typeof window === 'undefined') return;
  const restore = applyPrintPageOrientation(orientation, marginMm);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('afterprint', cleanup);
    restore();
  };
  window.addEventListener('afterprint', cleanup);
  try {
    window.print();
  } finally {
    // Fallback cleanup in case a browser does not emit afterprint reliably
    window.setTimeout(cleanup, 1500);
  }
}

/**
 * Keeps an unnamed @page rule active while a printable modal/view is mounted so
 * even Ctrl+P / Cmd+P prints in the exact intended A4 orientation.
 */
export function usePrintPageOrientation(
  active: boolean,
  orientation: PrintOrientation,
  marginMm = orientation === 'landscape' ? 5 : 7
): void {
  useEffect(() => {
    if (!active) return;
    return applyPrintPageOrientation(orientation, marginMm);
  }, [active, orientation, marginMm]);
}
