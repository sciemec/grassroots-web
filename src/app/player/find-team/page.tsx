"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";

const API = process.env.NEXT_PUBLIC_API_URL;

function safeArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

// ── Types ──────────────────────────────────────────────────────────────────────

type LfcAgeTier = "under16" | "16_17" | "adult";
type JoinRequestStatus = "pending" | "approved" | "declined" | "withdrawn";
type Tab = "trials" | "clubs" | "requests";

interface JoinRequest {
  id: string;
  club_id: string;
  club_name?: string;
  note: string | null;
  status: JoinRequestStatus;
  responded_at: string | null;
  created_at: string;
}

interface TalentPosting {
  id: string;
  title: string;
  sport: string;
  position: string;
  province: string;
  age_min?: number;
  age_max?: number;
  tier: string;
  description: string;
  status: "open" | "closed";
  poster_name: string;
  application_count: number;
  has_applied: boolean;
  poster_verified: boolean;
  created_at: string;
}

interface Club {
  id: string;
  name: string;
  sport: string;
  province: string;
  district?: string;
  tier: string;
  member_count: number;
  is_member: boolean;
  join_request_status?: JoinRequestStatus | null;
  description?: string;
  open_for_trials: boolean;
  has_coach: boolean;
  coach_verified: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────────

const SPORTS = [
  "Football", "Rugby", "Netball", "Basketball",
  "Cricket", "Athletics", "Swimming", "Tennis", "Volleyball", "Hockey",
];
const PROVINCES = [
  "Harare", "Bulawayo", "Manicaland", "Mashonaland Central",
  "Mashonaland East", "Mashonaland West", "Masvingo",
  "Matabeleland North", "Matabeleland South", "Midlands",
];

const STATUS_CFG: Record<JoinRequestStatus, { label: string; bg: string; color: string; border: string; desc: string }> = {
  pending:   { label: "Pending",   bg: "#1e2a1a", color: "#86efac", border: "#2d4a2a", desc: "Waiting for the coach to respond." },
  approved:  { label: "Approved",  bg: "#1a3a28", color: "#4ade80", border: "#2d6a42", desc: "You are now a member of this club!" },
  declined:  { label: "Declined",  bg: "#2a1a1a", color: "#f87171", border: "#4a2a2a", desc: "Your request was not accepted. You can re-apply." },
  withdrawn: { label: "Withdrawn", bg: "#1e1e1e", color: "#777",    border: "#2a2a2a", desc: "You withdrew this request." },
};

function timeAgo(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function timeAgoFull(iso: string) {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ── Trial card ─────────────────────────────────────────────────────────────────

function TrialCard({ posting, token }: { posting: TalentPosting; token: string }) {
  const [applied, setApplied] = useState(posting.has_applied);
  const [applying, setApplying] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState("");

  const apply = async () => {
    setApplying(true);
    try {
      const res = await fetch(`${API}/arena/talent-wanted/${posting.id}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: note }),
      });
      if (res.ok || res.status === 409) { setApplied(true); setShowNote(false); }
    } catch {}
    setApplying(false);
  };

  const age = [posting.age_min, posting.age_max].filter(Boolean).join("–");

  return (
    <div style={{ background: "#151515", borderRadius: 14, padding: "14px 16px", marginBottom: 10, border: "1px solid #2a2a2a" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: "#fff", fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 }}>{posting.title}</div>
          <div style={{ color: "#777", fontSize: 11.5, marginTop: 4, display: "flex", flexWrap: "wrap", gap: "4px 8px" }}>
            <span style={{ textTransform: "capitalize" }}>{posting.sport}</span>
            <span>·</span><span>{posting.position}</span>
            {age && <><span>·</span><span>Age {age}</span></>}
            <span>·</span><span>{posting.province}</span>
          </div>
        </div>
        <div style={{ color: "#555", fontSize: 11, flexShrink: 0 }}>{timeAgo(posting.created_at)}</div>
      </div>
      <div style={{ marginTop: 8 }}>
        <span style={{ background: "#1e3a28", color: "#6db88a", fontSize: 10.5, fontWeight: 600, padding: "2px 8px", borderRadius: 20, textTransform: "capitalize" }}>
          {posting.tier || "Grassroots"}
        </span>
        {posting.application_count > 0 && (
          <span style={{ color: "#555", fontSize: 11, marginLeft: 8 }}>{posting.application_count} applied</span>
        )}
      </div>
      {posting.description && (
        <div style={{ color: "#aaa", fontSize: 12, marginTop: 8, lineHeight: 1.5 }}>
          {posting.description.length > 120 ? posting.description.slice(0, 120) + "…" : posting.description}
        </div>
      )}
      <div style={{ color: "#555", fontSize: 11, marginTop: 8 }}>Posted by {posting.poster_name}</div>
      {posting.poster_verified === false ? (
        <div style={{ marginTop: 10, background: "#151515", border: "1px solid #2a2a2a", borderRadius: 8, padding: "9px 12px", color: "#777", fontSize: 12, lineHeight: 1.5 }}>
          Applications open once the coach is GRS verified.
        </div>
      ) : applied ? (
        <div style={{ marginTop: 10, background: "#1e3a28", color: "#4ade80", fontSize: 12, fontWeight: 700, borderRadius: 8, padding: "7px 14px", textAlign: "center" }}>
          Applied
        </div>
      ) : showNote ? (
        <div style={{ marginTop: 10 }}>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Short note (optional)…" rows={2}
            style={{ width: "100%", background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, color: "#fff", fontSize: 12, padding: "8px 10px", resize: "none", boxSizing: "border-box" }} />
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button onClick={apply} disabled={applying}
              style={{ flex: 1, background: "#c8962a", color: "#fff", fontSize: 12, fontWeight: 700, border: "none", borderRadius: 8, padding: "8px", cursor: applying ? "not-allowed" : "pointer", opacity: applying ? 0.6 : 1 }}>
              {applying ? "Sending…" : "Send Application"}
            </button>
            <button onClick={() => setShowNote(false)}
              style={{ background: "#2a2a2a", color: "#aaa", fontSize: 12, border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowNote(true)}
          style={{ marginTop: 10, width: "100%", background: "#c8962a", color: "#fff", fontSize: 12, fontWeight: 700, border: "none", borderRadius: 8, padding: "8px", cursor: "pointer" }}>
          Apply for this position
        </button>
      )}
    </div>
  );
}

// ── Club card ──────────────────────────────────────────────────────────────────

type JoinState = "none" | "pending" | "approved" | "declined" | "withdrawn";

function initialJoinState(club: Club): JoinState {
  if (club.is_member) return "approved";
  if (club.join_request_status === "pending")   return "pending";
  if (club.join_request_status === "approved")  return "approved";
  if (club.join_request_status === "declined")  return "declined";
  if (club.join_request_status === "withdrawn") return "withdrawn";
  return "none";
}

function ClubCard({ club, token }: { club: Club; token: string }) {
  const [joinState, setJoinState] = useState<JoinState>(initialJoinState(club));
  const [joining,   setJoining]   = useState(false);
  const [showNote,  setShowNote]  = useState(false);
  const [note,      setNote]      = useState("");
  const [joinError, setJoinError] = useState<{ message: string; code: string } | null>(null);

  const initials = club.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  const sendRequest = async () => {
    setJoining(true);
    setJoinError(null);
    try {
      const res = await fetch(`${API}/arena/clubs/${club.id}/join-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ note: note.trim() || undefined }),
      });
      if (res.ok || res.status === 409) {
        setJoinState("pending"); setShowNote(false);
      } else if (res.status === 422) {
        const json = await res.json();
        setJoinError({ message: json.message ?? "Request not allowed.", code: json.code ?? "" });
        setShowNote(false);
      }
    } catch {}
    setJoining(false);
  };

