import { ImageResponse } from "next/og";
import QRCode from "qrcode";

// Node.js runtime — required for qrcode package
export const runtime = "nodejs";
export const revalidate = 3600; // 1 hour

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const APP_URL = "https://grassrootssports.live";
const API     = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

async function fetchCase(id: string) {
  try {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const url = UUID_RE.test(id)
      ? `${API}/sponsorships/${id}`
      : `${API}/sponsorships/by-code/${id}`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data ?? json;
  } catch {
    return null;
  }
}

type Level = "verified" | "vouched" | "unverified";

const BADGE: Record<Level, { label: string; color: string }> = {
  verified:   { label: "GRS Verified", color: "#d97706" },
  vouched:    { label: "Vouched",       color: "#16a34a" },
  unverified: { label: "Unverified",    color: "#9ca3af" },
};

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await fetchCase(id);

  // Fallback for missing / unpublished cases
  if (!c) {
    return new ImageResponse(
      (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            backgroundColor: "#1a5c2a",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ color: "#c8962a", fontSize: 48, fontWeight: 700 }}>GRS</div>
          <div style={{ color: "#fff", fontSize: 20, marginTop: 8 }}>GrassRoots Sports</div>
        </div>
      ),
      { width: 1200, height: 630 }
    );
  }

  const level: Level = (c.verification_level ?? "unverified") as Level;
  const badge = BADGE[level] ?? BADGE.unverified;
  const sealCode: string | null = c.seal_code ?? null;

  // Minor / team safety: same logic as generateMetadata in page.tsx
  const isTeamCase = ["team", "school", "academy"].includes(c.beneficiary_type ?? "");
  const coverSafe = c.is_minor === false && (!isTeamCase || c.team_no_child_tick === true);
  const coverUrl: string | null = coverSafe ? (c.cover_image_url ?? null) : null;

  // QR code — only for vouched / verified cases with a seal code
  let qrDataUrl: string | null = null;
  if (sealCode && level !== "unverified") {
    try {
      qrDataUrl = await QRCode.toDataURL(`${APP_URL}/verify-case/${sealCode}`, {
        width: 90,
        margin: 1,
        color: { dark: "#000000", light: "#ffffff" },
      });
    } catch {
      qrDataUrl = null;
    }
  }

  const FOOTER_H = 72; // px
  const BODY_H = 630 - FOOTER_H;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          backgroundColor: "#1a1a1a",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Cover image body */}
        <div
          style={{
            display: "flex",
            flex: 1,
            width: "100%",
            height: BODY_H,
            position: "relative",
            overflow: "hidden",
          }}
        >
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <div
              style={{
                display: "flex",
                width: "100%",
                height: "100%",
                background: "linear-gradient(135deg, #1a5c2a 0%, #2d7a42 100%)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  color: "#fff",
                }}
              >
                <div style={{ fontSize: 56, fontWeight: 700, color: "#c8962a" }}>GRS</div>
                <div style={{ fontSize: 22, marginTop: 8 }}>GrassRoots Sports</div>
              </div>
            </div>
          )}

          {/* Gradient overlay for text legibility */}
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: 160,
              background: "linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 100%)",
              display: "flex",
              alignItems: "flex-end",
              padding: "0 32px 24px",
            }}
          >
            <div
              style={{
                color: "#fff",
                fontSize: 32,
                fontWeight: 700,
                lineHeight: 1.2,
                maxWidth: 900,
                display: "flex",
              }}
            >
              {c.title}
            </div>
          </div>
        </div>

        {/* Footer strip */}
        <div
          style={{
            display: "flex",
            height: FOOTER_H,
            width: "100%",
            backgroundColor: level === "verified" ? "#854d0e" : level === "vouched" ? "#166534" : "#374151",
            alignItems: "center",
            padding: "0 28px",
            gap: 16,
            flexShrink: 0,
          }}
        >
          {/* Badge pill */}
          <div
            style={{
              display: "flex",
              backgroundColor: badge.color,
              borderRadius: 20,
              padding: "4px 14px",
              color: "#fff",
              fontWeight: 700,
              fontSize: 16,
              flexShrink: 0,
            }}
          >
            {level !== "unverified" ? "✓ " : "○ "}{badge.label}
          </div>

          {/* Seal code */}
          {sealCode && (
            <div
              style={{
                display: "flex",
                color: "rgba(255,255,255,0.8)",
                fontSize: 15,
                fontFamily: "monospace",
                flexShrink: 0,
              }}
            >
              {sealCode}
            </div>
          )}

          {/* Spacer */}
          <div style={{ flex: 1, display: "flex" }} />

          {/* QR code */}
          {qrDataUrl && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} alt="QR" style={{ width: 52, height: 52 }} />
            </div>
          )}

          {/* Verify URL */}
          {sealCode && level !== "unverified" && (
            <div
              style={{
                display: "flex",
                color: "rgba(255,255,255,0.65)",
                fontSize: 12,
                flexShrink: 0,
              }}
            >
              {APP_URL}/verify-case/{sealCode}
            </div>
          )}
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
