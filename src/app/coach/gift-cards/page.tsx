// src/app/coach/gift-cards/page.tsx
"use client";

import { useState, useEffect } from "react";
import {
  CheckCircle2, Circle, ChevronRight, Loader2, Users,
  ShieldCheck, AlertCircle, ExternalLink, DollarSign, Copy, Check, Share2,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface UnlockStatus {
  eligible: boolean;
  reason: string | null;
  is_verified: boolean;
  open_card_id: string | null;
  cooldown_until: string | null;
  draft_id: string | null;
  draft_level: number | null;
  purpose_ok: boolean;
  has_payee: boolean;
  disclaimer: string;
}

interface CoachCard {
  id: string;
  public_code: string;
  display_code: string;
  card_type: string;
  status: "draft" | "in_review" | "live" | "hidden" | "closed" | "funded";
  team_name: string | null;
  coach_confirmed: boolean;
  purpose_text: string | null;
  goal_text: string | null;
  level_cents: number;
  level_label: string;
  payee_type: string | null;
  payee_name: string | null;
  payee_provider: string | null;
  masked_payee_account: string | null;
  payee_verified: boolean;
  received_cents: number;
  target_met: boolean;
  pledges_total: number;
  submitted_at: string | null;
  published_at: string | null;
  closes_at: string | null;
  closed_at: string | null;
  days_left: number | null;
  delivery_proof_at: string | null;
  publish_fee_paid: boolean;
  created_at: string;
}

const PAYEE_LABELS: Record<string, string> = {
  coach:    "Coach (my own account)",
  club:     "Club account",
  supplier: "Supplier (shop / store)",
};

const STATUS_LABEL: Record<CoachCard["status"], { text: string; color: string }> = {
  draft:     { text: "Draft",     color: "bg-gray-100 text-gray-600" },
  in_review: { text: "In Review", color: "bg-amber-100 text-amber-700" },
  live:      { text: "Live",      color: "bg-green-100 text-green-700" },
  hidden:    { text: "Hidden",    color: "bg-red-100 text-red-700" },
  closed:    { text: "Closed",    color: "bg-gray-100 text-gray-500" },
  funded:    { text: "Funded ✓",  color: "bg-emerald-100 text-emerald-700" },
};

const LEVEL_OPTIONS = [
  { label: "$5",   cents: 500   },
  { label: "$10",  cents: 1000  },
  { label: "$20",  cents: 2000  },
  { label: "$50",  cents: 5000  },
  { label: "$100", cents: 10000 },
  { label: "$150", cents: 15000 },
  { label: "$200", cents: 20000 },
];

// ── Page ─────────────────────────────────────────────────────────────────────

export default function CoachGiftCardPage() {
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState<string | null>(null);
  const [unlock, setUnlock]           = useState<UnlockStatus | null>(null);
  const [cards, setCards]             = useState<CoachCard[]>([]);
  const [creating, setCreating]       = useState(false);
  const [codeCopied, setCodeCopied]   = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Fee state
  const [feeWaived,     setFeeWaived]     = useState(false);
  const [feeRef,        setFeeRef]        = useState<{ grs_reference: string; ecocash_txn_id: string | null } | null>(null);
  const [feeStep,       setFeeStep]       = useState<"idle" | "submitting" | "submitted">("idle");
  const [feeTxnId,      setFeeTxnId]      = useState("");
  const [feeErrMsg,     setFeeErrMsg]     = useState("");
  const [feeRefCopied,  setFeeRefCopied]  = useState(false);
  const [loadingFeeRef, setLoadingFeeRef] = useState(false);
  const [feeAmount,     setFeeAmount]     = useState(1);

  // Draft form — non-sensitive fields persisted to localStorage
  const [teamName, setTeamName] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("cgc_team_name") ?? "") : ""
  );
  const [purposeText, setPurposeText] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("cgc_purpose") ?? "") : ""
  );
  const [levelCents, setLevelCents] = useState<number>(() => {
    if (typeof window === "undefined") return 5000;
    const v = parseInt(localStorage.getItem("cgc_level") ?? "5000", 10);
    return isNaN(v) ? 5000 : v;
  });
  // Payee fields — never persisted (sensitive)
  const [payeeType,     setPayeeType]     = useState("");
  const [payeeName,     setPayeeName]     = useState("");
  const [payeeProvider, setPayeeProvider] = useState("");
  const [payeeAccount,  setPayeeAccount]  = useState("");

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) return;
    load();
  }, [hasHydrated, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load fee reference when draft card exists and fee not yet paid
  const draftCard   = cards.find((c) => c.status === "draft");
  const draftCardId = draftCard && !draftCard.publish_fee_paid ? draftCard.id : null;

  useEffect(() => {
    if (!hasHydrated || !user || !draftCardId) return;
    setLoadingFeeRef(true);
    api.get(`/coach/gift-cards/${draftCardId}/fee/request`)
      .then((res) => {
        if (res.data.fee_paid) {
          // Waiver: fee_paid=true with no amount_usd means GRS waived the fee.
          // fee_paid=true WITH amount_usd means it was paid legitimately.
          setFeeWaived(res.data.amount_usd === undefined || res.data.amount_usd === null);
          setCards((prev) =>
            prev.map((c) => c.id === draftCardId ? { ...c, publish_fee_paid: true } : c)
          );
          return;
        }
        setFeeAmount(res.data.amount_usd ?? 1);
        if (res.data.data) {
          setFeeRef(res.data.data);
          if (res.data.data.ecocash_txn_id) setFeeStep("submitted");
        }
      })
      .catch(() => {/* non-fatal */})
      .finally(() => setLoadingFeeRef(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, user, draftCardId]);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [unlockRes, mineRes] = await Promise.all([
        api.get("/coach/gift-cards/unlock-status").catch(() => null),
        api.get("/coach/gift-cards/mine").catch(() => null),
      ]);
      if (!unlockRes) {
        setLoadError("Couldn't load your card data. Please try again.");
      } else {
        setUnlock(unlockRes.data);
      }
      if (mineRes) {
        const _r = mineRes.data?.data;
        setCards(Array.isArray(_r) ? _r : []);
      }
    } finally {
      setLoading(false);
    }
  };

  const clearDraftStorage = () => {
    localStorage.removeItem("cgc_team_name");
    localStorage.removeItem("cgc_purpose");
    localStorage.removeItem("cgc_level");
  };

  const handleCopyCode = async (code: string) => {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };

  const handleFeeRefCopy = async () => {
    if (!feeRef?.grs_reference) return;
    await navigator.clipboard.writeText(feeRef.grs_reference).catch(() => {});
    setFeeRefCopied(true);
    setTimeout(() => setFeeRefCopied(false), 2000);
  };

  const handleFeeSubmit = async () => {
    if (!draftCardId) return;
    setFeeErrMsg("");
    if (!feeTxnId || feeTxnId.trim().length < 6) {
      setFeeErrMsg("Please enter your EcoCash transaction ID (at least 6 characters).");
      return;
    }
    setFeeStep("submitting");
    try {
      await api.post(`/coach/gift-cards/${draftCardId}/fee/submit`, { ecocash_txn_id: feeTxnId.trim() });
      setFeeStep("submitted");
      setFeeRef((r) => r ? { ...r, ecocash_txn_id: feeTxnId.trim() } : r);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFeeErrMsg(msg ?? "Could not submit transaction ID. Please try again.");
      setFeeStep("idle");
    }
  };

  const canSaveDraft =
    teamName.trim().length >= 2 &&
    purposeText.trim().length >= 10 &&
    levelCents >= 500 &&
    !!payeeType &&
    payeeName.trim().length > 0 &&
    payeeProvider.trim().length > 0 &&
    payeeAccount.trim().length > 0;

  const createDraft = async () => {
    setCreating(true);
    setSubmitError(null);
    try {
      await api.post("/coach/gift-cards", {
        team_name:            teamName.trim(),
        purpose_text:         purposeText.trim(),
        level_cents:          levelCents,
        payee_type:           payeeType,
        payee_name:           payeeName.trim(),
        payee_provider:       payeeProvider.trim(),
        payee_account_number: payeeAccount.trim(),
      });
      clearDraftStorage();
      await load();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      const validationErrors = e?.response?.data?.errors;
      if (validationErrors) {
        setSubmitError(Object.values(validationErrors).flat().join(" "));
      } else {
        setSubmitError(e?.response?.data?.message ?? "Could not save draft.");
      }
    } finally {
      setCreating(false);
    }
  };

  const submitCard = async (cardId: string) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.post(`/coach/gift-cards/${cardId}/submit`);
      await load();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
      const validationErrors = e?.response?.data?.errors;
      if (validationErrors) {
        setSubmitError(Object.values(validationErrors).flat().join(" "));
      } else {
        setSubmitError(e?.response?.data?.message ?? "Could not submit card.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ── Guards ───────────────────────────────────────────────────────────────────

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
        <Users size={40} className="text-[#1a4329]" />
        <div>
          <p className="text-lg font-black text-gray-900">Team Community Support Card</p>
          <p className="text-sm text-gray-500 mt-1">Sign in to access your team card.</p>
        </div>
        <a href="/login" className="px-6 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm">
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
  const pastCards = cards.filter((c) => ["closed", "funded", "hidden"].includes(c.status));
  const draft     = cards.find((c) => c.status === "draft");

  return (
    <div className="min-h-screen bg-[#f4f2ee] pb-24">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-5">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <Users size={20} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">Team Support Card</h1>
            <p className="text-xs text-gray-500">Ask your community for team kit and equipment support</p>
          </div>
        </div>

        {/* Disclaimer */}
        {unlock && (
          <p className="text-xs text-gray-400 italic border border-gray-200 rounded-xl px-4 py-3 bg-white">
            {unlock.disclaimer}
          </p>
        )}

        {/* ── Unlock checklist ─────────────────────────────────────────────── */}
        {!openCard && unlock && !unlock.eligible && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                Before you can create a card
              </h2>
            </div>
            <div className="divide-y divide-gray-100">
              <CheckRow
                ok={unlock.is_verified}
                icon={<ShieldCheck size={16} />}
                title="Verified coach profile"
                sub={
                  unlock.is_verified
                    ? "Verified"
                    : (
                        <span>
                          Submit your credentials under{" "}
                          <a href="/coach/profile" className="font-bold text-[#1a4329] underline">
                            Coach Profile → Verification
                          </a>
                        </span>
                      )
                }
              />
              {unlock.cooldown_until && (
                <CheckRow
                  ok={false}
                  icon={<AlertCircle size={16} />}
                  title="Cooldown period active"
                  sub={`You can create a new team card after ${unlock.cooldown_until}`}
                />
              )}
            </div>
            {unlock.reason && (
              <p className="px-5 pb-4 pt-2 text-xs text-amber-700">{unlock.reason}</p>
            )}
          </section>
        )}

        {/* ── Active card summary ──────────────────────────────────────────── */}
        {openCard && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-sm font-black text-gray-900">Your Card</h2>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${STATUS_LABEL[openCard.status].color}`}>
                {STATUS_LABEL[openCard.status].text}
              </span>
            </div>
            <div className="px-5 py-4 space-y-3">

              {openCard.team_name && (
                <Detail label="Team" value={openCard.team_name} />
              )}
              <Detail label="Amount" value={openCard.level_label || `$${openCard.level_cents / 100}`} />
              {openCard.purpose_text && (
                <Detail label="What it&apos;s for" value={openCard.purpose_text} clamp />
              )}

              {/* Admin confirmation of team name */}
              {openCard.status !== "draft" && (
                <div>
                  <p className="text-xs text-gray-400 uppercase tracking-wider font-bold">Team name public?</p>
                  <p className="text-sm font-bold mt-0.5">
                    {openCard.coach_confirmed
                      ? <span className="text-green-700">Yes — confirmed by GRS admin</span>
                      : <span className="text-amber-600">Pending GRS confirmation</span>
                    }
                  </p>
                </div>
              )}

              {/* Payee — masked account only, never full number */}
              {openCard.payee_type && (
                <div>
                  <p className="text-xs text-gray-400 uppercase tracking-wider font-bold">Payee</p>
                  <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                    <span className="text-sm font-bold text-gray-900">
                      {PAYEE_LABELS[openCard.payee_type] ?? openCard.payee_type}
                    </span>
                    {openCard.payee_provider && (
                      <span className="text-xs text-gray-500">· {openCard.payee_provider}</span>
                    )}
                    {openCard.masked_payee_account && (
                      <span className="text-xs font-mono text-gray-500">{openCard.masked_payee_account}</span>
                    )}
                    {openCard.payee_verified && (
                      <span className="text-xs text-green-600 font-bold flex items-center gap-0.5">
                        <CheckCircle2 size={12} /> Verified
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Card ID + share */}
              <CardIdRow
                displayCode={openCard.display_code ?? openCard.public_code}
                publicCode={openCard.public_code}
                copied={codeCopied}
                onCopy={() => handleCopyCode(openCard.display_code ?? openCard.public_code)}
              />

              {/* Live card stats */}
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
                  GRS is verifying your payee details — you&apos;ll be notified when your card goes live.
                </p>
              )}
            </div>

            {/* Draft actions: fee gate then submit */}
            {draft && (
              <div className="px-5 pb-5">
                {!draft.publish_fee_paid ? (
                  <TeamCardFeePanel
                    amount={feeAmount}
                    feeRef={feeRef}
                    feeStep={feeStep}
                    txnId={feeTxnId}
                    feeError={feeErrMsg}
                    copied={feeRefCopied}
                    loadingRef={loadingFeeRef}
                    onCopy={handleFeeRefCopy}
                    onTxnChange={(v) => { setFeeTxnId(v); setFeeErrMsg(""); }}
                    onSubmit={handleFeeSubmit}
                  />
                ) : (
                  <>
                    {feeWaived && (
                      <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-xs text-green-700 font-medium mb-3">
                        ✓ Fee waived by GRS — no payment needed.
                      </div>
                    )}
                    {submitError && <ErrorBox message={submitError} />}
                    <button
                      onClick={() => submitCard(draft.id)}
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-2 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
                    >
                      {submitting && <Loader2 size={14} className="animate-spin" />}
                      Submit for Review
                    </button>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        {/* ── Draft creation form ─────────────────────────────────────────── */}
        {!openCard && unlock && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">Create Your Team Card</h2>
              <p className="text-xs text-gray-400 mt-0.5">Progress is saved as you type</p>
            </div>
            <div className="px-5 py-5 space-y-5">

              {/* Team name */}
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  Team name *
                </label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => {
                    setTeamName(e.target.value);
                    localStorage.setItem("cgc_team_name", e.target.value);
                  }}
                  placeholder="e.g. Chitungwiza FC U17"
                  maxLength={150}
                  className="w-full text-sm border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Shown publicly only after GRS admin confirms the team name.
                </p>
              </div>

              {/* Amount */}
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  Amount (USD) *
                </label>
                <select
                  value={levelCents}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setLevelCents(v);
                    localStorage.setItem("cgc_level", String(v));
                  }}
                  className="w-full text-sm border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
                >
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.cents} value={opt.cents}>{opt.label}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-400 mt-1">USD $5–$200. Card runs for 14 days once approved.</p>
              </div>

              {/* Purpose — no child fields (team name only, no names/ages/photos) */}
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  What is the money for? *
                </label>
                <textarea
                  rows={4}
                  value={purposeText}
                  onChange={(e) => {
                    setPurposeText(e.target.value);
                    localStorage.setItem("cgc_purpose", e.target.value);
                  }}
                  placeholder="e.g. 'New match balls, bibs and cones for squad training sessions before the regional tournament…'"
                  className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 resize-none bg-gray-50"
                  maxLength={300}
                />
                <p className={`text-xs text-right mt-1 ${purposeText.length >= 290 ? "text-amber-500" : "text-gray-400"}`}>
                  {purposeText.length}/300
                  {purposeText.length > 0 && purposeText.length < 10 && (
                    <span className="ml-1 text-red-400">(min 10)</span>
                  )}
                </p>
              </div>

              {/* Payee block */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                    Who will receive the payment? *
                  </label>
                  <select
                    value={payeeType}
                    onChange={(e) => setPayeeType(e.target.value)}
                    className="w-full text-sm border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
                  >
                    <option value="">Select type…</option>
                    <option value="coach">Coach (my own account)</option>
                    <option value="club">Club account</option>
                    <option value="supplier">Supplier (shop / store)</option>
                  </select>
                </div>
                <FormField
                  label="Full name *"
                  value={payeeName}
                  onChange={setPayeeName}
                  placeholder="Name as it appears on the account"
                />
                <FormField
                  label="Bank or mobile money provider *"
                  value={payeeProvider}
                  onChange={setPayeeProvider}
                  placeholder="e.g. EcoCash, CBZ, Steward Bank"
                />
                <FormField
                  label="Account number *"
                  value={payeeAccount}
                  onChange={setPayeeAccount}
                  placeholder="Phone number or bank account number"
                />
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800">
                  GRS will verify the payee before your card goes live. The full account number is never shown to the public — supporters only see a masked version.
                </div>
              </div>

              {/* Fee note — dynamic: waiver state confirmed after draft is saved */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-xs text-gray-600">
                <span className="font-bold">Fee:</span> US$1 to submit
                {" "}(free if GRS has waived fees — you&apos;ll see the status after saving your draft).
              </div>

              {submitError && <ErrorBox message={submitError} />}

              <button
                onClick={createDraft}
                disabled={creating || !canSaveDraft}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
              >
                {creating && <Loader2 size={14} className="animate-spin" />}
                Save Draft
              </button>

              {!unlock.eligible && (
                <p className="text-xs text-gray-400 text-center">
                  Save a draft now — you can submit once your profile is verified.
                </p>
              )}
            </div>
          </section>
        )}

        {/* ── Past cards ──────────────────────────────────────────────────── */}
        {pastCards.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">Past Cards</h2>
            </div>
            <div className="divide-y divide-gray-100">
              {pastCards.map((c) => (
                <div key={c.id} className="px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      {c.team_name ?? c.level_label ?? `$${c.level_cents / 100}`}
                    </p>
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
  ok: boolean; icon: React.ReactNode; title: string; sub: React.ReactNode;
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

function FormField({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; placeholder: string;
}) {
  return (
    <div>
      <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-1.5">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full text-sm border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
      />
    </div>
  );
}

function CardIdRow({ displayCode, publicCode, copied, onCopy }: {
  displayCode: string; publicCode: string; copied: boolean; onCopy: () => void;
}) {
  const shareText   = `Check this GRS Team Support Card before you pay (ID: ${displayCode}): ${process.env.NEXT_PUBLIC_APP_URL ?? "https://grassrootssports.live"}/gift-cards/verify?code=${encodeURIComponent(displayCode)}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  return (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wider font-bold mb-2">Card ID</p>
      <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 space-y-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-base font-black text-gray-900 tracking-widest flex-1">
            {displayCode}
          </span>
          <button
            onClick={onCopy}
            className="shrink-0 text-[#1a4329] hover:opacity-70 transition-opacity p-1"
            title="Copy code"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-green-600 hover:text-green-700 transition-colors p-1"
            title="Share via WhatsApp"
          >
            <Share2 size={15} />
          </a>
        </div>
        <a href="/gift-cards/verify" className="text-xs text-[#1a4329] underline">
          Supporters: check a card ID before you pay →
        </a>
      </div>
    </div>
  );
}

function TeamCardFeePanel({
  amount, feeRef, feeStep, txnId, feeError, copied, loadingRef,
  onCopy, onTxnChange, onSubmit,
}: {
  amount: number;
  feeRef: { grs_reference: string; ecocash_txn_id: string | null } | null;
  feeStep: "idle" | "submitting" | "submitted";
  txnId: string;
  feeError: string;
  copied: boolean;
  loadingRef: boolean;
  onCopy: () => void;
  onTxnChange: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-4">
      <div className="flex items-start gap-3">
        <div className="p-1.5 bg-amber-100 rounded-lg shrink-0">
          <DollarSign size={16} className="text-amber-700" />
        </div>
        <div>
          <p className="text-sm font-black text-gray-900">Pay US${amount} to submit your card</p>
          <p className="text-xs text-gray-500 mt-0.5">US${amount} keeps GRS running and keeps every card genuine.</p>
        </div>
      </div>

      {loadingRef ? (
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <Loader2 size={12} className="animate-spin" /> Generating reference…
        </div>
      ) : feeRef ? (
        <>
          <div className="space-y-1">
            <p className="text-xs font-black text-gray-700 uppercase tracking-wider">Step 1 — EcoCash payment</p>
            <p className="text-xs text-gray-500">Send US${amount} via EcoCash using this reference code:</p>
            <div className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-3 py-2">
              <span className="font-mono text-sm font-bold text-gray-900 flex-1">{feeRef.grs_reference}</span>
              <button
                onClick={onCopy}
                className="shrink-0 text-amber-700 hover:text-amber-900 transition-colors"
                title="Copy reference"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          {feeStep === "submitted" ? (
            <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-xs text-green-700 font-medium">
              Transaction ID submitted — GRS will confirm within 24 hours. Your card will be unlocked once confirmed.
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-black text-gray-700 uppercase tracking-wider">Step 2 — Enter your EcoCash transaction ID</p>
              <input
                type="text"
                value={txnId}
                onChange={(e) => onTxnChange(e.target.value)}
                placeholder="e.g. FT26AB123456"
                className="w-full text-sm border border-amber-200 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-400/40 bg-white"
              />
              {feeError && (
                <div className="flex items-start gap-2">
                  <AlertCircle size={12} className="text-red-500 mt-0.5 shrink-0" />
                  <p className="text-xs text-red-600">{feeError}</p>
                </div>
              )}
              <button
                onClick={onSubmit}
                disabled={feeStep === "submitting" || txnId.trim().length < 6}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-amber-600 text-white font-black rounded-xl text-sm disabled:opacity-50 hover:bg-amber-700 transition-colors"
              >
                {feeStep === "submitting" && <Loader2 size={14} className="animate-spin" />}
                Submit transaction ID
              </button>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
