"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Dumbbell, Plus, ChevronRight, ArrowLeft, Filter, TrendingUp, Target, Flame } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { useAuthStore } from "@/lib/auth-store";
import { Sidebar } from "@/components/layout/sidebar";
import api from "@/lib/api";
import { safeArray } from "@/lib/safe-array";

interface Session {
  id: string;
  title: string;
  detail: string;
  score: number | null;
  status: string;
  date: Date;
  href: string | null;
}

// Logged with "New session" — GET /sessions
interface LoggedSession {
  id: string;
  focus_area: string | null;
  session_type: string;
  overall_score: number | string | null;
  status: string;
  created_at: string;
}

// Saved by Pitch Mode — GET /player/sessions
interface PitchSession {
  id: string;
  type: string;
  duration: number;
  notes: string | null;
  created_at: string;
}

const PER_PAGE = 15;

// Both lists come in pages of 20, so read every page
async function fetchAll<T>(url: string): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1, last = 1; page <= last; page++) {
    const res = await api.get(url, { params: { page } });
    rows.push(...safeArray<T>(res.data));
    last = Number(res.data?.last_page) || 1;
  }
  return rows;
}

const fromLogged = (s: LoggedSession): Session => ({
  id: s.id,
  title: s.focus_area || "Training",
  detail: s.session_type.replace("_", " "),
  score: s.overall_score == null ? null : Math.round(Number(s.overall_score)),
  status: s.status,
  date: new Date(s.created_at),
  href: `/sessions/${s.id}`,
});

const fromPitch = (s: PitchSession): Session => ({
  id: s.id,
  title: s.notes?.startsWith("Pitch Mode") ? "Pitch Mode" : s.type,
  detail: `${s.duration} min`,
  score: null,
  status: "completed",
  // Stored as UTC without a zone ("2026-12-01 10:00:00")
  date: new Date(/Z|[+-]\d\d:?\d\d$/.test(s.created_at) ? s.created_at : `${s.created_at.replace(" ", "T")}Z`),
  href: null,
});

const statusStyles: Record<string, string> = {
  completed: "bg-green-500/15 text-green-300",
  active:    "bg-blue-500/15 text-blue-300",
  aborted:   "bg-muted text-muted-foreground",
};

function scoreColor(s: number) {
  if (s >= 75) return "#4ade80";
  if (s >= 50) return "#fbbf24";
  return "#fca5a5";
}

