"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Share2, Download, Copy, Check, Loader2, Smartphone, RefreshCw, DollarSign,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { waLink } from "@/lib/wa-link";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

// ── Types ──────────────────────────────────────────────────────────────────────

interface PosterData {
  poster_id: string;
  poster_url: string | null;
  caption: string | null;
  is_shareable: boolean;
  poster_fee_paid: boolean;
  // API may return saved preference values for pre-filling checkboxes
  feature_on_grs_page?: boolean;
  social_share_consent?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function isAdultAge(ag?: string | null): boolean {
  return ag === "18_25" || ag === "26_plus";
}

/** Proxy URL: fetches R2 image server-side, avoiding browser CORS issues. */
function proxyUrl(raw: string): string {
  return `/api/poster-image?url=${encodeURIComponent(raw)}`;
}

// ── Shared UI primitives ───────────────────────────────────────────────────────

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "#0e0e0e", paddingBottom: 56 }}>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 16px 0" }}>
        {children}
      </div>
    </div>
  );
}

function PageTitle() {
  return (
    <div style={{ textAlign: "center", marginBottom: 24 }}>
      <div style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "1.2px", textTransform: "uppercase" }}>
        GRS SPORT TIMES
      </div>
      <div style={{ color: "#fff", fontSize: 16, fontWeight: 700, marginTop: 4 }}>
        My Poster
      </div>
    </div>
  );
}

