'use client';

import { useState, useEffect, useCallback } from 'react';

export type ConsentValue = 'all' | 'essential' | null;

const CONSENT_KEY = 'grs_cookie_consent';
export const CONSENT_EVENT = 'grs:cookie-consent';

function readConsent(): ConsentValue {
  try {
    return localStorage.getItem(CONSENT_KEY) as ConsentValue | null;
  } catch {
    return null;
  }
}

function writeConsent(value: ConsentValue): void {
  try {
    if (value === null) {
      localStorage.removeItem(CONSENT_KEY);
    } else {
      localStorage.setItem(CONSENT_KEY, value);
    }
  } catch {
    // localStorage blocked (private browsing, storage full, etc.) — silent
  }
}

export function useCookieConsent() {
  const [consent, setConsent] = useState<ConsentValue>(null);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    setConsent(readConsent());
    setResolved(true);

    const handler = (e: Event) => {
      setConsent((e as CustomEvent<ConsentValue>).detail);
    };
    window.addEventListener(CONSENT_EVENT, handler);
    return () => window.removeEventListener(CONSENT_EVENT, handler);
  }, []);

  const accept = useCallback(() => {
    writeConsent('all');
    setConsent('all');
    window.dispatchEvent(new CustomEvent<ConsentValue>(CONSENT_EVENT, { detail: 'all' }));
  }, []);

  const decline = useCallback(() => {
    writeConsent('essential');
    setConsent('essential');
    window.dispatchEvent(new CustomEvent<ConsentValue>(CONSENT_EVENT, { detail: 'essential' }));
  }, []);

  return { consent, resolved, accept, decline };
}
