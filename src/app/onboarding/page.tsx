"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Shield, Search, Shirt, TrendingUp, GraduationCap, BarChart2,
  UserPlus, Target, Play, Heart, ChevronLeft, ChevronRight,
  Sparkles, Check, MessageCircle, Video, Loader2, User, Share2, Newspaper,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import { syncOnboardingAnswers, LS_KEY } from "@/lib/sync-onboarding";
import type { SavedOnboarding } from "@/lib/sync-onboarding";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

/**
 * Feature flag — OFF by default until bhora-ai endpoint is ready.
 * Set NEXT_PUBLIC_SOCIAL_CONSENT_ENABLED=true in Render env to activate.
 *
 * BACKEND ENDPOINT REQUIRED (Part B — bhora-ai):
 *   PATCH /api/v1/profile/social-consent
 *   Headers: Authorization: Bearer <token>
 *   Body:    { social_share_consent: boolean, consent_version: "v1-2026-12" }
 *   200:     { social_share_consent: boolean }
 *   Server sets social_share_consent_at and validates consent_version.
 *
 * Migration on users table (reversible, no backfill — existing users stay opted out):
 *   social_share_consent           boolean  NOT NULL DEFAULT false
 *   social_share_consent_at        timestamp nullable
 *   social_share_consent_version   varchar   nullable
 *   social_share_consent_by        varchar   nullable  -- guardian ref for minors
 *
 * COACH CONSENT SCOPE: covers the coach's own Arena posts and team story text only.
 * Any post or case that names or shows an identifiable under-18 player must NOT be
 * queued without that player's guardian's explicit consent — enforce this rule in
 * enqueueCase() and ArenaFeedController on the backend, NOT here.
 */
const SOCIAL_CONSENT_ENABLED =
  process.env.NEXT_PUBLIC_SOCIAL_CONSENT_ENABLED === "true";
const CONSENT_VERSION = "v1-2026-12";

// ── Types ──────────────────────────────────────────────────────────────────────

type PlayerIntent =
  | "club"
  | "scouted"
  | "kit"
  | "training"
  | "scholarship"
  | "progress";

type CoachIntent =
  | "players"
  | "kit"
  | "friendlies"
  | "video"
  | "courses"
  | "sponsors";

// ── Age / minor helpers ────────────────────────────────────────────────────────

/**
 * Returns true if age_group indicates a minor OR is unknown.
 * Unknown always defaults to minor for safety (brief §Minors).
 * Confirmed adult values: "18_25" | "26_plus".
 */
function isMinorOrUnknown(ag?: string | null): boolean {
  if (!ag) return true;
  return ag === "under_13" || ag === "13_17";
}

// ── Option data ────────────────────────────────────────────────────────────────

const POSITIONS = ["Goalkeeper", "Defender", "Midfielder", "Winger", "Striker"];
const COACH_AGE_GROUPS = ["U13", "U15", "U17", "U20", "Senior"];
const CURRENT_TEAM_OPTS = [
  "School team",
  "Local club",
  "Academy",
  "Church/community team",
  "No team yet",
];

const TARGET_LEVELS = [
  { value: "community",    label: "Community" },
  { value: "district",     label: "District" },
  { value: "provincial",   label: "Provincial" },
  { value: "national",     label: "National" },
  { value: "professional", label: "Professional" },
];

const AVAILABLE_FROM_OPTS = [
  { value: "now",               label: "Now" },
  { value: "next_month",        label: "Next month" },
  { value: "in_3_months",       label: "In 3 months" },
  { value: "in_6_months",       label: "In 6 months" },
  { value: "after_school_year", label: "After school year" },
];

const TRAINING_DAYS_OPTS = [
  { value: "1_2",   label: "1–2 days" },
  { value: "3_4",   label: "3–4 days" },
  { value: "5_6",   label: "5–6 days" },
  { value: "daily", label: "Every day" },
];
const ZW_PROVINCES = [
  "Bulawayo", "Harare", "Manicaland", "Mashonaland Central",
  "Mashonaland East", "Mashonaland West", "Masvingo",
  "Matabeleland North", "Matabeleland South", "Midlands",
];
const SQUAD_GENDERS = ["Boys", "Girls", "Mixed"];

// ── Primitive UI components ────────────────────────────────────────────────────

function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white rounded-2xl border border-gray-100 p-4 shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="text-xs font-semibold uppercase tracking-widest mt-5 mb-2"
      style={{ color: "#8a6a1f" }}
    >
      {children}
    </p>
  );
}

function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-4 py-2 rounded-full text-sm font-medium border transition-colors"
      style={
        selected
          ? { background: "#1a5c2a", color: "#fff", borderColor: "#1a5c2a" }
          : { background: "#fff", color: "#374151", borderColor: "#d1d5db" }
      }
    >
      {label}
    </button>
  );
}

function TextInput({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full h-[46px] px-3 rounded-[10px] border text-sm text-gray-800 outline-none focus:ring-1 focus:ring-[#1a5c2a] focus:border-[#1a5c2a] placeholder-gray-400 bg-white"
      style={{ borderColor: "#d4d4d0" }}
    />
  );
}

function TextArea({
  placeholder,
  value,
  onChange,
  rows = 3,
}: {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full px-3 py-2.5 rounded-[10px] border text-sm text-gray-800 outline-none focus:ring-1 focus:ring-[#1a5c2a] focus:border-[#1a5c2a] placeholder-gray-400 bg-white resize-none"
      style={{ borderColor: "#d4d4d0" }}
    />
  );
}

function SelectInput({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-[46px] px-3 rounded-[10px] border text-sm outline-none focus:ring-1 focus:ring-[#1a5c2a] bg-white"
      style={{ borderColor: "#d4d4d0", color: value ? "#1f2937" : "#9ca3af" }}
    >
      {placeholder && <option value="" disabled>{placeholder}</option>}
      {options.map((o) => (
        <option key={o} value={o}>{o}</option>
      ))}
    </select>
  );
}

function GoldBtn({
  children,
  onClick,
  disabled = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full h-14 rounded-2xl font-bold text-base transition-all disabled:opacity-50"
      style={{ background: "#c8962a", color: "#1a3a0a" }}
    >
      {children}
    </button>
  );
}

function GreenBtn({
  children,
  onClick,
  disabled = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full h-12 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
      style={{ background: "#1a5c2a", color: "#fff" }}
    >
      {children}
    </button>
  );
}

function WarningNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl px-4 py-3"
      style={{ background: "#fff4dc" }}
    >
      <Shield
        size={16}
        className="flex-shrink-0 mt-0.5"
        style={{ color: "#c8962a" }}
      />
      <p className="text-sm" style={{ color: "#6b4f00" }}>
        {children}
      </p>
    </div>
  );
}

function WaNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl px-4 py-3"
      style={{ background: "#e6efe8" }}
    >
      <MessageCircle
        size={16}
        className="flex-shrink-0 mt-0.5"
        style={{ color: "#1a5c2a" }}
      />
      <p className="text-sm" style={{ color: "#1a3a0a" }}>
        {children}
      </p>
    </div>
  );
}

