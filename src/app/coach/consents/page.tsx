"use client";
// src/app/coach/consents/page.tsx
// Coach Consent Hub — track guardian consent for under-18 squad members.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, CheckCircle2, AlertCircle, Clock, FileText,
  Users, Copy, Check, ChevronDown, X, Upload, Loader2,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
const APP = process.env.NEXT_PUBLIC_APP_URL ?? "https://grassrootssports.live";

// ── Types ─────────────────────────────────────────────────────────────────────

type AgeBracket = "guardian_only" | "player_and_guardian" | "self";
type EffectiveStatus =
  | "missing" | "sent" | "consented"
  | "paper_pending" | "paper_approved"
  | "withdrawn" | "declined" | "self";

interface ConsentMember {
  squad_member_id:  string;
  name:             string;
  first_name:       string;
  photo_url:        string | null;
  age_bracket:      AgeBracket;
  dob:              string | null;
  guardian_phone:   string | null;
  effective_status: EffectiveStatus;
  consent_detail:   { profile: boolean; sponsorship: boolean; media: boolean; facebook: boolean };
  filed_at:         string | null;
  withdraw_token:   string | null;
}

interface ConsentData {
  data:               ConsentMember[];
  consent_url:        string | null;
  consent_expires_at: string | null;
}

// ── Status helpers ────────────────────────────────────────────────────────────

const STATUS: Record<EffectiveStatus, { label: string; bg: string; text: string }> = {
  missing:       { label: "Missing",           bg: "#fee2e2", text: "#b91c1c" },
  sent:          { label: "Sent",              bg: "#fef3c7", text: "#b45309" },
  consented:     { label: "Consented",         bg: "#dcfce7", text: "#15803d" },
  paper_pending: { label: "Paper – admin check", bg: "#ede9fe", text: "#6d28d9" },
  paper_approved:{ label: "Consented (paper)", bg: "#dcfce7", text: "#15803d" },
  withdrawn:     { label: "Withdrawn",         bg: "#f3f4f6", text: "#6b7280" },
  declined:      { label: "Declined",          bg: "#fee2e2", text: "#b91c1c" },
  self:          { label: "Self-consent",      bg: "#f3f4f6", text: "#6b7280" },
};

