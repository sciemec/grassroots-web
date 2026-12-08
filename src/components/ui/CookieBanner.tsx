'use client';

import { useCookieConsent } from '@/hooks/useCookieConsent';

/**
 * Minimal cookie consent banner.
 * - Hidden until localStorage resolves (no flash on returning visitors).
 * - Right padding avoids the THUTO circle (bottom-right corner).
 * - Accept = fires Meta Pixel; Essential only = Pixel never loads.
 */
export function CookieBanner() {
  const { consent, resolved, accept, decline } = useCookieConsent();

  if (!resolved || consent !== null) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed bottom-0 left-0 right-0 z-50 bg-gray-900 border-t border-gray-700
                 px-4 py-4 sm:px-6
                 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6
                 pr-20 sm:pr-28"
    >
      <p className="text-sm text-gray-300 flex-1">
        We use cookies and Meta Pixel to understand how people find GrassRoots Sports.
        No tracking data is collected until you accept.{' '}
        <a href="/privacy-policy" className="underline text-[#f0b429] hover:text-[#f0b429]/80">
          Privacy policy
        </a>
      </p>

      <div className="flex gap-2 shrink-0">
        <button
          onClick={decline}
          className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-600
                     text-gray-300 hover:bg-gray-800 transition-colors"
        >
          Essential only
        </button>
        <button
          onClick={accept}
          className="px-4 py-2 rounded-lg text-sm font-semibold
                     bg-[#f0b429] text-gray-900 hover:bg-[#f0b429]/90 transition-colors"
        >
          Accept all
        </button>
      </div>
    </div>
  );
}