// ── Option card (step 1) ───────────────────────────────────────────────────────

function OptionCard({
  icon: Icon,
  title,
  subtitle,
  selected,
  onClick,
  maxed,
}: {
  icon: React.ElementType;
  title: string;
  subtitle: string;
  selected: boolean;
  onClick: () => void;
  maxed: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={maxed && !selected}
      className="w-full flex items-center gap-3 px-4 py-4 rounded-2xl border-2 text-left transition-all disabled:opacity-50"
      style={{
        background: selected ? "#e6efe8" : "#fff",
        borderColor: selected ? "#1a5c2a" : "#e5e7eb",
      }}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: "#e6efe8" }}
      >
        <Icon size={18} style={{ color: "#1a5c2a" }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm" style={{ color: "#1a3a0a" }}>
          {title}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
      </div>
      {selected && <Check size={18} style={{ color: "#1a5c2a" }} />}
    </button>
  );
}

// ── Next-step card (step 4) ────────────────────────────────────────────────────

function NextStepCard({
  icon: Icon,
  title,
  subtitle,
  href,
}: {
  icon: React.ElementType;
  title: string;
  subtitle: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="w-full flex items-center gap-3 px-4 py-4 rounded-2xl bg-white border border-gray-100 shadow-sm text-left"
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: "#e6efe8" }}
      >
        <Icon size={18} style={{ color: "#1a5c2a" }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm" style={{ color: "#1a3a0a" }}>
          {title}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
      </div>
      <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />
    </Link>
  );
}

// ── Draft story card ───────────────────────────────────────────────────────────

function DraftCard({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <div
      className="rounded-2xl border-2 border-dashed p-4"
      style={{ borderColor: "#c8962a" }}
    >
      <div className="flex items-center justify-between mb-2">
        <span
          className="text-xs font-semibold uppercase tracking-widest"
          style={{ color: "#c8962a" }}
        >
          {label}
        </span>
        <button
          type="button"
          onClick={() => setEditing((e) => !e)}
          className="text-xs font-semibold"
          style={{ color: "#1a5c2a" }}
        >
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {editing ? (
        <TextArea value={value} onChange={onChange} placeholder="" rows={5} />
      ) : (
        <p className="text-sm text-gray-600 leading-relaxed">
          {value || "THUTO\u2019s draft appears here. You can change any word."}
        </p>
      )}
    </div>
  );
}

// ── Consent checkbox ───────────────────────────────────────────────────────────

function ConsentCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  // Guard — caller is responsible for only rendering this for eligible users,
  // but we double-check the flag here as a belt-and-braces measure.
  if (!SOCIAL_CONSENT_ENABLED) return null;
  return (
    <label className="flex items-start gap-3 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 rounded border-gray-300 flex-shrink-0 accent-[#1a5c2a]"
      />
      <span className="text-xs text-gray-600 leading-relaxed">
        Allow GRS to share my Arena posts and sponsorship cases (text, photos,
        videos and my story) on GRS social media, including the GRS Facebook
        Page. I can withdraw this any time in Settings.
      </span>
    </label>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);

  // ?role=coach forces coach flow for coach or admin accounts.
  // Read from window.location.search (client-only) to avoid Suspense requirement.
  const [roleParam, setRoleParam] = useState<string | null>(null);
  useEffect(() => {
    setRoleParam(new URLSearchParams(window.location.search).get("role"));
  }, []);

  const role: "player" | "coach" =
    roleParam === "coach" && (user?.role === "coach" || user?.role === "admin")
      ? "coach"
      : user?.role === "coach" ? "coach" : "player";

  // Mark as seen so the login redirect doesn't fire again after visiting this page.
  useEffect(() => {
    if (role === "coach" && typeof window !== "undefined") {
      localStorage.setItem("grs_onboarding_seen", "1");
    }
  }, [role]);

  const [step, setStep] = useState(1);

  // ── Player state ──
  const [pIntents, setPIntents] = useState<PlayerIntent[]>([]);
  const [p2, setP2] = useState({
    position: "",
    currentTeam: "",
    travelArea: "",
    trials: "",
    targetLevel: "",
    availableFrom: "",
    trainingDays: "",
    previousClubs: "",
  });
  const [p3, setP3] = useState({
    whoAreYou: "",
    goodAt: "",
    goal: "",
    storyDraft: "",
  });

  // ── Coach state ──
  const [cIntents, setCIntents] = useState<CoachIntent[]>([]);
  const [c2, setC2] = useState({
    teamName: "",
    province: "",
    district: "",
    area: "",
    ageGroups: [] as string[],
    squadGender: "",
  });
  const [c3, setC3] = useState({
    teamStory: "",
    whatWouldChange: "",
    shareOnFacebook: false,
    storyDraft: "",
  });

  // ── Shared ──
  const [consentGiven, setConsentGiven] = useState(false);
  const [generatingStory, setGeneratingStory] = useState(false);
  const [storyError, setStoryError] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState("");

  // On mount, discard any stored onboarding data that belongs to a different user
  // (or has no userId — old format). This runs before the user interacts, so it
  // prevents stale data from a previous session from being written to the page.
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedOnboarding;
      if (!saved.userId || saved.userId !== user.id) {
        localStorage.removeItem(LS_KEY);
        return;
      }
      // Discard data saved with the pre-Dec-14 coach onboarding shape
      // (old c2 had positionsNeeded; old c3 had teamName)
      const c2any = saved.c2 as Record<string, unknown> | undefined;
      const c3any = saved.c3 as Record<string, unknown> | undefined;
      if (
        (c2any && "positionsNeeded" in c2any) ||
        (c3any && "teamName" in c3any)
      ) {
        localStorage.removeItem(LS_KEY);
      }
    } catch {
      localStorage.removeItem(LS_KEY);
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Consent checkbox visibility:
   * - Coaches: always shown (adult role by definition)
   * - Players: shown only when age_group is explicitly adult ("18_25" or "26_plus")
   * - Players with unknown / minor age_group: NEVER shown (brief §Minors)
   * - Feature flag OFF: never shown regardless
   */
  const showConsent =
    SOCIAL_CONSENT_ENABLED &&
    (role === "coach" || !isMinorOrUnknown(user?.age_group));

  // Persist progress to localStorage as the user goes (skipping saves partial state).
  //
  // Guards:
  // - Skip if all answers are still at defaults (initial render before the user has
  //   interacted). This prevents the empty initial state from overwriting real saved
  //   data when the component mounts or when Zustand hydrates and role changes.
  // - Preserve completed: reopening /onboarding after finishing must not mark it
  //   unfinished. Read the existing value and keep it.
  // - Always reset synced: false when an answer changes so the retry will re-send.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const isDefaultState =
      pIntents.length === 0 && cIntents.length === 0 &&
      !p2.position && !p2.currentTeam && !p2.travelArea && !p2.trials &&
      !p2.targetLevel && !p2.availableFrom && !p2.trainingDays && !p2.previousClubs &&
      !p3.whoAreYou && !p3.goodAt && !p3.goal &&
      c2.ageGroups.length === 0 && !c2.teamName && !c2.province &&
      !c2.district && !c2.area && !c2.squadGender &&
      !c3.teamStory && !c3.whatWouldChange;

    if (isDefaultState) return;

    // Preserve the completed flag only if the stored record belongs to this user.
    // A returning user must stay "done"; but we must not carry over another user's flag.
    let preservedCompleted = false;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as SavedOnboarding;
        if (saved.userId && saved.userId === user?.id) {
          preservedCompleted = saved.completed ?? false;
        }
      }
    } catch { /* ignore corrupted entry */ }

    localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        userId: user?.id ?? "",
        role,
        pIntents,
        cIntents,
        p2,
        p3: { ...p3, storyDraft: "" }, // don't persist draft — regenerate fresh
        c2,
        c3: { ...c3, storyDraft: "" },
        completed: preservedCompleted,
        synced: false, // answer changed — needs re-sync
      })
    );
  }, [role, pIntents, cIntents, p2, p3, c2, c3]);

  // ── Navigation ────────────────────────────────────────────────────────────────

  const handleBack = () => setStep((s) => Math.max(1, s - 1));

  // ── Intent toggles ────────────────────────────────────────────────────────────

  const togglePIntent = (i: PlayerIntent) =>
    setPIntents((prev) =>
      prev.includes(i)
        ? prev.filter((x) => x !== i)
        : prev.length < 3
        ? [...prev, i]
        : prev
    );

  const toggleCIntent = (i: CoachIntent) =>
    setCIntents((prev) =>
      prev.includes(i)
        ? prev.filter((x) => x !== i)
        : prev.length < 3
        ? [...prev, i]
        : prev
    );

  const pMaxed = pIntents.length >= 3;
  const cMaxed = cIntents.length >= 3;

  // ── THUTO story generation ────────────────────────────────────────────────────

  const generateStory = async () => {
    setGeneratingStory(true);
    setStoryError("");
    try {
      const prompt =
        role === "player"
          ? `Write a 3–4 sentence football player profile story. The player says:\nWho I am: "${p3.whoAreYou || "(not filled)"}"\nWhat I'm good at: "${p3.goodAt || "(not filled)"}"\nMy goal: "${p3.goal || "(not filled)"}"\nWrite in first person, authentic and specific to what they said. No clichés.`
          : `Write a 3–4 sentence team story for a grassroots football team. The coach says:\nTeam name: "${c2.teamName || "(not filled)"}"\nAbout the team: "${c3.teamStory || "(not filled)"}"\nWhat would change with help: "${c3.whatWouldChange || "(not filled)"}"\nWrite in first person plural (We are…), warm and professional. No clichés.`;

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/ai-coach", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: prompt,
          system_prompt:
            "You are THUTO, GrassRoots Sports AI. Write a concise, authentic sports profile story. 3–4 sentences max. First person. Sound like the person, not like an AI.",
        }),
      });
      const data = await res.json();
      const draft: string = data?.response ?? data?.answer ?? "";
      if (!draft) {
        setStoryError("THUTO couldn\u2019t generate a draft right now \u2014 tap the button to retry.");
      } else {
        if (role === "player") {
          setP3((prev) => ({ ...prev, storyDraft: draft }));
        } else {
          setC3((prev) => ({ ...prev, storyDraft: draft }));
        }
      }
    } catch {
      setStoryError("THUTO couldn\u2019t generate a draft right now \u2014 tap the button to retry.");
    } finally {
      setGeneratingStory(false);
    }
  };

  // ── Finish ────────────────────────────────────────────────────────────────────

  const handleFinish = async () => {
    setFinishing(true);
    setFinishError("");

    // Mark completed: true in localStorage before syncing so syncOnboardingAnswers
    // sends the right flag, and any retry after a failure also uses completed: true.
    // Ensure userId is present so the userId check in syncOnboardingAnswers passes.
    try {
      const raw = localStorage.getItem(LS_KEY);
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({
          ...(raw ? JSON.parse(raw) : {}),
          userId: user?.id ?? "",
          completed: true,
          synced: false,
        })
      );
    } catch { /* ignore — sync will read whatever is there */ }

    // Wire answers to existing backend profile fields (fire-and-forget — not a blocker).
    // Fields kept in localStorage only until bhora-ai adds them:
    //   pIntents / cIntents  → needs onboarding_goals: json on users table
    //   p2.currentTeam       → needs current_team: string on users
    //   p2.trials            → needs upcoming_trials: string on users
    //   c3.playerCount       → needs squad_size: integer on users
    //   c2.positionsNeeded   → needs positions_needed: json on users
    //   c2.ageGroups         → needs age_groups_needed: json on users
    //   c2.freeWhen          → needs available_days: string on users
    if (token && token !== "dev-token") {
      const profilePayload: Record<string, unknown> = {};
      if (role === "player") {
        if (p2.position)   profilePayload.position_primary = p2.position;
        if (p2.travelArea) profilePayload.area_label       = p2.travelArea;
        if (p3.storyDraft) profilePayload.ai_narrative     = p3.storyDraft;
      } else {
        if (c3.storyDraft) profilePayload.bio = c3.storyDraft;
      }
      if (Object.keys(profilePayload).length) {
        api.patch("/profile", profilePayload).catch(() => {});
      }
      // Coach team basics — save to coach_profiles + optionally queue social post
      if (role === "coach") {
        const coachPayload: Record<string, unknown> = {
          share_on_facebook: c3.shareOnFacebook,
        };
        if (c2.teamName)         coachPayload.org_name           = c2.teamName;
        if (c2.province)         coachPayload.province            = c2.province;
        if (c2.district)         coachPayload.district            = c2.district;
        if (c2.area)             coachPayload.area                = c2.area;
        if (c2.ageGroups.length) coachPayload.age_groups_coached  = c2.ageGroups;
        if (c2.squadGender)      coachPayload.squad_gender        = c2.squadGender;
        if (cIntents.length)     coachPayload.needs               = cIntents;
        const story = c3.storyDraft || c3.teamStory;
        if (story)               coachPayload.story               = story;
        coachPayload.completed = true;
        api.patch("/coaches/me/onboarding", coachPayload).catch(() => {});
        useAuthStore.getState().updateUser({ coach_onboarding_completed: true });
      }
    }

    // Sync full onboarding answers to backend.
    // Normalisation, localStorage marker, and dev error logging are handled in the lib.
    // ENDPOINT: PATCH /api/v1/profile/onboarding
    // FLAG: NEXT_PUBLIC_ONBOARDING_SYNC_ENABLED — off by default until bhora-ai is ready.
    await syncOnboardingAnswers(token ?? "", user?.id ?? "");

    // POST consent when flag is on, user ticked the box, and we have a real token.
    // Server sets the timestamp — client sends only the flag and wording version.
    if (SOCIAL_CONSENT_ENABLED && consentGiven && token && token !== "dev-token") {
      try {
        const res = await fetch(`${API}/profile/social-consent`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            social_share_consent: true,
            consent_version: CONSENT_VERSION,
          }),
        });
        if (!res.ok) throw new Error("failed");
      } catch {
        // Non-blocking — warn but still proceed to step 4
        setFinishError(
          "Could not save your sharing preference. You can update it any time in Settings."
        );
      }
    }

    localStorage.setItem("grs_onboarding_done", "true");
    setFinishing(false);
    setStep(4);
  };

  // ── Dynamic copy helpers ──────────────────────────────────────────────────────

  const pSummary = (): string => {
    const labels: Record<PlayerIntent, string> = {
      club: "a club",
      scouted: "a trial",
      kit: "kit",
      training: "better training",
      scholarship: "a scholarship",
      progress: "to track your progress",
    };
    const picked = pIntents.map((i) => labels[i]);
    if (!picked.length) return "Here\u2019s what to do next.";
    if (picked.length === 1)
      return `You\u2019re looking for ${picked[0]}. Here\u2019s what to do next.`;
    return `You\u2019re looking for ${picked.slice(0, -1).join(", ")} and ${picked.at(-1)}. Here\u2019s what to do next.`;
  };

  const cSummary = (): string => {
    const labels: Record<CoachIntent, string> = {
      players:    "players for your squad",
      kit:        "a community support card",
      friendlies: "fixtures and matches",
      video:      "coaching help",
      courses:    "visibility for your team",
      sponsors:   "funding",
    };
    const picked = cIntents.map((i) => labels[i]);
    if (!picked.length) return "Here\u2019s what to do next.";
    if (picked.length === 1)
      return `You\u2019re looking for ${picked[0]}. Here\u2019s what to do next.`;
    return `You\u2019re looking for ${picked.slice(0, -1).join(", ")} and ${picked.at(-1)}. Here\u2019s what to do next.`;
  };

  const pPositionHint = () =>
    p2.position ? `a ${p2.position.toLowerCase()}` : "a player in your position";

  // ── Coach chip toggles ────────────────────────────────────────────────────────

  const toggleCAg = (ag: string) =>
    setC2((d) => ({
      ...d,
      ageGroups: d.ageGroups.includes(ag)
        ? d.ageGroups.filter((x) => x !== ag)
        : [...d.ageGroups, ag],
    }));

  // ══════════════════════════════════════════════════════════════════════════════
  // STEP 4 — full green header + content (player and coach)
  // ══════════════════════════════════════════════════════════════════════════════

  if (step === 4) {
    if (role === "player") {
      return (
        <div className="min-h-screen" style={{ background: "#f4f2ee" }}>
          <div className="bg-[#1a5c2a] px-5 pt-10 pb-10 text-center">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ background: "#c8962a" }}
            >
              <Check size={28} style={{ color: "#1a3a0a" }} strokeWidth={3} />
            </div>
            <h1 className="text-2xl font-black text-white mb-2">
              You&apos;re all set
            </h1>
            <p className="text-sm text-white/80 max-w-xs mx-auto leading-relaxed">
              {pSummary()}
            </p>
          </div>

          <div className="px-5 pb-10 space-y-3">
            <SectionLabel>YOUR NEXT STEPS</SectionLabel>

            <NextStepCard
              icon={Video}
              title="Upload a match clip"
              subtitle="Scouts watch video before anything else"
              href="/player/vault"
            />
            <NextStepCard
              icon={User}
              title="Add a profile photo"
              subtitle="Profiles with photos get more views"
              href="/player/profile"
            />
            <NextStepCard
              icon={Shield}
              title="Ask your coach to verify you"
              subtitle="Verified players are trusted by clubs"
              href="/player/verification"
            />
            {pIntents.includes("club") && (
              <NextStepCard
                icon={Search}
                title="Signal you&apos;re open to a club"
                subtitle="Let verified coaches and scouts find you on GRS"
                href="/player/profile"
              />
            )}

            <NextStepCard
              icon={Share2}
              title="Get your GRS SPORT TIMES poster"
              subtitle="Share your profile — get seen by clubs and scouts"
              href="/player/poster"
            />

            <WaNote>
              We&apos;ll let you know when a club near you is looking for{" "}
              {pPositionHint()}, or a trial is announced.
            </WaNote>

            <GoldBtn onClick={() => router.push("/player")}>
              Go to my hub
            </GoldBtn>

            <p className="text-xs text-gray-400 text-center pt-1">
              You can change what you&apos;re looking for any time in your
              profile.
            </p>
          </div>
        </div>
      );
    }

    // Coach step 4 — intent-aware next steps
    const coachNextSteps: {
      icon: React.ElementType; title: string; subtitle: string; href: string;
    }[] = [];
    if (cIntents.includes("players")) {
      coachNextSteps.push({ icon: UserPlus, title: "Player Registry",  subtitle: "Register and manage your squad",             href: "/coach/registered-players" });
      coachNextSteps.push({ icon: Search,   title: "Browse Talent",    subtitle: "Find players by position and age",           href: "/players" });
    }
    if (cIntents.includes("kit") || cIntents.includes("sponsors")) {
      coachNextSteps.push({ icon: Heart,  title: "Create Team Case", subtitle: "Get kit or funding through GRS sponsorships", href: "/coach/sponsorships" });
      coachNextSteps.push({ icon: Shield, title: "Ask for Help",     subtitle: "Browse support options for your team",        href: "/coach/cards" });
    }
    if (cIntents.includes("friendlies")) {
      coachNextSteps.push({ icon: Target, title: "Fixtures", subtitle: "Find fixtures and friendly opponents", href: "/coach/matches" });
    }
    if (cIntents.includes("video")) {
      coachNextSteps.push({ icon: Play, title: "Training Plans", subtitle: "AI-powered drills and session plans from THUTO", href: "/coach/training-plans" });
    }
    if (cIntents.includes("courses")) {
      coachNextSteps.push({ icon: TrendingUp, title: "My Coach Profile", subtitle: "List your team on the coach directory", href: "/coach/marketplace-profile" });
    }
    if (!coachNextSteps.length) {
      coachNextSteps.push({ icon: UserPlus, title: "Register your squad", subtitle: "Free, dated record of every player", href: "/coach/registered-players" });
    }
    coachNextSteps.push({ icon: Newspaper, title: "Make your poster", subtitle: "GRS SPORT TIMES newspaper-style coach poster", href: "/coach/poster" });

    return (
      <div className="min-h-screen" style={{ background: "#f4f2ee" }}>
        <div className="bg-[#1a5c2a] px-5 pt-10 pb-10 text-center">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ background: "#c8962a" }}
          >
            <Check size={28} style={{ color: "#1a3a0a" }} strokeWidth={3} />
          </div>
          <h1 className="text-2xl font-black text-white mb-2">
            Your team is set up
          </h1>
          <p className="text-sm text-white/80 max-w-xs mx-auto leading-relaxed">
            {cSummary()}
          </p>
        </div>

        <div className="px-5 pb-10 space-y-3">
          <SectionLabel>YOUR NEXT STEPS</SectionLabel>

          {coachNextSteps.map((s) => (
            <NextStepCard
              key={s.href}
              icon={s.icon}
              title={s.title}
              subtitle={s.subtitle}
              href={s.href}
            />
          ))}

          {cIntents.includes("friendlies") && (
            <WaNote>
              We&apos;ll let you know when a team nearby wants a friendly.
            </WaNote>
          )}

          <GoldBtn onClick={() => router.push("/coach")}>
            Go to Coach Hub
          </GoldBtn>

          <p className="text-xs text-gray-400 text-center pt-1">
            You can change your team&apos;s needs any time.
          </p>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // STEPS 1 – 3  (shared green header + warm content area)
  // ══════════════════════════════════════════════════════════════════════════════

  return (
    <div className="min-h-screen" style={{ background: "#f4f2ee" }}>

      {/* ── Green header ──────────────────────────────────────────────────────── */}
      <div className="bg-[#1a5c2a] px-5 pt-5 pb-7">

        {/* Top bar */}
        <div className="flex items-center justify-between mb-4">
          {step === 1 ? (
            <span className="text-sm font-semibold" style={{ color: "#c8962a" }}>
              {role === "coach"
                ? "Welcome, Coach"
                : "Welcome to GrassRoots"}{" "}
              · 1 of 3
            </span>
          ) : (
            <button
              type="button"
              onClick={handleBack}
              className="flex items-center gap-1 text-sm font-semibold"
              style={{ color: "#c8962a" }}
            >
              <ChevronLeft size={16} style={{ color: "#c8962a" }} />
              <span>{step} of 3</span>
            </button>
          )}
        </div>

        {/* Progress bar */}
        <div
          className="w-full h-1 rounded-full mb-5"
          style={{ background: "#2f7a43" }}
        >
          <div
            className="h-1 rounded-full transition-all duration-300"
            style={{
              width: `${(step / 3) * 100}%`,
              background: "#c8962a",
            }}
          />
        </div>

        {/* Title + subtitle — inline per step/role */}
        {role === "player" && step === 1 && (
          <>
            <h1 className="text-[26px] font-black text-white mb-2 leading-tight">
              What are you looking for?
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.75)" }}>
              Pick up to 3. We&apos;ll use this to connect you with the right
              clubs, scouts and support.
            </p>
          </>
        )}
        {role === "player" && step === 2 && (
          <>
            <h1 className="text-[26px] font-black text-white mb-2 leading-tight">
              Tell us a bit more
            </h1>
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.75)" }}>
              Only questions for what you picked.
            </p>
          </>
        )}
        {role === "player" && step === 3 && (
          <>
            <h1 className="text-[26px] font-black text-white mb-2 leading-tight">
              Tell us about you
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.75)" }}>
              THUTO turns your answers into the story on your profile. Coaches
              and scouts read this first.
            </p>
          </>
        )}
        {role === "coach" && step === 1 && (
          <>
            <h1 className="text-[26px] font-black text-white mb-2 leading-tight">
              What does your team need?
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.75)" }}>
              Pick up to 3. We&apos;ll connect you with players, teams and
              sponsors.
            </p>
          </>
        )}
        {role === "coach" && step === 2 && (
          <>
            <h1 className="text-[26px] font-black text-white mb-2 leading-tight">
              Team basics
            </h1>
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.75)" }}>
              Help us match your team with players, opponents and sponsors.
            </p>
          </>
        )}
        {role === "coach" && step === 3 && (
          <>
            <h1 className="text-[26px] font-black text-white mb-2 leading-tight">
              Team story
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.75)" }}>
              THUTO turns this into your team&apos;s story. Players, scouts and sponsors see it.
            </p>
          </>
        )}
      </div>

      {/* ── Content area ──────────────────────────────────────────────────────── */}
      <div className="px-5 pb-12">

        {/* ════════════════════════════════════════════════════════════════════
            PLAYER STEP 1 — What are you looking for?
        ════════════════════════════════════════════════════════════════════ */}
        {role === "player" && step === 1 && (
          <div className="space-y-2.5 pt-4">
            <OptionCard
              icon={Shield}
              title="A club or academy"
              subtitle="Find a team to join near you"
              selected={pIntents.includes("club")}
              onClick={() => togglePIntent("club")}
              maxed={pMaxed}
            />
            <OptionCard
              icon={Search}
              title="Get scouted or a trial"
              subtitle="Get seen by scouts and coaches"
              selected={pIntents.includes("scouted")}
              onClick={() => togglePIntent("scouted")}
              maxed={pMaxed}
            />
            <OptionCard
              icon={Shirt}
              title="Community support card"
              subtitle="Boots, kit or a ball through sponsorship"
              selected={pIntents.includes("kit")}
              onClick={() => togglePIntent("kit")}
              maxed={pMaxed}
            />
            <OptionCard
              icon={TrendingUp}
              title="Better training"
              subtitle="Drills and coaching from THUTO"
              selected={pIntents.includes("training")}
              onClick={() => togglePIntent("training")}
              maxed={pMaxed}
            />
            <OptionCard
              icon={GraduationCap}
              title="A school or scholarship place"
              subtitle="Study and play at a sports school"
              selected={pIntents.includes("scholarship")}
              onClick={() => togglePIntent("scholarship")}
              maxed={pMaxed}
            />
            <OptionCard
              icon={BarChart2}
              title="Just track my progress"
              subtitle="See how I improve over time"
              selected={pIntents.includes("progress")}
              onClick={() => togglePIntent("progress")}
              maxed={pMaxed}
            />

            <p className="text-center text-sm font-semibold text-gray-500 pt-2">
              {pIntents.length} of 3 chosen
            </p>

            <div className="pt-1">
              <GoldBtn onClick={() => setStep(2)}>Continue</GoldBtn>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            PLAYER STEP 2 — Tell us a bit more
            Renders blocks in the order the user picked them.
        ════════════════════════════════════════════════════════════════════ */}
        {role === "player" && step === 2 && (
          <div className="pt-4">
            {pIntents.length === 0 && (
              <p className="text-sm text-gray-500 text-center py-6">
                Nothing selected — tap Continue to skip ahead.
              </p>
            )}

            {pIntents.map((intent) => {
              switch (intent) {
                case "club":
                  return (
                    <div key="club">
                      <SectionLabel>A CLUB OR ACADEMY</SectionLabel>
                      <div className="space-y-2.5">
                        <Card>
                          <p className="font-bold text-sm text-gray-900 mb-3">
                            Your position
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {POSITIONS.map((pos) => (
                              <Chip
                                key={pos}
                                label={pos}
                                selected={p2.position === pos}
                                onClick={() =>
                                  setP2((d) => ({ ...d, position: pos }))
                                }
                              />
                            ))}
                          </div>
                        </Card>
                        <Card>
                          <p className="font-bold text-sm text-gray-900 mb-2">
                            Where do you play now?
                          </p>
                          <SelectInput
                            value={p2.currentTeam}
                            onChange={(v) =>
                              setP2((d) => ({ ...d, currentTeam: v }))
                            }
                            options={CURRENT_TEAM_OPTS}
                            placeholder="Select…"
                          />
                        </Card>
                        <Card>
                          <p className="font-bold text-sm text-gray-900 mb-1">
                            Where can you travel to train?
                          </p>
                          <p className="text-xs text-gray-500 mb-2">
                            Your town or nearby areas you can reach.
                          </p>
                          <TextInput
                            placeholder="e.g. Masvingo town, Mucheke"
                            value={p2.travelArea}
                            onChange={(v) =>
                              setP2((d) => ({ ...d, travelArea: v }))
                            }
                          />
                        </Card>
                      </div>
                    </div>
                  );

                case "scouted":
                  return (
                    <div key="scouted">
                      <SectionLabel>GETTING SCOUTED</SectionLabel>
                      <div className="space-y-2.5">
                        <Card>
                          <p className="font-bold text-sm text-gray-900 mb-1">
                            Your best clip
                          </p>
                          <p className="text-xs text-gray-500 mb-3">
                            Scouts look at video first. One good clip is enough.
                          </p>
                          <Link
                            href="/player/vault"
                            className="w-full h-11 rounded-xl border-2 border-dashed flex items-center justify-center gap-2 text-sm font-semibold transition-colors hover:bg-gray-50"
                            style={{ borderColor: "#1a5c2a", color: "#1a5c2a" }}
                          >
                            <Play size={15} />
                            Add or pick a video
                          </Link>
                        </Card>
                        <Card>
                          <div className="flex items-center justify-between mb-2">
                            <p className="font-bold text-sm text-gray-900">
                              Any trials coming up?
                            </p>
                            <span className="text-xs text-gray-400">
                              Optional
                            </span>
                          </div>
                          <TextInput
                            placeholder="e.g. Provincial U17 trials, March"
                            value={p2.trials}
                            onChange={(v) =>
                              setP2((d) => ({ ...d, trials: v }))
                            }
                          />
                        </Card>
                      </div>
                    </div>
                  );

                case "kit":
                  return (
                    <div key="kit">
                      <SectionLabel>COMMUNITY SUPPORT CARD</SectionLabel>
                      <Card>
                        <p className="font-bold text-sm text-gray-900 mb-1">
                          Start a sponsorship case
                        </p>
                        <p className="text-xs text-gray-500 mb-3">
                          Describe what you need and we&apos;ll match you with
                          sponsors.
                        </p>
                        <Link
                          href="/sponsorships/new"
                          className="w-full h-10 rounded-xl border-2 flex items-center justify-center gap-2 text-sm font-semibold"
                          style={{ borderColor: "#1a5c2a", color: "#1a5c2a" }}
                        >
                          Open kit wizard
                        </Link>
                      </Card>
                    </div>
                  );

                case "training":
                  return (
                    <div key="training">
                      <SectionLabel>BETTER TRAINING</SectionLabel>
                      <Card>
                        <p className="font-bold text-sm text-gray-900 mb-1">
                          THUTO AI drills
                        </p>
                        <p className="text-xs text-gray-500">
                          Personalised drills unlock after onboarding. THUTO
                          will guide you on your player hub.
                        </p>
                      </Card>
                    </div>
                  );

                case "scholarship":
                  return (
                    <div key="scholarship">
                      <SectionLabel>SCHOOL OR SCHOLARSHIP</SectionLabel>
                      <Card>
                        <p className="font-bold text-sm text-gray-900 mb-1">
                          School or scholarship place
                        </p>
                        <p className="text-xs text-gray-500">
                          We&apos;ll surface opportunities as your profile gets
                          stronger. Add your story on the next step.
                        </p>
                      </Card>
                    </div>
                  );

                case "progress":
                  return (
                    <div key="progress">
                      <SectionLabel>TRACK MY PROGRESS</SectionLabel>
                      <Card>
                        <p className="font-bold text-sm text-gray-900 mb-1">
                          Your progress dashboard
                        </p>
                        <p className="text-xs text-gray-500">
                          Log sessions, record stats and watch your ratings
                          improve over time on the player hub.
                        </p>
                      </Card>
                    </div>
                  );

                default:
                  return null;
              }
            })}

            {/* Always shown — availability questions */}
            <SectionLabel>YOUR AVAILABILITY</SectionLabel>
            <div className="space-y-2.5">
              <Card>
                <p className="font-bold text-sm text-gray-900 mb-1">
                  Target level
                </p>
                <p className="text-xs text-gray-500 mb-2">
                  The highest level you want to play at.
                </p>
                <div className="flex flex-wrap gap-2">
                  {TARGET_LEVELS.map(({ value, label }) => (
                    <Chip
                      key={value}
                      label={label}
                      selected={p2.targetLevel === value}
                      onClick={() =>
                        setP2((d) => ({
                          ...d,
                          targetLevel: d.targetLevel === value ? "" : value,
                        }))
                      }
                    />
                  ))}
                </div>
              </Card>
              <Card>
                <p className="font-bold text-sm text-gray-900 mb-1">
                  When are you available?
                </p>
                <div className="flex flex-wrap gap-2">
                  {AVAILABLE_FROM_OPTS.map(({ value, label }) => (
                    <Chip
                      key={value}
                      label={label}
                      selected={p2.availableFrom === value}
                      onClick={() =>
                        setP2((d) => ({
                          ...d,
                          availableFrom: d.availableFrom === value ? "" : value,
                        }))
                      }
                    />
                  ))}
                </div>
              </Card>
              <Card>
                <p className="font-bold text-sm text-gray-900 mb-1">
                  Training days per week
                </p>
                <div className="flex flex-wrap gap-2">
                  {TRAINING_DAYS_OPTS.map(({ value, label }) => (
                    <Chip
                      key={value}
                      label={label}
                      selected={p2.trainingDays === value}
                      onClick={() =>
                        setP2((d) => ({
                          ...d,
                          trainingDays: d.trainingDays === value ? "" : value,
                        }))
                      }
                    />
                  ))}
                </div>
              </Card>
              {!isMinorOrUnknown(user?.age_group) && (
                <Card>
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-bold text-sm text-gray-900">
                      Previous clubs
                    </p>
                    <span className="text-xs text-gray-400">Optional</span>
                  </div>
                  <TextInput
                    placeholder="e.g. FC Harare U17, Dynamos Youth"
                    value={p2.previousClubs}
                    onChange={(v) =>
                      setP2((d) => ({ ...d, previousClubs: v }))
                    }
                  />
                </Card>
              )}
            </div>

            {/* Always shown */}
            <div className="mt-4">
              <WarningNote>
                Under 18? Clubs and scouts always contact your coach or parent
                first, never you directly.
              </WarningNote>
            </div>
            <div className="mt-4">
              <GoldBtn onClick={() => setStep(3)}>Continue</GoldBtn>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            PLAYER STEP 3 — Tell us about you
        ════════════════════════════════════════════════════════════════════ */}
        {role === "player" && step === 3 && (
          <div className="space-y-3 pt-4">
            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                1. Who are you?
              </p>
              <p className="text-xs text-gray-500 mb-2">
                Your age, where you&apos;re from and how long you&apos;ve
                played.
              </p>
              <TextArea
                placeholder="e.g. I'm 16, from Mucheke, and I've played since I was 9."
                value={p3.whoAreYou}
                onChange={(v) => setP3((d) => ({ ...d, whoAreYou: v }))}
                rows={3}
              />
              {isMinorOrUnknown(user?.age_group) && (
                <p className="text-xs mt-1.5" style={{ color: "#a07a2a" }}>
                  This won&apos;t appear on your poster.
                </p>
              )}
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                2. What are you good at?
              </p>
              <p className="text-xs text-gray-500 mb-2">
                What your coach or teammates say you do best.
              </p>
              <TextArea
                placeholder="e.g. I'm fast and good at crossing with my left foot."
                value={p3.goodAt}
                onChange={(v) => setP3((d) => ({ ...d, goodAt: v }))}
                rows={3}
              />
              {isMinorOrUnknown(user?.age_group) && (
                <p className="text-xs mt-1.5" style={{ color: "#a07a2a" }}>
                  This won&apos;t appear on your poster.
                </p>
              )}
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                3. What&apos;s your goal?
              </p>
              <p className="text-xs text-gray-500 mb-2">
                Where you want football to take you.
              </p>
              <TextArea
                placeholder="e.g. Join an academy and play in the PSL one day."
                value={p3.goal}
                onChange={(v) => setP3((d) => ({ ...d, goal: v }))}
                rows={3}
              />
              {isMinorOrUnknown(user?.age_group) && (
                <p className="text-xs mt-1.5" style={{ color: "#a07a2a" }}>
                  This won&apos;t appear on your poster.
                </p>
              )}
            </Card>

            <GreenBtn onClick={generateStory} disabled={generatingStory}>
              {generatingStory ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Writing…
                </>
              ) : (
                <>
                  <Sparkles size={16} /> Write my profile story with THUTO
                </>
              )}
            </GreenBtn>

            {storyError && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                {storyError}
              </p>
            )}

            <DraftCard
              label="YOUR PROFILE STORY \u00B7 DRAFT"
              value={p3.storyDraft}
              onChange={(v) => setP3((d) => ({ ...d, storyDraft: v }))}
            />

            {/* Consent: players confirmed adult only, behind feature flag */}
            {showConsent && (
              <Card>
                <ConsentCheckbox
                  checked={consentGiven}
                  onChange={setConsentGiven}
                />
              </Card>
            )}

            {finishError && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                {finishError}
              </p>
            )}

            <GoldBtn onClick={handleFinish} disabled={finishing}>
              {finishing ? "Saving\u2026" : "Finish"}
            </GoldBtn>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            COACH STEP 1 — What does your team need?
        ════════════════════════════════════════════════════════════════════ */}
        {role === "coach" && step === 1 && (
          <div className="space-y-2.5 pt-4">
            <OptionCard
              icon={UserPlus}
              title="Players for my squad"
              subtitle="Find players for your team through the registry"
              selected={cIntents.includes("players")}
              onClick={() => toggleCIntent("players")}
              maxed={cMaxed}
            />
            <OptionCard
              icon={Shirt}
              title="Community support card"
              subtitle="Start a team sponsorship case"
              selected={cIntents.includes("kit")}
              onClick={() => toggleCIntent("kit")}
              maxed={cMaxed}
            />
            <OptionCard
              icon={Target}
              title="Matches, leagues or tournaments"
              subtitle="Find fixtures and friendly opponents"
              selected={cIntents.includes("friendlies")}
              onClick={() => toggleCIntent("friendlies")}
              maxed={cMaxed}
            />
            <OptionCard
              icon={Video}
              title="Coaching help (drills, plans, THUTO)"
              subtitle="Personalised drills, training plans and AI coaching"
              selected={cIntents.includes("video")}
              onClick={() => toggleCIntent("video")}
              maxed={cMaxed}
            />
            <OptionCard
              icon={TrendingUp}
              title="Get my team seen"
              subtitle="Coach directory, scouts, sponsors and talent boards"
              selected={cIntents.includes("courses")}
              onClick={() => toggleCIntent("courses")}
              maxed={cMaxed}
            />
            <OptionCard
              icon={Heart}
              title="Funding for travel or fees"
              subtitle="Secure travel costs or entry fees through GRS"
              selected={cIntents.includes("sponsors")}
              onClick={() => toggleCIntent("sponsors")}
              maxed={cMaxed}
            />

            <p className="text-center text-sm font-semibold text-gray-500 pt-2">
              {cIntents.length} of 3 chosen
            </p>

            <div className="pt-1">
              <GoldBtn onClick={() => setStep(2)}>Continue</GoldBtn>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            COACH STEP 2 — Team basics
        ════════════════════════════════════════════════════════════════════ */}
        {role === "coach" && step === 2 && (
          <div className="space-y-3 pt-4">
            <Card>
              <p className="font-bold text-sm text-gray-900 mb-2">
                Team or academy name
              </p>
              <TextInput
                placeholder="e.g. Rujeko Stars Academy"
                value={c2.teamName}
                onChange={(v) => setC2((d) => ({ ...d, teamName: v }))}
              />
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-2">Province</p>
              <SelectInput
                value={c2.province}
                onChange={(v) => setC2((d) => ({ ...d, province: v }))}
                options={ZW_PROVINCES}
                placeholder="Select province…"
              />
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                District
              </p>
              <TextInput
                placeholder="e.g. Masvingo Urban"
                value={c2.district}
                onChange={(v) => setC2((d) => ({ ...d, district: v }))}
              />
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                Area{" "}
                <span className="text-xs font-normal text-gray-400">
                  Optional
                </span>
              </p>
              <TextInput
                placeholder="e.g. Mucheke, Rujeko"
                value={c2.area}
                onChange={(v) => setC2((d) => ({ ...d, area: v }))}
              />
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-3">
                Age groups you coach
              </p>
              <div className="flex flex-wrap gap-2">
                {COACH_AGE_GROUPS.map((ag) => (
                  <Chip
                    key={ag}
                    label={ag}
                    selected={c2.ageGroups.includes(ag)}
                    onClick={() => toggleCAg(ag)}
                  />
                ))}
              </div>
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-3">
                Boys / Girls / Mixed
              </p>
              <div className="flex flex-wrap gap-2">
                {SQUAD_GENDERS.map((g) => (
                  <Chip
                    key={g}
                    label={g}
                    selected={c2.squadGender === g.toLowerCase()}
                    onClick={() =>
                      setC2((d) => ({
                        ...d,
                        squadGender:
                          d.squadGender === g.toLowerCase()
                            ? ""
                            : g.toLowerCase(),
                      }))
                    }
                  />
                ))}
              </div>
            </Card>

            <div className="mt-4">
              <GoldBtn onClick={() => setStep(3)}>Continue</GoldBtn>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            COACH STEP 3 — Team story
        ════════════════════════════════════════════════════════════════════ */}
        {role === "coach" && step === 3 && (
          <div className="space-y-3 pt-4">
            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                Tell us about your team
              </p>
              <p className="text-xs text-gray-500 mb-2">
                Where you train, who your players are, how long you&apos;ve
                run it.
              </p>
              <TextArea
                placeholder="e.g. A free U17 team in Rujeko. We've trained at the primary school field since 2022."
                value={c3.teamStory}
                onChange={(v) => setC3((d) => ({ ...d, teamStory: v }))}
                rows={3}
              />
            </Card>

            <Card>
              <p className="font-bold text-sm text-gray-900 mb-1">
                What would change if you got the help?
              </p>
              <p className="text-xs text-gray-500 mb-2">
                One sentence is enough.
              </p>
              <TextArea
                placeholder="e.g. We could enter the provincial league and keep players off the streets."
                value={c3.whatWouldChange}
                onChange={(v) => setC3((d) => ({ ...d, whatWouldChange: v }))}
                rows={2}
              />
            </Card>

            <GreenBtn onClick={generateStory} disabled={generatingStory}>
              {generatingStory ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Writing…
                </>
              ) : (
                <>
                  <Sparkles size={16} /> Write our team story with THUTO
                </>
              )}
            </GreenBtn>

            {storyError && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                {storyError}
              </p>
            )}

            <DraftCard
              label="TEAM STORY \u00B7 DRAFT"
              value={c3.storyDraft}
              onChange={(v) => setC3((d) => ({ ...d, storyDraft: v }))}
            />

            {/* Facebook share — default OFF. No player names or photos are included. */}
            <Card>
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={c3.shareOnFacebook}
                  onChange={(e) =>
                    setC3((d) => ({ ...d, shareOnFacebook: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-gray-300 flex-shrink-0 accent-[#1a5c2a]"
                />
                <span className="text-xs text-gray-600 leading-relaxed">
                  Share my team&apos;s story on the GRS Facebook page. An
                  admin will review before posting. No player names or photos
                  are included.
                </span>
              </label>
            </Card>

            {/*
              Existing platform-wide social consent (arena posts, cases).
              SCOPE: coach's own Arena posts only — not this team story checkbox.
            */}
            {showConsent && (
              <Card>
                <ConsentCheckbox
                  checked={consentGiven}
                  onChange={setConsentGiven}
                />
              </Card>
            )}

            {finishError && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                {finishError}
              </p>
            )}

            <GoldBtn onClick={handleFinish} disabled={finishing}>
              {finishing ? "Saving\u2026" : "Finish"}
            </GoldBtn>
          </div>
        )}

      </div>
    </div>
  );
}