function ini(name: string) {
  return name.split(/\s+/).map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase() || "?";
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CoachConsentsPage() {
  const router      = useRouter();
  const token       = useAuthStore((s) => s.token);
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [data,       setData]       = useState<ConsentData | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState<string | null>(null);
  const [missingOnly, setMissingOnly] = useState(false);
  const [copied,     setCopied]     = useState(false);
  const [toast,      setToast]      = useState<{ msg: string; ok: boolean } | null>(null);

  // In-person modal state
  const [inPersonMember, setInPersonMember] = useState<ConsentMember | null>(null);
  const [ipStep,    setIpStep]    = useState<"phone" | "code" | "choices" | "done">("phone");
  const [ipPhone,   setIpPhone]   = useState("");
  const [ipSending, setIpSending] = useState(false);
  const [ipCode,    setIpCode]    = useState("");
  const [ipVerifying, setIpVerifying] = useState(false);
  const [ipName,    setIpName]    = useState("");
  const [ipRel,     setIpRel]     = useState("");
  const [ipProfile, setIpProfile] = useState(false);
  const [ipSponsorship, setIpSponsorship] = useState(false);
  const [ipMedia,   setIpMedia]   = useState(false);
  const [ipWithdrawUrl, setIpWithdrawUrl] = useState<string | null>(null);
  const [ipError,   setIpError]   = useState<string | null>(null);
  const [ipFallback, setIpFallback] = useState(false);

  // Paper upload state
  const [paperMember,  setPaperMember]  = useState<ConsentMember | null>(null);
  const [paperFile,    setPaperFile]    = useState<File | null>(null);
  const [paperUploading, setPaperUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Auth guard
  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || (user.role !== "coach" && user.role !== "admin")) {
      router.push("/login");
    }
  }, [hasHydrated, user, router]);

  useEffect(() => {
    if (!token) return;
    load();
  }, [token]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/coach/consents`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      setData(await res.json());
    } catch {
      setError("Could not load consent data. Please refresh.");
    } finally {
      setLoading(false);
    }
  }

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  }

  // ── Build wa.me link for a member ──────────────────────────────────────────

  function waLink(m: ConsentMember): string {
    if (!data?.consent_url) return "https://wa.me/";
    const coachName = user?.name ?? "Your coach";
    const club = "";  // profile doesn't surface club here; keep generic
    const msg = `Hi, I'm ${coachName}${club ? ` from ${club}` : ""}. I'd like ${m.first_name}'s guardian to give consent on Grassroots Sports. Please tap this link: ${data.consent_url}`;
    if (m.guardian_phone) {
      const digits = m.guardian_phone.replace(/[^0-9]/g, "");
      return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  // ── Team message for "Send to all missing" ─────────────────────────────────

  const missingCount = data?.data.filter(
    (m) => m.effective_status === "missing" || m.effective_status === "sent"
  ).length ?? 0;

  const teamMsg = data?.consent_url
    ? `Hi parents,\n\nPlease give consent for your child to have a profile on Grassroots Sports by tapping this link:\n${data.consent_url}\n\nIt only takes 2 minutes. Thank you!\n— ${user?.name ?? "Coach"}`
    : "";

  async function copyTeamMsg() {
    if (!teamMsg) return;
    await navigator.clipboard.writeText(teamMsg);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // ── In-person flow ─────────────────────────────────────────────────────────

  function openInPerson(m: ConsentMember) {
    setInPersonMember(m);
    setIpStep("phone");
    setIpPhone(m.guardian_phone ?? "");
    setIpCode("");
    setIpName("");
    setIpRel("");
    setIpProfile(false);
    setIpSponsorship(false);
    setIpMedia(false);
    setIpError(null);
    setIpFallback(false);
    setIpWithdrawUrl(null);
  }

  async function sendInPersonCode() {
    if (!inPersonMember || !ipPhone.trim()) return;
    setIpSending(true);
    setIpError(null);
    setIpFallback(false);
    try {
      const res = await fetch(`${API}/coach/consent/in-person-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ squad_member_id: inPersonMember.squad_member_id, guardian_phone: ipPhone.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setIpError(json.message ?? "Failed to send code.");
        if (json.fallback) setIpFallback(true);
        return;
      }
      setIpStep("code");
    } catch {
      setIpError("Network error. Please try again.");
    } finally {
      setIpSending(false);
    }
  }

  async function verifyInPersonCode() {
    if (!inPersonMember || !ipCode.trim()) return;
    setIpVerifying(true);
    setIpError(null);
    try {
      const res = await fetch(`${API}/coach/consent/in-person-verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          squad_member_id:      inPersonMember.squad_member_id,
          guardian_phone:       ipPhone.trim(),
          code:                 ipCode.trim(),
          guardian_name:        ipName.trim(),
          guardian_relationship: ipRel,
          consent_profile:      ipProfile,
          consent_sponsorship:  ipSponsorship,
          consent_media:        ipMedia,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setIpError(json.message ?? "Verification failed.");
        return;
      }
      setIpWithdrawUrl(json.withdraw_url ?? null);
      setIpStep("done");
      load(); // refresh the list
    } catch {
      setIpError("Network error. Please try again.");
    } finally {
      setIpVerifying(false);
    }
  }

  // ── Paper upload ───────────────────────────────────────────────────────────

  async function uploadPaper() {
    if (!paperMember || !paperFile) return;
    setPaperUploading(true);
    try {
      const form = new FormData();
      form.append("squad_member_id", paperMember.squad_member_id);
      form.append("photo", paperFile);
      const res = await fetch(`${API}/coach/consent/paper`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Upload failed.");
      showToast("Form uploaded. Admin will review it shortly.");
      setPaperMember(null);
      setPaperFile(null);
      load();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Upload failed.", false);
    } finally {
      setPaperUploading(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!hasHydrated || (hasHydrated && !user)) return null;

  const GRS_GREEN = "#1a5c2a";
  const BG        = "#f4f2ee";

  const members = data?.data ?? [];
  const shown   = missingOnly
    ? members.filter((m) => m.effective_status === "missing" || m.effective_status === "declined")
    : members;

  return (
    <div style={{ minHeight: "100vh", backgroundColor: BG }}>

      {/* Header */}
      <header style={{ backgroundColor: "#fff", borderBottom: "1px solid #e5e5e5", position: "sticky", top: 0, zIndex: 40 }}>
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, height: 56 }}>
            <Link href="/coach" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 34, height: 34, borderRadius: 10, backgroundColor: "#f3f4f6", color: "#374151", textDecoration: "none" }}>
              <ArrowLeft size={16} />
            </Link>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: "#111" }}>Guardian Consents</div>
              <div style={{ fontSize: 11, color: "#6b7280" }}>Under-18 players only</div>
            </div>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 720, margin: "0 auto", padding: "16px 16px 56px" }}>

        {/* Loading */}
        {loading && (
          <div style={{ textAlign: "center", padding: "48px 0", color: "#9ca3af", fontSize: 13 }}>
            Loading consent data…
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 12, padding: "12px 16px", color: "#b91c1c", fontSize: 13, marginBottom: 16 }}>
            {error}
          </div>
        )}

        {!loading && !error && data && (
          <>
            {/* Team link card */}
            {data.consent_url && (
              <div style={{ background: "#fff", borderRadius: 16, border: "1px solid #e5e7eb", padding: "14px 16px", marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  Team Consent Link
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 0, background: "#f9fafb", borderRadius: 8, border: "1px solid #e5e7eb", padding: "7px 10px", fontSize: 12, color: "#374151", fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {data.consent_url}
                  </div>
                  <button
                    onClick={() => { navigator.clipboard.writeText(data.consent_url!); showToast("Link copied!"); }}
                    style={{ padding: "7px 12px", borderRadius: 8, border: "none", background: GRS_GREEN, color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
              </div>
            )}

            {/* Filters + bulk action */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <button
                onClick={() => setMissingOnly((v) => !v)}
                style={{ padding: "6px 12px", borderRadius: 8, border: `1px solid ${missingOnly ? GRS_GREEN : "#d1d5db"}`, background: missingOnly ? "#dcfce7" : "#fff", color: missingOnly ? GRS_GREEN : "#374151", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                {missingOnly ? "✓ Missing only" : "All players"}
              </button>

              {missingCount > 0 && data.consent_url && (
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={copyTeamMsg}
                    style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? "Copied!" : `Send to all missing (${missingCount})`}
                  </button>
                </div>
              )}
            </div>

            {/* Player list */}
            {shown.length === 0 ? (
              <div style={{ textAlign: "center", padding: "32px 0", color: "#9ca3af", fontSize: 13 }}>
                {missingOnly ? "No missing consents — all done!" : "No squad members found."}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {shown.map((m) => (
                  <MemberRow
                    key={m.squad_member_id}
                    m={m}
                    consentUrl={data.consent_url}
                    waHref={waLink(m)}
                    onInPerson={() => openInPerson(m)}
                    onPaper={() => { setPaperMember(m); setPaperFile(null); }}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* In-person modal */}
      {inPersonMember && (
        <InPersonModal
          member={inPersonMember}
          step={ipStep}
          phone={ipPhone} onPhone={setIpPhone}
          sending={ipSending} onSend={sendInPersonCode}
          code={ipCode} onCode={setIpCode}
          verifying={ipVerifying}
          name={ipName} onName={setIpName}
          rel={ipRel} onRel={setIpRel}
          profile={ipProfile} onProfile={setIpProfile}
          sponsorship={ipSponsorship} onSponsorship={setIpSponsorship}
          media={ipMedia} onMedia={setIpMedia}
          onVerify={verifyInPersonCode}
          withdrawUrl={ipWithdrawUrl}
          error={ipError}
          onClose={() => setInPersonMember(null)}
          fallback={ipFallback}
          consentUrl={data?.consent_url ?? null}
          onUsePaperForm={() => { setInPersonMember(null); if (inPersonMember) { setPaperMember(inPersonMember); setPaperFile(null); } }}
        />
      )}

      {/* Paper upload modal */}
      {paperMember && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 24, maxWidth: 400, width: "100%" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Upload paper form</div>
              <button onClick={() => setPaperMember(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af" }}><X size={18} /></button>
            </div>
            <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
              For <strong>{paperMember.name}</strong>. Take a clear photo of the signed paper form and upload it. An admin will review it.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              <a
                href={`/coach/consents/paper-form?player=${paperMember.squad_member_id}&name=${encodeURIComponent(paperMember.name)}`}
                target="_blank"
                rel="noreferrer"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: GRS_GREEN, textDecoration: "none" }}
              >
                <FileText size={13} /> Download printable form first →
              </a>
              {/* Send form link to parent’s WhatsApp so they can view it before printing */}
              <a
                href={(() => {
                  const formUrl = `${APP}/coach/consents/paper-form?name=${encodeURIComponent(paperMember.name)}`;
                  const msg = `Hi, please open and print this consent form for ${paperMember.name}: ${formUrl}`;
                  if (paperMember.guardian_phone) {
                    const digits = paperMember.guardian_phone.replace(/[^0-9]/g, "");
                    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
                  }
                  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
                })()}
                target="_blank"
                rel="noreferrer"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "#25D366", textDecoration: "none" }}
              >
                📱 Send form to parent&apos;s WhatsApp
              </a>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              style={{ display: "none" }}
              onChange={(e) => setPaperFile(e.target.files?.[0] ?? null)}
            />
            <button
              onClick={() => fileRef.current?.click()}
              style={{ width: "100%", padding: "10px 0", borderRadius: 10, border: "2px dashed #d1d5db", background: "#f9fafb", fontSize: 13, color: "#6b7280", cursor: "pointer", marginBottom: 12 }}
            >
              {paperFile ? `✓ ${paperFile.name}` : "Tap to choose photo or PDF"}
            </button>
            <button
              onClick={uploadPaper}
              disabled={!paperFile || paperUploading}
              style={{ width: "100%", padding: "12px 0", borderRadius: 10, border: "none", background: paperFile && !paperUploading ? GRS_GREEN : "#e5e7eb", color: paperFile && !paperUploading ? "#fff" : "#9ca3af", fontWeight: 700, fontSize: 14, cursor: paperFile && !paperUploading ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
            >
              {paperUploading ? <><Loader2 size={14} className="animate-spin" /> Uploading…</> : <><Upload size={14} /> Upload form</>}
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: "fixed", bottom: 28, left: "50%", transform: "translateX(-50%)", background: toast.ok ? GRS_GREEN : "#7f1d1d", color: toast.ok ? "#c0dd97" : "#fca5a5", fontSize: 13, fontWeight: 500, borderRadius: 10, padding: "10px 20px", whiteSpace: "nowrap", zIndex: 999 }}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ── Member row ────────────────────────────────────────────────────────────────

function MemberRow({
  m, consentUrl, waHref, onInPerson, onPaper,
}: {
  m: ConsentMember;
  consentUrl: string | null;
  waHref: string;
  onInPerson: () => void;
  onPaper: () => void;
}) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const st = STATUS[m.effective_status];
  const ab = ini(m.name);
  const isSelf     = m.effective_status === "self";
  const isConsented = m.effective_status === "consented" || m.effective_status === "paper_approved";

  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "12px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {/* Avatar */}
        <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#1a5c2a", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 13, flexShrink: 0, overflow: "hidden" }}>
          {m.photo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={m.photo_url} alt={ab} style={{ width: 40, height: 40, objectFit: "cover", objectPosition: "top" }} />
            : ab}
        </div>

        {/* Name + age */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 13, color: "#111", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.name}</div>
          <div style={{ fontSize: 11, color: "#9ca3af" }}>
            {m.age_bracket === "guardian_only"        && "Guardian only"}
            {m.age_bracket === "player_and_guardian"  && "Player + guardian"}
            {m.age_bracket === "self"                 && "18+ — self-consent"}
          </div>
        </div>

        {/* Status pill + filed date */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, flexShrink: 0 }}>
          <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 999, background: st.bg, color: st.text, whiteSpace: "nowrap" }}>
            {st.label}
          </span>
          {m.filed_at && (m.effective_status === "paper_pending" || m.effective_status === "paper_approved") && (
            <span style={{ fontSize: 10, color: "#9ca3af" }}>
              Filed {new Date(m.filed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </span>
          )}
        </div>

        {/* Actions toggle */}
        {!isSelf && !isConsented && (
          <button
            onClick={() => setActionsOpen((v) => !v)}
            style={{ padding: "5px 8px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#374151", flexShrink: 0 }}
          >
            Actions <ChevronDown size={12} />
          </button>
        )}

        {/* Withdraw link when consented */}
        {isConsented && m.withdraw_token && (
          <a
            href={`${APP}/consent/withdraw/${m.withdraw_token}`}
            target="_blank"
            rel="noreferrer"
            style={{ fontSize: 11, color: "#9ca3af", textDecoration: "none", whiteSpace: "nowrap", flexShrink: 0 }}
          >
            Withdraw
          </a>
        )}
      </div>

      {/* Action buttons */}
      {actionsOpen && !isSelf && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #f3f4f6", display: "flex", flexWrap: "wrap", gap: 6 }}>
          {/* A: Send on WhatsApp */}
          {consentUrl && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "7px 12px", borderRadius: 8, background: "#25D366", color: "#fff", fontSize: 12, fontWeight: 700, textDecoration: "none" }}
            >
              <span style={{ fontSize: 14 }}>📱</span> Send on WhatsApp
            </a>
          )}

          {/* C: Parent is here */}
          <button
            onClick={onInPerson}
            style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer" }}
          >
            Parent is here
          </button>

          {/* D: Paper form */}
          <button
            onClick={onPaper}
            style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", fontSize: 12, fontWeight: 600, color: "#374151", cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}
          >
            <FileText size={12} /> Paper form
          </button>
        </div>
      )}
    </div>
  );
}

// ── In-person modal ───────────────────────────────────────────────────────────

function InPersonModal({
  member, step,
  phone, onPhone, sending, onSend,
  code, onCode, verifying,
  name, onName, rel, onRel,
  profile, onProfile, sponsorship, onSponsorship, media, onMedia,
  onVerify, withdrawUrl, error, onClose,
  fallback, consentUrl, onUsePaperForm,
}: {
  member:         ConsentMember;
  step:           "phone" | "code" | "choices" | "done";
  phone:          string;
  onPhone:        (v: string) => void;
  sending:        boolean;
  onSend:         () => void;
  code:           string;
  onCode:         (v: string) => void;
  verifying:      boolean;
  name:           string;
  onName:         (v: string) => void;
  rel:            string;
  onRel:          (v: string) => void;
  profile:        boolean;
  onProfile:      (v: boolean) => void;
  sponsorship:    boolean;
  onSponsorship:  (v: boolean) => void;
  media:          boolean;
  onMedia:        (v: boolean) => void;
  onVerify:       () => void;
  withdrawUrl:    string | null;
  error:          string | null;
  onClose:        () => void;
  fallback:       boolean;
  consentUrl:     string | null;
  onUsePaperForm: () => void;
}) {
  const GRS_GREEN = "#1a5c2a";

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: "0 0 0 0" }}>
      <div style={{ background: "#fff", borderRadius: "16px 16px 0 0", padding: "24px 20px 32px", maxWidth: 480, width: "100%", maxHeight: "90vh", overflowY: "auto" }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Parent is here — {member.first_name}</div>
            <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>4-digit code, expires in 10 min</div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af" }}><X size={20} /></button>
        </div>

        {error && (
          <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "#b91c1c", marginBottom: 14 }}>
            {error}
          </div>
        )}

        {fallback && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {consentUrl && (
              <a
                href={consentUrl}
                target="_blank"
                rel="noreferrer"
                style={{ display: "block", textAlign: "center", padding: "12px 0", borderRadius: 12, background: "#25D366", color: "#fff", fontWeight: 700, fontSize: 14, textDecoration: "none" }}
              >
                Open WhatsApp consent link
              </a>
            )}
            <button
              onClick={onUsePaperForm}
              style={{ width: "100%", padding: "12px 0", borderRadius: 12, border: "1px solid #d1d5db", background: "#fff", color: "#374151", fontWeight: 600, fontSize: 14, cursor: "pointer" }}
            >
              Use paper form instead
            </button>
          </div>
        )}

        {/* Step: phone */}
        {!fallback && step === "phone" && (
          <>
            <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
              Parent&apos;s WhatsApp number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => onPhone(e.target.value)}
              placeholder="+263 77…"
              style={{ width: "100%", border: "1px solid #d1d5db", borderRadius: 10, padding: "10px 12px", fontSize: 14, outline: "none", boxSizing: "border-box", marginBottom: 16 }}
            />
            <button
              onClick={onSend}
              disabled={!phone.trim() || sending}
              style={{ width: "100%", padding: "13px 0", borderRadius: 12, border: "none", background: phone.trim() && !sending ? GRS_GREEN : "#e5e7eb", color: phone.trim() && !sending ? "#fff" : "#9ca3af", fontWeight: 700, fontSize: 14, cursor: phone.trim() && !sending ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
            >
              {sending ? <><Loader2 size={14} className="animate-spin" /> Sending…</> : "Send code →"}
            </button>
          </>
        )}

        {/* Step: code + choices */}
        {!fallback && step === "code" && (
          <>
            <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
              A 4-digit code was sent to the parent&apos;s WhatsApp. Ask them to show you the code, then enter it below. While waiting, have the parent confirm their details.
            </p>

            <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Parent name</label>
            <input type="text" value={name} onChange={(e) => onName(e.target.value)} placeholder="Mary Moyo" style={{ width: "100%", border: "1px solid #d1d5db", borderRadius: 10, padding: "10px 12px", fontSize: 14, outline: "none", boxSizing: "border-box", marginBottom: 12 }} />

            <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Relationship</label>
            <select value={rel} onChange={(e) => onRel(e.target.value)} style={{ width: "100%", border: "1px solid #d1d5db", borderRadius: 10, padding: "10px 12px", fontSize: 14, outline: "none", boxSizing: "border-box", marginBottom: 16 }}>
              <option value="">Select…</option>
              <option value="parent">Parent</option>
              <option value="guardian">Legal guardian</option>
              <option value="grandparent">Grandparent</option>
              <option value="other">Other carer</option>
            </select>

            <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 10 }}>Parent ticks consents (all optional):</div>
            {[
              { label: `GRS profile for ${member.first_name}`, val: profile, set: onProfile },
              { label: `Sponsorship case for ${member.first_name}`, val: sponsorship, set: onSponsorship },
              { label: `Photos & videos on GRS social media`, val: media, set: onMedia },
            ].map(({ label, val, set }) => (
              <label key={label} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10, cursor: "pointer" }}>
                <input type="checkbox" checked={val} onChange={(e) => set(e.target.checked)} style={{ marginTop: 2, accentColor: GRS_GREEN }} />
                <span style={{ fontSize: 13, color: "#374151", lineHeight: 1.4 }}>{label}</span>
              </label>
            ))}

            <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6, marginTop: 8 }}>4-digit code from parent&apos;s phone</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={code}
              onChange={(e) => onCode(e.target.value.replace(/\D/g, ""))}
              placeholder="0000"
              style={{ width: "100%", border: "2px solid #d1d5db", borderRadius: 10, padding: "14px 12px", fontSize: 24, fontWeight: 700, letterSpacing: "0.5em", textAlign: "center", outline: "none", boxSizing: "border-box", marginBottom: 16 }}
            />

            <button
              onClick={onVerify}
              disabled={code.length !== 4 || !name.trim() || !rel || verifying}
              style={{ width: "100%", padding: "13px 0", borderRadius: 12, border: "none", background: code.length === 4 && name.trim() && rel && !verifying ? GRS_GREEN : "#e5e7eb", color: code.length === 4 && name.trim() && rel && !verifying ? "#fff" : "#9ca3af", fontWeight: 700, fontSize: 14, cursor: code.length === 4 && name.trim() && rel && !verifying ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
            >
              {verifying ? <><Loader2 size={14} className="animate-spin" /> Verifying…</> : "Record consent →"}
            </button>
          </>
        )}

        {/* Step: done */}
        {!fallback && step === "done" && (
          <div style={{ textAlign: "center", padding: "16px 0" }}>
            <CheckCircle2 size={48} color="#16a34a" style={{ margin: "0 auto 12px" }} />
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>Consent recorded!</div>
            <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
              The parent can withdraw anytime using this link. Send it to them or note it down.
            </p>
            {withdrawUrl && (
              <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 10, padding: "10px 14px", fontSize: 12, fontFamily: "monospace", wordBreak: "break-all", marginBottom: 16, color: "#374151" }}>
                {withdrawUrl}
              </div>
            )}
            <button
              onClick={onClose}
              style={{ padding: "12px 32px", borderRadius: 12, border: "none", background: GRS_GREEN, color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
