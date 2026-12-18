"use client";

import { useState, useEffect } from "react";
import {
  CheckCircle2, Circle, ChevronRight, Loader2, Gift,
  Video, Target, ShieldCheck, AlertCircle, ExternalLink, Flame,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface UnlockStatus {
  can_unlock: boolean;
  verified: boolean;
  videos_ok: boolean;
  goal_ok: boolean;
  arena_ok: boolean;
  videos_distinct_days: number;
  arena_total: number;
  arena_recent: number;
  arena_required_total: number;
  arena_required_recent: number;
  arena_recent_days: number;
  draft_id: string | null;
  draft_level: number | null;
  disclaimer: string;
}

interface GiftCard {
  id: string;
  status: "draft" | "in_review" | "live" | "hidden" | "closed" | "funded";
  public_code: string;
  goal_text: string | null;
  level_cents: number;
  level_label: string | null;
  received_cents: number;
  target_met: boolean;
  days_left: number | null;
  selected_video_ids: string[];
}

const LEVELS = [
  { cents: 10000, label: "$100 — Match Kit",   desc: "Boots, jersey, shorts, bag, water bottle" },
  { cents: 20000, label: "$200 — Training",     desc: "Match Kit + ball, cones, tights" },
  { cents: 30000, label: "$300 — Full Season",  desc: "Training + tracksuit, gloves, sneakers" },
];

const STATUS_LABEL: Record<GiftCard["status"], { text: string; color: string }> = {
  draft:     { text: "Draft",      color: "bg-gray-100 text-gray-600" },
  in_review: { text: "In Review",  color: "bg-amber-100 text-amber-700" },
  live:      { text: "Live",       color: "bg-green-100 text-green-700" },
  hidden:    { text: "Hidden",     color: "bg-red-100 text-red-700" },
  closed:    { text: "Closed",     color: "bg-gray-100 text-gray-500" },
  funded:    { text: "Funded ✓",   color: "bg-emerald-100 text-emerald-700" },
};

// ── Page ─────────────────────────────────────────────────────────────────────

export default function PlayerGiftCardPage() {
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState<string | null>(null);
  const [unlock, setUnlock]           = useState<UnlockStatus | null>(null);
  const [cards, setCards]             = useState<GiftCard[]>([]);
  const [creating, setCreating]       = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Draft form — persisted to localStorage so progress survives a refresh
  const [goalText, setGoalText]     = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("gc_draft_goal") ?? "") : ""
  );
  const [levelCents, setLevelCents] = useState<number>(() => {
    if (typeof window === "undefined") return 10000;
    return parseInt(localStorage.getItem("gc_draft_level") ?? "10000", 10);
  });

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) return;
    load();
  }, [hasHydrated, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [unlockRes, mineRes] = await Promise.all([
        api.get("/gift-cards/unlock-status").catch(() => null),
        api.get("/gift-cards/mine").catch(() => null),
      ]);
      if (!unlockRes) {
        setLoadError("Couldn't load your card data. Please try again.");
      } else {
        setUnlock(unlockRes.data);
      }
      if (mineRes) setCards(mineRes.data.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  const handleGoalChange = (v: string) => {
    setGoalText(v);
    localStorage.setItem("gc_draft_goal", v);
  };
  const handleLevelChange = (v: number) => {
    setLevelCents(v);
    localStorage.setItem("gc_draft_level", String(v));
  };

  const createDraft = async () => {
    setCreating(true);
    setSubmitError(null);
    try {
      await api.post("/gift-cards", { goal_text: goalText || null, level_cents: levelCents });
      localStorage.removeItem("gc_draft_goal");
      localStorage.removeItem("gc_draft_level");
      await load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message ?? "Could not create draft.";
      setSubmitError(msg);
    } finally {
      setCreating(false);
    }
  };

  const submitCard = async (cardId: string) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.post(`/gift-cards/${cardId}/submit`);
      await load();
    } catch (err: unknown) {
      const errors = (err as { response?: { data?: { errors?: string[] } } })
        ?.response?.data?.errors;
      setSubmitError(errors ? errors.join(" ") : "Could not submit card.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasHydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f4f2ee]">
        <Loader2 className="animate-spin text-[#1a4329]" size={28} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col h-screen items-center justify-center gap-5 bg-[#f4f2ee] px-6 text-center">
        <Gift size={40} className="text-[#1a4329]" />
        <div>
          <p className="text-lg font-black text-gray-900">Sponsorship Gift Card</p>
          <p className="text-sm text-gray-500 mt-1">Sign in to access your gift card.</p>
        </div>
        <a
          href="/login"
          className="px-6 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm"
        >
          Sign in
        </a>
      </div>
    );
  }

  if (!loading && loadError) {
    return (
      <div className="min-h-screen bg-[#f4f2ee] flex flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertCircle size={36} className="text-red-400" />
        <div>
          <p className="text-sm font-bold text-gray-900">{loadError}</p>
          <p className="text-xs text-gray-400 mt-1">Check your connection or try refreshing.</p>
        </div>
        <button
          onClick={load}
          className="px-6 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm"
        >
          Try again
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f4f2ee]">
        <Loader2 className="animate-spin text-[#1a4329]" size={28} />
      </div>
    );
  }

  const openCard  = cards.find((c) => ["draft", "in_review", "live"].includes(c.status));
  const draftCard = cards.find((c) => c.status === "draft");
  const pastCards = cards.filter((c) => ["closed", "funded", "hidden"].includes(c.status));

  return (
    <div className="min-h-screen bg-[#f4f2ee] pb-24">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-5">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <Gift size={20} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">Sponsorship Gift Card</h1>
            <p className="text-xs text-gray-500">Ask your community for kit support</p>
          </div>
        </div>

        {/* Disclaimer */}
        {unlock && (
          <p className="text-xs text-gray-400 italic border border-gray-200 rounded-xl px-4 py-3 bg-white">
            {unlock.disclaimer}
          </p>
        )}

        {/* ── Unlock Checklist (shown when no open card) ── */}
        {!openCard && unlock && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                Unlock Requirements
              </h2>
            </div>
            <div className="divide-y divide-gray-100">
              <CheckRow
                ok={unlock.verified}
                icon={<ShieldCheck size={16} />}
                title="Admin-verified identity"
                sub={unlock.verified ? "Verified" : "Pending admin review"}
              />
              <CheckRow
                ok={unlock.videos_ok}
                icon={<Video size={16} />}
                title="3 training videos on 3 different days"
                sub={`${unlock.videos_distinct_days} qualifying day(s) in the last 30 days`}
              />
              <CheckRow
                ok={unlock.goal_ok}
                icon={<Target size={16} />}
                title="Goal text"
                sub={unlock.goal_ok ? "Written" : "Add a goal below"}
              />
              <ArenaCheckRow unlock={unlock} />
            </div>
          </section>
        )}

        {/* ── Active card summary ── */}
        {openCard && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-sm font-black text-gray-900">Your Card</h2>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${STATUS_LABEL[openCard.status].color}`}>
                {STATUS_LABEL[openCard.status].text}
              </span>
            </div>
            <div className="px-5 py-4 space-y-3">
              <Detail label="Level" value={openCard.level_label ?? `$${openCard.level_cents / 100}`} />
              {openCard.goal_text && (
                <Detail label="Goal" value={openCard.goal_text} clamp />
              )}
              {openCard.status === "live" && (
                <>
                  <div>
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                      <span>Received</span>
                      <span>${(openCard.received_cents / 100).toFixed(0)} / ${(openCard.level_cents / 100)}</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1a4329] rounded-full transition-all"
                        style={{ width: `${Math.min(100, (openCard.received_cents / openCard.level_cents) * 100)}%` }}
                      />
                    </div>
                    {openCard.days_left !== null && (
                      <p className="text-xs text-gray-400 mt-1 text-right">{openCard.days_left} days left</p>
                    )}
                  </div>
                  <a
                    href={`/gift-cards/${openCard.public_code}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1a4329]"
                  >
                    View public card <ExternalLink size={13} />
                  </a>
                </>
              )}
              {openCard.status === "in_review" && (
                <p className="text-xs text-amber-600 font-medium">
                  Submitted for admin review. You&apos;ll be notified when it goes live.
                </p>
              )}
            </div>
            {openCard.status === "draft" && (
              <div className="px-5 pb-5">
                {submitError && <ErrorBox message={submitError} />}
                <button
                  onClick={() => submitCard(openCard.id)}
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
                >
                  {submitting && <Loader2 size={14} className="animate-spin" />}
                  Submit for Review
                </button>
              </div>
            )}
          </section>
        )}

        {/* ── Draft creation form ── */}
        {!openCard && unlock && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">Create Your Card</h2>
              <p className="text-xs text-gray-400 mt-0.5">Progress is saved as you type</p>
            </div>
            <div className="px-5 py-5 space-y-5">
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  Your Goal *
                </label>
                <textarea
                  rows={4}
                  value={goalText}
                  onChange={(e) => handleGoalChange(e.target.value)}
                  placeholder="What do you need and why? (e.g. 'I need boots and a training kit to join the provincial squad trials in January...')"
                  className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 resize-none bg-gray-50"
                  maxLength={1000}
                />
                <p className="text-xs text-gray-400 text-right mt-1">{goalText.length}/1000</p>
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  Kit Level
                </label>
                <div className="space-y-2">
                  {LEVELS.map((lv) => (
                    <button
                      key={lv.cents}
                      onClick={() => handleLevelChange(lv.cents)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                        levelCents === lv.cents
                          ? "border-[#1a4329] bg-[#1a4329]/5"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <span className={`font-black ${levelCents === lv.cents ? "text-[#1a4329]" : "text-gray-800"}`}>
                        {lv.label}
                      </span>
                      <span className="block text-xs text-gray-500 mt-0.5 font-normal">{lv.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800">
                <strong>Video notice:</strong> After saving, you can attach up to 3 training videos from your vault.
                They will be visible to anyone who views your public card.
              </div>

              {submitError && <ErrorBox message={submitError} />}

              <button
                onClick={createDraft}
                disabled={creating || !goalText.trim()}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
              >
                {creating && <Loader2 size={14} className="animate-spin" />}
                Save Draft
              </button>

              {!unlock.can_unlock && (
                <p className="text-xs text-gray-400 text-center">
                  Save a draft now — you can submit once all 3 requirements above are met.
                </p>
              )}
            </div>
          </section>
        )}

        {/* ── Video selection for draft card ── */}
        {draftCard && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">Training Videos</h2>
              <p className="text-xs text-gray-400 mt-0.5">Pick up to 3 — these will be public on your card</p>
            </div>
            <div className="px-5 py-4">
              <VideoSelector cardId={draftCard.id} selected={draftCard.selected_video_ids} onSaved={load} />
            </div>
          </section>
        )}

        {/* ── Past cards ── */}
        {pastCards.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">Past Cards</h2>
            </div>
            <div className="divide-y divide-gray-100">
              {pastCards.map((c) => (
                <div key={c.id} className="px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-gray-900">{c.level_label ?? `$${c.level_cents / 100}`}</p>
                    <p className="text-xs text-gray-400 mt-0.5">${(c.received_cents / 100).toFixed(0)} received</p>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${STATUS_LABEL[c.status].color}`}>
                    {STATUS_LABEL[c.status].text}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// ── Helper components ─────────────────────────────────────────────────────────

function CheckRow({ ok, icon, title, sub }: {
  ok: boolean; icon: React.ReactNode; title: string; sub: string;
}) {
  return (
    <div className="px-5 py-3.5 flex items-center gap-3">
      <div className={`shrink-0 ${ok ? "text-green-600" : "text-gray-300"}`}>
        {ok ? <CheckCircle2 size={18} /> : <Circle size={18} />}
      </div>
      <div className={`p-1.5 rounded-lg shrink-0 ${ok ? "bg-green-50 text-green-600" : "bg-gray-100 text-gray-400"}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-bold ${ok ? "text-gray-900" : "text-gray-500"}`}>{title}</p>
        <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
      </div>
      {ok && <ChevronRight size={14} className="text-gray-300 shrink-0" />}
    </div>
  );
}

function ArenaCheckRow({ unlock }: { unlock: UnlockStatus }) {
  const ok          = unlock.arena_ok;
  const total       = unlock.arena_total;
  const reqTotal    = unlock.arena_required_total;
  const recent      = unlock.arena_recent;
  const reqRecent   = unlock.arena_required_recent;
  const rDays       = unlock.arena_recent_days;
  const totalOk     = total >= reqTotal;
  const recentOk    = recent >= reqRecent;

  let sub = ok
    ? `${total} posts, ${recent} in the last ${rDays} days`
    : !totalOk
      ? `${total} of ${reqTotal} total posts. Post ${reqTotal - total} more to unlock.`
      : `Need ${reqRecent} post in the last ${rDays} days — post once to unlock.`;

  return (
    <div className="px-5 py-3.5 flex items-start gap-3">
      <div className={`shrink-0 mt-0.5 ${ok ? "text-green-600" : "text-gray-300"}`}>
        {ok ? <CheckCircle2 size={18} /> : <Circle size={18} />}
      </div>
      <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${ok ? "bg-green-50 text-green-600" : "bg-gray-100 text-gray-400"}`}>
        <Flame size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-bold ${ok ? "text-gray-900" : "text-gray-500"}`}>
          Active on the Arena
        </p>
        <p className="text-xs text-gray-400 mt-0.5">{sub}</p>
        {!ok && (
          <a href="/arena" className="inline-flex items-center gap-1 mt-1.5 text-xs font-bold text-[#1a4329]">
            Go to Arena <ChevronRight size={11} />
          </a>
        )}
        {/* Progress bar for total posts */}
        {!totalOk && (
          <div className="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden w-32">
            <div
              className="h-full bg-amber-400 rounded-full"
              style={{ width: `${Math.min(100, (total / reqTotal) * 100)}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Detail({ label, value, clamp }: { label: string; value: string; clamp?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wider font-bold">{label}</p>
      <p className={`text-sm font-bold text-gray-900 mt-0.5 ${clamp ? "line-clamp-2" : ""}`}>{value}</p>
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
      <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
      <p className="text-xs text-red-600">{message}</p>
    </div>
  );
}

interface VaultVideo { id: string; title: string | null; duration_seconds: number | null; }

function VideoSelector({ cardId, selected, onSaved }: {
  cardId: string; selected: string[]; onSaved: () => void;
}) {
  const [vault, setVault]     = useState<VaultVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [chosen, setChosen]   = useState<string[]>(selected);
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);

  useEffect(() => {
    api.get("/player/vault")
      .then((r) => setVault(r.data?.data ?? r.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggle = (id: string) => {
    setSaved(false);
    setChosen((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.patch(`/gift-cards/${cardId}`, { selected_video_ids: chosen });
      setSaved(true);
      onSaved();
    } catch { /* silent */ }
    finally { setSaving(false); }
  };

  if (loading) return (
    <div className="flex justify-center py-6">
      <Loader2 size={18} className="animate-spin text-gray-400" />
    </div>
  );
  if (vault.length === 0) return (
    <p className="text-sm text-gray-400 text-center py-4">
      No vault videos yet.{" "}
      <a href="/player/vault" className="text-[#1a4329] font-bold underline">Upload training clips</a>.
    </p>
  );

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {vault.slice(0, 10).map((v) => {
          const isChosen = chosen.includes(v.id);
          const atMax    = chosen.length >= 3 && !isChosen;
          return (
            <button
              key={v.id}
              onClick={() => !atMax && toggle(v.id)}
              disabled={atMax}
              className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-all ${
                isChosen ? "border-[#1a4329] bg-[#1a4329]/5" : "border-gray-200 hover:border-gray-300"
              } ${atMax ? "opacity-40 cursor-not-allowed" : ""}`}
            >
              <div className={`shrink-0 ${isChosen ? "text-[#1a4329]" : "text-gray-300"}`}>
                {isChosen ? <CheckCircle2 size={16} /> : <Circle size={16} />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 truncate">{v.title ?? "Untitled video"}</p>
                {v.duration_seconds != null && (
                  <p className="text-xs text-gray-400">{Math.floor(v.duration_seconds / 60)}m {v.duration_seconds % 60}s</p>
                )}
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-gray-400">{chosen.length}/3 selected</p>
      <button
        onClick={save}
        disabled={saving}
        className="w-full py-2.5 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
      >
        {saving ? "Saving…" : saved ? "Saved ✓" : "Save Video Selection"}
      </button>
    </div>
  );
}
