"use client";
// src/components/poster-shell.tsx
// Shared UI primitives for GRS SPORT TIMES poster pages (coach poster pages only).
// The player poster page keeps its own inline copies — do NOT import this there.

import { useEffect, useRef, useState } from "react";
import { Check, Copy, DollarSign, Loader2, Smartphone } from "lucide-react";
import { waLink } from "@/lib/wa-link";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Proxy URL: fetches R2 image server-side, avoiding browser CORS issues. */
export function proxyUrl(raw: string): string {
  return `/api/poster-image?url=${encodeURIComponent(raw)}`;
}

// ── Layout ────────────────────────────────────────────────────────────────────

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "#0e0e0e", paddingBottom: 56 }}>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 16px 0" }}>
        {children}
      </div>
    </div>
  );
}

export function PageTitle({ sub }: { sub?: string }) {
  return (
    <div style={{ textAlign: "center", marginBottom: 24 }}>
      <div style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "1.2px", textTransform: "uppercase" }}>
        GRS SPORT TIMES
      </div>
      <div style={{ color: "#fff", fontSize: 16, fontWeight: 700, marginTop: 4 }}>
        {sub ?? "My Poster"}
      </div>
    </div>
  );
}

// ── Primitives ────────────────────────────────────────────────────────────────

export function ActionBtn({
  onClick, disabled = false, children, variant = "primary",
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  variant?: "primary" | "ghost" | "green";
}) {
  const bg    = variant === "primary" ? "#c8962a" : variant === "green" ? "#1a5c2a" : "#1e1e1e";
  const color = variant === "primary" ? "#1a3a0a" : variant === "green" ? "#fff"    : "#ccc";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
        width: "100%", padding: "13px 16px", borderRadius: 12,
        fontSize: 14, fontWeight: 700, border: "none",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        background: bg, color,
      }}
    >
      {children}
    </button>
  );
}

export function Checkbox({
  checked, onChange, label, note,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  note?: string;
}) {
  return (
    <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ marginTop: 2, width: 16, height: 16, accentColor: "#c8962a", flexShrink: 0 }}
      />
      <div>
        <span style={{ color: "#ddd", fontSize: 13, lineHeight: 1.5 }}>{label}</span>
        {note && <div style={{ color: "#666", fontSize: 11, marginTop: 2 }}>{note}</div>}
      </div>
    </label>
  );
}

export function InlineError({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <div style={{
      color: "#f87171", fontSize: 12, background: "#2a1a1a",
      borderRadius: 8, padding: "8px 10px", marginTop: 8,
    }}>
      {msg}
    </div>
  );
}

// ── WhatsApp verification panel ───────────────────────────────────────────────

