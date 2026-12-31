"use client";
// src/components/schedule/ScheduleCards.tsx
// Reusable GRS SPORT TIMES schedule cards (Single event and Week).
// No API calls. All props are plain values. Used by make-card page and future admin pages.
// All dates/times formatted with Intl, timeZone "Africa/Harare".

import { GRS_MARK_B64 } from "@/lib/brand";

// ── Types ──────────────────────────────────────────────────────────────────────

export type CardSize = "square" | "tall";
export type CardEventType = "match" | "training" | "tournament" | "other";

export interface WeekRow {
  /** ISO timestamp */
  startsAtISO: string;
  type: CardEventType;
  title: string;
  /** Optional team/group label shown as a small suffix (e.g. "U15") */
  teamLabel?: string;
}

export interface SingleEventCardProps {
  size: CardSize;
  teamName: string;
  type: CardEventType;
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
  /** ISO string for the first day (today in Africa/Harare) */
  weekStartISO: string;
  rows: WeekRow[];
}

// ── Shared dimensions ──────────────────────────────────────────────────────────

const SQUARE_W = 360;
const SQUARE_H = 360;
const TALL_W   = 360;
const TALL_H   = 640;

function cardDims(size: CardSize): { w: number; h: number } {
  return size === "tall" ? { w: TALL_W, h: TALL_H } : { w: SQUARE_W, h: SQUARE_H };
}

// ── Date/time helpers (Africa/Harare only) ─────────────────────────────────────

function harareDateBand(iso: string): string {
  // e.g. "SATURDAY 4 JANUARY 2025"
  return new Date(iso)
    .toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .toUpperCase();
}

function harareWeekBand(startISO: string): string {
  // e.g. "30 DEC 2024 – 5 JAN 2025"
  const start = new Date(startISO);
  const end   = new Date(start.getTime() + 6 * 86_400_000);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).toUpperCase();
  return `${fmt(start)} – ${fmt(end)}`;
}

function harareTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: "Africa/Harare",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).slice(0, 5);
}

function harareWeekday(iso: string): string {
  // e.g. "MON"
  return new Date(iso)
    .toLocaleDateString("en-GB", { timeZone: "Africa/Harare", weekday: "short" })
    .toUpperCase();
}

// ── Style constants ────────────────────────────────────────────────────────────

const CREAM      = "#f7f3e8";
const INK        = "#17170f";
const INK_LIGHT  = "#3d3d33";
const GREEN      = "#14532d";
const YELLOW     = "#f5c542";
const RULE_COLOR = "#c9c3b0";

const TYPE_LABEL: Record<CardEventType, string> = {
  match:      "Match",
  training:   "Training",
  tournament: "Tournament",
  other:      "Event",
};

const TYPE_TAG_BG: Record<CardEventType, string> = {
  match:      "#2ecc71",
  training:   "#8ecbff",
  tournament: "#f5c542",
  other:      "#d1d5db",
};

const TYPE_TAG_COLOR: Record<CardEventType, string> = {
  match:      "#0b2e18",
  training:   "#0a2a45",
  tournament: "#3d2600",
  other:      "#1f2937",
};

// ── Shared sub-components ──────────────────────────────────────────────────────

function Masthead({ w }: { w: number }) {
  const ruleH = 2;
  return (
    <div style={{ width: w, background: CREAM }}>
      {/* Top double rule */}
      <div style={{ height: ruleH, background: INK }} />
      <div style={{ height: 3 }} />
      <div style={{ height: ruleH, background: INK }} />

      {/* Logo + title row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "8px 18px",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={GRS_MARK_B64} alt="GRS" width={28} height={28} style={{ objectFit: "contain", flexShrink: 0 }} />
        <div>
          <div
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 700,
              fontSize: 15,
              letterSpacing: "0.12em",
              color: INK,
              textTransform: "uppercase",
              lineHeight: 1,
            }}
          >
            GRS SPORT TIMES
          </div>
          <div
            style={{
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontSize: 9,
              color: INK_LIGHT,
              letterSpacing: "0.06em",
              marginTop: 2,
            }}
          >
            grassrootssports.live
          </div>
        </div>
      </div>

      {/* Bottom double rule */}
      <div style={{ height: ruleH, background: INK }} />
      <div style={{ height: 3 }} />
      <div style={{ height: ruleH, background: INK }} />
    </div>
  );
}

