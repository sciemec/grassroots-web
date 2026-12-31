"use client";
// src/app/admin/page.tsx
// Admin Hub — card-based feature dashboard

import Link from "next/link";
import { useEffect, useState } from "react";
import { SHOW_STREAM_CONTROL } from "@/lib/admin-features";
import { useAuthStore } from "@/lib/auth-store";
import {
  Users, ShieldCheck, Search, CreditCard, BarChart3, Megaphone,
  Film, Bell, Database, MessageSquare, Building2, Radio, Activity,
  Smartphone, Sparkles, Trophy, Globe, UserCircle, Target,
  Settings, Lock, Flag, TrendingUp, Heart, Clock, Handshake, Link2, BadgeCheck, CheckCircle2, Gift,
} from "lucide-react";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

function KitCatalogueCard() {
  const token = useAuthStore((s) => s.token);
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`${BASE}/admin/kit-catalogue`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((j) => {
        setActiveCount(j.active_count ?? null);
        setLastUpdated(j.last_updated ?? null);
      })
      .catch(() => {});
  }, [token]);

  const isOutOfDate =
    lastUpdated !== null &&
    Date.now() - new Date(lastUpdated).getTime() > 30 * 24 * 60 * 60 * 1000;

  return (
    <Link href="/admin/kit-catalogue" style={{ textDecoration: "none" }}>
      <div style={{
        backgroundColor: "#fff", borderRadius: 14, padding: "14px 14px 12px",
        border: "1px solid #e5e5e5", display: "flex", flexDirection: "column", gap: 8,
        height: "100%", cursor: "pointer", transition: "box-shadow 0.15s",
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10, backgroundColor: "#f3f4f6",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M3 3h6.5l7.5 7.5-6.5 6.5L3 9.5V3z" stroke="#6b7280" strokeWidth="1.5" strokeLinejoin="round"/>
            <circle cx="7.5" cy="7.5" r="1.25" fill="#6b7280"/>
          </svg>
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#111", marginBottom: 2 }}>Kit Catalogue</div>
          <div style={{ fontSize: 11, color: "#9ca3af", lineHeight: 1.4 }}>
            {activeCount !== null ? `${activeCount} active item${activeCount !== 1 ? "s" : ""}` : "Kit items & prices for the wizard"}
          </div>
          {lastUpdated && (
            <div style={{ fontSize: 10, color: "#9ca3af", marginTop: 3 }}>
              Last updated {new Date(lastUpdated).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </div>
          )}
          {isOutOfDate && (
            <div style={{
              fontSize: 10, color: "#b45309", backgroundColor: "#fffbeb",
              border: "1px solid #fde68a", borderRadius: 6, padding: "2px 6px",
              marginTop: 4, display: "inline-block",
            }}>
              Prices may be out of date
            </div>
          )}
        </div>
        <div style={{
          marginTop: "auto", fontSize: 11, fontWeight: 600, color: "#1a5c2a",
        }}>
          Edit prices →
        </div>
      </div>
    </Link>
  );
}

const GRS_GREEN = "#1a5c2a";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 800, color: "#9ca3af",
      textTransform: "uppercase", letterSpacing: "0.08em",
      marginBottom: 10, marginTop: 4,
    }}>
      {children}
    </div>
  );
}

