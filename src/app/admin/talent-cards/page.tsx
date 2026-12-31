// src/app/admin/talent-cards/page.tsx
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2, LayoutGrid, Shuffle, Download, Copy, Check, AlertCircle, Star,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import { safeArray } from "@/lib/safe-array";
import CoachCardsPanel from "@/components/admin/CoachCardsPanel";

// ── Types ────────────────────────────────────────────────────────────────────

interface TalentCardPlayer {
  user_id: number;
  first_name: string;
  position: string | null;
  province: string | null;
  gender: string | null;
  tier: string | null;
  detail_count?: number;
  starred?: boolean;
}

interface PageData {
  data: TalentCardPlayer[];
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

const POSITIONS = [
  "Goalkeeper", "Defender", "Midfielder", "Forward",
  "Centre-Back", "Full-Back", "Central Midfield", "Winger", "Striker",
];

const GENDERS = [
  { label: "All genders", value: "" },
  { label: "Male", value: "male" },
  { label: "Female", value: "female" },
];

const TIERS = [
  { label: "All ages", value: "" },
  { label: "Adults (18+)", value: "adult" },
  { label: "Under 18", value: "minor" },
];

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminTalentCardsPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  // ── Filters ──────────────────────────────────────────────────────────────
  const [province, setProvince] = useState("");
  const [position, setPosition] = useState("");
  const [gender, setGender]     = useState("");
  const [tier, setTier]         = useState("");
  const [starredOnly, setStarredOnly] = useState(false);
  const [page, setPage]         = useState(1);

  // ── Tab ──────────────────────────────────────────────────────────────────
  const [tab, setTab] = useState<"players" | "coaches">("players");

  // ── List ─────────────────────────────────────────────────────────────────
  const [pageData, setPageData]       = useState<PageData | null>(null);
  const [listLoading, setListLoading] = useState(true);

