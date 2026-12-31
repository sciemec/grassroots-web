"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  IconUser,
  IconShieldCheck,
  IconRoute,
  IconBallFootball,
  IconClipboardList,
  IconVideo,
  IconRun,
  IconTarget,
  IconFolderStar,
  IconBook,
  IconLock,
  IconUsers,
  IconChevronRight,
  IconArrowRight,
  IconShield,
  IconActivity,
  IconHandFinger,
  IconWorld,
  IconBrain,
  IconChalkboard,
  IconHeart,
  IconCoin,
  IconSearch,
  IconSend,
  IconGiftCard,
  IconLockFilled,
  IconNews,
} from "@tabler/icons-react";

// Hide the "Looking For Club?" hub card — the LFC toggle lives on /player/find-team
const SHOW_LFC_CARD = false;
import { useAuthStore } from "@/lib/auth-store";
import { useSportFeatures } from "@/hooks/useSportFeatures";
import api from "@/lib/api";
import WaButton from "@/components/ui/WaButton";
import { useSeasonal } from "@/hooks/useSeasonal";

// ─── Section label ────────────────────────────────────────────────────────────

function SectionLabel({ label }: { label: string }) {
  return (
    <div
      style={{
        color: "#777",
        fontSize: 11,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.5px",
        marginBottom: 10,
        marginTop: 28,
        paddingLeft: 2,
      }}
    >
      {label}
    </div>
  );
}

// ─── Hub card ─────────────────────────────────────────────────────────────────

function HubCard({
  href,
  iconBg,
  iconColor,
  icon: Icon,
  title,
  subtitle,
}: {
  href: string;
  iconBg: string;
  iconColor: string;
  icon: React.ComponentType<{ size?: number | string; color?: string }>;
  title: string;
  subtitle: string;
}) {
  return (
    <Link
      href={href}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "#151515",
        borderRadius: 12,
        padding: "12px 14px",
        textDecoration: "none",
        marginBottom: 8,
      }}
    >
      {/* Icon box */}
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          background: iconBg,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Icon size={18} color={iconColor} />
      </div>

      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 13, fontWeight: 500 }}>{title}</div>
        <div style={{ color: "#777", fontSize: 10.5, marginTop: 2 }}>{subtitle}</div>
      </div>

      {/* Chevron */}
      <IconChevronRight size={16} color="#555" />
    </Link>
  );
}

// ─── Community Support Card hub card (locked / unlocked) ─────────────────────

function GiftCardHubCard({ unlock }: { unlock: GiftCardUnlock | null }) {
  const locked = unlock ? !unlock.can_unlock : false; // null = loading, treat as unlocked to avoid flash

  if (!locked) {
    return (
      <Link
        href="/player/gift-card"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          background: "#151515",
          borderRadius: 12,
          padding: "12px 14px",
          textDecoration: "none",
          marginBottom: 8,
        }}
      >
        <div style={{ width: 36, height: 36, borderRadius: 10, background: "#854f0b", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <IconGiftCard size={18} color="#fac775" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: "#fff", fontSize: 13, fontWeight: 500 }}>Community Support Card</div>
          <div style={{ color: "#777", fontSize: 10.5, marginTop: 2 }}>Ask your community for kit and equipment support.</div>
        </div>
        <IconChevronRight size={16} color="#555" />
      </Link>
    );
  }

  // Locked — show what's missing, always link to /player/gift-card
  const subtitle = !unlock!.verified
    ? "Verify your identity with an admin to unlock"
    : "Guardian consent required — ask your guardian to log in";

  return (
    <Link
      href="/player/gift-card"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "#151515",
        borderRadius: 12,
        padding: "12px 14px",
        textDecoration: "none",
        marginBottom: 8,
        opacity: 0.75,
      }}
    >
      <div style={{ position: "relative", width: 36, height: 36, flexShrink: 0 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: "#2a2a2a", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <IconGiftCard size={18} color="#555" />
        </div>
        <div style={{ position: "absolute", bottom: -3, right: -3, background: "#f59e0b", borderRadius: 6, padding: "1px 3px" }}>
          <IconLockFilled size={9} color="#000" />
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#aaa", fontSize: 13, fontWeight: 500 }}>Community Support Card</div>
        <div style={{ color: "#f59e0b", fontSize: 10.5, marginTop: 2 }}>{subtitle}</div>
      </div>
      <IconChevronRight size={16} color="#555" />
    </Link>
  );
}

