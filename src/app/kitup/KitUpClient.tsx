"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { PublicNavbar } from "@/components/layout/public-navbar";
import TrustBadge, { TrustLevel } from "@/components/sponsorship/TrustBadge";
import { useSeasonal } from "@/hooks/useSeasonal";

const BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

const CATEGORY_LABELS: Record<string, string> = {
  kit: "Kit",
  training: "Training",
  travel: "Travel",
  scholarship: "Scholarship",
  trial_fee: "Trial Fee",
  other: "Other",
};

const CATEGORIES = ["all", "kit", "training", "travel", "scholarship", "trial_fee"];

interface KitUpStats {
  live_cases: number;
  supporters_connected: number;
  verified_support_cents: number;
  items_covered: number;
}

interface CaseSummary {
  id: string;
  public_code?: string;
  title: string;
  sport: string;
  category: string;
  status?: string;
  story_short: string | null;
  cover_image_url: string | null;
  trust_level?: string | null;
  province: string | null;
  age_group: string | null;
  beneficiary_type?: string | null;
  min_reward_cents?: number | null;
  is_featured_kitup?: boolean;
}

function useCountdown(endDate: string): number | null {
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

export default function KitUpClient() {
  const { campaign, loaded, isActive } = useSeasonal();
  const [stats, setStats] = useState<KitUpStats | null>(null);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [casesLoaded, setCasesLoaded] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "individual" | "team">("all");
  const [copied, setCopied] = useState(false);
  const browseRef = useRef<HTMLDivElement>(null);
  const trackedRef = useRef(false);
  const days = useCountdown(campaign?.kitup_end ?? campaign?.end_date ?? "2027-01-10");

  // Track visit once per page load
  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    fetch(`${BASE}/kitup/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "visit" }),
    }).catch(() => {});
  }, []);

  // Fetch live stats
  useEffect(() => {
    fetch(`${BASE}/kitup/stats`)
      .then((r) => r.json())
      .then((j) => { if (j.data) setStats(j.data); })
      .catch(() => {});
  }, []);

  // Fetch live + building cases — featured_kitup sorted first, live before building by the API
  useEffect(() => {
    fetch(`${BASE}/sponsorships?per_page=50`)
      .then((r) => r.json())
      .then((j) => {
        const _r = j?.data?.data ?? j?.data;
        setCases(Array.isArray(_r) ? _r : []);
        setCasesLoaded(true);
      })
      .catch(() => setCasesLoaded(true));
  }, []);

  const hasFilters = categoryFilter !== "all" || typeFilter !== "all";

  // Client-side filter: type + category; featured_kitup always first
  const filtered = cases
    .filter((c) => {
      if (categoryFilter !== "all" && c.category !== categoryFilter) return false;
      if (typeFilter === "individual" && c.beneficiary_type !== "individual") return false;
      if (typeFilter === "team" && c.beneficiary_type !== "team") return false;
      return true;
    })
    .sort((a, b) => {
      // live before building
      const statusScore = (s?: string) => s === "live" ? 1 : 0;
      const statusDiff = statusScore(b.status) - statusScore(a.status);
      if (statusDiff !== 0) return statusDiff;
      // within same status: featured first
      return (b.is_featured_kitup ? 1 : 0) - (a.is_featured_kitup ? 1 : 0);
    });

  const shareUrl =
    typeof window !== "undefined"
      ? window.location.href
      : "https://grassrootssports.live/kitup";

  const shareWhatsApp = () => {
    const text = campaign
      ? `${campaign.theme.banner_text} ${shareUrl}`
      : `Kit Up for 2027 — support a Zimbabwean player this season. ${shareUrl}`;
    fetch(`${BASE}/kitup/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "share", channel: "whatsapp" }),
    }).catch(() => {});
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // fallback: ignore
    }
    fetch(`${BASE}/kitup/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "share", channel: "copy" }),
    }).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (!loaded) {
    return (
      <>
        <PublicNavbar />
        <div className="min-h-screen bg-[#f4f2ee] flex items-center justify-center">
          <div className="animate-pulse text-sm text-gray-400">Loading…</div>
        </div>
      </>
    );
  }

  // ── Campaign not active ───────────────────────────────────────────────────────
  if (!isActive) {
    return (
      <>
        <PublicNavbar />
        <div className="min-h-screen bg-[#0f3d1a] flex flex-col items-center justify-center px-4 text-center">
          <div className="text-5xl mb-4">🏆</div>
          <h1 className="text-2xl font-bold text-white mb-2">Kit Up for 2027</h1>
          <p className="text-white/70 mb-6 max-w-xs">
            The festive campaign runs from late November through January. Check back soon.
          </p>
          <Link
            href="/sponsorships"
            className="bg-[#c8962a] text-white font-semibold px-6 py-3 rounded-xl text-sm"
          >
            Browse all athletes
          </Link>
        </div>
      </>
    );
  }

  // ── Active campaign ───────────────────────────────────────────────────────────
  return (
    <>
      <PublicNavbar />

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <section
        style={{
          background:
            "linear-gradient(135deg, #0a2a10 0%, #1a5c2a 60%, #0f3d1a 100%)",
        }}
        className="relative overflow-hidden px-4 pt-16 pb-14 text-center"
      >
        {/* Decorative sport emojis */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-10 pointer-events-none select-none text-5xl leading-none overflow-hidden"
        >
          {["⚽", "🏉", "🏀", "🎾", "🏏", "🏃", "🌟", "🎁", "⚡", "🏆"].map(
            (e, i) => (
              <span
                key={i}
                className="absolute"
                style={{
                  top: `${10 + (i * 9) % 80}%`,
                  left: `${5 + (i * 11) % 90}%`,
                }}
              >
                {e}
              </span>
            )
          )}
        </div>

        <div className="relative max-w-2xl mx-auto">
          {days !== null && days > 0 && (
            <div className="inline-flex items-center gap-1.5 bg-[#c8962a]/20 border border-[#c8962a]/40 text-[#f5d78e] rounded-full px-3 py-1 text-xs font-semibold mb-4">
              {days} day{days !== 1 ? "s" : ""} left
            </div>
          )}
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white leading-tight mb-3">
            Kit Up for 2027
          </h1>
          <p className="text-white/80 text-base sm:text-lg max-w-lg mx-auto mb-7">
            Give a young Zimbabwean player their season.
            <br className="hidden sm:block" />
            Direct support — no middleman.
          </p>
          <button
            onClick={() =>
              browseRef.current?.scrollIntoView({ behavior: "smooth" })
            }
            className="bg-[#c8962a] hover:bg-[#b07a1c] text-white font-bold px-8 py-3.5 rounded-xl text-sm transition-colors shadow-lg"
          >
            Browse athletes
          </button>
        </div>
      </section>

      {/* ── Stats strip ─────────────────────────────────────────────────────── */}
      {stats && (() => {
        const statItems = [
          { label: "Live athletes",        raw: stats.live_cases,             display: stats.live_cases.toString() },
          { label: "Supporters connected", raw: stats.supporters_connected,   display: stats.supporters_connected.toString() },
          { label: "Verified support",     raw: stats.verified_support_cents, display: `$${(stats.verified_support_cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}` },
          { label: "Items covered",        raw: stats.items_covered,          display: stats.items_covered.toString() },
        ].filter((s) => s.raw > 0);
        if (statItems.length === 0) return null;
        return (
          <section className="bg-[#0f3d1a] px-4 py-6">
            <div className="max-w-2xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-3">
              {statItems.map(({ label, display }) => (
                <div key={label} className="bg-white/10 rounded-xl px-3 py-3 text-center">
                  <div className="text-xl font-extrabold text-[#c8962a]">{display}</div>
                  <div className="text-xs text-white/70 mt-0.5 leading-tight">{label}</div>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* ── How it works ────────────────────────────────────────────────────── */}
      <section className="bg-white px-4 py-10 border-b border-gray-100">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-lg font-bold text-[#1a5c2a] mb-6 text-center">
            How it works
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                step: "1",
                emoji: "🔍",
                title: "Browse",
                body: "Find an athlete whose story moves you.",
              },
              {
                step: "2",
                emoji: "🤝",
                title: "Connect",
                body: "Ask to connect directly with the player or coach.",
              },
              {
                step: "3",
                emoji: "🎁",
                title: "Give",
                body: "Support with kit, training fees, travel or a scholarship.",
              },
            ].map(({ step, emoji, title, body }) => (
              <div
                key={step}
                className="bg-[#f4f2ee] rounded-2xl px-4 py-5 text-center"
              >
                <div className="text-3xl mb-2">{emoji}</div>
                <div className="text-xs font-bold text-[#c8962a] uppercase tracking-wider mb-1">
                  Step {step}
                </div>
                <div className="font-bold text-gray-900 mb-1">{title}</div>
                <div className="text-sm text-gray-500 leading-relaxed">
                  {body}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Filter + case grid ───────────────────────────────────────────────── */}
      <section ref={browseRef} className="bg-[#f4f2ee] px-4 py-10">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-lg font-bold text-gray-900 mb-5">
            Athletes seeking support
          </h2>

          {/* Filter bar */}
          <div className="flex flex-wrap gap-2 mb-5">
            {(["all", "individual", "team"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
                  typeFilter === t
                    ? "bg-[#1a5c2a] border-[#1a5c2a] text-white"
                    : "bg-white border-gray-200 text-gray-600 hover:border-[#1a5c2a]/40"
                }`}
              >
                {t === "all" ? "All" : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
            <div className="w-px bg-gray-200 self-stretch mx-0.5" />
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
                  categoryFilter === cat
                    ? "bg-[#c8962a] border-[#c8962a] text-white"
                    : "bg-white border-gray-200 text-gray-600 hover:border-[#c8962a]/40"
                }`}
              >
                {cat === "all" ? "All needs" : (CATEGORY_LABELS[cat] ?? cat)}
              </button>
            ))}
          </div>

          {/* Case grid */}
          {!casesLoaded ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-48 bg-white rounded-2xl animate-pulse"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            hasFilters ? (
              <div className="text-center py-16">
                <div className="text-4xl mb-3">🏃</div>
                <p className="text-gray-500 text-sm">
                  No athletes match this filter right now.
                </p>
                <button
                  onClick={() => {
                    setCategoryFilter("all");
                    setTypeFilter("all");
                  }}
                  className="mt-3 text-xs text-[#1a5c2a] hover:underline"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="text-center py-16">
                <div className="text-4xl mb-3">🎁</div>
                <p className="font-semibold text-gray-800 mb-1">
                  First athletes going live soon
                </p>
                <p className="text-gray-500 text-sm mb-5">
                  Know a player who needs kit or support this season?
                </p>
                <a
                  href="/sponsorships/new"
                  className="inline-block bg-[#c8962a] hover:bg-[#b07a1c] text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors"
                >
                  Submit a Case
                </a>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filtered.map((c) => (
                <Link
                  key={c.id}
                  href={`/sponsorships/${c.public_code ?? c.id}`}
                  className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden hover:shadow-md hover:border-[#1a5c2a]/30 transition-all group"
                >
                  {/* Cover image */}
                  <div className="relative h-36 bg-gray-100">
                    {c.cover_image_url ? (
                      <Image
                        src={c.cover_image_url}
                        alt={c.title}
                        fill
                        sizes="(max-width: 640px) 100vw, 50vw"
                        className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-4xl bg-gradient-to-br from-[#1a5c2a]/10 to-[#c8962a]/10">
                        ⚽
                      </div>
                    )}
                    {c.is_featured_kitup && (
                      <div className="absolute top-2 left-2 bg-[#c8962a] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Featured
                      </div>
                    )}
                    {c.status === "building" && (
                      <div className="absolute top-2 right-2 bg-yellow-400 text-yellow-900 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Building
                      </div>
                    )}
                    <div className="absolute bottom-2 right-2">
                      <TrustBadge level={c.trust_level as TrustLevel} />
                    </div>
                  </div>
                  {/* Body */}
                  <div className="px-3.5 py-3">
                    <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#c8962a]">
                        {CATEGORY_LABELS[c.category] ?? c.category}
                      </span>
                      {c.province && (
                        <>
                          <span className="text-gray-200">·</span>
                          <span className="text-[10px] text-gray-400">
                            {c.province}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-gray-900 leading-snug line-clamp-2 mb-1">
                      {c.title}
                    </h3>
                    {c.story_short && (
                      <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed mb-2">
                        {c.story_short}
                      </p>
                    )}
                    {c.min_reward_cents != null && c.min_reward_cents > 0 && (
                      <div className="text-xs font-semibold text-[#1a5c2a]">
                        From ${(c.min_reward_cents / 100).toFixed(0)}
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}

          {casesLoaded && filtered.length > 0 && (
            <div className="mt-6 text-center">
              <Link
                href="/sponsorships"
                className="text-sm text-[#1a5c2a] hover:underline font-semibold"
              >
                View all athletes
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ── Diaspora / business ──────────────────────────────────────────────── */}
      <section className="bg-white border-t border-gray-100 px-4 py-10">
        <div className="max-w-2xl mx-auto">
          <div className="bg-gradient-to-br from-[#0f3d1a] to-[#1a5c2a] rounded-2xl px-6 py-7 text-white">
            <div className="text-3xl mb-3">🌍</div>
            <h2 className="text-xl font-bold mb-2">Diaspora &amp; Businesses</h2>
            <p className="text-white/80 text-sm leading-relaxed mb-5">
              Sending support from the UK, USA, Australia or South Africa? Or a
              business looking to sponsor a team kit? Find an athlete or team and
              connect directly. GRS never holds your money — you give straight to
              the player.
            </p>
            <Link
              href="/sponsorships"
              className="inline-block bg-[#c8962a] hover:bg-[#b07a1c] text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors"
            >
              Find an athlete to support
            </Link>
          </div>
        </div>
      </section>

      {/* ── Share ────────────────────────────────────────────────────────────── */}
      <section
        style={{
          background: "linear-gradient(135deg, #0a2a10 0%, #1a5c2a 100%)",
        }}
        className="px-4 py-10 text-center"
      >
        <div className="max-w-sm mx-auto">
          <div className="text-3xl mb-3">📢</div>
          <h2 className="text-lg font-bold text-white mb-2">Spread the word</h2>
          <p className="text-white/70 text-sm mb-5">
            Every share puts a player closer to their season.
          </p>
          <div className="flex gap-3 justify-center flex-wrap">
            <button
              onClick={shareWhatsApp}
              className="bg-[#25D366] hover:bg-[#1ebe5a] text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors"
            >
              WhatsApp
            </button>
            <button
              onClick={copyLink}
              className="bg-white/10 hover:bg-white/20 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors border border-white/20"
            >
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
