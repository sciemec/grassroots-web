"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  CheckCircle2, Circle, ChevronRight, Loader2, Gift,
  ShieldCheck, AlertCircle, ExternalLink, Users, DollarSign, Copy, Check, Share2,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { safeArray } from "@/lib/safe-array";
import api from "@/lib/api";
import { GRS_MARK_B64 } from "@/lib/brand";

// ── Types ────────────────────────────────────────────────────────────────────

interface UnlockStatus {
  verified: boolean;
  guardian_consent_ok: boolean;
  can_unlock: boolean;
  is_minor: boolean;
  can_self_payee: boolean;
  draft_id: string | null;
  draft_level: number | null;
  purpose_ok: boolean;
  has_payee: boolean;
  disclaimer: string;
}

interface GiftCard {
  id: string;
  public_code: string;
  display_code: string;
  first_name: string;
  status: "draft" | "in_review" | "live" | "hidden" | "closed" | "funded";
  is_minor: boolean;
  goal_text: string | null;
  purpose_text: string | null;
  level_cents: number;
  level_label: string;
  selected_video_ids: string[];
  payee_type: string | null;
  payee_name: string | null;
  payee_provider: string | null;
  masked_payee_account: string | null;
  payee_verified: boolean;
  received_cents: number;
  target_met: boolean;
  pledges_total: number;
  days_left: number | null;
  closes_at: string | null;
  publish_fee_paid: boolean;
}

const PAYEE_LABELS: Record<string, string> = {
  guardian: "Parent / Guardian",
  coach: "Coach",
  supplier: "Supplier",
  self: "My own account",
};

