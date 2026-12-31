"use client";
// src/app/coach/page.tsx
// Coach Hub — card-based feature dashboard

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import WaButton from "@/components/ui/WaButton";
import {
  Users, Calendar, Video,
  UserSearch, Globe, Bell, Layers,
  ChevronRight, ArrowRight, Play, Eye, School, GraduationCap, UserCheck, Clapperboard, ShoppingBag, Star, ClipboardList,
  ChevronDown, ChevronUp, Film, Zap, ListOrdered, Heart, Shield,
  BadgeCheck, FolderOpen, ShieldCheck, FileImage, Newspaper, Handshake, CalendarDays,
} from "lucide-react";

const GRS_GREEN = "#1a5c2a";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] font-black uppercase tracking-[0.18em] mb-3 ml-0.5 flex items-center gap-2"
      style={{ color: "#9ca3af" }}>
      <span className="inline-block w-4 h-px bg-gray-300" />
      {children}
    </p>
  );
}

function HubCard({
  href, icon: Icon, iconBg, iconColor, label, desc, badge,
}: {
  href: string;
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  label: string;
  desc: string;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      className="group bg-white rounded-2xl p-4 flex flex-col gap-3 border border-gray-200 hover:border-[#1a5c2a] shadow-sm hover:shadow-md transition-all relative overflow-hidden"
    >
      {badge && (
        <span
          className="absolute top-3 right-3 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full text-white"
          style={{ backgroundColor: GRS_GREEN }}
        >
          {badge}
        </span>
      )}
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        <Icon size={16} style={{ color: iconColor }} />
      </div>
      <div>
        <h4 className="text-xs font-black uppercase tracking-wide leading-none text-gray-900">{label}</h4>
        <p className="text-[11px] font-medium mt-1 leading-snug text-gray-400">{desc}</p>
      </div>
      <ChevronRight
        size={12}
        className="absolute bottom-4 right-4 text-gray-300 group-hover:text-[#1a5c2a] group-hover:translate-x-0.5 transition-all"
      />
    </Link>
  );
}

function DarkCTA({ href, icon: Icon, iconColor, title, sub }: {
  href: string;
  icon: React.ElementType;
  iconColor: string;
  title: string;
  sub: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl p-4 flex items-center justify-between transition-all hover:opacity-90"
      style={{
        background: "linear-gradient(135deg, #1a5c2a 0%, #14472a 100%)",
        border: "1px solid rgba(240,180,41,0.12)",
      }}
    >
      <div className="flex items-center gap-3">
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: "rgba(240,180,41,0.13)",
            border: "1px solid rgba(240,180,41,0.18)",
          }}
        >
          <Icon size={15} style={{ color: iconColor }} />
        </div>
        <div>
          <p className="text-xs font-black uppercase tracking-wide" style={{ color: "#f0b429" }}>{title}</p>
          <p className="text-[10px] font-medium mt-0.5" style={{ color: "rgba(240,180,41,0.65)" }}>{sub}</p>
        </div>
      </div>
      <ArrowRight
        size={13}
        style={{ color: "#f0b429" }}
        className="group-hover:translate-x-0.5 transition-transform"
      />
    </Link>
  );
}