function ActionBtn({
  onClick, disabled = false, children, variant = "primary",
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  variant?: "primary" | "ghost" | "green";
}) {
  const bg =
    variant === "primary" ? "#c8962a"
    : variant === "green"  ? "#1a5c2a"
    : "#1e1e1e";
  const color =
    variant === "primary" ? "#1a3a0a"
    : variant === "green"  ? "#fff"
    : "#ccc";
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

function Checkbox({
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
        {note && (
          <div style={{ color: "#666", fontSize: 11, marginTop: 2 }}>{note}</div>
        )}
      </div>
    </label>
  );
}

function InlineError({ msg }: { msg: string | null }) {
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

// ── Unavailable screen ─────────────────────────────────────────────────────────

function UnavailableScreen({ reason }: { reason: string }) {
  const isAge = reason === "age";
  return (
    <PageShell>
      <PageTitle />
      <div style={{ textAlign: "center", padding: "40px 0" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🗞️</div>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
          {isAge
            ? "Posters are for players 16 and over"
            : "Pick what you want in Get Started to get a poster"}
        </div>
        {isAge ? (
          <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
            <Link href="/player/profile" style={{ color: "#c8962a", textDecoration: "underline" }}>
              Add your date of birth
            </Link>{" "}
            on your profile so we know when you turn 16.
          </div>
        ) : (
          <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
            Posters are made for players who want to be found by clubs and scouts.{" "}
            <Link href="/onboarding" style={{ color: "#c8962a", textDecoration: "underline" }}>
              Update your Get Started answers
            </Link>
            .
          </div>
        )}
      </div>
    </PageShell>
  );
}

// ── WhatsApp verification panel ────────────────────────────────────────────────

function WaVerifyPanel({ token, onVerified }: { token: string; onVerified: () => void }) {
  const [starting, setStarting] = useState(false);
  const [code, setCode]         = useState<string | null>(null);
  const [polling, setPolling]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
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
        setError(body?.message ?? "Could not start verification. Please try again.");
        setStarting(false);
        return;
      }
      const data = await res.json();
      // Response shape: { code: "VERIFY-XXXX" }
      const verifyCode: string = data?.code ?? data?.verification_code ?? "";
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
            const pData = await pRes.json();
            const verified = !!(pData?.whatsapp_verified_at ?? pData?.data?.whatsapp_verified_at);
            if (verified) { clearInterval(pollRef.current!); setPolling(false); onVerified(); }
          }
        } catch {}
      }, 3000);
    } catch {
      setError("Network error. Please try again.");
    }
    setStarting(false);
  };

  const cancelPolling = () => { if (pollRef.current) clearInterval(pollRef.current); setPolling(false); setCode(null); };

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
            <a href={waHref} target="_blank" rel="noopener noreferrer"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", padding: "12px", borderRadius: 10, background: "#25a244", color: "#fff", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>
              Open WhatsApp to send the code
            </a>
          )}
          {polling && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#6db88a", fontSize: 12 }}>
              <Loader2 size={14} className="animate-spin" />
              Waiting for confirmation…
              <button onClick={cancelPolling} style={{ marginLeft: "auto", background: "none", border: "none", color: "#555", fontSize: 11, cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Generate screen ────────────────────────────────────────────────────────────

function GenerateScreen({
  isAdult,
  featureOnGrs, setFeatureOnGrs,
  socialConsent, setSocialConsent,
  generating, error, onGenerate,
}: {
  isAdult: boolean;
  featureOnGrs: boolean;    setFeatureOnGrs: (v: boolean) => void;
  socialConsent: boolean;   setSocialConsent: (v: boolean) => void;
  generating: boolean;
  error: string | null;
  onGenerate: () => void;
}) {
  return (
    <PageShell>
      <PageTitle />
      <div style={{ background: "#151515", borderRadius: 14, padding: "18px 16px", marginBottom: 16 }}>
        <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
          Your GRS SPORT TIMES poster
        </div>
        <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
          We&apos;ll generate a personalised newspaper-style poster from your profile. It takes a few seconds.
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 20 }}>
        <Checkbox
          checked={featureOnGrs}
          onChange={setFeatureOnGrs}
          label="Also feature it on the GRS Facebook page"
          note="We check every poster before it goes up."
        />
        {isAdult && (
          <Checkbox
            checked={socialConsent}
            onChange={setSocialConsent}
            label="My first name, age and photo may appear on GRS posters and the GRS Facebook page"
            note="We check every poster before it goes up."
          />
        )}
      </div>
      <InlineError msg={error} />
      <div style={{ marginTop: error ? 12 : 0 }}>
        <ActionBtn onClick={onGenerate} disabled={generating}>
          {generating ? <><Loader2 size={16} className="animate-spin" /> Generating…</> : "Generate my poster"}
        </ActionBtn>
      </div>
    </PageShell>
  );
}

// ── EcoCash publish-fee panel ──────────────────────────────────────────────────

function EcoCashFeePanel({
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
                <span style={{ flex: 1, background: "#0e0e0e", border: "1px solid #333", borderRadius: 8, padding: "8px 12px", fontSize: 18, fontWeight: 800, fontFamily: "monospace", letterSpacing: "2px", color: "#fff", textAlign: "center" }}>
                  {feeRef.grs_reference}
                </span>
                <button onClick={onCopy} style={{ background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, padding: "8px", cursor: "pointer" }}>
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
              style={{ width: "100%", background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, color: "#fff", fontSize: 13, padding: "10px 12px", boxSizing: "border-box" }}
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

// ── Poster display screen ──────────────────────────────────────────────────────

function PosterScreen({
  poster,
  isAdult,
  featureOnGrs, setFeatureOnGrs,
  socialConsent, setSocialConsent,
  onShare, onSave, copied, onCopy,
  featSending, featSent, featError, onSendToGrs,
  updating, updateError, onUpdate,
  // fee props
  feeAmount, feeRef, feeStep, feeTxnId, feeError: feeErrMsg, feeRefCopied, loadingFeeRef,
  onFeeRefCopy, onFeeTxnChange, onFeeSubmit,
}: {
  poster: PosterData;
  isAdult: boolean;
  featureOnGrs: boolean;    setFeatureOnGrs: (v: boolean) => void;
  socialConsent: boolean;   setSocialConsent: (v: boolean) => void;
  onShare: () => void;
  onSave: () => void;
  copied: boolean;
  onCopy: () => void;
  featSending: boolean;
  featSent: boolean;
  featError: string | null;
  onSendToGrs: () => void;
  updating: boolean;
  updateError: string | null;
  onUpdate: () => void;
  feeAmount: number;
  feeRef: { grs_reference: string; ecocash_txn_id: string | null } | null;
  feeStep: "idle" | "submitting" | "submitted";
  feeTxnId: string;
  feeError: string;
  feeRefCopied: boolean;
  loadingFeeRef: boolean;
  onFeeRefCopy: () => void;
  onFeeTxnChange: (v: string) => void;
  onFeeSubmit: () => void;
}) {
  const feePaid = poster.poster_fee_paid;

  return (
    <PageShell>
      <PageTitle />

      {/* Poster image */}
      {poster.poster_url && (
        <div style={{ borderRadius: 14, overflow: "hidden", marginBottom: 16 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={proxyUrl(poster.poster_url)}
            alt="GRS SPORT TIMES poster"
            style={{ width: "100%", display: "block" }}
          />
        </div>
      )}

      {/* Fee gate — shown when not yet paid */}
      {!feePaid && (
        <EcoCashFeePanel
          amount={feeAmount}
          feeRef={feeRef}
          feeStep={feeStep}
          txnId={feeTxnId}
          feeError={feeErrMsg}
          copied={feeRefCopied}
          loadingRef={loadingFeeRef}
          onCopy={onFeeRefCopy}
          onTxnChange={onFeeTxnChange}
          onSubmit={onFeeSubmit}
        />
      )}

      {/* Share / save / copy — only when fee paid */}
      {feePaid && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
          <ActionBtn onClick={onShare} variant="primary">
            <Share2 size={16} /> Share
          </ActionBtn>
          <ActionBtn onClick={onSave} variant="ghost">
            <Download size={16} /> Save poster
          </ActionBtn>
          {poster.caption && (
            <ActionBtn onClick={onCopy} variant="ghost">
              {copied ? <><Check size={16} /> Copied!</> : <><Copy size={16} /> Copy caption</>}
            </ActionBtn>
          )}
        </div>
      )}

      {/* ── Feature on GRS Facebook page — only when fee paid ────────────── */}
      {feePaid && (
        <div style={{
          background: "#151515", border: "1px solid #2a2a2a",
          borderRadius: 14, padding: "16px",
        }}>
          <div style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase", marginBottom: 12 }}>
            Feature on the GRS Facebook page
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 16 }}>
            <Checkbox
              checked={featureOnGrs}
              onChange={setFeatureOnGrs}
              label="Also feature it on the GRS Facebook page"
            />
            {isAdult && (
              <Checkbox
                checked={socialConsent}
                onChange={setSocialConsent}
                label="My first name, age and photo may appear on GRS posters and the GRS Facebook page"
              />
            )}
            <div style={{ color: "#555", fontSize: 11 }}>
              We check every poster before it goes up.
            </div>
          </div>

          {featSent && (
            <div style={{
              background: "#0d2a1a", border: "1px solid #1a4a2a",
              borderRadius: 10, padding: "10px 12px",
              color: "#4ade80", fontSize: 13, marginBottom: 12,
            }}>
              Sent. We check every poster before it goes up.
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <ActionBtn onClick={onSendToGrs} disabled={featSending} variant="green">
              {featSending
                ? <><Loader2 size={15} className="animate-spin" /> Sending…</>
                : "Send to GRS for the Facebook page"}
            </ActionBtn>
            <InlineError msg={featError} />

            <ActionBtn onClick={onUpdate} disabled={updating} variant="ghost">
              {updating
                ? <><RefreshCw size={15} className="animate-spin" /> Updating…</>
                : "Update my poster"}
            </ActionBtn>
            <InlineError msg={updateError} />
          </div>
        </div>
      )}

      {/* Update button when fee not yet paid (free to regenerate) */}
      {!feePaid && (
        <div style={{ marginTop: 12 }}>
          <ActionBtn onClick={onUpdate} disabled={updating} variant="ghost">
            {updating
              ? <><RefreshCw size={15} className="animate-spin" /> Updating…</>
              : "Update my poster"}
          </ActionBtn>
          <InlineError msg={updateError} />
        </div>
      )}
    </PageShell>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function PosterPage() {
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const router      = useRouter();

  const [loading,       setLoading]       = useState(true);
  const [hasPoster,     setHasPoster]     = useState(false);
  const [poster,        setPoster]        = useState<PosterData | null>(null);

  // 422 from POST — backend says not available for this player
  const [unavailReason, setUnavailReason] = useState<string | null>(null);

  // Checkbox state — shared between generate screen and poster screen.
  // Pre-filled from the API response when a poster already exists.
  const [featureOnGrs,  setFeatureOnGrs]  = useState(true);
  const [socialConsent, setSocialConsent] = useState(false);

  // Generate screen (no poster yet)
  const [generating,    setGenerating]    = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // "Send to GRS for the Facebook page" (poster already exists)
  const [featSending,   setFeatSending]   = useState(false);
  const [featSent,      setFeatSent]      = useState(false);
  const [featError,     setFeatError]     = useState<string | null>(null);

  // "Update my poster" (poster already exists)
  const [updating,      setUpdating]      = useState(false);
  const [updateError,   setUpdateError]   = useState<string | null>(null);

  // Share / copy
  const [copied, setCopied] = useState(false);

  // Publish fee state
  const [feeAmount,    setFeeAmount]    = useState(1);
  const [feeRef,       setFeeRef]       = useState<{ grs_reference: string; ecocash_txn_id: string | null } | null>(null);
  const [feeStep,      setFeeStep]      = useState<"idle" | "submitting" | "submitted">("idle");
  const [feeTxnId,     setFeeTxnId]     = useState("");
  const [feeErrMsg,    setFeeErrMsg]    = useState("");
  const [feeRefCopied, setFeeRefCopied] = useState(false);
  const [loadingFeeRef,setLoadingFeeRef]= useState(false);

  const isAdult = isAdultAge(user?.age_group);

  // Auth guard
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "player" && user.role !== "athlete") router.replace("/player");
  }, [hasHydrated, user, router]);

  // Fetch poster on mount
  useEffect(() => {
    if (!hasHydrated || !token || token === "dev-token") { setLoading(false); return; }
    fetchPoster();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, token]);

  // Fetch fee reference when poster exists and fee is not yet paid
  useEffect(() => {
    if (!hasHydrated || !token || token === "dev-token") return;
    if (!poster || poster.poster_fee_paid) return;
    setLoadingFeeRef(true);
    fetch(`${API}/profile/poster/fee/request`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        if (d.fee_paid) {
          setPoster((p) => p ? { ...p, poster_fee_paid: true } : p);
          return;
        }
        setFeeAmount(d.amount_usd ?? 1);
        if (d.data) {
          setFeeRef(d.data);
          if (d.data.ecocash_txn_id) setFeeStep("submitted");
        }
      })
      .catch(() => {/* non-fatal */})
      .finally(() => setLoadingFeeRef(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, token, poster?.poster_id, poster?.poster_fee_paid]);

  /** Sync checkbox state from poster API response if the values are present. */
  function syncCheckboxes(p: PosterData) {
    if (p.feature_on_grs_page !== undefined) setFeatureOnGrs(p.feature_on_grs_page);
    if (p.social_share_consent !== undefined) setSocialConsent(p.social_share_consent);
  }

  const fetchPoster = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/profile/poster`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 404 || res.status === 204) {
        setHasPoster(false);
      } else if (res.ok) {
        const data = await res.json();
        const p: PosterData = data?.data ?? data;
        setHasPoster(true);
        setPoster(p);
        syncCheckboxes(p);
      }
    } catch {}
    setLoading(false);
  };

  /** POST /profile/poster with the given body. Returns parsed PosterData or null. */
  async function postPoster(body: Record<string, unknown>): Promise<PosterData | "unavail" | null> {
    const res = await fetch(`${API}/profile/poster`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (res.status === 422) {
      const err = await res.json().catch(() => ({}));
      setUnavailReason(err?.reason ?? err?.errors?.reason?.[0] ?? "age");
      return "unavail";
    }
    if (res.ok) {
      const data = await res.json();
      return (data?.data ?? data) as PosterData;
    }
    return null;
  }

  // ── Handlers ───────────────────────────────────────────────────────────────

  /** First-time generation (no poster exists). */
  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateError(null);
    const body: Record<string, unknown> = { feature_on_grs_page: featureOnGrs };
    if (isAdult) body.social_share_consent = socialConsent;
    try {
      const result = await postPoster(body);
      if (result && result !== "unavail") {
        setHasPoster(true);
        setPoster(result);
        syncCheckboxes(result);
      } else if (!result) {
        setGenerateError("Could not generate poster. Please try again.");
      }
    } catch {
      setGenerateError("Network error. Please try again.");
    }
    setGenerating(false);
  };

  /** After WhatsApp verification — regenerate then show the poster. */
  const handleVerified = async () => {
    setGenerating(true);
    const body: Record<string, unknown> = { feature_on_grs_page: featureOnGrs };
    if (isAdult) body.social_share_consent = socialConsent;
    try {
      const result = await postPoster(body);
      if (result && result !== "unavail") {
        setHasPoster(true);
        setPoster(result);
        syncCheckboxes(result);
      }
    } catch {}
    setGenerating(false);
  };

  /** "Send to GRS for the Facebook page" — always feature_on_grs_page: true. */
  const handleSendToGrs = async () => {
    setFeatSending(true);
    setFeatSent(false);
    setFeatError(null);
    const body: Record<string, unknown> = { feature_on_grs_page: true };
    if (isAdult) body.social_share_consent = socialConsent;
    try {
      const result = await postPoster(body);
      if (result && result !== "unavail") {
        setPoster(result);
        syncCheckboxes(result);
        setFeatureOnGrs(true);
        setFeatSent(true);
      } else if (!result) {
        setFeatError("Could not send. Please try again.");
      }
    } catch {
      setFeatError("Network error. Please try again.");
    }
    setFeatSending(false);
  };

  /** "Update my poster" — regenerates without Facebook request. */
  const handleUpdate = async () => {
    setUpdating(true);
    setUpdateError(null);
    setFeatSent(false);
    const body: Record<string, unknown> = { feature_on_grs_page: false };
    if (isAdult) body.social_share_consent = socialConsent;
    try {
      const result = await postPoster(body);
      if (result && result !== "unavail") {
        setPoster(result);
        syncCheckboxes(result);
      } else if (!result) {
        setUpdateError("Could not update poster. Please try again.");
      }
    } catch {
      setUpdateError("Network error. Please try again.");
    }
    setUpdating(false);
  };

  const handleShare = async () => {
    if (!poster?.poster_url) return;
    try {
      const imgRes = await fetch(proxyUrl(poster.poster_url));
      const blob   = await imgRes.blob();
      const file   = new File([blob], "grs-sport-times.jpg", { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "My GRS SPORT TIMES poster", text: poster.caption ?? "" });
        return;
      }
    } catch {}
    handleSave();
  };

  const handleSave = () => {
    if (!poster?.poster_url) return;
    const a = document.createElement("a");
    a.href = proxyUrl(poster.poster_url);
    a.download = "grs-sport-times.jpg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopy = () => {
    if (!poster?.caption) return;
    navigator.clipboard.writeText(poster.caption).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    });
  };

  const handleFeeRefCopy = async () => {
    if (!feeRef?.grs_reference) return;
    await navigator.clipboard.writeText(feeRef.grs_reference).catch(() => {});
    setFeeRefCopied(true);
    setTimeout(() => setFeeRefCopied(false), 2000);
  };

  const handleFeeSubmit = async () => {
    setFeeErrMsg("");
    if (!feeTxnId || feeTxnId.trim().length < 6) {
      setFeeErrMsg("Please enter your EcoCash transaction ID (at least 6 characters).");
      return;
    }
    setFeeStep("submitting");
    try {
      const res = await fetch(`${API}/profile/poster/fee/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ecocash_txn_id: feeTxnId.trim() }),
      });
      const d = await res.json();
      if (res.ok) {
        setFeeStep("submitted");
        setFeeRef((r) => r ? { ...r, ecocash_txn_id: feeTxnId.trim() } : r);
      } else {
        setFeeErrMsg(d?.message ?? "Could not submit transaction ID. Please try again.");
        setFeeStep("idle");
      }
    } catch {
      setFeeErrMsg("Network error. Please try again.");
      setFeeStep("idle");
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!hasHydrated) return null;

  if (loading) {
    return (
      <PageShell>
        <PageTitle />
        <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
          <Loader2 size={28} color="#c8962a" className="animate-spin" />
        </div>
      </PageShell>
    );
  }

  if (unavailReason) {
    return <UnavailableScreen reason={unavailReason} />;
  }

  if (!hasPoster || !poster) {
    return (
      <GenerateScreen
        isAdult={isAdult}
        featureOnGrs={featureOnGrs}     setFeatureOnGrs={setFeatureOnGrs}
        socialConsent={socialConsent}   setSocialConsent={setSocialConsent}
        generating={generating}
        error={generateError}
        onGenerate={handleGenerate}
      />
    );
  }

  if (!poster.is_shareable) {
    return (
      <PageShell>
        <PageTitle />
        <WaVerifyPanel token={token ?? ""} onVerified={handleVerified} />
        {generating && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16, color: "#c8962a", fontSize: 13 }}>
            <RefreshCw size={15} className="animate-spin" /> Generating your poster…
          </div>
        )}
      </PageShell>
    );
  }

  return (
    <PosterScreen
      poster={poster}
      isAdult={isAdult}
      featureOnGrs={featureOnGrs}     setFeatureOnGrs={setFeatureOnGrs}
      socialConsent={socialConsent}   setSocialConsent={setSocialConsent}
      onShare={handleShare}
      onSave={handleSave}
      copied={copied}
      onCopy={handleCopy}
      featSending={featSending}
      featSent={featSent}
      featError={featError}
      onSendToGrs={handleSendToGrs}
      updating={updating}
      updateError={updateError}
      onUpdate={handleUpdate}
      feeAmount={feeAmount}
      feeRef={feeRef}
      feeStep={feeStep}
      feeTxnId={feeTxnId}
      feeError={feeErrMsg}
      feeRefCopied={feeRefCopied}
      loadingFeeRef={loadingFeeRef}
      onFeeRefCopy={handleFeeRefCopy}
      onFeeTxnChange={(v) => { setFeeTxnId(v); setFeeErrMsg(""); }}
      onFeeSubmit={handleFeeSubmit}
    />
  );
}
