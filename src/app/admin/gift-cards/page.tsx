"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Gift, Search, ChevronRight, AlertTriangle } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

type CardStatus = "in_review" | "live" | "draft" | "hidden" | "closed" | "funded" | "all";

interface CardSummary {
  id: string;
  public_code: string;
  first_name: string;
  age: number | null;
  is_minor: boolean;
  position: string | null;
  province: string | null;
  status: CardStatus;
  level_cents: number;
  level_label: string | null;
  received_cents: number;
  submitted_at: string | null;
  published_at: string | null;
}

interface PageData {
  data: CardSummary[];
  current_page: number;
  last_page: number;
  total: number;
  counts: Record<CardStatus, number>;
}

const STATUS_TABS: CardStatus[] = ["in_review", "live", "draft", "hidden", "closed", "funded", "all"];

const STATUS_LABEL: Record<CardStatus, string> = {
  in_review: "In Review",
  live:      "Live",
  draft:     "Draft",
  hidden:    "Hidden",
  closed:    "Closed",
  funded:    "Funded",
  all:       "All",
};

const STATUS_DOT: Record<string, string> = {
  in_review: "bg-amber-400",
  live:      "bg-green-500",
  draft:     "bg-gray-400",
  hidden:    "bg-red-400",
  closed:    "bg-gray-300",
  funded:    "bg-emerald-500",
};

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminGiftCardsPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [tab, setTab]           = useState<CardStatus>("in_review");
  const [search, setSearch]     = useState("");
  const [page, setPage]         = useState(1);
  const [data, setData]         = useState<PageData | null>(null);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || user.role !== "admin") { router.push("/login"); return; }
  }, [hasHydrated, user, router]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: tab, page: String(page) });
      if (search) params.set("search", search);
      const res = await api.get(`/admin/gift-cards?${params}`);
      setData(res.data);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [tab, page, search]);

  useEffect(() => { load(); }, [load]);

  // Reset page when tab or search changes
  useEffect(() => { setPage(1); }, [tab, search]);

  if (!hasHydrated) return null;

  return (
    <div className="min-h-screen bg-[#f4f2ee]">
      <div className="max-w-2xl mx-auto px-4 pt-6 pb-20 space-y-5">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <Gift size={20} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">Gift Cards</h1>
            {data && (
              <p className="text-xs text-gray-400">{data.total} card{data.total !== 1 ? "s" : ""}</p>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or province…"
            className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30"
          />
        </div>

        {/* Status tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {STATUS_TABS.map((s) => (
            <button
              key={s}
              onClick={() => setTab(s)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                tab === s
                  ? "bg-[#1a4329] text-white"
                  : "bg-white border border-gray-200 text-gray-600 hover:border-gray-300"
              }`}
            >
              {STATUS_LABEL[s]}
              {data?.counts[s] != null && (
                <span className={`ml-1.5 ${tab === s ? "text-[#ccff00]" : "text-gray-400"}`}>
                  {data.counts[s]}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 size={24} className="animate-spin text-gray-400" />
          </div>
        ) : !data || data.data.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <Gift size={32} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">No cards found</p>
          </div>
        ) : (
          <div className="space-y-2">
            {data.data.map((c) => (
              <Link
                key={c.id}
                href={`/admin/gift-cards/${c.id}`}
                className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 px-4 py-3.5 hover:border-gray-300 transition-colors"
              >
                {/* Status dot */}
                <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_DOT[c.status] ?? "bg-gray-300"}`} />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-black text-gray-900">{c.first_name}</p>
                    {c.is_minor && (
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
                        MINOR
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5 truncate">
                    {[c.position, c.province, c.age ? `Age ${c.age}` : null].filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {c.level_label ?? `$${c.level_cents / 100}`}
                    {c.status === "live" && (
                      <span className="text-gray-400"> · ${(c.received_cents / 100).toFixed(0)} received</span>
                    )}
                  </p>
                </div>

                {c.status === "in_review" && (
                  <AlertTriangle size={16} className="text-amber-500 shrink-0" />
                )}
                <ChevronRight size={16} className="text-gray-300 shrink-0" />
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {data && data.last_page > 1 && (
          <div className="flex justify-center gap-3">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-4 py-2 text-sm font-bold border border-gray-200 rounded-xl disabled:opacity-40"
            >
              Previous
            </button>
            <span className="px-4 py-2 text-sm text-gray-500">
              {page} / {data.last_page}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(data.last_page, p + 1))}
              disabled={page === data.last_page}
              className="px-4 py-2 text-sm font-bold border border-gray-200 rounded-xl disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
