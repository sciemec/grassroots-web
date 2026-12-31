"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle, Circle, Clock, Loader2 } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

// ── Types ────────────────────────────────────────────────────────────────────

interface Gate {
  gate: string;
  passed: boolean;
  detail: string;
}

interface EligibilityResult {
  eligible: boolean;
  level: 1 | 2 | null;
  strong_case: boolean;
  l2_required: boolean;
  gates: Gate[];
  /** UUID of the beneficiary player — may differ from the case owner for guardian/coach cases. */
  player_id?: string | null;
  /** First name of the beneficiary player, resolved server-side. */
  beneficiary_first_name?: string | null;
}

interface AdvisoryItem {
  item: string;
  met: boolean;
  tip: string;
}

interface Props {
  caseId: string;
  token: string;
  /** If true, show the admin override reason textarea. */
  adminMode?: boolean;
  /** Override reason controlled externally (admin page needs it for the publish call). */
  overrideReason?: string;
  onOverrideReasonChange?: (v: string) => void;
  /** Called when eligibility data loads so the parent can decide whether to gate submit. */
  onResult?: (result: EligibilityResult) => void;
}

// ── Gate metadata ─────────────────────────────────────────────────────────────

interface GateMeta {
  label: string;
  /** One-line "how to fix" description shown as a sub-line for unmet L1 gates
   *  and for coach_position_test when the viewer is not a coach. */
  fixDetail?: string;
  fixHref?: string;
  fixLabel?: string;
}

const GATE_META: Record<string, GateMeta> = {
  // Level 1 — required to go live
  owner_verified:    { label: "Owner verified (WhatsApp or identity)", fixDetail: "Verify your WhatsApp number in Settings." },
  cover_photo:       { label: "Cover photo set",                        fixDetail: "Add a cover photo in the case wizard." },
  story_needs:       { label: "Story written + at least 1 need item",   fixDetail: "Write your story and add at least one need item." },
  trust_level:       { label: "Vouched by a coach or GRS-verified",     fixDetail: "Request a vouch from a coach or community leader." },
  minor_consent:     { label: "Guardian consent on file",               fixDetail: "Guardian must accept the consent request sent to them." },
  payee_verified:    { label: "Payee details verified by GRS",          fixDetail: "Add your payment details, then wait for GRS to verify." },
  fl_acknowledged:   { label: "Financial literacy acknowledgement",     fixDetail: "Complete the money-skills quiz." },
  // Level 2 — Strong case badge
  // passport_physical, passport_technical, match_eye_report, coach_position_test
  // all get dynamic hrefs/fixDetail inside renderGate.
  passport_physical:  { label: "Physical skills on your profile" },
  passport_technical: { label: "Technical skills on your profile" },
  arena_videos:       { label: "Arena / Vault videos",   fixHref: "/arena", fixLabel: "Upload to Arena" },
  match_eye_report:   { label: "Match Eye analysis done" },
  thuto_report:       { label: "THUTO/Amara scouting report" },
  coach_position_test:{ label: "Coach Position Test",
                        fixDetail: "Ask your coach to do a Position Test with you." },
  // Team gates
  squad_min:    { label: "Active squad members" },
  team_videos:  { label: "Team tagged arena videos", fixHref: "/arena", fixLabel: "Tag videos" },
  team_photo:   { label: "Team / cover photo" },
  no_player:    { label: "Beneficiary player linked" },
};

const L1_GATES = new Set([
  "owner_verified", "cover_photo", "story_needs", "trust_level",
  "minor_consent", "payee_verified", "fl_acknowledged",
]);

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseVideoDetail(detail: string) {
  const m = detail.match(/found (\d+) videos?, (\d+) days?, (\d+)-day span/);
  if (!m) return null;
  return { videos: +m[1], days: +m[2], span: +m[3] };
}

function parseTeamVideoDetail(detail: string) {
  const m = detail.match(/found (\d+) videos?, (\d+)-day span/);
  if (!m) return null;
  return { videos: +m[1], span: +m[2] };
}