function HubCard({
  href, icon: Icon, label, desc, accent = false,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  desc: string;
  accent?: boolean;
}) {
  return (
    <Link href={href} style={{ textDecoration: "none" }}>
      <div style={{
        backgroundColor: "#fff",
        borderRadius: 14,
        padding: "14px 14px 12px",
        border: `1px solid ${accent ? "#bbf7d0" : "#e5e5e5"}`,
        display: "flex", flexDirection: "column", gap: 8,
        height: "100%", cursor: "pointer",
        transition: "box-shadow 0.15s",
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          backgroundColor: accent ? "#dcfce7" : "#f3f4f6",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <Icon size={17} color={accent ? GRS_GREEN : "#6b7280"} />
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#111", marginBottom: 2 }}>{label}</div>
          <div style={{ fontSize: 11, color: "#9ca3af", lineHeight: 1.4 }}>{desc}</div>
        </div>
      </div>
    </Link>
  );
}

export default function AdminDashboardPage() {
  const user = useAuthStore((s) => s.user);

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
              <div style={{ fontWeight: 800, fontSize: 16, color: "#111" }}>
                Admin Console
              </div>
              <div style={{ fontSize: 11, color: "#6b7280" }}>
                {user?.name ?? "Administrator"} · Root Access
              </div>
            </div>
            <Link href="/admin/health" style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "7px 14px", borderRadius: 10,
              backgroundColor: "#f3f4f6", border: "none",
              fontSize: 12, fontWeight: 600, color: "#374151",
              textDecoration: "none",
            }}>
              <Activity size={14} /> System Health
            </Link>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "20px 16px 56px" }}>

        {/* ── Sponsorships ──────────────────────────────────────────────── */}
        <SectionLabel>Athlete Sponsorships</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/admin/sponsorships"           icon={Handshake} label="Sponsorship Cases"      desc="Review, approve & moderate athlete sponsorship cases" accent />
          <HubCard href="/admin/gift-cards"             icon={Gift}      label="Gift Cards"             desc="Community Support Cards: review, verify payee, approve" />
          <KitCatalogueCard />
          <HubCard href="/admin/reward-tiers"           icon={Trophy}    label="Reward Tiers"           desc="Bronze–Diamond tiers and thank-you templates" />
          <HubCard href="/admin/introductions"          icon={Link2}     label="Introduction Requests"  desc="Manage sponsor–athlete connection requests" />
          <HubCard href="/admin/agreements"             icon={Link2}     label="Agreements"             desc="All sponsorship agreement terms and statuses" />
          <HubCard href="/admin/sponsors"               icon={Heart}     label="Sponsor Profiles"       desc="Verify and manage sponsor accounts" />
          <HubCard href="/admin/payee-details"            icon={BadgeCheck} label="Payee Verification"    desc="Verify payee account details before cases go live" />
          <HubCard href="/admin/contributions"          icon={CheckCircle2} label="Contributions"       desc="Verify sponsor payments — builds public accountability record" />
          <HubCard href="/admin/disbursements/overdue"  icon={Clock}     label="Overdue Proofs"         desc="Paid disbursements awaiting receipt upload" />
          <HubCard href="/sponsorships"                 icon={Globe}     label="Browse Sponsorships"    desc="View the public sponsorship listing" />
        </div>

        {/* ── 1. User Management ────────────────────────────────────────── */}
        <SectionLabel>1 · User Management</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/admin/users"          icon={Users}      label="Users"             desc="All accounts, roles & access"      accent />
          <HubCard href="/admin/verifications"  icon={ShieldCheck} label="Verifications"    desc="Identity queue & document review"  />
          <HubCard href="/admin/scout-requests" icon={Search}     label="Scout Requests"    desc="Accreditation & contact approvals" />
          <HubCard href="/admin/player-preview"     icon={Sparkles} label="Player Preview"      desc="Preview player profiles as admin"  />
          <HubCard href="/admin/coach-credentials" icon={Lock}     label="Coach Credentials"  desc="Review & verify coaching badges"   />
          <HubCard href="/admin/club-claims"       icon={ShieldCheck} label="Club Claims"       desc="Approve coaches claiming their clubs" />
          <HubCard href="/admin/join-requests"    icon={Users}      label="Join Requests"     desc="Player requests to join Arena clubs"  />
          <HubCard href="/admin/arena-approvals"  icon={Flag}       label="Arena Approvals"   desc="Approve clubs &amp; talent listings before they go live" accent />
        </div>

        {/* ── 2. Revenue & Subscriptions ───────────────────────────────── */}
        <SectionLabel>2 · Revenue &amp; Subscriptions</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/admin/subscriptions" icon={CreditCard}  label="Subscriptions"     desc="Billing, plans & Stripe dashboard" accent />
          <HubCard href="/admin/stats"         icon={BarChart3}   label="Platform Stats"    desc="Users, sessions & engagement"      />
          <HubCard href="/admin/engagement"    icon={TrendingUp}  label="Engagement"        desc="Sponsor dashboard — live & 14-day KPIs" />
          <HubCard href="/notifications"       icon={Bell}        label="Push Notifications" desc="Send FCM alerts to all users"     />
          <HubCard href="/admin/talent-database" icon={Database}    label="Talent Database"   desc="Registered players — profile & scout status" />
        </div>

        {/* ── 3. Safeguarding & Partners ───────────────────────────────── */}
        <SectionLabel>3 · Safeguarding &amp; Partners</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/admin/partners"         icon={Building2}    label="Verified Partners"    desc="Review & approve partner applications"  accent />
          <HubCard href="/admin/contact-requests" icon={MessageSquare} label="Contact Requests"   desc="Moderate requests before guardians see them" />
          <HubCard href="/admin/consents"         icon={ShieldCheck}  label="Paper Consents"       desc="Review & approve signed paper consent forms" />
        </div>

        {/* ── 4. Content & Community ───────────────────────────────────── */}
        <SectionLabel>4 · Content &amp; Community</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/admin/announcements" icon={Megaphone}    label="Announcements"    desc="Platform notices & broadcasts"     accent />
          <HubCard href="/admin/fan-hub"       icon={Film}         label="Fan Hub Mod"      desc="Review, approve & remove videos"   />
          <HubCard href="/admin/whatsapp"         icon={MessageSquare} label="WhatsApp"        desc="Bot config & message logs"         />
          <HubCard href="/admin/whatsapp-replies" icon={MessageSquare} label="WA Replies"     desc="Every inbound message from players"  />
          <HubCard href="/admin/community"     icon={Building2}    label="Community"        desc="Clubs, schools & league oversight" />
          <HubCard href="/admin/tournaments/munhumutapa-2026" icon={Trophy} label="Tournaments" desc="Munhumutapa Cup & fixtures"   />
          <HubCard href="/admin/reports"       icon={Flag}         label="Comment Reports"  desc="Review & moderate flagged comments" />
        </div>

        {/* ── 4. Platform & Infrastructure ─────────────────────────────── */}
        <SectionLabel>4 · Platform &amp; Infrastructure</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/admin/health"  icon={Activity}   label="System Health"    desc="API status, uptime & errors"       accent />
          {SHOW_STREAM_CONTROL && <HubCard href="/admin/stream" icon={Radio} label="Stream Control" desc="Live broadcast management" />}
          <HubCard href="/admin/pwa"     icon={Smartphone} label="PWA Stats"        desc="Install rates & offline usage"     />
          <HubCard href="/settings"      icon={Settings}   label="Settings"         desc="Platform configuration"            />
        </div>

        {/* ── 5. View as User ──────────────────────────────────────────── */}
        <SectionLabel>5 · View as User</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          <HubCard href="/player" icon={UserCircle} label="Player Hub"  desc="Experience the player dashboard"   accent />
          <HubCard href="/coach"  icon={Users}      label="Coach Hub"   desc="Experience the coach dashboard"    />
          <HubCard href="/scout"  icon={Target}     label="Scout Hub"   desc="Experience the scout console"      />
          <HubCard href="/fan"    icon={Trophy}     label="Fan Hub"     desc="Experience the fan dashboard"      />
          <HubCard href="/arena"  icon={Globe}      label="The Arena"   desc="Monitor the social feed"           />
        </div>

      </div>
    </div>
  );
}
