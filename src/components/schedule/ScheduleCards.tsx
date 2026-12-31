"use client";
// src/components/schedule/ScheduleCards.tsx
// GRS SPORT TIMES schedule cards at real export dimensions.
// Square 1080×1080 · Tall 1080×1920
//
// Auto-fit: useLayoutEffect measures scrollHeight vs clientHeight after every
// render.  While the card overflows, a `fit` factor steps down (1→0.92→…→0.5)
// and scales headline / "vs" / location / note sizes (SingleEventCard) or
// row padding / title / subline / day-number sizes (WeekCard).
// The masthead, green band and footer are NEVER scaled.
// Fit resets to 1.0 whenever content-affecting props change.
//
// Preview: wrap cardRef in a scaler div:
//   <div style={{ transform:`scale(${scale})`, transformOrigin:'top left', width:1080, height:cardH }}>
//     <div ref={cardRef}><SingleEventCard … /></div>
//   </div>
//   …inside a wrapper div: { width:previewW, height:cardH*scale, overflow:'hidden' }
//   The ref node (card itself) must have NO transform.
//
// Export: await document.fonts.ready; fontEmbedCSS = await getFontEmbedCSS(ref);
//         call toPng twice with { pixelRatio: 1, fontEmbedCSS }.
//         The fit is baked into the component state, so the PNG matches the preview.

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import localFont from "next/font/local";
import { GRS_MARK_B64 } from "@/lib/brand";

// ── Font loading (files stored in src/app/fonts/schedule-cards) ───────────────
// These are Google's own files, kept in the repo so a build never has to download
// them: a failed download used to fail the whole build. The "Ext" fonts hold
// accented letters and only load when one is used.

