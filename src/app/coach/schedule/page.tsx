"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, CalendarDays, Loader2, ChevronRight, Share2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth-store";
import { safeArray } from "@/lib/safe-array";
import api from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────

type EventType = "match" | "training" | "tournament" | "other";
type HomeAway = "home" | "away" | "neutral";
type EventStatus = "scheduled" | "played" | "cancelled";

interface CoachEvent {
  id: string;
  type: EventType;
  title: string;
  opponent?: string | null;
  venue?: string | null;
  starts_at: string;
  ends_at?: string | null;
  home_away?: HomeAway | null;
  competition?: string | null;
  notes?: string | null;
  repeats_weekly?: boolean;
  repeat_until?: string | null;
  status: EventStatus;
  match_id?: string | null;
  occurrence_date?: string | null;
  grs_may_feature?: boolean;
}

interface LogResultForm {
  opponent: string;
  venue: HomeAway;
  match_date: string;
  our_score: number;
  their_score: number;
  formation: string;
  scorers: string;
  yellow_cards: number;
  red_cards: number;
  notes: string;
}

interface PendingLink {
  eventId: string;
  matchId: string;
}

// ── Constants ──────────────────────────────────────────────────────────────

const FORMATIONS = ["4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "5-3-2"];

const TYPE_META: Record<EventType, { label: string; bg: string; color: string }> = {
  match:      { label: "Match",      bg: "#2ecc71", color: "#0b2e18" },
  training:   { label: "Training",   bg: "#8ecbff", color: "#0a2a45" },
  tournament: { label: "Tournament", bg: "#f5c542", color: "#3d2600" },
  other:      { label: "Other",      bg: "#d1d5db", color: "#1f2937" },
};

const EMPTY_LOG: LogResultForm = {
  opponent: "", venue: "home", match_date: "",
  our_score: 0, their_score: 0, formation: "4-3-3",
  scorers: "", yellow_cards: 0, red_cards: 0, notes: "",
};

// ── Date / time helpers ────────────────────────────────────────────────────

function toHarareISO(date: string, time: string): string {
  return `${date}T${time}:00+02:00`;
}

/** Returns YYYY-MM-DD in Africa/Harare */
function harareDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

/** Returns HH:MM in Africa/Harare */
function harareTime(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString("en-GB", {
      timeZone: "Africa/Harare",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .slice(0, 5);
}

function formatDisplayTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: "Africa/Harare",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** "Sat 2 Jan" for the Next Up card date line */
function formatNextUpDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Africa/Harare",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Weekday abbreviation, upper-cased, for event row date block */
function rowWeekday(iso: string): string {
  return new Date(iso)
    .toLocaleDateString("en-GB", { timeZone: "Africa/Harare", weekday: "short" })
    .toUpperCase();
}

/** Day number string for event row date block */
function rowDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Africa/Harare",
    day: "numeric",
  });
}

/** "16 Jan to 17 Jan" for tournament rows */
function formatTournamentRange(e: CoachEvent): string {
  const start = new Date(e.starts_at).toLocaleDateString("en-GB", {
    timeZone: "Africa/Harare",
    day: "numeric",
    month: "short",
  });
  if (!e.ends_at) return start;
  const end = new Date(e.ends_at).toLocaleDateString("en-GB", {
    timeZone: "Africa/Harare",
    day: "numeric",
    month: "short",
  });
  return start === end ? start : `${start} to ${end}`;
}

/** How many days from today (Harare) until the event's start date */
function daysUntil(iso: string): number {
  const eventDay = new Date(harareDate(iso));
  const todayDay = new Date(harareDate(new Date().toISOString()));
  return Math.round((eventDay.getTime() - todayDay.getTime()) / 86_400_000);
}

/** "Today" / "Tomorrow" / "In N days" / "In progress" label for Next Up card */
function nextUpCountdown(e: CoachEvent, nowMs: number): string {
  if (e.type === "tournament" && new Date(e.starts_at).getTime() < nowMs) {
    return "In progress";
  }
  const d = daysUntil(e.starts_at);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d > 1) return `In ${d} days`;
  return "";
}

// ── Form types ─────────────────────────────────────────────────────────────

interface EventForm {
  type: EventType;
  // match
  opponent: string;
  date: string;
  time: string;
  home_away: HomeAway;
  venue: string;
  competition: string;
  // training / other
  title: string;
  repeats_weekly: boolean;
  repeat_until: string;
  // tournament
  tournament_name: string;
  start_date: string;
  end_date: string;
  grs_may_feature: boolean;
}

const EMPTY_FORM: EventForm = {
  type: "match",
  opponent: "", date: "", time: "10:00",
  home_away: "home", venue: "", competition: "",
  title: "", repeats_weekly: false, repeat_until: "",
  tournament_name: "", start_date: "", end_date: "",
  grs_may_feature: false,
};

function eventToForm(e: CoachEvent): EventForm {
  return {
    type: e.type,
    opponent: e.opponent ?? "",
    date: harareDate(e.starts_at),
    time: harareTime(e.starts_at),
    home_away: e.home_away ?? "home",
    venue: e.venue ?? "",
    competition: e.competition ?? "",
    title: e.type !== "match" && e.type !== "tournament" ? e.title : "",
    repeats_weekly: e.repeats_weekly ?? false,
    repeat_until: e.repeat_until ?? "",
    tournament_name: e.type === "tournament" ? e.title : "",
    start_date: e.type === "tournament" ? harareDate(e.starts_at) : "",
    end_date: e.type === "tournament" && e.ends_at ? harareDate(e.ends_at) : "",
    grs_may_feature: e.grs_may_feature ?? false,
  };
}

// ── Build POST / PATCH bodies ──────────────────────────────────────────────

