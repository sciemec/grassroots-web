"use client";
// src/app/admin/consents/page.tsx
// Admin review queue for paper consent form submissions.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, XCircle, Loader2, FileText } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface Submission {
  id:           string;
  player_name:  string;
  coach_name:   string;
  club:         string;
  photo_url:    string | null;
  submitted_at: string;
  consent_version: number;
}

interface ApproveForm {
  consent_profile:       boolean;
  consent_sponsorship:   boolean;
  consent_media:         boolean;
  consent_facebook:      boolean;
  guardian_name:         string;
  guardian_relationship: string;
}

export default function AdminConsentsPage() {
  const router      = useRouter();
  const token       = useAuthStore((s) => s.token);
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [items,   setItems]   = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [toast,   setToast]   = useState<{ msg: string; ok: boolean } | null>(null);

  // Approve modal
  const [approving, setApproving] = useState<Submission | null>(null);
  const [form,  setForm]  = useState<ApproveForm>({ consent_profile: false, consent_sponsorship: false, consent_media: false, consent_facebook: false, guardian_name: "", guardian_relationship: "" });
  const [saving, setSaving] = useState(false);

  // Reject modal
  const [rejecting, setRejecting] = useState<Submission | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting2, setRejecting2] = useState(false);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || user.role !== "admin") { router.push("/login"); return; }
    load();
  }, [hasHydrated, user]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/admin/consents/paper`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      setItems(json.data ?? []);
    } catch {
      setError("Could not load submissions. Please refresh.");
    } finally {
      setLoading(false);
    }
  }

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  }

  async function submitApprove() {
    if (!approving) return;
    if (!form.guardian_name.trim() || !form.guardian_relationship) return;
    setSaving(true);
    try {
      const res = await fetch(`${API}/admin/consents/${approving.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(
          approving.consent_version >= 2
            ? form
            : { consent_profile: form.consent_profile, consent_sponsorship: form.consent_sponsorship, consent_media: form.consent_media, guardian_name: form.guardian_name, guardian_relationship: form.guardian_relationship }
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Approval failed.");
      showToast("Consent approved. Coach notified.");
      setApproving(null);
      load();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed.", false);
    } finally {
      setSaving(false);
    }
  }

  async function submitReject() {
    if (!rejecting) return;
    setRejecting2(true);
    try {
      const res = await fetch(`${API}/admin/consents/${rejecting.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ note: rejectNote.trim() || null }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.message ?? "Rejection failed.");
      }
      showToast("Submission rejected. Coach notified.");
      setRejecting(null);
      setRejectNote("");
      load();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Failed.", false);
    } finally {
      setRejecting2(false);
    }
  }

  if (!hasHydrated || !user) return null;

  return (
    <div style={{ minHeight: "100vh", background: "#f4f2ee" }}>

      {/* Header */}
      <header style={{ background: "#fff", borderBottom: "1px solid #e5e5e5", position: "sticky", top: 0, zIndex: 40 }}>
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, height: 56 }}>
            <Link href="/admin" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 34, height: 34, borderRadius: 10, background: "#f3f4f6", color: "#374151", textDecoration: "none" }}>
              <ArrowLeft size={16} />
            </Link>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: "#111" }}>Paper Consents</div>
              <div style={{ fontSize: 11, color: "#6b7280" }}>Signed paper forms awaiting review</div>
            </div>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 800, margin: "0 auto", padding: "16px 16px 56px" }}>

        {loading && <p style={{ textAlign: "center", color: "#9ca3af", fontSize: 13, padding: "32px 0" }}>Loading…</p>}
        {error && <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 10, padding: "12px 16px", color: "#b91c1c", fontSize: 13 }}>{error}</div>}

        {!loading && !error && items.length === 0 && (
          <div style={{ textAlign: "center", padding: "48px 0", color: "#9ca3af", fontSize: 13 }}>
            <FileText size={32} style={{ margin: "0 auto 10px", display: "block" }} />
            No pending paper forms.
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {items.map((s) => (
            <div key={s.id} style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e7eb", padding: "14px 16px" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>

                {/* Photo thumbnail */}
                {s.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={s.photo_url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.photo_url} alt="Paper form" style={{ width: 64, height: 80, objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb", cursor: "zoom-in" }} />
                  </a>
                ) : (
                  <div style={{ width: 64, height: 80, background: "#f3f4f6", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <FileText size={20} color="#9ca3af" />
                  </div>
                )}

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "#111" }}>{s.player_name}</div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                    Coach: {s.coach_name}{s.club ? ` · ${s.club}` : ""}
                  </div>
                  <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>
                    Submitted {new Date(s.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </div>

                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <button
                      onClick={() => { setApproving(s); setForm({ consent_profile: false, consent_sponsorship: false, consent_media: false, consent_facebook: false, guardian_name: "", guardian_relationship: "" }); }}
                      style={{ display: "flex", alignItems: "center", gap: 5, padding: "7px 14px", borderRadius: 8, border: "none", background: "#dcfce7", color: "#15803d", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                    >
                      <CheckCircle2 size={13} /> Approve
                    </button>
                    <button
                      onClick={() => { setRejecting(s); setRejectNote(""); }}
                      style={{ display: "flex", alignItems: "center", gap: 5, padding: "7px 14px", borderRadius: 8, border: "none", background: "#fee2e2", color: "#b91c1c", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                    >
                      <XCircle size={13} /> Reject
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Approve modal */}
      {approving && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 24, maxWidth: 460, width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Approve — {approving.player_name}</div>
            <p style={{ fontSize: 12, color: "#6b7280", marginBottom: 16 }}>
              Read the paper form and tick the choices the parent signed.
            </p>

            {[
              { key: "consent_profile" as const,     label: "GRS profile" },
              { key: "consent_sponsorship" as const, label: "Sponsorship case" },
              { key: "consent_media" as const,       label: "Photos and videos on the GRS website and app" },
            ].map(({ key, label }) => (
              <label key={key} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10, cursor: "pointer" }}>
                <input type="checkbox" checked={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))} style={{ marginTop: 2, accentColor: "#1a5c2a" }} />
                <span style={{ fontSize: 13 }}>{label}</span>
              </label>
            ))}
            {/* Facebook box — only shown for v2+ forms (the form actually had this box) */}
            {approving.consent_version >= 2 && (
              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={form.consent_facebook}
                  onChange={(e) => setForm((f) => ({ ...f, consent_facebook: e.target.checked }))}
                  style={{ marginTop: 2, accentColor: "#1a5c2a" }}
                />
                <span style={{ fontSize: 13 }}>
                  Photos and videos on the public GRS Facebook Page
                  <span style={{ display: "block", fontSize: 11, color: "#6b7280", marginTop: 3, fontStyle: "italic" }}>
                    Tick only if the signed form in the photo shows the Facebook Page box (box 4).
                  </span>
                </span>
              </label>
            )}

            <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6, marginTop: 8 }}>Guardian name (from form)</label>
            <input type="text" value={form.guardian_name} onChange={(e) => setForm((f) => ({ ...f, guardian_name: e.target.value }))} placeholder="Mary Moyo" style={{ width: "100%", border: "1px solid #d1d5db", borderRadius: 8, padding: "9px 12px", fontSize: 13, outline: "none", boxSizing: "border-box", marginBottom: 12 }} />

            <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Relationship (from form)</label>
            <select value={form.guardian_relationship} onChange={(e) => setForm((f) => ({ ...f, guardian_relationship: e.target.value }))} style={{ width: "100%", border: "1px solid #d1d5db", borderRadius: 8, padding: "9px 12px", fontSize: 13, outline: "none", boxSizing: "border-box", marginBottom: 20 }}>
              <option value="">Select…</option>
              <option value="parent">Parent</option>
              <option value="guardian">Legal guardian</option>
              <option value="grandparent">Grandparent</option>
              <option value="other">Other carer</option>
            </select>

            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setApproving(null)} style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Cancel</button>
              <button
                onClick={submitApprove}
                disabled={saving || !form.guardian_name.trim() || !form.guardian_relationship}
                style={{ flex: 2, padding: "11px 0", borderRadius: 10, border: "none", background: form.guardian_name.trim() && form.guardian_relationship && !saving ? "#1a5c2a" : "#e5e7eb", color: form.guardian_name.trim() && form.guardian_relationship && !saving ? "#fff" : "#9ca3af", fontWeight: 700, fontSize: 13, cursor: form.guardian_name.trim() && form.guardian_relationship && !saving ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
              >
                {saving ? <><Loader2 size={13} className="animate-spin" /> Saving…</> : "Confirm approval"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject modal */}
      {rejecting && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 24, maxWidth: 400, width: "100%" }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Reject — {rejecting.player_name}</div>
            <p style={{ fontSize: 12, color: "#6b7280", marginBottom: 12 }}>The coach will be asked to upload a clearer copy.</p>
            <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Reason (optional)</label>
            <textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="e.g. Photo too blurry, signature missing" rows={3} style={{ width: "100%", border: "1px solid #d1d5db", borderRadius: 8, padding: "9px 12px", fontSize: 13, outline: "none", resize: "none", boxSizing: "border-box", marginBottom: 16 }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setRejecting(null)} style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Cancel</button>
              <button
                onClick={submitReject}
                disabled={rejecting2}
                style={{ flex: 2, padding: "11px 0", borderRadius: 10, border: "none", background: rejecting2 ? "#e5e7eb" : "#dc2626", color: rejecting2 ? "#9ca3af" : "#fff", fontWeight: 700, fontSize: 13, cursor: rejecting2 ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
              >
                {rejecting2 ? <><Loader2 size={13} className="animate-spin" /> Rejecting…</> : "Confirm reject"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: "fixed", bottom: 28, left: "50%", transform: "translateX(-50%)", background: toast.ok ? "#1a5c2a" : "#7f1d1d", color: toast.ok ? "#c0dd97" : "#fca5a5", fontSize: 13, fontWeight: 500, borderRadius: 10, padding: "10px 20px", whiteSpace: "nowrap", zIndex: 999 }}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
