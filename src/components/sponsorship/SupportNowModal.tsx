"use client";
// src/components/sponsorship/SupportNowModal.tsx
// 3-step direct-payment support modal.
//
// Step 1: reward selector + amount + name/phone/show_publicly
// Step 2: POST reveal-payee  → show verified payee details
// Step 3: ecash reference + optional screenshot → POST support → success

import { useState, useRef } from "react";
import { X, ChevronRight, ShieldCheck, Upload, CheckCircle } from "lucide-react";
import { trackEvent } from "@/lib/meta-pixel";

const GRS_GREEN = "#1a5c2a";
const GOLD      = "#c8962a";

export interface Reward {
  id: string;
  title: string;
  description: string | null;
  amount_cents: number | null;
  quantity_limit: number | null;
  claimed_count: number;
}

interface PayeeDetails {
  method: string | null;
  provider: string | null;
  account_name: string | null;
  account_number: string | null;
  name: string | null;
  town: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  payment_instructions: string | null;
}

interface Props {
  caseId: string;
  caseTitle: string;
  base: string;
  rewards?: Reward[];
  initialRewardId?: string | null;
  initialAmountCents?: number | null;
  onClose: () => void;
}

function fmt(cents: number) {
  return "USD " + (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export default function SupportNowModal({ caseId, caseTitle, base, rewards = [], initialRewardId = null, initialAmountCents = null, onClose }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 fields
  const [selectedRewardId, setSelectedRewardId] = useState<string | null>(initialRewardId);
  const [amount,           setAmount]           = useState(
    initialAmountCents ? String(initialAmountCents / 100) : ""
  );
  const [name,             setName]             = useState("");
  const [phone,            setPhone]            = useState("");
  const [message,          setMessage]          = useState("");
  const [showPublicly,     setShowPublicly]      = useState(false);
  const [step1Error,       setStep1Error]        = useState<string | null>(null);
  const [revealLoading,    setRevealLoading]     = useState(false);

  // Step 2 — payee details
  const [payee, setPayee] = useState<PayeeDetails | null>(null);

  // Step 3 fields
  const [ecashRef,         setEcashRef]          = useState("");
  const [screenshot,       setScreenshot]        = useState<File | null>(null);
  const [submitLoading,    setSubmitLoading]      = useState(false);
  const [submitError,      setSubmitError]        = useState<string | null>(null);
  const [submitted,        setSubmitted]          = useState(false);
  const [confirmationCode, setConfirmationCode]   = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Step 1 → 2: reveal payee ──────────────────────────────────────────────

  const handleRevealPayee = async () => {
    setStep1Error(null);

    if (!name.trim()) { setStep1Error("Please enter your name."); return; }
    if (!phone.trim()) { setStep1Error("Please enter your phone number."); return; }
    const amountVal = parseFloat(amount);
    if (!amount || isNaN(amountVal) || amountVal < 1) {
      setStep1Error("Please enter a valid amount (minimum USD 1).");
      return;
    }

    setRevealLoading(true);
    try {
      const res = await fetch(`${base}/sponsorships/${caseId}/support/reveal-payee`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
      });
      const json = await res.json() as { data?: PayeeDetails; message?: string; pending?: boolean };
      if (!res.ok) {
        setStep1Error(json.message ?? "Could not load payment details. Please try again.");
        return;
      }
      if (json.pending) {
        // Payee not yet verified — friendly notice, not an error
        setStep1Error(json.message ?? "GRS is still verifying this payee — check back soon. You can still follow the case by sharing it.");
        return;
      }
      setPayee(json.data ?? null);
      setStep(2);
    } catch {
      setStep1Error("Network error. Please try again.");
    } finally {
      setRevealLoading(false);
    }
  };

  // ── Step 3: submit contribution ───────────────────────────────────────────

  const handleSubmit = async () => {
    setSubmitError(null);
    setSubmitLoading(true);

    const amountCents = Math.round(parseFloat(amount) * 100);

    try {
      const form = new FormData();
      form.append("name",         name.trim());
      form.append("phone",        phone.trim());
      form.append("amount_cents", String(amountCents));
      form.append("show_publicly", showPublicly ? "1" : "0");
      if (message.trim()) form.append("supporter_message", message.trim());
      if (ecashRef.trim()) form.append("ecash_reference", ecashRef.trim());
      if (selectedRewardId) form.append("reward_id", selectedRewardId);
      if (screenshot) form.append("screenshot", screenshot);

      const res = await fetch(`${base}/sponsorships/${caseId}/support`, {
        method: "POST",
        body: form,
      });
      const json = await res.json() as { data?: { id?: string; confirmation_code?: string; payee_notified?: boolean }; message?: string };
      if (!res.ok) {
        setSubmitError(json.message ?? "Could not record your support. Please try again.");
        return;
      }
      if (json.data?.confirmation_code) setConfirmationCode(json.data.confirmation_code);
      setSubmitted(true);
      trackEvent('Contact', { content_id: caseId, content_type: 'sponsorship_support' });
    } catch {
      setSubmitError("Network error. Please try again.");
    } finally {
      setSubmitLoading(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const selectedReward = rewards.find((r) => r.id === selectedRewardId) ?? null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-gray-900 text-base">Support now</h2>
            <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{caseTitle}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Step indicator */}
        {!submitted && (
          <div className="flex items-center px-5 pt-3 pb-2 gap-1">
            {([1, 2, 3] as const).map((s) => (
              <div
                key={s}
                className={`flex-1 h-1 rounded-full transition-colors ${
                  s <= step ? "bg-[#1a5c2a]" : "bg-gray-200"
                }`}
              />
            ))}
          </div>
        )}

        <div className="px-5 pb-5 pt-2">

          {/* ── Step 1: Details ── */}
          {step === 1 && !submitted && (
            <div className="space-y-4">

              {/* Reward selector */}
              {rewards.length > 0 && (
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-2">
                    Claim a reward <span className="text-gray-400 font-normal">(optional)</span>
                  </label>
                  <div className="space-y-2">
                    {rewards.map((r) => {
                      const rem = r.quantity_limit != null ? r.quantity_limit - r.claimed_count : null;
                      const soldOut = rem !== null && rem <= 0;
                      const sel = selectedRewardId === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          disabled={soldOut}
                          onClick={() => setSelectedRewardId(sel ? null : r.id)}
                          className={`w-full text-left rounded-xl border px-3 py-2 text-sm transition-all ${
                            soldOut ? "opacity-50 cursor-not-allowed border-gray-100 bg-gray-50"
                            : sel ? "border-[#1a5c2a] bg-[#f0fdf4]"
                            : "border-gray-200 hover:border-[#1a5c2a]/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-gray-900 truncate">{r.title}</span>
                            <span className="flex items-center gap-2 flex-shrink-0">
                              {r.amount_cents && (
                                <span className="text-[11px] font-bold" style={{ color: GOLD }}>
                                  {fmt(r.amount_cents)}+
                                </span>
                              )}
                              {soldOut && <span className="text-[10px] text-gray-400">sold out</span>}
                            </span>
                          </div>
                          {r.description && (
                            <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{r.description}</p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Amount */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Amount (USD) {selectedReward?.amount_cents && (
                    <span className="font-normal text-gray-400">— min {fmt(selectedReward.amount_cents)}</span>
                  )}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 25"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a5c2a]"
                />
              </div>

              {/* Name */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Your name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a5c2a]"
                />
              </div>

              {/* Phone */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Your phone number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0771 234 567"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a5c2a]"
                />
                <p className="text-[11px] text-gray-400 mt-1">e.g. 0771 234 567 · Used for confirmation only. Never shared publicly.</p>
              </div>

              {/* Optional message */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Note to the athlete <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value.slice(0, 300))}
                  placeholder="Words of encouragement…"
                  rows={2}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a5c2a] resize-none"
                />
                {message.length > 250 && (
                  <p className="text-[11px] text-gray-400 text-right mt-0.5">{message.length}/300</p>
                )}
              </div>

              {/* Show publicly toggle */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-700">Show my name on the case page</span>
                <button
                  type="button"
                  onClick={() => setShowPublicly(!showPublicly)}
                  className={`w-10 h-5 rounded-full transition-colors ${showPublicly ? "bg-[#1a5c2a]" : "bg-gray-200"}`}
                >
                  <span
                    className={`block w-4 h-4 bg-white rounded-full shadow transition-transform mx-0.5 ${showPublicly ? "translate-x-5" : "translate-x-0"}`}
                  />
                </button>
              </div>

              {step1Error && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-xs">
                  {step1Error}
                </div>
              )}

              <button
                onClick={handleRevealPayee}
                disabled={revealLoading}
                className="w-full py-3 rounded-xl font-semibold text-sm text-white transition-colors disabled:opacity-60"
                style={{ background: GRS_GREEN }}
              >
                {revealLoading ? "Loading..." : "See payment details →"}
              </button>
            </div>
          )}

          {/* ── Step 2: Payee details ── */}
          {step === 2 && payee && !submitted && (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <ShieldCheck size={16} style={{ color: GRS_GREEN }} />
                  <span className="text-xs font-semibold" style={{ color: GRS_GREEN }}>
                    GRS-verified payment details
                  </span>
                </div>

                <div className="space-y-1.5">
                  {payee.method && (
                    <div className="flex gap-2 text-xs">
                      <span className="text-gray-500 w-24 flex-shrink-0">Method</span>
                      <span className="font-medium text-gray-900">{payee.method.replace(/_/g, " ")}</span>
                    </div>
                  )}
                  {payee.provider && (
                    <div className="flex gap-2 text-xs">
                      <span className="text-gray-500 w-24 flex-shrink-0">Provider</span>
                      <span className="font-medium text-gray-900">{payee.provider}</span>
                    </div>
                  )}
                  {payee.account_name && (
                    <div className="flex gap-2 text-xs">
                      <span className="text-gray-500 w-24 flex-shrink-0">Account name</span>
                      <span className="font-semibold text-gray-900 select-all">{payee.account_name}</span>
                    </div>
                  )}
                  {payee.account_number && (
                    <div className="flex gap-2 text-xs">
                      <span className="text-gray-500 w-24 flex-shrink-0">Account no.</span>
                      <span className="font-semibold text-gray-900 select-all">{payee.account_number}</span>
                    </div>
                  )}
                  {payee.name && (
                    <div className="flex gap-2 text-xs">
                      <span className="text-gray-500 w-24 flex-shrink-0">Name</span>
                      <span className="font-semibold text-gray-900">{payee.name}</span>
                    </div>
                  )}
                  {payee.contact_phone && (
                    <div className="flex gap-2 text-xs">
                      <span className="text-gray-500 w-24 flex-shrink-0">Phone</span>
                      <span className="font-semibold text-gray-900 select-all">{payee.contact_phone}</span>
                    </div>
                  )}
                  {payee.payment_instructions && (
                    <div className="mt-2 p-2 bg-white rounded-lg border border-green-100 text-xs text-gray-700">
                      {payee.payment_instructions}
                    </div>
                  )}
                </div>
              </div>

              <p className="text-xs text-gray-500 text-center">
                Your support goes directly to the verified recipient. GRS does not handle money.
              </p>

              <button
                onClick={() => setStep(3)}
                className="w-full py-3 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2"
                style={{ background: GRS_GREEN }}
              >
                I&apos;ve sent the payment <ChevronRight size={16} />
              </button>
            </div>
          )}

          {/* ── Step 3: Proof of payment ── */}
          {step === 3 && !submitted && (
            <div className="space-y-4">
              <p className="text-xs text-gray-600">
                Confirm your payment so the payee can be notified.
              </p>

              {/* eCash reference */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Transaction reference <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={ecashRef}
                  onChange={(e) => setEcashRef(e.target.value)}
                  placeholder="EcoCash/OneMoney/bank ref"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#1a5c2a]"
                />
              </div>

              {/* Screenshot upload */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Screenshot of payment <span className="text-gray-400 font-normal">(optional, max 5 MB)</span>
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    if (file && file.size > 5 * 1024 * 1024) {
                      setSubmitError("Screenshot must be under 5 MB.");
                      e.target.value = "";
                      return;
                    }
                    setScreenshot(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-200 hover:border-[#1a5c2a]/40 rounded-xl py-3 px-4 flex items-center justify-center gap-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  <Upload size={16} />
                  {screenshot ? screenshot.name : "Upload screenshot"}
                </button>
                {screenshot && (
                  <button
                    type="button"
                    onClick={() => { setScreenshot(null); if (fileRef.current) fileRef.current.value = ""; }}
                    className="text-xs text-red-500 hover:text-red-700 mt-1"
                  >
                    Remove
                  </button>
                )}
              </div>

              {submitError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-xs">
                  {submitError}
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={submitLoading}
                className="w-full py-3 rounded-xl font-semibold text-sm text-white transition-colors disabled:opacity-60"
                style={{ background: GRS_GREEN }}
              >
                {submitLoading ? "Submitting..." : "Confirm support"}
              </button>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full text-xs text-gray-400 hover:text-gray-600 py-1"
              >
                ← Back to payment details
              </button>
            </div>
          )}

          {/* ── Success ── */}
          {submitted && (
            <div className="py-4 space-y-4">
              <div className="text-center space-y-2">
                <CheckCircle size={40} className="mx-auto" style={{ color: GRS_GREEN }} />
                <h3 className="font-bold text-gray-900 text-base">Support submitted!</h3>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Case</span>
                  <span className="font-medium text-gray-900 text-right line-clamp-1">{caseTitle}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Amount</span>
                  <span className="font-medium text-gray-900">{fmt(Math.round(parseFloat(amount) * 100))}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Date</span>
                  <span className="font-medium text-gray-900">{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                </div>
                {confirmationCode && (
                  <div className="flex justify-between gap-2 pt-1 border-t border-gray-200">
                    <span className="text-gray-500">Reference</span>
                    <span className="font-mono font-bold text-lg tracking-widest text-gray-900">{confirmationCode}</span>
                  </div>
                )}
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-800">
                📸 Take a screenshot of this page for your records.
              </div>

              <p className="text-xs text-gray-500 leading-relaxed text-center">
                GRS will verify your contribution once the payee confirms receipt.
              </p>

              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl font-semibold text-sm text-white"
                style={{ background: GRS_GREEN }}
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
