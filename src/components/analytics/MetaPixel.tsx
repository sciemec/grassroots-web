'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { META_PIXEL_ID, initPixel, trackEvent } from '@/lib/meta-pixel';
import { useCookieConsent } from '@/hooks/useCookieConsent';

/**
 * Loads the Meta Pixel after cookie consent is granted.
 * Fires PageView on every Next.js route change.
 * No-op when NEXT_PUBLIC_META_PIXEL_ID is not set.
 */
export function MetaPixel() {
  const { consent } = useCookieConsent();
  const pathname = usePathname();
  const initialized = useRef(false);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (consent !== 'all' || !META_PIXEL_ID) return;

    if (!initialized.current) {
      initPixel(META_PIXEL_ID);
      initialized.current = true;
    }

    if (lastPath.current !== pathname) {
      trackEvent('PageView');
      lastPath.current = pathname;
    }
  }, [consent, pathname]);

  return null;
}
