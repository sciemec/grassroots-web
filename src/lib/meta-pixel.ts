// src/lib/meta-pixel.ts
// Browser-only Meta Pixel primitives.
// Server-side Conversions API is handled automatically by Meta's dataset connection.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '';

/** Stable event_id for Meta deduplication with the automatic CAPI mirror. */
export function generateEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/** Inject the Meta Pixel base code and call fbq('init'). Idempotent. */
export function initPixel(pixelId: string): void {
  if (typeof window === 'undefined' || !pixelId) return;
  const w = window as any;
  if (w.fbq) return; // already initialised

  const n: any = (w.fbq = function (...args: unknown[]) {
    n.callMethod ? n.callMethod(...args) : n.queue.push(args);
  });
  w._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];

  const t = document.createElement('script');
  t.async = true;
  t.src = 'https://connect.facebook.net/en_US/fbevents.js';
  const s = document.getElementsByTagName('script')[0];
  s.parentNode?.insertBefore(t, s);

  w.fbq('init', pixelId);
}

/** Fire a standard Meta catalogue event (e.g. 'PageView', 'CompleteRegistration'). */
export function trackEvent(
  eventName: string,
  params: Record<string, unknown> = {},
  eventId?: string,
): void {
  const fbq = (window as any).fbq;
  if (typeof window === 'undefined' || typeof fbq !== 'function') return;
  fbq('track', eventName, params, { eventID: eventId ?? generateEventId() });
}

/** Fire a custom event (e.g. 'StartCase', 'SupportNowOpened'). */
export function trackCustomEvent(
  eventName: string,
  params: Record<string, unknown> = {},
  eventId?: string,
): void {
  const fbq = (window as any).fbq;
  if (typeof window === 'undefined' || typeof fbq !== 'function') return;
  fbq('trackCustom', eventName, params, { eventID: eventId ?? generateEventId() });
}