// ─── Drill group card (6 skills in one card) ──────────────────────────────────

const DRILLS = [
  { href: "/player/dribbling",   label: "Dribbling",   Icon: IconBallFootball },
  { href: "/player/first-touch", label: "First Touch",  Icon: IconHandFinger   },
  { href: "/player/passing",     label: "Passing",      Icon: IconArrowRight   },
  { href: "/player/tackling",    label: "Tackling",     Icon: IconShield       },
  { href: "/player/shooting",    label: "Shooting",     Icon: IconTarget       },
  { href: "/player/sprint",      label: "Sprint",       Icon: IconRun          },
];

function DrillGroupCard() {
  return (
    <div
      style={{
        background: "#151515",
        borderRadius: 14,
        padding: "14px 14px 12px",
        marginBottom: 8,
      }}
    >
      <div
        style={{
          color: "#c8962a",
          fontSize: 10.5,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.6px",
          marginBottom: 12,
        }}
      >
        Player Technique Assessment
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 8,
        }}
      >
        {DRILLS.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              background: "#1e1e1e",
              borderRadius: 10,
              padding: "12px 6px",
              textDecoration: "none",
            }}
          >
            <Icon size={22} color="#fac775" />
            <span style={{ color: "#fff", fontSize: 10.5, fontWeight: 500, textAlign: "center" }}>
              {label}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

interface GiftCardUnlock {
  verified: boolean;
  guardian_consent_ok: boolean;
  can_unlock: boolean;
  is_minor: boolean;
}

