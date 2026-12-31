"use client";
// src/app/admin/featured-fixtures/page.tsx
// Admin-only. Lists coach events that have grs_may_feature=true in a date window.
// Provides single-event card preview (SingleEventCard) and a "This week across
// Zimbabwe" roundup using WeekCard, chunked 6 fixtures per card.
// toPng called twice per export (iOS Safari blank-first-call bug), pixelRatio 3.
// Transform for preview scaling lives on the PARENT wrapper — the ref node has none.

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Download, Loader2, AlertCircle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { useAuthStore } from "@/lib/auth-store";
import { safeArray } from "@/lib/safe-array";
import api from "@/lib/api";
import {
  SingleEventCard,
  WeekCard,
  type CardSize,
  type CardEventType,
  type WeekRow,
} from "@/components/schedule/ScheduleCards";

// ── Types ────────────────────────────────────────────────────────────────────

interface FeaturedFixture {
  id: string;
  type: CardEventType;
  title: string;
  opponent?: string | null;
  starts_at: string;
  ends_at?: string | null;
  home_away?: "home" | "away" | "neutral" | null;
  venue?: string | null;
  competition?: string | null;
  team_name: string | null;
  team_name_missing: boolean;
}

interface FeaturedResponse {
  data: FeaturedFixture[];
  meta: { team_name_missing_count: number };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function harareToday(): string {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function harareDatePlus(days: number): string {
  const today = harareToday();
  const base = new Date(`${today}T00:00:00+02:00`).getTime();
  return new Date(base + days * 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function harareDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function next7DaySet(): Set<string> {
  const today = harareToday();
  const base = new Date(`${today}T00:00:00+02:00`).getTime();
  const days = new Set<string>();
  for (let i = 0; i < 7; i++) {
    days.add(
      new Date(base + i * 86_400_000).toLocaleDateString("en-CA", {
        timeZone: "Africa/Harare",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
    );
  }
  return days;
}

function formatFixtureDate(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Harare",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

const PREVIEW_W = 360;
const PIXEL_RATIO = 3;

async function exportPng(node: HTMLDivElement): Promise<string> {
  // Call twice — iOS Safari returns blank on the first call
  await toPng(node, { cacheBust: true, pixelRatio: PIXEL_RATIO });
  return toPng(node, { cacheBust: true, pixelRatio: PIXEL_RATIO });
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function FeaturedFixturesPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  // Date range
  const [fromDate, setFromDate] = useState<string>(harareToday);
  const [toDate,   setToDate]   = useState<string>(() => harareDatePlus(14));

  // Selection
  const [selectedId,  setSelectedId]  = useState<string | null>(null);
  const [singleSize,  setSingleSize]  = useState<CardSize>("square");

  // Week card sizes per chunk index
  const [weekSizes, setWeekSizes] = useState<Record<number, CardSize>>({});

  // Export states
  const [exporting,     setExporting]     = useState(false);
  const [weekExporting, setWeekExporting] = useState<Record<number, boolean>>({});

  // Refs
  const singleCardRef  = useRef<HTMLDivElement>(null);
  const weekCardRefs   = useRef<(HTMLDivElement | null)[]>([]);

  // Auth guard (layout already blocks non-admins; this is a belt-and-suspenders guard)
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || user.role !== "admin") router.push("/login");
  }, [hasHydrated, user, router]);

  // Clamp to max 31 days
  const clampedTo = (() => {
    if (!fromDate || !toDate) return toDate;
    const from = new Date(`${fromDate}T00:00:00+02:00`);
    const to   = new Date(`${toDate}T00:00:00+02:00`);
    if (to.getTime() - from.getTime() > 31 * 86_400_000) {
      return new Date(from.getTime() + 31 * 86_400_000).toLocaleDateString("en-CA", {
        timeZone: "Africa/Harare",
      });
    }
    return toDate;
  })();

  const isClamped = clampedTo !== toDate;

  // Fetch
  const { data: fetchData, isLoading, isError } = useQuery<FeaturedResponse>({
    queryKey: ["admin-featured-fixtures", fromDate, clampedTo],
    queryFn:  () =>
      api.get(`/admin/featured-events?from=${fromDate}&to=${clampedTo}`).then((r) => r.data),
    enabled: !!user && user.role === "admin" && !!fromDate && !!clampedTo,
  });

  const fixtures     = safeArray<FeaturedFixture>(fetchData);
  const missingCount = fetchData?.meta?.team_name_missing_count ?? 0;
  const selected     = fixtures.find((f) => f.id === selectedId) ?? null;

  // Week roundup
  const weekSet      = next7DaySet();
  const weekFixtures = fixtures.filter(
    (f) => !f.team_name_missing && weekSet.has(harareDate(f.starts_at))
  );
  const skippedCount = fixtures.filter(
    (f) => f.team_name_missing && weekSet.has(harareDate(f.starts_at))
  ).length;
  const weekChunks = chunkArray(weekFixtures, 6);

  // ── Download handlers ────────────────────────────────────────────────────

  async function handleDownloadSingle() {
    if (!singleCardRef.current || !selected) return;
    setExporting(true);
    try {
      const url = await exportPng(singleCardRef.current);
      const a = document.createElement("a");
      a.href     = url;
      a.download = `grs-fixture-${selected.id}.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  }

  async function handleDownloadWeek(idx: number) {
    const ref = weekCardRefs.current[idx];
    if (!ref) return;
    setWeekExporting((prev) => ({ ...prev, [idx]: true }));
    try {
      const url = await exportPng(ref);
      const a = document.createElement("a");
      a.href     = url;
      a.download = `grs-week-zimbabwe-${idx + 1}.png`;
      a.click();
    } finally {
      setWeekExporting((prev) => ({ ...prev, [idx]: false }));
    }
  }

  if (!hasHydrated) return null;

  const today        = harareToday();
  const weekStartISO = `${today}T00:00:00+02:00`;

  return (
    <div className="min-h-screen bg-[#f4f2ee]">

      {/* ── Header ── */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <CalendarDays size={18} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Featured Fixtures</h1>
            <p className="text-xs text-gray-400">
              Opted-in coach fixtures for GRS social media
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-5 space-y-6">

        {/* ── Date range ── */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">
                From
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => { setFromDate(e.target.value); setSelectedId(null); }}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[#1a5c2a] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">
                To
              </label>
              <input
                type="date"
                value={clampedTo}
                onChange={(e) => { setToDate(e.target.value); setSelectedId(null); }}
                className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[#1a5c2a] focus:outline-none"
              />
            </div>
            {isClamped && (
              <p className="text-xs text-amber-600 font-semibold self-end pb-1">
                Window clamped to 31 days
              </p>
            )}
          </div>
          {missingCount > 0 && (
            <p className="text-xs text-amber-600 font-semibold">
              {missingCount} fixture{missingCount !== 1 ? "s" : ""} with missing team name —
              download disabled for those rows.
            </p>
          )}
        </div>

        {/* ── Fixtures list + single preview ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          {/* List */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <p className="text-sm font-bold text-gray-900">
                {isLoading
                  ? "Loading…"
                  : `${fixtures.length} fixture${fixtures.length !== 1 ? "s" : ""}`}
              </p>
            </div>

            {isLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 size={24} className="animate-spin text-gray-400" />
              </div>
            ) : isError ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <AlertCircle size={24} className="text-red-400" />
                <p className="text-sm text-red-500">Could not load fixtures.</p>
              </div>
            ) : fixtures.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-gray-300">
                <CalendarDays size={32} className="mb-3 opacity-40" />
                <p className="text-sm">No opted-in fixtures in this window.</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {fixtures.map((f) => {
                  const displayTitle =
                    f.type === "match"
                      ? `${f.team_name ?? "?"} vs ${f.opponent ?? f.title}`
                      : f.title;
                  return (
                    <button
                      key={f.id}
                      onClick={() => setSelectedId(f.id)}
                      className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors ${
                        selectedId === f.id
                          ? "bg-[#1a4329]/5 border-l-2 border-[#1a4329]"
                          : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p
                              className={`text-sm font-bold truncate ${
                                f.team_name_missing ? "text-gray-400" : "text-gray-900"
                              }`}
                            >
                              {displayTitle}
                            </p>
                            {f.team_name_missing && (
                              <span className="shrink-0 text-[10px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full uppercase">
                                Team name missing
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {formatFixtureDate(f.starts_at)}
                            {f.venue ? ` · ${f.venue}` : ""}
                          </p>
                          {f.competition && (
                            <p className="text-xs text-gray-400">{f.competition}</p>
                          )}
                        </div>
                        <span
                          className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                          style={{
                            backgroundColor: f.type === "match" ? "#2ecc71" : "#f5c542",
                            color:           f.type === "match" ? "#0b2e18" : "#3d2600",
                          }}
                        >
                          {f.type}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Single-event preview */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm">
            {!selected ? (
              <div className="flex flex-col items-center justify-center py-20 text-gray-300">
                <CalendarDays size={40} className="mb-3 opacity-30" />
                <p className="text-sm">Select a fixture to preview its card</p>
              </div>
            ) : (
              <div className="p-4 space-y-4">

                {/* Size toggle */}
                <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
                  {(["square", "tall"] as CardSize[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSingleSize(s)}
                      className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                        singleSize === s
                          ? "bg-[#1a4329] text-white"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                    >
                      {s === "square" ? "Square" : "Tall"}
                    </button>
                  ))}
                </div>

                {/* Card preview — transform on PARENT, ref node has no transform */}
                <div className="flex justify-center overflow-hidden">
                  <div
                    style={{
                      width:           PREVIEW_W,
                      height:          singleSize === "tall" ? 640 : 360,
                      transformOrigin: "top center",
                      transform:       "scale(var(--card-scale, 1))",
                    }}
                    className="[--card-scale:0.78] sm:[--card-scale:0.88] lg:[--card-scale:0.78]"
                  >
                    <div ref={singleCardRef}>
                      <SingleEventCard
                        size={singleSize}
                        teamName={selected.team_name ?? ""}
                        type={selected.type}
                        title={
                          selected.type === "match"
                            ? (selected.opponent ?? selected.title)
                            : selected.title
                        }
                        opponent={selected.opponent}
                        startsAtISO={selected.starts_at}
                        endsAtISO={selected.ends_at}
                        venue={selected.venue}
                        showVenue={true}
                        homeAway={selected.home_away}
                        competition={selected.competition}
                      />
                    </div>
                  </div>
                </div>

                {/* Download */}
                {selected.team_name_missing ? (
                  <div className="rounded-xl px-4 py-3 bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-700">
                    Team name missing — download disabled.
                  </div>
                ) : (
                  <button
                    onClick={handleDownloadSingle}
                    disabled={exporting}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#1a4329] text-white hover:bg-[#1a4329]/90 disabled:opacity-50 transition-colors"
                  >
                    {exporting
                      ? <Loader2 size={14} className="animate-spin" />
                      : <Download size={14} />
                    }
                    Download PNG
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── This week across Zimbabwe ── */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
          <div>
            <h2 className="text-base font-black text-gray-900">This week across Zimbabwe</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Opted-in fixtures in the next 7 days (Africa/Harare) · max 6 per card
            </p>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 size={20} className="animate-spin text-gray-400" />
            </div>
          ) : weekFixtures.length === 0 ? (
            <div className="text-center py-6 space-y-1">
              <p className="text-sm text-gray-400">No opted-in fixtures in the next 7 days.</p>
              {skippedCount > 0 && (
                <p className="text-xs text-amber-600 font-semibold">
                  {skippedCount} skipped due to missing team name.
                </p>
              )}
            </div>
          ) : (
            <>
              {skippedCount > 0 && (
                <p className="text-xs text-amber-600 font-semibold">
                  {skippedCount} fixture{skippedCount !== 1 ? "s" : ""} skipped (missing team name).
                </p>
              )}

              <div className="space-y-8">
                {weekChunks.map((chunk, idx) => {
                  const rows: WeekRow[] = chunk.map((f) => ({
                    startsAtISO: f.starts_at,
                    type:        f.type,
                    title:
                      f.type === "match"
                        ? `${f.team_name} vs ${f.opponent ?? f.title}`
                        : f.title,
                  }));

                  const size        = weekSizes[idx] ?? "square";
                  const isExporting = weekExporting[idx] ?? false;
                  const previewH    = size === "tall" ? 640 : 360;

                  return (
                    <div
                      key={idx}
                      className="space-y-3 pb-6 border-b border-gray-100 last:border-0 last:pb-0"
                    >
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">
                        Card {idx + 1} of {weekChunks.length}
                      </p>

                      {/* Size toggle */}
                      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl max-w-xs">
                        {(["square", "tall"] as CardSize[]).map((s) => (
                          <button
                            key={s}
                            onClick={() =>
                              setWeekSizes((prev) => ({ ...prev, [idx]: s }))
                            }
                            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition-colors ${
                              size === s
                                ? "bg-[#1a4329] text-white"
                                : "text-gray-500 hover:text-gray-900"
                            }`}
                          >
                            {s === "square" ? "Square" : "Tall"}
                          </button>
                        ))}
                      </div>

                      {/* Card preview — transform on PARENT, ref node has no transform */}
                      <div className="flex justify-center overflow-hidden">
                        <div
                          style={{
                            width:           PREVIEW_W,
                            height:          previewH,
                            transformOrigin: "top center",
                            transform:       "scale(var(--card-scale, 1))",
                          }}
                          className="[--card-scale:0.78] sm:[--card-scale:0.88] lg:[--card-scale:0.78]"
                        >
                          <div
                            ref={(el) => { weekCardRefs.current[idx] = el; }}
                          >
                            <WeekCard
                              size={size}
                              teamName="Across Zimbabwe"
                              weekStartISO={weekStartISO}
                              rows={rows}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Download */}
                      <button
                        onClick={() => handleDownloadWeek(idx)}
                        disabled={isExporting}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#1a4329] text-white hover:bg-[#1a4329]/90 disabled:opacity-50 transition-colors"
                      >
                        {isExporting
                          ? <Loader2 size={14} className="animate-spin" />
                          : <Download size={14} />
                        }
                        Download card {idx + 1}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
