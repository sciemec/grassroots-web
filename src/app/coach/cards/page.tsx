// src/app/coach/cards/page.tsx
"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toPng } from "html-to-image";
import QRCode from "qrcode";
import { useAuthStore } from "@/lib/auth-store";
import { GRS_MARK_B64 } from "@/lib/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
const WEB = process.env.NEXT_PUBLIC_SITE_URL ?? "https://grassrootssports.live";

// ── Types ─────────────────────────────────────────────────────────────────────

type Template = "player" | "team" | "gift-card";

interface KitItem {
  id: string;
  name: string;
  category: string;
  price_usd: number;
}

interface KitLevel {
  id: string;
  name: string;
  audience: string;
  price_usd: number;
  items: string;
  sort: number;
}

/** Categories to show on a player card's item price list. */
const PLAYER_CATS = new Set(["footwear", "clothing", "equipment", "protection"]);
/** Categories to show on a team card's item price list. */
const TEAM_CATS   = new Set(["team", "clothing", "transport", "fees"]);

interface CardData {
  coach: {
    name: string;
    phone: string | null;
    is_verified: boolean;
    directory_approved_at: string | null;
  };
  player: {
    squad_member_id: string;
    name: string;
    first_name: string;
    position: string;
    photo_url: string | null;
    province: string | null;
    age_group: string | null;
    boot_size: string | null;
    consent_ok: boolean;
  } | null;
  case: {
    id: string;
    status: string;
    public_code: string;
    view_url: string;
  } | null;
  kit_levels: KitLevel[];
  catalogue: KitItem[];
}

interface SquadItem {
  id: string;
  name: string;
  position: string;
  photo_url: string | null;
}

// ── QR block ─────────────────────────────────────────────────────────────────

function QrBlock({ qrDataUrl, verified }: { qrDataUrl: string; verified: boolean }) {
  if (!verified || !qrDataUrl) {
    return (
      <div style={{
        width: 80, height: 80, flexShrink: 0,
        border: "1.5px dashed #9ca3af", borderRadius: 8,
        display: "flex", alignItems: "center", justifyContent: "center", padding: 4,
      }}>
        <span style={{ fontSize: 9, color: "#6b7280", textAlign: "center", lineHeight: 1.3 }}>
          Pending GRS verification
        </span>
      </div>
    );
  }
  return (
    <img src={qrDataUrl} alt="Scan to view case" style={{ width: 80, height: 80, borderRadius: 8, flexShrink: 0 }} />
  );
}

// ── PLAYER CARD ───────────────────────────────────────────────────────────────

