"use client";

// src/components/home/HomeBannerStrip.tsx
// During an active seasonal campaign, replaces LiveActivityWire with a festive
// countdown strip linking to /kitup. Outside the season, renders LiveActivityWire.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSeasonal } from "@/hooks/useSeasonal";
import LiveActivityWire from "./LiveActivityWire";

function useDaysLeft(endDate: string): number | null {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    const calc = () => {
      const diff = new Date(endDate).getTime() - Date.now();
      setDays(diff > 0 ? Math.ceil(diff / 86_400_000) : 0);
    };
    calc();
    const id = setInterval(calc, 60_000);
    return () => clearInterval(id);
  }, [endDate]);
  return days;
}

export default function HomeBannerStrip() {
  const { campaign, loaded, isActive } = useSeasonal();
  const endDate = campaign?.kitup_end ?? campaign?.end_date ?? "2027-01-10";
  const days = useDaysLeft(endDate);

  // Before load resolves, show a same-colour stub so the page background never peeks through.
  if (!loaded) return (
    <div
      className="border-b border-[#c8962a]/30 py-2.5 px-4"
      style={{ background: "linear-gradient(90deg, #0f3d1a 0%, #1a5c2a 60%, #0f3d1a 100%)" }}
    />
  );

  if (!isActive) return <LiveActivityWire />;

  return (
    <div
      className="border-b border-[#c8962a]/30 py-2.5 px-4"
      style={{ background: "linear-gradient(90deg, #0f3d1a 0%, #1a5c2a 60%, #0f3d1a 100%)" }}
    >
      <div className="max-w-6xl mx-auto flex items-center justify-center gap-2 flex-wrap">
        <span className="text-base leading-none" aria-hidden>🎁</span>
        <span className="text-xs font-bold text-white">
          Kit Up for 2027 — give a young player their season
        </span>
        {days !== null && days > 0 && (
          <span className="text-[10px] font-black text-[#f5d78e] bg-black/20 rounded-full px-2 py-0.5">
            {days} day{days !== 1 ? "s" : ""} left
          </span>
        )}
        <Link
          href="/kitup"
          className="text-[10px] font-black uppercase tracking-wider text-[#c8962a] border border-[#c8962a]/50 rounded-full px-3 py-0.5 hover:bg-[#c8962a]/10 transition-colors whitespace-nowrap"
        >
          Support now →
        </Link>
      </div>
    </div>
  );
}
