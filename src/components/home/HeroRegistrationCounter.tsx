"use client";

import { useEffect, useState } from "react";

interface Stats {
  total_registered: number;
  new_this_week: number;
}

export default function HeroRegistrationCounter() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/public/stats`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Stats | null) => {
        if (data && data.total_registered > 0) setStats(data);
      })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  const count = stats.total_registered.toLocaleString();
  const week  = stats.new_this_week;

  return (
    <div className="w-full">
      {/* ── Desktop pill ──────────────────────────────────────────── */}
      <div className="hidden sm:flex justify-center">
        <div
          className="inline-flex items-center gap-3 rounded-full"
          style={{ background: "#1a5c2a", padding: "10px 28px" }}
        >
          <span
            style={{ color: "#e8b84a", fontSize: 36, fontWeight: 800, lineHeight: 1 }}
          >
            {count}
          </span>
          <span style={{ color: "#fff", fontSize: 17, fontWeight: 700 }}>
            people registered on GrassRoots
          </span>
          {week > 0 && (
            <>
              <span
                style={{
                  display: "inline-block",
                  width: 1,
                  height: 20,
                  background: "rgba(255,255,255,0.3)",
                  flexShrink: 0,
                }}
              />
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: "#6fdc8c", fontSize: 15 }}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "#6fdc8c",
                    flexShrink: 0,
                  }}
                />
                +{week.toLocaleString()} this week
              </span>
            </>
          )}
        </div>
      </div>

      {/* ── Mobile card ───────────────────────────────────────────── */}
      <div
        className="sm:hidden w-full"
        style={{ background: "#1a5c2a", borderRadius: 16, padding: "12px 16px" }}
      >
        <div className="flex items-baseline gap-2 flex-wrap">
          <span style={{ color: "#e8b84a", fontSize: 40, fontWeight: 800, lineHeight: 1 }}>
            {count}
          </span>
          <span style={{ color: "#fff", fontSize: 15, fontWeight: 700 }}>
            people registered
          </span>
        </div>
        <p style={{ color: "#a7f3c5", fontSize: 13, marginTop: 4 }}>
          ● on GrassRoots{week > 0 ? ` · +${week.toLocaleString()} this week` : ""}
        </p>
      </div>
    </div>
  );
}
