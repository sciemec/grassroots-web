"use client";

// src/components/home/FestiveBanner.tsx
// Thin dismissable banner shown across all pages during an active seasonal campaign.
// Reads from useSeasonal() — no hardcoded dates.

import { useState } from "react";
import Link from "next/link";
import { useSeasonal } from "@/hooks/useSeasonal";

export default function FestiveBanner() {
  const { campaign, loaded } = useSeasonal();
  const [dismissed, setDismissed] = useState(false);

  if (!loaded || !campaign || dismissed) return null;

  const { theme } = campaign;

  return (
    <div
      className="relative z-40 flex items-center justify-between gap-2 px-4 py-2 text-white text-xs sm:text-sm"
      style={{
        background: `linear-gradient(90deg, #0f3d1a 0%, #1a5c2a 60%, ${theme.header_accent} 100%)`,
      }}
    >
      <span className="flex-1 text-center font-medium leading-snug">
        {theme.banner_text}{" "}
        <Link
          href={theme.banner_link}
          className="underline font-bold whitespace-nowrap"
        >
          {theme.banner_cta} &rarr;
        </Link>
      </span>
      <button
        onClick={() => setDismissed(true)}
        className="flex-shrink-0 text-white/60 hover:text-white text-lg leading-none px-1"
        aria-label="Dismiss banner"
      >
        &times;
      </button>
    </div>
  );
}