export default function SessionsPage() {
  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");

  const loadSessions = useCallback(() => {
    return Promise.all([
      fetchAll<LoggedSession>("/sessions"),
      fetchAll<PitchSession>("/player/sessions"),
    ])
      .then(([logged, pitch]) => {
        setSessions(
          [...logged.map(fromLogged), ...pitch.map(fromPitch)].sort((a, b) => b.date.getTime() - a.date.getTime())
        );
        setLoadState("ready");
      })
      .catch(() => setLoadState("error"));
  }, []);

  useEffect(() => {
    if (userId) void loadSessions();
  }, [userId, loadSessions]);

  const filtered = statusFilter === "all" ? sessions : sessions.filter((s) => s.status === statusFilter);
  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const visible = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  // ── Stats ──────────────────────────────────────────────────────────────────
  const scores = sessions.flatMap((s) => (s.score === null ? [] : [{ score: s.score, date: s.date }]));
  const avgScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b.score, 0) / scores.length)
    : null;
  const bestScore = scores.length ? Math.max(...scores.map((s) => s.score)) : null;

  // Streak — consecutive days with at least one session
  const trainedDays = new Set(
    sessions.filter((s) => s.status !== "aborted").map((s) => s.date.toDateString())
  );
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 30; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (trainedDays.has(d.toDateString())) streak++;
    else break;
  }

  // Trend data — last 20 scored sessions, oldest first
  const trendData = scores.slice(0, 20).reverse().map((s, i) => ({
    i: i + 1,
    score: s.score,
    label: s.date.toLocaleDateString("en-ZW", { day: "numeric", month: "short" }),
  }));

  return (
    <div className="flex h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 overflow-auto p-6">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/player" className="rounded-lg p-1.5 hover:bg-muted transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold">Training Sessions</h1>
              {loadState === "ready" && <p className="text-sm text-muted-foreground">{sessions.length} total sessions</p>}
            </div>
          </div>
          <Link
            href="/player/sessions/new"
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            New session
          </Link>
        </div>

        {/* Stats + sparkline */}
        {sessions.length > 0 && (
          <div className="mb-6 rounded-2xl border border-[#f0b429]/15 bg-card/60 p-5">
            <div className="mb-4 grid grid-cols-3 gap-3">
              {[
                { icon: Target,   label: "Avg score",  value: avgScore  !== null ? `${avgScore}%`  : "—", color: "text-green-300" },
                { icon: TrendingUp, label: "Best score", value: bestScore !== null ? `${bestScore}%` : "—", color: "text-green-400" },
                { icon: Flame,    label: "Day streak", value: streak > 0 ? `${streak}d`   : "—", color: "text-orange-400" },
              ].map(({ icon: Icon, label, value, color }) => (
                <div key={label} className="text-center">
                  <Icon className={`mx-auto mb-1 h-4 w-4 ${color}`} />
                  <p className="text-lg font-black" style={{ color: "#f0b429" }}>{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>

            {trendData.length >= 3 && (
              <>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Score trend (last {trendData.length} sessions)</p>
                <ResponsiveContainer width="100%" height={80}>
                  <LineChart data={trendData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(240,180,41,0.1)" />
                    <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#6b7280" }} interval="preserveStartEnd" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "#6b7280" }} />
                    <Tooltip
                      contentStyle={{ background: "#1c2a1e", border: "1px solid rgba(240,180,41,0.2)", borderRadius: 8, fontSize: 11 }}
                      formatter={(v) => [`${v}%`, "Score"]}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#f0b429"
                      strokeWidth={2}
                      dot={{ r: 3, fill: "#f0b429" }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </>
            )}
          </div>
        )}

        {/* Status filter */}
        <div className="mb-5 flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          {["all", "completed", "active", "aborted"].map((s) => (
            <button
              key={s}
              onClick={() => { setStatusFilter(s); setPage(1); }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                statusFilter === s
                  ? "bg-primary text-primary-foreground"
                  : "border bg-card text-muted-foreground hover:bg-muted"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {/* List */}
        {loadState === "loading" ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-[72px] animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : loadState === "error" ? (
          <div role="alert" className="rounded-xl border border-dashed p-12 text-center">
            <p className="text-sm">Couldn&apos;t load your sessions. Check your connection and try again.</p>
            <button
              onClick={() => { setLoadState("loading"); void loadSessions(); }}
              className="mt-4 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Try again
            </button>
          </div>
        ) : !visible.length ? (
          <div className="rounded-xl border border-dashed p-12 text-center">
            <Dumbbell className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="font-medium">No sessions yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Start tracking your training to see progress</p>
            <Link
              href="/player/sessions/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Start your first session <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {visible.map((session) => {
                const { score } = session;
                const row = (
                  <>
                    <div className="flex min-w-0 items-center gap-4">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: score !== null ? `${scoreColor(score)}22` : undefined }}
                      >
                        <Dumbbell className="h-5 w-5" style={{ color: score !== null ? scoreColor(score) : undefined }} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium capitalize">{session.title}</p>
                        <p className="text-xs text-muted-foreground">
                          <span className={session.href ? "capitalize" : undefined}>{session.detail}</span> · {session.date.toLocaleDateString("en-ZW", { day: "numeric", month: "short", year: "numeric" })}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {score !== null && (
                        <span className="text-sm font-black" style={{ color: scoreColor(score) }}>{score}%</span>
                      )}
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[session.status] ?? "bg-muted text-muted-foreground"}`}>
                        {session.status}
                      </span>
                      {session.href && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </>
                );
                const rowClass = "flex items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4";
                return session.href ? (
                  <Link key={session.id} href={session.href} prefetch={false} className={`${rowClass} hover:bg-muted/40 transition-colors`}>
                    {row}
                  </Link>
                ) : (
                  <div key={session.id} className={rowClass}>{row}</div>
                );
              })}
            </div>

            {/* Pagination */}
            {lastPage > 1 && (
              <div className="mt-6 flex items-center justify-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40 hover:bg-muted transition-colors"
                >
                  Previous
                </button>
                <span className="text-sm text-muted-foreground">Page {page} of {lastPage}</span>
                <button
                  onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                  disabled={page === lastPage}
                  className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40 hover:bg-muted transition-colors"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