const playfair = localFont({
  src: [
    { path: "../../app/fonts/schedule-cards/playfair-display-latin.woff2", weight: "700", style: "normal" },
    { path: "../../app/fonts/schedule-cards/playfair-display-latin.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-playfair",
  display: "swap",
  adjustFontFallback: "Times New Roman",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const playfairExt = localFont({
  src: [
    { path: "../../app/fonts/schedule-cards/playfair-display-latin-ext.woff2", weight: "700", style: "normal" },
    { path: "../../app/fonts/schedule-cards/playfair-display-latin-ext.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-playfair-ext",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const franklin = localFont({
  src: [
    { path: "../../app/fonts/schedule-cards/libre-franklin-latin.woff2", weight: "400", style: "normal" },
    { path: "../../app/fonts/schedule-cards/libre-franklin-latin.woff2", weight: "600", style: "normal" },
    { path: "../../app/fonts/schedule-cards/libre-franklin-latin.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-franklin",
  display: "swap",
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const franklinExt = localFont({
  src: [
    { path: "../../app/fonts/schedule-cards/libre-franklin-latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../../app/fonts/schedule-cards/libre-franklin-latin-ext.woff2", weight: "600", style: "normal" },
    { path: "../../app/fonts/schedule-cards/libre-franklin-latin-ext.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-franklin-ext",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

// ── Types ─────────────────────────────────────────────────────────────────────

export type CardSize = "square" | "tall";
export type CardEventType = "match" | "training" | "tournament" | "other";

export interface WeekRow {
  /** ISO timestamp */
  startsAtISO: string;
  type: CardEventType;
  /** For non-match: event title. For match: opponent name OR full "Team vs Opp" string (legacy). */
  title: string;
  /** Explicit opponent for match rows. If set, displays "Match: vs <opponent>". */
  opponent?: string | null;
  homeAway?: "home" | "away" | "neutral" | null;
  venue?: string | null;
  /** Optional team/group suffix */
  teamLabel?: string;
}

export interface SingleEventCardProps {
  size: CardSize;
  teamName: string;
  type: CardEventType;
  /** For match, pass the opponent name here */
  title: string;
  opponent?: string | null;
  startsAtISO: string;
  endsAtISO?: string | null;
  venue?: string | null;
  showVenue?: boolean;
  homeAway?: "home" | "away" | "neutral" | null;
  competition?: string | null;
  note?: string;
}

export interface WeekCardProps {
  size: CardSize;
  teamName: string;
  /** ISO string for the first day (today in Africa/Harare), e.g. "2027-01-04T00:00:00+02:00" */
  weekStartISO: string;
  rows: WeekRow[];
  /** When false, venue is omitted from row sublines. Default true. */
  showVenues?: boolean;
}

// ── Card dimensions ───────────────────────────────────────────────────────────

export const ROWS_PER_CARD: Record<CardSize, number> = {
  tall:   6,
  square: 4,
};

export const CARD_W = 1080;
export const CARD_H: Record<CardSize, number> = {
  square: 1080,
  tall:   1920,
};

// ── Auto-fit constants ────────────────────────────────────────────────────────

const FIT_STEP  = 0.08;
const FIT_FLOOR = 0.5;

// ── Colours ───────────────────────────────────────────────────────────────────

const CREAM     = "#f7f3e8";
const INK       = "#17170f";
const INK_LIGHT = "#3d3d33";
const GREEN     = "#14532d";
const YELLOW    = "#f5c542";

// ── Font shorthand CSS values (resolved at build time by Next.js) ─────────────

const PF = `var(--font-playfair-ext), var(--font-playfair), "Playfair Display", Georgia, serif`;
const LF = `var(--font-franklin-ext), var(--font-franklin), "Libre Franklin", system-ui, sans-serif`;

// ── Date/time helpers (Africa/Harare only) ────────────────────────────────────

const TZ = "Africa/Harare";

function harareTime(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })
    .slice(0, 5);
}

function harareDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric" });
}

function harareWeekday(iso: string): string {
  return new Date(iso)
    .toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short" })
    .toUpperCase();
}

/** "Sat 2 Jan 2027" — masthead row-2 right for single-event card */
function mastheadDateSingle(iso: string): string {
  return new Date(iso)
    .toLocaleDateString("en-GB", {
      timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric",
    })
    .replace(",", "");
}

/** "4 to 10 Jan 2027" — masthead row-2 right for week card */
function mastheadDateWeek(startISO: string): string {
  const start = new Date(startISO);
  const end   = new Date(start.getTime() + 6 * 86_400_000);
  const startD  = start.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric" });
  const endStr  = end.toLocaleDateString("en-GB", {
    timeZone: TZ, day: "numeric", month: "short", year: "numeric",
  });
  return `${startD} to ${endStr}`;
}

/** "MON 4 - SUN 10 JANUARY 2027" — green band for week card */
function weekGreenBandText(startISO: string): string {
  const start = new Date(startISO);
  const end   = new Date(start.getTime() + 6 * 86_400_000);
  const sWd  = start.toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short" }).toUpperCase();
  const sD   = start.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric" });
  const eWd  = end.toLocaleDateString("en-GB",   { timeZone: TZ, weekday: "short" }).toUpperCase();
  const eD   = end.toLocaleDateString("en-GB",   { timeZone: TZ, day: "numeric" });
  const eMon = end.toLocaleDateString("en-GB",   { timeZone: TZ, month: "long" }).toUpperCase();
  const eYr  = end.toLocaleDateString("en-GB",   { timeZone: TZ, year: "numeric" });
  return `${sWd} ${sD} - ${eWd} ${eD} ${eMon} ${eYr}`;
}

/** "SAT 2 JAN · 14:00" or "SAT 2 JAN - SUN 3 JAN" (tournament) — green band for single card */
function singleGreenBandText(
  iso: string,
  type: CardEventType,
  endsAtISO?: string | null
): string {
  if (type === "tournament" && endsAtISO) {
    const fmt = (d: Date) =>
      d.toLocaleDateString("en-GB", {
        timeZone: TZ, weekday: "short", day: "numeric", month: "short",
      })
        .replace(",", "")
        .toUpperCase();
    const s = fmt(new Date(iso));
    const e = fmt(new Date(endsAtISO));
    return s === e ? s : `${s} - ${e}`;
  }
  const dateStr = new Date(iso)
    .toLocaleDateString("en-GB", {
      timeZone: TZ, weekday: "short", day: "numeric", month: "short",
    })
    .replace(",", "")
    .toUpperCase();
  return `${dateStr} · ${harareTime(iso)}`;
}

// ── Shared sub-components ─────────────────────────────────────────────────────

function Masthead({ cardKind, dateText }: { cardKind: string; dateText: string }) {
  return (
    <div
      style={{
        display:       "flex",
        flexDirection: "column",
        gap:           12,
        borderBottom:  `6px double ${INK}`,
        paddingBottom: 14,
        textAlign:     "center",
      }}
    >
      {/* Row 1: logo + GRS SPORT TIMES */}
      <div
        style={{
          display:        "flex",
          justifyContent: "center",
          alignItems:     "center",
          gap:            22,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={GRS_MARK_B64}
          alt="GRS"
          width={100}
          height={100}
          style={{ objectFit: "contain", flexShrink: 0 }}
        />
        <div
          style={{
            fontFamily: PF,
            fontWeight: 900,
            fontSize:   72,
            lineHeight: 1,
            color:      INK,
            textAlign:  "left",
          }}
        >
          GRS SPORT TIMES
        </div>
      </div>

      {/* Row 2: Zimbabwe | kind | date */}
      <div
        style={{
          display:        "flex",
          justifyContent: "space-between",
          alignItems:     "center",
          borderTop:      `2px solid ${INK}`,
          paddingTop:     10,
          fontFamily:     LF,
          fontSize:       22,
          fontWeight:     600,
        }}
      >
        <span style={{ color: INK }}>Zimbabwe</span>
        <span style={{ color: GREEN }}>{cardKind}</span>
        <span style={{ color: INK }}>{dateText}</span>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <div
      style={{
        marginTop:      "auto",
        background:     GREEN,
        padding:        "26px 30px",
        textAlign:      "center",
        display:        "flex",
        flexDirection:  "column",
        gap:            12,
      }}
    >
      <div
        style={{
          fontFamily: PF,
          fontWeight: 700,
          fontSize:   40,
          color:      YELLOW,
          lineHeight: 1.2,
        }}
      >
        Follow this team on GRS
      </div>
      <div
        style={{
          display:        "flex",
          justifyContent: "center",
          alignItems:     "center",
          gap:            14,
          fontFamily:     LF,
          fontWeight:     600,
          fontSize:       27,
          color:          "#ffffff",
        }}
      >
        <div
          style={{
            background:     CREAM,
            borderRadius:   10,
            padding:        4,
            display:        "flex",
            alignItems:     "center",
            justifyContent: "center",
            flexShrink:     0,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={GRS_MARK_B64}
            alt="GRS"
            width={52}
            height={52}
            style={{ objectFit: "contain" }}
          />
        </div>
        grassrootssports.live
      </div>
    </div>
  );
}

// ── Single event card ─────────────────────────────────────────────────────────

const CARD_KIND_SINGLE: Record<CardEventType, string> = {
  match:      "Match Day",
  training:   "Training",
  tournament: "Tournament",
  other:      "Event",
};

export function SingleEventCard({
  size,
  teamName,
  type,
  title,
  startsAtISO,
  endsAtISO,
  venue,
  showVenue = false,
  homeAway,
  competition,
  note,
}: SingleEventCardProps) {
  const h      = CARD_H[size];
  const isTall = size === "tall";

  // ── Auto-fit state
  const [fit, setFit]           = useState(1.0);
  const [fontsReady, setFontsReady] = useState(false);
  const rootRef                 = useRef<HTMLDivElement>(null);
  const fitKeyRef               = useRef("");

  useEffect(() => {
    let unmounted = false;
    document.fonts.ready.then(() => { if (!unmounted) setFontsReady(true); });
    return () => { unmounted = true; };
  }, []);

  // Key covering every prop that influences rendered height of scalable elements.
  // fontsReady is included so fit resets and re-measures once real fonts are loaded.
  const fitKey = [
    size, teamName, type, title, note ?? "",
    showVenue, venue ?? "", homeAway ?? "", competition ?? "", endsAtISO ?? "",
    fontsReady,
  ].join("|");

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Props changed → reset fit to 1.0 and bail; next render will measure fresh
    if (fitKeyRef.current !== fitKey) {
      fitKeyRef.current = fitKey;
      if (fit !== 1.0) { setFit(1.0); return; }
      // fit already 1.0 — fall through and measure immediately
    }
    if (root.scrollHeight <= root.clientHeight) return; // content fits
    if (fit <= FIT_FLOOR) return;                       // already at minimum
    setFit(f => Math.max(FIT_FLOOR, Math.round((f - FIT_STEP) * 100) / 100));
  }, [fit, fitKey]);

  // ── Scaled font sizes (masthead, green band and footer are intentionally fixed)
  const hFontSize      = Math.round((isTall ? 120 : 90)  * fit);
  const teamLabelFontSz = Math.round(44 * fit);
  const locFontSz      = Math.round(44 * fit);
  const noteFontSz     = Math.round(40 * fit);

  // Location line below the green band
  const locParts: string[] = [];
  if (homeAway && homeAway !== "neutral") {
    locParts.push(homeAway.charAt(0).toUpperCase() + homeAway.slice(1));
  }
  if (showVenue && venue) locParts.push(venue);
  if (competition) locParts.push(competition);
  const locLine = locParts.join(" · ");

  return (
    <div
      ref={rootRef}
      className={`${playfair.variable} ${playfairExt.variable} ${franklin.variable} ${franklinExt.variable}`}
      style={{
        width:         CARD_W,
        height:        h,
        background:    CREAM,
        color:         INK,
        fontFamily:    LF,
        display:       "flex",
        flexDirection: "column",
        gap:           20,
        padding:       "52px 60px",
        overflow:      "hidden",
        boxSizing:     "border-box",
      }}
    >
      <Masthead
        cardKind={CARD_KIND_SINGLE[type]}
        dateText={mastheadDateSingle(startsAtISO)}
      />

      {/* Headline */}
      {type === "match" ? (
        <div style={{ textAlign: "center" }}>
          <div
            style={{
              fontFamily: PF,
              fontWeight: 900,
              fontSize:   hFontSize,
              lineHeight: 1.08,
              color:      INK,
              wordBreak:  "break-word",
            }}
          >
            {teamName.toUpperCase()}
          </div>
          <div
            style={{
              fontFamily: PF,
              fontWeight: 900,
              fontSize:   Math.round(hFontSize * 0.58),
              lineHeight: 1,
              color:      GREEN,
              margin:     "10px 0",
            }}
          >
            vs
          </div>
          <div
            style={{
              fontFamily: PF,
              fontWeight: 900,
              fontSize:   hFontSize,
              lineHeight: 1.08,
              color:      INK,
              wordBreak:  "break-word",
            }}
          >
            {title.toUpperCase()}
          </div>
        </div>
      ) : (
        <div style={{ textAlign: "center" }}>
          {teamName && (
            <div
              style={{
                fontFamily:   LF,
                fontSize:     teamLabelFontSz,
                color:        INK_LIGHT,
                marginBottom: 14,
              }}
            >
              {teamName}
            </div>
          )}
          <div
            style={{
              fontFamily: PF,
              fontWeight: 900,
              fontSize:   hFontSize,
              lineHeight: 1.08,
              color:      INK,
              wordBreak:  "break-word",
            }}
          >
            {title.toUpperCase()}
          </div>
        </div>
      )}

      {/* Green band — font fixed, not scaled */}
      <div
        style={{
          background:    GREEN,
          color:         YELLOW,
          fontFamily:    LF,
          fontWeight:    700,
          fontSize:      56,
          letterSpacing: 2,
          textAlign:     "center",
          padding:       "26px 0",
          marginTop:     10,
        }}
      >
        {singleGreenBandText(startsAtISO, type, endsAtISO)}
      </div>

      {/* Location line */}
      {locLine && (
        <div
          style={{
            textAlign:  "center",
            fontFamily: LF,
            fontSize:   locFontSz,
            color:      INK_LIGHT,
            marginTop:  -4,
          }}
        >
          {locLine}
        </div>
      )}

      {/* Optional note — appears just above the footer */}
      {note && (
        <div
          style={{
            textAlign:  "center",
            fontFamily: PF,
            fontStyle:  "italic",
            fontSize:   noteFontSz,
            color:      INK_LIGHT,
            lineHeight: 1.3,
          }}
        >
          &ldquo;{note}&rdquo;
        </div>
      )}

      <Footer />
    </div>
  );
}

// ── Week card ─────────────────────────────────────────────────────────────────

export function WeekCard({
  size,
  teamName,
  weekStartISO,
  rows,
  showVenues = true,
}: WeekCardProps) {
  const h      = CARD_H[size];
  const isTall = size === "tall";

  const maxRows     = ROWS_PER_CARD[size];
  const displayRows = rows.slice(0, maxRows);
  const overflow    = rows.length - maxRows;
  const hasOverflow = overflow > 0;

  // ── Auto-fit state
  const [fit, setFit]               = useState(1.0);
  const [fontsReady, setFontsReady] = useState(false);
  const rootRef                     = useRef<HTMLDivElement>(null);
  const fitKeyRef                   = useRef("");

  useEffect(() => {
    let unmounted = false;
    document.fonts.ready.then(() => { if (!unmounted) setFontsReady(true); });
    return () => { unmounted = true; };
  }, []);

  // fontsReady is included so fit resets and re-measures once real fonts are loaded.
  const fitKey = [
    size, teamName, weekStartISO, showVenues,
    rows.map(r => `${r.startsAtISO}${r.type}${r.title}${r.venue ?? ""}`).join("|"),
    fontsReady,
  ].join("||");

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (fitKeyRef.current !== fitKey) {
      fitKeyRef.current = fitKey;
      if (fit !== 1.0) { setFit(1.0); return; }
    }
    if (root.scrollHeight <= root.clientHeight) return;
    if (fit <= FIT_FLOOR) return;
    setFit(f => Math.max(FIT_FLOOR, Math.round((f - FIT_STEP) * 100) / 100));
  }, [fit, fitKey]);

  // ── Row sizing — scaled by fit
  // Base sizes: tighter for square and when +N more text is present
  const baseRowPadV     = isTall ? 28 : (hasOverflow ? 8 : 12);
  const baseTitleFontSz = isTall ? 44 : 36;
  const baseSublFontSz  = isTall ? 26 : 20;
  const baseDayNumFontSz = isTall ? 74 : 56;

  const rowPadV      = Math.max(2,  Math.round(baseRowPadV     * fit));
  const titleFontSz  = Math.round(baseTitleFontSz  * fit);
  const sublFontSz   = Math.round(baseSublFontSz   * fit);
  const dayNumFontSz = Math.round(baseDayNumFontSz * fit);

  return (
    <div
      ref={rootRef}
      className={`${playfair.variable} ${playfairExt.variable} ${franklin.variable} ${franklinExt.variable}`}
      style={{
        width:         CARD_W,
        height:        h,
        background:    CREAM,
        color:         INK,
        fontFamily:    LF,
        display:       "flex",
        flexDirection: "column",
        gap:           20,
        padding:       "52px 60px",
        overflow:      "hidden",
        boxSizing:     "border-box",
      }}
    >
      <Masthead
        cardKind="Team Notice"
        dateText={mastheadDateWeek(weekStartISO)}
      />

      {/* Headline — font fixed, not scaled */}
      <div
        style={{
          fontFamily: PF,
          fontWeight: 900,
          fontSize:   66,
          lineHeight: 1.08,
          textAlign:  "center",
          color:      INK,
        }}
      >
        {teamName}: this week
      </div>

      {/* Green band — font fixed, not scaled */}
      <div
        style={{
          background:    GREEN,
          color:         YELLOW,
          fontFamily:    LF,
          fontWeight:    700,
          fontSize:      32,
          letterSpacing: 2,
          textAlign:     "center",
          padding:       "14px 0",
        }}
      >
        {weekGreenBandText(weekStartISO)}
      </div>

      {/* Rows / empty state */}
      {rows.length === 0 ? (
        <div
          style={{
            flex:           1,
            display:        "flex",
            flexDirection:  "column",
            alignItems:     "center",
            justifyContent: "center",
            textAlign:      "center",
            gap:            16,
          }}
        >
          <div style={{ fontFamily: LF, fontSize: 36, color: INK_LIGHT }}>
            No events in the next 7 days.
          </div>
          <div style={{ fontFamily: LF, fontSize: 28, color: INK_LIGHT }}>
            Add one on the Fixtures page.
          </div>
        </div>
      ) : (
        <div style={{ overflow: "hidden" }}>
          {displayRows.map((row, i) => {
            // Subline: time · Home/Away (match) · venue (if showVenues)
            const sublineParts: string[] = [harareTime(row.startsAtISO)];
            if (row.type === "match" && row.homeAway && row.homeAway !== "neutral") {
              sublineParts.push(
                row.homeAway.charAt(0).toUpperCase() + row.homeAway.slice(1)
              );
            }
            if (showVenues && row.venue) sublineParts.push(row.venue);
            const subline = sublineParts.join(" · ");

            // Title display
            let displayTitle: string;
            if (row.type === "match") {
              displayTitle =
                row.opponent != null
                  ? `Match: vs ${row.opponent}`
                  : row.title;
            } else if (row.type === "training") {
              displayTitle = "Training";
            } else {
              displayTitle = row.title;
            }

            return (
              <div
                key={i}
                style={{
                  display:       "flex",
                  alignItems:    "center",
                  gap:           34,
                  paddingTop:    rowPadV,
                  paddingBottom: rowPadV,
                  borderTop:     `3px solid ${INK}`,
                  borderBottom:  i === displayRows.length - 1 ? `3px solid ${INK}` : undefined,
                }}
              >
                {/* Left column: weekday abbreviation + day number */}
                <div
                  style={{
                    width:      140,
                    flexShrink: 0,
                    textAlign:  "center",
                  }}
                >
                  <div
                    style={{
                      fontFamily:    LF,
                      fontWeight:    700,
                      fontSize:      26,
                      letterSpacing: 3,
                      color:         GREEN,
                      textTransform: "uppercase",
                      lineHeight:    1,
                    }}
                  >
                    {harareWeekday(row.startsAtISO)}
                  </div>
                  <div
                    style={{
                      fontFamily: PF,
                      fontWeight: 900,
                      fontSize:   dayNumFontSz,
                      lineHeight: 1,
                      color:      INK,
                      marginTop:  4,
                    }}
                  >
                    {harareDay(row.startsAtISO)}
                  </div>
                </div>

                {/* Right column: title + subline */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: PF,
                      fontWeight: 700,
                      fontSize:   titleFontSz,
                      lineHeight: 1.1,
                      color:      INK,
                      wordBreak:  "break-word",
                    }}
                  >
                    {displayTitle}
                    {row.teamLabel && (
                      <span
                        style={{
                          fontFamily: LF,
                          fontWeight: 400,
                          fontSize:   sublFontSz,
                          color:      INK_LIGHT,
                          marginLeft: 10,
                        }}
                      >
                        {row.teamLabel}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontFamily: LF,
                      fontSize:   sublFontSz,
                      color:      INK_LIGHT,
                      marginTop:  8,
                    }}
                  >
                    {subline}
                  </div>
                </div>
              </div>
            );
          })}

          {hasOverflow && (
            <div
              style={{
                fontFamily: LF,
                fontSize:   25,
                color:      INK_LIGHT,
                marginTop:  12,
              }}
            >
              +{overflow} more
            </div>
          )}
        </div>
      )}

      <Footer />
    </div>
  );
}