export default function CoachHubPage() {
  const user  = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showOnboardingBanner, setShowOnboardingBanner] = useState(false);
  const [showPhoneBanner, setShowPhoneBanner] = useState(false);
  const [showSupportNotice, setShowSupportNotice] = useState(false);
  const [onboardingProgress, setOnboardingProgress] = useState(0);
  const [vouchPending,   setVouchPending]   = useState(0);
  const [missingConsents, setMissingConsents] = useState(0);

  useEffect(() => {
    if (user?.coach_onboarding_completed) return;
    const done = localStorage.getItem("grs_onboarding_done");
    const dismissed = localStorage.getItem("grs_onboarding_dismissed");
    if (!done && !dismissed) setShowOnboardingBanner(true);
    // Count completed steps from saved onboarding data
    try {
      const raw = localStorage.getItem("grs_onboarding_v1");
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, unknown>;
        if (saved.role === "coach") {
          let steps = 0;
          const cIntents = saved.cIntents as unknown[] | undefined;
          const c2 = saved.c2 as Record<string, unknown> | undefined;
          const c3 = saved.c3 as Record<string, unknown> | undefined;
          if (cIntents?.length) steps++;
          if (c2?.teamName || c2?.province) steps++;
          if (c3?.teamStory || c3?.whatWouldChange) steps++;
          setOnboardingProgress(steps);
        }
      }
    } catch {}
  }, [user?.coach_onboarding_completed]);

  // Write coach profile snapshot so THUTO can give personalised advice
  useEffect(() => {
    if (!token) return;
    api
      .get("/profile")
      .then((res) => {
        const raw  = res.data ?? {};
        const prof = raw.profile ?? {};
        localStorage.setItem(
          "thuto_page_data",
          JSON.stringify({
            page:              "coach_hub",
            sport:             raw.sport  ?? "football",
            province:          raw.province ?? "",
            country:           raw.country  ?? "",
            is_verified:       !!raw.is_verified,
            has_photo:         !!(raw.photo_url ?? prof.photo_url),
            has_bio:           !!(prof.bio),
            club:              prof.club ?? raw.club ?? "",
            coaching_level:    prof.coaching_level ?? "",
            years_experience:  prof.years_experience ?? null,
          })
        );

        // Show WhatsApp banner once for coaches with no phone number
        const missingPhone = !raw.phone && !raw.whatsapp_number;
        const phoneDismissed = localStorage.getItem("grs_coach_phone_nudge_dismissed");
        if (!phoneDismissed && missingPhone) setShowPhoneBanner(true);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token) return;
    if (user?.role !== "coach") return;
    api.get("/coach/gift-cards/unlock-status")
      .then((r) => {
        // open_card_id is non-null when coach has a draft/in_review/live card
        if (r.data?.open_card_id) return;
        try {
          const dismissedUntil = parseInt(
            localStorage.getItem("grs_support_notice_dismissed_until") ?? "0",
            10
          );
          if (Date.now() < dismissedUntil) return;
        } catch {}
        setShowSupportNotice(true);
      })
      .catch(() => {});
  }, [token, user?.role]);

  useEffect(() => {
    if (!token) return;
    api.get('/coach/vouch-requests')
      .then((res) => {
        const _r = res.data?.data ?? res.data;
        const list = Array.isArray(_r) ? _r : [];
        setVouchPending(list.filter((v: { status?: string }) => v.status === 'pending').length);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token) return;
    api.get('/coach/consents')
      .then((res) => {
        const _r = res.data?.data ?? res.data;
        const list = Array.isArray(_r) ? _r : [];
        setMissingConsents(
          list.filter((m: { effective_status?: string }) => m.effective_status === 'missing').length
        );
      })
      .catch(() => {});
  }, [token]);

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>

      {/* Header */}
      <header style={{
        backgroundColor: "#fff",
        borderBottom: "1px solid #e5e5e5",
        position: "sticky", top: 0, zIndex: 40,
      }}>
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "0 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 56 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, color: "#111" }}>Coach Hub</div>
              <div style={{ fontSize: 11, color: "#6b7280" }}>
                Welcome back{user?.name ? `, ${user.name}` : ""}
              </div>
            </div>
            <Link href="/coach/notifications" style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "7px 14px", borderRadius: 10,
              backgroundColor: "#f3f4f6", fontSize: 12, fontWeight: 600,
              color: "#374151", textDecoration: "none",
            }}>
              <Bell size={14} /> Alerts
            </Link>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "20px 16px 56px" }}>

        {/* Onboarding banner — shown until user completes or dismisses */}
        {showOnboardingBanner && (
          <div
            style={{
              background: "#e6efe8",
              border: "1px solid #1a5c2a",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 16,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#1a5c2a", fontSize: 13, fontWeight: 700 }}>
                Finish setting up your team ({onboardingProgress} of 3)
              </div>
              <div style={{ color: "#2f5a35", fontSize: 11.5, marginTop: 2, lineHeight: 1.4 }}>
                Tell us what your team needs so we can connect you with players, teams and sponsors.
              </div>
              <Link
                href="/onboarding?role=coach"
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#1a5c2a",
                  color: "#fff",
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
                localStorage.setItem("grs_onboarding_dismissed", "true");
                setShowOnboardingBanner(false);
              }}
              style={{
                color: "#6b7280",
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

        {/* Live match CTA */}
        <div className="mb-6">
          <DarkCTA
            href="/coach/live-match"
            icon={Play}
            iconColor="#f0b429"
            title="Live Match"
            sub="Start real-time match management"
          />
        </div>

        {/* WhatsApp number nudge — shown once for coaches with no phone */}
        {showPhoneBanner && (
          <div
            style={{
              background: "#0d2e1a",
              border: "1px solid #25a244",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 16,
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
                Get match alerts, squad updates and THUTO coaching messages directly on WhatsApp.
              </div>
              <a
                href="/coach/profile#phone"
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
              </a>
            </div>
            <button
              onClick={() => {
                localStorage.setItem("grs_coach_phone_nudge_dismissed", "1");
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
              background: "#e6efe8",
              border: "1px solid #1a5c2a",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 16,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#1a5c2a", fontSize: 13, fontWeight: 700 }}>
                Team Support Card
              </div>
              <div style={{ color: "#2f5a35", fontSize: 11.5, marginTop: 2, lineHeight: 1.4 }}>
                Need kit, transport or fees for your team? Create a Team Support Card and ask your community. Supporters pay you or your club directly. GRS never holds the money. You need a verified coach profile.
              </div>
              <Link
                href="/coach/gift-cards"
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#1a5c2a",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "6px 14px",
                  borderRadius: 8,
                  textDecoration: "none",
                }}
              >
                Create team card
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
                color: "#6b7280",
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

        {/* WhatsApp — connect to THUTO on WhatsApp */}
        <div style={{ marginBottom: 24 }}>
          <WaButton label="Chat with THUTO on WhatsApp" showQr={false} text="MENU" />
        </div>

        {/* ── 1. Squad & Players ─────────────────────────────────────── */}
        <SectionLabel>1 · Squad &amp; Players</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <HubCard href="/coach/squad"              icon={Users}       iconBg="#dcfce7" iconColor="#16a34a" label="My Squad"              desc="Players · injuries · fatigue · chemistry" badge="core" />
          <HubCard href="/coach/registered-players" icon={UserCheck}   iconBg="#f0fdf4" iconColor="#1a5c2a" label="Player Registry"        desc="Register players · build talent passports" badge="new" />
          <HubCard href="/coach/scouting"           icon={UserSearch}  iconBg="#fef3c7" iconColor="#d97706" label="Scouting & Recruitment" desc="Discover players · track targets" />
          <HubCard href="/coach/consents"           icon={ShieldCheck} iconBg="#ede9fe" iconColor="#7c3aed" label="Consents"               desc="Guardian consent tracking for under-18 players" badge={missingConsents > 0 ? `${missingConsents} missing` : undefined} />
        </div>

        {/* ── 2. Match & Tactics ─────────────────────────────────────── */}
        <SectionLabel>2 · Match &amp; Tactics</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <HubCard href="/coach/schedule"       icon={CalendarDays}  iconBg="#dcfce7" iconColor="#1a5c2a" label="Schedule"          desc="Matches, training and tournaments"      badge="new"  />
          <HubCard href="/coach/matches"        icon={ListOrdered}   iconBg="#f0fdf4" iconColor="#1a5c2a" label="Match Record"       desc="Log results · match history"            badge="core" />
          <HubCard href="/coach/tactics/board"  icon={Layers}        iconBg="#dbeafe" iconColor="#2563eb" label="Intelligence Board" desc="XG map, formations & drag"               badge="new" />
          <HubCard href="/coach/set-pieces"     icon={Video}         iconBg="#fdf4ff" iconColor="#a21caf" label="Set Pieces"         desc="Clip analysis + scoring lab"             badge="ai" />
          <HubCard href="/coach/video-analysis" icon={Eye}           iconBg="#fee2e2" iconColor="#dc2626" label="Video Analysis"     desc="Match Eye · Drill · General · Player"    badge="ai" />
          <HubCard href="/coach/tactics/learn"  icon={GraduationCap} iconBg="#f0fdf4" iconColor="#1a5c2a" label="Tactics Academy"   desc="Formations, principles & badges"         badge="new" />
        </div>

        {/* ── 3. Training ────────────────────────────────────────────── */}
        <SectionLabel>3 · Training</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <HubCard href="/coach/training-plans"   icon={Calendar}      iconBg="#dcfce7" iconColor="#16a34a" label="Training Plans"         desc="Build & assign plans to your squad"             badge="core" />
          <HubCard href="/coach/field-assessment" icon={ClipboardList} iconBg="#f0fdf4" iconColor="#1a5c2a" label="Fitness Tests"           desc="Speed, jump, Yo-Yo & agility benchmarks"        badge="new" />
          <HubCard href="/coach/skill-drills"     icon={Star}          iconBg="#fefce8" iconColor="#ca8a04" label="Technical Ratings"       desc="Rate squad on 6 skills — updates radar chart"   badge="new" />
          <HubCard href="/coach/assess-player"    icon={UserCheck}     iconBg="#f0fdf4" iconColor="#1a5c2a" label="Drill Recording"         desc="Film a drill · get AI technique feedback"        />
        </div>

        {/* ── 4. Network & Videos ────────────────────────────────────── */}
        <SectionLabel>4 · Network &amp; Videos</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <HubCard href="/arena"                     icon={Globe}        iconBg="#dbeafe" iconColor="#2563eb" label="The Arena"        desc="Professional sports network"                      />
          <HubCard href="/arena/recruitment"         icon={UserSearch}   iconBg="#ede9fe" iconColor="#7c3aed" label="Talent Board"     desc="Open positions & talent wants"                    />
          <HubCard href="/coach/match-videos"        icon={Clapperboard} iconBg="#f0fdf4" iconColor="#1a5c2a" label="Video Hub"        desc="Upload · library · share with parents & players"  badge="new" />
          <HubCard href="/coach/marketplace-profile" icon={ShoppingBag}  iconBg="#fef3c7" iconColor="#d97706" label="My Coach Profile" desc="Rates · credentials · assessment requests"        badge="new" />
          <HubCard href="/coach/claim-club"         icon={Shield}       iconBg="#dcfce7" iconColor="#1a5c2a" label="Claim My Club"       desc="Link your account to your club in the directory"  badge="new" />
          <HubCard href="/coach/poster"              icon={Newspaper}    iconBg="#fef9c3" iconColor="#ca8a04" label="My Poster"            desc="GRS SPORT TIMES newspaper-style poster"           badge="new" />
          <HubCard href="/coach/team-interest"       icon={Handshake}    iconBg="#f0fdf4" iconColor="#1a5c2a" label="Interested people"    desc="People who want to help your team" />
        </div>

        {/* ── 5. School Programme ────────────────────────────────────── */}
        <SectionLabel>5 · School Programme</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <HubCard href="/school-hub" icon={School} iconBg="#f0fdf4" iconColor="#1a5c2a" label="School Hub" desc="Teams · fixtures · NASH leagues · notices" badge="nash" />
        </div>

        {/* ── 6. Sponsorship ─────────────────────────────────────────────── */}
        <SectionLabel>6 · Sponsorship</SectionLabel>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          <HubCard href="/sponsorships/new?type=team" icon={Heart}      iconBg="#fce7f3" iconColor="#be185d" label="Create Team Case" desc="Start a new team sponsorship case"                              badge="new" />
          <HubCard href="/account/cases"             icon={FolderOpen} iconBg="#f0fdf4" iconColor="#1a5c2a" label="My Cases"          desc="Draft · live · continue editing your open cases"                     />
          <HubCard href="/coach/vouch-requests"      icon={BadgeCheck} iconBg="#fef3c7" iconColor="#d97706" label="Vouch Requests"    desc="Players who asked you to vouch for their case"  badge={vouchPending > 0 ? `${vouchPending} pending` : undefined} />
          <HubCard href="/coach/cards"               icon={FileImage}  iconBg="#fef9c3" iconColor="#ca8a04" label="Ask for Help"      desc="Make a sponsorship card to share on WhatsApp or print"          badge="new" />
          <HubCard href="/coach/gift-cards"          icon={Users}      iconBg="#dbeafe" iconColor="#2563eb" label="Team Support Card" desc="Community Support Card for your team — kit, balls, transport"    badge="new" />
        </div>

        {/* ── More Tools ─────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
          <button
            onClick={() => setMoreOpen(v => !v)}
            className="w-full flex items-center justify-between px-4 py-3 bg-none border-none cursor-pointer hover:bg-gray-50 transition-colors"
          >
            <span className="text-xs font-black uppercase tracking-[0.18em] text-gray-400 flex items-center gap-2">
              <span className="inline-block w-4 h-px bg-gray-300" />
              More Tools
            </span>
            {moreOpen ? <ChevronUp size={16} color="#9ca3af" /> : <ChevronDown size={16} color="#9ca3af" />}
          </button>
          {moreOpen && (
            <div className="px-4 pb-4 pt-1 border-t border-gray-100">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                <HubCard href="/coach/futurefit"     icon={Zap}  iconBg="#fef3c7" iconColor="#d97706" label="FutureFit"      desc="Player development projections & potential" />
                <HubCard href="/coach/video-library" icon={Film} iconBg="#f0fdf4" iconColor="#1a5c2a" label="Video Library"  desc="Browse & manage all uploaded footage" />
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