  return (
    <div style={{ background: "#151515", borderRadius: 14, padding: "14px 16px", marginBottom: 10, border: "1px solid #2a2a2a" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: "#1a3a28", display: "flex", alignItems: "center", justifyContent: "center", color: "#6db88a", fontSize: 14, fontWeight: 700, flexShrink: 0, marginTop: 2 }}>
          {initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ color: "#fff", fontSize: 13.5, fontWeight: 600 }}>{club.name}</span>
            {club.has_coach && club.open_for_trials && (
              <span style={{ background: "#1e3a28", color: "#4ade80", fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 10 }}>Trials open</span>
            )}
          </div>
          {!club.has_coach ? (
            <span style={{ background: "rgba(245,158,11,0.15)", color: "#f59e0b", fontSize: 10.5, fontWeight: 600, padding: "1px 7px", borderRadius: 10, display: "inline-block", marginTop: 2 }}>No coach on GRS yet</span>
          ) : !club.coach_verified ? (
            <div style={{ color: "#888", fontSize: 11, marginTop: 2 }}>Coach on GRS</div>
          ) : (
            <div style={{ color: "#6db88a", fontSize: 11, marginTop: 2 }}>GRS verified coach</div>
          )}
          <div style={{ color: "#777", fontSize: 11.5, marginTop: 3, display: "flex", gap: "4px 8px", flexWrap: "wrap" }}>
            <span style={{ textTransform: "capitalize" }}>{club.sport}</span>
            <span>·</span><span>{club.district ? `${club.district}, ${club.province}` : club.province}</span>
            {club.tier && <><span>·</span><span style={{ textTransform: "capitalize" }}>{club.tier}</span></>}
            {club.has_coach && <><span>·</span><span>{club.member_count} members</span></>}
          </div>
        </div>
        <div style={{ flexShrink: 0 }}>
          {joinState === "approved" ? (
            <span style={{ background: "#1e3a28", color: "#4ade80", fontSize: 11.5, fontWeight: 700, borderRadius: 8, padding: "7px 12px", display: "inline-block" }}>Joined</span>
          ) : joinState === "pending" ? (
            <span style={{ background: "#1e2a3a", color: "#60a5fa", fontSize: 11.5, fontWeight: 700, borderRadius: 8, padding: "7px 12px", display: "inline-block" }}>Requested</span>
          ) : club.coach_verified && showNote ? (
            <div style={{ width: 180 }}>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Short note (optional)…" rows={2}
                style={{ width: "100%", background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, color: "#fff", fontSize: 11.5, padding: "6px 8px", resize: "none", boxSizing: "border-box" }} />
              <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                <button onClick={sendRequest} disabled={joining}
                  style={{ flex: 1, background: "#1a5c2a", color: "#fff", fontSize: 11, fontWeight: 700, border: "none", borderRadius: 7, padding: "5px 0", cursor: joining ? "not-allowed" : "pointer", opacity: joining ? 0.6 : 1 }}>
                  {joining ? "…" : "Send"}
                </button>
                <button onClick={() => setShowNote(false)}
                  style={{ background: "#2a2a2a", color: "#aaa", fontSize: 11, border: "none", borderRadius: 7, padding: "5px 10px", cursor: "pointer" }}>
                  Cancel
                </button>
              </div>
            </div>
          ) : club.coach_verified ? (
            <button onClick={() => setShowNote(true)}
              style={{ background: joinState === "declined" ? "#2a1a1a" : "#1a5c2a", color: joinState === "declined" ? "#f87171" : "#fff", fontSize: 11.5, fontWeight: 700, border: "none", borderRadius: 8, padding: "7px 12px", cursor: "pointer" }}>
              {joinState === "declined" ? "Re-apply" : "Join"}
            </button>
          ) : null}
        </div>
      </div>
      {joinError && (
        <div style={{ marginTop: 10, background: "#2a1a1a", border: "1px solid #4a2a2a", borderRadius: 8, padding: "9px 12px", fontSize: 12, color: "#f87171", lineHeight: 1.5 }}>
          {joinError.message}
          {joinError.code === "IDENTITY_REQUIRED" && (
            <> <Link href="/player/verification" style={{ color: "#fbbf24", fontWeight: 600, textDecoration: "underline" }}>Verify identity →</Link></>
          )}
        </div>
      )}
    </div>
  );
}

