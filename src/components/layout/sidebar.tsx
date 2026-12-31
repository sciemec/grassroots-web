// src/components/layout/sidebar.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home, Target, Dumbbell, TrendingUp, TrendingDown, IdCard,
  Users, BookOpen, UserSearch, Heart, Settings,
  Activity, Video, Camera, Award, LogOut, Menu, X,
  BarChart3, Medal, Globe, Trophy, Briefcase,
  Crosshair, GraduationCap, CreditCard, Zap, Move, Flag, Shuffle, Send, Shield, Brain,
  Bell, User, Calendar, Star, DollarSign, CheckSquare, ClipboardList, MessageCircle, MessageSquare,
  Flame, ListChecks, Swords, Mic, Library, Clapperboard, ShoppingBag,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { SHOW_STREAM_CONTROL } from "@/lib/admin-features";
import { useAuthStore } from "@/lib/auth-store";
import { useStreakStore } from "@/lib/streak-store";
import { getSportFeatures, type SportFeatures } from "@/config/sports";
import { NotificationBell } from "@/components/layout/notification-bell";

// ── Feature flags — set false to hide features without deleting code ────────
const FEATURES = {
  biometrics:   false,
  drills:       true,
  passport:     true,
  arena:        true,
  worldCup:     true,
  successEngine:false,
  nutrition:    false,
  trainingPlan: false,
  fanHub:       false,
  businessHub:  false,
};

interface NavItem {
  href:        string;
  label:       string;
  icon:        React.ReactNode;
  roles:       string[];
  feature?:      keyof typeof FEATURES;
  sportFeature?: keyof SportFeatures;      // hide when sport doesn't have this feature flag
}

