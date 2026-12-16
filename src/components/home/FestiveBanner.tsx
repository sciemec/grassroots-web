"use client";

// src/components/home/FestiveBanner.tsx
// Thin dismissable banner shown on all non-homepage pages during an active seasonal campaign.
// Not shown on "/" — HomeBannerStrip handles campaign display there.
// Rendered as position:fixed (top-16, just below the navbar) so it never pushes document
// flow. A same-height spacer sibling is rendered before the layout wrapper to push page
// content clear of the banner; both share the same dismissed state so they vanish together.

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSeasonal } from "@/hooks/useSeasonal";

export default function FestiveBanner() {
  const pathname = usePathname();
  const { campaign, loaded } = useSeasonal();
  const [dismissed, setDismissed] = useState(false);

  // Homepage uses HomeBannerStrip — skip here to avoid double banner + layout gap.
  if (pathname === "/" || !loaded || !campaign || dismissed) return null;

  const { theme } = campaign;

  return (
    <>
      {/* Document-flow spacer — same height as the fixed banner below.
          py-2 + text-xs line-height = 32 px mobile; sm:text-sm = 36 px sm+. */}
      <div className="h-8 sm:h-9" aria-hidden="true" />

      {/* Fixed banner — sits just below the h-16 navbar, z-40 < navbar z-50 */}
      <div
        className="fixed left-0 right-0 w-full z-40 flex items-center justify-between gap-2 px-4 py-2 text-white text-xs sm:text-sm"
        style={{
          top: "4rem",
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
    </>
  );
}