// ── Request card ───────────────────────────────────────────────────────────────

function RequestCard({ req, onWithdraw, acting = false }: { req: JoinRequest; onWithdraw?: () => void; acting?: boolean }) {
  const cfg = STATUS_CFG[req.status];
  return (
    <div style={{ background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <div style={{ display: "flex", gap: 10, flex: 1, minWidth: 0 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: "#1a3a28", display: "flex", alignItems: "center", justifyContent: "center", color: "#6db88a", fontSize: 11, fontWeight: 700 }}>
            {(req.club_name ?? "?").slice(0, 2).toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>{req.club_name ?? "Unknown Club"}</div>
            <div style={{ color: "#666", fontSize: 11, marginTop: 2 }}>Submitted {timeAgoFull(req.created_at)}</div>
          </div>
        </div>
        <span style={{ flexShrink: 0, background: "#0e0e0e", color: cfg.color, fontSize: 10.5, fontWeight: 700, padding: "3px 8px", borderRadius: 20, border: `1px solid ${cfg.border}` }}>
          {cfg.label}
        </span>
      </div>
      <div style={{ color: "#777", fontSize: 11.5, marginTop: 8 }}>{cfg.desc}</div>
      {req.note && (
        <div style={{ marginTop: 8, background: "#151515", borderRadius: 8, padding: "8px 10px", fontSize: 11.5, color: "#aaa" }}>
          &ldquo;{req.note}&rdquo;
        </div>
      )}
      {req.responded_at && (
        <div style={{ color: "#555", fontSize: 11, marginTop: 6 }}>Responded {timeAgoFull(req.responded_at)}</div>
      )}
      <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center" }}>
        {req.status === "pending" && onWithdraw && (
          <button onClick={onWithdraw} disabled={acting}
            style={{ background: "#2a1a1a", color: "#f87171", border: "1px solid #4a2a2a", borderRadius: 8, fontSize: 11.5, fontWeight: 600, padding: "5px 12px", cursor: acting ? "not-allowed" : "pointer", opacity: acting ? 0.5 : 1 }}>
            Withdraw
          </button>
        )}
        {req.status === "approved" && (
          <Link href={`/arena/clubs/${req.club_id}`}
            style={{ background: "#1a5c2a", color: "#fff", borderRadius: 8, fontSize: 11.5, fontWeight: 600, padding: "5px 12px", textDecoration: "none" }}>
            View Club
          </Link>
        )}
      </div>
    </div>
  );
}

// ── LFC consent modal text by tier ────────────────────────────────────────────

function lfcModalText(tier: LfcAgeTier): string {
  if (tier === "under16") {
    return "Your first name, position, age group and province will be visible to ID-verified coaches on GRS. No Facebook post is made for players under 16. Enquiries go to your guardian or registered coach — not to you directly.";
  }
  if (tier === "16_17") {
    return "Your first name, position, age group and province will be visible to ID-verified coaches on GRS. A Facebook post is only published after a GRS admin reviews and approves it — nothing happens automatically. Enquiries go to your registered coach — not to you directly.";
  }
  return "Your first name, position, age group and province will be visible to ID-verified coaches on GRS. A GRS admin reviews and approves a Facebook post before it goes live. Enquiries go to your guardian or registered coach — not to you directly.";
}

function scoutToggleText(ageGroup: string): string {
  const isMinor = ageGroup === "under_13" || ageGroup === "13_17";
  if (isMinor) {
    return "Coaches and scouts will see your first name, position, age group and province only. They contact you through GRS.";
  }
  return "Coaches and scouts can find your profile in searches. They contact you through GRS.";
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function FindTeamPage() {
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  // Section A — talent searches
  const [available,    setAvailable]    = useState(false);
  const [savingAvail,  setSavingAvail]  = useState(false);
  const [ageGroup,     setAgeGroup]     = useState("");

  // Section A — tabs
  const [tab,        setTab]        = useState<Tab>("clubs");
  const [sport,      setSport]      = useState("");
  const [province,         setProvince]         = useState("");
  const [profileProvince,  setProfileProvince]  = useState("");
  const [provinceAutoFilled, setProvinceAutoFilled] = useState(false);
  const [postings,   setPostings]   = useState<TalentPosting[]>([]);
  const [clubs,      setClubs]      = useState<Club[]>([]);
  const [requests,   setRequests]   = useState<JoinRequest[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [actionId,   setActionId]   = useState<string | null>(null);
  const [withdrawId, setWithdrawId] = useState<string | null>(null);
  const [error,      setError]      = useState("");

  // Section B — Looking For Club
  // lfc_age_tier comes from the server — the page never computes age itself.
  const [lfcAgeTier,    setLfcAgeTier]    = useState<LfcAgeTier>("under16");
  const [lfcOn,         setLfcOn]         = useState(false);
  const [lfcLoading,    setLfcLoading]    = useState(false);
  const [lfcError,      setLfcError]      = useState("");
  const [showLfcModal,  setShowLfcModal]  = useState(false);
  const [lfcIdentityRequired, setLfcIdentityRequired] = useState(false);

  // Load profile once on mount
  useEffect(() => {
    if (!hasHydrated || !token) return;
    api.get("/profile").then((res) => {
      setAvailable(!!res.data.profile?.open_for_scouting);
      setAgeGroup(res.data.age_group ?? "");
      // Server decides age tier — browser only displays it
      setLfcAgeTier((res.data.lfc_age_tier as LfcAgeTier) ?? "under16");
      setLfcOn(!!(res.data.open_to_club ?? res.data.looking_for_club));
      const p = res.data.province ?? "";
      if (p && PROVINCES.includes(p)) {
        setProvince(p);
        setProfileProvince(p);
        setProvinceAutoFilled(true);
      }
    }).catch(() => {});
  }, [hasHydrated, token]);


  // ── Tab data fetching ──────────────────────────────────────────────────────

  const fetchTrials = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: "open" });
      if (sport)    params.set("sport",    sport);
      if (province) params.set("province", province);
      const res  = await fetch(`${API}/arena/talent-wanted?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      const json = res.ok ? await res.json() : {};
      setPostings(safeArray<TalentPosting>(json.data ?? json));
    } catch { setPostings([]); }
    setLoading(false);
  }, [token, sport, province]);

  const fetchClubs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (sport)    params.set("sport",    sport);
      if (province) params.set("province", province);
      const res  = await fetch(`${API}/arena/clubs?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      const json = res.ok ? await res.json() : {};
      setClubs(safeArray<Club>(json.data ?? json));
    } catch { setClubs([]); }
    setLoading(false);
  }, [token, sport, province]);

  const fetchRequests = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res  = await fetch(`${API}/player/join-requests`, { headers: { Authorization: `Bearer ${token}` } });
      const json = res.ok ? await res.json() : {};
      setRequests(safeArray<JoinRequest>(json.data ?? json));
    } catch { setRequests([]); }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    if (!hasHydrated || !token) return;
    if (tab === "trials")   fetchTrials();
    else if (tab === "clubs") fetchClubs();
    else fetchRequests();
  }, [tab, hasHydrated, token, fetchTrials, fetchClubs, fetchRequests]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const toggleAvailable = async () => {
    setSavingAvail(true);
    const next = !available;
    try {
      await api.patch("/profile", { open_for_scouting: next });
      setAvailable(next);
    } catch {}
    setSavingAvail(false);
  };

  const handleWithdraw = async (id: string) => {
    if (!token) return;
    setActionId(id);
    try {
      const res = await fetch(`${API}/arena/clubs/join-requests/${id}/withdraw`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setRequests((prev) =>
          prev.map((r) => r.id === id ? { ...r, status: "withdrawn" as JoinRequestStatus, responded_at: new Date().toISOString() } : r)
        );
      }
    } catch {}
    setActionId(null);
    setWithdrawId(null);
  };

  const handleLfcToggle = () => {
    if (!lfcOn) {
      setLfcError("");
      setLfcIdentityRequired(false);
      setShowLfcModal(true);
    } else {
      setLfcLoading(true);
      api.post("/profile/looking-for-club", { on: false })
        .then(() => setLfcOn(false))
        .catch(() => setLfcError("Failed to disable. Please try again."))
        .finally(() => setLfcLoading(false));
    }
  };

  const confirmLfcOn = async () => {
    setLfcLoading(true);
    setLfcError("");
    try {
      await api.post("/profile/looking-for-club", { on: true, consent_ack: true });
      setLfcOn(true);
      setShowLfcModal(false);
    } catch (e: unknown) {
      const resp = (e as { response?: { data?: { message?: string; code?: string } } })?.response?.data;
      if (resp?.code === "IDENTITY_REQUIRED") {
        setLfcIdentityRequired(true);
        setShowLfcModal(false);
      } else {
        setLfcError(resp?.message ?? "Failed to enable. Please try again.");
      }
    } finally {
      setLfcLoading(false);
    }
  };

  // Section B (Looking For Club toggle) is hidden pending redesign.
  // All LFC state/logic is kept intact — set this to true to restore.
  const SHOW_LFC_SECTION = false;

  if (!hasHydrated) return null;

  const pending  = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved");
  const history  = requests.filter((r) => r.status !== "pending" && r.status !== "approved");

  const selectStyle: React.CSSProperties = {
    background: "#1e1e1e", border: "1px solid #333", color: "#fff",
    borderRadius: 8, padding: "7px 10px", fontSize: 12, flex: 1, minWidth: 0,
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0e0e0e", paddingBottom: 56 }}>

      {/* Header */}
      <div style={{ padding: "24px 16px 0", maxWidth: 480, margin: "0 auto" }}>
        <Link href="/player" style={{ color: "#777", fontSize: 13, textDecoration: "none" }}>
          ← Player Hub
        </Link>
        <div style={{ color: "#c8962a", fontSize: 11, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase", marginTop: 8 }}>
          Grassroots Sports
        </div>
        <div style={{ color: "#fff", fontSize: 18, fontWeight: 700, marginTop: 2 }}>Teams Near You</div>
        <div style={{ color: "#777", fontSize: 12, marginTop: 2 }}>
          Find clubs in your province. You can send a join request to teams with a GRS verified coach.
        </div>
      </div>

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px" }}>

        {/* ════════════════════════════════════════════════════════════
            SECTION A — Trials & Clubs
            Who posts here: coaches, via Arena talent board.
            Who sees the player: any coach/admin who browses postings.
            What they see: whatever you wrote in your application note.
            ════════════════════════════════════════════════════════════ */}

        {/* Tabs */}
        <div style={{ display: "flex", gap: 6, marginTop: 14, background: "#151515", borderRadius: 10, padding: 4 }}>
          {(["clubs", "trials", "requests"] as Tab[]).map((t) => {
            const labels: Record<Tab, string> = {
              clubs:    "Teams near you",
              trials:   "Open Trials",
              requests: `My Requests${pending.length > 0 ? ` (${pending.length})` : ""}`,
            };
            return (
              <button key={t} onClick={() => setTab(t)} style={{
                flex: 1, background: tab === t ? "#c8962a" : "transparent",
                color: tab === t ? "#fff" : "#777",
                border: "none", borderRadius: 7, padding: "8px 4px",
                fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
              }}>
                {labels[t]}
              </button>
            );
          })}
        </div>

        {/* Filters */}
        {tab !== "requests" && (
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <select value={sport} onChange={(e) => setSport(e.target.value)} style={selectStyle}>
              <option value="">All sports</option>
              {SPORTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {provinceAutoFilled && province ? (
              <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, background: "#1e1e1e", border: "1px solid #333", borderRadius: 8, padding: "7px 10px", fontSize: 12 }}>
                <span style={{ color: "#aaa", flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  Showing teams in {province}
                </span>
                <button onClick={() => { setProvince(""); setProfileProvince(""); setProvinceAutoFilled(false); }}
                  style={{ background: "none", border: "none", color: "#c8962a", fontSize: 11.5, fontWeight: 700, cursor: "pointer", padding: 0, flexShrink: 0 }}>
                  Change
                </button>
              </div>
            ) : (
              <select value={province} onChange={(e) => setProvince(e.target.value)} style={selectStyle}>
                <option value="">All provinces</option>
                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            )}
          </div>
        )}

        {error && (
          <div style={{ marginTop: 10, background: "#2a1a1a", border: "1px solid #4a2a2a", borderRadius: 10, padding: "10px 14px", color: "#f87171", fontSize: 12 }}>
            {error}
          </div>
        )}

        {/* Tab content */}
        <div style={{ marginTop: 14 }}>
          {loading && (
            <div style={{ textAlign: "center", color: "#555", fontSize: 13, padding: "40px 0" }}>Loading…</div>
          )}

          {!loading && tab === "trials" && (
            postings.length === 0 ? (
              <div style={{ textAlign: "center", color: "#555", fontSize: 13, padding: "48px 24px", background: "#151515", borderRadius: 14, border: "1px solid #2a2a2a" }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>⚽</div>
                <div style={{ color: "#aaa", fontWeight: 600 }}>No open trials right now</div>
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>Enable &ldquo;Include me in talent searches&rdquo; below so coaches can find you.</div>
              </div>
            ) : (
              postings.map((p) => <TrialCard key={p.id} posting={p} token={token ?? ""} />)
            )
          )}

          {!loading && tab === "clubs" && (
            clubs.length === 0 ? (
              <div style={{ textAlign: "center", color: "#555", fontSize: 13, padding: "48px 24px", background: "#151515", borderRadius: 14, border: "1px solid #2a2a2a" }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>🏟️</div>
                <div style={{ color: "#aaa", fontWeight: 600 }}>No clubs found</div>
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>Try a different sport or province filter.</div>
              </div>
            ) : (
              [...clubs].sort((a, b) => Number(b.has_coach) - Number(a.has_coach)).map((c) => <ClubCard key={c.id} club={c} token={token ?? ""} />)
            )
          )}

          {!loading && tab === "requests" && (
            requests.length === 0 ? (
              <div style={{ textAlign: "center", color: "#555", fontSize: 13, padding: "48px 24px", background: "#151515", borderRadius: 14, border: "1px solid #2a2a2a" }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>📋</div>
                <div style={{ color: "#aaa", fontWeight: 600 }}>No join requests yet</div>
                <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>Browse clubs above and tap &ldquo;Join&rdquo; to get started.</div>
              </div>
            ) : (
              <>
                {pending.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: "#666", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Awaiting Response · {pending.length}</div>
                    {pending.map((r) => (
                      <RequestCard key={r.id} req={r} onWithdraw={() => setWithdrawId(r.id)} acting={actionId === r.id} />
                    ))}
                  </div>
                )}
                {approved.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: "#666", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Active Memberships · {approved.length}</div>
                    {approved.map((r) => <RequestCard key={r.id} req={r} />)}
                  </div>
                )}
                {history.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: "#666", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>History · {history.length}</div>
                    {history.map((r) => <RequestCard key={r.id} req={r} />)}
                  </div>
                )}
              </>
            )
          )}
        </div>

        {/* Your visibility */}
        <div style={{ marginTop: 24, marginBottom: 6 }}>
          <span style={{ color: "#555", fontSize: 10.5, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase" }}>
            Your visibility
          </span>
        </div>
        <div style={{
          background: available ? "#0d1f35" : "#141414",
          border: `1px solid ${available ? "#1e3a5a" : "#2a2a2a"}`,
          borderRadius: 12, padding: "12px 14px",
          display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12,
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: available ? "#60a5fa" : "#aaa", fontSize: 13, fontWeight: 600 }}>
              Include me in talent searches
            </div>
            <div style={{ color: available ? "#93c5fd" : "#666", fontSize: 11.5, marginTop: 3, lineHeight: 1.5 }}>
              {scoutToggleText(ageGroup)}
            </div>
          </div>
          <button
            onClick={toggleAvailable}
            disabled={savingAvail}
            aria-label="Toggle talent search visibility"
            style={{
              flexShrink: 0, width: 44, height: 24, borderRadius: 12,
              background: available ? "#1a4a8a" : "#333",
              border: "none", cursor: savingAvail ? "default" : "pointer",
              position: "relative", transition: "background 0.2s",
              opacity: savingAvail ? 0.6 : 1,
            }}
          >
            <span style={{
              position: "absolute", top: 3,
              left: available ? 23 : 3,
              width: 18, height: 18, borderRadius: "50%",
              background: "#fff", transition: "left 0.2s",
            }} />
          </button>
        </div>

        {/* ════════════════════════════════════════════════════════════
            SECTION B — Signal Club Availability
            Who sees the player: only ID-verified coaches on GRS.
            What they see: first name, position, age group, province.
            Never: photo, surname, email, phone, profile link.
            Enquiries go to: guardian (if 16-17 with approved consent)
                             or registered coach — never to the player.
            ════════════════════════════════════════════════════════════ */}

        {SHOW_LFC_SECTION && (<>

        <div style={{ marginTop: 28, marginBottom: 6 }}>
          <span style={{ color: "#22c55e", fontSize: 10, fontWeight: 700, letterSpacing: "1.2px", textTransform: "uppercase" }}>
            Section B — Signal Club Availability
          </span>
        </div>

        {lfcIdentityRequired && (
          <div style={{
            background: "#fffbeb", border: "1px solid #f59e0b", borderRadius: 12,
            padding: "12px 14px", marginBottom: 10,
            display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8,
          }}>
            <span style={{ fontSize: 12.5, color: "#92400e", fontWeight: 600 }}>
              🔒 Identity verification required to enable Looking For Club.
            </span>
            <Link
              href="/player/verification?return=/player/find-team"
              style={{ fontSize: 12, fontWeight: 700, color: "#1a5c2a", textDecoration: "underline", whiteSpace: "nowrap" }}
            >
              Verify now →
            </Link>
          </div>
        )}

        <div style={{
          background: lfcOn ? "#0d2a1a" : "#141414",
          border: `1px solid ${lfcOn ? "#1a4a2a" : "#2a2a2a"}`,
          borderRadius: 14, padding: "14px 14px",
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: lfcOn ? "#4ade80" : "#aaa", fontSize: 13, fontWeight: 600 }}>
                Looking For Club
              </div>
              <div style={{ color: lfcOn ? "#6db88a" : "#666", fontSize: 11.5, marginTop: 3, lineHeight: 1.55 }}>
                {lfcAgeTier === "under16" ? (
                  <>Verified coaches see your first name, position, age group and province. <strong style={{ color: "#777" }}>No Facebook post.</strong> Enquiries go to your guardian or registered coach, not to you.</>
                ) : (
                  <>Verified coaches see your first name, position, age group and province. A Facebook post shows your first name only if you are 18 or over; for 16&ndash;17 it is anonymous and needs your parent&apos;s agreement. GRS approves every post. Enquiries go to your registered coach, not to you.</>
                )}
              </div>
            </div>
            <button
              onClick={handleLfcToggle}
              disabled={lfcLoading}
              aria-label="Toggle Looking For Club"
              style={{
                flexShrink: 0, width: 44, height: 24, borderRadius: 12,
                background: lfcOn ? "#1a5c2a" : "#333",
                border: "none", cursor: lfcLoading ? "default" : "pointer",
                position: "relative", transition: "background 0.2s",
                opacity: lfcLoading ? 0.6 : 1,
              }}
            >
              <span style={{
                position: "absolute", top: 3,
                left: lfcOn ? 23 : 3,
                width: 18, height: 18, borderRadius: "50%",
                background: "#fff", transition: "left 0.2s",
              }} />
            </button>
          </div>


          {lfcError && (
            <div style={{ marginTop: 10, color: "#f87171", fontSize: 12 }}>{lfcError}</div>
          )}
        </div>

        </>)}

      </div>

      {/* LFC consent modal */}
      {showLfcModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "flex-end", justifyContent: "center", background: "rgba(0,0,0,0.65)", padding: 16 }}>
          <div style={{ width: "100%", maxWidth: 480, background: "#151515", border: "1px solid #2a2a2a", borderRadius: 20, padding: "20px 20px 24px" }}>
            <div style={{ color: "#fff", fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
              Enable Looking For Club?
            </div>
            <p style={{ color: "#aaa", fontSize: 12.5, lineHeight: 1.6, marginBottom: 16 }}>
              {lfcModalText(lfcAgeTier)}
            </p>
            <ul style={{ color: "#777", fontSize: 12, lineHeight: 1.7, paddingLeft: 16, marginBottom: 16 }}>
              <li>You can disable this at any time.</li>
              {lfcAgeTier === "adult" && <li>One post per 30 days.</li>}
            </ul>
            {lfcError && <p style={{ color: "#f87171", fontSize: 12, marginBottom: 10 }}>{lfcError}</p>}
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={() => { setShowLfcModal(false); setLfcError(""); }}
                disabled={lfcLoading}
                style={{ flex: 1, padding: "11px", borderRadius: 12, background: "#1e1e1e", border: "1px solid #333", color: "#aaa", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Cancel
              </button>
              <button
                onClick={confirmLfcOn}
                disabled={lfcLoading}
                style={{ flex: 1, padding: "11px", borderRadius: 12, background: "#1a5c2a", border: "none", color: "#fff", fontSize: 13, fontWeight: 700, cursor: lfcLoading ? "not-allowed" : "pointer", opacity: lfcLoading ? 0.6 : 1 }}>
                {lfcLoading ? "Enabling…" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Withdraw confirm modal */}
      {withdrawId && (
        <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "flex-end", justifyContent: "center", background: "rgba(0,0,0,0.6)", padding: 16 }}>
          <div style={{ background: "#151515", border: "1px solid #2a2a2a", borderRadius: 20, width: "100%", maxWidth: 400, padding: "20px 20px 24px" }}>
            <div style={{ color: "#fff", fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Withdraw this request?</div>
            <div style={{ color: "#777", fontSize: 12.5, marginBottom: 20 }}>The club coach will no longer see your request. You can re-apply any time.</div>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => setWithdrawId(null)}
                style={{ flex: 1, padding: "10px", borderRadius: 10, background: "#1e1e1e", border: "1px solid #333", color: "#aaa", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Keep It
              </button>
              <button onClick={() => handleWithdraw(withdrawId)}
                style={{ flex: 1, padding: "10px", borderRadius: 10, background: "#7f1d1d", border: "none", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                Withdraw
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