function DateBand({ text, w }: { text: string; w: number }) {
  return (
    <div
      style={{
        width: w,
        background: GREEN,
        padding: "7px 18px",
        fontFamily: "Georgia, 'Times New Roman', serif",
        fontWeight: 700,
        fontSize: 11,
        letterSpacing: "0.1em",
        color: YELLOW,
        textTransform: "uppercase",
      }}
    >
      {text}
    </div>
  );
}

function FooterBand({ w }: { w: number }) {
  return (
    <div
      style={{
        width: w,
        background: GREEN,
        padding: "10px 18px",
        display: "flex",
        alignItems: "center",
        gap: 10,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={GRS_MARK_B64} alt="GRS" width={22} height={22} style={{ objectFit: "contain", flexShrink: 0, opacity: 0.85 }} />
      <div>
        <div
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 700,
            fontSize: 11,
            letterSpacing: "0.12em",
            color: YELLOW,
            textTransform: "uppercase",
          }}
        >
          FIND US ON GRS
        </div>
        <div
          style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontSize: 9,
            color: "rgba(255,255,255,0.65)",
            marginTop: 1,
          }}
        >
          grassrootssports.live
        </div>
      </div>
    </div>
  );
}

function HRule({ w }: { w: number }) {
  return <div style={{ width: w, height: 1, background: RULE_COLOR }} />;
}

// ── Single event card ──────────────────────────────────────────────────────────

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
  const { w, h } = cardDims(size);

  // Build date band text
  let dateBandText: string;
  if (type === "tournament" && endsAtISO) {
    const startDay = new Date(startsAtISO).toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).toUpperCase();
    const endDay = new Date(endsAtISO).toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).toUpperCase();
    dateBandText = startDay === endDay ? startDay : `${startDay} – ${endDay}`;
  } else {
    dateBandText = harareDateBand(startsAtISO);
  }

  // Build sub-deck
  const subParts: string[] = [];
  if (type !== "tournament") {
    subParts.push(harareTime(startsAtISO));
  }
  if (homeAway && type === "match") {
    subParts.push(homeAway.charAt(0).toUpperCase() + homeAway.slice(1));
  }
  if (competition) subParts.push(competition);
  if (showVenue && venue) subParts.push(venue);
  const subDeck = subParts.join("  ·  ");

  // Headline: for training/other use title directly; for match prepend team name
  const headline =
    type === "match"
      ? `${teamName.toUpperCase()} vs ${title.replace(/^vs\s+/i, "").toUpperCase()}`
      : title.toUpperCase();

  // Sizes vary by card dimensions
  const isTall = size === "tall";
  const headlineFontSize = isTall ? 32 : 24;
  const bodyPadH = 18;
  const bodyPadV = isTall ? 20 : 14;
  // Available height for body section
  const mastheadH   = 2 + 3 + 2 + 44 + 2 + 3 + 2; // approx masthead
  const dateBandH   = 32;
  const footerH     = 44;
  const bodyH       = h - mastheadH - dateBandH - footerH;

  return (
    <div
      style={{
        width: w,
        height: h,
        background: CREAM,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <Masthead w={w} />
      <DateBand text={dateBandText} w={w} />

      {/* Body */}
      <div
        style={{
          flex: 1,
          padding: `${bodyPadV}px ${bodyPadH}px`,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          minHeight: 0,
          height: bodyH,
        }}
      >
        {/* Type tag */}
        <div style={{ marginBottom: 10 }}>
          <span
            style={{
              display: "inline-block",
              background: TYPE_TAG_BG[type],
              color: TYPE_TAG_COLOR[type],
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.06em",
              padding: "3px 10px",
              borderRadius: 20,
              textTransform: "uppercase",
            }}
          >
            {TYPE_LABEL[type]}
          </span>
        </div>

        <HRule w={w - bodyPadH * 2} />

        {/* Headline */}
        <div
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 700,
            fontSize: headlineFontSize,
            color: INK,
            lineHeight: 1.15,
            marginTop: isTall ? 16 : 10,
            marginBottom: 8,
            wordBreak: "break-word",
            overflow: "hidden",
          }}
        >
          {headline}
        </div>

        <HRule w={w - bodyPadH * 2} />

        {/* Sub-deck */}
        {subDeck ? (
          <div
            style={{
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontSize: isTall ? 14 : 12,
              color: INK_LIGHT,
              marginTop: 8,
              lineHeight: 1.5,
            }}
          >
            {subDeck}
          </div>
        ) : null}

        {/* Team name line (for non-match types) */}
        {type !== "match" && (
          <div
            style={{
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontSize: isTall ? 13 : 11,
              color: INK_LIGHT,
              marginTop: 6,
              fontStyle: "italic",
            }}
          >
            {teamName}
          </div>
        )}

        {/* Optional note */}
        {note && (
          <div
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: isTall ? 13 : 11,
              color: INK_LIGHT,
              fontStyle: "italic",
              marginTop: "auto",
              paddingTop: 12,
              lineHeight: 1.5,
            }}
          >
            &ldquo;{note}&rdquo;
          </div>
        )}
      </div>

      <FooterBand w={w} />
    </div>
  );
}