const STATUS_LABEL: Record<GiftCard["status"], { text: string; color: string }> = {
  draft:     { text: "Draft",     color: "bg-gray-100 text-gray-600" },
  in_review: { text: "In Review", color: "bg-amber-100 text-amber-700" },
  live:      { text: "Live",      color: "bg-green-100 text-green-700" },
  hidden:    { text: "Hidden",    color: "bg-red-100 text-red-700" },
  closed:    { text: "Closed",    color: "bg-gray-100 text-gray-500" },
  funded:    { text: "Funded ✓",  color: "bg-emerald-100 text-emerald-700" },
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
  const [codeCopied, setCodeCopied]   = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Publish fee state (per draft card)
  const [feeAmount,    setFeeAmount]    = useState(1);
  const [feeRef,       setFeeRef]       = useState<{ grs_reference: string; ecocash_txn_id: string | null } | null>(null);
  const [feeStep,      setFeeStep]      = useState<"idle" | "submitting" | "submitted">("idle");
  const [feeTxnId,     setFeeTxnId]     = useState("");
  const [feeErrMsg,    setFeeErrMsg]    = useState("");
  const [feeRefCopied, setFeeRefCopied] = useState(false);
  const [loadingFeeRef,setLoadingFeeRef]= useState(false);

  // Draft form — persisted to localStorage so progress survives a refresh
  const [purposeText, setPurposeText] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("gc_purpose") ?? "") : ""
  );
  const [amountDollars, setAmountDollars] = useState<number>(() => {
    if (typeof window === "undefined") return 50;
    const v = parseInt(localStorage.getItem("gc_amount") ?? "50", 10);
    return isNaN(v) ? 50 : v;
  });
  // Payee fields — never persisted to localStorage (sensitive data)
  const [payeeType, setPayeeType]         = useState("");
  const [payeeName, setPayeeName]         = useState("");
  const [payeeProvider, setPayeeProvider] = useState("");
  const [payeeAccount, setPayeeAccount]   = useState("");

  // Remove stale localStorage keys from previous versions of this page once on mount
  useEffect(() => {
    ["gc_draft_goal", "gc_draft_level", "gc_payee_type", "gc_payee_name", "gc_payee_provider", "gc_payee_account"]
      .forEach((k) => localStorage.removeItem(k));
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) return;
    load();
  }, [hasHydrated, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load fee reference when draft card exists and fee not yet paid
  const draftCardId = cards.find((c) => c.status === "draft" && !c.publish_fee_paid)?.id;
  useEffect(() => {
    if (!hasHydrated || !user || !draftCardId) return;
    setLoadingFeeRef(true);
    api.get(`/gift-cards/${draftCardId}/fee/request`)
      .then((res) => {
        if (res.data.fee_paid) {
          setCards((prev) => prev.map((c) => c.id === draftCardId ? { ...c, publish_fee_paid: true } : c));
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
        api.get("/gift-cards/unlock-status").catch(() => null),
        api.get("/gift-cards/mine").catch(() => null),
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

  const handlePurposeChange = (v: string) => {
    setPurposeText(v);
    localStorage.setItem("gc_purpose", v);
  };
  const handleAmountChange = (v: number) => {
    setAmountDollars(v);
    localStorage.setItem("gc_amount", String(v));
  };
  const clearDraftStorage = () => {
    localStorage.removeItem("gc_purpose");
    localStorage.removeItem("gc_amount");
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
      await api.post(`/gift-cards/${draftCardId}/fee/submit`, { ecocash_txn_id: feeTxnId.trim() });
      setFeeStep("submitted");
      setFeeRef((r) => r ? { ...r, ecocash_txn_id: feeTxnId.trim() } : r);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFeeErrMsg(msg ?? "Could not submit transaction ID. Please try again.");
      setFeeStep("idle");
    }
  };

  const canSaveDraft =
    purposeText.trim().length >= 10 &&
    amountDollars >= 5 &&
    amountDollars <= 100 &&
    !!payeeType &&
    payeeName.trim().length > 0 &&
    payeeProvider.trim().length > 0 &&
    payeeAccount.trim().length > 0;

  const createDraft = async () => {
    setCreating(true);
    setSubmitError(null);
    try {
      await api.post("/gift-cards", {
        purpose_text:         purposeText.trim(),
        level_cents:          amountDollars * 100,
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
      await api.post(`/gift-cards/${cardId}/submit`);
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
          <p className="text-lg font-black text-gray-900">Community Support Card</p>
          <p className="text-sm text-gray-500 mt-1">Sign in to access your card.</p>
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

  const openCard    = cards.find((c) => ["draft", "in_review", "live"].includes(c.status));
  const draftCard   = cards.find((c) => c.status === "draft");
  const pastCards   = cards.filter((c) => ["closed", "funded", "hidden"].includes(c.status));
  const fundedCard  = cards.find((c) => c.status === "funded") ?? null;
  const thankYouCard = openCard?.status === "live" ? openCard : fundedCard;

  return (
    <div className="min-h-screen bg-[#f4f2ee] pb-24">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-5">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <Gift size={20} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">Community Support Card</h1>
            <p className="text-xs text-gray-500">Ask your community for kit and equipment support</p>
          </div>
        </div>

        {/* Disclaimer */}
        {unlock && (
          <p className="text-xs text-gray-400 italic border border-gray-200 rounded-xl px-4 py-3 bg-white">
            {unlock.disclaimer}
          </p>
        )}

        {/* ── Unlock checklist (shown only when blocked and no open card) ── */}
        {!openCard && unlock && !unlock.can_unlock && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                Before you can submit
              </h2>
            </div>
            <div className="divide-y divide-gray-100">
              <CheckRow
                ok={unlock.verified}
                icon={<ShieldCheck size={16} />}
                title="Admin-verified identity"
                sub={
                  unlock.verified
                    ? "Verified"
                    : (
                        <span>
                          <Link href="/player/verification" prefetch={false} className="font-bold text-[#1a4329] underline">
                            Get verified ($1)
                          </Link>
                          {" "}to unlock your Community Support Card
                        </span>
                      )
                }
              />
              {unlock.is_minor && (
                <CheckRow
                  ok={unlock.guardian_consent_ok}
                  icon={<Users size={16} />}
                  title="Guardian consent"
                  sub={
                    unlock.guardian_consent_ok
                      ? "Consent on file"
                      : "Ask your guardian to log in and approve the Community Support Card"
                  }
                />
              )}
            </div>
            <p className="px-5 pb-4 pt-2 text-xs text-gray-400">
              You can save a draft now — submit once the requirements above are met.
            </p>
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
              <Detail label="Amount" value={openCard.level_label || `$${openCard.level_cents / 100}`} />
              {openCard.purpose_text && (
                <Detail label="What it&apos;s for" value={openCard.purpose_text} clamp />
              )}

              {/* Payee */}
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

              {/* Card ID */}
              <CardIdRow
                displayCode={openCard.display_code ?? openCard.public_code}
                publicCode={openCard.public_code}
                copied={codeCopied}
                onCopy={() => handleCopyCode(openCard.display_code ?? openCard.public_code)}
              />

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

            {openCard.status === "draft" && (
              <div className="px-5 pb-5">
                {/* Fee gate — must pay $1 before submitting for review */}
                {!openCard.publish_fee_paid ? (
                  <GiftCardFeePanel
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
                    {submitError && <ErrorBox message={submitError} />}
                    <button
                      onClick={() => submitCard(openCard.id)}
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

        {/* ── Draft creation form ── */}
        {!openCard && unlock && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">Create Your Card</h2>
              <p className="text-xs text-gray-400 mt-0.5">Progress is saved as you type</p>
            </div>
            <div className="px-5 py-5 space-y-5">

              {/* Amount */}
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  Amount (USD) *
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-black text-gray-500">$</span>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={amountDollars}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (!isNaN(v)) handleAmountChange(Math.min(100, Math.max(5, v)));
                    }}
                    className="w-28 text-sm border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
                  />
                  <span className="text-xs text-gray-400">USD 5 – 100</span>
                </div>
                <p className="text-xs text-gray-400 mt-1">Runs for 14 days once approved.</p>
              </div>

              {/* Purpose */}
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
                  What is the money for? *
                </label>
                <textarea
                  rows={4}
                  value={purposeText}
                  onChange={(e) => handlePurposeChange(e.target.value)}
                  placeholder="e.g. 'I need boots and a training kit to join the provincial squad trials in January…'"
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
                    <option value="guardian">Parent / Guardian</option>
                    <option value="coach">Coach</option>
                    <option value="supplier">Supplier (shop / store)</option>
                    <option value="self" disabled={!unlock.can_self_payee}>
                      My own account (18+ verified players only)
                    </option>
                  </select>
                  {!unlock.can_self_payee && (
                    <p className="text-xs text-gray-400 mt-1">
                      &quot;My own account&quot; requires verification.{" "}
                      <Link href="/player/verification" prefetch={false} className="text-[#1a4329] font-bold underline">
                        Get verified to unlock
                      </Link>
                    </p>
                  )}
                </div>
                <FormField
                  label={payeeType === "self" ? "Your full name *" : "Full name *"}
                  value={payeeName}
                  onChange={setPayeeName}
                  placeholder={
                    payeeType === "self"
                      ? "Your name as it appears on your account"
                      : "Name of the guardian, coach, or shop"
                  }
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
                {payeeType === "self" ? (
                  <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-xs text-gray-600">
                    You are the payment recipient. GRS will verify your account details before your card goes live.
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800">
                    Must be a parent/guardian, your coach, or the shop you will pay.{" "}
                    <strong>Never the player&apos;s own account.</strong>{" "}
                    GRS will verify the payee before your card goes live.
                  </div>
                )}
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

              {!unlock.can_unlock && (
                <p className="text-xs text-gray-400 text-center">
                  Save a draft now — you can submit once identity verification is complete.
                </p>
              )}
            </div>
          </section>
        )}

        {/* ── Video selection for draft card (optional) ── */}
        {draftCard && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-black text-gray-900">
                Training Videos{" "}
                <span className="font-normal text-gray-400 text-xs">(optional)</span>
              </h2>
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
                    <p className="text-sm font-bold text-gray-900">{c.level_label || `$${c.level_cents / 100}`}</p>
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

        {/* ── Thank-you card ── */}
        {thankYouCard && <ThankYouCardSection card={thankYouCard} />}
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

function GiftCardFeePanel({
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
          <p className="text-sm font-black text-gray-900">Pay ${amount} to submit your card</p>
          <p className="text-xs text-gray-500 mt-0.5">${amount} keeps GRS running and keeps every card genuine.</p>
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
            <p className="text-xs text-gray-500">
              Send ${amount} via EcoCash using this reference code:
            </p>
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

// ── CardIdRow ─────────────────────────────────────────────────────────────────

function CardIdRow({ displayCode, publicCode, copied, onCopy }: {
  displayCode: string; publicCode: string; copied: boolean; onCopy: () => void;
}) {
  const shareText = `Check this GRS Community Support Card before you pay (ID: ${displayCode}): ${process.env.NEXT_PUBLIC_APP_URL ?? "https://grassrootssports.live"}/gift-cards/verify?code=${encodeURIComponent(displayCode)}`;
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
        <Link href="/gift-cards/verify" prefetch={false} className="text-xs text-[#1a4329] underline">
          Supporters: check a card ID before you pay →
        </Link>
      </div>
    </div>
  );
}

// ── ThankYouCardSection ───────────────────────────────────────────────────────

interface Pledge { id: string; name: string; amount_cents: number; status: string; }

function ThankYouCardSection({ card }: { card: GiftCard }) {
  const canvasRef                       = useRef<HTMLCanvasElement>(null);
  const [pledges, setPledges]           = useState<Pledge[]>([]);
  const [loadingPledges, setLoadingPledges] = useState(true);
  const [selectedPledgeId, setSelectedPledgeId] = useState<string>("__type__");
  const [typedName, setTypedName]       = useState("");
  const [anonymous, setAnonymous]       = useState(false);
  const [previewUrl, setPreviewUrl]     = useState<string | null>(null);
  const [sharing, setSharing]           = useState(false);

  const playerLabel = card.is_minor === false && card.first_name ? card.first_name : "our player";

  useEffect(() => {
    api.get(`/gift-cards/${card.id}/pledges`)
      .then((r) => {
        const _r = r.data?.data;
        setPledges(Array.isArray(_r) ? _r : []);
      })
      .catch(() => {})
      .finally(() => setLoadingPledges(false));
  }, [card.id]);

  const resolvedName = (): string => {
    if (anonymous) return "A kind supporter";
    if (selectedPledgeId === "__type__") return typedName.trim() || "";
    const p = pledges.find((pl) => pl.id === selectedPledgeId);
    return p?.name ?? "";
  };

  const generate = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 800; const H = 420;
    canvas.width  = W;
    canvas.height = H;

    // Background
    ctx.fillStyle = "#1a4329";
    ctx.fillRect(0, 0, W, H);

    // Accent bar
    ctx.fillStyle = "#ccff00";
    ctx.fillRect(0, 0, 8, H);

    // Logo — load via base64 (reliable in canvas; no network request)
    const logo = new Image();
    logo.src = GRS_MARK_B64;
    await logo.decode();
    ctx.drawImage(logo, 16, 16, 28, 32);

    // Brand — shifted right of logo
    ctx.fillStyle = "#ccff00";
    ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
    ctx.fillText("GrassRoots Sports", 52, 44);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "13px system-ui, -apple-system, sans-serif";
    ctx.fillText("Community Support Card", 52, 66);

    // Big heading
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 56px system-ui, -apple-system, sans-serif";
    ctx.fillText("THANK YOU", 32, 158);

    // Supporter line
    const name = resolvedName() || "A kind supporter";
    ctx.fillStyle = "#ccff00";
    ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
    // Truncate long names to fit canvas
    const maxWidth = W - 64;
    let thanksLine = `${playerLabel} thanks you, ${name}!`;
    ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
    while (ctx.measureText(thanksLine).width > maxWidth && thanksLine.length > 20) {
      thanksLine = thanksLine.slice(0, -4) + "…!";
    }
    ctx.fillText(thanksLine, 32, 212);

    // Amount
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "17px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${card.level_label || "$" + (card.level_cents / 100)} · Community Support Card`, 32, 258);

    // Divider
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(32, 282, W - 64, 1);

    // Footer
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.font = "13px system-ui, -apple-system, sans-serif";
    ctx.fillText("grassrootssports.live", 32, 310);
    ctx.font = "11px system-ui, -apple-system, sans-serif";
    ctx.fillText("GRS never holds money. Payments go directly to the verified payee.", 32, 334);

    setPreviewUrl(canvas.toDataURL("image/png"));
  };

  const download = () => {
    if (!previewUrl) return;
    const a = document.createElement("a");
    a.href = previewUrl;
    a.download = "grs-thank-you-card.png";
    a.click();
  };

  const shareWhatsApp = async () => {
    if (!previewUrl) return;
    setSharing(true);
    try {
      if (typeof navigator.share === "function") {
        const res = await fetch(previewUrl);
        const blob = await res.blob();
        const file = new File([blob], "grs-thank-you.png", { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: "GRS Thank You Card" });
          setSharing(false);
          return;
        }
      }
    } catch { /* fall through to text share */ }
    const name = resolvedName() || "A kind supporter";
    const text = `🙏 Thank you, ${name}!\n\n${playerLabel} says thank you for supporting their ${card.level_label || "$" + (card.level_cents / 100)} Community Support Card.\n\n— via GrassRoots Sports\ngrassrootssports.live`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    setSharing(false);
  };

  const canGenerate = anonymous || selectedPledgeId !== "__type__" || typedName.trim().length > 0;

  return (
    <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="text-sm font-black text-gray-900">Thank-You Card</h2>
        <p className="text-xs text-gray-400 mt-0.5">Create a shareable image to thank your supporter</p>
      </div>
      <div className="px-5 py-5 space-y-4">

        {/* Anonymous toggle */}
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => { setAnonymous(e.target.checked); setPreviewUrl(null); }}
            className="rounded border-gray-300 text-[#1a4329] focus:ring-[#1a4329]"
          />
          <span className="text-sm text-gray-700">Anonymous supporter (&quot;A kind supporter&quot;)</span>
        </label>

        {!anonymous && (
          <>
            {/* Pick from pledges */}
            {loadingPledges ? (
              <div className="flex items-center gap-2 text-xs text-gray-400">
                <Loader2 size={12} className="animate-spin" /> Loading supporters…
              </div>
            ) : pledges.length > 0 ? (
              <div>
                <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-1.5">
                  Pick a supporter
                </label>
                <select
                  value={selectedPledgeId}
                  onChange={(e) => { setSelectedPledgeId(e.target.value); setTypedName(""); setPreviewUrl(null); }}
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
                >
                  {pledges.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                  <option value="__type__">Type a name…</option>
                </select>
              </div>
            ) : null}

            {/* Type a name */}
            {(selectedPledgeId === "__type__" || pledges.length === 0) && (
              <FormField
                label="Supporter name"
                value={typedName}
                onChange={(v) => { setTypedName(v); setPreviewUrl(null); }}
                placeholder="e.g. John Doe"
              />
            )}
          </>
        )}

        <button
          onClick={generate}
          disabled={!canGenerate}
          className="w-full py-2.5 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
        >
          Generate Card
        </button>

        {previewUrl && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Thank-you card preview" className="w-full rounded-xl border border-gray-200" />
            <div className="flex gap-3">
              <button
                onClick={download}
                className="flex-1 py-2.5 border border-gray-200 text-gray-700 font-bold rounded-xl text-sm"
              >
                Download
              </button>
              <button
                onClick={shareWhatsApp}
                disabled={sharing}
                className="flex-1 py-2.5 bg-green-600 text-white font-black rounded-xl text-sm disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {sharing && <Loader2 size={14} className="animate-spin" />}
                Share via WhatsApp
              </button>
            </div>
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" />
      </div>
    </section>
  );
}

function FormField({ label, value, onChange, placeholder, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-1.5">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
      />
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
      .then((r) => setVault(safeArray<VaultVideo>(r.data?.videos)))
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
      <Link href="/player/vault" prefetch={false} className="text-[#1a4329] font-bold underline">Upload training clips</Link>.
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
