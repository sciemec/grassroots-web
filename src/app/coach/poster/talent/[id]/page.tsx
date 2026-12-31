"use client";
// src/app/coach/poster/talent/[id]/page.tsx
// Seeking Players poster — built from a specific Talent Wanted posting.
// API: GET/POST /arena/talent-wanted/{id}/poster  (no fee gate)

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Copy, Download, Loader2, RefreshCw, Share2 } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import {
  ActionBtn, Checkbox, InlineError,
  PageShell, WaVerifyPanel, proxyUrl,
} from "@/components/poster-shell";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface TalentPosterData {
  poster_id?: string;
  poster_url: string | null;
  caption: string | null;
  is_shareable: boolean;
  level: number | null;
  generated_at: string | null;
}

interface TalentEntry {
  id: string;
  status: "open" | "closed" | "pending_approval";
  position: string;
  closes_at: string | null;
  club: { id: string; name: string } | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function isExpired(entry: TalentEntry): boolean {
  if (!entry.closes_at) return false;
  return new Date(entry.closes_at) < new Date(new Date().toDateString());
}

function gateProps(msg: string): { icon: string; title: string } {
  if (msg.includes("pending") || msg.includes("waiting")) return { icon: "⏳", title: "Poster locked" };
  if (msg.includes("closed"))                              return { icon: "📋", title: "This posting has closed" };
  return { icon: "🚫", title: "Not available" };
}

// ── Shared screens ────────────────────────────────────────────────────────────

function HeaderBar({ entry }: { entry: TalentEntry | null }) {
  return (
    <div style={{ textAlign: "center", marginBottom: 24 }}>
      <div style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "1.2px", textTransform: "uppercase" }}>
        GRS SPORT TIMES
      </div>
      <div style={{ color: "#fff", fontSize: 16, fontWeight: 700, marginTop: 4 }}>
        Seeking Players Poster
      </div>
      {entry && (
        <div style={{ color: "#777", fontSize: 12, marginTop: 4 }}>
          {entry.position}{entry.club ? ` · ${entry.club.name}` : ""}
        </div>
      )}
    </div>
  );
}

