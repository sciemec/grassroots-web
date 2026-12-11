"use client";
// src/app/consent/withdraw/[withdrawToken]/page.tsx
// Public page — no auth. Parent uses the unique withdraw_token from their
// WhatsApp confirmation message to view and withdraw consent choices.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface ConsentInfo {
  player_name:          string;
  guardian_name:        string | null;
  consent_profile:      boolean;
  consent_sponsorship:  boolean;
  consent_media:        boolean;
  withdrawn_at:         string | null;
  method:               string;
}

export default function WithdrawPage() {
  const params        = useParams();
  const withdrawToken = (params?.withdrawToken ?? "") as string;

  const [info,       setInfo]       = useState<ConsentInfo | null>(null);
  const [loadError,  setLoadError]  = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done,       setDone]       = useState(false);

  useEffect(() => {
    if (!withdrawToken) return;
    fetch(`${API}/consent/withdraw/${withdrawToken}`)
      .then((r) => {
        if (!r.ok) throw new Error("invalid");
        return r.json();
      })
      .then(setInfo)
      .catch(() => setLoadError("This withdrawal link is not valid or has already been used."));
  }, [withdrawToken]);

  async function handleWithdraw() {
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/consent/withdraw/${withdrawToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.message ?? "Withdrawal failed.");
      }
      setDone(true);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Shell>
      {loadError && (
        <div style={{ textAlign: "center", padding: "16px 0" }}>
          <p style={{ fontSize: 32, marginBottom: 8 }}>⚠️</p>
          <p style={{ fontSize: 14, color: "#6b7280" }}>{loadError}</p>
        </div>
      )}

      {!loadError && !info && (
        <p style={{ textAlign: "center", fontSize: 13, color: "#9ca3af", padding: "24px 0" }}>Loading…</p>
      )}

      {info && !done && (
        <>
          {info.withdrawn_at ? (
            <div style={{ textAlign: "center", padding: "12px 0" }}>
              <p style={{ fontSize: 32, marginBottom: 8 }}>✅</p>
              <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Already withdrawn</p>
              <p style={{ fontSize: 13, color: "#6b7280" }}>
                Consent for <strong>{info.player_name}</strong> was withdrawn on{" "}
                {new Date(info.withdrawn_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.
              </p>
            </div>
          ) : (
            <>
              <h1 style={{ fontSize: 17, fontWeight: 700, color: "#111", marginBottom: 4 }}>
                Withdraw consent
              </h1>
              <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 20 }}>
                For <strong>{info.player_name}</strong>
                {info.guardian_name ? ` — submitted by ${info.guardian_name}` : ""}.
                Withdrawing removes all consents immediately.
              </p>

              {/* Current choices */}
              <div style={{ background: "#f9fafb", borderRadius: 10, padding: "12px 14px", marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                  Currently consented to
                </div>
                {[
                  { label: "GRS profile",                   val: info.consent_profile },
                  { label: "Sponsorship case",              val: info.consent_sponsorship },
                  { label: "Photos & videos on social media", val: info.consent_media },
                ].map(({ label, val }) => (
                  <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                    <span style={{ fontSize: 14 }}>{val ? "✅" : "☐"}</span>
                    <span style={{ fontSize: 13, color: val ? "#111" : "#9ca3af" }}>{label}</span>
                  </div>
                ))}
              </div>

              <div style={{ background: "#fef9ec", border: "1px solid #fcd34d", borderRadius: 10, padding: "10px 14px", marginBottom: 20, fontSize: 12, color: "#78350f" }}>
                Withdrawing consent will remove <strong>{info.player_name}</strong> from any pending social media posts
                and block new sponsorship cases. Changes take effect immediately.
              </div>

              <button
                onClick={handleWithdraw}
                disabled={submitting}
                style={{
                  width: "100%",
                  padding: "14px 0",
                  borderRadius: 12,
                  border: "none",
                  background: submitting ? "#e5e7eb" : "#dc2626",
                  color: submitting ? "#9ca3af" : "#fff",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: submitting ? "not-allowed" : "pointer",
                  marginBottom: 12,
                }}
              >
                {submitting ? "Withdrawing…" : "Withdraw all consent"}
              </button>

              <p style={{ fontSize: 11, color: "#9ca3af", textAlign: "center" }}>
                This action cannot be undone from this page. Contact your coach if you change your mind.
              </p>
            </>
          )}
        </>
      )}

      {done && (
        <div style={{ textAlign: "center", padding: "16px 0" }}>
          <p style={{ fontSize: 40, marginBottom: 12 }}>✅</p>
          <h1 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Consent withdrawn</h1>
          <p style={{ fontSize: 13, color: "#6b7280" }}>
            All consent for <strong>{info?.player_name}</strong> has been removed. Pending social media posts have been cancelled.
          </p>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "#f4f2ee", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "40px 16px 64px" }}>
      <div style={{ width: "100%", maxWidth: 400, background: "#fff", borderRadius: 20, boxShadow: "0 2px 12px rgba(0,0,0,0.08)", padding: 24 }}>
        {/* GRS mark */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 20 }}>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#1a5c2a", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ color: "#fff", fontSize: 11, fontWeight: 800 }}>G</span>
          </div>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Grassroots Sports
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}
