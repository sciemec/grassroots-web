"use client";

import { useEffect, useState } from "react";
import { X, Users } from "lucide-react";

interface Stats {
  players: number;
  coaches: number;
  new_this_week: number;
}

export default function StatsToast() {
  const [stats,   setStats]   = useState<Stats | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("grs_stats_shown")) return;

    const fetchTimer = setTimeout(() => {
      fetch(`${process.env.NEXT_PUBLIC_API_URL}/public/stats`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: Stats | null) => {
          if (data && (data.players > 0 || data.coaches > 0)) {
            setStats(data);
            setVisible(true);
            sessionStorage.setItem("grs_stats_shown", "1");
          }
        })
        .catch(() => {});
    }, 4000);

    return () => clearTimeout(fetchTimer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const hideTimer = setTimeout(() => setVisible(false), 8000);
    return () => clearTimeout(hideTimer);
  }, [visible]);

  if (!visible || !stats) return null;

  const parts: string[] = [];
  if (stats.players > 0) parts.push(`${stats.players.toLocaleString()} players`);
  if (stats.coaches > 0) parts.push(`${stats.coaches.toLocaleString()} coaches`);
  const main = parts.join(" and ");
  const weekSuffix = stats.new_this_week > 0
    ? ` · ${stats.new_this_week} joined this week`
    : "";

  return (
    <div
      className="grs-stats-toast fixed bottom-6 left-4 z-40 max-w-[280px] rounded-2xl border border-[#f0b429]/30 shadow-xl flex items-start gap-3 px-4 py-3"
      style={{ background: "#1c3d22", color: "#fff" }}
      role="status"
      aria-live="polite"
    >
      <Users size={15} className="shrink-0 mt-0.5" style={{ color: "#f0b429" }} />
      <p className="text-xs font-semibold leading-snug flex-1">
        <span style={{ color: "#f0b429" }}>{main}</span>
        <span className="text-white/70"> on GrassRoots</span>
        {weekSuffix && <span className="text-white/60">{weekSuffix}</span>}
      </p>
      <button
        onClick={() => setVisible(false)}
        className="shrink-0 opacity-50 hover:opacity-100 transition-opacity mt-0.5"
        aria-label="Dismiss"
      >
        <X size={13} />
      </button>
    </div>
  );
}
