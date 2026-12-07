"use client";
// src/components/sponsorship/RewardsPanel.tsx
// Reward cards shown on the public case page. Clicking a card pre-selects it in the SupportNow modal.

import { Gift, Clock, Users } from "lucide-react";

const GRS_GREEN = "#1a5c2a";
const GOLD      = "#c8962a";

export interface Reward {
  id: string;
  title: string;
  description: string | null;
  amount_cents: number | null;
  quantity_limit: number | null;
  claimed_count: number;
  needs_address: boolean;
  duration: string | null;
  photo_url: string | null;
  sort_order: number;
}

interface Props {
  rewards: Reward[];
  onSelectReward: (id: string) => void;
  selectedId?: string | null;
}

function fmt(cents: number) {
  return "USD " + (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export default function RewardsPanel({ rewards, onSelectReward, selectedId }: Props) {
  if (!rewards || rewards.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5">
      <div className="flex items-center gap-2 mb-4">
        <Gift size={16} style={{ color: GOLD }} />
        <span className="text-sm font-bold text-gray-900">Support Rewards</span>
        <span className="text-xs text-gray-400 ml-1">— thank-you gifts from the athlete</span>
      </div>

      <div className="space-y-3">
        {rewards.map((r) => {
          const remaining = r.quantity_limit != null ? r.quantity_limit - r.claimed_count : null;
          const isSoldOut = remaining !== null && remaining <= 0;
          const isSelected = selectedId === r.id;

          return (
            <button
              key={r.id}
              type="button"
              disabled={isSoldOut}
              onClick={() => !isSoldOut && onSelectReward(r.id)}
              className={`w-full text-left rounded-xl border p-3 transition-all ${
                isSoldOut
                  ? "opacity-50 cursor-not-allowed border-gray-100 bg-gray-50"
                  : isSelected
                  ? "border-[#1a5c2a] bg-[#f0fdf4] shadow-sm"
                  : "border-gray-200 bg-white hover:border-[#1a5c2a]/40 hover:shadow-sm cursor-pointer"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-gray-900 truncate">{r.title}</span>
                    {isSoldOut && (
                      <span className="text-[10px] font-bold bg-gray-200 text-gray-500 px-1.5 py-0.5 rounded-full">
                        SOLD OUT
                      </span>
                    )}
                  </div>
                  {r.description && (
                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{r.description}</p>
                  )}
                  <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                    {r.duration && (
                      <span className="flex items-center gap-1 text-[11px] text-gray-400">
                        <Clock size={10} /> {r.duration}
                      </span>
                    )}
                    {remaining !== null && !isSoldOut && (
                      <span className="flex items-center gap-1 text-[11px] text-gray-400">
                        <Users size={10} /> {remaining} left
                      </span>
                    )}
                  </div>
                </div>
                {r.amount_cents && r.amount_cents > 0 && (
                  <div
                    className="flex-shrink-0 text-xs font-bold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: GOLD + "22", color: GOLD }}
                  >
                    {fmt(r.amount_cents)}+
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-gray-400 mt-3">
        Select a reward to claim it when you support this athlete.
      </p>
    </div>
  );
}