function parseSkillDetail(detail: string) {
  // "Strong case: ≥ 3 physical skills measured on the profile (found 2)"
  const req   = detail.match(/≥ (\d+)/);
  const found = detail.match(/found (\d+)/);
  if (!req || !found) return null;
  return { found: +found[1], req: +req[1] };
}

function CountBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1.5 text-xs font-mono text-gray-400">{children}</span>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function EligibilityChecklist({
  caseId,
  token,
  adminMode = false,
  overrideReason = "",
  onOverrideReasonChange,
  onResult,
}: Props) {
  const pathname        = usePathname();
  const currentUserId   = useAuthStore((s) => s.user?.id);
  const currentUserRole = useAuthStore((s) => s.user?.role);
  const [result, setResult]     = useState<EligibilityResult | null>(null);
  const [loading, setLoading]   = useState(true);
  const [fetchErr, setFetchErr] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<AdvisoryItem[]>([]);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setFetchErr(null);
    fetch(`${BASE}/sponsorships/${caseId}/eligibility`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((json) => {
        const data: EligibilityResult = json.data ?? json;
        setResult(data);
        onResult?.(data);
      })
      .catch(() => setFetchErr("Could not load eligibility status."))
      .finally(() => setLoading(false));

    // Load advisory tips (non-blocking — ignore errors)
    fetch(`${BASE}/sponsorships/${caseId}/advisory`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.data) setAdvisory(j.data); })
      .catch(() => {});
  }, [caseId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
        <Loader2 size={14} className="animate-spin" />
        Checking eligibility…
      </div>
    );
  }

  if (fetchErr || !result) {
    return (
      <div className="text-xs text-red-600 py-2">{fetchErr ?? "No eligibility data."}</div>
    );
  }

  const l1Gates = result.gates.filter((g) => L1_GATES.has(g.gate));
  const l2Gates = result.gates.filter((g) => !L1_GATES.has(g.gate));
  const l1Done  = l1Gates.filter((g) => g.passed).length;

  /** Render a link, handling same-page anchor scrolling. */
  function renderLink(fixHref: string, fixLabel: string) {
    const hashIdx = fixHref.indexOf("#");
    const anchor  = hashIdx !== -1 && pathname === fixHref.slice(0, hashIdx)
      ? fixHref.slice(hashIdx + 1)
      : null;
    return anchor ? (
      <button
        type="button"
        onClick={() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" })}
        className="ml-1 text-xs font-semibold text-[#1a5c2a] hover:underline"
      >
        {fixLabel} →
      </button>
    ) : (
      <Link href={fixHref} className="ml-1 text-xs font-semibold text-[#1a5c2a] hover:underline">
        {fixLabel} →
      </Link>
    );
  }

  /**
   * Render a single gate row.
   * isL2 = true  → grey ○ icon when unmet, link shown inline, no fixDetail sub-line.
   * isL2 = false → red ✕ icon when unmet, fixDetail sub-line + link shown below label.
   */
  function renderGate(g: Gate, isL2: boolean) {
    // ── THUTO report: pending (grey clock) until GRS approves ─────────────────
    if (g.gate === "thuto_report" && !g.passed) {
      return (
        <li key={g.gate} className="flex items-start gap-2.5 py-1.5">
          <span className="mt-0.5 flex-shrink-0 text-gray-300"><Clock size={15} /></span>
          <span className="text-sm text-gray-400">GRS prepares this after review</span>
        </li>
      );
    }

    let meta: GateMeta = { ...(GATE_META[g.gate] ?? { label: g.gate.replace(/_/g, " ") }) };
    let extra: React.ReactNode = null;

    // ── L1 dynamic fix links ──────────────────────────────────────────────────
    if (!g.passed) {
      if (g.gate === "owner_verified")  meta = { ...meta, fixHref: "/settings",                               fixLabel: "Open Settings" };
      if (g.gate === "cover_photo")     meta = { ...meta, fixHref: `/sponsorships/new?case=${caseId}`,        fixLabel: "Open wizard" };
      if (g.gate === "story_needs")     meta = { ...meta, fixHref: `/sponsorships/new?case=${caseId}`,        fixLabel: "Open wizard" };
      if (g.gate === "trust_level")     meta = { ...meta, fixHref: `/account/cases/${caseId}#vouch`,          fixLabel: "Request vouch" };
      if (g.gate === "payee_verified")  meta = { ...meta, fixHref: `/sponsorships/new?case=${caseId}&step=3`, fixLabel: "Open wizard" };
      if (g.gate === "fl_acknowledged") meta = { ...meta, fixHref: `/sponsorships/${caseId}/fl`,              fixLabel: "Take the quiz" };
    }

    // ── L2 dynamic action links ───────────────────────────────────────────────
    if (!g.passed && result) {
      const pid   = result.player_id;
      const pname = result.beneficiary_first_name ?? "the player";
      const isOwn = !!pid && pid === currentUserId;

      if (g.gate === "passport_physical") {
        meta = isOwn
          ? { ...meta, fixHref: "/player/biomechanics",  fixLabel: "Start AI Physical Test" }
          : pid
            ? { ...meta, fixHref: `/player/public/${pid}`, fixLabel: `Ask ${pname} to do an AI Physical Test` }
            : meta;
      }
      if (g.gate === "passport_technical") {
        meta = isOwn
          ? { ...meta, fixHref: "/player/gemini-drills", fixLabel: "Start AI Drill Analysis" }
          : pid
            ? { ...meta, fixHref: `/player/public/${pid}`, fixLabel: `Ask ${pname} to do AI Drill Analysis` }
            : meta;
      }
      if (g.gate === "match_eye_report") {
        meta = isOwn
          ? { ...meta, fixHref: "/player/match-eye", fixLabel: "Run Match Eye" }
          : pid
            ? { ...meta, fixHref: `/player/public/${pid}`, fixLabel: `Ask ${pname} to run Match Eye` }
            : meta;
      }
      if (g.gate === "coach_position_test") {
        if (currentUserRole === "coach") {
          // Coach viewing their own player's checklist → direct link to field assessment tool
          meta = { ...meta, fixDetail: undefined, fixHref: "/coach/field-assessment", fixLabel: "Run Field Assessment" };
        }
        // All other viewers keep the static "Ask your coach..." fixDetail text with no link
      }
    }

    // ── Count badges ──────────────────────────────────────────────────────────
    if (!g.passed) {
      if (g.gate === "arena_videos") {
        const v = parseVideoDetail(g.detail);
        if (v) extra = <CountBadge>Videos: {v.videos}/5 · Days: {v.days}/5 · Span: {v.span}/14</CountBadge>;
      } else if (g.gate === "passport_physical") {
        const v = parseSkillDetail(g.detail);
        if (v) extra = <CountBadge>{v.found}/{v.req} skills</CountBadge>;
      } else if (g.gate === "passport_technical") {
        const v = parseSkillDetail(g.detail);
        if (v) extra = <CountBadge>{v.found}/{v.req} skills</CountBadge>;
      } else if (g.gate === "squad_min") {
        const m = g.detail.match(/found (\d+)\)/);
        if (m) extra = <CountBadge>{m[1]}/8 members</CountBadge>;
      } else if (g.gate === "team_videos") {
        const v = parseTeamVideoDetail(g.detail);
        if (v) extra = <CountBadge>Videos: {v.videos}/3 · Span: {v.span}/14</CountBadge>;
      }
    }

    const icon = g.passed
      ? <CheckCircle2 size={15} className="text-green-600" />
      : isL2
        ? <Circle      size={15} className="text-gray-300" />
        : <XCircle     size={15} className="text-red-500"  />;

    return (
      <li key={g.gate} className="flex items-start gap-2.5 py-1.5">
        <span className="mt-0.5 flex-shrink-0">{icon}</span>
        <div className="min-w-0 flex-1">
          {/* Gate label + count badge */}
          <span className={`text-sm ${g.passed ? "text-gray-700" : isL2 ? "text-gray-600" : "text-gray-900 font-medium"}`}>
            {meta.label}
          </span>
          {extra}

          {/* L2: inline fix link on the same line as the label */}
          {!g.passed && isL2 && meta.fixHref &&
            renderLink(meta.fixHref, meta.fixLabel ?? "Fix")}

          {/* L2 coach_position_test for non-coaches: plain-text hint */}
          {!g.passed && isL2 && g.gate === "coach_position_test" && !meta.fixHref && meta.fixDetail && (
            <p className="text-xs text-gray-500 mt-0.5">{meta.fixDetail}</p>
          )}

          {/* L1: fixDetail sub-line + link */}
          {!g.passed && !isL2 && (meta.fixDetail || meta.fixHref) && (
            <p className="text-xs text-gray-500 mt-0.5">
              {meta.fixDetail}
              {meta.fixHref && renderLink(meta.fixHref, meta.fixLabel ?? "Fix")}
            </p>
          )}
        </div>
      </li>
    );
  }

  const l2Passed = l2Gates.every((g) => g.passed);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold text-gray-900 text-sm">Eligibility Checklist</h2>
        <div className="flex items-center gap-2 flex-wrap">
          {result.eligible ? (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-green-100 text-green-800">
              Level {result.level} — Eligible
            </span>
          ) : (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700">
              Not yet eligible
            </span>
          )}
          {result.l2_required && !result.strong_case && (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
              Strong case required (target &gt; $300)
            </span>
          )}
        </div>
      </div>

      {/* Required steps progress — only shown when not yet eligible */}
      {!result.eligible && l1Gates.length > 0 && (
        <p className="text-xs text-gray-500 -mt-2">
          {l1Done} of {l1Gates.length} required step{l1Gates.length !== 1 ? "s" : ""} done
        </p>
      )}

      {/* Level 1 gates — required to go live */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Required to go live</p>
        <ul className="divide-y divide-gray-50">
          {l1Gates.map((g) => renderGate(g, false))}
        </ul>
      </div>

      {/* Level 2 gates — strong case badge */}
      {l2Gates.length > 0 && (
        <div>
          <p className={`text-xs font-semibold uppercase tracking-wide mb-1 ${
            result.l2_required ? "text-amber-700" : "text-gray-500"
          }`}>
            {result.l2_required
              ? "Strong case badge — required (target > $300)"
              : "Optional — boosts your case (required only for targets over $300)"}
          </p>
          <ul className="divide-y divide-gray-50">
            {l2Gates.map((g) => renderGate(g, true))}
          </ul>
          {l2Passed && (
            <p className="text-xs text-green-700 font-medium mt-1.5">
              Strong case badge earned — sponsors will see this.
            </p>
          )}
        </div>
      )}

      {/* Advisory tips — shown as hints, never as blockers */}
      {advisory.length > 0 && (
        <div className="border-t border-gray-100 pt-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Tips to strengthen your case</p>
          <ul className="space-y-1.5">
            {advisory.map((a) => (
              <li key={a.item} className="flex items-start gap-2">
                <span className={`mt-0.5 text-xs font-bold ${a.met ? "text-green-500" : "text-amber-500"}`}>
                  {a.met ? "✓" : "→"}
                </span>
                <p className="text-xs text-gray-600">{a.tip}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Admin override */}
      {adminMode && !result.eligible && (
        <div className="border-t border-dashed border-gray-200 pt-4">
          <p className="text-xs font-semibold text-gray-500 mb-1">
            Admin Override — reason required (≥ 10 chars)
          </p>
          <textarea
            value={overrideReason}
            onChange={(e) => onOverrideReasonChange?.(e.target.value)}
            rows={2}
            placeholder="Describe why this case should be published despite failing a gate…"
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
          />
          {overrideReason.trim().length > 0 && overrideReason.trim().length < 10 && (
            <p className="text-xs text-red-500 mt-1">Reason must be at least 10 characters.</p>
          )}
        </div>
      )}
    </div>
  );
}