const PlayerCard = forwardRef<HTMLDivElement, { data: CardData; qrDataUrl: string }>(
  ({ data, qrDataUrl }, ref) => {
    const p        = data.player!;
    const verified = data.coach.is_verified && !!data.coach.directory_approved_at;
    const levels   = data.kit_levels
      .filter((l) => l.audience === "player")
      .sort((a, b) => a.sort - b.sort);
    const items    = data.catalogue.filter((i) => PLAYER_CATS.has(i.category));

    return (
      <div ref={ref} style={{
        width: 480, fontFamily: "system-ui, -apple-system, sans-serif",
        backgroundColor: "#f4f2ee", borderRadius: 16, overflow: "hidden",
        boxShadow: "0 4px 24px rgba(0,0,0,0.12)",
      }}>
        {/* Header */}
        <div style={{ backgroundColor: "#1a5c2a", padding: "20px 24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={GRS_MARK_B64} alt="GRS" width={22} height={24} style={{ objectFit: "contain", flexShrink: 0 }} />
                <p style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", margin: 0 }}>
                  GrassRoots Sports
                </p>
              </div>
              <h2 style={{ color: "#ffffff", fontSize: 26, fontWeight: 900, margin: "4px 0 0", lineHeight: 1.1 }}>
                HELP {p.first_name.toUpperCase()}<br />PLAY
              </h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                <span style={{ color: "rgba(255,255,255,0.75)", fontSize: 12 }}>{p.position}</span>
                {p.age_group && <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 12 }}>· {p.age_group}</span>}
                {p.province  && <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 12 }}>· {p.province}</span>}
                {p.boot_size && <span style={{ color: "#c8962a", fontSize: 12, fontWeight: 600 }}>· Boot {p.boot_size}</span>}
              </div>
            </div>
            {p.photo_url ? (
              <img
                src={p.photo_url} alt={p.first_name}
                style={{ width: 80, height: 80, borderRadius: "50%", objectFit: "cover", border: "2.5px solid #c8962a", flexShrink: 0 }}
              />
            ) : (
              <div style={{
                width: 80, height: 80, borderRadius: "50%", flexShrink: 0,
                backgroundColor: "rgba(200,150,42,0.2)", border: "2.5px solid #c8962a",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <span style={{ fontSize: 28, fontWeight: 900, color: "#c8962a" }}>
                  {p.first_name.charAt(0).toUpperCase()}
                </span>
              </div>
            )}
          </div>
        </div>
        <div style={{ height: 3, backgroundColor: "#c8962a" }} />

        {/* Body */}
        <div style={{ padding: "16px 24px 20px" }}>
          {/* Kit levels */}
          <div style={{ backgroundColor: "#ffffff", borderRadius: 12, padding: "12px 16px", marginBottom: 14 }}>
            <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 10px" }}>
              Sponsorship levels
            </p>
            {levels.map((level, i) => (
              <div key={level.id} style={{
                display: "flex", alignItems: "flex-start", gap: 10,
                paddingBottom: i < levels.length - 1 ? 8 : 0,
                marginBottom: i < levels.length - 1 ? 8 : 0,
                borderBottom: i < levels.length - 1 ? "1px solid #f3f4f6" : "none",
              }}>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "#1a5c2a", margin: 0 }}>{level.name}</p>
                  <p style={{ fontSize: 10, color: "#6b7280", margin: "2px 0 0", lineHeight: 1.4 }}>{level.items}</p>
                </div>
                <span style={{
                  backgroundColor: "#1a5c2a", color: "#ffffff",
                  fontSize: 13, fontWeight: 800, borderRadius: 6,
                  padding: "2px 8px", whiteSpace: "nowrap", flexShrink: 0,
                }}>
                  ${level.price_usd}
                </span>
              </div>
            ))}
          </div>

          {/* Individual item price list */}
          {items.length > 0 && (
            <div style={{ backgroundColor: "#ffffff", borderRadius: 12, padding: "12px 16px", marginBottom: 14 }}>
              <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 8px" }}>
                Item prices
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 12px" }}>
                {items.map((item) => (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#374151", alignItems: "center" }}>
                    <span style={{ color: "#6b7280" }}>· {item.name}</span>
                    <span style={{ color: "#1a5c2a", fontWeight: 600, whiteSpace: "nowrap", marginLeft: 4 }}>${item.price_usd}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer */}
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <div>
              <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", margin: "0 0 2px" }}>Contact to sponsor</p>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#1a5c2a", margin: 0 }}>{data.coach.name}</p>
              {data.coach.phone && (
                <p style={{ fontSize: 11, color: "#6b7280", margin: "2px 0 0" }}>{data.coach.phone}</p>
              )}
            </div>
            <QrBlock qrDataUrl={qrDataUrl} verified={verified} />
          </div>

          <p style={{ fontSize: 9, color: "#9ca3af", textAlign: "center", margin: "12px 0 0" }}>
            grassrootssports.live · GRS never handles money — sponsors contact the coach directly
          </p>
        </div>
      </div>
    );
  }
);
PlayerCard.displayName = "PlayerCard";

// ── TEAM CARD ─────────────────────────────────────────────────────────────────

