"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, TrendingUp, Calendar, Award, LineChart, Activity } from "lucide-react";
import {
  LineChart as ReLineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useAuthStore } from "@/lib/auth-store";

interface TrainingSession {
  overallForm: number;
  explosivePower: number;
  symmetryScore: number;
  kneeAngle: number;
  kneeRating: string;
  timestamp: string;
  duration: number;
}

export default function PlayerProgressPage() {
  const user = useAuthStore((s) => s.user);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [latestBiometric, setLatestBiometric] = useState<TrainingSession | null>(null);
  const [improvement, setImprovement] = useState(0);

  useEffect(() => {
    // Load training sessions
    const stored = localStorage.getItem(`training_sessions_${user?.id}`);
    if (stored) {
      const parsed = JSON.parse(stored);
      setSessions(parsed);
      
      if (parsed.length > 0) {
        setLatestBiometric(parsed[0]);
        
        // Calculate improvement from first to last
        if (parsed.length >= 2) {
          const first = parsed[parsed.length - 1];
          const last = parsed[0];
          const improvementPercent = ((last.overallForm - first.overallForm) / first.overallForm) * 100;
          setImprovement(Math.round(improvementPercent));
        }
      }
    }
  }, [user?.id]);

  // Get rating color
  const getRatingColor = (rating: string) => {
    switch(rating) {
      case 'ELITE': return 'text-emerald-950';
      case 'GOOD': return 'text-blue-950';
      default: return 'text-red-950';
    }
  };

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
              Track your improvement over time. Scouts see this graph on your profile.
            </p>
          </div>

          {/* Stats Summary */}
          {latestBiometric && (
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="text-[10px] text-gray-900 uppercase">Current Form</p>
                <p className={`text-2xl font-black ${getFormColor(latestBiometric.overallForm)}`}>
                  {latestBiometric.overallForm}
                </p>
                <p className="text-[10px] text-gray-900">out of 100</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="text-[10px] text-gray-900 uppercase">Total Sessions</p>
                <p className="text-2xl font-black" style={{ color: "#111827" }}>{sessions.length}</p>
                <p className="text-[10px] text-gray-900">training sessions logged</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="text-[10px] text-gray-900 uppercase">Improvement</p>
                <p className={`text-2xl font-black ${improvement >= 0 ? 'text-emerald-950' : 'text-red-950'}`}>
                  {improvement >= 0 ? '+' : ''}{improvement}%
                </p>
                <p className="text-[10px] text-gray-900">since first session</p>
              </div>
            </div>
          )}

          {/* Performance Graph */}
          {sessions.length >= 2 ? (
            <div className="mb-6 rounded-2xl border border-gray-800 bg-gray-900/30 p-5">
              <div className="flex items-center gap-2 mb-4">
                <LineChart className="h-4 w-4 text-emerald-950" />
                <h2 className="text-sm font-bold" style={{ color: "#111827" }}>Form Score Trend</h2>
              </div>

              <ResponsiveContainer width="100%" height={220}>
                <ReLineChart
                  data={sessions.slice().reverse().map((s, i) => ({
                    session: `S${i + 1}`,
                    form:    s.overallForm,
                    power:   s.explosivePower,
                  }))}
                  margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="session" tick={{ fill: "#111827", fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: "#111827", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: 8 }}
                    labelStyle={{ color: "#f0b429", fontWeight: 700 }}
                    itemStyle={{ color: "#d1fae5" }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} formatter={(name) => <span style={{ color: "#111827" }}>{name}</span>} />
                  <Line
                    type="monotone" dataKey="form" name="Form score"
                    stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: "#10b981" }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone" dataKey="power" name="Explosive power %"
                    stroke="#f0b429" strokeWidth={2} dot={{ r: 3, fill: "#f0b429" }}
                    strokeDasharray="4 2" activeDot={{ r: 5 }}
                  />
                </ReLineChart>
              </ResponsiveContainer>

              <p className="mt-3 text-center text-[9px] text-gray-900">
                Oldest → newest · Green = form score · Gold dashed = explosive power
              </p>
            </div>
          ) : (
            <div className="mb-6 rounded-2xl border border-gray-800 bg-gray-900/30 p-8 text-center">
              <Activity className="mx-auto mb-3 h-8 w-8 text-gray-900" />
              <p className="text-sm text-gray-900">Not enough data yet</p>
              <p className="text-xs text-gray-900 mt-1">
                Complete 2+ training sessions to see your progress graph
              </p>
              <Link href="/player/train" className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                Start Training →
              </Link>
            </div>
          )}

          {/* Session History */}
          {sessions.length > 0 && (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/30 overflow-hidden">
              <div className="border-b border-gray-800 px-5 py-3">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-emerald-950" />
                  <h2 className="text-sm font-bold" style={{ color: "#111827" }}>Session History</h2>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-gray-800 bg-gray-900/50">
                    <tr>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Date</th>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Form</th>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Power</th>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Knee</th>
                      <th className="px-4 py-3 text-[10px] text-white uppercase">Symmetry</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {sessions.slice(0, 20).map((session, idx) => (
                      <tr key={idx} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-xs text-gray-900">
                          {new Date(session.timestamp).toLocaleDateString()}
                        </td>
                        <td className={`px-4 py-3 text-xs font-bold ${getFormColor(session.overallForm)}`}>
                          {session.overallForm}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-900">{session.explosivePower}%</td>
                        <td className={`px-4 py-3 text-xs font-bold ${getRatingColor(session.kneeRating)}`}>
                          {session.kneeAngle}°
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-900">{session.symmetryScore}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Call to Action */}
          {sessions.length === 0 && (
            <div className="mt-6 rounded-xl border border-emerald-800/30 bg-emerald-600/10 p-5 text-center">
              <Award className="mx-auto mb-2 h-8 w-8 text-emerald-950" />
              <p className="text-sm font-bold" style={{ color: "#111827" }}>Get Your Biometric Profile</p>
              <p className="text-xs text-gray-900 mt-1">
                Complete a 30-second assessment to generate your athlete profile
              </p>
              <Link href="/player/train" className="mt-4 inline-block rounded-lg bg-emerald-600 px-6 py-2 text-sm font-bold text-white">
                Start Now →
              </Link>
            </div>
          )}

    </div>
  );
}