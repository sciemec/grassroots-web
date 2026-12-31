"use client";

// src/components/home/HeroSeasonalCta.tsx
// Drop-in for the hero's green CTA button.
// Active season: "KIT UP FOR 2027" -> /kitup
// Off-season: "Support an Athlete" -> /sponsorships

import Link from "next/link";
import { Handshake } from "lucide-react";
import { useSeasonal } from "@/hooks/useSeasonal";

export default function HeroSeasonalCta() {
  const { isActive } = useSeasonal();

  if (isActive) {
    return (
      <Link
        href="/kitup"
        className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider transition-colors hover:brightness-110"
        style={{ background: "#1a5c2a", color: "#ffffff" }}
      >
        Kit Up for 2027 🎁
      </Link>
    );
  }

  return (
    <Link
      href="/sponsorships"
      className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider transition-colors hover:brightness-110"
      style={{ background: "#1a5c2a", color: "#ffffff" }}
    >
      Support an Athlete <Handshake size={14} />
    </Link>
  );
}