function buildPostBody(form: EventForm): Record<string, unknown> {
  if (form.type === "match") {
    return {
      type: "match",
      title: `vs ${form.opponent}`,
      opponent: form.opponent,
      starts_at: toHarareISO(form.date, form.time),
      home_away: form.home_away,
      ...(form.venue ? { venue: form.venue } : {}),
      ...(form.competition ? { competition: form.competition } : {}),
      grs_may_feature: form.grs_may_feature,
    };
  }
  if (form.type === "training") {
    return {
      type: "training",
      title: form.title,
      starts_at: toHarareISO(form.date, form.time),
      ...(form.venue ? { venue: form.venue } : {}),
      repeats_weekly: form.repeats_weekly,
      ...(form.repeats_weekly && form.repeat_until ? { repeat_until: form.repeat_until } : {}),
    };
  }
  if (form.type === "tournament") {
    return {
      type: "tournament",
      title: form.tournament_name,
      starts_at: `${form.start_date}T00:00:00+02:00`,
      ends_at: `${form.end_date}T23:59:00+02:00`,
      ...(form.venue ? { venue: form.venue } : {}),
      grs_may_feature: form.grs_may_feature,
    };
  }
  // other — no ends_at
  return {
    type: "other",
    title: form.title,
    starts_at: toHarareISO(form.date, form.time),
    ...(form.venue ? { venue: form.venue } : {}),
  };
}

function buildPatchBody(form: EventForm, original: CoachEvent): Record<string, unknown> {
  const body: Record<string, unknown> = { type: form.type };

  if (form.type === "match") {
    body.title = `vs ${form.opponent}`;
    body.opponent = form.opponent;
    body.home_away = form.home_away;
    // Send null to clear optional fields; omit means "no change" on many APIs,
    // so we always send them so emptying a field actually clears it.
    body.venue = form.venue || null;
    body.competition = form.competition || null;
    body.grs_may_feature = form.grs_may_feature;
    if (form.date !== harareDate(original.starts_at) || form.time !== harareTime(original.starts_at)) {
      body.starts_at = toHarareISO(form.date, form.time);
    }
  } else if (form.type === "training") {
    body.title = form.title;
    body.venue = form.venue || null;
    body.repeats_weekly = form.repeats_weekly;
    // Send null to clear repeat_until when toggled off or emptied
    body.repeat_until = (form.repeats_weekly && form.repeat_until) ? form.repeat_until : null;
    if (form.date !== harareDate(original.starts_at) || form.time !== harareTime(original.starts_at)) {
      body.starts_at = toHarareISO(form.date, form.time);
    }
  } else if (form.type === "tournament") {
    body.title = form.tournament_name;
    body.venue = form.venue || null;
    body.grs_may_feature = form.grs_may_feature;
    if (form.start_date !== harareDate(original.starts_at)) {
      body.starts_at = `${form.start_date}T00:00:00+02:00`;
    }
    const origEnd = original.ends_at ? harareDate(original.ends_at) : "";
    if (form.end_date !== origEnd) {
      body.ends_at = `${form.end_date}T23:59:00+02:00`;
    }
  } else {
    body.title = form.title;
    body.venue = form.venue || null;
    if (form.date !== harareDate(original.starts_at) || form.time !== harareTime(original.starts_at)) {
      body.starts_at = toHarareISO(form.date, form.time);
    }
  }
  return body;
}

// ── Style helpers — sheet (light cream theme) ──────────────────────────────

function inputCls(hasErr?: boolean): string {
  return [
    "w-full rounded-xl px-3 text-base outline-none",
    "focus:ring-2 focus:ring-[#14532d] min-h-[48px]",
    "bg-white text-[#17170f] placeholder:text-[#8a8575]",
    "[color-scheme:light]",
    hasErr
      ? "border-2 border-[#b91c1c]"
      : "border-2 border-[#cfc9b6]",
  ].join(" ");
}

const labelCls = "block mb-1.5 text-[13px] font-bold text-[#3d3d33]";

// ── Sub-components (outside main to keep stable references) ───────────────

function TypeTag({ type }: { type: EventType }) {
  const m = TYPE_META[type];
  return (
    <span
      className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-none whitespace-nowrap"
      style={{ backgroundColor: m.bg, color: m.color }}
    >
      {m.label}
    </span>
  );
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1 text-xs font-semibold" style={{ color: "#b91c1c" }}>{msg}</p>;
}

interface EventRowProps {
  e: CoachEvent;
  nowMs: number;
  onEdit: (e: CoachEvent) => void;
  onLogResult: (e: CoachEvent) => void;
}