const NAV_ITEMS: NavItem[] = [
  // ── Everyone ──────────────────────────────────────────────────────────────
  { href: "/",                  label: "Home",            icon: <Home size={18} />,        roles: ["player","athlete","coach","scout","fan","admin"] },

  // ── Player ────────────────────────────────────────────────────────────────
  { href: "/player",            label: "Player Hub",      icon: <Home size={18} />,        roles: ["player"],                   },
  { href: "/player/ai-coach",   label: "AI Coach",        icon: <BookOpen size={18} />,    roles: ["player"],                   },
  { href: "/player/showcase",   label: "My Showcase",     icon: <Award size={18} />,       roles: ["player"],                   },
  { href: "/player/biomechanics", label: "Movement Scan",  icon: <Activity size={18} />,    roles: ["player"],                   },
  { href: "/player/nutrition",         label: "Nutrition",       icon: <TrendingUp size={18} />, roles: ["player"] },
  { href: "/player/nutrition/guides",  label: "Nutrition Guides",icon: <BookOpen size={18} />,   roles: ["player"] },
  { href: "/warmup",               label: "Warm-Up",           icon: <Dumbbell size={18} />,  roles: ["player"]                    },
  { href: "/player/drills",       label: "My Drills",       icon: <Dumbbell size={18} />,    roles: ["player"], feature: "drills"    },
  { href: "/player/drills/guides", label: "Drill Guides",    icon: <BookOpen size={18} />,    roles: ["player"], feature: "drills"    },
  { href: "/player/talent-id",  label: "Talent ID",       icon: <Target size={18} />,      roles: ["player"], feature: "passport"  },
  { href: "/player/passport",   label: "Talent Passport", icon: <IdCard size={18} />,      roles: ["player"], feature: "passport"  },
  { href: "/player/vault",      label: "Highlight Vault", icon: <Video size={18} />,       roles: ["player"], feature: "passport"  },
  { href: "/player/position-fit",label:"Position Finder", icon: <Crosshair size={18} />,   roles: ["player"], feature: "biometrics" },
  { href: "/player/sprint",      label: "Sprint Analyzer",    icon: <Zap size={18} />,     roles: ["player"], sportFeature: "sprintAnalyzer" },
  { href: "/player/shooting",    label: "Shooting Analyzer",  icon: <Target size={18} />,  roles: ["player"], sportFeature: "skillAnalyzers" },
  { href: "/player/first-touch", label: "First Touch",         icon: <Move size={18} />,   roles: ["player"], sportFeature: "skillAnalyzers" },
  { href: "/player/dribbling",   label: "Dribbling Analyzer",  icon: <Shuffle size={18} />,roles: ["player"], sportFeature: "skillAnalyzers" },
  { href: "/player/passing",     label: "Passing Analyzer",    icon: <Send size={18} />,   roles: ["player"], sportFeature: "skillAnalyzers" },
  { href: "/player/tackling",    label: "Tackling Analyzer",   icon: <Shield size={18} />, roles: ["player"], sportFeature: "skillAnalyzers" },
  { href: "/player/scholarship-reel", label: "Scholarship Reel", icon: <Video size={18} />, roles: ["player"], feature: "passport" },
  { href: "/player/academics",   label: "My Academics",  icon: <BookOpen size={18} />,      roles: ["player"] },
  { href: "/player/pathway",     label: "My Pathway",    icon: <GraduationCap size={18} />, roles: ["player"] },
  { href: "/player/subscription", label: "Subscription",  icon: <CreditCard size={18} />,    roles: ["player"] },
  { href: "/player/tactics",     label: "Tactics Learning", icon: <Brain size={18} />,       roles: ["player"], sportFeature: "tacticsLearning" },
  { href: "/parent/dashboard",   label: "Parent Hub",    icon: <Heart size={18} />,         roles: ["player"] },

  // ── Athlete (multi-sport) ─────────────────────────────────────────────────
  { href: "/athlete/scan",      label: "Biometric Scan",  icon: <Activity size={18} />,    roles: ["athlete"], feature: "biometrics" },
  { href: "/athlete/vault",     label: "Video Vault",     icon: <Video size={18} />,       roles: ["athlete"], feature: "passport"  },
  { href: "/athlete/passport",  label: "Talent Passport", icon: <IdCard size={18} />,      roles: ["athlete"], feature: "passport"  },

  // ── Coach ─────────────────────────────────────────────────────────────────
  { href: "/coach",                    label: "Coach Hub",        icon: <BookOpen size={18} />,    roles: ["coach"]          },
  { href: "/coach/squad",              label: "My Squad",         icon: <Users size={18} />,       roles: ["coach"]          },
  { href: "/coach/registered-players", label: "Player Registry",  icon: <Target size={18} />,      roles: ["coach"]          },
  { href: "/coach/live-match",         label: "Live Match",       icon: <Flame size={18} />,       roles: ["coach"]          },
  { href: "/coach/matches",            label: "Matches",          icon: <Calendar size={18} />,    roles: ["coach"]          },
  { href: "/coach/set-pieces",         label: "Set Pieces",       icon: <Flag size={18} />,        roles: ["coach"],          sportFeature: "setpieces" },
  { href: "/coach/video-analysis",     label: "Video Analysis",   icon: <Video size={18} />,       roles: ["coach"]          },
  { href: "/coach/drill-library",      label: "Drill Library",    icon: <Dumbbell size={18} />,    roles: ["coach"]          },
  { href: "/coach/training-plans",     label: "Training Plans",   icon: <ClipboardList size={18} />, roles: ["coach"]        },
  { href: "/warmup",                   label: "Warm-Up",          icon: <Dumbbell size={18} />,     roles: ["coach"]        },
  { href: "/coach/injury-hub",         label: "Injury Hub",       icon: <Activity size={18} />,    roles: ["coach"]          },
  { href: "/coach/fatigue",            label: "Fatigue Monitor",  icon: <TrendingDown size={18} />, roles: ["coach"]         },
  { href: "/coach/recruitment",        label: "Recruitment",      icon: <UserSearch size={18} />,  roles: ["coach"]          },
  { href: "/coach/scouting",           label: "Scouting",         icon: <UserSearch size={18} />,  roles: ["coach"]          },
  { href: "/coach/stats",              label: "Team Stats",       icon: <BarChart3 size={18} />,   roles: ["coach"]          },
  { href: "/coach/tactical-analysis",  label: "Tactical Analysis",icon: <Swords size={18} />,      roles: ["coach"]          },
  { href: "/coach/match-videos",        label: "Match Videos",     icon: <Clapperboard size={18} />, roles: ["coach","admin"] },
  { href: "/coach/video-library",      label: "Video Library",    icon: <Library size={18} />,     roles: ["coach","admin"]  },
  { href: "/coach/success",            label: "Success Tracker",  icon: <Award size={18} />,       roles: ["coach"]          },
  { href: "/coach/marketplace-profile", label: "Coach Marketplace",icon: <ShoppingBag size={18} />, roles: ["coach"]          },
  { href: "/coach/vouch-requests",     label: "Vouch Requests",   icon: <CheckSquare size={18} />, roles: ["coach"]          },
  { href: "/coach/notifications",      label: "Notifications",    icon: <Bell size={18} />,        roles: ["coach"]          },

  // ── Sponsorships ──────────────────────────────────────────────────────────
  { href: "/sponsorships",              label: "Sponsorships",      icon: <Briefcase size={18} />, roles: ["player","athlete","coach","scout","fan","admin"] },
  { href: "/sponsor/dashboard",         label: "Sponsor Dashboard", icon: <Send size={18} />,      roles: ["player","athlete","coach","scout","fan"]         },
  { href: "/sponsor/profile",           label: "Sponsor Profile",   icon: <User size={18} />,      roles: ["player","athlete","coach","scout","fan"]         },
  { href: "/sponsorships/new",          label: "Post a Case",       icon: <Star size={18} />,      roles: ["coach","player"]                                  },
  { href: "/account/cases",             label: "My Cases",           icon: <Briefcase size={18} />, roles: ["coach","player"]                                  },

  // ── Scout ─────────────────────────────────────────────────────────────────
  { href: "/scout/discover",    label: "Discover Talent", icon: <UserSearch size={18} />,  roles: ["scout"], feature: "passport"  },
  { href: "/scout/reports",     label: "Scouting Reports",icon: <BarChart3 size={18} />,   roles: ["scout"], feature: "passport"  },
  { href: "/scout/shortlist",   label: "My Shortlist",    icon: <Heart size={18} />,       roles: ["scout"], feature: "passport"  },

  // ── Fan ───────────────────────────────────────────────────────────────────
  { href: "/community",         label: "Discover Stars",  icon: <Medal size={18} />,       roles: ["fan"],   feature: "passport"  },
  { href: "/talent-leaderboard",label: "Leaderboard",     icon: <Award size={18} />,       roles: ["fan","scout","coach"], feature: "passport" },

  // ── Admin ─────────────────────────────────────────────────────────────────
  { href: "/admin",                  label: "Admin Hub",       icon: <Home size={18} />,          roles: ["admin"] },
  { href: "/admin/users",            label: "Users",           icon: <Users size={18} />,         roles: ["admin"] },
  { href: "/admin/fan-hub",          label: "Fan Hub Mod",     icon: <Video size={18} />,         roles: ["admin"] },
  { href: "/admin/announcements",    label: "Announcements",   icon: <Bell size={18} />,          roles: ["admin"] },
  { href: "/admin/scout-requests",   label: "Scout Requests",  icon: <UserSearch size={18} />,    roles: ["admin"] },
  { href: "/admin/verifications",    label: "Verifications",   icon: <CheckSquare size={18} />,   roles: ["admin"] },
  { href: "/admin/reports",          label: "Content Reports", icon: <Flag size={18} />,          roles: ["admin"] },
  { href: "/admin/subscriptions",    label: "Subscriptions",   icon: <CreditCard size={18} />,    roles: ["admin"] },
  { href: "/admin/tournaments",      label: "Tournaments",     icon: <Trophy size={18} />,        roles: ["admin"] },
  { href: "/admin/community",        label: "Community",       icon: <Globe size={18} />,         roles: ["admin"] },
  { href: "/admin/whatsapp",         label: "WhatsApp",        icon: <MessageCircle size={18} />, roles: ["admin"] },
  { href: "/admin/whatsapp-replies", label: "WA Replies",      icon: <MessageSquare size={18} />, roles: ["admin"] },
  { href: "/admin/introductions",    label: "Introductions",   icon: <Send size={18} />,          roles: ["admin"] },
  { href: "/admin/sponsorships",     label: "Sponsorships",    icon: <Briefcase size={18} />,     roles: ["admin"] },
  { href: "/admin/sponsors",         label: "Sponsors",        icon: <User size={18} />,          roles: ["admin"] },
  { href: "/admin/agreements",       label: "Agreements",      icon: <DollarSign size={18} />,    roles: ["admin"] },
  { href: "/admin/health",           label: "System Health",   icon: <Activity size={18} />,      roles: ["admin"] },
  ...(SHOW_STREAM_CONTROL ? [{ href: "/admin/stream", label: "Streaming", icon: <Video size={18} />, roles: ["admin"] }] : []),
  { href: "/admin/stats",            label: "Platform Stats",  icon: <BarChart3 size={18} />,     roles: ["admin"] },
  { href: "/school-hub",             label: "School Hub",      icon: <BookOpen size={18} />,      roles: ["admin"] },

  // ── Analyst ───────────────────────────────────────────────────────────────
  { href: "/analyst",                   label: "Analyst Hub",        icon: <BarChart3 size={18} />,   roles: ["analyst","admin","coach"] },
  { href: "/analyst/live-match",        label: "Live Collector",     icon: <Activity size={18} />,    roles: ["analyst","admin","coach"] },
  { href: "/analyst/team-biomechanics", label: "Team Biomechanics",  icon: <Zap size={18} />,         roles: ["analyst","admin","coach"] },
  { href: "/analyst/match-eye",         label: "Match Eye",          icon: <Video size={18} />,       roles: ["analyst","admin","coach"] },
  { href: "/analyst/xg-analysis",       label: "xG Analysis",        icon: <Target size={18} />,      roles: ["analyst","admin","coach"], sportFeature: "xgAnalysis" },
  { href: "/analyst/tactical-report",   label: "Tactical Report",    icon: <Crosshair size={18} />,   roles: ["analyst","admin","coach"] },
  { href: "/analyst/season",            label: "Season Intelligence", icon: <TrendingUp size={18} />,  roles: ["analyst","admin","coach"] },
  { href: "/analyst/commentary",        label: "Commentary Analysis", icon: <Mic size={18} />,          roles: ["analyst","admin","coach"] },

  // ── Shared: Arena + World Cup ─────────────────────────────────────────────
  { href: "/arena",             label: "The Arena",       icon: <Globe size={18} />,       roles: ["player","athlete","coach","scout","fan"], feature: "arena"   },
  { href: "/world-cup",         label: "🏆 World Cup",    icon: <Trophy size={18} />,      roles: ["player","athlete","coach","scout","fan"], feature: "worldCup"},

  // ── Guardian / Parent (any logged-in user can be a parent) ──────────────
  { href: "/parent/dashboard",   label: "Parent Hub",      icon: <Heart size={18} />,       roles: ["player","athlete","coach","scout","fan","admin"] },

  // ── Utilities ─────────────────────────────────────────────────────────────
  { href: "/settings",          label: "Settings",        icon: <Settings size={18} />,    roles: ["player","athlete","coach","scout","fan","admin"] },
];