export function WaVerifyPanel({ token, onVerified }: { token: string; onVerified: () => void }) {
  const [starting, setStarting] = useState(false);
  const [code,     setCode]     = useState<string | null>(null);
  const [polling,  setPolling]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const pollRef                 = useRef<ReturnType<typeof setInterval> | null>(null);
  const waHref                  = code ? waLink(code) : null;

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const startVerification = async () => {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch(`${API}/whatsapp/verification-start`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError((body as { message?: string })?.message ?? "Could not start verification. Please try again.");
        setStarting(false);
        return;
      }
      const data = await res.json() as { code?: string; verification_code?: string };
      const verifyCode = data?.code ?? data?.verification_code ?? "";
      setCode(verifyCode);
      if (verifyCode) {
        const href = waLink(verifyCode);
        if (href) window.open(href, "_blank", "noopener,noreferrer");
      }
      let count = 0;
      setPolling(true);
      pollRef.current = setInterval(async () => {
        count++;
        if (count > 60) { clearInterval(pollRef.current!); setPolling(false); return; }
        try {
          const pRes = await fetch(`${API}/profile`, { headers: { Authorization: `Bearer ${token}` } });
          if (pRes.ok) {
            const pData = await pRes.json() as Record<string, unknown>;
            const verified = !!(pData?.whatsapp_verified_at ?? (pData?.data as Record<string, unknown>)?.whatsapp_verified_at);
            if (verified) { clearInterval(pollRef.current!); setPolling(false); onVerified(); }
          }
        } catch {}
      }, 3000);
    } catch {
      setError("Network error. Please try again.");
    }
    setStarting(false);
  };

  const cancelPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setPolling(false);
    setCode(null);
  };

  return (
    <div style={{ background: "#0d2a1a", border: "1px solid #1a4a2a", borderRadius: 14, padding: "18px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <Smartphone size={20} color="#4ade80" style={{ flexShrink: 0 }} />
        <div style={{ color: "#fff", fontSize: 14, fontWeight: 700 }}>
          Verify your WhatsApp number to share your poster
        </div>
      </div>
      <div style={{ color: "#6db88a", fontSize: 12.5, lineHeight: 1.6, marginBottom: 14 }}>
        We&apos;ll open WhatsApp with a code pre-filled. Send it to GRS and your number will be verified instantly.
      </div>
      {error && <div style={{ color: "#f87171", fontSize: 12, marginBottom: 12 }}>{error}</div>}
      {!code && (
        <button
          onClick={startVerification}
          disabled={starting}
          style={{
            width: "100%", padding: "12px", borderRadius: 10, border: "none",
            background: "#25a244", color: "#fff", fontSize: 13, fontWeight: 700,
            cursor: starting ? "not-allowed" : "pointer", opacity: starting ? 0.6 : 1,
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          }}
        >
          {starting ? <><Loader2 size={15} className="animate-spin" /> Starting…</> : "Verify via WhatsApp"}
        </button>
      )}
      {code && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ background: "#0a1f10", border: "1px dashed #2a6a3a", borderRadius: 10, padding: "12px 14px", textAlign: "center" }}>
            <div style={{ color: "#777", fontSize: 11, marginBottom: 4 }}>Your code</div>
            <div style={{ color: "#4ade80", fontSize: 18, fontWeight: 800, letterSpacing: "2px" }}>{code}</div>
          </div>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", padding: "12px", borderRadius: 10, background: "#25a244", color: "#fff", fontSize: 13, fontWeight: 700, textDecoration: "none" }}
            >
              Open WhatsApp to send the code
            </a>
          )}
          {polling && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#6db88a", fontSize: 12 }}>
              <Loader2 size={14} className="animate-spin" />
              Waiting for confirmation…
              <button
                onClick={cancelPolling}
                style={{ marginLeft: "auto", background: "none", border: "none", color: "#555", fontSize: 11, cursor: "pointer" }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── EcoCash publish-fee panel ─────────────────────────────────────────────────

export function EcoCashFeePanel({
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
    <div style={{ background: "#1a1a0a", border: "1px solid #c8962a44", borderRadius: 14, padding: "20px 16px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: "#c8962a22", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <DollarSign size={18} color="#c8962a" />
        </div>
        <div>
          <div style={{ color: "#fff", fontSize: 14, fontWeight: 700 }}>Pay ${amount} to publish your poster</div>
          <div style={{ color: "#c8962a", fontSize: 11, marginTop: 2 }}>$1 keeps GRS running and keeps every card genuine.</div>
        </div>
      </div>

      {loadingRef ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "16px 0" }}>
          <Loader2 size={20} color="#c8962a" className="animate-spin" />
        </div>
      ) : feeStep === "submitted" ? (
        <div style={{ background: "#0d2a1a", border: "1px solid #1a4a2a", borderRadius: 10, padding: "12px 14px" }}>
          <div style={{ color: "#4ade80", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Transaction ID submitted ✓</div>
          <div style={{ color: "#6db88a", fontSize: 12 }}>
            GRS is verifying your payment — usually within 1 business day. You&apos;ll be able to share once confirmed.
          </div>
          {feeRef?.ecocash_txn_id && (
            <div style={{ color: "#555", fontSize: 11, fontFamily: "monospace", marginTop: 6 }}>
              Submitted ID: {feeRef.ecocash_txn_id}
            </div>
          )}
        </div>
      ) : (
        <>
          {feeRef && (
            <div style={{ background: "#1e1a0a", border: "1px solid #c8962a33", borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
              <div style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", marginBottom: 6 }}>YOUR GRS REFERENCE CODE</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ flex: 1, background: "#0e0e0e", border: "1px solid #333", borderRadius: 8, padding: "8px 12px", fontSize: 18, fontWeight: 800, fontFamily: "monospace", letterSpacing: "2px", color: "#fff", textAlign: "center" as const }}>
                  {feeRef.grs_reference}
                </span>
                <button
                  onClick={onCopy}
                  style={{ background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, padding: "8px", cursor: "pointer" }}
                >
                  {copied ? <Check size={16} color="#4ade80" /> : <Copy size={16} color="#888" />}
                </button>
              </div>
              <div style={{ color: "#777", fontSize: 11, marginTop: 6 }}>
                Send US${amount} via EcoCash using this code as your payment reference.
              </div>
            </div>
          )}

          <div style={{ marginBottom: 10 }}>
            <label style={{ color: "#aaa", fontSize: 12, fontWeight: 600, display: "block", marginBottom: 6 }}>EcoCash transaction ID</label>
            <input
              type="text"
              value={txnId}
              onChange={(e) => onTxnChange(e.target.value)}
              placeholder="e.g. FT26AB1234567"
              style={{ width: "100%", background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, color: "#fff", fontSize: 13, padding: "10px 12px", boxSizing: "border-box" as const }}
            />
            <div style={{ color: "#555", fontSize: 11, marginTop: 4 }}>Found in your EcoCash SMS confirmation. At least 6 characters.</div>
          </div>

          {feeError && <div style={{ color: "#f87171", fontSize: 12, marginBottom: 10 }}>{feeError}</div>}

          <button
            onClick={onSubmit}
            disabled={feeStep === "submitting" || !feeRef}
            style={{
              width: "100%", padding: "12px", borderRadius: 10, border: "none",
              background: "#c8962a", color: "#1a3a0a", fontSize: 14, fontWeight: 700,
              cursor: (feeStep === "submitting" || !feeRef) ? "not-allowed" : "pointer",
              opacity: (feeStep === "submitting" || !feeRef) ? 0.6 : 1,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            }}
          >
            {feeStep === "submitting"
              ? <><Loader2 size={15} className="animate-spin" /> Submitting…</>
              : "Submit transaction ID"}
          </button>
        </>
      )}
    </div>
  );
}