  // ── Card ─────────────────────────────────────────────────────────────────
  const [selected, setSelected]     = useState<TalentCardPlayer | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError]   = useState<string | null>(null);
  const [imageUrl, setImageUrl]     = useState<string | null>(null);
  const [caption, setCaption]       = useState<string | null>(null);
  const [copied, setCopied]         = useState(false);
  const blobRef   = useRef<Blob | null>(null);
  const imgUrlRef = useRef<string | null>(null);

  // ── Random ───────────────────────────────────────────────────────────────
  const [randomLoading, setRandomLoading] = useState(false);

  // ── Auth guard ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || user.role !== "admin") { router.push("/login"); }
  }, [hasHydrated, user, router]);

  // ── Revoke blob URL on unmount ────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (imgUrlRef.current) URL.revokeObjectURL(imgUrlRef.current);
    };
  }, []);

  // ── Load list ─────────────────────────────────────────────────────────────
  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (province) params.set("province", province);
      if (position) params.set("position", position);
      if (gender)   params.set("gender", gender);
      if (tier)        params.set("tier", tier);
      if (starredOnly) params.set("starred", "1");
      const res = await api.get(`/admin/talent-cards?${params}`);
      setPageData(res.data as PageData);
    } catch {
      setPageData(null);
    } finally {
      setListLoading(false);
    }
  }, [province, position, gender, tier, starredOnly, page]);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { setPage(1); }, [province, position, gender, tier, starredOnly]);

  // ── Load card (image + caption) ───────────────────────────────────────────
  const loadCard = useCallback(async (player: TalentCardPlayer) => {
    // revoke previous blob URL
    if (imgUrlRef.current) {
      URL.revokeObjectURL(imgUrlRef.current);
      imgUrlRef.current = null;
    }
    blobRef.current = null;
    setSelected(player);
    setCardLoading(true);
    setCardError(null);
    setImageUrl(null);
    setCaption(null);

    try {
      const [imgRes, capRes] = await Promise.all([
        api.get(`/admin/talent-cards/${player.user_id}/image`, { responseType: "blob" }),
        api.get(`/admin/talent-cards/${player.user_id}/caption`),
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

  // ── Random player ─────────────────────────────────────────────────────────
  const handleRandom = async () => {
    if (cardLoading || randomLoading) return;
    setRandomLoading(true);
    setCardError(null);
    try {
      const params = new URLSearchParams();
      if (province)    params.set("province", province);
      if (starredOnly) params.set("starred", "1");
      const res = await api.get(`/admin/talent-cards/random?${params}`);
      await loadCard(res.data as TalentCardPlayer);
    } catch {
      setCardError("Could not fetch a random player.");
    } finally {
      setRandomLoading(false);
    }
  };

  // ── Download PNG ──────────────────────────────────────────────────────────
  const handleDownload = () => {
    if (!blobRef.current || !selected) return;
    const provinceSlug = (selected.province ?? "unknown")
      .toLowerCase().replace(/\s+/g, "-");
    const nameSlug = selected.first_name.toLowerCase().replace(/\s+/g, "-");
    const url = URL.createObjectURL(blobRef.current);
    const a   = document.createElement("a");
    a.href     = url;
    a.download = `grs-times-${provinceSlug}-${nameSlug}.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── Copy caption ──────────────────────────────────────────────────────────
  const handleCopy = async () => {
    if (!caption) return;
    await navigator.clipboard.writeText(caption);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const players    = safeArray<TalentCardPlayer>(pageData);
  const isRendering = cardLoading || randomLoading;

  if (!hasHydrated) return null;

  return (
    <div className="min-h-screen bg-[#f4f2ee]">

      {/* ── Header ── */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <LayoutGrid size={18} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900">Talent Cards</h1>
            {tab === "players" && pageData && (
              <p className="text-xs text-gray-400">
                {pageData.total} player{pageData.total !== 1 ? "s" : ""}
              </p>
            )}
          </div>

          {/* Tabs */}
          <div className="flex gap-1 ml-2">
            <button
              onClick={() => setTab("players")}
              className={`px-3 py-1.5 text-sm font-bold rounded-lg transition-colors ${
                tab === "players"
                  ? "bg-[#1a4329] text-white"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              Players
            </button>
            <button
              onClick={() => setTab("coaches")}
              className={`px-3 py-1.5 text-sm font-bold rounded-lg transition-colors ${
                tab === "coaches"
                  ? "bg-[#1a4329] text-white"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              Coaches
            </button>
          </div>

          {tab === "players" && (
            <button
              onClick={handleRandom}
              disabled={isRendering}
              className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-[#1a4329] text-white hover:bg-[#1a4329]/90 disabled:opacity-50 transition-colors"
            >
              {randomLoading
                ? <Loader2 size={14} className="animate-spin" />
                : <Shuffle size={14} />
              }
              Random player
            </button>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-5 space-y-5">

        {tab === "coaches" ? (
          <CoachCardsPanel />
        ) : (
          <>

        {/* ── Filters ── */}
        <div className="flex flex-wrap gap-2">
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

          <select
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[#1a5c2a] focus:outline-none"
          >
            <option value="">All positions</option>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[#1a5c2a] focus:outline-none"
          >
            {GENDERS.map((g) => (
              <option key={g.value} value={g.value}>{g.label}</option>
            ))}
          </select>

          <select
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm focus:border-[#1a5c2a] focus:outline-none"
          >
            {TIERS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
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
            Starred only
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          {/* ── Player list ── */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {listLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 size={24} className="animate-spin text-gray-400" />
              </div>
            ) : players.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-gray-300">
                <LayoutGrid size={32} className="mb-3 opacity-40" />
                <p className="text-sm">No players found</p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-gray-100">
                  {players.map((p) => (
                    <button
                      key={p.user_id}
                      onClick={() => loadCard(p)}
                      disabled={isRendering}
                      className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors disabled:opacity-50 ${
                        selected?.user_id === p.user_id
                          ? "bg-[#1a4329]/5 border-l-2 border-[#1a4329]"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-bold text-gray-900 truncate">
                              {p.first_name}
                            </p>
                            {p.starred && (
                              <Star size={12} className="shrink-0 text-amber-500 fill-amber-400" />
                            )}
                          </div>
                          <p className="text-xs text-gray-400 mt-0.5 truncate">
                            {[p.position, p.province, p.gender].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        {p.tier && (
                          <span className="shrink-0 text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full uppercase">
                            {p.tier}
                          </span>
                        )}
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
                <p className="text-sm">Select a player to preview their card</p>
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
                    alt={`Talent card for ${selected.first_name}`}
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

          </>
        )}

      </div>
    </div>
  );
}