const isFeatureEnabled = (feature?: keyof typeof FEATURES) =>
  !feature || FEATURES[feature] === true;

const LS_COLLAPSED_KEY = "gs_sidebar_collapsed";

export function Sidebar() {
  const pathname    = usePathname();
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const logout      = useAuthStore((s) => s.logout);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed]   = useState(false);
  const streakActive  = useStreakStore((s) => s.activeToday);
  const streakCount   = useStreakStore((s) => s.dailyStreak);
  const fetchStreak   = useStreakStore((s) => s.fetch);

  // Restore collapsed state from localStorage on mount
  useEffect(() => {
    try {
      setIsCollapsed(localStorage.getItem(LS_COLLAPSED_KEY) === "true");
    } catch { /* ignore */ }
  }, []);

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      try { localStorage.setItem(LS_COLLAPSED_KEY, String(!prev)); } catch { /* ignore */ }
      return !prev;
    });
  };

  useEffect(() => { setIsMobileOpen(false); }, [pathname]);

  // Fetch streak once when the sidebar mounts (only for players)
  useEffect(() => {
    if (user?.role === "player") fetchStreak();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  if (!hasHydrated) return null;

  const userRole  = user?.role || "fan";
  const userSport = (user as { sport?: string } | null)?.sport ?? "football";

  const visibleItems = NAV_ITEMS.filter(item =>
    item.roles.includes(userRole) &&
    isFeatureEnabled(item.feature) &&
    (!item.sportFeature || getSportFeatures(userSport)[item.sportFeature])
  );

  // Deduplicate by href
  const seen = new Set<string>();
  const dedupedItems = visibleItems.filter(item => {
    if (seen.has(item.href)) return false;
    seen.add(item.href);
    return true;
  });

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : (pathname?.startsWith(href) ?? false);

  const handleLogout = () => { logout(); router.push("/login"); };

  // Width classes
  const sidebarW = isCollapsed ? "w-14" : "w-64";
  const spacerW  = isCollapsed ? "w-14" : "w-64";

  return (
    <>
      {/* ── Mobile hamburger ──────────────────────────────────────────────── */}
      <button
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        className="md:hidden fixed top-4 left-4 z-50 p-2.5 bg-[#1a5c2a] text-white rounded-xl shadow-lg"
        aria-label="Open navigation menu"
      >
        {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* ── Desktop spacer — pushes page content right of the sidebar ─────── */}
      <div className={`hidden md:block shrink-0 transition-all duration-300 ${spacerW}`} />

      {/* ── Sidebar panel ────────────────────────────────────────────────── */}
      <aside
        className={`
          fixed top-0 left-0 z-40 h-screen bg-[#1a5c2a] text-white
          flex flex-col transition-all duration-300 ease-in-out shadow-xl overflow-hidden
          ${sidebarW}
          ${isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* Brand */}
        <div className={`border-b border-white/10 flex items-center ${isCollapsed ? "justify-center p-3.5" : "p-5"}`}>
          {isCollapsed ? (
            <Link href="/" onClick={() => setIsMobileOpen(false)} title="GrassRoots Sports">
              <span className="text-[#f0b429] font-black text-lg">G</span>
            </Link>
          ) : (
            <Link href="/" onClick={() => setIsMobileOpen(false)}>
              <h1 className="text-xl font-black tracking-tight">
                Grass<span className="text-[#f0b429]">Roots</span> Sports
              </h1>
              <p className="text-[9px] text-white/40 mt-0.5 tracking-wider">
                Identify · Nurture · Market
              </p>
            </Link>
          )}
        </div>

        {/* User info */}
        {user && (
          <div className={`border-b border-white/10 ${isCollapsed ? "p-2 flex justify-center" : "p-4"}`}>
            {isCollapsed ? (
              <div
                title={`${user.name} (${user.role}) — click to sign out`}
                onClick={handleLogout}
                className="w-9 h-9 rounded-full bg-[#f0b429]/20 flex items-center justify-center cursor-pointer hover:bg-[#f0b429]/40 transition-colors"
              >
                <span className="text-sm font-bold text-[#f0b429]">
                  {user.name?.charAt(0) ?? "U"}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#f0b429]/20 flex items-center justify-center shrink-0">
                  <span className="text-sm font-bold text-[#f0b429]">
                    {user.name?.charAt(0) ?? "U"}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{user.name}</p>
                  <p className="text-[10px] text-white/50 capitalize">{user.role}</p>
                </div>
                <NotificationBell />
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-all shrink-0"
                >
                  <LogOut size={15} />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Nav links */}
        <nav className="flex-1 overflow-y-auto py-4">
          <div className={`space-y-0.5 ${isCollapsed ? "px-1.5" : "px-3"}`}>
            {dedupedItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsMobileOpen(false)}
                title={isCollapsed ? item.label : undefined}
                className={`
                  flex items-center rounded-xl text-sm font-medium
                  transition-all duration-150
                  ${isCollapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5"}
                  ${isActive(item.href)
                    ? "bg-[#f0b429] text-[#1a5c2a] font-black"
                    : "text-white/80 hover:bg-white/10 hover:text-white"
                  }
                `}
              >
                {item.icon}
                {!isCollapsed && (
                  <>
                    <span>{item.label}</span>
                    {item.href === "/player" && streakCount > 0 && !streakActive && (
                      <span className="ml-auto w-2 h-2 rounded-full animate-pulse shrink-0"
                        style={{ backgroundColor: "#f97316" }} />
                    )}
                  </>
                )}
                {isCollapsed && item.href === "/player" && streakCount > 0 && !streakActive && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: "#f97316" }} />
                )}
              </Link>
            ))}
          </div>
        </nav>

        {/* Footer — collapse toggle + copyright */}
        <div className={`border-t border-white/10 ${isCollapsed ? "p-2 flex justify-center" : "p-4 flex items-center justify-between"}`}>
          {!isCollapsed && (
            <p className="text-[8px] text-white/25">© 2026 GrassRoots Sports</p>
          )}
          <button
            onClick={toggleCollapsed}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-all"
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </aside>

      {/* Overlay — closes sidebar on mobile tap-outside */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}
    </>
  );
}