// ── Week card ──────────────────────────────────────────────────────────────────

const MAX_ROWS = 6;

export function WeekCard({ size, teamName, weekStartISO, rows }: WeekCardProps) {
  const { w, h } = cardDims(size);
  const isTall = size === "tall";

  const displayRows = rows.slice(0, MAX_ROWS);
  const overflow    = rows.length - MAX_ROWS;

  return (
    <div
      style={{
        width: w,
        height: h,
        background: CREAM,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <Masthead w={w} />
      <DateBand text={harareWeekBand(weekStartISO)} w={w} />

      {/* Body */}
      <div
        style={{
          flex: 1,
          padding: isTall ? "16px 18px" : "10px 18px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          minHeight: 0,
        }}
      >
        {/* Team name headline */}
        <div
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 700,
            fontSize: isTall ? 26 : 20,
            color: INK,
            lineHeight: 1.1,
            marginBottom: 4,
            wordBreak: "break-word",
          }}
        >
          {teamName.toUpperCase()}
        </div>
        <div
          style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontSize: 11,
            color: INK_LIGHT,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: isTall ? 14 : 10,
          }}
        >
          This week
        </div>

        <HRule w={w - 36} />

        {/* Event rows */}
        {rows.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontSize: 12,
              color: INK_LIGHT,
              textAlign: "center",
              padding: "0 24px",
              lineHeight: 1.5,
              whiteSpace: "pre-line",
            }}
          >
            No events in the next 7 days.{"\n"}Add one on the Schedule page.
          </div>
        ) : (
          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: isTall ? 8 : 5 }}>
            {displayRows.map((row, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: isTall ? "5px 0" : "3px 0",
                  borderBottom: i < displayRows.length - 1 ? `1px solid ${RULE_COLOR}` : "none",
                }}
              >
                {/* Day + time */}
                <div
                  style={{
                    fontFamily: "Georgia, 'Times New Roman', serif",
                    fontWeight: 700,
                    fontSize: isTall ? 11 : 10,
                    color: GREEN,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    width: isTall ? 54 : 46,
                    flexShrink: 0,
                    lineHeight: 1.3,
                  }}
                >
                  <div>{harareWeekday(row.startsAtISO)}</div>
                  <div style={{ color: INK_LIGHT, fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 400, fontSize: isTall ? 10 : 9 }}>
                    {harareTime(row.startsAtISO)}
                  </div>
                </div>

                {/* Type tag */}
                <span
                  style={{
                    display: "inline-block",
                    background: TYPE_TAG_BG[row.type],
                    color: TYPE_TAG_COLOR[row.type],
                    fontSize: 8,
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                    padding: "2px 7px",
                    borderRadius: 10,
                    textTransform: "uppercase",
                    flexShrink: 0,
                  }}
                >
                  {TYPE_LABEL[row.type]}
                </span>

                {/* Title */}
                <div
                  style={{
                    fontFamily: "system-ui, -apple-system, sans-serif",
                    fontSize: isTall ? 12 : 10,
                    color: INK,
                    fontWeight: 600,
                    flex: 1,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {row.title}
                  {row.teamLabel && (
                    <span style={{ color: INK_LIGHT, fontWeight: 400, marginLeft: 4 }}>
                      {row.teamLabel}
                    </span>
                  )}
                </div>
              </div>
            ))}

            {overflow > 0 && (
              <div
                style={{
                  fontFamily: "system-ui, -apple-system, sans-serif",
                  fontSize: 10,
                  color: INK_LIGHT,
                  fontStyle: "italic",
                  marginTop: 2,
                }}
              >
                +{overflow} more
              </div>
            )}
          </div>
        )}
      </div>

      <FooterBand w={w} />
    </div>
  );
}
