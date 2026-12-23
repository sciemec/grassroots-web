"use client";
// src/app/coach/poster/page.tsx
// Coach profile poster — "My Poster" built from Get Started answers.
// API: GET/POST /coach/poster  |  GET/POST /coach/poster/fee/request|submit

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Copy, Download, Loader2, RefreshCw, Share2 } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import {
  ActionBtn, Checkbox, EcoCashFeePanel, InlineError,
  PageShell, PageTitle, WaVerifyPanel, proxyUrl,
} from "@/components/poster-shell";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

const ALLOWED_POSITIONS = ["Goalkeeper", "Defender", "Midfielder", "Winger", "Striker"] as const;
type Position = (typeof ALLOWED_POSITIONS)[number];

interface CoachPosterData {
  poster_id: string;
  poster_url: string | null;
  caption: string | null;
  is_shareable: boolean;
  poster_fee_paid: boolean;
  level: number | null;
  generated_at: string | null;
}

function posKey(userId: string) {
  return `coach_poster_positions_${userId}`;
}

// ── Role error ────────────────────────────────────────────────────────────────

function RoleErrorScreen({ role }: { role: string }) {
  return (
    <PageShell>
      <PageTitle />
      <div style={{ textAlign: "center", padding: "40px 0" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🚫</div>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
          This page is for coaches
        </div>
        <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
          You&apos;re signed in as a {role}. This poster is only available to GRS coaches.{" "}
          <Link href={`/${role}`} style={{ color: "#c8962a", textDecoration: "underline" }}>
            Go to your hub
          </Link>
          .
        </div>
      </div>
    </PageShell>
  );
}

// ── Under-prepared screen ─────────────────────────────────────────────────────

function UnderPreparedScreen() {
  return (
    <PageShell>
      <PageTitle />
      <div style={{ textAlign: "center", padding: "40px 0" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🗞️</div>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
          Your poster needs your club or team name
        </div>
        <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
          Complete your Get Started answers — just add your team name and we&apos;ll generate your poster straight away.
        </div>
        <Link
          href="/onboarding?role=coach"
          style={{
            display: "inline-block", marginTop: 20,
            background: "#c8962a", color: "#1a3a0a",
            fontSize: 13, fontWeight: 700, padding: "10px 20px",
            borderRadius: 10, textDecoration: "none",
          }}
        >
          Complete Get Started →
        </Link>
      </div>
    </PageShell>
  );
}

// ── Position picker ───────────────────────────────────────────────────────────

function PositionPicker({
  selected, onChange, error,
}: {
  selected: Position[];
  onChange: (ps: Position[]) => void;
  error?: string | null;
}) {
  const toggle = (p: Position) => {
    if (selected.includes(p)) {
      onChange(selected.filter((x) => x !== p));
    } else if (selected.length < 3) {
      onChange([...selected, p]);
    }
  };

  return (
    <div>
      <div style={{ color: "#aaa", fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
        Positions you&apos;re seeking{" "}
        <span style={{ color: "#555", fontWeight: 400 }}>(select 1 to 3)</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {ALLOWED_POSITIONS.map((p) => {
          const active = selected.includes(p);
          const maxed  = selected.length >= 3 && !active;
          return (
            <button
              key={p}
              onClick={() => toggle(p)}
              style={{
                padding: "7px 14px", borderRadius: 20, fontSize: 13, fontWeight: 600,
                border: active ? "none" : "1px solid #333",
                background: active ? "#c8962a" : "#1e1e1e",
                color: active ? "#1a3a0a" : "#aaa",
                cursor: maxed ? "not-allowed" : "pointer",
                opacity: maxed ? 0.4 : 1,
              }}
            >
              {p}
            </button>
          );
        })}
      </div>
      {error && <div style={{ color: "#f87171", fontSize: 12, marginTop: 6 }}>{error}</div>}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CoachPosterPage() {
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const router      = useRouter();

  const [loading,        setLoading]        = useState(true);
  const [underPrepared,  setUnderPrepared]  = useState(false);
  const [hasPoster,      setHasPoster]      = useState(false);
  const [poster,         setPoster]         = useState<CoachPosterData | null>(null);

  // Positions (required by POST — stored in localStorage, not returned by GET)
  const [positions,  setPositions]  = useState<Position[]>([]);
  const [posError,   setPosError]   = useState<string | null>(null);

  // Facebook opt-in checkbox — DEFAULT FALSE (unticked per spec)
  const [featureOnGrs, setFeatureOnGrs] = useState(false);

  // Generate screen
  const [generating,    setGenerating]    = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // Send to GRS state
  const [featSending, setFeatSending] = useState(false);
  const [featSent,    setFeatSent]    = useState(false);
  const [featError,   setFeatError]   = useState<string | null>(null);

  // Update poster state
  const [updating,     setUpdating]     = useState(false);
  const [updateError,  setUpdateError]  = useState<string | null>(null);

  // Share / copy
  const [copied, setCopied] = useState(false);

  // Fee state
  const [feeAmount,     setFeeAmount]     = useState(1);
  const [feeRef,        setFeeRef]        = useState<{ grs_reference: string; ecocash_txn_id: string | null } | null>(null);
  const [feeStep,       setFeeStep]       = useState<"idle" | "submitting" | "submitted">("idle");
  const [feeTxnId,      setFeeTxnId]      = useState("");
  const [feeErrMsg,     setFeeErrMsg]     = useState("");
  const [feeRefCopied,  setFeeRefCopied]  = useState(false);
  const [loadingFeeRef, setLoadingFeeRef] = useState(false);

  // ── Auth guard ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) router.replace("/login");
  }, [hasHydrated, user, router]);

  // ── On-mount checks (org_name hint + restore positions) ───────────────────
  useEffect(() => {
    if (!hasHydrated || !user) return;

    // Check localStorage for onboarding team name — show under-prepared immediately
    // when it's clearly missing so the coach doesn't have to press Generate first.
    try {
      const raw = localStorage.getItem("grs_onboarding_v1");
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, unknown>;
        if (saved.role === "coach") {
          const c2 = saved.c2 as Record<string, unknown> | undefined;
          if (!c2?.teamName || !(c2.teamName as string).trim()) {
            setUnderPrepared(true);
          }
        }
      }
    } catch {}

    // Restore last-used positions from localStorage
    try {
      const raw = localStorage.getItem(posKey(user.id));
      if (raw) {
        const parsed = JSON.parse(raw) as Position[];
        if (Array.isArray(parsed) && parsed.length > 0) setPositions(parsed);
      }
    } catch {}
  }, [hasHydrated, user]);

  // ── Fetch existing poster ─────────────────────────────────────────────────
  useEffect(() => {
    if (!hasHydrated || !token || token === "dev-token") { setLoading(false); return; }
    fetchPoster();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, token]);

  // ── Fetch fee reference when poster exists and fee not paid ───────────────
  useEffect(() => {
    if (!hasHydrated || !token || token === "dev-token") return;
    if (!poster || poster.poster_fee_paid) return;
    setLoadingFeeRef(true);
    fetch(`${API}/coach/poster/fee/request`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json() as {
          fee_paid?: boolean; amount_usd?: number;
          data?: { grs_reference: string; ecocash_txn_id: string | null };
        };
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
      .catch(() => {})
      .finally(() => setLoadingFeeRef(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, token, poster?.poster_id, poster?.poster_fee_paid]);

  const fetchPoster = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/coach/poster`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json() as { data?: CoachPosterData } & CoachPosterData;
        const p: CoachPosterData = data?.data ?? data;
        if (p.poster_id) {
          setHasPoster(true);
          setPoster(p);
        }
      }
    } catch {}
    setLoading(false);
  };

  /** POST /coach/poster. Returns poster data, 'unavail' on 422, null on other error. */
  async function postPoster(body: Record<string, unknown>): Promise<CoachPosterData | "unavail" | null> {
    const res = await fetch(`${API}/coach/poster`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (res.status === 422) {
      setUnderPrepared(true);
      return "unavail";
    }
    if (res.ok) {
      const data = await res.json() as { data?: CoachPosterData } & CoachPosterData;
      return (data?.data ?? data) as CoachPosterData;
    }
    return null;
  }

  function savePositions(ps: Position[]) {
    if (user?.id) {
      try { localStorage.setItem(posKey(user.id), JSON.stringify(ps)); } catch {}
    }
  }

  function validatePositions(): boolean {
    if (positions.length === 0) {
      setPosError("Select at least one position.");
      return false;
    }
    setPosError(null);
    return true;
  }

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleGenerate = async () => {
    if (!validatePositions()) return;
    setGenerating(true);
    setGenerateError(null);
    savePositions(positions);
    try {
      const result = await postPoster({ positions, feature_on_grs_page: featureOnGrs });
      if (result && result !== "unavail") {
        setHasPoster(true);
        setPoster(result);
      } else if (!result) {
        setGenerateError("Could not generate poster. Please try again.");
      }
    } catch {
      setGenerateError("Network error. Please try again.");
    }
    setGenerating(false);
  };

  /** After WA verification completes — regenerate the poster. */
  const handleVerified = async () => {
    if (positions.length === 0) return;
    setGenerating(true);
    savePositions(positions);
    try {
      const result = await postPoster({ positions, feature_on_grs_page: featureOnGrs });
      if (result && result !== "unavail") {
        setHasPoster(true);
        setPoster(result);
      }
    } catch {}
    setGenerating(false);
  };

  /**
   * "Send to GRS for the Facebook page"
   * Button is disabled until featureOnGrs is ticked.
   * Always sends feature_on_grs_page: true.
   * Note: regenerates the poster image (new R2 object).
   * If featureOnGrs is later set to false and Update is pressed,
   * the backend does NOT cancel the queued social_post — re-send to update.
   */
  const handleSendToGrs = async () => {
    if (!validatePositions()) return;
    setFeatSending(true);
    setFeatSent(false);
    setFeatError(null);
    savePositions(positions);
    try {
      const result = await postPoster({ positions, feature_on_grs_page: true });
      if (result && result !== "unavail") {
        setPoster(result);
        setFeatSent(true);
      } else if (!result) {
        setFeatError("Could not send. Please try again.");
      }
    } catch {
      setFeatError("Network error. Please try again.");
    }
    setFeatSending(false);
  };

  /**
   * "Update my poster"
   * Sends current featureOnGrs state.
   * If featureOnGrs is true: regenerates AND re-queues for Facebook.
   * If featureOnGrs is false: regenerates only — existing queue entry is NOT cancelled.
   */
  const handleUpdate = async () => {
    if (!validatePositions()) return;
    setUpdating(true);
    setUpdateError(null);
    setFeatSent(false);
    savePositions(positions);
    try {
      const result = await postPoster({ positions, feature_on_grs_page: featureOnGrs });
      if (result && result !== "unavail") {
        setPoster(result);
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
      const res = await fetch(`${API}/coach/poster/fee/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ecocash_txn_id: feeTxnId.trim() }),
      });
      const d = await res.json() as { message?: string };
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

  // ── Render ────────────────────────────────────────────────────────────────

  if (!hasHydrated) return null;

  // Show role message for non-coaches (layout allows admins through — they see this too)
  if (user && user.role !== "coach") return <RoleErrorScreen role={user.role} />;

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

  // No org_name in localStorage → show under-prepared before any POST
  if (underPrepared) return <UnderPreparedScreen />;

  // No poster yet — generate screen
  if (!hasPoster || !poster) {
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

        <div style={{ background: "#151515", borderRadius: 14, padding: "16px", marginBottom: 16 }}>
          <PositionPicker selected={positions} onChange={setPositions} error={posError} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 20 }}>
          <Checkbox
            checked={featureOnGrs}
            onChange={setFeatureOnGrs}
            label="Also feature it on the GRS Facebook page"
            note="We check every poster before it goes up."
          />
        </div>
        <InlineError msg={generateError} />
        <div style={{ marginTop: generateError ? 12 : 0 }}>
          <ActionBtn onClick={handleGenerate} disabled={generating}>
            {generating ? <><Loader2 size={16} className="animate-spin" /> Generating…</> : "Generate my poster"}
          </ActionBtn>
        </div>
      </PageShell>
    );
  }

  // Poster exists but WhatsApp not verified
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

  // Poster screen (is_shareable = true)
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

      {/* Fee gate — shown when fee not yet paid */}
      {!feePaid && (
        <EcoCashFeePanel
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
      )}

      {/* Share / save / copy — only when fee paid */}
      {feePaid && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
          <ActionBtn onClick={handleShare} variant="primary">
            <Share2 size={16} /> Share
          </ActionBtn>
          <ActionBtn onClick={handleSave} variant="ghost">
            <Download size={16} /> Save poster
          </ActionBtn>
          {poster.caption && (
            <ActionBtn onClick={handleCopy} variant="ghost">
              {copied ? <><Check size={16} /> Copied!</> : <><Copy size={16} /> Copy caption</>}
            </ActionBtn>
          )}
        </div>
      )}

      {/* Position picker — required for Update / Send */}
      <div style={{ background: "#151515", border: "1px solid #2a2a2a", borderRadius: 14, padding: "16px", marginBottom: 16 }}>
        <PositionPicker
          selected={positions}
          onChange={(p) => { setPositions(p); setPosError(null); }}
          error={posError}
        />
      </div>

      {/* Facebook section — only when fee paid */}
      {feePaid && (
        <div style={{ background: "#151515", border: "1px solid #2a2a2a", borderRadius: 14, padding: "16px", marginBottom: 16 }}>
          <div style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase", marginBottom: 12 }}>
            Feature on the GRS Facebook page
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 16 }}>
            <Checkbox
              checked={featureOnGrs}
              onChange={(v) => { setFeatureOnGrs(v); setFeatSent(false); }}
              label="Also feature it on the GRS Facebook page"
            />
            <div style={{ color: "#555", fontSize: 11 }}>We check every poster before it goes up.</div>
          </div>
          {featSent && (
            <div style={{ background: "#0d2a1a", border: "1px solid #1a4a2a", borderRadius: 10, padding: "10px 12px", color: "#4ade80", fontSize: 13, marginBottom: 12 }}>
              Sent. We check every poster before it goes up.
            </div>
          )}
          <ActionBtn
            onClick={handleSendToGrs}
            disabled={featSending || !featureOnGrs}
            variant="green"
          >
            {featSending
              ? <><Loader2 size={15} className="animate-spin" /> Sending…</>
              : "Send to GRS for the Facebook page"}
          </ActionBtn>
          <InlineError msg={featError} />
        </div>
      )}

      {/* Update — always visible once poster exists */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <ActionBtn onClick={handleUpdate} disabled={updating} variant="ghost">
          {updating
            ? <><RefreshCw size={15} className="animate-spin" /> Updating…</>
            : "Update my poster"}
        </ActionBtn>
        <InlineError msg={updateError} />
      </div>
    </PageShell>
  );
}
