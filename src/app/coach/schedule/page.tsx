"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, CalendarDays, Loader2, ChevronRight } from "lucide-react";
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

function formatDisplayDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Africa/Harare",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDisplayTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: "Africa/Harare",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatGroupHeading(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Africa/Harare",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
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
}

const EMPTY_FORM: EventForm = {
  type: "match",
  opponent: "", date: "", time: "10:00",
  home_away: "home", venue: "", competition: "",
  title: "", repeats_weekly: false, repeat_until: "",
  tournament_name: "", start_date: "", end_date: "",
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

// ── Style helpers (pure — defined outside component) ──────────────────────

function inputCls(hasErr?: boolean): string {
  return [
    "w-full rounded-xl border px-3 py-3 text-sm outline-none",
    "focus:ring-2 focus:ring-[#2ecc71] min-h-[44px]",
    "bg-[#163220] text-white placeholder:text-[#7aab88]",
    "[color-scheme:dark]",
    hasErr ? "border-red-500" : "border-[rgba(255,255,255,0.22)]",
  ].join(" ");
}

const labelCls = "block mb-1.5 text-sm font-semibold text-[#c8edd0]";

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
  return <p className="mt-1 text-xs" style={{ color: "#ef4444" }}>{msg}</p>;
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

  return (
    <div
      className="flex items-start gap-3 rounded-xl px-4 py-3"
      style={{ backgroundColor: "#163220", border: "1px solid rgba(255,255,255,0.1)" }}
    >
      <div className="pt-0.5 shrink-0">
        <TypeTag type={e.type} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-white leading-snug">{e.title}</p>
        <p className="text-xs mt-0.5" style={{ color: "#c8edd0" }}>
          {formatDisplayTime(e.starts_at)}
          {e.venue ? ` · ${e.venue}` : ""}
          {e.home_away ? ` · ${e.home_away.charAt(0).toUpperCase()}${e.home_away.slice(1)}` : ""}
          {e.competition ? ` · ${e.competition}` : ""}
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {isPastUnplayed && (
          <button
            onClick={() => onLogResult(e)}
            className="rounded-lg px-3 py-2 text-xs font-bold min-h-[44px] transition-colors"
            style={{ backgroundColor: "#2ecc71", color: "#0b2e18" }}
          >
            Log result
          </button>
        )}
        <button
          onClick={() => onEdit(e)}
          className="flex items-center justify-center rounded-lg p-2 min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(255,255,255,0.08)]"
          style={{ color: "#c8edd0" }}
          aria-label="Edit event"
        >
          <ChevronRight size={16} />
        </button>
      </div>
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

  const grouped = useMemo(() => {
    const map = new Map<string, CoachEvent[]>();
    for (const e of filteredRest) {
      const key = harareDate(e.starts_at);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(e);
    }
    return Array.from(map.entries());
  }, [filteredRest]);

  // ── Mutations
  const saveEvent = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      editingEvent
        ? api.patch(`/coach/events/${editingEvent.id}`, body)
        : api.post("/coach/events", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-events"] });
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
              <h1 className="text-lg font-black text-white leading-none">Schedule</h1>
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

      <div className="max-w-2xl mx-auto px-4 pb-24 pt-4 space-y-5">

        {/* Loading skeletons */}
        {isLoading && (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-xl"
                style={{ backgroundColor: "#163220" }}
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
            Could not load schedule. Check your connection and{" "}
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
                className="rounded-2xl p-5"
                style={{
                  backgroundColor: "#163220",
                  border: "1px solid rgba(46,204,113,0.3)",
                }}
              >
                <p
                  className="text-[10px] font-black uppercase tracking-widest mb-3"
                  style={{ color: "#2ecc71" }}
                >
                  {nextUp.type === "match" ? "Next Match" : "Next Event"}
                </p>
                <div className="flex items-start gap-2 flex-wrap mb-1">
                  <TypeTag type={nextUp.type} />
                  {nextUp.competition && (
                    <span className="text-xs" style={{ color: "#c8edd0" }}>
                      {nextUp.competition}
                    </span>
                  )}
                </div>
                <p className="text-xl font-black text-white leading-tight mt-2">
                  {nextUp.title}
                </p>
                <p className="text-sm mt-1" style={{ color: "#c8edd0" }}>
                  {formatDisplayDate(nextUp.starts_at)} · {formatDisplayTime(nextUp.starts_at)}
                </p>
                {nextUp.venue && (
                  <p className="text-sm mt-0.5" style={{ color: "#c8edd0" }}>
                    {nextUp.venue}
                    {nextUp.home_away ? ` · ${nextUp.home_away}` : ""}
                  </p>
                )}
                <div className="flex gap-2 mt-4">
                  <button
                    onClick={() => openEdit(nextUp)}
                    className="rounded-xl px-5 py-2.5 text-sm font-bold min-h-[44px] transition-colors"
                    style={{ backgroundColor: "#2ecc71", color: "#0b2e18" }}
                  >
                    Edit
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="rounded-2xl px-5 py-10 text-center"
                style={{
                  backgroundColor: "#163220",
                  border: "1px dashed rgba(255,255,255,0.18)",
                }}
              >
                <CalendarDays size={28} className="mx-auto mb-3" style={{ color: "#c8edd0" }} />
                <p className="font-bold text-white">Nothing scheduled yet</p>
                <p className="text-sm mt-1 mb-5" style={{ color: "#c8edd0" }}>
                  Add your first match, training session or tournament.
                </p>
                <button
                  onClick={openAdd}
                  className="rounded-xl px-5 py-2.5 text-sm font-bold min-h-[44px]"
                  style={{ backgroundColor: "#2ecc71", color: "#0b2e18" }}
                >
                  Add event
                </button>
              </div>
            )}

            {/* ── Filter chips */}
            {upcoming.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
                {(["all", "match", "training", "tournament"] as const).map((f) => {
                  const active = filter === f;
                  return (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className="rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap capitalize min-h-[44px] shrink-0 transition-colors"
                      style={
                        active
                          ? { backgroundColor: "#2ecc71", color: "#0b2e18" }
                          : {
                              backgroundColor: "#163220",
                              color: "#c8edd0",
                              border: "1px solid rgba(255,255,255,0.18)",
                            }
                      }
                    >
                      {f === "all" ? "All" : TYPE_META[f].label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── Coming up grouped list */}
            {grouped.length === 0 && upcoming.length > 1 && (
              <p className="text-sm text-center py-4" style={{ color: "#c8edd0" }}>
                No events match this filter.
              </p>
            )}

            {grouped.map(([dateKey, events]) => (
              <div key={dateKey}>
                <p
                  className="text-xs font-black uppercase tracking-wide mb-2"
                  style={{ color: "#7aab88" }}
                >
                  {formatGroupHeading(events[0].starts_at)}
                </p>
                <div className="space-y-2">
                  {events.map((e) => (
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
            ))}

            {/* ── Past unplayed matches */}
            {pastUnplayed.length > 0 && (
              <div>
                <p
                  className="text-xs font-black uppercase tracking-wide mb-2"
                  style={{ color: "#7aab88" }}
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
            <p className="text-sm text-center py-2" style={{ color: "#c8edd0" }}>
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
          className="fixed inset-0 z-40"
          style={{ backgroundColor: "rgba(0,0,0,0.65)" }}
          onClick={closeSheet}
        />
      )}

      {/* ── Add / Edit sheet */}
      {(sheetMode === "add" || sheetMode === "edit") && (
        <div
          className="fixed bottom-0 left-0 right-0 z-50 schedule-sheet"
          style={{
            backgroundColor: "#1a3d26",
            borderTop: "1px solid rgba(255,255,255,0.15)",
            borderRadius: "16px 16px 0 0",
            maxHeight: "90vh",
            overflowY: "auto",
          }}
        >
          <div className="max-w-2xl mx-auto px-4 pt-4 pb-10 space-y-4">

            {/* Drag handle */}
            <div className="flex justify-center">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "rgba(255,255,255,0.22)" }}
              />
            </div>

            {/* Sheet header */}
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-white">
                {sheetMode === "edit" ? "Edit event" : "Add event"}
              </h2>
              <button
                onClick={closeSheet}
                className="flex items-center justify-center rounded-xl min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(255,255,255,0.08)]"
                style={{ color: "#c8edd0", fontSize: 22 }}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Weekly series notice */}
            {sheetMode === "edit" && editingEvent?.repeats_weekly && (
              <div
                className="rounded-xl px-4 py-3 text-sm font-semibold"
                style={{ backgroundColor: "#0a2a45", color: "#8ecbff" }}
              >
                Changes apply to every session in this series.
              </div>
            )}

            {/* Type tabs */}
            <div
              className="flex gap-1 p-1 rounded-xl"
              style={{ backgroundColor: "#0f2318" }}
            >
              {(["match", "training", "tournament", "other"] as EventType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setForm((f) => ({ ...f, type: t })); setFormErrors({}); }}
                  className="flex-1 rounded-lg py-2.5 text-xs font-bold capitalize min-h-[44px] transition-colors"
                  style={
                    form.type === t
                      ? { backgroundColor: "#2ecc71", color: "#0b2e18" }
                      : { color: "#c8edd0" }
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
                    Opponent <span style={{ color: "#ef4444" }}>*</span>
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
                      Date <span style={{ color: "#ef4444" }}>*</span>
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
                      Time <span style={{ color: "#ef4444" }}>*</span>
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
                            ? { backgroundColor: "#2ecc71", color: "#0b2e18" }
                            : {
                                backgroundColor: "#163220",
                                color: "#c8edd0",
                                border: "1px solid rgba(255,255,255,0.18)",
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
                    <span className="font-normal" style={{ color: "#c8edd0" }}>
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
                    <span className="font-normal" style={{ color: "#c8edd0" }}>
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
                    Session title <span style={{ color: "#ef4444" }}>*</span>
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
                      Date <span style={{ color: "#ef4444" }}>*</span>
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
                      Time <span style={{ color: "#ef4444" }}>*</span>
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
                    <span className="font-normal" style={{ color: "#c8edd0" }}>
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
                  className="flex items-center justify-between rounded-xl px-4 min-h-[44px]"
                  style={{
                    border: "1px solid rgba(255,255,255,0.18)",
                    backgroundColor: "#163220",
                  }}
                >
                  <span className="text-sm font-semibold text-white">Repeats every week</span>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, repeats_weekly: !f.repeats_weekly }))}
                    className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                    style={{ backgroundColor: form.repeats_weekly ? "#2ecc71" : "rgba(255,255,255,0.15)" }}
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
                      <span className="font-normal" style={{ color: "#c8edd0" }}>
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
                    Tournament name <span style={{ color: "#ef4444" }}>*</span>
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
                      Start date <span style={{ color: "#ef4444" }}>*</span>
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
                      End date <span style={{ color: "#ef4444" }}>*</span>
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
                    <span className="font-normal" style={{ color: "#c8edd0" }}>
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
                    Title <span style={{ color: "#ef4444" }}>*</span>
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
                      Date <span style={{ color: "#ef4444" }}>*</span>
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
                      Time <span style={{ color: "#ef4444" }}>*</span>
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
                    <span className="font-normal" style={{ color: "#c8edd0" }}>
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

            {/* Sheet-level error */}
            {sheetError && (
              <p className="text-sm font-semibold" style={{ color: "#fca5a5" }}>
                {sheetError}
              </p>
            )}

            {/* Save / Cancel */}
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSaveEvent}
                disabled={saveEvent.isPending}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold min-h-[44px] transition-opacity disabled:opacity-60"
                style={{ backgroundColor: "#2ecc71", color: "#0b2e18" }}
              >
                {saveEvent.isPending ? (
                  <><Loader2 size={15} className="animate-spin" /> Saving…</>
                ) : (
                  "Save"
                )}
              </button>
              <button
                onClick={closeSheet}
                className="rounded-xl px-5 py-3 text-sm font-semibold min-h-[44px] transition-colors"
                style={{
                  backgroundColor: "#163220",
                  color: "#c8edd0",
                  border: "1px solid rgba(255,255,255,0.18)",
                }}
              >
                Cancel
              </button>
            </div>

            {/* Cancel / Delete — edit mode only */}
            {sheetMode === "edit" && editingEvent && (
              <div
                className="border-t pt-4 space-y-1"
                style={{ borderColor: "rgba(255,255,255,0.1)" }}
              >
                {/* Cancel event */}
                {cancelConfirmId === editingEvent.id ? (
                  <div
                    className="rounded-xl px-4 py-4 space-y-3"
                    style={{ backgroundColor: "#2a1515" }}
                  >
                    <p className="text-sm font-semibold text-white">
                      {editingEvent.repeats_weekly
                        ? "This is a weekly repeating session. Cancelling will cancel the whole series, not just this date. Proceed?"
                        : "Cancel this event?"}
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => cancelEvent.mutate(editingEvent.id)}
                        disabled={cancelEvent.isPending}
                        className="rounded-xl px-4 py-2.5 text-sm font-bold min-h-[44px] transition-opacity disabled:opacity-60"
                        style={{ backgroundColor: "#ef4444", color: "#fff" }}
                      >
                        {cancelEvent.isPending ? "Cancelling…" : "Yes, cancel"}
                      </button>
                      <button
                        onClick={() => setCancelConfirmId(null)}
                        className="rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px]"
                        style={{
                          backgroundColor: "#163220",
                          color: "#c8edd0",
                          border: "1px solid rgba(255,255,255,0.18)",
                        }}
                      >
                        Go back
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setCancelConfirmId(editingEvent.id)}
                    className="w-full text-left rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px] transition-colors hover:bg-[rgba(239,68,68,0.08)]"
                    style={{ color: "#fca5a5" }}
                  >
                    Cancel event
                  </button>
                )}

                {/* Delete event */}
                {deleteConfirmId === editingEvent.id ? (
                  <div
                    className="rounded-xl px-4 py-4 space-y-3"
                    style={{ backgroundColor: "#2a1515" }}
                  >
                    <p className="text-sm font-semibold text-white">
                      Delete this event permanently?
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => deleteEvent.mutate(editingEvent.id)}
                        disabled={deleteEvent.isPending}
                        className="rounded-xl px-4 py-2.5 text-sm font-bold min-h-[44px] transition-opacity disabled:opacity-60"
                        style={{ backgroundColor: "#ef4444", color: "#fff" }}
                      >
                        {deleteEvent.isPending ? "Deleting…" : "Delete"}
                      </button>
                      <button
                        onClick={() => setDeleteConfirmId(null)}
                        className="rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px]"
                        style={{
                          backgroundColor: "#163220",
                          color: "#c8edd0",
                          border: "1px solid rgba(255,255,255,0.18)",
                        }}
                      >
                        Go back
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeleteConfirmId(editingEvent.id)}
                    className="w-full text-left rounded-xl px-4 py-3 text-sm font-semibold min-h-[44px] transition-colors hover:bg-[rgba(239,68,68,0.08)]"
                    style={{ color: "#f87171" }}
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
          className="fixed bottom-0 left-0 right-0 z-50 schedule-sheet"
          style={{
            backgroundColor: "#1a3d26",
            borderTop: "1px solid rgba(255,255,255,0.15)",
            borderRadius: "16px 16px 0 0",
            maxHeight: "90vh",
            overflowY: "auto",
          }}
        >
          <div className="max-w-2xl mx-auto px-4 pt-4 pb-10 space-y-4">

            <div className="flex justify-center">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "rgba(255,255,255,0.22)" }}
              />
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-white">Log result</h2>
              <button
                onClick={closeLogSheet}
                className="flex items-center justify-center rounded-xl min-h-[44px] min-w-[44px] transition-colors hover:bg-[rgba(255,255,255,0.08)]"
                style={{ color: "#c8edd0", fontSize: 22 }}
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
                        ? { backgroundColor: "#2ecc71", color: "#0b2e18" }
                        : {
                            backgroundColor: "#163220",
                            color: "#c8edd0",
                            border: "1px solid rgba(255,255,255,0.18)",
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
                  <option key={f} value={f} style={{ backgroundColor: "#1a3d26", color: "#fff" }}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>
                Goalscorers{" "}
                <span className="font-normal" style={{ color: "#c8edd0" }}>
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
                <span className="font-normal" style={{ color: "#c8edd0" }}>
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
              <p className="text-sm font-semibold" style={{ color: "#fca5a5" }}>
                {logSheetError}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSaveResult}
                disabled={logResult.isPending || linkMatch.isPending}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold min-h-[44px] transition-opacity disabled:opacity-60"
                style={{ backgroundColor: "#2ecc71", color: "#0b2e18" }}
              >
                {logResult.isPending || linkMatch.isPending ? (
                  <><Loader2 size={15} className="animate-spin" /> Saving…</>
                ) : (
                  "Save result"
                )}
              </button>
              <button
                onClick={closeLogSheet}
                className="rounded-xl px-5 py-3 text-sm font-semibold min-h-[44px]"
                style={{
                  backgroundColor: "#163220",
                  color: "#c8edd0",
                  border: "1px solid rgba(255,255,255,0.18)",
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