function EventRow({ e, nowMs, onEdit, onLogResult }: EventRowProps) {
  const isPastUnplayed =
    e.type === "match" &&
    e.status !== "played" &&
    new Date(e.starts_at).getTime() < nowMs;

  // Sub-line text
  let subLine: string;
  if (e.type === "tournament") {
    subLine = formatTournamentRange(e);
    if (e.venue) subLine += ` · ${e.venue}`;
  } else {
    subLine = formatDisplayTime(e.starts_at);
    if (e.venue) subLine += ` · ${e.venue}`;
    if (e.home_away) {
      subLine += ` · ${e.home_away.charAt(0).toUpperCase()}${e.home_away.slice(1)}`;
    }
    if (e.competition) subLine += ` · ${e.competition}`;
  }

  return (
    <div
      className="rounded-2xl"
      style={{
        backgroundColor: "rgba(255,255,255,0.10)",
        padding: "10px 14px",
      }}
    >
      {/* Main row: date block + title + right actions */}
      <div className="flex items-center gap-3">
        {/* Left: date block */}
        <div
          className="flex flex-col items-center justify-center shrink-0"
          style={{ width: 48 }}
        >
          <span
            className="font-bold uppercase leading-none"
            style={{ fontSize: 11, color: "#c5e3cc" }}
          >
            {rowWeekday(e.starts_at)}
          </span>
          <span
            className="font-extrabold text-white leading-tight"
            style={{ fontSize: 22 }}
          >
            {rowDay(e.starts_at)}
          </span>
        </div>

        {/* Middle: title + sub-line */}
        <div className="flex-1 min-w-0">
          <p className="font-bold text-white leading-snug break-words" style={{ fontSize: 15 }}>
            {e.title}
          </p>
          <p className="mt-0.5 break-words" style={{ fontSize: 13, color: "#c5e3cc" }}>
            {subLine}
          </p>
        </div>

        {/* Right: type tag + edit chevron only */}
        <div className="flex items-center gap-1 shrink-0">
          <TypeTag type={e.type} />
          <button
            onClick={() => onEdit(e)}
            className="flex items-center justify-center rounded-lg p-2 min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(255,255,255,0.08)]"
            style={{ color: "#c5e3cc" }}
            aria-label="Edit event"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Log result button — own line, aligned with text column */}
      {isPastUnplayed && (
        <div className="mt-2" style={{ paddingLeft: 60 }}>
          <button
            onClick={() => onLogResult(e)}
            className="w-full rounded-lg text-xs font-bold transition-colors"
            style={{
              backgroundColor: "#2ecc71",
              color: "#0b2e18",
              height: 44,
            }}
          >
            Log result
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

type SheetMode = "closed" | "add" | "edit" | "log-result";
type Filter = "all" | "match" | "training" | "tournament";

export default function CoachSchedulePage() {
  const user  = useAuthStore((s) => s.user);
  const qc    = useQueryClient();

  // Sheet state
  const [sheetMode,    setSheetMode]    = useState<SheetMode>("closed");
  const [editingEvent, setEditingEvent] = useState<CoachEvent | null>(null);
  const [form,         setForm]         = useState<EventForm>(EMPTY_FORM);
  const [formErrors,   setFormErrors]   = useState<Record<string, string>>({});
  const [sheetError,   setSheetError]   = useState("");

  // Log result state
  const [logResultEvent, setLogResultEvent] = useState<CoachEvent | null>(null);
  const [logForm,        setLogForm]        = useState<LogResultForm>(EMPTY_LOG);
  const [logFormErrors,  setLogFormErrors]  = useState<Record<string, string>>({});
  const [logSheetError,  setLogSheetError]  = useState("");
  const [pendingLink,    setPendingLink]    = useState<PendingLink | null>(null);

  // Confirm states
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Make-card prompt banner (after create of Match/Tournament)
  const [makeCardBanner, setMakeCardBanner] = useState<{ id: string; date: string } | null>(null);

  // Auto-hide banner after 15 s
  useEffect(() => {
    if (!makeCardBanner) return;
    const timer = setTimeout(() => setMakeCardBanner(null), 15_000);
    return () => clearTimeout(timer);
  }, [makeCardBanner]);

  // Filter
  const [filter, setFilter] = useState<Filter>("all");

  // Date range: today-30 to today+89 (max 120)
  const nowMs   = Date.now();
  const fromStr = new Date(nowMs - 30 * 86_400_000).toISOString().slice(0, 10);
  const toStr   = new Date(nowMs + 89 * 86_400_000).toISOString().slice(0, 10);

  // ── Query
  const {
    data: eventsData,
    isLoading,
    isError,
    refetch,
  } = useQuery<{ data: CoachEvent[] }>({
    queryKey: ["coach-events", fromStr, toStr],
    queryFn: () =>
      api.get(`/coach/events?from=${fromStr}&to=${toStr}`).then((r) => r.data),
    enabled: !!user,
  });

  const allEvents = safeArray<CoachEvent>(eventsData);

  // ── Derived lists
  const upcoming = useMemo(
    () =>
      allEvents
        .filter((e) => {
          if (e.status !== "scheduled") return false;
          if (new Date(e.starts_at).getTime() >= nowMs) return true;
          // Tournament in progress: started but ends_at is still in the future
          return e.type === "tournament" && !!e.ends_at && new Date(e.ends_at).getTime() >= nowMs;
        })
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEvents],
  );

  const pastUnplayed = useMemo(
    () =>
      allEvents
        .filter(
          (e) =>
            e.type === "match" &&
            e.status !== "played" &&
            new Date(e.starts_at).getTime() < nowMs,
        )
        .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEvents],
  );

  const nextUp = upcoming[0] ?? null;

  const filteredRest = useMemo(() => {
    const rest = upcoming.slice(1);
    return filter === "all" ? rest : rest.filter((e) => e.type === filter);
  }, [upcoming, filter]);

  // ── Mutations
  const saveEvent = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      editingEvent
        ? api.patch(`/coach/events/${editingEvent.id}`, body)
        : api.post("/coach/events", body),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["coach-events"] });
      // Show "Make card" banner only after a CREATE of a match or tournament
      if (!editingEvent && (form.type === "match" || form.type === "tournament")) {
        const ev = res.data?.data ?? res.data;
        const id: string | undefined = ev?.id;
        const startsAt: string | undefined = ev?.starts_at;
        if (id && startsAt) {
          setMakeCardBanner({ id, date: harareDate(startsAt) });
        }
      }
      closeSheet();
    },
    onError: () => setSheetError("Could not save. Please try again."),
  });

  const cancelEvent = useMutation({
    mutationFn: (id: string) => api.patch(`/coach/events/${id}/cancel`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-events"] });
      setCancelConfirmId(null);
      closeSheet();
    },
    onError: () => setSheetError("Could not cancel. Please try again."),
  });

  const deleteEvent = useMutation({
    mutationFn: (id: string) => api.delete(`/coach/events/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-events"] });
      setDeleteConfirmId(null);
      closeSheet();
    },
    onError: () => setSheetError("Could not delete. Please try again."),
  });

  // POST to /matches — same path as Match Record page
  const logResult = useMutation({
    mutationFn: (body: LogResultForm) => api.post("/matches", body),
    onSuccess: (res) => {
      // Laravel POST typically returns { data: { id, ... } } or { id, ... }
      const newId: string | undefined = res.data?.data?.id ?? res.data?.id;
      if (!newId || !logResultEvent) {
        setLogSheetError("Result saved but could not read the match ID. Check Match Record.");
        return;
      }
      linkMatch.mutate({ eventId: logResultEvent.id, matchId: newId });
    },
    onError: () => setLogSheetError("Could not save result. Please try again."),
  });

  const linkMatch = useMutation({
    mutationFn: ({ eventId, matchId }: { eventId: string; matchId: string }) =>
      api.patch(`/coach/events/${eventId}/link-match`, { match_id: matchId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-events"] });
      qc.invalidateQueries({ queryKey: ["coach-matches"] });
      setPendingLink(null);
      closeLogSheet();
    },
    onError: (_err, vars) => {
      // Do NOT re-POST. Store match id for retry only.
      setPendingLink({ eventId: vars.eventId, matchId: vars.matchId });
      setLogSheetError("");
      closeLogSheet();
    },
  });

  // ── Validation
  function validateForm(): boolean {
    const errs: Record<string, string> = {};
    if (form.type === "match") {
      if (!form.opponent.trim()) errs.opponent = "Opponent is required";
      if (!form.date)            errs.date     = "Date is required";
      if (!form.time)            errs.time     = "Time is required";
    } else if (form.type === "training") {
      if (!form.title.trim()) errs.title = "Session title is required";
      if (!form.date)         errs.date  = "Date is required";
      if (!form.time)         errs.time  = "Time is required";
    } else if (form.type === "tournament") {
      if (!form.tournament_name.trim()) errs.tournament_name = "Tournament name is required";
      if (!form.start_date)             errs.start_date      = "Start date is required";
      if (!form.end_date)               errs.end_date        = "End date is required";
    } else {
      if (!form.title.trim()) errs.title = "Title is required";
      if (!form.date)         errs.date  = "Date is required";
      if (!form.time)         errs.time  = "Time is required";
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function validateLogForm(): boolean {
    const errs: Record<string, string> = {};
    if (!logForm.opponent.trim()) errs.opponent = "Opponent is required";
    setLogFormErrors(errs);
    return Object.keys(errs).length === 0;
  }

  // ── Handlers
  function openAdd() {
    setForm(EMPTY_FORM);
    setFormErrors({});
    setSheetError("");
    setEditingEvent(null);
    setCancelConfirmId(null);
    setDeleteConfirmId(null);
    setSheetMode("add");
  }

  function openEdit(e: CoachEvent) {
    setForm(eventToForm(e));
    setFormErrors({});
    setSheetError("");
    setEditingEvent(e);
    setCancelConfirmId(null);
    setDeleteConfirmId(null);
    setSheetMode("edit");
  }

  function closeSheet() {
    setSheetMode("closed");
    setEditingEvent(null);
    setFormErrors({});
    setSheetError("");
    setCancelConfirmId(null);
    setDeleteConfirmId(null);
  }

  function closeLogSheet() {
    setSheetMode("closed");
    setLogResultEvent(null);
    setLogForm(EMPTY_LOG);
    setLogFormErrors({});
    setLogSheetError("");
  }

  function openLogResult(e: CoachEvent) {
    setLogResultEvent(e);
    setLogForm({
      ...EMPTY_LOG,
      opponent: e.opponent ?? e.title ?? "",
      venue:    e.home_away ?? "home",
      match_date: harareDate(e.starts_at),
    });
    setLogFormErrors({});
    setLogSheetError("");
    setSheetMode("log-result");
  }

  function handleSaveEvent() {
    if (!validateForm()) return;
    setSheetError("");
    const body = editingEvent
      ? buildPatchBody(form, editingEvent)
      : buildPostBody(form);
    saveEvent.mutate(body);
  }

  function handleSaveResult() {
    if (!validateLogForm()) return;
    setLogSheetError("");
    logResult.mutate(logForm);
  }

  function handleRetryLink() {
    if (!pendingLink) return;
    linkMatch.mutate(pendingLink);
  }

  if (!user) return null;

  const sheetOpen = sheetMode !== "closed";

  // ── Render
  return (
    <div className="min-h-screen" style={{ backgroundColor: "#1a5c2a" }}>

      {/* Pending link retry banner — block (not sticky) so it sits above the header */}
      {pendingLink && (
        <div
          className="px-4 py-2"
          style={{ backgroundColor: "#b45309" }}
        >
          <div className="flex items-center justify-between gap-3 max-w-2xl mx-auto">
            <p className="text-xs font-semibold text-white">
              Result saved, but could not link it to the event. Tap to retry.
            </p>
            <button
              onClick={handleRetryLink}
              disabled={linkMatch.isPending}
              className="rounded-lg px-3 py-1.5 text-xs font-bold min-h-[44px] transition-opacity disabled:opacity-60"
              style={{ backgroundColor: "#fff", color: "#92400e" }}
            >
              {linkMatch.isPending ? "Retrying..." : "Retry"}
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <header
        className="sticky top-0 z-20"
        style={{
          backgroundColor: "#1a5c2a",
          borderBottom: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <div
          className="flex items-center justify-between px-4 max-w-2xl mx-auto"
          style={{ minHeight: 56 }}
        >
          <div className="flex items-center gap-2 ml-10 lg:ml-0">
            <Link
              href="/coach"
              className="flex items-center justify-center rounded-xl min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(255,255,255,0.08)]"
              style={{ color: "#c8edd0" }}
              aria-label="Back to hub"
            >
              <ArrowLeft size={20} />
            </Link>
            <div>
              <h1 className="text-lg font-black text-white leading-none">Fixtures</h1>
              <p className="text-xs" style={{ color: "#c8edd0" }}>
                Matches, training and tournaments
              </p>
            </div>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold min-h-[44px] transition-colors"
            style={{ backgroundColor: "#2ecc71", color: "#0b2e18" }}
          >
            <Plus size={16} />
            Add
          </button>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pb-24 pt-4 space-y-4">

        {/* Make-card prompt banner (after create of Match/Tournament) */}
        {makeCardBanner && (
          <div
            className="rounded-2xl flex items-center justify-between gap-3 px-4 py-3"
            style={{ backgroundColor: "#f7f3e8" }}
          >
            <p className="text-sm font-semibold" style={{ color: "#17170f" }}>
              Event saved. Make a card for it?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/coach/schedule/make-card?eventId=${makeCardBanner.id}&date=${makeCardBanner.date}`}
                className="rounded-xl px-3 text-sm font-bold flex items-center transition-colors"
                style={{ backgroundColor: "#14532d", color: "#ffffff", minHeight: 44 }}
              >
                Make card
              </Link>
              <button
                onClick={() => setMakeCardBanner(null)}
                className="flex items-center justify-center rounded-xl transition-colors hover:bg-[rgba(0,0,0,0.06)]"
                style={{ color: "#3d3d33", fontSize: 20, minHeight: 44, minWidth: 44 }}
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* Loading skeletons */}
        {isLoading && (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl"
                style={{ backgroundColor: "rgba(255,255,255,0.10)" }}
              />
            ))}
          </div>
        )}

        {/* Error state */}
        {isError && !isLoading && (
          <div
            className="rounded-xl px-4 py-4 text-sm font-semibold"
            style={{ backgroundColor: "#3d1010", color: "#fca5a5" }}
          >
            Could not load fixtures. Check your connection and{" "}
            <button
              onClick={() => refetch()}
              className="underline font-bold"
              style={{ color: "#fca5a5" }}
            >
              refresh
            </button>
            .
          </div>
        )}

        {!isLoading && !isError && (
          <>
            {/* ── Next up card */}
            {nextUp ? (
              <div
                style={{
                  backgroundColor: "#f7f3e8",
                  borderRadius: 20,
                  padding: 18,
                }}
              >
                {/* Top row: pill + countdown */}
                <div className="flex items-center justify-between mb-3">
                  <span
                    className="rounded-full font-bold"
                    style={{
                      backgroundColor: "#2ecc71",
                      color: "#0b2e18",
                      fontSize: 12,
                      padding: "4px 12px",
                    }}
                  >
                    {nextUp.type === "match" ? "Next match" : "Next event"}
                  </span>
                  <span
                    className="font-semibold"
                    style={{ fontSize: 13, color: "#14532d" }}
                  >
                    {nextUpCountdown(nextUp, nowMs)}
                  </span>
                </div>

                {/* Title */}
                <p
                  className="font-extrabold leading-tight"
                  style={{ fontSize: 21, color: "#17170f" }}
                >
                  {nextUp.title}
                </p>

                {/* Date / time line */}
                <p className="mt-1" style={{ fontSize: 14, color: "#3d3d33" }}>
                  {nextUp.type === "tournament"
                    ? formatTournamentRange(nextUp)
                    : `${formatNextUpDate(nextUp.starts_at)}, ${formatDisplayTime(nextUp.starts_at)}${nextUp.home_away ? ` · ${nextUp.home_away.charAt(0).toUpperCase()}${nextUp.home_away.slice(1)}` : ""}`}
                </p>

                {/* Venue line */}
                {nextUp.venue && (
                  <p className="mt-0.5" style={{ fontSize: 14, color: "#3d3d33" }}>
                    {nextUp.venue}
                  </p>
                )}

                {/* Edit + Make card buttons */}
                <div className="flex gap-2 mt-4">
                  <button
                    onClick={() => openEdit(nextUp)}
                    className="flex items-center justify-center font-bold text-white transition-colors"
                    style={{
                      flex: "0 0 60%",
                      backgroundColor: "#14532d",
                      borderRadius: 12,
                      height: 44,
                      fontSize: 15,
                    }}
                  >
                    Edit
                  </button>
                  <Link
                    href={`/coach/schedule/make-card?eventId=${nextUp.id}&date=${nextUp.occurrence_date ?? harareDate(nextUp.starts_at)}`}
                    className="flex flex-1 items-center justify-center gap-1.5 font-bold transition-colors"
                    style={{
                      backgroundColor: "rgba(20,83,45,0.15)",
                      color: "#14532d",
                      border: "2px solid #14532d",
                      borderRadius: 12,
                      height: 44,
                      fontSize: 13,
                      textDecoration: "none",
                    }}
                  >
                    <Share2 size={14} />
                    Make card
                  </Link>
                </div>
              </div>
            ) : (
              <div
                className="px-5 py-10 text-center"
                style={{
                  backgroundColor: "rgba(255,255,255,0.08)",
                  borderRadius: 20,
                  border: "1px dashed rgba(255,255,255,0.22)",
                }}
              >
                <CalendarDays size={28} className="mx-auto mb-3" style={{ color: "#c5e3cc" }} />
                <p className="font-bold text-white">No fixtures yet</p>
                <p className="mt-1 mb-5" style={{ fontSize: 14, color: "#c5e3cc" }}>
                  Add your first match, training session or tournament.
                </p>
                <button
                  onClick={openAdd}
                  className="rounded-xl px-5 py-2.5 text-sm font-bold min-h-[44px] text-white"
                  style={{ backgroundColor: "#14532d" }}
                >
                  Add event
                </button>
              </div>
            )}

            {/* ── Filter chips — always visible */}
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
              {(["all", "match", "training", "tournament"] as const).map((f) => {
                const active = filter === f;
                return (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className="rounded-full whitespace-nowrap shrink-0 min-h-[44px] transition-colors"
                    style={{
                      fontSize: 13,
                      padding: "9px 16px",
                      fontWeight: active ? 700 : 600,
                      backgroundColor: active ? "#ffffff" : "rgba(255,255,255,0.12)",
                      color: active ? "#0b2e18" : "#ffffff",
                    }}
                  >
                    {f === "all" ? "All" : TYPE_META[f].label}
                  </button>
                );
              })}
            </div>

            {/* ── Share this week */}
            <div className="flex justify-end">
              <Link
                href="/coach/schedule/make-card?mode=week"
                className="flex items-center gap-1.5 rounded-full font-semibold transition-colors min-h-[36px]"
                style={{
                  fontSize: 12,
                  padding: "6px 14px",
                  backgroundColor: "rgba(255,255,255,0.10)",
                  color: "#c5e3cc",
                  textDecoration: "none",
                }}
              >
                <Share2 size={12} />
                Share this week
              </Link>
            </div>

            {/* ── Coming up section label */}
            {filteredRest.length > 0 && (
              <p
                className="font-bold uppercase"
                style={{
                  fontSize: 12,
                  letterSpacing: "1px",
                  color: "#c5e3cc",
                  marginTop: 4,
                }}
              >
                Coming up
              </p>
            )}

            {/* ── Coming up flat list */}
            {filteredRest.length === 0 && upcoming.length > 1 && (
              <p className="text-sm text-center py-4" style={{ color: "#c5e3cc" }}>
                No events match this filter.
              </p>
            )}

            {filteredRest.length > 0 && (
              <div className="space-y-2">
                {filteredRest.map((e) => (
                  <EventRow
                    key={`${e.id}-${e.occurrence_date ?? e.starts_at}`}
                    e={e}
                    nowMs={nowMs}
                    onEdit={openEdit}
                    onLogResult={openLogResult}
                  />
                ))}
              </div>
            )}

            {/* ── Past unplayed matches */}
            {pastUnplayed.length > 0 && (
              <div>
                <p
                  className="font-bold uppercase mb-2"
                  style={{ fontSize: 12, letterSpacing: "1px", color: "#c5e3cc" }}
                >
                  Past — log missing results
                </p>
                <div className="space-y-2">
                  {pastUnplayed.map((e) => (
                    <EventRow
                      key={`${e.id}-${e.occurrence_date ?? e.starts_at}`}
                      e={e}
                      nowMs={nowMs}
                      onEdit={openEdit}
                      onLogResult={openLogResult}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* ── Footer link */}
            <p className="text-sm text-center py-2" style={{ color: "#c5e3cc" }}>
              Past results are in{" "}
              <Link
                href="/coach/matches"
                className="underline font-semibold"
                style={{ color: "#2ecc71" }}
              >
                Match Record
              </Link>
            </p>
          </>
        )}
      </div>

      {/* ── Backdrop */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-[60]"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={closeSheet}
        />
      )}

      {/* ── Add / Edit sheet */}
      {(sheetMode === "add" || sheetMode === "edit") && (
        <div
          className="fixed bottom-0 left-0 right-0 z-[70] schedule-sheet"
          style={{
            backgroundColor: "#f7f3e8",
            borderRadius: "24px 24px 0 0",
            maxHeight: "90vh",
            overflowY: "auto",
          }}
        >
          <div className="max-w-2xl mx-auto px-4 pt-4 pb-10 space-y-4">

            {/* Drag handle */}
            <div className="flex justify-center">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "#c9c3b0" }}
              />
            </div>

            {/* Sheet header */}
            <div className="flex items-center justify-between">
              <h2
                className="font-extrabold leading-none"
                style={{ fontSize: 22, color: "#17170f" }}
              >
                {sheetMode === "edit" ? "Edit event" : "Add event"}
              </h2>
              <button
                onClick={closeSheet}
                className="flex items-center justify-center rounded-xl min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(0,0,0,0.06)]"
                style={{ color: "#3d3d33", fontSize: 22 }}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Weekly series notice */}
            {sheetMode === "edit" && editingEvent?.repeats_weekly && (
              <div
                className="rounded-xl px-4 py-3 text-sm font-semibold"
                style={{
                  backgroundColor: "#e8f4ee",
                  color: "#14532d",
                  border: "1px solid #14532d",
                }}
              >
                Changes apply to every session in this series.
              </div>
            )}

            {/* Type tabs */}
            <div
              className="flex gap-1 p-1"
              style={{
                backgroundColor: "#e7e1cf",
                borderRadius: 14,
                padding: 4,
              }}
            >
              {(["match", "training", "tournament", "other"] as EventType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setForm((f) => ({ ...f, type: t, grs_may_feature: (t === "match" || t === "tournament") ? f.grs_may_feature : false })); setFormErrors({}); }}
                  className="flex-1 rounded-lg py-2.5 text-xs font-bold capitalize min-h-[44px] transition-colors"
                  style={
                    form.type === t
                      ? { backgroundColor: "#14532d", color: "#ffffff" }
                      : { color: "#3d3d33", backgroundColor: "transparent" }
                  }
                >
                  {TYPE_META[t].label}
                </button>
              ))}
            </div>

            {/* ── Match fields */}
            {form.type === "match" && (
              <>
                <div>
                  <label className={labelCls}>
                    Opponent <span style={{ color: "#b91c1c" }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dynamos FC"
                    value={form.opponent}
                    onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
                    className={inputCls(!!formErrors.opponent)}
                  />
                  <FieldError msg={formErrors.opponent} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>
                      Date <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                      className={inputCls(!!formErrors.date)}
                    />
                    <FieldError msg={formErrors.date} />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Time <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="time"
                      value={form.time}
                      onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                      className={inputCls(!!formErrors.time)}
                    />
                    <FieldError msg={formErrors.time} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Location</label>
                  <div className="flex gap-2">
                    {(["home", "away", "neutral"] as HomeAway[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, home_away: v }))}
                        className="flex-1 rounded-xl py-2.5 text-sm font-semibold capitalize min-h-[44px] transition-colors"
                        style={
                          form.home_away === v
                            ? { backgroundColor: "#14532d", color: "#ffffff" }
                            : {
                                backgroundColor: "#ffffff",
                                color: "#17170f",
                                border: "2px solid #cfc9b6",
                              }
                        }
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className={labelCls}>
                    Venue{" "}
                    <span className="font-normal" style={{ color: "#8a8575" }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rufaro Stadium"
                    value={form.venue}
                    onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
                    className={inputCls()}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    Competition{" "}
                    <span className="font-normal" style={{ color: "#8a8575" }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Castle Lager PSL"
                    value={form.competition}
                    onChange={(e) => setForm((f) => ({ ...f, competition: e.target.value }))}
                    className={inputCls()}
                  />
                </div>
              </>
            )}

            {/* ── Training fields */}
            {form.type === "training" && (
              <>
                <div>
                  <label className={labelCls}>
                    Session title <span style={{ color: "#b91c1c" }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Finishing drill"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className={inputCls(!!formErrors.title)}
                  />
                  <FieldError msg={formErrors.title} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>
                      Date <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                      className={inputCls(!!formErrors.date)}
                    />
                    <FieldError msg={formErrors.date} />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Time <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="time"
                      value={form.time}
                      onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                      className={inputCls(!!formErrors.time)}
                    />
                    <FieldError msg={formErrors.time} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>
                    Venue{" "}
                    <span className="font-normal" style={{ color: "#8a8575" }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Training ground"
                    value={form.venue}
                    onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
                    className={inputCls()}
                  />
                </div>
                <div
                  className="flex items-center justify-between rounded-xl px-4 min-h-[48px]"
                  style={{
                    border: "2px solid #cfc9b6",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <span className="text-sm font-semibold" style={{ color: "#17170f" }}>
                    Repeats every week
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, repeats_weekly: !f.repeats_weekly, grs_may_feature: !f.repeats_weekly ? false : f.grs_may_feature }))}
                    className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                    style={{ backgroundColor: form.repeats_weekly ? "#14532d" : "#cfc9b6" }}
                    aria-pressed={form.repeats_weekly}
                    aria-label="Repeat weekly toggle"
                  >
                    <span
                      className="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                      style={{ transform: form.repeats_weekly ? "translateX(24px)" : "translateX(4px)" }}
                    />
                  </button>
                </div>
                {form.repeats_weekly && (
                  <div>
                    <label className={labelCls}>
                      End date{" "}
                      <span className="font-normal" style={{ color: "#8a8575" }}>
                        (optional)
                      </span>
                    </label>
                    <input
                      type="date"
                      value={form.repeat_until}
                      onChange={(e) => setForm((f) => ({ ...f, repeat_until: e.target.value }))}
                      className={inputCls()}
                    />
                  </div>
                )}
              </>
            )}

            {/* ── Tournament fields */}
            {form.type === "tournament" && (
              <>
                <div>
                  <label className={labelCls}>
                    Tournament name <span style={{ color: "#b91c1c" }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Zim Cup 2026"
                    value={form.tournament_name}
                    onChange={(e) => setForm((f) => ({ ...f, tournament_name: e.target.value }))}
                    className={inputCls(!!formErrors.tournament_name)}
                  />
                  <FieldError msg={formErrors.tournament_name} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>
                      Start date <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={form.start_date}
                      onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                      className={inputCls(!!formErrors.start_date)}
                    />
                    <FieldError msg={formErrors.start_date} />
                  </div>
                  <div>
                    <label className={labelCls}>
                      End date <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={form.end_date}
                      onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                      className={inputCls(!!formErrors.end_date)}
                    />
                    <FieldError msg={formErrors.end_date} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>
                    Venue{" "}
                    <span className="font-normal" style={{ color: "#8a8575" }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. National Sports Stadium"
                    value={form.venue}
                    onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
                    className={inputCls()}
                  />
                </div>
              </>
            )}

            {/* ── Other fields */}
            {form.type === "other" && (
              <>
                <div>
                  <label className={labelCls}>
                    Title <span style={{ color: "#b91c1c" }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Kit collection"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className={inputCls(!!formErrors.title)}
                  />
                  <FieldError msg={formErrors.title} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>
                      Date <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                      className={inputCls(!!formErrors.date)}
                    />
                    <FieldError msg={formErrors.date} />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Time <span style={{ color: "#b91c1c" }}>*</span>
                    </label>
                    <input
                      type="time"
                      value={form.time}
                      onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                      className={inputCls(!!formErrors.time)}
                    />
                    <FieldError msg={formErrors.time} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>
                    Venue{" "}
                    <span className="font-normal" style={{ color: "#8a8575" }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Club office"
                    value={form.venue}
                    onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
                    className={inputCls()}
                  />
                </div>
              </>
            )}

            {/* ── GRS feature opt-in (match / tournament only, not weekly-repeating) */}
            {(form.type === "match" || form.type === "tournament") && !form.repeats_weekly && (
              <div
                className="rounded-xl px-4 py-3"
                style={{ border: "2px solid #cfc9b6", backgroundColor: "#ffffff" }}
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.grs_may_feature}
                    onChange={(e) => setForm((f) => ({ ...f, grs_may_feature: e.target.checked }))}
                    className="mt-0.5 accent-[#14532d]"
                    style={{ width: 18, height: 18, flexShrink: 0 }}
                  />
                  <span className="text-sm font-semibold" style={{ color: "#17170f" }}>
                    Let GRS feature this fixture on its social media pages (shows date, time and venue)
                  </span>
                </label>
                <p className="mt-1.5 text-xs" style={{ color: "#8a8575", paddingLeft: 30 }}>
                  You can untick this any time. GRS never posts your training sessions.
                </p>
              </div>
            )}

            {/* Sheet-level error */}
            {sheetError && (
              <p className="text-sm font-semibold" style={{ color: "#b91c1c" }}>
                {sheetError}
              </p>
            )}

            {/* Save / Cancel */}
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSaveEvent}
                disabled={saveEvent.isPending}
                className="flex-1 flex items-center justify-center gap-2 font-bold text-white transition-opacity disabled:opacity-60"
                style={{
                  backgroundColor: "#14532d",
                  borderRadius: 14,
                  height: 52,
                  fontSize: 17,
                }}
              >
                {saveEvent.isPending ? (
                  <><Loader2 size={16} className="animate-spin" /> Saving…</>
                ) : (
                  "Save"
                )}
              </button>
              <button
                onClick={closeSheet}
                className="rounded-xl px-5 font-semibold min-h-[44px] transition-colors"
                style={{
                  backgroundColor: "transparent",
                  color: "#14532d",
                  border: "2px solid #14532d",
                  fontSize: 15,
                }}
              >
                Cancel
              </button>
            </div>

            {/* Make card link — edit mode only, not for cancelled/played */}
            {sheetMode === "edit" && editingEvent &&
              editingEvent.status !== "cancelled" &&
              editingEvent.status !== "played" && (
              <div className="flex justify-center pt-1">
                <Link
                  href={`/coach/schedule/make-card?eventId=${editingEvent.id}&date=${editingEvent.occurrence_date ?? harareDate(editingEvent.starts_at)}`}
                  className="flex items-center gap-1.5 text-sm font-semibold transition-colors"
                  style={{ color: "#14532d", textDecoration: "none" }}
                  onClick={closeSheet}
                >
                  <Share2 size={14} />
                  Make a card for this event →
                </Link>
              </div>
            )}

            {/* Cancel / Delete — edit mode only */}
            {sheetMode === "edit" && editingEvent && (
              <div
                className="border-t pt-4 space-y-1"
                style={{ borderColor: "#e3ddd0" }}
              >
                {/* Cancel event */}
                {cancelConfirmId === editingEvent.id ? (
                  <div
                    className="rounded-xl px-4 py-4 space-y-3"
                    style={{ backgroundColor: "#fde8e8" }}
                  >
                    <p className="text-sm font-semibold" style={{ color: "#7f1d1d" }}>
                      {editingEvent.repeats_weekly
                        ? "This is a weekly repeating session. Cancelling will cancel the whole series, not just this date. Proceed?"
                        : "Cancel this event?"}
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => cancelEvent.mutate(editingEvent.id)}
                        disabled={cancelEvent.isPending}
                        className="rounded-xl px-4 py-2.5 text-sm font-bold min-h-[44px] transition-opacity disabled:opacity-60 text-white"
                        style={{ backgroundColor: "#b91c1c" }}
                      >
                        {cancelEvent.isPending ? "Cancelling…" : "Yes, cancel"}
                      </button>
                      <button
                        onClick={() => setCancelConfirmId(null)}
                        className="rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px]"
                        style={{
                          backgroundColor: "transparent",
                          color: "#b91c1c",
                          border: "2px solid #b91c1c",
                        }}
                      >
                        Go back
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setCancelConfirmId(editingEvent.id)}
                    className="w-full text-left rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px] transition-colors hover:bg-[rgba(185,28,28,0.06)]"
                    style={{ color: "#b91c1c" }}
                  >
                    Cancel event
                  </button>
                )}

                {/* Delete event */}
                {deleteConfirmId === editingEvent.id ? (
                  <div
                    className="rounded-xl px-4 py-4 space-y-3"
                    style={{ backgroundColor: "#fde8e8" }}
                  >
                    <p className="text-sm font-semibold" style={{ color: "#7f1d1d" }}>
                      Delete this event permanently?
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => deleteEvent.mutate(editingEvent.id)}
                        disabled={deleteEvent.isPending}
                        className="rounded-xl px-4 py-2.5 text-sm font-bold min-h-[44px] transition-opacity disabled:opacity-60 text-white"
                        style={{ backgroundColor: "#b91c1c" }}
                      >
                        {deleteEvent.isPending ? "Deleting…" : "Delete"}
                      </button>
                      <button
                        onClick={() => setDeleteConfirmId(null)}
                        className="rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px]"
                        style={{
                          backgroundColor: "transparent",
                          color: "#b91c1c",
                          border: "2px solid #b91c1c",
                        }}
                      >
                        Go back
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeleteConfirmId(editingEvent.id)}
                    className="w-full text-left rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px] transition-colors hover:bg-[rgba(185,28,28,0.06)]"
                    style={{ color: "#b91c1c" }}
                  >
                    Delete event
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Log result sheet */}
      {sheetMode === "log-result" && logResultEvent && (
        <div
          className="fixed bottom-0 left-0 right-0 z-[70] schedule-sheet"
          style={{
            backgroundColor: "#f7f3e8",
            borderRadius: "24px 24px 0 0",
            maxHeight: "90vh",
            overflowY: "auto",
          }}
        >
          <div className="max-w-2xl mx-auto px-4 pt-4 pb-10 space-y-4">

            <div className="flex justify-center">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "#c9c3b0" }}
              />
            </div>

            <div className="flex items-center justify-between">
              <h2
                className="font-extrabold leading-none"
                style={{ fontSize: 22, color: "#17170f" }}
              >
                Log result
              </h2>
              <button
                onClick={closeLogSheet}
                className="flex items-center justify-center rounded-xl min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(0,0,0,0.06)]"
                style={{ color: "#3d3d33", fontSize: 22 }}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div>
              <label className={labelCls}>Opponent</label>
              <input
                type="text"
                value={logForm.opponent}
                onChange={(e) => setLogForm((f) => ({ ...f, opponent: e.target.value }))}
                className={inputCls(!!logFormErrors.opponent)}
              />
              <FieldError msg={logFormErrors.opponent} />
            </div>

            <div>
              <label className={labelCls}>Date</label>
              <input
                type="date"
                value={logForm.match_date}
                onChange={(e) => setLogForm((f) => ({ ...f, match_date: e.target.value }))}
                className={inputCls()}
              />
            </div>

            <div>
              <label className={labelCls}>Venue</label>
              <div className="flex gap-2">
                {(["home", "away", "neutral"] as HomeAway[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setLogForm((f) => ({ ...f, venue: v }))}
                    className="flex-1 rounded-xl py-2.5 text-sm font-semibold capitalize min-h-[44px] transition-colors"
                    style={
                      logForm.venue === v
                        ? { backgroundColor: "#14532d", color: "#ffffff" }
                        : {
                            backgroundColor: "#ffffff",
                            color: "#17170f",
                            border: "2px solid #cfc9b6",
                          }
                    }
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Our score</label>
                <input
                  type="number"
                  min={0}
                  value={logForm.our_score}
                  onChange={(e) => setLogForm((f) => ({ ...f, our_score: Number(e.target.value) }))}
                  className={inputCls()}
                />
              </div>
              <div>
                <label className={labelCls}>Their score</label>
                <input
                  type="number"
                  min={0}
                  value={logForm.their_score}
                  onChange={(e) => setLogForm((f) => ({ ...f, their_score: Number(e.target.value) }))}
                  className={inputCls()}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Formation</label>
              <select
                value={logForm.formation}
                onChange={(e) => setLogForm((f) => ({ ...f, formation: e.target.value }))}
                className={inputCls()}
              >
                {FORMATIONS.map((f) => (
                  <option key={f} value={f} style={{ backgroundColor: "#ffffff", color: "#17170f" }}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>
                Goalscorers{" "}
                <span className="font-normal" style={{ color: "#8a8575" }}>
                  (optional)
                </span>
              </label>
              <input
                type="text"
                placeholder="e.g. Chikwanda 23', Moyo 67'"
                value={logForm.scorers}
                onChange={(e) => setLogForm((f) => ({ ...f, scorers: e.target.value }))}
                className={inputCls()}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Yellow cards</label>
                <input
                  type="number"
                  min={0}
                  value={logForm.yellow_cards}
                  onChange={(e) => setLogForm((f) => ({ ...f, yellow_cards: Number(e.target.value) }))}
                  className={inputCls()}
                />
              </div>
              <div>
                <label className={labelCls}>Red cards</label>
                <input
                  type="number"
                  min={0}
                  value={logForm.red_cards}
                  onChange={(e) => setLogForm((f) => ({ ...f, red_cards: Number(e.target.value) }))}
                  className={inputCls()}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>
                Notes{" "}
                <span className="font-normal" style={{ color: "#8a8575" }}>
                  (optional)
                </span>
              </label>
              <textarea
                rows={3}
                placeholder="Observations, key moments…"
                value={logForm.notes}
                onChange={(e) => setLogForm((f) => ({ ...f, notes: e.target.value }))}
                className={`${inputCls()} resize-none`}
              />
            </div>

            {logSheetError && (
              <p className="text-sm font-semibold" style={{ color: "#b91c1c" }}>
                {logSheetError}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSaveResult}
                disabled={logResult.isPending || linkMatch.isPending}
                className="flex-1 flex items-center justify-center gap-2 font-bold text-white transition-opacity disabled:opacity-60"
                style={{
                  backgroundColor: "#14532d",
                  borderRadius: 14,
                  height: 52,
                  fontSize: 17,
                }}
              >
                {logResult.isPending || linkMatch.isPending ? (
                  <><Loader2 size={16} className="animate-spin" /> Saving…</>
                ) : (
                  "Save result"
                )}
              </button>
              <button
                onClick={closeLogSheet}
                className="rounded-xl px-5 font-semibold min-h-[44px]"
                style={{
                  backgroundColor: "transparent",
                  color: "#14532d",
                  border: "2px solid #14532d",
                  fontSize: 15,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
