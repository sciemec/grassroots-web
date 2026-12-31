"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  CheckCircle2, XCircle, AlertTriangle, ChevronLeft, ChevronRight,
  RefreshCw, Video, Settings2,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";

const API       = process.env.NEXT_PUBLIC_API_URL;
const GRS_GREEN = "#1a5c2a";
const PAGE_SIZE = 20;

const DRILL_LABELS: Record<string, string> = {
  "wall-passing":       "Wall Passing",
  "shooting-accuracy":  "Shooting Accuracy",
  "cone-dribbling":     "Cone Dribbling",
  "first-touch-wall":   "First Touch Wall",
  "gk-distribution":    "GK Distribution",
};

const LEVEL_COLORS: Record<string, string> = {
  Elite:       "bg-yellow-100 text-yellow-800 border-yellow-300",
  Advanced:    "bg-blue-100 text-blue-800 border-blue-300",
  Competitive: "bg-green-100 text-green-800 border-green-300",
  Developing:  "bg-orange-100 text-orange-800 border-orange-300",
  Amateur:     "bg-gray-100 text-gray-700 border-gray-300",
};

type Entry = {
  id: string;
  drill_slug: string;
  r2_url: string;
  overall_score: number | null;
  ai_feedback: { strengths?: string[]; improvements?: string[] } | null;
  status: "scored" | "under_review";
  challenge_month: string;
  created_at: string;
  grs_id: string;
  player_name: string;
  age_group: string;
  gender: string;
  province: string;
};

type Level = {
  id: string;
  age_group: string | null;
  label: string;
  min_score: number;
  max_score: number;
  sort_order: number;
};

// ── Loading ──────────────────────────────────────────────────────────────────

/** Fetch a list, throwing on any failure so it is never mistaken for an empty list. */
async function fetchList<T>(path: string, token: string): Promise<T[]> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (res.status === 401) throw new LoadError("Your login has expired. Please sign in again.");
  if (res.status === 403) throw new LoadError("You don't have permission to see this.");
  const json = res.ok ? await res.json() : null;
  if (!Array.isArray(json?.data)) throw new LoadError("The server had a problem. Please try again.");
  return json.data;
}

class LoadError extends Error {}

function loadMessage(e: unknown): string {
  return e instanceof LoadError ? e.message : "No reply from the server. Check your connection and try again.";
}

function LoadErrorBox({ what, message, onRetry }: { what: string; message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700">
      <p className="font-semibold">Could not load {what}</p>
      <p className="mt-0.5">{message}</p>
      <button
        onClick={onRetry}
        className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium hover:bg-red-100"
      >
        Try again
      </button>
    </div>
  );
}

// ── Row ──────────────────────────────────────────────────────────────────────

