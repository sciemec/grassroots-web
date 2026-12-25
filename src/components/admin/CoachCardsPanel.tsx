// src/components/admin/CoachCardsPanel.tsx
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Loader2, LayoutGrid, Download, Copy, Check, AlertCircle, Star, BadgeCheck,
} from "lucide-react";
import api from "@/lib/api";
import { safeArray } from "@/lib/safe-array";

// ── Types ─────────────────────────────────────────────────────────────────────

interface CoachCard {
  user_id: number;
  coach_name: string;
  province: string;
  org_name: string | null;
  player_count: number;
  is_verified: boolean;
  starred: boolean;
}

interface PageData {
  data: CoachCard[];
  current_page: number;
  last_page: number;
  total: number;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PROVINCES = [
  "Harare", "Bulawayo", "Manicaland", "Mashonaland Central",
  "Mashonaland East", "Mashonaland West", "Masvingo",
  "Matabeleland North", "Matabeleland South", "Midlands",
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function CoachCardsPanel() {
  // ── Filters ────────────────────────────────────────────────────────────────
  const [province, setProvince]       = useState("");
  const [starredOnly, setStarredOnly] = useState(false);
  const [page, setPage]               = useState(1);

  // ── List ───────────────────────────────────────────────────────────────────
  const [pageData, setPageData]       = useState<PageData | null>(null);
  const [listLoading, setListLoading] = useState(true);

  // ── Card ───────────────────────────────────────────────────────────────────
  const [selected, setSelected]       = useState<CoachCard | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError]     = useState<string | null>(null);
  const [imageUrl, setImageUrl]       = useState<string | null>(null);
  const [caption, setCaption]         = useState<string | null>(null);
  const [copied, setCopied]           = useState(false);
  const blobRef   = useRef<Blob | null>(null);
  const imgUrlRef = useRef<string | null>(null);

  // ── Revoke blob URL on unmount ─────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (imgUrlRef.current) URL.revokeObjectURL(imgUrlRef.current);
    };
  }, []);

  // ── Load list ──────────────────────────────────────────────────────────────
  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (province)    params.set("province", province);
      if (starredOnly) params.set("min_players", "5");
      const res = await api.get(`/admin/talent-cards/coaches?${params}`);
      setPageData(res.data as PageData);
    } catch {
      setPageData(null);
    } finally {
      setListLoading(false);
    }
  }, [province, starredOnly, page]);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { setPage(1); }, [province, starredOnly]);

  // ── Load card (image + caption) ────────────────────────────────────────────
  const loadCard = useCallback(async (coach: CoachCard) => {
    if (imgUrlRef.current) {
      URL.revokeObjectURL(imgUrlRef.current);
      imgUrlRef.current = null;
    }
    blobRef.current = null;
    setSelected(coach);
    setCardLoading(true);
    setCardError(null);
    setImageUrl(null);
    setCaption(null);

    try {
      const [imgRes, capRes] = await Promise.all([
        api.get(`/admin/talent-cards/coaches/${coach.user_id}/image`, { responseType: "blob" }),
        api.get(`/admin/talent-cards/coaches/${coach.user_id}/caption`),
      ]);
      const blob = imgRes.data as Blob;
      blobRef.current = blob;
      const url = URL.createObjectURL(blob);
      imgUrlRef.current = url;
      setImageUrl(url);
      const capData = capRes.data;
      setCaption(
        typeof capData === "string"
          ? capData
          : (capData as { caption?: string })?.caption ?? ""
      );
    } catch {
      setCardError("Could not generate card. Please try again.");
    } finally {
      setCardLoading(false);
    }
  }, []);

  // ── Download PNG ───────────────────────────────────────────────────────────
  const handleDownload = () => {
    if (!blobRef.current || !selected) return;
    const provinceSlug = (selected.province ?? "unknown")
      .toLowerCase().replace(/\s+/g, "-");
    const firstName  = selected.coach_name.split(" ")[0];
    const nameSlug   = firstName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const url = URL.createObjectURL(blobRef.current);
    const a   = document.createElement("a");
    a.href     = url;
    a.download = `grs-times-coach-${provinceSlug}-${nameSlug}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── Copy caption ───────────────────────────────────────────────────────────
  const handleCopy = async () => {
    if (!caption) return;
    await navigator.clipboard.writeText(caption);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // ── Derived ────────────────────────────────────────────────────────────────
  const coaches     = safeArray<CoachCard>(pageData);
  const isRendering = cardLoading;

  return (
    <div className="space-y-5">

      {pageData && (
        <p className="text-xs text-gray-500">
          {pageData.total} coach{pageData.total !== 1 ? "es" : ""} eligible
        </p>
      )}

      {/* ── Filters ── */}
      <div className="flex flex-wrap gap-2 items-center">
        <select
          value={province}
          onChange={(e) => setProvince(e.target.value)}
          className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[#1a5c2a] focus:outline-none"
        >
          <option value="">All provinces</option>
          {PROVINCES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>

        <label className="flex items-center gap-2 h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm cursor-pointer select-none">
          <input
            type="checkbox"
            checked={starredOnly}
            onChange={(e) => setStarredOnly(e.target.checked)}
            className="accent-[#1a4329]"
          />
          <Star size={13} className="text-amber-500" />
          Starred only (5+ players)
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* ── Coach list ── */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {listLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 size={24} className="animate-spin text-gray-400" />
            </div>
          ) : coaches.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-300">
              <LayoutGrid size={32} className="mb-3 opacity-40" />
              <p className="text-sm">No coaches found</p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-gray-100">
                {coaches.map((c) => (
                  <button
                    key={c.user_id}
                    onClick={() => loadCard(c)}
                    disabled={isRendering}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors disabled:opacity-50 ${
                      selected?.user_id === c.user_id
                        ? "bg-[#1a4329]/5 border-l-2 border-[#1a4329]"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-gray-900 truncate">
                            {c.coach_name}
                          </p>
                          {c.starred && (
                            <Star size={12} className="shrink-0 text-amber-500 fill-amber-400" />
                          )}
                          {c.is_verified && (
                            <BadgeCheck size={13} className="shrink-0 text-[#1a5c2a]" />
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5 truncate">
                          {[c.province !== "—" ? c.province : null, c.org_name]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {c.player_count} players
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {pageData && pageData.last_page > 1 && (
                <div className="flex items-center justify-center gap-3 px-4 py-3 border-t border-gray-100">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-3 py-1.5 text-xs font-bold border border-gray-200 rounded-lg disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="text-xs text-gray-500">
                    {page} / {pageData.last_page}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pageData.last_page, p + 1))}
                    disabled={page === pageData.last_page}
                    className="px-3 py-1.5 text-xs font-bold border border-gray-200 rounded-lg disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Card preview ── */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm">
          {!selected ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-300">
              <LayoutGrid size={40} className="mb-3 opacity-30" />
              <p className="text-sm">Select a coach to preview their card</p>
            </div>
          ) : cardLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 size={28} className="animate-spin text-[#1a4329]" />
              <p className="text-sm text-gray-500">Generating card…</p>
            </div>
          ) : cardError ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <AlertCircle size={28} className="text-red-400" />
              <p className="text-sm text-red-500">{cardError}</p>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={imageUrl}
                  alt={`Coach card for ${selected.coach_name}`}
                  className="w-full rounded-xl border border-gray-100 object-contain"
                />
              )}

              {caption !== null && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">
                    Suggested Caption
                  </p>
                  <div className="relative">
                    <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap border border-gray-200 rounded-xl p-3 pr-10 bg-gray-50">
                      {caption}
                    </p>
                    <button
                      onClick={handleCopy}
                      title="Copy caption"
                      className="absolute top-2 right-2 p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-white transition-colors"
                    >
                      {copied
                        ? <Check size={14} className="text-green-500" />
                        : <Copy size={14} />
                      }
                    </button>
                  </div>
                </div>
              )}

              <button
                onClick={handleDownload}
                disabled={!imageUrl || isRendering}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#1a4329] text-white hover:bg-[#1a4329]/90 disabled:opacity-50 transition-colors"
              >
                <Download size={15} />
                Download PNG
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
