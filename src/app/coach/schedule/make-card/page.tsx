"use client";
// src/app/coach/schedule/make-card/page.tsx
// GRS SPORT TIMES schedule card maker.
// Entry points: ?eventId=ID&date=YYYY-MM-DD  |  ?mode=week
// No backend calls for card data — uses the same coach-events query window.
// Export: toPng called twice (iOS Safari first-call blank bug); pixelRatio = 3.

import { useRef, useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Share2, Loader2 } from "lucide-react";
import { toPng } from "html-to-image";
import { useQuery } from "@tanstack/react-query";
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

// ── Types ──────────────────────────────────────────────────────────────────────

type EventStatus = "scheduled" | "played" | "cancelled";

interface CoachEvent {
  id: string;
  type: CardEventType;
  title: string;
  opponent?: string | null;
  venue?: string | null;
  starts_at: string;
  ends_at?: string | null;
  home_away?: "home" | "away" | "neutral" | null;
  competition?: string | null;
  status: EventStatus;
  match_id?: string | null;
  occurrence_date?: string | null;
  repeats_weekly?: boolean;
  repeat_until?: string | null;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function harareToday(): string {
  return new Date().toLocaleDateString("en-CA", {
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

/** Returns the YYYY-MM-DD (Harare) for days 0..6 from today. */
function next7Days(): string[] {
  const today = harareToday();
  const start = new Date(`${today}T00:00:00+02:00`);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(start.getTime() + i * 86_400_000).toLocaleDateString("en-CA", {
      timeZone: "Africa/Harare",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
  );
}

/** Expand weekly events into occurrences over the given date range. */
function expandWeekly(e: CoachEvent, days: string[]): CoachEvent[] {
  if (!e.repeats_weekly) return days.includes(harareDate(e.starts_at)) ? [e] : [];
  const result: CoachEvent[] = [];
  for (const day of days) {
    // weekly occurrences land on the same weekday as the original
    const origWd = new Date(e.starts_at).toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      weekday: "short",
    });
    const dayWd = new Date(`${day}T00:00:00+02:00`).toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      weekday: "short",
    });
    if (origWd !== dayWd) continue;
    if (e.repeat_until && day > e.repeat_until) continue;
    // Build the ISO timestamp for this occurrence
    const origTime = e.starts_at.slice(11, 16); // HH:MM
    const occISO = `${day}T${origTime}:00+02:00`;
    result.push({ ...e, starts_at: occISO, occurrence_date: day });
  }
  return result;
}

const TEAM_NAME_KEY = (userId: string) => `grs_schedule_card_team_name_${userId}`;

// ── Card dimensions and export constants ───────────────────────────────────────

const PREVIEW_W = 360;
const PIXEL_RATIO = 3; // 360 × 3 = 1080

// ── Main page ──────────────────────────────────────────────────────────────────

export default function MakeCardPage() {
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const token       = useAuthStore((s) => s.token);
  const router      = useRouter();
  const params      = useSearchParams();

  const eventId  = params.get("eventId");
  const dateParam = params.get("date");   // YYYY-MM-DD in Harare
  const mode     = params.get("mode");    // "week"
  const isWeek   = mode === "week";

  // ── Auth guard
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) router.replace("/login");
  }, [hasHydrated, user, router]);

  // ── State
  const [size, setSize]           = useState<CardSize>("square");
  const [teamName, setTeamName]   = useState("");
  const [note, setNote]           = useState("");
  const [showVenue, setShowVenue] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // Training-specific venue toggle is derived from showVenue
  // For match/tournament venue is always visible (if typed) unless we override
  // We use showVenue as the single source of truth; for non-training it starts true.

  const cardRef = useRef<HTMLDivElement>(null);

  // ── Fetch window (same as schedule page: today-30 to today+89)
  const nowMs   = Date.now();
  const fromStr = new Date(nowMs - 30 * 86_400_000).toISOString().slice(0, 10);
  const toStr   = new Date(nowMs + 89 * 86_400_000).toISOString().slice(0, 10);

  const { data: eventsData, isLoading } = useQuery<{ data: CoachEvent[] }>({
    queryKey: ["coach-events", fromStr, toStr],
    queryFn: () => api.get(`/coach/events?from=${fromStr}&to=${toStr}`).then((r) => r.data),
    enabled: !!user,
    staleTime: 60_000,
  });

  const allEvents = safeArray<CoachEvent>(eventsData);

  // ── Resolve the single event (by id + date)
  const event = useMemo<CoachEvent | null>(() => {
    if (isWeek || !eventId) return null;
    return (
      allEvents.find((e) => {
        if (e.id !== eventId) return false;
        if (!dateParam) return true; // no date param → take first match
        const eDate = e.occurrence_date ?? harareDate(e.starts_at);
        return eDate === dateParam;
      }) ?? null
    );
  }, [allEvents, eventId, dateParam, isWeek]);

  // ── Week rows: next 7 days, scheduled only, expanded weekly occurrences
  const weekRows = useMemo<WeekRow[]>(() => {
    if (!isWeek) return [];
    const days = next7Days();
    const expanded: CoachEvent[] = [];
    for (const e of allEvents) {
      if (e.status !== "scheduled") continue;
      const occurrences = expandWeekly(e, days);
      expanded.push(...occurrences);
    }
    expanded.sort(
      (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
    );
    return expanded.map((e) => ({
      startsAtISO: e.starts_at,
      type: e.type,
      title: e.title,
    }));
  }, [allEvents, isWeek]);

  // ── Team name: load from localStorage then GET /profile
  useEffect(() => {
    if (!hasHydrated || !user) return;
    // 1. localStorage (instant)
    try {
      const cached = localStorage.getItem(TEAM_NAME_KEY(user.id));
      if (cached) setTeamName(cached);
    } catch {}
    // 2. API (background, overwrites only if non-empty)
    if (!token || token === "dev-token") return;
    api
      .get("/profile")
      .then((res) => {
        const name: string | undefined = res.data?.data?.team_name ?? res.data?.team_name;
        if (name && name.trim()) {
          setTeamName(name.trim());
          try {
            localStorage.setItem(TEAM_NAME_KEY(user.id), name.trim());
          } catch {}
        }
      })
      .catch(() => {});
  }, [hasHydrated, user, token]);

  // For match/tournament set showVenue true by default; for training default off
  useEffect(() => {
    if (!event) return;
    setShowVenue(event.type !== "training");
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Persist team name on change
  const handleTeamNameChange = useCallback(
    (v: string) => {
      setTeamName(v);
      if (!user) return;
      try {
        localStorage.setItem(TEAM_NAME_KEY(user.id), v);
      } catch {}
    },
    [user]
  );

  // ── Export helpers
  async function exportPng(): Promise<string> {
    if (!cardRef.current) throw new Error("Card not ready");
    // Call toPng twice — iOS Safari returns a blank image on the first call
    await toPng(cardRef.current, { cacheBust: true, pixelRatio: PIXEL_RATIO });
    return toPng(cardRef.current, { cacheBust: true, pixelRatio: PIXEL_RATIO });
  }

  async function handleDownload() {
    setExporting(true);
    setExportError("");
    try {
      const dataUrl = await exportPng();
      const a = document.createElement("a");
      a.href     = dataUrl;
      a.download = isWeek ? "grs-week-card.png" : "grs-event-card.png";
      a.click();
    } catch {
      setExportError("Export failed. Try the Download button again.");
    } finally {
      setExporting(false);
    }
  }

  async function handleShare() {
    setExporting(true);
    setExportError("");
    try {
      const dataUrl = await exportPng();
      const res     = await fetch(dataUrl);
      const blob    = await res.blob();
      const file    = new File([blob], isWeek ? "grs-week-card.png" : "grs-event-card.png", {
        type: "image/png",
      });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "GRS SPORT TIMES" });
        } catch (err) {
          // If the user cancelled (AbortError) do nothing; any other failure falls through to download
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          // Non-abort failure → fall back to download
          const a = document.createElement("a");
          a.href     = dataUrl;
          a.download = isWeek ? "grs-week-card.png" : "grs-event-card.png";
          a.click();
        }
      } else {
        // navigator.share not supported — download
        const a = document.createElement("a");
        a.href     = dataUrl;
        a.download = isWeek ? "grs-week-card.png" : "grs-event-card.png";
        a.click();
      }
    } catch {
      setExportError("Could not prepare card. Try Download instead.");
    } finally {
      setExporting(false);
    }
  }

  // ── Guard: event not found / wrong type
  const eventMissing = !isWeek && !isLoading && allEvents.length > 0 && !event;
  const eventBlocked =
    event && (event.status === "cancelled" || event.status === "played");

  const canExport = teamName.trim().length > 0 && !exporting;

  // ── Decide preview scale (keep preview within phone width minus padding)
  // The card ref node must have no transform; we wrap it in a scaler.
  const PREVIEW_H_SQUARE = 360;
  const PREVIEW_H_TALL   = 640;
  const previewH = size === "tall" ? PREVIEW_H_TALL : PREVIEW_H_SQUARE;

  if (!hasHydrated) return null;

  // ── Render card props
  const singleCardProps = event
    ? {
        size,
        teamName: teamName.trim() || "My Team",
        type: event.type,
        title: event.type === "match" ? (event.opponent ?? event.title.replace(/^vs\s+/i, "")) : event.title,
        opponent: event.opponent,
        startsAtISO: event.starts_at,
        endsAtISO: event.ends_at,
        venue: event.venue,
        showVenue: showVenue && !!(event.venue),
        homeAway: event.home_away,
        competition: event.competition,
        note: note.trim() || undefined,
      }
    : null;

  const weekCardProps = isWeek
    ? {
        size,
        teamName: teamName.trim() || "My Team",
        weekStartISO: `${harareToday()}T00:00:00+02:00`,
        rows: weekRows,
      }
    : null;

  // ── Venue toggle visibility rules:
  // Training: always show toggle (default off)
  // Match / Tournament: show venue if typed (no toggle — always on)
  // We track showVenue state; for non-training types we default it to true in the useEffect above.
  const showVenueToggle = event?.type === "training" && !!(event.venue);
  const venueWillAppear =
    event?.type === "training"
      ? showVenue && !!(event.venue)
      : !!(event?.venue);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#1a5c2a" }}>

      {/* Header */}
      <header
        className="sticky top-0 z-20"
        style={{
          backgroundColor: "#1a5c2a",
          borderBottom: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <div
          className="flex items-center gap-2 px-4 max-w-2xl mx-auto"
          style={{ minHeight: 56 }}
        >
          <Link
            href="/coach/schedule"
            className="flex items-center justify-center rounded-xl min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(255,255,255,0.08)] ml-10 lg:ml-0"
            style={{ color: "#c8edd0" }}
            aria-label="Back to schedule"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-lg font-black text-white leading-none">Make Card</h1>
            <p className="text-xs" style={{ color: "#c8edd0" }}>
              {isWeek ? "This week's schedule" : "Event card"}
            </p>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pb-32 pt-4 space-y-5">

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin" style={{ color: "#c5e3cc" }} />
          </div>
        )}

        {/* Event blocked (cancelled or played) */}
        {!isLoading && eventBlocked && (
          <div
            className="rounded-xl px-4 py-4 text-sm font-semibold text-center"
            style={{ backgroundColor: "rgba(255,255,255,0.10)", color: "#c5e3cc" }}
          >
            Cards are only available for upcoming scheduled events.{" "}
            <Link href="/coach/schedule" className="underline font-bold" style={{ color: "#2ecc71" }}>
              Back to schedule
            </Link>
          </div>
        )}

        {/* Event not found */}
        {!isLoading && eventMissing && (
          <div
            className="rounded-xl px-4 py-4 text-sm font-semibold text-center"
            style={{ backgroundColor: "rgba(255,255,255,0.10)", color: "#c5e3cc" }}
          >
            Event not found.{" "}
            <Link href="/coach/schedule" className="underline font-bold" style={{ color: "#2ecc71" }}>
              Back to schedule
            </Link>
          </div>
        )}

        {!isLoading && !eventBlocked && (isWeek || event) && (
          <>
            {/* ── Size toggle */}
            <div
              className="flex gap-1 p-1"
              style={{ backgroundColor: "rgba(255,255,255,0.10)", borderRadius: 14 }}
            >
              {(["square", "tall"] as CardSize[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className="flex-1 rounded-xl py-2.5 text-sm font-bold transition-colors min-h-[44px]"
                  style={
                    size === s
                      ? { backgroundColor: "#14532d", color: "#ffffff" }
                      : { backgroundColor: "transparent", color: "#c5e3cc" }
                  }
                >
                  {s === "square" ? "Square 1080×1080" : "Tall 1080×1920"}
                </button>
              ))}
            </div>

            {/* ── Card preview */}
            {/* Wrapper scales the 360px card to fit the screen */}
            <div
              className="flex justify-center"
              style={{ overflow: "hidden" }}
            >
              {/* Scale wrapper — transform lives here, NOT on cardRef */}
              <div
                style={{
                  width: PREVIEW_W,
                  height: previewH,
                  transformOrigin: "top center",
                  // Scale to fit max-width 320px on small phones
                  transform: `scale(var(--card-scale, 1))`,
                }}
                className="[--card-scale:0.88] sm:[--card-scale:1]"
              >
                {/* This div is the export target — no transform allowed on it */}
                <div ref={cardRef}>
                  {singleCardProps && <SingleEventCard {...singleCardProps} />}
                  {weekCardProps   && <WeekCard {...weekCardProps} />}
                </div>
              </div>
            </div>

            {/* ── Team name */}
            <div>
              <label
                className="block mb-1.5 text-xs font-bold uppercase tracking-wide"
                style={{ color: "#c5e3cc" }}
              >
                Team name <span style={{ color: "#f87171" }}>*</span>
              </label>
              <input
                type="text"
                maxLength={60}
                placeholder="e.g. Sample FC U15"
                value={teamName}
                onChange={(e) => handleTeamNameChange(e.target.value)}
                className="w-full rounded-xl px-3 text-base outline-none focus:ring-2 focus:ring-[#2ecc71]"
                style={{
                  minHeight: 48,
                  backgroundColor: "rgba(255,255,255,0.12)",
                  color: "#ffffff",
                  border: "1.5px solid rgba(255,255,255,0.22)",
                  fontFamily: "system-ui, -apple-system, sans-serif",
                }}
              />
              {!teamName.trim() && (
                <p className="mt-1 text-xs font-semibold" style={{ color: "#fca5a5" }}>
                  Team name is required to enable Share and Download.
                </p>
              )}
            </div>

            {/* ── Training venue toggle */}
            {showVenueToggle && (
              <div
                className="flex items-center justify-between rounded-xl px-4"
                style={{
                  backgroundColor: "rgba(255,255,255,0.10)",
                  minHeight: 52,
                }}
              >
                <span className="text-sm font-semibold text-white">Show venue on card</span>
                <button
                  role="switch"
                  aria-checked={showVenue}
                  onClick={() => setShowVenue((v) => !v)}
                  className="relative rounded-full transition-colors"
                  style={{
                    width: 44,
                    height: 26,
                    backgroundColor: showVenue ? "#2ecc71" : "rgba(255,255,255,0.20)",
                    flexShrink: 0,
                  }}
                >
                  <span
                    className="absolute top-0.5 rounded-full transition-transform"
                    style={{
                      width: 22,
                      height: 22,
                      backgroundColor: "#ffffff",
                      left: showVenue ? 20 : 2,
                    }}
                  />
                </button>
              </div>
            )}

            {/* ── Venue privacy warning */}
            {!isWeek && venueWillAppear && (
              <div
                className="rounded-xl px-4 py-3 text-sm font-semibold flex items-start gap-2"
                style={{ backgroundColor: "#78350f20", border: "1px solid #d97706", color: "#fcd34d" }}
              >
                <span style={{ flexShrink: 0 }}>⚠️</span>
                <span>The card shows the venue to anyone you share it with.</span>
              </div>
            )}

            {/* ── Optional note */}
            {!isWeek && (
              <div>
                <label
                  className="block mb-1.5 text-xs font-bold uppercase tracking-wide"
                  style={{ color: "#c5e3cc" }}
                >
                  Note (optional · max 140 chars)
                </label>
                <textarea
                  maxLength={140}
                  rows={2}
                  placeholder="e.g. Bring water, be there 15 min early"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#2ecc71] resize-none"
                  style={{
                    backgroundColor: "rgba(255,255,255,0.12)",
                    color: "#ffffff",
                    border: "1.5px solid rgba(255,255,255,0.22)",
                    fontFamily: "system-ui, -apple-system, sans-serif",
                  }}
                />
                <p className="mt-0.5 text-xs" style={{ color: "#c5e3cc" }}>
                  {note.length}/140
                </p>
              </div>
            )}

            {/* ── Export error */}
            {exportError && (
              <div
                className="rounded-xl px-4 py-3 text-sm font-semibold"
                style={{ backgroundColor: "#3d1010", color: "#fca5a5" }}
              >
                {exportError}
              </div>
            )}

            {/* ── Action buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleShare}
                disabled={!canExport}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl font-bold transition-opacity disabled:opacity-40 min-h-[52px]"
                style={{ backgroundColor: "#14532d", color: "#ffffff", fontSize: 15 }}
              >
                {exporting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Share2 size={16} />
                )}
                Share
              </button>
              <button
                onClick={handleDownload}
                disabled={!canExport}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl font-bold transition-opacity disabled:opacity-40 min-h-[52px]"
                style={{
                  backgroundColor: "transparent",
                  color: "#14532d",
                  border: "2px solid #14532d",
                  fontSize: 15,
                }}
              >
                <Download size={16} />
                Download
              </button>
            </div>

            {/* ── Disclosure footer */}
            <p className="text-xs text-center pb-2" style={{ color: "rgba(255,255,255,0.45)" }}>
              You choose where it goes. GRS never posts for you.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
