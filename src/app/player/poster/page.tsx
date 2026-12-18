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
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function isAdultAge(ag?: string | null): boolean {
  return ag === "18_25" || ag === "26_plus";
}

/** Build the proxy URL so the browser fetches the image via Next.js (avoids R2 CORS). */
function proxyUrl(raw: string): string {
  return `/api/poster-image?url=${encodeURIComponent(raw)}`;
}

// ── Shared UI primitives ───────────────────────────────────────────────────────

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "#0e0e0e", paddingBottom: 48 }}>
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
  variant?: "primary" | "ghost";
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
        width: "100%", padding: "13px 16px", borderRadius: 12,
        fontSize: 14, fontWeight: 700, border: "none", cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        background: variant === "primary" ? "#c8962a" : "#1e1e1e",
        color: variant === "primary" ? "#1a3a0a" : "#ccc",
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

// ── Unavailable screen ─────────────────────────────────────────────────────────

function UnavailableScreen({ reason }: { reason: string }) {
  const isAge = reason === "age";
  return (
    <PageShell>
      <PageTitle />
      <div style={{ textAlign: "center", padding: "40px 0" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🗞️</div>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
          {isAge ? "Posters are for players 16 and over" : "Pick what you want in Get Started to get a poster"}
        </div>
        {isAge && (
          <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
            <Link
              href="/player/profile"
              style={{ color: "#c8962a", textDecoration: "underline" }}
            >
              Add your date of birth
            </Link>{" "}
            on your profile so we know when you turn 16.
          </div>
        )}
        {!isAge && (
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

function WaVerifyPanel({
  token,
  onVerified,
}: {
  token: string;
  onVerified: () => void;
}) {
  const [starting, setStarting]   = useState(false);
  const [code, setCode]           = useState<string | null>(null);
  const [polling, setPolling]     = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const pollRef                   = useRef<ReturnType<typeof setInterval> | null>(null);
  const waHref                    = code ? waLink(code) : null;

  // Stop polling on unmount
  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const startVerification = async () => {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch(`${API}/whatsapp/verification-start`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.message ?? "Could not start verification. Please try again.");
        setStarting(false);
        return;
      }
      const data = await res.json();
      // Backend returns the VERIFY-XXXX code the player must send to GRS WhatsApp.
      // Field name: data.code  (shape confirmed: { code: "VERIFY-XXXX" })
      const verifyCode: string = data?.code ?? data?.verification_code ?? "";
      setCode(verifyCode);

      // Open WhatsApp with the code pre-filled
      if (verifyCode) {
        const href = waLink(verifyCode);
        if (href) window.open(href, "_blank", "noopener,noreferrer");
      }

      // Poll GET /profile every 3 s for up to 3 minutes
      let count = 0;
      setPolling(true);
      pollRef.current = setInterval(async () => {
        count++;
        if (count > 60) {
          clearInterval(pollRef.current!);
          setPolling(false);
          return;
        }
        try {
          const pRes = await fetch(`${API}/profile`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (pRes.ok) {
            const pData = await pRes.json();
            const verified = !!(
              pData?.whatsapp_verified_at ??
              pData?.data?.whatsapp_verified_at
            );
            if (verified) {
              clearInterval(pollRef.current!);
              setPolling(false);
              onVerified();
            }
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
    <div style={{
      background: "#0d2a1a",
      border: "1px solid #1a4a2a",
      borderRadius: 14,
      padding: "18px 16px",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <Smartphone size={20} color="#4ade80" style={{ flexShrink: 0 }} />
        <div style={{ color: "#fff", fontSize: 14, fontWeight: 700 }}>
          Verify your WhatsApp number to share your poster
        </div>
      </div>

      <div style={{ color: "#6db88a", fontSize: 12.5, lineHeight: 1.6, marginBottom: 14 }}>
        We&apos;ll open WhatsApp with a code pre-filled. Send it to GRS and your
        number will be verified instantly.
      </div>

      {error && (
        <div style={{ color: "#f87171", fontSize: 12, marginBottom: 12 }}>
          {error}
        </div>
      )}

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
          <div style={{
            background: "#0a1f10", border: "1px dashed #2a6a3a",
            borderRadius: 10, padding: "12px 14px", textAlign: "center",
          }}>
            <div style={{ color: "#777", fontSize: 11, marginBottom: 4 }}>Your code</div>
            <div style={{ color: "#4ade80", fontSize: 18, fontWeight: 800, letterSpacing: "2px" }}>
              {code}
            </div>
          </div>

          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                width: "100%", padding: "12px", borderRadius: 10,
                background: "#25a244", color: "#fff", fontSize: 13, fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Open WhatsApp to send the code
            </a>
          )}

          {polling && (
            <div style={{
              display: "flex", alignItems: "center", gap: 8,
              color: "#6db88a", fontSize: 12,
            }}>
              <Loader2 size={14} className="animate-spin" />
              Waiting for confirmation…
              <button
                onClick={cancelPolling}
                style={{
                  marginLeft: "auto", background: "none", border: "none",
                  color: "#555", fontSize: 11, cursor: "pointer",
                }}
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

// ── Generate screen ────────────────────────────────────────────────────────────

function GenerateScreen({
  token,
  isAdult,
  featureOnGrs,
  setFeatureOnGrs,
  socialConsent,
  setSocialConsent,
  generating,
  error,
  onGenerate,
}: {
  token: string;
  isAdult: boolean;
  featureOnGrs: boolean;
  setFeatureOnGrs: (v: boolean) => void;
  socialConsent: boolean;
  setSocialConsent: (v: boolean) => void;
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
          We&apos;ll generate a personalised newspaper-style poster from your
          profile. It takes a few seconds.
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

      {error && (
        <div style={{
          color: "#f87171", fontSize: 12.5, background: "#2a1a1a",
          borderRadius: 10, padding: "10px 12px", marginBottom: 12,
        }}>
          {error}
        </div>
      )}

      <ActionBtn onClick={onGenerate} disabled={generating}>
        {generating ? (
          <><Loader2 size={16} className="animate-spin" /> Generating…</>
        ) : (
          "Generate my poster"
        )}
      </ActionBtn>
    </PageShell>
  );
}

// ── Poster display screen ──────────────────────────────────────────────────────

function PosterScreen({
  poster,
  onShare,
  onSave,
  copied,
  onCopy,
}: {
  poster: PosterData;
  onShare: () => void;
  onSave: () => void;
  copied: boolean;
  onCopy: () => void;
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

      {/* Action buttons */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <ActionBtn onClick={onShare} variant="primary">
          <Share2 size={16} /> Share
        </ActionBtn>
        <ActionBtn onClick={onSave} variant="ghost">
          <Download size={16} /> Save poster
        </ActionBtn>
        {poster.caption && (
          <ActionBtn onClick={onCopy} variant="ghost">
            {copied
              ? <><Check size={16} /> Copied!</>
              : <><Copy size={16} /> Copy caption</>}
          </ActionBtn>
        )}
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

  const [loading,        setLoading]        = useState(true);
  const [hasPoster,      setHasPoster]      = useState(false);
  const [poster,         setPoster]         = useState<PosterData | null>(null);

  // 422 from POST — backend says not available
  const [unavailReason,  setUnavailReason]  = useState<string | null>(null);

  // Generate form state
  const [featureOnGrs,   setFeatureOnGrs]   = useState(true);
  const [socialConsent,  setSocialConsent]  = useState(false);
  const [generating,     setGenerating]     = useState(false);
  const [generateError,  setGenerateError]  = useState<string | null>(null);

  // Share / copy
  const [copied, setCopied] = useState(false);

  const isAdult = isAdultAge(user?.age_group);

  // Auth guard
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "player" && user.role !== "athlete") {
      router.replace("/player");
    }
  }, [hasHydrated, user, router]);

  // Fetch poster on mount
  useEffect(() => {
    if (!hasHydrated || !token || token === "dev-token") {
      setLoading(false);
      return;
    }
    fetchPoster();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, token]);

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
      }
    } catch {}
    setLoading(false);
  };

  const generatePoster = async (afterVerify = false) => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const body: Record<string, unknown> = { feature_on_grs_page: featureOnGrs };
      if (isAdult) body.social_share_consent = socialConsent;

      const res = await fetch(`${API}/profile/poster`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (res.status === 422) {
        const err = await res.json().catch(() => ({}));
        // reason values: "age" | "intent"
        const reason: string =
          err?.reason ?? err?.errors?.reason?.[0] ?? "age";
        setUnavailReason(reason);
        setGenerating(false);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const p: PosterData = data?.data ?? data;
        setHasPoster(true);
        setPoster(p);
        setUnavailReason(null);
      } else {
        if (!afterVerify) {
          setGenerateError("Could not generate poster. Please try again.");
        }
      }
    } catch {
      if (!afterVerify) {
        setGenerateError("Network error. Please try again.");
      }
    }
    setGenerating(false);
  };

  const handleVerified = async () => {
    // WhatsApp verified — regenerate poster then show it
    await generatePoster(true);
  };

  const handleShare = async () => {
    if (!poster?.poster_url) return;
    const imgSrc = proxyUrl(poster.poster_url);
    try {
      const imgRes = await fetch(imgSrc);
      const blob   = await imgRes.blob();
      const file   = new File([blob], "grs-sport-times.jpg", { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "My GRS SPORT TIMES poster",
          text:  poster.caption ?? "",
        });
        return;
      }
    } catch {}
    // Fallback
    handleSave();
  };

  const handleSave = () => {
    if (!poster?.poster_url) return;
    const a = document.createElement("a");
    a.href     = proxyUrl(poster.poster_url);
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

  // 422 — not available for this player
  if (unavailReason) {
    return <UnavailableScreen reason={unavailReason} />;
  }

  // No poster yet — show generate screen
  if (!hasPoster || !poster) {
    return (
      <GenerateScreen
        token={token ?? ""}
        isAdult={isAdult}
        featureOnGrs={featureOnGrs}
        setFeatureOnGrs={setFeatureOnGrs}
        socialConsent={socialConsent}
        setSocialConsent={setSocialConsent}
        generating={generating}
        error={generateError}
        onGenerate={() => generatePoster(false)}
      />
    );
  }

  // Poster exists but not shareable — verify WhatsApp
  if (!poster.is_shareable) {
    return (
      <PageShell>
        <PageTitle />
        <WaVerifyPanel token={token ?? ""} onVerified={handleVerified} />

        {generating && (
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            gap: 8, marginTop: 16, color: "#c8962a", fontSize: 13,
          }}>
            <RefreshCw size={15} className="animate-spin" />
            Generating your poster…
          </div>
        )}
      </PageShell>
    );
  }

  // Poster ready
  return (
    <PosterScreen
      poster={poster}
      onShare={handleShare}
      onSave={handleSave}
      copied={copied}
      onCopy={handleCopy}
    />
  );
}