export default function PlayerHubPage() {
  const user  = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const { hasFeature, sport: playerSport } = useSportFeatures();
  const { campaign } = useSeasonal();
  const [profilePct, setProfilePct] = useState<number | null>(null);
  const [gcUnlock, setGcUnlock] = useState<GiftCardUnlock | null>(null);
  const gcFetchedRef = useRef(false);
  const [showOnboardingBanner, setShowOnboardingBanner] = useState(false);
  const [showProfileBanner, setShowProfileBanner] = useState(false);
  const [showPhoneBanner, setShowPhoneBanner] = useState(false);
  const [showPhotoBanner, setShowPhotoBanner] = useState(false);
  const [showSupportNotice, setShowSupportNotice] = useState(false);

  useEffect(() => {
    if (!token) return;
    api
      .get("/profile")
      .then((res) => {
        const raw = res.data ?? {};
        const prof = raw.profile ?? {};

        const pct: number = prof.profile_complete_pct ?? 0;
        setProfilePct(pct);

        // Poster banner: show when player has not yet set intents in Get Started.
        // Dismissed for 3 days when user clicks ×.
        const intents = raw.onboarding_intents;
        const hasIntents = Array.isArray(intents) && intents.length > 0;
        if (!hasIntents) {
          const dismissedUntil = parseInt(
            localStorage.getItem("grs_poster_banner_dismissed_until") ?? "0",
            10
          );
          if (Date.now() >= dismissedUntil) setShowOnboardingBanner(true);
        }

        const missingPosition = !(prof.position_primary ?? prof.position);
        const missingProvince = !raw.province;
        const dismissed = localStorage.getItem("grs_profile_nudge_dismissed");
        if (!dismissed && (missingPosition || missingProvince)) setShowProfileBanner(true);

        const missingPhone = !raw.phone && !raw.whatsapp_number;
        const phoneDismissed = localStorage.getItem("grs_phone_nudge_dismissed");
        if (!phoneDismissed && missingPhone) setShowPhoneBanner(true);

        const missingPhoto = !raw.photo_url;
        const photoDismissed = localStorage.getItem("grs_photo_nudge_dismissed");
        if (!photoDismissed && missingPhoto) setShowPhotoBanner(true);

        localStorage.setItem(
          "thuto_page_data",
          JSON.stringify({
            page:                  "player_hub",
            profile_complete_pct:  pct,
            position:              prof.position_primary ?? prof.position ?? "",
            province:              raw.province ?? "",
            sport:                 raw.sport ?? "football",
            age_group:             raw.age_group ?? "",
            country:               raw.country ?? "",
            is_verified:           !!raw.is_verified,
            has_bio:               !!(prof.bio),
            has_photo:             !!(raw.photo_url ?? prof.photo_url),
            missing_position:      missingPosition,
            missing_province:      missingProvince,
          })
        );
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token) return;
    if (user?.role !== "player" && user?.role !== "athlete") return;
    if (gcFetchedRef.current) return;
    gcFetchedRef.current = true;
    api.get("/gift-cards/unlock-status")
      .then((r) => {
        setGcUnlock(r.data);
        // Don't show notice if they already have a draft or in_review card
        if (r.data?.draft_id) return;
        try {
          const dismissedUntil = parseInt(
            localStorage.getItem("grs_support_notice_dismissed_until") ?? "0",
            10
          );
          if (Date.now() < dismissedUntil) return;
        } catch {}
        // Check for a live card (draft_id only covers draft/in_review)
        api.get("/gift-cards/mine")
          .then((mineRes) => {
            const cards: { status: string }[] = mineRes.data?.data ?? [];
            const hasOpenOrLive = cards.some((c) =>
              ["draft", "in_review", "live"].includes(c.status)
            );
            if (!hasOpenOrLive) setShowSupportNotice(true);
          })
          .catch(() => setShowSupportNotice(true));
      })
      .catch(() => {});
  }, [token, user?.role]);

  // ── Icon palette shortcuts ──────────────────────────────────────────────────
  const G  = "#1a5c2a"; // section 1 — green icon box
  const GL = "#c0dd97"; // section 1 — green icon color
  const O  = "#854f0b"; // section 2 — orange icon box
  const OL = "#fac775"; // section 2 — orange icon color
  const DG = "#173404"; // section 3 — dark green icon box
  const N  = "#232323"; // sections 4 & 5 — neutral icon box
  const NC = "#cccccc"; // sections 4 & 5 — neutral icon color

  return (
    <div style={{ minHeight: "100vh", background: "#0e0e0e", paddingBottom: 48 }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ textAlign: "center", padding: "32px 16px 4px" }}>
        <div
          style={{
            color: "#c8962a",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "1px",
            textTransform: "uppercase",
          }}
        >
          Grassroots Sports
        </div>
        <div style={{ color: "#fff", fontSize: 16, fontWeight: 700, marginTop: 4 }}>
          Player Hub
        </div>
      </div>

      {/* ── Content ────────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px" }}>

        {/* Onboarding banner — shown until user completes or dismisses */}
        {showOnboardingBanner && (
          <div
            style={{
              background: "#2a1800",
              border: "1px solid #c8962a",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 12,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#c8962a", fontSize: 13, fontWeight: 700 }}>
                Finish Get Started and get your poster
              </div>
              <div style={{ color: "#b89060", fontSize: 11.5, marginTop: 2, lineHeight: 1.4 }}>
                Tell us what you&apos;re looking for and get your GRS SPORT TIMES poster.
              </div>
              <Link
                href="/onboarding"
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#c8962a",
                  color: "#1a3a0a",
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "6px 14px",
                  borderRadius: 8,
                  textDecoration: "none",
                }}
              >
                Get started
              </Link>
            </div>
            <button
              onClick={() => {
                localStorage.setItem(
                  "grs_poster_banner_dismissed_until",
                  String(Date.now() + 3 * 86_400_000)
                );
                setShowOnboardingBanner(false);
              }}
              style={{
                color: "#777",
                fontSize: 20,
                background: "none",
                border: "none",
                cursor: "pointer",
                lineHeight: 1,
                flexShrink: 0,
                padding: 0,
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* Profile completeness nudge */}
        {showProfileBanner && (
          <div
            style={{
              background: "#3a2800",
              border: "1px solid #c8962a",
              borderRadius: 12,
              padding: "12px 14px",
              marginTop: 16,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18, flexShrink: 0 }}>📋</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#fac775", fontSize: 13, fontWeight: 700 }}>
                Complete your profile to get scouted
              </div>
              <div style={{ color: "#b89050", fontSize: 11.5, marginTop: 3, lineHeight: 1.4 }}>
                Your position and province are missing — scouts use these to find you.
              </div>
              <Link
                href="/player/profile"
                prefetch={false}
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#c8962a",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  borderRadius: 8,
                  padding: "5px 14px",
                  textDecoration: "none",
                }}
              >
                Update profile →
              </Link>
            </div>
            <button
              onClick={() => {
                localStorage.setItem("grs_profile_nudge_dismissed", "1");
                setShowProfileBanner(false);
              }}
              style={{
                background: "none",
                border: "none",
                color: "#b89050",
                fontSize: 16,
                cursor: "pointer",
                flexShrink: 0,
                padding: "0 2px",
                lineHeight: 1,
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* Photo nudge */}
        {showPhotoBanner && (
          <div
            style={{
              background: "#1a1a2e",
              border: "1px solid #4a6fa5",
              borderRadius: 12,
              padding: "12px 14px",
              marginTop: 16,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18, flexShrink: 0 }}>📸</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#93c5fd", fontSize: 13, fontWeight: 700 }}>
                Add a profile photo to get noticed
              </div>
              <div style={{ color: "#6b8fc7", fontSize: 11.5, marginTop: 3, lineHeight: 1.4 }}>
                Players with a photo are 3× more likely to be viewed by scouts.
              </div>
              <Link
                href="/player/profile"
                prefetch={false}
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#4a6fa5",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  borderRadius: 8,
                  padding: "5px 14px",
                  textDecoration: "none",
                }}
              >
                Add photo →
              </Link>
            </div>
            <button
              onClick={() => {
                localStorage.setItem("grs_photo_nudge_dismissed", "1");
                setShowPhotoBanner(false);
              }}
              style={{
                background: "none",
                border: "none",
                color: "#6b8fc7",
                fontSize: 16,
                cursor: "pointer",
                flexShrink: 0,
                padding: "0 2px",
                lineHeight: 1,
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* WhatsApp number nudge */}
        {showPhoneBanner && (
          <div
            style={{
              background: "#0d2e1a",
              border: "1px solid #25a244",
              borderRadius: 12,
              padding: "12px 14px",
              marginTop: 16,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18, flexShrink: 0 }}>📱</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#4ade80", fontSize: 13, fontWeight: 700 }}>
                Add your WhatsApp number
              </div>
              <div style={{ color: "#6db88a", fontSize: 11.5, marginTop: 3, lineHeight: 1.4 }}>
                Get training reminders and AI coaching messages directly on WhatsApp.
              </div>
              <Link
                href="/player/profile?edit=1#phone"
                prefetch={false}
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#25a244",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  borderRadius: 8,
                  padding: "5px 14px",
                  textDecoration: "none",
                }}
              >
                Add number →
              </Link>
            </div>
            <button
              onClick={() => {
                localStorage.setItem("grs_phone_nudge_dismissed", "1");
                setShowPhoneBanner(false);
              }}
              style={{
                background: "none",
                border: "none",
                color: "#6db88a",
                fontSize: 16,
                cursor: "pointer",
                flexShrink: 0,
                padding: "0 2px",
                lineHeight: 1,
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* Community Support Card notice */}
        {showSupportNotice && (
          <div
            style={{
              background: "#2a1800",
              border: "1px solid #c8962a",
              borderRadius: 12,
              padding: "12px 14px",
              marginTop: 16,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#c8962a", fontSize: 13, fontWeight: 700 }}>
                Ask your community for support
              </div>
              <div style={{ color: "#b89060", fontSize: 11.5, marginTop: 2, lineHeight: 1.4 }}>
                Need boots, transport or kit? Create a Community Support Card. Supporters pay your parent, coach or supplier directly. GRS never holds the money.
              </div>
              <Link
                href="/player/gift-card"
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#c8962a",
                  color: "#1a3a0a",
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "6px 14px",
                  borderRadius: 8,
                  textDecoration: "none",
                }}
              >
                Create my card
              </Link>
            </div>
            <button
              onClick={() => {
                try {
                  localStorage.setItem(
                    "grs_support_notice_dismissed_until",
                    String(Date.now() + 7 * 86_400_000)
                  );
                } catch {}
                setShowSupportNotice(false);
              }}
              style={{
                color: "#777",
                fontSize: 20,
                background: "none",
                border: "none",
                cursor: "pointer",
                lineHeight: 1,
                flexShrink: 0,
                padding: 0,
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* WhatsApp — THUTO on WhatsApp */}
        <div style={{ marginTop: 16 }}>
          <WaButton label="Chat with THUTO on WhatsApp" showQr={false} text="HI" />
        </div>

        {/* Festive Skills Challenge card — visible only during seasonal campaign */}
        {campaign && (
          <Link
            href={campaign.kitup_page}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderRadius: 16,
              padding: "14px 16px",
              marginBottom: 8,
              marginTop: 20,
              background: "linear-gradient(90deg, #0f3d1a 0%, #1a5c2a 100%)",
              color: "#fff",
              textDecoration: "none",
              border: "1.5px solid #c8962a44",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#c8962a", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 3 }}>
                {campaign.theme.challenge_title}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#fff", lineHeight: 1.4 }}>
                {campaign.theme.challenge_text}
              </div>
            </div>
            <div style={{ fontSize: 24, flexShrink: 0 }}>&#127849;</div>
          </Link>
        )}

        {/* Section 1 — Build my profile */}
        <SectionLabel label="Build my profile" />
        <HubCard
          href="/player/profile"
          icon={IconUser}
          iconBg={G}
          iconColor={GL}
          title="My Profile"
          subtitle={profilePct === null ? "Edit your details" : `Edit your details, ${profilePct}% complete`}
        />
        <HubCard
          href="/player/verification"
          icon={IconShieldCheck}
          iconBg={G}
          iconColor={GL}
          title="Verification"
          subtitle="Confirm you're really you"
        />
        <HubCard
          href="/player/pathway"
          icon={IconRoute}
          iconBg={G}
          iconColor={GL}
          title="My Pathway"
          subtitle="Your stage on the journey"
        />

        {/* Section 2 — Train & get assessed */}
        <SectionLabel label="Train & get assessed" />
        <DrillGroupCard />
        <HubCard
          href="/player/biomechanics"
          icon={IconActivity}
          iconBg={O}
          iconColor={OL}
          title="AI Physical Test"
          subtitle="Full-body movement scan"
        />
        <HubCard
          href="/player/assessment"
          icon={IconRun}
          iconBg={O}
          iconColor={OL}
          title="Coach Assisted Football Position Test"
          subtitle="Sprint, jump, agility + Yo-Yo test"
        />
        <HubCard
          href="/player/drills"
          icon={IconClipboardList}
          iconBg={O}
          iconColor={OL}
          title="My Drills"
          subtitle="Practice on your own"
        />
        <HubCard
          href="/player/match-eye"
          icon={IconVideo}
          iconBg={O}
          iconColor={OL}
          title="Match Eye"
          subtitle="Upload a clip, get AI feedback"
        />
        {hasFeature("positionHubs") && (
          <HubCard
            href="/player/gemini-drills"
            icon={IconTarget}
            iconBg={O}
            iconColor={OL}
            title="AI Football Drill Analysis"
            subtitle="AI video analysis — populate your Technical radar"
          />
        )}
        {hasFeature("tacticalIqLab") && (
          <HubCard
            href="/player/tactical-academy"
            icon={IconBrain}
            iconBg={O}
            iconColor={OL}
            title="Tactical Academy"
            subtitle="Learn positioning, shape &amp; decision-making"
          />
        )}

        {/* Personal Bests — athletics & swimming only */}
        {(playerSport === "athletics" || playerSport === "swimming") && (
          <HubCard
            href="/player/personal-bests"
            icon={IconRun}
            iconBg={O}
            iconColor={OL}
            title="Personal Bests"
            subtitle="Track your PBs across every event"
          />
        )}

        {/* Section 3 — Showcase */}
        <SectionLabel label="Showcase" />
        <HubCard
          href="/player/vault"
          icon={IconFolderStar}
          iconBg={DG}
          iconColor={GL}
          title="Highlight Vault"
          subtitle="Your video library"
        />
        <HubCard
          href="/player/poster"
          icon={IconNews}
          iconBg={DG}
          iconColor={GL}
          title="My Poster"
          subtitle="Your GRS SPORT TIMES poster"
        />

        {/* Section — Find a Team */}
        <SectionLabel label="Find a team" />
        <HubCard
          href="/player/find-team"
          icon={IconSearch}
          iconBg={G}
          iconColor={GL}
          title="Find a Team"
          subtitle="Browse open trials and clubs across Zimbabwe"
        />
        {SHOW_LFC_CARD && (
          <HubCard
            href="/player/find-team"
            icon={IconUsers}
            iconBg={G}
            iconColor={GL}
            title="Looking for a club?"
            subtitle="Signal you&apos;re open — let verified coaches find you"
          />
        )}

        {/* Section — Sponsorships */}
        <SectionLabel label="Sponsorships" />
        <HubCard
          href="/sponsorships"
          icon={IconHeart}
          iconBg={O}
          iconColor={OL}
          title="Athlete Sponsorships"
          subtitle="Browse sponsorship cases & connect with sponsors"
        />
        <HubCard
          href="/sponsorships/new"
          icon={IconCoin}
          iconBg={O}
          iconColor={OL}
          title="Submit Your Case"
          subtitle="Apply for sponsorship — kit, travel or trials"
        />
        <GiftCardHubCard unlock={gcUnlock} />
        <HubCard
          href="/player/financial-literacy"
          icon={IconBook}
          iconBg="#f0fdf4"
          iconColor="#16a34a"
          title="Financial Literacy"
          subtitle="Complete lessons & quiz to earn your sponsorship badge"
        />

        {/* Section 4 — Academics */}
        <SectionLabel label="Academics" />
        <HubCard
          href="/player/academics"
          icon={IconBook}
          iconBg={N}
          iconColor={NC}
          title="Study Sessions"
          subtitle="Balance school &amp; sport"
        />

        {/* Section 5 — Network */}
        <SectionLabel label="Network" />
        <Link
          href="/arena"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "linear-gradient(135deg, #1a3d4a 0%, #0d2233 100%)",
            borderRadius: 12,
            padding: "14px",
            textDecoration: "none",
            marginBottom: 8,
            border: "1px solid #1e5472",
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: "#0e3347",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              border: "1px solid #1e6090",
            }}
          >
            <IconWorld size={20} color="#5bc4f5" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>The Arena</div>
            <div style={{ color: "#7bbdd4", fontSize: 10.5, marginTop: 2 }}>
              Sports network · connect with coaches &amp; scouts
            </div>
          </div>
          <IconChevronRight size={16} color="#5bc4f5" />
        </Link>

        {/* Section 6 — Safety & family */}
        <SectionLabel label="Safety &amp; family" />
        <HubCard
          href="/player/consent"
          icon={IconLock}
          iconBg={N}
          iconColor={NC}
          title="Consent Management"
          subtitle="Who can see what"
        />
        <HubCard
          href="/player/guardian"
          icon={IconUsers}
          iconBg={N}
          iconColor={NC}
          title="Guardian Link"
          subtitle="Connect a parent"
        />

      </div>
    </div>
  );
}