function EntryRow({
  entry,
  levelLabel,
  onDone,
  token,
}: {
  entry: Entry;
  levelLabel: string;
  onDone: () => void;
  token: string;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(action: "approve" | "reject") {
    setLoading(true);
    setErr(null);
    try {
      const body: Record<string, unknown> = { action };
      if (action === "approve") body.grs_id_confirmed = true;
      if (rejectNote.trim())   body.review_note = rejectNote.trim();

      const res = await fetch(`${API}/skill-challenges/entries/${entry.id}/review`, {
        method:  "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify(body),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      onDone();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Request failed");
      setLoading(false);
    }
  }

  const colorClass = LEVEL_COLORS[levelLabel] ?? "bg-gray-100 text-gray-700 border-gray-300";

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      {/* Header row */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-sm font-semibold text-gray-800">{entry.grs_id}</span>
        <span className="text-xs text-gray-500">{entry.age_group} · {entry.gender}</span>
        <span className="text-xs bg-gray-100 rounded px-2 py-0.5">
          {DRILL_LABELS[entry.drill_slug] ?? entry.drill_slug}
        </span>
        {entry.status === "under_review" && (
          <span className="flex items-center gap-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
            <AlertTriangle size={12} /> Under Review
          </span>
        )}
        <span className="ml-auto text-xs text-gray-400">{entry.challenge_month}</span>
      </div>

      {/* Score + level */}
      <div className="flex items-center gap-3">
        <div className="text-2xl font-bold" style={{ color: GRS_GREEN }}>
          {entry.overall_score ?? "—"}
        </div>
        <span className={`text-xs border rounded-full px-2.5 py-0.5 font-medium ${colorClass}`}>
          {levelLabel}
        </span>
      </div>

      {/* AI feedback summary */}
      {entry.ai_feedback?.strengths && entry.ai_feedback.strengths.length > 0 && (
        <div className="text-xs text-gray-600">
          <span className="font-medium text-green-700">Strengths: </span>
          {entry.ai_feedback.strengths.join(" · ")}
        </div>
      )}

      {/* Video */}
      <div className="rounded-lg overflow-hidden bg-black">
        <video
          src={entry.r2_url}
          controls
          preload="none"
          className="w-full max-h-56 object-contain"
          playsInline
        />
      </div>

      {/* GRS ID checkbox + actions */}
      <label className="flex items-center gap-2 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="w-4 h-4 accent-green-700 cursor-pointer"
        />
        <span className="text-sm text-gray-700">Player stated their GRS ID at the start of the video</span>
      </label>

      {err && <p className="text-xs text-red-600">{err}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          disabled={!confirmed || loading}
          onClick={() => submit("approve")}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ backgroundColor: confirmed ? GRS_GREEN : undefined, background: confirmed ? undefined : "#9ca3af" }}
        >
          <CheckCircle2 size={15} />
          {loading ? "Saving…" : "Approve"}
        </button>

        <button
          onClick={() => setShowReject((v) => !v)}
          disabled={loading}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-40"
        >
          <XCircle size={15} />
          Reject
        </button>
      </div>

      {showReject && (
        <div className="space-y-2">
          <textarea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Rejection note (optional)"
            rows={2}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-red-400"
          />
          <button
            onClick={() => submit("reject")}
            disabled={loading}
            className="px-4 py-1.5 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-40"
          >
            {loading ? "Saving…" : "Confirm Reject"}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Levels editor ─────────────────────────────────────────────────────────────

function LevelsTab({ token }: { token: string }) {
  const [levels, setLevels] = useState<Level[]>([]);
  const [editing, setEditing] = useState<Record<string, { min_score: string; max_score: string; label: string }>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadLevels = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchList<Level>("/admin/skill-challenge/levels", token);
      setLevels(rows);
      const init: typeof editing = {};
      rows.forEach((r) => {
        init[r.id] = {
          min_score: String(r.min_score),
          max_score: String(r.max_score),
          label:     r.label,
        };
      });
      setEditing(init);
    } catch (e: unknown) {
      setLoadError(loadMessage(e));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadLevels(); }, [loadLevels]);

  async function save(id: string) {
    setSaving(id);
    setErrs((e) => ({ ...e, [id]: "" }));
    const vals = editing[id];
    try {
      const res = await fetch(`${API}/admin/skill-challenge/levels/${id}`, {
        method:  "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({
          label:     vals.label,
          min_score: parseInt(vals.min_score, 10),
          max_score: parseInt(vals.max_score, 10),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.message ?? `HTTP ${res.status}`);
      }
      await loadLevels();
    } catch (e: unknown) {
      setErrs((prev) => ({ ...prev, [id]: e instanceof Error ? e.message : "Save failed" }));
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <p className="text-sm text-gray-500 py-8 text-center">Loading…</p>;
  if (loadError) return <LoadErrorBox what="the level thresholds" message={loadError} onRetry={loadLevels} />;

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        These thresholds determine the level badge shown on leaderboards. Changes are live immediately.
      </p>
      {levels.map((lvl) => {
        const e = editing[lvl.id] ?? { label: lvl.label, min_score: String(lvl.min_score), max_score: String(lvl.max_score) };
        const colorClass = LEVEL_COLORS[lvl.label] ?? "bg-gray-100 text-gray-700 border-gray-300";
        return (
          <div key={lvl.id} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2 min-w-[140px]">
              <span className={`text-xs font-medium border rounded-full px-2.5 py-0.5 ${colorClass}`}>{lvl.label}</span>
              {lvl.age_group && (
                <span className="text-xs text-gray-500">{lvl.age_group}</span>
              )}
            </div>

            <label className="flex flex-col gap-1 text-xs text-gray-600">
              Label
              <input
                className="border border-gray-300 rounded px-2 py-1 w-28 text-sm focus:outline-none focus:ring-1 focus:ring-green-600"
                value={e.label}
                onChange={(ev) => setEditing((prev) => ({ ...prev, [lvl.id]: { ...e, label: ev.target.value } }))}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-gray-600">
              Min score
              <input
                type="number"
                min={0}
                max={100}
                className="border border-gray-300 rounded px-2 py-1 w-20 text-sm focus:outline-none focus:ring-1 focus:ring-green-600"
                value={e.min_score}
                onChange={(ev) => setEditing((prev) => ({ ...prev, [lvl.id]: { ...e, min_score: ev.target.value } }))}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-gray-600">
              Max score
              <input
                type="number"
                min={0}
                max={100}
                className="border border-gray-300 rounded px-2 py-1 w-20 text-sm focus:outline-none focus:ring-1 focus:ring-green-600"
                value={e.max_score}
                onChange={(ev) => setEditing((prev) => ({ ...prev, [lvl.id]: { ...e, max_score: ev.target.value } }))}
              />
            </label>

            <button
              onClick={() => save(lvl.id)}
              disabled={saving === lvl.id}
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-white disabled:opacity-40"
              style={{ backgroundColor: GRS_GREEN }}
            >
              {saving === lvl.id ? "Saving…" : "Save"}
            </button>

            {errs[lvl.id] && <p className="w-full text-xs text-red-600">{errs[lvl.id]}</p>}
          </div>
        );
      })}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SkillChallengePage() {
  const token = useAuthStore((s) => s.token);

  const [tab, setTab] = useState<"queue" | "levels">("queue");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [levelMap, setLevelMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const pageEntries = entries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [queue, allLevels] = await Promise.all([
        fetchList<Entry>("/skill-challenges/review-queue", token),
        // Only used for the level badge, so a failure here must not block reviewing.
        fetchList<Level>("/admin/skill-challenge/levels", token).catch(() => null),
      ]);

      const rows = queue.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setEntries(rows);

      // Build score→label map from levels (null age_group rows only for simplicity)
      const levels = (allLevels ?? []).filter((l) => l.age_group === null);
      levels.sort((a, b) => b.min_score - a.min_score);
      const map: Record<string, string> = {};
      rows.forEach((r) => {
        if (r.overall_score === null || !allLevels) { map[r.id] = "—"; return; }
        const lvl = levels.find((l) => r.overall_score! >= l.min_score);
        map[r.id] = lvl ? lvl.label : "Amateur";
      });
      setLevelMap(map);
    } catch (e: unknown) {
      setEntries([]);
      setLoadError(loadMessage(e));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-bold" style={{ color: GRS_GREEN }}>
          Skill Challenge Review
        </h1>
        <button
          onClick={load}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-5">
        {(["queue", "levels"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-green-700 text-green-800"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "queue" ? <Video size={14} /> : <Settings2 size={14} />}
            {t === "queue" ? loadError ? "Review Queue" : `Review Queue (${entries.length})` : "Level Thresholds"}
          </button>
        ))}
      </div>

      {/* Review queue tab */}
      {tab === "queue" && (
        <>
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="animate-spin rounded-full h-7 w-7 border-2 border-green-700 border-t-transparent" />
            </div>
          ) : loadError ? (
            <LoadErrorBox what="the review queue" message={loadError} onRetry={load} />
          ) : entries.length === 0 ? (
            <div className="text-center py-16 text-gray-400 text-sm">
              No entries awaiting review.
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {pageEntries.map((e) => (
                  <EntryRow
                    key={e.id}
                    entry={e}
                    levelLabel={levelMap[e.id] ?? "—"}
                    token={token ?? ""}
                    onDone={() => {
                      setEntries((prev) => prev.filter((r) => r.id !== e.id));
                      setLevelMap((prev) => { const n = { ...prev }; delete n[e.id]; return n; });
                    }}
                  />
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6">
                  <button
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={page === 0}
                    className="flex items-center gap-1 text-sm text-gray-600 disabled:opacity-40"
                  >
                    <ChevronLeft size={16} /> Prev
                  </button>
                  <span className="text-xs text-gray-500">
                    Page {page + 1} of {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    disabled={page >= totalPages - 1}
                    className="flex items-center gap-1 text-sm text-gray-600 disabled:opacity-40"
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Level thresholds tab */}
      {tab === "levels" && <LevelsTab token={token ?? ""} />}
    </div>
  );
}
