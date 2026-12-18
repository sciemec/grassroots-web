"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Share2, Download, Copy, Check, Loader2, Smartphone, RefreshCw,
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

// ── Poster display screen ──────────────────────────────────────────────────────

function PosterScreen({
  poster,
  isAdult,
  featureOnGrs, setFeatureOnGrs,
  socialConsent, setSocialConsent,
  onShare, onSave, copied, onCopy,
  featSending, featSent, featError, onSendToGrs,
  updating, updateError, onUpdate,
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
}) {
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

      {/* Share / save / copy */}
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

      {/* ── Feature on GRS Facebook page ─────────────────────────────────── */}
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
    />
  );
}
