import type { Metadata } from "next";

const APP_URL = "https://grassrootssports.live";
const API     = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface SealResult {
  found: boolean;
  message?: string;
  title?: string;
  level?: "verified" | "vouched" | "unverified";
  verified_at?: string | null;
  status?: string;
  payee_display?: string | null;
  story_origin?: "owner_written" | "ai_assisted";
  // Part 3B
  registered_at?: string | null;
  roster_size?: number | null;
  beneficiary_type?: string | null;
  player_id?: string | null;
  player_profile_public?: boolean;
}

async function fetchSeal(code: string): Promise<SealResult> {
  try {
    const res = await fetch(`${API}/public/verify/${encodeURIComponent(code)}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return { found: false };
    return await res.json();
  } catch {
    return { found: false };
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const data = await fetchSeal(code);
  if (!data.found) {
    return { title: "Verification Not Found | GRS" };
  }
  return {
    title: `Verification: ${data.title} | GRS`,
    description: `GRS Seal verification for ${data.title}. Level: ${data.level}.`,
  };
}

export default async function VerifyCasePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const data = await fetchSeal(code);

  const LEVEL_CFG = {
    verified:   { label: "GRS Verified",  icon: "✅", bg: "#fefce8", border: "#fde68a", color: "#854d0e", badgeBg: "#d97706" },
    vouched:    { label: "Vouched",        icon: "✓",  bg: "#f0fdf4", border: "#bbf7d0", color: "#166534", badgeBg: "#16a34a" },
    unverified: { label: "Unverified",     icon: "○",  bg: "#f8fafc", border: "#e2e8f0", color: "#64748b", badgeBg: "#9ca3af" },
  };

  const cfg = data.found && data.level ? LEVEL_CFG[data.level] : null;

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f4f2ee",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Header */}
      <header
        style={{
          backgroundColor: "#1a5c2a",
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <div
          style={{
            width: 36, height: 36, borderRadius: "50%",
            backgroundColor: "#c8962a",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontWeight: 700, color: "#fff", fontSize: 16,
          }}
        >
          G
        </div>
        <span style={{ color: "#fff", fontWeight: 600, fontSize: 16 }}>
          GrassRoots Sports
        </span>
        <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, marginLeft: 4 }}>
          — Case Verification
        </span>
      </header>

      <main style={{ maxWidth: 560, margin: "0 auto", padding: "32px 16px 64px" }}>

        {/* ── NOT FOUND ─────────────────────────────────────────────────────── */}
        {!data.found && (
          <>
            <div
              style={{
                borderRadius: 12, padding: "20px 24px", marginBottom: 24,
                backgroundColor: "#fff7ed", border: "2px solid #fed7aa",
                display: "flex", alignItems: "flex-start", gap: 16,
              }}
            >
              <div style={{ fontSize: 28, flexShrink: 0 }}>⚠️</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16, color: "#9a3412", marginBottom: 4 }}>
                  Verification code not found
                </div>
                <div style={{ fontSize: 13, color: "#c2410c", lineHeight: 1.5 }}>
                  {data.message ??
                    "This code could not be matched to any active GRS case. It may be invalid, expired, or the case has been closed."}
                </div>
              </div>
            </div>

            <div
              style={{
                backgroundColor: "#fff", borderRadius: 12, padding: "16px 20px",
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13, color: "#1e293b", marginBottom: 8 }}>
                What to do
              </div>
              <ul style={{ margin: 0, padding: "0 0 0 20px", fontSize: 13, color: "#475569", lineHeight: 1.8 }}>
                <li>Check the code on the share card or message matches what you entered.</li>
                <li>If you scanned a QR code, make sure the full code was captured.</li>
                <li>
                  If you are unsure, go directly to{" "}
                  <a href={APP_URL} style={{ color: "#1a5c2a" }}>grassrootssports.live</a>{" "}
                  and find the case by name.
                </li>
              </ul>
            </div>
          </>
        )}

        {/* ── FOUND ─────────────────────────────────────────────────────────── */}
        {data.found && cfg && (
          <>
            {/* Level banner */}
            <div
              style={{
                borderRadius: 12, padding: "20px 24px", marginBottom: 24,
                backgroundColor: cfg.bg, border: `2px solid ${cfg.border}`,
                display: "flex", alignItems: "center", gap: 16,
              }}
            >
              <div
                style={{
                  width: 52, height: 52, borderRadius: "50%", flexShrink: 0,
                  backgroundColor: cfg.badgeBg,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 24, color: "#fff", fontWeight: 700,
                }}
              >
                {cfg.icon}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17, color: cfg.color, marginBottom: 2 }}>
                  {cfg.label}
                </div>
                <div style={{ fontSize: 13, color: cfg.color, opacity: 0.85, lineHeight: 1.4 }}>
                  {data.level === "verified" &&
                    "GrassRoots Sports has checked the case owner's identity and verified the payment account."}
                  {data.level === "vouched" &&
                    "A trusted coach or organisation has vouched for this case."}
                  {data.level === "unverified" &&
                    "This case has not yet been reviewed or vouched."}
                </div>
              </div>
            </div>

            {/* Case card */}
            <div
              style={{
                backgroundColor: "#fff", borderRadius: 16, overflow: "hidden",
                boxShadow: "0 1px 3px rgba(0,0,0,0.1), 0 4px 12px rgba(0,0,0,0.05)",
                marginBottom: 24,
              }}
            >
              {/* Card header */}
              <div
                style={{ background: "linear-gradient(135deg, #1a5c2a 0%, #2d7a42 100%)", padding: "20px 24px" }}
              >
                <div
                  style={{
                    fontSize: 11, fontWeight: 600, color: "#c8962a",
                    textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4,
                  }}
                >
                  GrassRoots Sports · Sponsorship Case
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: "#fff" }}>
                  {data.title}
                </div>
              </div>

              {/* Fields */}
              <div style={{ padding: "20px 24px" }}>
                <VField label="Seal code"      value={code} mono />
                <VField label="Case status"    value={data.status ?? "—"} />
                {data.verified_at && (
                  <VField
                    label="GRS verified on"
                    value={new Date(data.verified_at).toLocaleDateString("en-GB", {
                      day: "numeric", month: "long", year: "numeric",
                    })}
                  />
                )}
                {data.payee_display && (
                  <VField label="Payment account" value={data.payee_display} mono />
                )}
                <VField
                  label="Story written"
                  value={
                    data.story_origin === "ai_assisted"
                      ? "Polished with AI from the owner's own words"
                      : "Written by the case owner"
                  }
                />
                {/* Part 3B — registration */}
                {data.registered_at && data.beneficiary_type !== "team" && data.beneficiary_type !== "school" && data.beneficiary_type !== "academy" && (
                  <VField label="Registered on GRS" value={data.registered_at} />
                )}
                {data.roster_size != null && (
                  <VField
                    label="Club roster on GRS"
                    value={`${data.roster_size} player${data.roster_size !== 1 ? "s" : ""}`}
                  />
                )}
              </div>

              {/* Part 3B — profile link */}
              {data.player_id && (
                <div
                  style={{
                    padding: "12px 24px",
                    borderTop: "1px solid #f1f5f9",
                  }}
                >
                  {data.player_profile_public ? (
                    <a
                      href={`${APP_URL}/player/public/${data.player_id}`}
                      style={{
                        fontSize: 13, fontWeight: 600,
                        color: "#1a5c2a", textDecoration: "none",
                      }}
                    >
                      View player profile →
                    </a>
                  ) : (
                    <span style={{ fontSize: 13, color: "#94a3b8", fontStyle: "italic" }}>
                      Profile private. GRS has verified this player.
                    </span>
                  )}
                </div>
              )}

              {/* Footer stripe */}
              <div
                style={{
                  borderTop: "1px solid #f1f5f9", padding: "12px 24px",
                  backgroundColor: "#fafafa",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}
              >
                <span style={{ fontSize: 11, color: "#94a3b8" }}>
                  Verified at grassrootssports.live
                </span>
                <span
                  style={{
                    fontSize: 11, fontWeight: 600,
                    color: cfg.badgeBg, textTransform: "uppercase", letterSpacing: "0.05em",
                  }}
                >
                  ● {cfg.label}
                </span>
              </div>
            </div>

            {/* Fraud warning */}
            <div
              style={{
                backgroundColor: "#fff", borderRadius: 12, padding: "16px 20px",
                border: "1px solid #fecaca", marginBottom: 24,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13, color: "#991b1b", marginBottom: 8 }}>
                Important — protect yourself from fraud
              </div>
              <p style={{ fontSize: 13, color: "#475569", lineHeight: 1.6, margin: 0 }}>
                Only pay the account shown on this page.{" "}
                <strong>
                  If a WhatsApp message, card, or link gives you a different account number, it is not from GRS.
                </strong>{" "}
                GRS never asks for cash. Report suspicious messages to{" "}
                <a href="mailto:support@grassrootssports.live" style={{ color: "#1a5c2a" }}>
                  support@grassrootssports.live
                </a>.
              </p>
            </div>

            {/* Back to case */}
            <div style={{ textAlign: "center" }}>
              <a
                href={`${APP_URL}/sponsorships/${code.split("-")[0]}`}
                style={{
                  display: "inline-block",
                  backgroundColor: "#1a5c2a", color: "#fff",
                  fontWeight: 700, fontSize: 14,
                  padding: "10px 24px", borderRadius: 8, textDecoration: "none",
                }}
              >
                View full case →
              </a>
            </div>
          </>
        )}

        <p
          style={{
            textAlign: "center", fontSize: 11, color: "#94a3b8",
            marginTop: 32, lineHeight: 1.6,
          }}
        >
          This is an official GRS verification page. Seal code: {code}
        </p>
      </main>
    </div>
  );
}

function VField({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex", justifyContent: "space-between", alignItems: "flex-start",
        padding: "8px 0", borderBottom: "1px solid #f1f5f9", gap: 16,
      }}
    >
      <span style={{ fontSize: 12, color: "#94a3b8", flexShrink: 0 }}>{label}</span>
      <span
        style={{
          fontSize: 13, color: "#1e293b", fontWeight: 500,
          textAlign: "right",
          fontFamily: mono ? "monospace" : undefined,
        }}
      >
        {value}
      </span>
    </div>
  );
}
