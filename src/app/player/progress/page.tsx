"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, TrendingUp, Calendar, Award, LineChart, Activity } from "lucide-react";
import {
  LineChart as ReLineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import { safeArray } from "@/lib/safe-array";

// One scored fitness test (Talent ID or Weekly Session), newest first from the server
interface TestSession {
  id: string;
  session_date: string;
  aq_score: number;
  tier: string | null;
}

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-ZW", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function PlayerProgressPage() {
  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const [sessions, setSessions] = useState<TestSession[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const loadSessions = useCallback(() => {
    return api.get("/player/test-sessions")
      .then((res) => {
        setSessions(safeArray<TestSession>(res.data));
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => {
    if (userId) void loadSessions();
  }, [userId, loadSessions]);

  const latest = sessions[0];
  const change = sessions.length >= 2 ? latest.aq_score - sessions[sessions.length - 1].aq_score : null;

  // Get form score color
  const getFormColor = (score: number) => {
    if (score >= 80) return 'text-emerald-950';
    if (score >= 60) return 'text-amber-950';
    return 'text-red-950';
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 lg:px-8">
          
          {/* Header */}
          <div className="mb-6 flex items-center justify-between">
            <Link href="/player" className="flex items-center gap-2 text-gray-900 hover:text-gray-950">
              <ArrowLeft className="h-4 w-4" />
              <span className="text-sm">Back to Hub</span>
            </Link>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-950" />
              <span className="text-xs text-gray-900">Your Athletic Journey</span>
            </div>
          </div>

          {/* Hero */}
          <div className="mb-6 rounded-2xl bg-gradient-to-r from-emerald-900/40 to-blue-900/40 p-5 border border-emerald-800/30">
            <h1 className="text-xl font-black" style={{ color: "#111827" }}>My Progress</h1>
            <p className="text-sm text-gray-900 mt-1">
              Track your improvement over time
            </p>
          </div>

          {status === "loading" && (
            <div className="mb-6 rounded-2xl border border-gray-800 bg-gray-900/30 p-8 text-center">
              <p className="text-sm text-gray-900">Loading your scores…</p>
            </div>
          )}

          {status === "error" && (
            <div role="alert" className="mb-6 rounded-2xl border border-gray-800 bg-gray-900/30 p-8 text-center">
              <p className="text-sm text-gray-900">Couldn&apos;t load your scores. Check your connection and try again.</p>
              <button
                onClick={() => { setStatus("loading"); void loadSessions(); }}
                className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
              >
                Try again
              </button>
            </div>
          )}

          {/* Stats Summary */}
          {status === "ready" && latest && (
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="text-[10px] text-gray-900 uppercase">Latest Score</p>
                <p className={`text-2xl font-black ${getFormColor(latest.aq_score)}`}>
                  {latest.aq_score}
                </p>
                <p className="text-[10px] text-gray-900">out of 100</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="text-[10px] text-gray-900 uppercase">Tests Done</p>
                <p className="text-2xl font-black" style={{ color: "#111827" }}>{sessions.length}</p>
                <p className="text-[10px] text-gray-900">{sessions.length === 1 ? "fitness test" : "fitness tests"}</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="text-[10px] text-gray-900 uppercase">Improvement</p>
                <p className={`text-2xl font-black ${change === null ? 'text-gray-900' : change >= 0 ? 'text-emerald-950' : 'text-red-950'}`}>
                  {change === null ? '—' : `${change > 0 ? '+' : ''}${change}`}
                </p>
                <p className="text-[10px] text-gray-900">{change === null ? "take another test to see this" : "points since your first test"}</p>
              </div>
            </div>
          )}

          {/* Performance Graph */}
          {status === "ready" && sessions.length >= 2 && (
            <div className="mb-6 rounded-2xl border border-gray-800 bg-gray-900/30 p-5">
              <div className="flex items-center gap-2 mb-4">
                <LineChart className="h-4 w-4 text-emerald-950" />
                <h2 className="text-sm font-bold" style={{ color: "#111827" }}>Score Trend</h2>
              </div>

              <ResponsiveContainer width="100%" height={220}>
                <ReLineChart
                  data={sessions.slice().reverse().map((s, i) => ({
                    test:  `T${i + 1}`,
                    score: s.aq_score,
                  }))}
                  margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="test" tick={{ fill: "#111827", fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: "#111827", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
                    labelStyle={{ color: "#f0b429", fontWeight: 700 }}
                    itemStyle={{ color: "#d1fae5" }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} formatter={(name) => <span style={{ color: "#111827" }}>{name}</span>} />
                  <Line
                    type="monotone" dataKey="score" name="Test score"
                    stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: "#10b981" }}
                    activeDot={{ r: 5 }}
                  />
                </ReLineChart>
              </ResponsiveContainer>

              <p className="mt-3 text-center text-[9px] text-gray-900">
                Oldest → newest
              </p>
            </div>
          )}

          {status === "ready" && sessions.length === 1 && (
            <div className="mb-6 rounded-2xl border border-gray-800 bg-gray-900/30 p-8 text-center">
              <Activity className="mx-auto mb-3 h-8 w-8 text-gray-900" />
              <p className="text-sm text-gray-900">Not enough data yet</p>
              <p className="text-xs text-gray-900 mt-1">
                Take one more fitness test to see your progress graph
              </p>
              <Link href="/player/talent-id" className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                Take a fitness test →
              </Link>
            </div>
          )}

          {/* Test History */}
          {status === "ready" && sessions.length > 0 && (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/30 overflow-hidden">
              <div className="border-b border-gray-800 px-5 py-3">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-emerald-950" />
                  <h2 className="text-sm font-bold" style={{ color: "#111827" }}>Test History</h2>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-gray-800 bg-gray-900/50">
                    <tr>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Date</th>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Score</th>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {sessions.map((session) => (
                      <tr key={session.id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-xs text-gray-900">
                          {formatDate(session.session_date)}
                        </td>
                        <td className={`px-4 py-3 text-xs font-bold ${getFormColor(session.aq_score)}`}>
                          {session.aq_score}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-900">{session.tier ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Call to Action */}
          {status === "ready" && sessions.length === 0 && (
            <div className="mt-6 rounded-xl border border-emerald-800/30 bg-emerald-600/10 p-5 text-center">
              <Award className="mx-auto mb-2 h-8 w-8 text-emerald-950" />
              <p className="text-sm font-bold" style={{ color: "#111827" }}>No fitness tests yet</p>
              <p className="text-xs text-gray-900 mt-1">
                Take a fitness test and your score will show here
              </p>
              <Link href="/player/talent-id" className="mt-4 inline-block rounded-lg bg-emerald-600 px-6 py-2 text-sm font-bold text-white">
                Take a fitness test →
              </Link>
            </div>
          )}

    </div>
  );
}