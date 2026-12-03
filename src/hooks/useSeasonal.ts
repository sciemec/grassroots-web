// src/hooks/useSeasonal.ts
// ─────────────────────────────────────────────────────────────────────────────
// Hook that returns the currently active seasonal campaign from GET /seasonal.
// Module-level cache ensures the network request fires only once per page load
// regardless of how many components call useSeasonal().
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";

export interface SeasonalTheme {
  banner_text: string;
  banner_link: string;
  banner_cta: string;
  header_accent: string;
  badge_label: string;
  challenge_title: string;
  challenge_text: string;
  thuto_greeting: string;
  whatsapp_greeting: string;
}

export interface SeasonalCampaign {
  name: string;
  slug: string;
  start_date: string;
  end_date: string;
  kitup_end?: string;
  kitup_page: string;
  theme: SeasonalTheme;
}

// undefined = not yet fetched | null = fetched, no active campaign
let _cache: SeasonalCampaign | null | undefined = undefined;
const _listeners: Array<(c: SeasonalCampaign | null) => void> = [];

function triggerFetch(): void {
  const base =
    process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
  fetch(`${base}/seasonal`)
    .then((r) => r.json())
    .then((j) => {
      _cache = (j?.data as SeasonalCampaign) ?? null;
    })
    .catch(() => {
      _cache = null;
    })
    .finally(() => {
      const resolved = _cache ?? null;
      _listeners.forEach((fn) => fn(resolved));
      _listeners.length = 0;
    });
}

export function useSeasonal() {
  const alreadyFetched = _cache !== undefined;

  const [campaign, setCampaign] = useState<SeasonalCampaign | null>(
    alreadyFetched ? (_cache ?? null) : null
  );
  const [loaded, setLoaded] = useState(alreadyFetched);

  useEffect(() => {
    if (_cache !== undefined) {
      setCampaign(_cache ?? null);
      setLoaded(true);
      return;
    }
    // Register listener — first caller fires the fetch
    _listeners.push((c) => {
      setCampaign(c);
      setLoaded(true);
    });
    if (_listeners.length === 1) triggerFetch();
  }, []);

  return {
    campaign,
    loaded,
    isActive: campaign !== null,
  };
}
