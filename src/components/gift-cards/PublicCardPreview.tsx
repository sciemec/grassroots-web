"use client";

// ── GRS shield (inline SVG — no external asset needed for PNG capture) ─────────

function GrsShield() {
  return (
    <svg width="34" height="38" viewBox="0 0 34 38" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M17 1L33 8.5V21Q33 31 17 37Q1 31 1 21V8.5Z"
        fill="#c8962a"
      />
      <text
        x="17"
        y="23"
        textAnchor="middle"
        fontFamily="Arial,sans-serif"
        fontWeight="800"
        fontSize="9"
        fill="#1a4329"
      >
        GRS
      </text>
    </svg>
  );
}

// ── Date helper ───────────────────────────────────────────────────────────────

function fmtDate(s: string): string {
  return new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PreviewVideo {
  id: string;
  title: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
}

export interface PublicPreview {
  // ── Existing fields ──
  first_name: string;
  age: number | null;
  position: string | null;
  province: string | null;
  photo_url: string | null;
  purpose_text: string | null;
  level_cents: number;
  level_label: string;
  received_cents: number;
  target_cents: number;
  target_met: boolean;
  pledge_count: number;
  days_left: number | null;
  videos: PreviewVideo[];
  payee_type: string | null;
  payee_provider: string | null;
  masked_payee_account: string | null;
  payee_name: string | null;
  display_code: string;
  public_code: string;
  disclaimer: string;
  // ── New optional fields — backend to add to public_preview payload ──
  club_name?: string | null;
  is_minor?: boolean;
  guardian_consent?: boolean;
  coach_confirmed?: boolean;
  payee_verified?: boolean;
  published_at?: string | null;
  closes_at?: string | null;
}

// ── Payee label map ───────────────────────────────────────────────────────────

const PAYEE_LABELS: Record<string, string> = {
  guardian: "Parent / Guardian",
  coach:    "Coach",
  club:     "Club account",
  supplier: "Supplier",
};

// ── Component ─────────────────────────────────────────────────────────────────

export function PublicCardPreview({
  preview: p,
  status,
  showLink = false, // kept for compat — URL now always renders (replaces button)
}: {
  preview: PublicPreview;
  /** Card status from the admin card — used to gate the VERIFIED badge */
  status?: string;
  showLink?: boolean;
}) {
  void showLink; // explicitly unused

  const pct =
    p.target_cents > 0
      ? Math.min(100, Math.round((p.received_cents / p.target_cents) * 100))
      : 0;

  const showVerified = status === "live" && p.payee_verified === true;
  const showGuardianBadge = !!(p.is_minor && p.guardian_consent);
  const showCoachBadge = !!p.coach_confirmed;

  // Card meta line — only include date parts when fields are present
  const metaParts = [
    `Card ID ${p.display_code ?? p.public_code}`,
    p.published_at ? `Issued ${fmtDate(p.published_at)}` : null,
    p.closes_at ? `Expires ${fmtDate(p.closes_at)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="bg-[#f0ebe0] font-sans">

      {/* ── Header bar ── */}
      <div className="bg-[#1a4329] flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          <GrsShield />
          <span className="text-white font-semibold text-sm leading-none">
            Grassroots Sports{" "}
            <span className="font-black text-[#c8962a]">PRO</span>
          </span>
        </div>
        {showVerified && (
          <span className="text-[#c8962a] text-xs font-black tracking-widest">
            ✓ VERIFIED
          </span>
        )}
      </div>

      {/* ── Photo hero ── */}
      <div className="bg-[#1a4329] h-[180px] relative flex items-center justify-center overflow-hidden">
        {!p.photo_url && (
          <span className="text-white/40 text-sm select-none">Player photo</span>
        )}
        {p.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.photo_url}
            alt={p.first_name}
            data-preview-photo="true"
            className="absolute inset-0 w-full h-full object-cover object-top"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        )}
      </div>

      {/* ── Body ── */}
      <div className="px-5 pt-5 pb-6">

        {/* Eyebrow */}
        <p className="text-[11px] font-black uppercase tracking-widest text-[#c8962a]">
          Community Support Card
        </p>

        {/* Headline */}
        <h1 className="text-[28px] font-black leading-tight text-[#0f1a0a] mt-1">
          Help {p.first_name} get match-ready
        </h1>

        {/* Subtitle: "Tendai, 15 · Midfielder · Club" */}
        <p className="text-sm text-gray-600 mt-1">
          {p.first_name}
          {p.age != null && `, ${p.age}`}
          {p.position && ` · ${p.position}`}
          {p.club_name && ` · ${p.club_name}`}
        </p>

        {/* Conditional consent / coach badges */}
        {(showGuardianBadge || showCoachBadge) && (
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
            {showGuardianBadge && (
              <span className="text-sm font-bold text-[#1a5c2a]">
                ✓ Guardian consent on file
              </span>
            )}
            {showCoachBadge && (
              <span className="text-sm font-bold text-[#1a5c2a]">
                ✓ Confirmed by their coach
              </span>
            )}
          </div>
        )}

        {/* Card meta */}
        <p className="text-xs text-gray-400 mt-1">{metaParts}</p>

        {/* ── Purpose box ── */}
        {p.purpose_text && (
          <div className="bg-white rounded-2xl border border-gray-200 px-5 py-4 mt-4">
            <p className="text-[11px] font-black uppercase tracking-wider text-[#c8962a] mb-2">
              What the money is for
            </p>
            <p className="text-base text-[#1a1a1a] leading-snug">{p.purpose_text}</p>
          </div>
        )}

        {/* ── Progress ── */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between">
            <span className="text-base font-black text-[#0f1a0a]">
              ${(p.received_cents / 100).toFixed(0)} raised of ${(p.target_cents / 100).toFixed(0)}
            </span>
            {p.days_left != null && (
              <span className="text-sm font-bold text-[#c8962a]">
                {p.days_left} day{p.days_left !== 1 ? "s" : ""} left
              </span>
            )}
          </div>

          {/* Bar */}
          <div className="h-2.5 bg-[#ddd8cc] rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-[#1a4329] rounded-full"
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Payee line */}
          {p.payee_type && (
            <p className="text-sm text-gray-600 mt-3 leading-snug">
              {p.payee_type === "self"
                ? `Pay ${p.first_name} directly: `
                : `Pay the verified ${PAYEE_LABELS[p.payee_type] ?? p.payee_type} directly: `}
              <span className="font-bold text-[#0f1a0a]">
                {p.payee_provider && `${p.payee_provider} `}
                {p.masked_payee_account}
              </span>
              {p.payee_verified && (
                <span className="text-[#1a5c2a]"> ✓</span>
              )}
            </p>
          )}
          {p.payee_verified && (
            <p className="text-xs text-gray-400 mt-1">
              Verified by GRS. Full details show after you tap below.
            </p>
          )}
        </div>

        {/* ── Thank-you strip ── */}
        <div className="bg-[#d4921a] rounded-2xl px-5 py-4 mt-4">
          <p className="text-sm font-bold text-[#1a1200] leading-snug">
            Every supporter gets a match-day thank-you picture from{" "}
            {p.first_name} with their name on it.
          </p>
        </div>

        {/* ── Support URL (replaces the interactive button) ── */}
        <p className="text-sm font-bold text-[#1a4329] text-center mt-5">
          Support at grassrootssports.live/gift-cards/{p.public_code}
        </p>

        {/* ── Disclaimer ── */}
        <p className="text-xs text-gray-400 italic text-center mt-3 px-2 leading-relaxed">
          {p.disclaimer}
        </p>
      </div>
    </div>
  );
}
