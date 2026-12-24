"use client";

import { User, MapPin, Clock, CheckCircle2, CreditCard, Play } from "lucide-react";

// ── Types (exported so admin page can extend AdminCard) ───────────────────────

export interface PreviewVideo {
  id: string;
  title: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
}

export interface PublicPreview {
  first_name: string;
  age: number | null;
  position: string | null;
  province: string | null;
  photo_url: string | null;
  purpose_text: string | null;
  level_cents: number;
  level_label: string;
  received_cents: number;
  target_cents: number;
  target_met: boolean;
  pledge_count: number;
  days_left: number;
  videos: PreviewVideo[];
  payee_type: string | null;
  payee_provider: string | null;
  masked_payee_account: string | null;
  payee_name: string | null;
  display_code: string;
  public_code: string;
  disclaimer: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PAYEE_LABELS: Record<string, string> = {
  guardian: "Parent / Guardian",
  coach: "Coach",
  supplier: "Supplier",
};

// ── Component ─────────────────────────────────────────────────────────────────

export function PublicCardPreview({
  preview: p,
  showLink = false,
}: {
  preview: PublicPreview;
  /** When true, renders the public URL at the bottom — include for image capture */
  showLink?: boolean;
}) {
  const pct =
    p.target_cents > 0
      ? Math.min(100, Math.round((p.received_cents / p.target_cents) * 100))
      : 0;

  return (
    <div className="bg-[#f4f2ee] font-sans">

      {/* ── Hero ── */}
      <div className="bg-[#1a4329] text-white">
        <div className="px-5 pt-8 pb-7">

          {/* Page label */}
          <p className="text-[10px] font-black text-white/50 uppercase tracking-widest mb-4">
            Community Support Card
          </p>

          <div className="flex items-start gap-4">
            {/* Photo — green placeholder always sits behind the img */}
            <div className="relative w-20 h-20 rounded-2xl bg-[#2d6b47] border-2 border-white/20 overflow-hidden shrink-0 flex items-center justify-center">
              <User size={28} className="text-white/30" />
              {p.photo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.photo_url}
                  alt={p.first_name}
                  data-preview-photo="true"
                  className="absolute inset-0 w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              )}
            </div>

            <div className="flex-1 min-w-0 pt-1">
              <h1 className="text-2xl font-black leading-tight">{p.first_name}</h1>
              <div className="flex flex-wrap gap-2 mt-2">
                {p.age && (
                  <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-bold">
                    Age {p.age}
                  </span>
                )}
                {p.position && (
                  <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-bold">
                    {p.position}
                  </span>
                )}
                {p.province && (
                  <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                    <MapPin size={10} /> {p.province}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-6">
            <div className="flex justify-between text-xs text-white/70 mb-1.5">
              <span>${(p.received_cents / 100).toFixed(0)} received</span>
              <span>Goal: {p.level_label || `$${p.level_cents / 100}`}</span>
            </div>
            <div className="h-2.5 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#ccff00] rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs text-white/60">
              <span>
                {p.pledge_count} supporter{p.pledge_count !== 1 ? "s" : ""}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={11} /> {p.days_left} day{p.days_left !== 1 ? "s" : ""} left
              </span>
            </div>
          </div>

          {p.target_met && (
            <div className="mt-4 flex items-center gap-2 bg-[#ccff00]/20 border border-[#ccff00]/30 rounded-xl px-4 py-2.5">
              <CheckCircle2 size={16} className="text-[#ccff00] shrink-0" />
              <p className="text-sm font-bold text-[#ccff00]">Target reached!</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="px-5 py-5 space-y-4">

        {/* What the money is for */}
        {p.purpose_text && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-2">
              What the money is for
            </h2>
            <p className="text-sm text-gray-800 leading-relaxed">{p.purpose_text}</p>
          </section>
        )}

        {/* Payment destination */}
        {p.payee_type && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3">
              Payment destination
            </h2>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-100 rounded-lg shrink-0">
                <CreditCard size={16} className="text-gray-500" />
              </div>
              <div>
                <p className="text-sm font-bold text-gray-900">
                  {p.payee_type === "self"
                    ? `Pay ${p.first_name} directly`
                    : (PAYEE_LABELS[p.payee_type] ?? p.payee_type)}
                  {p.payee_provider && (
                    <span className="font-normal text-gray-500">
                      {" · "}{p.payee_provider}
                    </span>
                  )}
                </p>
                {p.masked_payee_account && (
                  <p className="text-xs font-mono text-gray-500 mt-0.5">
                    {p.masked_payee_account}
                  </p>
                )}
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-3">
              GRS never holds your money. You pay the verified payee directly.
            </p>
          </section>
        )}

        {/* Videos */}
        {p.videos.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3">
              Training Videos
            </h2>
            <div className="space-y-2">
              {p.videos.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-gray-200"
                >
                  <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden relative">
                    <Play size={18} className="text-gray-400" />
                    {v.thumbnail_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={v.thumbnail_url}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">
                      {v.title ?? "Training clip"}
                    </p>
                    {v.duration_seconds != null && (
                      <p className="text-xs text-gray-400">
                        {Math.floor(v.duration_seconds / 60)}m {v.duration_seconds % 60}s
                      </p>
                    )}
                  </div>
                  <Play size={16} className="text-gray-300 shrink-0" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Support button — greyed out; not interactive in preview */}
        <div className="w-full py-4 bg-[#1a4329]/30 text-white/60 font-black rounded-2xl text-base text-center select-none">
          I want to support {p.first_name}
        </div>

        {/* Card ID row */}
        <div className="bg-white rounded-2xl border border-gray-200 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-black text-gray-700">Card ID</p>
            <p className="font-mono text-sm font-bold text-gray-900 tracking-widest mt-0.5">
              {p.display_code ?? p.public_code}
            </p>
          </div>
          <span className="shrink-0 px-4 py-2 border border-[#1a4329] text-[#1a4329] font-black text-xs rounded-xl opacity-40 select-none">
            Check this card ID
          </span>
        </div>

        {/* Disclaimer */}
        <p className="text-xs text-gray-400 italic text-center px-2">{p.disclaimer}</p>

        {/* Public link — only rendered when showLink is true (image capture) */}
        {showLink && (
          <p className="text-[11px] font-bold text-[#1a4329] text-center tracking-wide pb-1">
            grassrootssports.live/gift-cards/{p.public_code}
          </p>
        )}
      </div>
    </div>
  );
}