function RoleErrorScreen({ role }: { role: string }) {
  return (
    <PageShell>
      <HeaderBar entry={null} />
      <div style={{ textAlign: "center", padding: "32px 0" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🚫</div>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
          This page is for coaches
        </div>
        <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
          You&apos;re signed in as a {role}.{" "}
          <Link href={`/${role}`} style={{ color: "#c8962a", textDecoration: "underline" }}>
            Go to your hub
          </Link>
          .
        </div>
      </div>
    </PageShell>
  );
}

function GateScreen({ icon, title, body, entry }: { icon: string; title: string; body: string; entry: TalentEntry | null }) {
  return (
    <PageShell>
      <HeaderBar entry={entry} />
      <div style={{ textAlign: "center", padding: "32px 0" }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>{icon}</div>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>{title}</div>
        <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>{body}</div>
        <Link
          href="/coach/recruitment"
          style={{ display: "inline-block", marginTop: 20, color: "#c8962a", fontSize: 13, textDecoration: "underline" }}
        >
          Back to Talent Board →
        </Link>
      </div>
    </PageShell>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TalentPosterPage() {
  const { id } = useParams<{ id: string }>();

  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const router      = useRouter();

  const [loading,       setLoading]       = useState(true);
  const [entry,         setEntry]         = useState<TalentEntry | null>(null);
  const [hasPoster,     setHasPoster]     = useState(false);
  const [poster,        setPoster]        = useState<TalentPosterData | null>(null);

  // 422 / 403 messages from POST
  const [gateMsg, setGateMsg] = useState<string | null>(null);

  // Facebook opt-in checkbox — DEFAULT FALSE (unticked per spec)
  const [featureOnGrs, setFeatureOnGrs] = useState(false);

  const [generating,    setGenerating]    = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [featSending, setFeatSending] = useState(false);
  const [featSent,    setFeatSent]    = useState(false);
  const [featError,   setFeatError]   = useState<string | null>(null);

  const [updating,    setUpdating]    = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);

  // ── Auth guard ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) router.replace("/login");
  }, [hasHydrated, user, router]);

  // ── Load entry + poster in parallel ──────────────────────────────────────
  useEffect(() => {
    if (!hasHydrated || !token || token === "dev-token" || !id) { setLoading(false); return; }
    loadAll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, token, id]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [entryRes, posterRes] = await Promise.all([
        fetch(`${API}/arena/talent-wanted/${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API}/arena/talent-wanted/${id}/poster`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (entryRes.ok) {
        const ej = await entryRes.json() as { posting?: TalentEntry } & TalentEntry;
        const e = ej?.posting ?? ej;
        if (e?.id) setEntry(e as TalentEntry);
      }

      if (posterRes.ok) {
        const pj = await posterRes.json() as { data?: TalentPosterData } & TalentPosterData;
        const p: TalentPosterData = pj?.data ?? pj;
        if (p?.poster_id) {
          setHasPoster(true);
          setPoster(p);
        }
      } else if (posterRes.status === 403) {
        setGateMsg("You don't have permission to view this poster.");
      }
    } catch {}
    setLoading(false);
  };

  async function postPoster(body: Record<string, unknown>): Promise<TalentPosterData | "gate" | null> {
    const res = await fetch(`${API}/arena/talent-wanted/${id}/poster`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (res.status === 422 || res.status === 403) {
      const err = await res.json().catch(() => ({})) as { message?: string };
      setGateMsg(err?.message ?? "This poster is not available right now.");
      return "gate";
    }
    if (res.ok) {
      const data = await res.json() as { data?: TalentPosterData } & TalentPosterData;
      return (data?.data ?? data) as TalentPosterData;
    }
    return null;
  }

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const result = await postPoster({ feature_on_grs_page: featureOnGrs });
      if (result && result !== "gate") {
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

  const handleVerified = async () => {
    setGenerating(true);
    try {
      const result = await postPoster({ feature_on_grs_page: featureOnGrs });
      if (result && result !== "gate") {
        setHasPoster(true);
        setPoster(result);
      }
    } catch {}
    setGenerating(false);
  };

  /**
   * "Send to GRS for the Facebook page"
   * Disabled until featureOnGrs is ticked. Always sends feature_on_grs_page: true.
   * Note: requires level >= 1 on the backend for the queue entry to be inserted.
   * If the coach is not yet verified the POST succeeds but nothing is enqueued — no error shown.
   */
  const handleSendToGrs = async () => {
    setFeatSending(true);
    setFeatSent(false);
    setFeatError(null);
    try {
      const result = await postPoster({ feature_on_grs_page: true });
      if (result && result !== "gate") {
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

  /** "Update poster" — sends current featureOnGrs state. */
  const handleUpdate = async () => {
    setUpdating(true);
    setUpdateError(null);
    setFeatSent(false);
    try {
      const result = await postPoster({ feature_on_grs_page: featureOnGrs });
      if (result && result !== "gate") {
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
        await navigator.share({ files: [file], title: "GRS SPORT TIMES poster", text: poster.caption ?? "" });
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

  // ── Render ────────────────────────────────────────────────────────────────

  if (!hasHydrated) return null;

  if (user && user.role !== "coach") return <RoleErrorScreen role={user.role} />;

  if (loading) {
    return (
      <PageShell>
        <HeaderBar entry={null} />
        <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
          <Loader2 size={28} color="#c8962a" className="animate-spin" />
        </div>
      </PageShell>
    );
  }

  // 422 / 403 from POST
  if (gateMsg) {
    const gp = gateProps(gateMsg);
    return <GateScreen icon={gp.icon} title={gp.title} body={gateMsg} entry={entry} />;
  }

  // Entry-level gates (before any POST — from loaded entry data)
  if (entry) {
    if (entry.status === "pending_approval") {
      return (
        <GateScreen
          icon="⏳"
          title="Poster locked"
          body="Your Talent Wanted post is waiting for GRS approval. The poster unlocks once the post goes live."
          entry={entry}
        />
      );
    }
    if (entry.status === "closed" || isExpired(entry)) {
      return (
        <GateScreen
          icon="📋"
          title="This posting has closed"
          body="The poster is no longer available as the posting is closed."
          entry={entry}
        />
      );
    }
  }

  // Poster was generated while open but entry has since closed/expired:
  // is_shareable = true but poster_url withheld by backend (confirmed in controller).
  if (hasPoster && poster && poster.is_shareable && !poster.poster_url) {
    return (
      <GateScreen
        icon="📋"
        title="This posting has closed"
        body="The poster is no longer shareable as the posting is closed. If you re-open the posting, the poster becomes available again."
        entry={entry}
      />
    );
  }

  // No poster yet — generate screen
  if (!hasPoster || !poster) {
    return (
      <PageShell>
        <HeaderBar entry={entry} />
        <div style={{ background: "#151515", borderRadius: 14, padding: "18px 16px", marginBottom: 16 }}>
          <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
            Seeking Players Poster
          </div>
          <div style={{ color: "#777", fontSize: 13, lineHeight: 1.6 }}>
            Your poster will be built from this Talent Wanted post. It takes a few seconds.
          </div>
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
            {generating ? <><Loader2 size={16} className="animate-spin" /> Generating…</> : "Generate poster"}
          </ActionBtn>
        </div>
      </PageShell>
    );
  }

  // WA verification needed
  if (!poster.is_shareable) {
    return (
      <PageShell>
        <HeaderBar entry={entry} />
        <WaVerifyPanel token={token ?? ""} onVerified={handleVerified} />
        {generating && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16, color: "#c8962a", fontSize: 13 }}>
            <RefreshCw size={15} className="animate-spin" /> Generating your poster…
          </div>
        )}
      </PageShell>
    );
  }

  // Poster screen (is_shareable = true, no fee gate for talent posters)
  return (
    <PageShell>
      <HeaderBar entry={entry} />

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

      {/* Facebook section */}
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

      {/* Update */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <ActionBtn onClick={handleUpdate} disabled={updating} variant="ghost">
          {updating
            ? <><RefreshCw size={15} className="animate-spin" /> Updating…</>
            : "Update poster"}
        </ActionBtn>
        <InlineError msg={updateError} />
      </div>
    </PageShell>
  );
}