const TeamCard = forwardRef<HTMLDivElement, { data: CardData; qrDataUrl: string }>(
  ({ data, qrDataUrl }, ref) => {
    const verified = data.coach.is_verified && !!data.coach.directory_approved_at;
    const levels   = data.kit_levels
      .filter((l) => l.audience === "team")
      .sort((a, b) => a.sort - b.sort);
    const items    = data.catalogue.filter((i) => TEAM_CATS.has(i.category));

    return (
      <div ref={ref} style={{
        width: 480, fontFamily: "system-ui, -apple-system, sans-serif",
        backgroundColor: "#f4f2ee", borderRadius: 16, overflow: "hidden",
        boxShadow: "0 4px 24px rgba(0,0,0,0.12)",
      }}>
        <div style={{ backgroundColor: "#1a5c2a", padding: "20px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GRS_MARK_B64} alt="GRS" width={22} height={24} style={{ objectFit: "contain", flexShrink: 0 }} />
            <p style={{ color: "#c8962a", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", margin: 0 }}>
              GrassRoots Sports
            </p>
          </div>
          <h2 style={{ color: "#ffffff", fontSize: 26, fontWeight: 900, margin: 0, lineHeight: 1.1 }}>
            HELP KIT<br />OUR TEAM
          </h2>
          <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, margin: "8px 0 0" }}>
            Support grassroots football in Zimbabwe
          </p>
        </div>
        <div style={{ height: 3, backgroundColor: "#c8962a" }} />

        <div style={{ padding: "16px 24px 20px" }}>
          <div style={{ backgroundColor: "#ffffff", borderRadius: 12, padding: "12px 16px", marginBottom: 14 }}>
            <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 10px" }}>
              Sponsorship packages
            </p>
            {levels.map((level, i) => (
              <div key={level.id} style={{
                display: "flex", alignItems: "flex-start", gap: 10,
                paddingBottom: i < levels.length - 1 ? 8 : 0,
                marginBottom: i < levels.length - 1 ? 8 : 0,
                borderBottom: i < levels.length - 1 ? "1px solid #f3f4f6" : "none",
              }}>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "#1a5c2a", margin: 0 }}>{level.name}</p>
                  <p style={{ fontSize: 10, color: "#6b7280", margin: "2px 0 0", lineHeight: 1.4 }}>{level.items}</p>
                </div>
                <span style={{
                  backgroundColor: "#1a5c2a", color: "#ffffff",
                  fontSize: 12, fontWeight: 800, borderRadius: 6,
                  padding: "2px 7px", whiteSpace: "nowrap", flexShrink: 0,
                }}>
                  ${level.price_usd.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          {/* Individual item price list */}
          {items.length > 0 && (
            <div style={{ backgroundColor: "#ffffff", borderRadius: 12, padding: "12px 16px", marginBottom: 14 }}>
              <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 8px" }}>
                Item prices
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 12px" }}>
                {items.map((item) => (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#374151", alignItems: "center" }}>
                    <span style={{ color: "#6b7280" }}>· {item.name}</span>
                    <span style={{ color: "#1a5c2a", fontWeight: 600, whiteSpace: "nowrap", marginLeft: 4 }}>${item.price_usd}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <div>
              <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", margin: "0 0 2px" }}>Contact to sponsor</p>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#1a5c2a", margin: 0 }}>{data.coach.name}</p>
              {data.coach.phone && (
                <p style={{ fontSize: 11, color: "#6b7280", margin: "2px 0 0" }}>{data.coach.phone}</p>
              )}
            </div>
            <QrBlock qrDataUrl={qrDataUrl} verified={verified} />
          </div>

          <p style={{ fontSize: 9, color: "#9ca3af", textAlign: "center", margin: "12px 0 0" }}>
            grassrootssports.live · GRS never handles money — sponsors contact the coach directly
          </p>
        </div>
      </div>
    );
  }
);
TeamCard.displayName = "TeamCard";

// ── GIFT CARD FOUR-UP ─────────────────────────────────────────────────────────

const GiftCardFourUp = forwardRef<HTMLDivElement, { data: CardData; qrDataUrl: string }>(
  ({ data, qrDataUrl }, ref) => {
    const verified  = data.coach.is_verified && !!data.coach.directory_approved_at;
    const firstName = data.player?.first_name ?? "our player";
    // 3 player kit levels + blank 4th "any amount" card
    const levels = data.kit_levels
      .filter((l) => l.audience === "player")
      .sort((a, b) => a.sort - b.sort)
      .slice(0, 3);

    return (
      <div ref={ref} style={{
        width: 640, backgroundColor: "#ffffff", borderRadius: 16, padding: 24,
        fontFamily: "system-ui, -apple-system, sans-serif",
        boxShadow: "0 4px 24px rgba(0,0,0,0.12)",
      }}>
        <p style={{ fontSize: 10, color: "#9ca3af", textAlign: "center", letterSpacing: "0.08em", textTransform: "uppercase", margin: "0 0 16px" }}>
          Sponsorship Gift Cards · Cut along dotted lines · grassrootssports.live
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {levels.map((level) => (
            <div key={level.id} style={{
              backgroundColor: "#1a5c2a", borderRadius: 12, overflow: "hidden",
              height: 170, display: "flex", flexDirection: "column",
            }}>
              <div style={{ height: 3, backgroundColor: "#c8962a" }} />
              <div style={{ padding: "10px 12px", flex: 1, display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={GRS_MARK_B64} alt="GRS" width={16} height={18} style={{ objectFit: "contain", flexShrink: 0 }} />
                      <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 8, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", margin: 0 }}>
                        GrassRoots Sports
                      </p>
                    </div>
                    <p style={{ color: "#c8962a", fontSize: 15, fontWeight: 900, margin: "2px 0 0" }}>
                      {level.name.toUpperCase()}
                    </p>
                    <p style={{ color: "#ffffff", fontSize: 22, fontWeight: 900, margin: "2px 0 0" }}>
                      ${level.price_usd}
                    </p>
                  </div>
                  <div style={{ backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 8, padding: 4, flexShrink: 0 }}>
                    {verified && qrDataUrl ? (
                      <img src={qrDataUrl} alt="QR" style={{ width: 52, height: 52 }} />
                    ) : (
                      <div style={{ width: 52, height: 52, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <span style={{ fontSize: 7, color: "rgba(255,255,255,0.35)", textAlign: "center", lineHeight: 1.3 }}>
                          Pending GRS verification
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ marginTop: "auto" }}>
                  <p style={{ fontSize: 9, color: "rgba(255,255,255,0.65)", margin: "0 0 4px", lineHeight: 1.4 }}>
                    {level.items.length > 70 ? level.items.slice(0, 68) + "…" : level.items}
                  </p>
                  <p style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", margin: 0 }}>
                    For {firstName}
                  </p>
                </div>
              </div>
            </div>
          ))}
          {/* 4th slot — "any amount" blank card */}
          <div style={{
            backgroundColor: "#f4f2ee", border: "2px dashed rgba(26,92,42,0.3)", borderRadius: 12,
            height: 170, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6,
          }}>
            <span style={{ fontSize: 24 }}>🏆</span>
            <p style={{ fontSize: 13, fontWeight: 900, color: "#1a5c2a", margin: 0 }}>Support {firstName}</p>
            <p style={{ fontSize: 11, color: "#6b7280", margin: 0, textAlign: "center", padding: "0 20px" }}>Any amount helps</p>
            <p style={{ fontSize: 9, color: "#9ca3af", margin: 0 }}>grassrootssports.live</p>
          </div>
        </div>
      </div>
    );
  }
);
GiftCardFourUp.displayName = "GiftCardFourUp";

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────

export default function CoachCardsPage() {
  const router       = useRouter();
  const token        = useAuthStore((s) => s.token);
  const user         = useAuthStore((s) => s.user);
  const hasHydrated  = useAuthStore((s) => s._hasHydrated);

  const [step,          setStep]         = useState<1 | 2 | 3>(1);
  const [template,      setTemplate]     = useState<Template | null>(null);
  const [squadMemberId, setSquadMemberId] = useState<string>("");
  const [squad,         setSquad]        = useState<SquadItem[]>([]);
  const [cardData,      setCardData]     = useState<CardData | null>(null);
  const [qrDataUrl,     setQrDataUrl]    = useState<string>("");
  const [loading,       setLoading]      = useState(false);
  const [downloading,   setDownloading]  = useState(false);
  const [loadError,     setLoadError]    = useState<string | null>(null);
  const [pngError,      setPngError]     = useState<string | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || (user.role !== "coach" && user.role !== "admin")) {
      router.push("/login");
      return;
    }
    loadSquad();

    // Auto-select template + player from URL params (e.g. from "Make a card" button).
    // Use window.location.search directly to avoid Suspense requirement from useSearchParams.
    const params = new URLSearchParams(window.location.search);
    const tmpl = params.get("template") as Template | null;
    const sqId = params.get("id");
    if (tmpl) {
      setTemplate(tmpl);
      if (tmpl === "team") {
        loadCardData("team");
        setStep(3);
      } else if (sqId) {
        setSquadMemberId(sqId);
        loadCardData(tmpl, sqId);
        setStep(3);
      } else {
        setStep(2);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated]);

  async function loadSquad() {
    try {
      const res = await fetch(`${API}/coach/squad`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      setSquad(
        (json.data ?? []).map((m: { id: string; name: string; position: string; photo_url?: string }) => ({
          id: m.id, name: m.name, position: m.position, photo_url: m.photo_url ?? null,
        }))
      );
    } catch { /* non-fatal */ }
  }

  async function loadCardData(type: Template, id?: string) {
    setLoading(true);
    setLoadError(null);
    setQrDataUrl("");
    try {
      const params = new URLSearchParams({ type: type === "gift-card" ? "player" : type });
      if (id) params.set("id", id);
      const res = await fetch(`${API}/coach/cards/data?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? `Server error ${res.status}`);
      }
      const json: CardData = await res.json();
      setCardData(json);

      // QR only when is_verified AND directory_approved_at AND case is live
      if (json.coach.is_verified && json.coach.directory_approved_at && json.case?.status === "live") {
        const url     = `${WEB}${json.case.view_url}`;
        const dataUrl = await QRCode.toDataURL(url, {
          width: 160, margin: 1,
          color: { dark: "#1a5c2a", light: "#ffffff" },
        });
        setQrDataUrl(dataUrl);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load card data. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadPng() {
    if (!cardRef.current) return;
    setDownloading(true);
    setPngError(null);
    try {
      const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 2 });
      const a = document.createElement("a");
      a.href     = dataUrl;
      a.download = `grs-${template}-card.png`;
      a.click();
    } catch {
      setPngError("PNG export failed. Use Print / Save as PDF instead.");
    } finally {
      setDownloading(false);
    }
  }

  function pickTemplate(t: Template) {
    setTemplate(t);
    setCardData(null);
    setQrDataUrl("");
    setLoadError(null);
    setPngError(null);
    if (t === "team") {
      loadCardData("team");
      setStep(3);
    } else {
      setStep(2);
    }
  }

  function pickPlayer(id: string) {
    setSquadMemberId(id);
    loadCardData(template!, id);
    setStep(3);
  }

  const consentBlocked = template !== "team" && cardData?.player && !cardData.player.consent_ok;
  const noLiveCase     = !consentBlocked && cardData && (!cardData.case || cardData.case.status !== "live");

  if (!hasHydrated) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1a5c2a] border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      {/* Print CSS — only the card div shows when printing */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body > * { visibility: hidden !important; }
          #grs-card-print, #grs-card-print * { visibility: visible !important; }
          #grs-card-print { position: fixed !important; top: 15mm; left: 50%; transform: translateX(-50%); }
        }
      ` }} />

      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Ask for Help</h1>
          <p className="text-sm text-gray-500 mt-1">
            Generate a shareable card to raise kit sponsorship for your team or players.
          </p>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-2 mb-8 text-xs font-semibold select-none">
          {["Template", "Player", "Preview"].map((label, i) => (
            <div key={label} className="flex items-center gap-2">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step === i + 1
                  ? "bg-[#1a5c2a] text-white"
                  : step > i + 1
                  ? "bg-[#c8962a] text-white"
                  : "bg-gray-200 text-gray-500"
              }`}>{i + 1}</div>
              <span className={step === i + 1 ? "text-[#1a5c2a]" : "text-gray-400"}>{label}</span>
              {i < 2 && <div className="w-8 h-px bg-gray-300" />}
            </div>
          ))}
        </div>

        {/* ── Step 1: template picker ── */}
        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                key: "player" as Template,
                emoji: "⚽",
                label: "Help a Player",
                desc: "Personal card: first name, photo, position, kit levels, QR.",
              },
              {
                key: "team" as Template,
                emoji: "🏆",
                label: "Help Kit a Team",
                desc: "Team flyer: all sponsorship packages and how to become a sponsor.",
              },
              {
                key: "gift-card" as Template,
                emoji: "🎁",
                label: "4-up Gift Cards",
                desc: "Three kit-level gift cards + blank on one A4 sheet — cut and hand out.",
              },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => pickTemplate(t.key)}
                className="bg-white border-2 border-gray-200 hover:border-[#1a5c2a] rounded-2xl p-5 text-left transition-all group"
              >
                <div className="text-3xl mb-3">{t.emoji}</div>
                <h3 className="font-bold text-gray-900 mb-1 group-hover:text-[#1a5c2a]">{t.label}</h3>
                <p className="text-xs text-gray-500">{t.desc}</p>
              </button>
            ))}
          </div>
        )}

        {/* ── Step 2: squad picker ── */}
        {step === 2 && (
          <div>
            <button onClick={() => setStep(1)} className="text-sm text-[#1a5c2a] mb-4 hover:underline">
              ← Back
            </button>
            <h2 className="font-bold text-gray-900 mb-4">Choose a player from My Squad</h2>
            {squad.length === 0 ? (
              <p className="text-sm text-gray-500">
                No squad members yet.{" "}
                <Link href="/coach/registered-players" className="text-[#1a5c2a] underline">
                  Register a player first.
                </Link>
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {squad.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => pickPlayer(m.id)}
                    className="bg-white border border-gray-200 hover:border-[#1a5c2a] rounded-xl p-3 flex items-center gap-3 text-left transition-all"
                  >
                    {m.photo_url ? (
                      <img
                        src={m.photo_url} alt={m.name}
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#1a5c2a]/10 flex items-center justify-center text-sm font-bold text-[#1a5c2a] shrink-0">
                        {m.name.charAt(0)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 text-sm">{m.name}</p>
                      <p className="text-xs text-gray-500">{m.position}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Step 3: preview ── */}
        {step === 3 && (
          <div>
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
              <button
                onClick={() => { setStep(template === "team" ? 1 : 2); setCardData(null); }}
                className="text-sm text-[#1a5c2a] hover:underline"
              >
                ← Back
              </button>
              {!loading && cardData && !consentBlocked && (
                <div className="flex gap-2">
                  <button
                    onClick={() => window.print()}
                    className="text-sm px-4 py-2 rounded-lg border border-[#1a5c2a] text-[#1a5c2a] font-semibold hover:bg-green-50"
                  >
                    Print / PDF
                  </button>
                  <button
                    onClick={handleDownloadPng}
                    disabled={downloading}
                    className="text-sm px-4 py-2 rounded-lg bg-[#1a5c2a] text-white font-semibold hover:bg-[#154f24] disabled:opacity-50"
                  >
                    {downloading ? "Exporting…" : "Download PNG"}
                  </button>
                </div>
              )}
            </div>

            {loadError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5">
                <p className="text-sm font-semibold text-red-900 mb-1">Could not load card data</p>
                <p className="text-xs text-red-700">{loadError}</p>
                <button
                  onClick={() => { setLoadError(null); loadCardData(template!, squadMemberId || undefined); }}
                  className="mt-3 text-xs px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
                >
                  Retry
                </button>
              </div>
            )}

            {pngError && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 text-xs text-amber-800">
                {pngError}
              </div>
            )}

            {loading ? (
              <div className="flex justify-center py-16">
                <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1a5c2a] border-t-transparent" />
              </div>
            ) : cardData ? (
              <>
                {/* Consent gate */}
                {consentBlocked && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-5">
                    <p className="font-semibold text-amber-900 mb-1">Parent consent required</p>
                    <p className="text-sm text-amber-700 mb-3">
                      {cardData.player?.name}&apos;s guardian has restricted their profile from appearing on cards.
                    </p>
                    <Link
                      href="/coach/consents"
                      className="text-sm px-4 py-2 rounded-lg bg-[#1a5c2a] text-white font-semibold hover:bg-[#154f24]"
                    >
                      Send consent form
                    </Link>
                  </div>
                )}

                {/* No live case notice (non-blocking — card still shown) */}
                {noLiveCase && (
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-5 flex items-start gap-3">
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-blue-900">No live sponsorship case</p>
                      <p className="text-xs text-blue-700 mt-0.5">
                        The QR will show &quot;Pending GRS verification&quot; until a live case exists and your
                        profile is verified.{cardData.case ? " Your case is currently in draft/review." : ""}
                      </p>
                    </div>
                    {!cardData.case && (
                      <Link
                        href={
                          template === "team"
                            ? "/sponsorships/new?type=team&for=team"
                            : `/sponsorships/new?for=player${squadMemberId ? `&squad_member_id=${squadMemberId}` : ""}`
                        }
                        className="text-xs px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold whitespace-nowrap hover:bg-blue-700"
                      >
                        Create case
                      </Link>
                    )}
                  </div>
                )}

                {/* Card preview */}
                {!consentBlocked && (
                  <div className="overflow-auto pb-4">
                    <div id="grs-card-print" className="inline-block">
                      {template === "player" && (
                        <PlayerCard ref={cardRef} data={cardData} qrDataUrl={qrDataUrl} />
                      )}
                      {template === "team" && (
                        <TeamCard ref={cardRef} data={cardData} qrDataUrl={qrDataUrl} />
                      )}
                      {template === "gift-card" && cardData.player && (
                        <GiftCardFourUp ref={cardRef} data={cardData} qrDataUrl={qrDataUrl} />
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
