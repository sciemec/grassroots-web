"use client";
// src/app/coach/schedule/make-card/page.tsx
// GRS SPORT TIMES schedule card maker.
// Entry points: ?eventId=ID&date=YYYY-MM-DD  |  ?mode=week
// Cards render at 1080×1080 (square) or 1080×1920 (tall).
// Preview: scaler div with transform:scale(previewWidth/1080), transformOrigin top left,
//          inside a wrapper at scaled width/height with overflow:hidden.
//          cardRef node has NO transform.
// Export:  toPng pixelRatio 1, called twice, after await document.fonts.ready.
//          getFontEmbedCSS used to embed Playfair Display + Libre Franklin.

import { useRef, useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Share2, Loader2 } from "lucide-react";
import { toPng, getFontEmbedCSS } from "html-to-image";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth-store";
import { safeArray } from "@/lib/safe-array";
import api from "@/lib/api";
import {
  SingleEventCard,
  WeekCard,
  CARD_W,
  CARD_H,
  type CardSize,
  type CardEventType,
  type WeekRow,
} from "@/components/schedule/ScheduleCards";

// ── Types ─────────────────────────────────────────────────────────────────────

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
}

// ── Helpers ───────────────────────────────────────────────────────────────────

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

function next7DaySet(): Set<string> {
  const today = harareToday();
  const base  = new Date(`${today}T00:00:00+02:00`).getTime();
  const days  = new Set<string>();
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

const TEAM_NAME_KEY = (userId: string) => `grs_schedule_card_team_name_${userId}`;

// ── Page ──────────────────────────────────────────────────────────────────────

export default function MakeCardPage() {
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const token       = useAuthStore((s) => s.token);
  const router      = useRouter();
  const params      = useSearchParams();

  const eventId   = params.get("eventId");
  const dateParam = params.get("date");
  const mode      = params.get("mode");
  const isWeek    = mode === "week";

  // ── Auth guard
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) router.replace("/login");
  }, [hasHydrated, user, router]);

  // ── State — default size is Tall
  const [size, setSize]               = useState<CardSize>("tall");
  const [teamName, setTeamName]       = useState("");
  const [note, setNote]               = useState("");
  const [showVenue, setShowVenue]     = useState(false);
  const [showVenues, setShowVenues]   = useState(true);  // week card venues toggle
  const [exporting, setExporting]     = useState(false);
  const [exportError, setExportError] = useState("");
  const [previewWidth, setPreviewWidth] = useState(360);

  const cardRef = useRef<HTMLDivElement>(null);

  // ── Compute preview width from viewport
  useEffect(() => {
    function calc() {
      setPreviewWidth(Math.min(window.innerWidth - 32, 360));
    }
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);

  // ── Fetch window (today-30 to today+89)
  const nowMs   = Date.now();
  const fromStr = new Date(nowMs - 30 * 86_400_000).toISOString().slice(0, 10);
  const toStr   = new Date(nowMs + 89 * 86_400_000).toISOString().slice(0, 10);

  const { data: eventsData, isLoading } = useQuery<{ data: CoachEvent[] }>({
    queryKey: ["coach-events", fromStr, toStr],
    queryFn:  () => api.get(`/coach/events?from=${fromStr}&to=${toStr}`).then((r) => r.data),
    enabled:  !!user,
    staleTime: 60_000,
  });

  const allEvents = safeArray<CoachEvent>(eventsData);

  // ── Resolve single event
  const event = useMemo<CoachEvent | null>(() => {
    if (isWeek || !eventId) return null;
    return (
      allEvents.find((e) => {
        if (e.id !== eventId) return false;
        if (!dateParam) return true;
        const eDate = e.occurrence_date ?? harareDate(e.starts_at);
        return eDate === dateParam;
      }) ?? null
    );
  }, [allEvents, eventId, dateParam, isWeek]);

  // ── Week rows
  const weekRows = useMemo<WeekRow[]>(() => {
    if (!isWeek) return [];
    const days = next7DaySet();
    return allEvents
      .filter((e) => {
        if (e.status !== "scheduled") return false;
        const day = e.occurrence_date ?? harareDate(e.starts_at);
        return days.has(day);
      })
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
      .map((e) => ({
        startsAtISO: e.starts_at,
        type:        e.type,
        title:       e.title,
        opponent:    e.opponent,
        homeAway:    e.home_away,
        venue:       e.venue,
      }));
  }, [allEvents, isWeek]);

  // ── Team name: localStorage then API
  useEffect(() => {
    if (!hasHydrated || !user) return;
    let hasCached = false;
    try {
      const cached = localStorage.getItem(TEAM_NAME_KEY(user.id));
      if (cached && cached.trim()) { setTeamName(cached.trim()); hasCached = true; }
    } catch {}
    if (hasCached) return;
    if (!token || token === "dev-token") return;
    api.get("/profile").then((res) => {
      const name: string | undefined = res.data?.data?.team_name ?? res.data?.team_name;
      if (name && name.trim()) {
        setTeamName((prev) => (prev.trim() ? prev : name.trim()));
        try { localStorage.setItem(TEAM_NAME_KEY(user.id), name.trim()); } catch {}
      }
    }).catch(() => {});
  }, [hasHydrated, user, token]);

  // ── Show venue default: on for match/tournament, off for training
  useEffect(() => {
    if (!event) return;
    setShowVenue(event.type !== "training");
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Persist team name
  const handleTeamNameChange = useCallback((v: string) => {
    setTeamName(v);
    if (!user) return;
    try { localStorage.setItem(TEAM_NAME_KEY(user.id), v); } catch {}
  }, [user]);

  // ── Export
  async function exportPng(): Promise<string> {
    if (!cardRef.current) throw new Error("Card not ready");
    await document.fonts.ready;
    const fontEmbedCSS = await getFontEmbedCSS(cardRef.current);
    await toPng(cardRef.current, { cacheBust: true, pixelRatio: 1, fontEmbedCSS });
    return toPng(cardRef.current, { cacheBust: true, pixelRatio: 1, fontEmbedCSS });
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
          if (err instanceof DOMException && err.name === "AbortError") return;
          const a = document.createElement("a");
          a.href = dataUrl; a.download = isWeek ? "grs-week-card.png" : "grs-event-card.png";
          a.click();
        }
      } else {
        const a = document.createElement("a");
        a.href = dataUrl; a.download = isWeek ? "grs-week-card.png" : "grs-event-card.png";
        a.click();
      }
    } catch {
      setExportError("Could not prepare card. Try Download instead.");
    } finally {
      setExporting(false);
    }
  }

  // ── Guards
  const eventMissing = !isWeek && !isLoading && allEvents.length > 0 && !event;
  const eventBlocked = event && (event.status === "cancelled" || event.status === "played");
  const canExport    = teamName.trim().length > 0 && !exporting;

  // ── Preview scale
  const scale    = previewWidth / CARD_W;
  const cardH    = CARD_H[size];
  const previewH = Math.round(cardH * scale);

  if (!hasHydrated) return null;

  // ── Card props
  const singleCardProps = event
    ? {
        size,
        teamName:    teamName.trim(),
        type:        event.type,
        title:       event.type === "match"
          ? (event.opponent ?? event.title.replace(/^vs\s+/i, ""))
          : event.title,
        opponent:    event.opponent,
        startsAtISO: event.starts_at,
        endsAtISO:   event.ends_at,
        venue:       event.venue,
        showVenue:   showVenue && !!(event.venue),
        homeAway:    event.home_away,
        competition: event.competition,
        note:        note.trim() || undefined,
      }
    : null;

  const weekCardProps = isWeek
    ? {
        size,
        teamName:     teamName.trim(),
        weekStartISO: `${harareToday()}T00:00:00+02:00`,
        rows:         weekRows,
        showVenues,
      }
    : null;

  // ── Venue toggle/warning visibility
  const showVenueToggle   = !isWeek && event?.type === "training" && !!(event.venue);
  const venueWillAppear   = !isWeek && (
    event?.type === "training" ? showVenue && !!(event.venue) : !!(event?.venue)
  );
  const weekHasVenues     = isWeek && weekRows.some((r) => r.venue);
  const weekVenueWarning  = isWeek && showVenues && weekHasVenues;

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#1b5c2f" }}>

      {/* Header */}
      <header
        className="sticky top-0 z-20"
        style={{
          backgroundColor: "#1b5c2f",
          borderBottom:    "1px solid rgba(255,255,255,0.12)",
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
            aria-label="Back to fixtures"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-lg font-black text-white leading-none">Make Card</h1>
            <p className="text-xs" style={{ color: "#c8edd0" }}>
              {isWeek ? "This week's fixtures" : "Event card"}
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

        {/* Event blocked */}
        {!isLoading && eventBlocked && (
          <div
            className="rounded-xl px-4 py-4 text-sm font-semibold text-center"
            style={{ backgroundColor: "rgba(255,255,255,0.10)", color: "#c5e3cc" }}
          >
            Cards are only available for upcoming scheduled events.{" "}
            <Link href="/coach/schedule" className="underline font-bold" style={{ color: "#2ecc71" }}>
              Back to fixtures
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
              Back to fixtures
            </Link>
          </div>
        )}

        {!isLoading && !eventBlocked && (isWeek || event) && (
          <>
            {/* ── Size toggle — Tall first, default */}
            <div
              className="flex gap-1 p-1"
              style={{ backgroundColor: "rgba(255,255,255,0.10)", borderRadius: 12 }}
            >
              {(["tall", "square"] as CardSize[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className="flex-1 rounded-xl py-2.5 text-sm font-bold transition-colors min-h-[44px]"
                  style={
                    size === s
                      ? { backgroundColor: "#ffffff", color: "#0b2e18" }
                      : { backgroundColor: "rgba(255,255,255,0.12)", color: "#ffffff" }
                  }
                >
                  {s === "tall" ? "Tall (WhatsApp status)" : "Square (Facebook)"}
                </button>
              ))}
            </div>

            {/* ── Card preview */}
            <div className="flex justify-center">
              {/* Wrapper — explicit scaled dimensions, overflow hidden */}
              <div
                style={{
                  width:      previewWidth,
                  height:     previewH,
                  overflow:   "hidden",
                  boxShadow:  "0 10px 24px rgba(0,0,0,0.35)",
                  flexShrink: 0,
                }}
              >
                {/* Scaler — transform lives here, NOT on cardRef */}
                <div
                  style={{
                    transform:       `scale(${scale})`,
                    transformOrigin: "top left",
                    width:           CARD_W,
                    height:          cardH,
                  }}
                >
                  {/* Export target — no transform */}
                  <div ref={cardRef}>
                    {singleCardProps && <SingleEventCard {...singleCardProps} />}
                    {weekCardProps   && <WeekCard {...weekCardProps} />}
                  </div>
                </div>
              </div>
            </div>

            {/* Hint under preview when team name is empty */}
            {!teamName.trim() && (
              <p className="text-center text-sm font-semibold" style={{ color: "#c5e3cc" }}>
                Type your team name below to finish the card.
              </p>
            )}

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
                  minHeight:       48,
                  backgroundColor: "rgba(255,255,255,0.12)",
                  color:           "#ffffff",
                  border:          "1.5px solid rgba(255,255,255,0.22)",
                }}
              />
              {!teamName.trim() && (
                <p className="mt-1 text-xs font-semibold" style={{ color: "#fca5a5" }}>
                  Team name is required to enable Share and Download.
                </p>
              )}
            </div>

            {/* ── Training: venue toggle (single event) */}
            {showVenueToggle && (
              <div
                className="flex items-center justify-between rounded-xl px-4"
                style={{ backgroundColor: "rgba(255,255,255,0.10)", minHeight: 52 }}
              >
                <span className="text-sm font-semibold text-white">Show venue on card</span>
                <button
                  role="switch"
                  aria-checked={showVenue}
                  onClick={() => setShowVenue((v) => !v)}
                  className="relative rounded-full transition-colors"
                  style={{
                    width:           44,
                    height:          26,
                    backgroundColor: showVenue ? "#2ecc71" : "rgba(255,255,255,0.20)",
                    flexShrink:      0,
                  }}
                >
                  <span
                    className="absolute top-0.5 rounded-full transition-transform"
                    style={{
                      width:           22,
                      height:          22,
                      backgroundColor: "#ffffff",
                      left:            showVenue ? 20 : 2,
                    }}
                  />
                </button>
              </div>
            )}

            {/* ── Week: venue toggle */}
            {isWeek && weekHasVenues && (
              <div
                className="flex items-center justify-between rounded-xl px-4"
                style={{ backgroundColor: "rgba(255,255,255,0.10)", minHeight: 52 }}
              >
                <span className="text-sm font-semibold text-white">Show venues on card</span>
                <button
                  role="switch"
                  aria-checked={showVenues}
                  onClick={() => setShowVenues((v) => !v)}
                  className="relative rounded-full transition-colors"
                  style={{
                    width:           44,
                    height:          26,
                    backgroundColor: showVenues ? "#2ecc71" : "rgba(255,255,255,0.20)",
                    flexShrink:      0,
                  }}
                >
                  <span
                    className="absolute top-0.5 rounded-full transition-transform"
                    style={{
                      width:           22,
                      height:          22,
                      backgroundColor: "#ffffff",
                      left:            showVenues ? 20 : 2,
                    }}
                  />
                </button>
              </div>
            )}

            {/* ── Venue privacy warning */}
            {(venueWillAppear || weekVenueWarning) && (
              <div
                className="rounded-xl flex items-start gap-2"
                style={{
                  backgroundColor: "rgba(245,197,66,0.16)",
                  padding:         "11px 14px",
                  color:           "#ffe9a8",
                  fontSize:        13,
                }}
              >
                <span style={{ flexShrink: 0 }}>⚠️</span>
                <span>
                  The card shows the venue to anyone you share it with. No players&apos; names or
                  photos are ever added.
                </span>
              </div>
            )}

            {/* ── Optional note (single event only) */}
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
                    color:           "#ffffff",
                    border:          "1.5px solid rgba(255,255,255,0.22)",
                  }}
                />
                <p className="mt-0.5 text-xs" style={{ color: "#c5e3cc" }}>
                  {note.length}/140 · Don&apos;t put players&apos; names in the note.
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
                className="flex-1 flex items-center justify-center gap-2 font-bold transition-opacity disabled:opacity-40"
                style={{
                  backgroundColor: "#2ecc71",
                  color:           "#0b2e18",
                  height:          52,
                  borderRadius:    14,
                  fontSize:        17,
                }}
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
                className="flex-1 flex items-center justify-center gap-2 font-bold transition-opacity disabled:opacity-40"
                style={{
                  backgroundColor: "transparent",
                  color:           "#ffffff",
                  border:          "2px solid #ffffff",
                  height:          50,
                  borderRadius:    14,
                  fontSize:        15,
                }}
              >
                <Download size={16} />
                Download picture
              </button>
            </div>

            {/* ── Disclosure */}
            <p
              className="text-center pb-2"
              style={{ fontSize: 12.5, color: "#c5e3cc" }}
            >
              You choose where it goes. GRS never posts for you.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
