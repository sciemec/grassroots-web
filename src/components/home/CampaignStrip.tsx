"use client";
// src/components/home/CampaignStrip.tsx
// Landing page preview of live sponsorship cases — 3 cards + "See all" link.

import { useState, useEffect } from "react";
import Link from "next/link";
import { Heart, ChevronRight } from "lucide-react";
import { useSeasonal } from "@/hooks/useSeasonal";
import { CaseCard, SponsorshipCase } from "@/components/sponsorship/CaseCard";

const GRS_GREEN = "#1a5c2a";
const GOLD      = "#c8962a";

export default function CampaignStrip() {
  const [cases, setCases]   = useState<SponsorshipCase[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { campaign: seasonal } = useSeasonal();

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
    fetch(`${base}/sponsorships?page=1&per_page=3`)
      .then((r) => r.json())
      .then((d) => {
        const _r = d?.data?.data ?? d?.data;
        setCases(Array.isArray(_r) ? _r.slice(0, 3) : []);
      })
      .catch(() => {/* silent — section just won't render */})
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded || cases.length === 0) return null;

  return (
    <section className="py-14 px-6" style={{ background: "#f4f2ee" }}>
      <div className="max-w-5xl mx-auto">

        {/* Kit Up / festive campaign banner — driven by useSeasonal(), no hardcoded dates */}
        {seasonal && (
          <Link
            href={seasonal.kitup_page}
            className="block mb-8 rounded-2xl overflow-hidden hover:shadow-md transition-shadow"
          >
            <div
              className="flex items-center justify-between gap-4 px-5 py-4 text-white"
              style={{ background: `linear-gradient(90deg, #0f3d1a 0%, #1a5c2a 70%, ${seasonal.theme.header_accent} 100%)` }}
            >
              <div>
                <div className="text-[11px] font-black uppercase tracking-widest mb-0.5" style={{ color: seasonal.theme.header_accent }}>
                  {seasonal.name}
                </div>
                <div className="font-bold text-base">{seasonal.theme.banner_text}</div>
                <div className="text-xs text-white/70 mt-0.5">{seasonal.theme.banner_cta} &rarr;</div>
              </div>
              <div className="flex-shrink-0 text-3xl" aria-hidden>&#9917;</div>
            </div>
          </Link>
        )}

        {/* Header row */}
        <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Heart size={18} fill={GOLD} color={GOLD} />
              <span className="text-xs font-black uppercase tracking-widest" style={{ color: GOLD }}>
                Athlete Sponsorships
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">Support our athletes</h2>
            <p className="text-sm text-gray-500 mt-1">Every introduction connects an athlete with a real sponsor.</p>
          </div>
          <Link
            href="/sponsorships"
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider transition-colors hover:brightness-110"
            style={{ background: GRS_GREEN, color: "#fff" }}
          >
            See all cases <ChevronRight size={13} />
          </Link>
        </div>

        {/* Case cards — same component as /sponsorships */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cases.map((c) => (
            <CaseCard
              key={c.id}
              c={c}
              currentUserId={undefined}
              activeCaseIds={new Set()}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
