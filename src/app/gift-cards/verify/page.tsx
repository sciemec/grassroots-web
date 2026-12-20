"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Loader2, Gift, CheckCircle2, XCircle, AlertCircle, Search,
} from "lucide-react";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface VerifyResult {
  valid: boolean;
  first_name?: string;
  level_cents?: number;
  level_label?: string;
  status?: string;
  closes_at?: string;
  days_left?: number;
}

// ── Inner component (needs useSearchParams → wrapped in Suspense below) ──────

function VerifyContent() {
  const params = useSearchParams();
  const [code, setCode]           = useState("");
  const [loading, setLoading]     = useState(false);
  const [result, setResult]       = useState<VerifyResult | null>(null);
  const [error, setError]         = useState<string | null>(null);

  // Pre-fill and auto-verify when ?code= is in the URL
  useEffect(() => {
    const c = params?.get("code") ?? "";
    if (c) {
      setCode(c);
      runVerify(c);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runVerify = async (codeArg?: string) => {
    const c = (codeArg ?? code).trim();
    if (!c) return;
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const res = await api.get(`/gift-cards/${encodeURIComponent(c)}/verify`);
      setResult(res.data);
    } catch {
      setError("Could not check that code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f2ee] pb-24">
      <div className="max-w-lg mx-auto px-4 pt-10 space-y-5">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#1a4329] rounded-xl">
            <Gift size={20} className="text-[#ccff00]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">Check a Card ID</h1>
            <p className="text-xs text-gray-500">Verify a card is genuine before you pay</p>
          </div>
        </div>

        {/* Explainer */}
        <div className="bg-white rounded-2xl border border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-700 leading-relaxed">
            Before sending any money, enter the card ID shown on the GRS Community Support Card
            to confirm it&apos;s genuine and still active.
          </p>
          <p className="text-xs text-gray-400 mt-2">
            GRS never holds money. Payments go directly to the verified payee on the card.
          </p>
        </div>

        {/* Input */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-5 space-y-4">
          <div>
            <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-2">
              Card ID
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => { setCode(e.target.value.toUpperCase()); setResult(null); setError(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") runVerify(); }}
              placeholder="e.g. ABCD-EFGH-XY"
              className="w-full text-sm font-mono border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50 tracking-widest"
              maxLength={12}
              autoComplete="off"
              autoCapitalize="characters"
            />
          </div>
          <button
            onClick={() => runVerify()}
            disabled={loading || !code.trim()}
            className="w-full py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading
              ? <Loader2 size={14} className="animate-spin" />
              : <Search size={14} />}
            Verify Card ID
          </button>
        </section>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-2xl px-5 py-4">
            <AlertCircle size={18} className="text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* Result — valid */}
        {result?.valid && (
          <section className="bg-white rounded-2xl border border-green-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-green-50 border-b border-green-100 flex items-center gap-3">
              <CheckCircle2 size={22} className="text-green-500 shrink-0" />
              <div>
                <p className="text-sm font-black text-gray-900">Card is genuine and active</p>
                <p className="text-xs text-gray-500 mt-0.5">Safe to proceed with payment</p>
              </div>
            </div>
            <div className="divide-y divide-gray-100">
              <ResultRow label="Player" value={result.first_name ?? "—"} />
              <ResultRow
                label="Goal"
                value={result.level_label ?? (result.level_cents ? `$${result.level_cents / 100}` : "—")}
              />
              <ResultRow label="Status" value={result.status === "live" ? "Live" : (result.status ?? "—")} />
              {result.days_left !== undefined && (
                <ResultRow
                  label="Days left"
                  value={`${result.days_left} day${result.days_left !== 1 ? "s" : ""}`}
                />
              )}
            </div>
            <div className="px-5 py-4">
              <p className="text-xs text-gray-400 italic">
                GRS never holds your money. You pay the verified payee directly —
                details are shown when you confirm a pledge on the card page.
              </p>
            </div>
          </section>
        )}

        {/* Result — invalid */}
        {result && !result.valid && (
          <section className="bg-white rounded-2xl border border-red-200 shadow-sm px-5 py-5">
            <div className="flex items-start gap-3">
              <XCircle size={22} className="text-red-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-black text-gray-900">Card not found or no longer active</p>
                <p className="text-xs text-gray-600 mt-1">
                  This code may be incorrect, expired, or the card has closed.
                </p>
                <p className="text-xs text-red-600 font-bold mt-2">
                  Do not send money for an unverified card.
                </p>
              </div>
            </div>
          </section>
        )}

      </div>
    </div>
  );
}

// ── Page (Suspense wrapper required for useSearchParams in Next.js 14) ────────

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#f4f2ee]">
          <Loader2 className="animate-spin text-[#1a4329]" size={28} />
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-3 flex justify-between items-center">
      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">{label}</span>
      <span className="text-sm font-bold text-gray-900">{value}</span>
    </div>
  );
}
