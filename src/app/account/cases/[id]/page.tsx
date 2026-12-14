"use client";

import { Fragment, useEffect, useState } from "react";
import { useSearchParams, useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import type { AxiosError } from "axios";
import { ArrowLeft, Eye, AlertCircle, FileText } from "lucide-react";
import VouchPanel from "@/components/sponsorship/VouchPanel";
import EligibilityChecklist from "@/components/sponsorship/EligibilityChecklist";
import ContributionReporter from "@/components/sponsorship/ContributionReporter";
import ProofUpdateForm from "@/components/sponsorship/ProofUpdateForm";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

// ── Types ──────────────────────────────────────────────────────────────────────

interface VouchRecord {
  id: string;
  status: string;
  voucher_org_name: string | null;
  invite_whatsapp: string | null;
  voucher?: { id: string; name: string } | null;
}

interface DirectContrib {
  id: string;
  type: string;
  value_cents: number | null;
  supporter_name: string | null;
  supporter_phone: string | null;
  supporter_message: string | null;
  ecash_reference: string | null;
  reward_id: string | null;
  payee_confirmed: boolean | null;
  screenshot_url: string | null;
  verified_at: string | null;
  rejected_at: string | null;
  rejection_note: string | null;
  created_at: string;
}

interface CaseData {
  id: string;
  public_code?: string | null;
  title: string;
  sport: string;
  category: string;
  status: "draft" | "pending_vouch" | "in_review" | "building" | "live" | "paused" | "closed" | "rejected" | "funded" | "changes_requested";
  story_short: string | null;
  story: string | null;
  cover_image_url: string | null;
  target_cents: number | null;
  currency: string;
  deadline_at: string | null;
  created_at: string;
  owner_user_id: string;
  owner_name: string | null;
  fl_passed: boolean;
  vouches: VouchRecord[];
  vouched: boolean;
  is_minor: boolean;
  province: string | null;
  age_group: string | null;
  auto_accept_introductions: boolean;
  beneficiary_type?: string | null;
  team_guardian_consent_at?: string | null;
  gains?: { badges: string[] };
  owner_passport_url?: string | null;
  change_request?: { reasons: string[]; note: string | null } | null;
  resubmitted_at?: string | null;
  support_paused?: boolean;
  support_paused_reason?: string | null;
  social_share_consent?: boolean;
}

interface DraftReport {
  id: string;
  writer: "thuto" | "amara";
  public_summary: string;
  level_band: string;
  generated_at: string;
  status: "draft" | "approved" | "flagged";
  flag_note?: string | null;
}

interface PromisedSupporter {
  id: string;
  name: string;
  whatsapp: string | null;
  note: string | null;
  status: string;
  wame_link: string | null;
}

// ── Status helpers ─────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  draft:              "Draft",
  pending_vouch:      "Pending Vouch",
  in_review:          "Under Review",
  building:           "Building",
  live:               "Live",
  paused:             "Paused",
  closed:             "Closed",
  rejected:           "Not Approved",
  funded:             "Funded",
  changes_requested:  "Changes Requested",
};

const STATUS_COLOUR: Record<string, string> = {
  draft:              "bg-gray-100 text-gray-700",
  pending_vouch:      "bg-amber-100 text-amber-800",
  in_review:          "bg-blue-100 text-blue-800",
  building:           "bg-yellow-100 text-yellow-800",
  live:               "bg-green-100 text-green-800",
  paused:             "bg-orange-100 text-orange-800",
  closed:             "bg-gray-100 text-gray-700",
  rejected:           "bg-red-100 text-red-700",
  funded:             "bg-purple-100 text-purple-800",
  changes_requested:  "bg-orange-100 text-orange-800",
};

// ── Progress tracker ───────────────────────────────────────────────────────────

function ProgressTracker({ status, vouched }: { status: CaseData["status"]; vouched: boolean }) {
  const PAST_VOUCH  = ["in_review", "changes_requested", "building", "live", "paused", "closed", "funded", "rejected"];
  const PAST_REVIEW = ["building", "live", "paused", "closed", "funded", "rejected"];

  const steps = [
    { label: "Draft",      done: true,                                    active: status === "draft" },
    { label: "Vouch",      done: vouched || PAST_VOUCH.includes(status),  active: status === "pending_vouch" },
    { label: "GRS Review", done: PAST_REVIEW.includes(status),            active: status === "in_review" || status === "changes_requested" },
    { label: "Live",       done: status === "live" || status === "funded", active: status === "building" },
  ];

  return (
    <div className="flex items-start">
      {steps.map((step, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <div className={`mt-3 h-0.5 flex-1 transition-colors ${steps[i - 1].done ? "bg-[#1a5c2a]" : "bg-gray-200"}`} />
          )}
          <div className="flex flex-col items-center">
            <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
              step.done   ? "border-[#1a5c2a] bg-[#1a5c2a] text-white"
              : step.active ? "border-[#1a5c2a] bg-white text-[#1a5c2a]"
              : "border-gray-300 bg-white text-gray-400"
            }`}>
              {step.done ? "✓" : i + 1}
            </div>
            <p className={`mt-1.5 text-center text-[10px] font-medium leading-tight ${
              step.done ? "text-[#1a5c2a]" : step.active ? "text-gray-800" : "text-gray-400"
            }`}>
              {step.label}
            </p>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

// ── Next-step card ─────────────────────────────────────────────────────────────

function NextStepCard({
  caseData,
  onScrollToVouch,
}: {
  caseData: CaseData;
  onScrollToVouch: () => void;
}) {
  const { status, vouches, public_code } = caseData;
  const hasPendingVouch = vouches.some((v) => v.status === "requested");

  if (status === "draft") {
    return (
      <div className="rounded-2xl bg-[#1a5c2a] p-5 text-white">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-70">Next step</p>
        <p className="mb-3 text-base font-semibold">Continue building your case</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/sponsorships/new?case=${caseData.id}`}
            className="inline-block rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#1a5c2a] transition-colors hover:bg-green-50"
          >
            Continue editing →
          </Link>
          <Link
            href={`/sponsorships/${caseData.id}?preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/40 px-4 py-2 text-sm font-semibold text-white/90 transition-colors hover:bg-white/10"
          >
            <Eye size={14} /> Preview
          </Link>
        </div>
      </div>
    );
  }

  const WAIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );

  if (status === "pending_vouch") {
    const vouchLink = `https://grassrootssports.live/account/cases/${caseData.id}#vouch`;
    const waVouchHref = `https://wa.me/?text=${encodeURIComponent(`Hi! I've submitted my GRS sponsorship case and need your vouch to go live. Please log in and vouch here: ${vouchLink}`)}`;

    if (hasPendingVouch) {
      return (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Waiting for vouch</p>
          <p className="mb-1 text-sm font-semibold text-gray-900">Vouch requested — waiting for confirmation</p>
          <p className="mb-3 text-xs text-gray-600">Once your voucher confirms, GRS will begin reviewing your case.</p>
          <div className="flex flex-wrap gap-2">
            <a href={waVouchHref} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 bg-[#25D366] text-white text-xs font-semibold px-3 py-1.5 rounded-full hover:bg-[#1ebe59] transition-colors">
              <WAIcon /> Follow up on WhatsApp
            </a>
            <Link
              href={`/sponsorships/${caseData.id}?preview=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100"
            >
              <Eye size={12} /> Preview
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Waiting for vouch</p>
        <p className="mb-1 text-sm font-semibold text-gray-900">Ask your coach or teacher to vouch for you</p>
        <p className="mb-3 text-xs text-gray-600">A coach, teacher, or community leader must vouch for your case before GRS can review it.</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={onScrollToVouch}
            className="rounded-xl bg-[#1a5c2a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#145222]"
          >
            Request a vouch ↓
          </button>
          <a href={waVouchHref} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1ebe59]">
            <WAIcon /> Ask coach to vouch
          </a>
          <Link
            href={`/sponsorships/${caseData.id}?preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 px-4 py-2 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-50"
          >
            <Eye size={14} /> Preview
          </Link>
        </div>
      </div>
    );
  }

  if (status === "in_review") {
    return (
      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-blue-700">Waiting for GRS approval</p>
        <p className="mb-1 text-sm font-semibold text-gray-900">Your case is under review — usually within 24 hours</p>
        <p className="mb-3 text-xs text-gray-600">We will notify you when your case goes live. You can still edit your case while it is under review.</p>
        <Link
          href={`/sponsorships/${caseData.id}?preview=1`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400 px-4 py-2 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100"
        >
          <Eye size={14} /> Preview public page
        </Link>
      </div>
    );
  }

  if (status === "changes_requested" && caseData.change_request) {
    const REASON_MAP: Record<string, { label: string; href: string }> = {
      story_too_short:   { label: "Story needs more detail",        href: `/sponsorships/new?case=${caseData.id}&step=3` },
      clearer_photo:     { label: "Clearer profile photo needed",   href: `/sponsorships/new?case=${caseData.id}&step=4` },
      add_video:         { label: "Add a video",                    href: `/sponsorships/new?case=${caseData.id}&step=4` },
      needs_with_prices: { label: "List your needs with prices",    href: `/sponsorships/new?case=${caseData.id}&step=3` },
      get_a_vouch:       { label: "Get a coach/teacher to vouch",   href: `/account/cases/${caseData.id}#vouch` },
      guardian_consent:  { label: "Guardian consent required",      href: `/account/cases/${caseData.id}` },
      payment_details:   { label: "Add payment details",            href: `/sponsorships/new?case=${caseData.id}&step=3` },
      safety_issue:      { label: "Safety/privacy fix needed",      href: `/sponsorships/new?case=${caseData.id}&step=3` },
    };
    return (
      <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-orange-700">Action required — changes needed</p>
        <p className="mb-3 text-sm font-semibold text-gray-900">GRS needs a few changes before your case can go live:</p>
        <ul className="mb-3 space-y-2">
          {caseData.change_request.reasons.map((r) => {
            const item = REASON_MAP[r];
            if (!item) return null;
            return (
              <li key={r} className="flex items-center justify-between gap-3">
                <span className="text-sm text-gray-800">{item.label}</span>
                <Link
                  href={item.href}
                  className="shrink-0 rounded-lg bg-orange-600 px-3 py-1 text-xs font-semibold text-white hover:bg-orange-700 transition-colors"
                >
                  Fix this →
                </Link>
              </li>
            );
          })}
        </ul>
        {caseData.change_request.note && (
          <p className="mb-3 text-xs text-gray-600 italic border-l-2 border-orange-300 pl-3">{caseData.change_request.note}</p>
        )}
        <button
          onClick={onScrollToVouch}
          className="hidden"
          aria-hidden
        />
      </div>
    );
  }

  if (status === "building") {
    const hasVouch = vouches.some((v) => v.status === "confirmed");
    const remaining = [
      !hasVouch     && { label: "Get a confirmed vouch or GRS verification",  href: `#vouch` },
      !caseData.fl_passed && { label: "Complete the Financial Literacy module", href: `/account` },
    ].filter(Boolean) as { label: string; href: string }[];

    return (
      <div className="rounded-2xl border border-yellow-300 bg-yellow-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-yellow-700">Your case is visible!</p>
        <p className="mb-1 text-sm font-semibold text-gray-900">
          Your case is publicly visible. Complete these steps to unlock sponsor connections:
        </p>
        {remaining.length > 0 ? (
          <ul className="mb-3 space-y-2 mt-2">
            {remaining.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3">
                <span className="text-xs text-gray-800">⬜ {item.label}</span>
                <Link
                  href={item.href}
                  className="shrink-0 rounded-lg bg-yellow-600 px-3 py-1 text-xs font-semibold text-white hover:bg-yellow-700 transition-colors"
                >
                  Complete →
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-xs text-green-700">All steps complete — awaiting GRS verification!</p>
        )}
        <div className="flex flex-wrap gap-2 mt-1">
          {public_code && (
            <Link
              href={`/sponsorships/${public_code}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a5c2a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#145222]"
            >
              <Eye size={14} /> View public page
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (status === "live") {
    const shareText = `${caseData.title} — Support this athlete on GrassRoots Sports: https://www.grassrootssports.live/sponsorships/${public_code}`;
    return (
      <div className="rounded-2xl border border-green-200 bg-green-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-green-700">Your case is live!</p>
        <p className="mb-3 text-sm font-semibold text-gray-900">Share it to attract sponsors and community support.</p>
        <div className="flex flex-wrap gap-2">
          {public_code && (
            <Link
              href={`/sponsorships/${public_code}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a5c2a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#145222]"
            >
              <Eye size={14} /> View public page
            </Link>
          )}
          {public_code && (
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1ebe59]"
            >
              <WAIcon /> Share on WhatsApp
            </a>
          )}
          <a
            href={`/account/cases/${caseData.id}/print`}
            target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
          >
            <FileText size={13} /> Download PDF
          </a>
        </div>
      </div>
    );
  }

  if (status === "paused") {
    return (
      <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-orange-700">Case paused</p>
        <p className="text-sm text-gray-700">Your case has been temporarily paused by GRS. Check your notifications or contact support.</p>
      </div>
    );
  }

  if (status === "rejected") {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-red-700">Not approved</p>
        <p className="text-sm text-gray-700">Your case was not approved by GRS. Check your notifications for more information.</p>
      </div>
    );
  }

  if (status === "funded") {
    return (
      <div className="rounded-2xl border border-purple-200 bg-purple-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-purple-700">Funded!</p>
        <p className="text-sm text-gray-700">Congratulations — your case has been funded!</p>
      </div>
    );
  }

  if (status === "closed") {
    return (
      <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Closed</p>
        <p className="text-sm text-gray-700">This case is now closed.</p>
      </div>
    );
  }

  return null;
}

// ── Case summary (read-only) ───────────────────────────────────────────────────

function CaseSummaryCard({ caseData }: { caseData: CaseData }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-900">Case Details</h2>
        <Link
          href={`/sponsorships/new?case=${caseData.id}`}
          className="text-xs font-medium text-[#1a5c2a] hover:underline"
        >
          Edit case →
        </Link>
      </div>

      <div className="mb-4 flex gap-3">
        {caseData.cover_image_url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={caseData.cover_image_url}
            alt={caseData.title}
            className="h-16 w-16 flex-shrink-0 rounded-xl object-cover"
          />
        ) : (
          <div
            className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white"
            style={{ backgroundColor: "#1a5c2a" }}
          >
            {caseData.title.charAt(0).toUpperCase() || "?"}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{caseData.title}</p>
          <p className="text-xs capitalize text-gray-500">{caseData.sport} · {caseData.category}</p>
          {caseData.province && <p className="text-xs text-gray-400">{caseData.province}</p>}
        </div>
      </div>

      {caseData.story_short && (
        <p className="mb-4 line-clamp-3 text-sm leading-relaxed text-gray-600">{caseData.story_short}</p>
      )}

      {(caseData.target_cents != null || caseData.deadline_at) && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          {caseData.target_cents != null && (
            <div className="rounded-xl bg-gray-50 px-3 py-2">
              <p className="text-xs text-gray-500">Target</p>
              <p className="text-sm font-semibold text-gray-900">
                ${(caseData.target_cents / 100).toLocaleString("en-US")}
              </p>
            </div>
          )}
          {caseData.deadline_at && (
            <div className="rounded-xl bg-gray-50 px-3 py-2">
              <p className="text-xs text-gray-500">Deadline</p>
              <p className="text-sm font-semibold text-gray-900">
                {new Date(caseData.deadline_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" })}
              </p>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5 border-t border-gray-100 pt-3">
        <Link href={`/sponsorships/new?case=${caseData.id}&step=3`} className="text-xs font-medium text-[#1a5c2a] hover:underline">
          Story &amp; Needs →
        </Link>
        <Link href={`/sponsorships/new?case=${caseData.id}&step=4`} className="text-xs font-medium text-[#1a5c2a] hover:underline">
          Photos &amp; Video →
        </Link>
        <Link href={`/sponsorships/new?case=${caseData.id}&step=5`} className="text-xs font-medium text-[#1a5c2a] hover:underline">
          Packages &amp; Tiers →
        </Link>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function OwnerCaseDetailPage() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const rawParams    = useParams<{ id: string }>();
  const caseId       = rawParams?.id ?? "";
  const submitted    = searchParams?.get("submitted") === "1";

  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);

  const [caseData,     setCaseData]     = useState<CaseData | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  // VouchPanel state
  const [showVouchForm,    setShowVouchForm]    = useState(false);
  const [eligibleCoaches,  setEligibleCoaches]  = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [eligibleLoading,  setEligibleLoading]  = useState(false);
  const [vouchUserId,      setVouchUserId]      = useState("");
  const [vouchRole,        setVouchRole]        = useState("");
  const [vouchSubmitting,  setVouchSubmitting]  = useState(false);
  const [vouchError,       setVouchError]       = useState<string | null>(null);
  const [vouchSuccess,     setVouchSuccess]     = useState(false);
  const [autoAcceptSaving,   setAutoAcceptSaving]   = useState(false);
  const [fbShareSaving,      setFbShareSaving]      = useState(false);

  // Update composer
  const [showProofPrompt, setShowProofPrompt] = useState(false);
  const [updateText,      setUpdateText]      = useState("");
  const [updatePosting,   setUpdatePosting]   = useState(false);
  const [updatePosted,    setUpdatePosted]    = useState(false);
  const [updateCopied,    setUpdateCopied]    = useState(false);
  const [updateError,     setUpdateError]     = useState<string | null>(null);
  const [shareCopied,     setShareCopied]     = useState(false);
  const [resubmitting,       setResubmitting]       = useState(false);
  const [resubmitError,      setResubmitError]      = useState<string | null>(null);
  const [teamConsentSaving,  setTeamConsentSaving]  = useState(false);
  const [teamConsentChecked, setTeamConsentChecked] = useState(false);
  const [teamConsentError,   setTeamConsentError]   = useState<string | null>(null);

  const UPDATE_TEMPLATES = [
    { label: "Weekly update",  text: "Week X update: Training hard and making good progress. [Add your detail here.]" },
    { label: "Match result",   text: "Match update: We played [opponent] on [date] and [result]. [Describe what happened.]" },
    { label: "Milestone",      text: "Milestone reached: [Describe the achievement.] This brings us closer to our goal." },
    { label: "Thank you",      text: "A huge thank you to everyone supporting this case. [Add your personal message.]" },
    { label: "Items received", text: "Great news — we received [items]. This makes a real difference. Thank you!" },
  ];

  const postUpdate = async () => {
    if (!caseData || !updateText.trim()) return;
    setUpdatePosting(true);
    setUpdateError(null);
    try {
      await api.post(`/sponsorships/${caseData.id}/updates`, { body: updateText.trim() });
      setUpdatePosted(true);
      setUpdateText("");
      setTimeout(() => setUpdatePosted(false), 3000);
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setUpdateError(ax.response?.data?.message ?? "Could not post update.");
    } finally {
      setUpdatePosting(false);
    }
  };

  const resubmit = async () => {
    if (!caseData || resubmitting) return;
    setResubmitting(true);
    setResubmitError(null);
    try {
      const j = await api.post(`/sponsorships/${caseData.id}/resubmit`);
      const rawStatus = (j as { data?: { status?: string } }).data?.status ?? "in_review";
      const newStatus = rawStatus as CaseData["status"];
      setCaseData((prev) => prev ? { ...prev, status: newStatus, change_request: null } : prev);
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setResubmitError(ax.response?.data?.message ?? "Could not resubmit. Please try again.");
    } finally {
      setResubmitting(false);
    }
  };

  const viewContribScreenshot = async (contribId: string) => {
    if (!caseData || screenshotWorking) return;
    setScreenshotWorking(contribId);
    try {
      const r = await fetch(`${BASE}/sponsorships/${caseData.id}/contributions/${contribId}/screenshot`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.url) window.open(j.url, "_blank");
    } finally {
      setScreenshotWorking(null);
    }
  };

  const grantTeamConsent = async () => {
    if (!caseData || teamConsentSaving || !teamConsentChecked) return;
    setTeamConsentSaving(true);
    setTeamConsentError(null);
    try {
      await api.patch(`/sponsorships/${caseData.id}`, { team_guardian_consent: true });
      setCaseData((prev) => prev ? { ...prev, team_guardian_consent_at: new Date().toISOString() } : prev);
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setTeamConsentError(ax.response?.data?.message ?? "Could not save. Please try again.");
    } finally {
      setTeamConsentSaving(false);
    }
  };

  const copyUpdateForWhatsApp = () => {
    if (!updateText.trim()) return;
    navigator.clipboard.writeText(updateText.trim()).then(() => {
      setUpdateCopied(true);
      setTimeout(() => setUpdateCopied(false), 2000);
    });
  };

  // Draft report
  const [report,         setReport]         = useState<DraftReport | null>(null);
  const [reportLoaded,   setReportLoaded]   = useState(false);
  const [showFlagForm,   setShowFlagForm]   = useState(false);
  const [flagNote,       setFlagNote]       = useState("");
  const [flagSubmitting, setFlagSubmitting] = useState(false);
  const [flagSuccess,    setFlagSuccess]    = useState(false);

  // Promised supporters
  const [supporters,      setLocalSupporters] = useState<PromisedSupporter[]>([]);
  const [suppLoading,     setSuppLoading]     = useState(false);
  const [suppSaving,      setSuppSaving]      = useState(false);
  const [suppError,       setSuppError]       = useState<string | null>(null);
  const [suppDeleteError, setSuppDeleteError] = useState<string | null>(null);
  const [newSuppName,     setNewSuppName]     = useState("");
  const [newSuppWhatsapp, setNewSuppWhatsapp] = useState("");
  const [newSuppNote,     setNewSuppNote]     = useState("");

  // Media help request
  const [mediaReqSent,    setMediaReqSent]    = useState(false);
  const [mediaReqSending, setMediaReqSending] = useState(false);
  const [mediaReqError,   setMediaReqError]   = useState<string | null>(null);
  const [mediaReqAngle,   setMediaReqAngle]   = useState("");
  const [mediaReqWhy,     setMediaReqWhy]     = useState("");
  const [showMediaForm,   setShowMediaForm]   = useState(false);
  const [mediaReqCopied,  setMediaReqCopied]  = useState(false);

  // Direct-support contributions (owner view — phone shown only on verified rows)
  const [directContribs,       setDirectContribs]       = useState<DirectContrib[]>([]);
  const [directContribsLoaded, setDirectContribsLoaded] = useState(false);
  const [screenshotWorking,    setScreenshotWorking]    = useState<string | null>(null);

  // ── Load case ────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!hasHydrated) return;
    const fetchCase = async () => {
      setLoading(true);
      setError(null);
      setAccessDenied(false);
      try {
        const res = await api.get<{ data: CaseData }>(`/sponsorships/${caseId}/detail`);
        const rawJson = res.data as { data?: CaseData } & CaseData;
        const data: CaseData = rawJson.data ?? rawJson;

        if (data.status === "draft" && (!user || user.id !== data.owner_user_id)) {
          setAccessDenied(true); return;
        }
        const userRole = (user as { id: string; role?: string } | null)?.role;
        if (user && user.id !== data.owner_user_id && userRole !== "admin" && data.status !== "draft") {
          router.replace(data.public_code ? `/sponsorships/${data.public_code}` : `/sponsorships/${data.id}`);
          return;
        }
        setCaseData(data);
      } catch (err) {
        const ax = err as AxiosError<{ message?: string }>;
        if (ax.response?.status === 401 || ax.response?.status === 403) {
          setAccessDenied(true); return;
        }
        setError(ax.response?.data?.message ?? "Could not load this case.");
      } finally {
        setLoading(false);
      }
    };
    fetchCase();
  }, [hasHydrated, token, caseId, user, router]);

  // Load promised supporters
  useEffect(() => {
    if (!caseData) return;
    setSuppLoading(true);
    api.get<{ data: PromisedSupporter[] }>(`/sponsorships/${caseData.id}/promised-supporters`)
      .then((r) => { if (r.data?.data) setLocalSupporters(r.data.data); })
      .catch(() => {})
      .finally(() => setSuppLoading(false));

  // Load direct-support contributions (owner view)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseData?.id]);

  useEffect(() => {
    if (!caseData || directContribsLoaded) return;
    setDirectContribsLoaded(true);
    api.get<{ data: DirectContrib[] }>(`/sponsorships/${caseData.id}/contributions/all`)
      .then((r) => {
        const direct = (r.data?.data ?? []).filter((c) => c.type === "direct_support");
        setDirectContribs(direct);
      })
      .catch(() => {});
  }, [caseData?.id]);

  // Load draft report
  useEffect(() => {
    if (!caseData || reportLoaded) return;
    setReportLoaded(true);
    api.get<{ data: DraftReport }>(`/sponsorships/${caseData.id}/report/draft`)
      .then((r) => { if (r.data?.data) setReport(r.data.data); })
      .catch(() => {});
  }, [caseData, reportLoaded]);

  const addSupporter = async () => {
    if (!caseData || !newSuppName.trim()) return;
    setSuppSaving(true); setSuppError(null);
    try {
      const res = await api.post<{ data: PromisedSupporter }>(`/sponsorships/${caseData.id}/promised-supporters`, {
        name: newSuppName.trim(), whatsapp: newSuppWhatsapp.trim() || null, note: newSuppNote.trim() || null,
      });
      setLocalSupporters((prev) => [...prev, res.data.data ?? (res.data as unknown as PromisedSupporter)]);
      setNewSuppName(""); setNewSuppWhatsapp(""); setNewSuppNote("");
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setSuppError(ax.response?.data?.message ?? "Could not add supporter.");
    } finally { setSuppSaving(false); }
  };

  const deleteSupporter = async (suppId: string) => {
    if (!caseData) return;
    setSuppDeleteError(null);
    try {
      await api.delete(`/sponsorships/${caseData.id}/promised-supporters/${suppId}`);
      setLocalSupporters((prev) => prev.filter((s) => s.id !== suppId));
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setSuppDeleteError(ax.response?.data?.message ?? "Could not remove supporter.");
    }
  };

  const sendMediaRequest = async () => {
    if (!caseData || !mediaReqAngle.trim()) return;
    setMediaReqSending(true); setMediaReqError(null);
    try {
      await api.post(`/sponsorships/${caseData.id}/media-requests`, {
        story_angle: mediaReqAngle.trim(), why_now: mediaReqWhy.trim() || null,
      });
      setMediaReqSent(true); setShowMediaForm(false); setMediaReqAngle(""); setMediaReqWhy("");
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setMediaReqError(ax.response?.data?.message ?? "Could not send request.");
    } finally { setMediaReqSending(false); }
  };

  const pressPitchTemplate = caseData
    ? `PRESS PITCH — ${caseData.title}\n\nSport: ${caseData.sport}\nProvince: ${caseData.province ?? "Zimbabwe"}\n\nThe story:\n${caseData.story_short ?? "[Short description of the case]"}\n\nWhy now:\n${mediaReqWhy || "[Add why this story is timely]"}\n\nFor more information or to arrange an interview, please contact:\nGrassRoots Sports — grassrootssports.live`
    : "";

  const flagReport = async () => {
    if (!caseData) return;
    setFlagSubmitting(true);
    try {
      await api.post(`/sponsorships/${caseData.id}/report/flag`, { flag_note: flagNote.trim() });
      setFlagSuccess(true); setShowFlagForm(false); setFlagNote("");
      setReport((prev) => prev ? { ...prev, status: "flagged" } : prev);
    } catch { /* silent */ } finally {
      setFlagSubmitting(false);
    }
  };

  const requestVouch = async () => {
    if (!caseData) return;
    setVouchSubmitting(true); setVouchError(null);
    try {
      const res = await api.post<{ data: VouchRecord }>(`/sponsorships/${caseData.id}/vouch/request`, {
        voucher_user_id: vouchUserId,
        voucher_role:    vouchRole,
      });
      const newVouch: VouchRecord = res.data.data ?? (res.data as unknown as VouchRecord);
      setCaseData((prev) =>
        prev ? { ...prev, vouches: [...prev.vouches, newVouch], status: prev.status === "draft" ? "pending_vouch" : prev.status } : prev
      );
      setVouchSuccess(true); setShowVouchForm(false);
      setVouchUserId(""); setVouchRole("");
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setVouchError(ax.response?.data?.message ?? "Could not send vouch request.");
    } finally {
      setVouchSubmitting(false);
    }
  };

  const scrollToVouch = () => {
    document.getElementById("vouch")?.scrollIntoView({ behavior: "smooth" });
    setShowVouchForm(true);
    setVouchSuccess(false);
    setVouchError(null);
  };

  // ── Early returns ────────────────────────────────────────────────────────────

  if (!hasHydrated) return null;

  if (!user) {
    router.replace(`/login?next=/account/cases/${caseId}`);
    return null;
  }

  if (accessDenied) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-4">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-900">
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-lg font-bold text-gray-900">Sponsorship Case</h1>
          </div>
        </div>
        <div className="mx-auto max-w-2xl px-4 py-12 text-center">
          <AlertCircle size={40} className="mx-auto mb-3 text-gray-400" />
          <p className="mb-2 font-semibold text-gray-700">Sign in as the owner to view this draft</p>
          <p className="mb-6 text-sm text-gray-500">This case is not yet public. Only the case owner can view it.</p>
          <Link
            href={`/login?next=/account/cases/${caseId}`}
            className="inline-block rounded-lg px-5 py-2 text-sm font-semibold text-white"
            style={{ backgroundColor: "#1a5c2a" }}
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-4">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-900">
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-lg font-bold text-gray-900">My Case</h1>
          </div>
        </div>
        <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
          {[1, 2, 3].map((n) => <div key={n} className="h-28 animate-pulse rounded-2xl bg-white" />)}
        </div>
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-4">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-900">
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-lg font-bold text-gray-900">My Case</h1>
          </div>
        </div>
        <div className="mx-auto max-w-2xl px-4 py-6">
          <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error ?? "Case not found."}
          </div>
        </div>
      </div>
    );
  }

  const isOwner        = user.id === caseData.owner_user_id;
  const isAdmin        = (user as { id: string; role?: string }).role === "admin";
  const isOwnerOrAdmin = isOwner || isAdmin;
  const needsVouch     = isOwnerOrAdmin && (caseData.status === "draft" || caseData.status === "pending_vouch");
  const isLive         = caseData.status === "live";

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-4">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Link href="/account/cases" className="text-gray-500 hover:text-gray-900">
            <ArrowLeft size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold text-gray-900">{caseData.title}</h1>
            <p className="text-xs capitalize text-gray-500">{caseData.sport} · {caseData.category}</p>
          </div>
          <span className={`flex-shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLOUR[caseData.status] ?? "bg-gray-100 text-gray-700"}`}>
            {STATUS_LABEL[caseData.status] ?? caseData.status}
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">

        {submitted && (
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
            Your case has been submitted! Check your progress below.
          </div>
        )}

        {/* 1 — Progress tracker */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <ProgressTracker status={caseData.status} vouched={caseData.vouched} />
        </div>

        {/* 2 — What you've gained (always shown for owner) */}
        {isOwner && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-5">
            <h2 className="mb-3 text-sm font-semibold text-indigo-900">What you&apos;ve gained</h2>
            {(caseData.gains?.badges ?? []).length > 0 ? (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(caseData.gains?.badges ?? []).map((key) => {
                  const BADGE_LABELS: Record<string, string> = {
                    case_submitted:    "📋 Case Submitted",
                    case_vouched:      "✅ Case Vouched",
                    case_live:         "🎉 Case Live",
                    case_proof_posted: "📸 Proof Posted",
                  };
                  return (
                    <span key={key} className="rounded-full bg-white border border-indigo-200 px-2.5 py-1 text-xs font-medium text-indigo-800">
                      {BADGE_LABELS[key] ?? key}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="mb-3 text-xs text-indigo-700">No badges yet — submit your case to earn your first one.</p>
            )}
            {caseData.owner_passport_url && (
              <Link
                href={caseData.owner_passport_url}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
              >
                View your Talent Passport →
              </Link>
            )}
          </div>
        )}

        {/* 3 — Next step card */}
        {isOwnerOrAdmin && (
          <NextStepCard caseData={caseData} onScrollToVouch={scrollToVouch} />
        )}

        {/* 3b — Resubmit button (changes_requested, or building with open change_request) */}
        {isOwner && (caseData.status === "changes_requested" || (caseData.status === "building" && !!caseData.change_request)) && (
          <div className="mb-4">
            {resubmitError && (
              <div className="mb-2 rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-2 text-sm">{resubmitError}</div>
            )}
            <button
              onClick={resubmit}
              disabled={resubmitting}
              className="w-full rounded-2xl bg-[#1a5c2a] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#145222] disabled:opacity-60"
            >
              {resubmitting ? "Submitting…" : "I&apos;ve made the changes — Resubmit for review →"}
            </button>
          </div>
        )}

        {/* 4 — Eligibility checklist */}
        {isOwnerOrAdmin && ["draft", "pending_vouch", "in_review", "changes_requested"].includes(caseData.status) && token && (
          <EligibilityChecklist caseId={caseData.id} token={token} />
        )}

        {/* 4b — Team guardian media consent (team/school/academy cases only) */}
        {isOwner && ['team', 'school', 'academy'].includes(caseData.beneficiary_type ?? '')
          && !caseData.team_guardian_consent_at && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Action required</p>
            <p className="mb-3 text-sm font-semibold text-gray-900">Parent / Guardian media consent</p>
            <p className="mb-3 text-xs text-gray-700">
              Before this team case can be submitted, you must confirm that the parents or guardians
              of players in this team have agreed to their children appearing in photos and videos on this case.
            </p>
            <label className="flex items-start gap-3 cursor-pointer mb-3">
              <input
                type="checkbox"
                checked={teamConsentChecked}
                onChange={(e) => setTeamConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#1a5c2a]"
              />
              <span className="text-xs text-gray-700">
                I confirm that parents/guardians of players in this team have agreed to their
                children appearing in photos and videos on this case.{" "}
                <span className="text-red-500">*</span>
              </span>
            </label>
            {teamConsentError && (
              <p className="mb-2 text-xs text-red-600">{teamConsentError}</p>
            )}
            <button
              onClick={grantTeamConsent}
              disabled={!teamConsentChecked || teamConsentSaving}
              className="rounded-xl bg-[#1a5c2a] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#145222] disabled:opacity-50"
            >
              {teamConsentSaving ? "Saving…" : "Confirm consent"}
            </button>
          </div>
        )}

        {/* 5 — Case summary (read-only, edit via wizard) */}
        {isOwnerOrAdmin && (
          <CaseSummaryCard caseData={caseData} />
        )}

        {/* 6 — Vouch panel */}
        {needsVouch && (
          <div id="vouch">
            <VouchPanel
              caseId={caseData.id}
              caseStatus={caseData.status}
              vouches={caseData.vouches}
              token={token}
              base={BASE}
              showVouchForm={showVouchForm}
              setShowVouchForm={setShowVouchForm}
              eligibleCoaches={eligibleCoaches}
              setEligibleCoaches={setEligibleCoaches}
              eligibleLoading={eligibleLoading}
              setEligibleLoading={setEligibleLoading}
              vouchUserId={vouchUserId}
              setVouchUserId={setVouchUserId}
              vouchRole={vouchRole}
              setVouchRole={setVouchRole}
              vouchSubmitting={vouchSubmitting}
              vouchError={vouchError}
              setVouchError={setVouchError}
              vouchSuccess={vouchSuccess}
              onOpenForm={() => { setShowVouchForm(true); setVouchSuccess(false); setVouchError(null); }}
              requestVouch={requestVouch}
            />
          </div>
        )}

        {/* 6 — Share kit */}
        {caseData.public_code && isOwnerOrAdmin && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Share your case</h2>
            <p className="mb-3 select-all break-all font-mono text-xs text-gray-500">
              https://www.grassrootssports.live/sponsorships/{caseData.public_code}
            </p>
            {caseData.status !== "live" && (
              <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                Only you can open this link until GRS publishes your case.
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(
                    `https://www.grassrootssports.live/sponsorships/${caseData.public_code}`
                  ).then(() => {
                    setShareCopied(true);
                    setTimeout(() => setShareCopied(false), 2000);
                  });
                }}
                className="flex-1 rounded-xl border border-[#1a5c2a] py-2 text-xs font-semibold text-[#1a5c2a] transition-colors hover:bg-[#1a5c2a]/5"
              >
                {shareCopied ? "Copied!" : "Copy link"}
              </button>
              {isLive && (
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Support ${caseData.owner_name ?? "this athlete"} — ${caseData.title}\n\nhttps://www.grassrootssports.live/sponsorships/${caseData.public_code}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 rounded-xl bg-[#25D366] py-2 text-center text-xs font-semibold text-white transition-colors hover:bg-[#1ebe5d]"
                >
                  Share on WhatsApp
                </a>
              )}
            </div>
          </div>
        )}

        {/* 7 — THUTO / Amara report */}
        {report && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">
                  {report.writer === "amara" ? "Amara" : "THUTO"} Assessment
                  {report.status === "draft"   && <span className="ml-2 text-xs font-normal text-gray-400">(draft — not public yet)</span>}
                  {report.status === "flagged" && <span className="ml-2 text-xs font-semibold text-red-600">Flagged for review</span>}
                </h2>
                <p className="mt-0.5 text-xs text-gray-400">
                  Generated {new Date(report.generated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
                  Admin must approve before it appears on your public page.
                </p>
              </div>
              {report.level_band && (
                <span className="flex-shrink-0 rounded-full bg-[#1a5c2a]/10 px-2.5 py-1 text-xs font-semibold capitalize text-[#1a5c2a]">
                  {report.level_band}
                </span>
              )}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-gray-700">{report.public_summary}</p>
            {report.status !== "flagged" && !flagSuccess && (
              <div className="border-t border-gray-100 pt-3">
                {!showFlagForm ? (
                  <button onClick={() => setShowFlagForm(true)} className="text-xs text-gray-500 transition-colors hover:text-red-600">
                    Something wrong? Flag this report →
                  </button>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-700">What needs to be corrected?</label>
                    <textarea
                      value={flagNote}
                      onChange={(e) => setFlagNote(e.target.value)}
                      maxLength={500}
                      rows={3}
                      placeholder="Describe the issue…"
                      className="w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setShowFlagForm(false); setFlagNote(""); }}
                        className="flex-1 rounded-lg border border-gray-300 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={flagReport}
                        disabled={flagSubmitting || flagNote.trim().length < 10}
                        className="flex-1 rounded-lg bg-red-600 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {flagSubmitting ? "Sending…" : "Flag for review"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {(flagSuccess || report.status === "flagged") && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                Flagged — GRS admin will review and regenerate this report.
              </p>
            )}
          </div>
        )}

        {/* 8 — Introduction settings */}
        {isOwnerOrAdmin && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <h2 className="text-sm font-semibold text-gray-900">Introduction Settings</h2>
                <p className="mt-0.5 text-xs text-gray-500">Auto-accept sponsor connection requests without your review.</p>
                {caseData.is_minor && caseData.auto_accept_introductions && (
                  <p className="mt-2 text-xs font-medium text-amber-700">
                    ⚠ Minor case — consider keeping this off so you can review each sponsor.
                  </p>
                )}
              </div>
              <button
                role="switch"
                aria-checked={caseData.auto_accept_introductions}
                disabled={autoAcceptSaving}
                onClick={async () => {
                  const next = !caseData.auto_accept_introductions;
                  setAutoAcceptSaving(true);
                  try {
                    await api.patch(`/sponsorships/${caseData.id}/settings`, { auto_accept_introductions: next });
                    setCaseData((prev) => prev ? { ...prev, auto_accept_introductions: next } : prev);
                  } catch { /* silent */ } finally { setAutoAcceptSaving(false); }
                }}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${caseData.auto_accept_introductions ? "bg-[#1a5c2a]" : "bg-gray-200"} ${autoAcceptSaving ? "cursor-not-allowed opacity-50" : ""}`}
              >
                <span className={`mt-0.5 ml-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${caseData.auto_accept_introductions ? "translate-x-5" : "translate-x-0"}`} />
              </button>
            </div>
          </div>
        )}

        {/* 8b — Facebook share consent (adult owner, building or live only) */}
        {isOwnerOrAdmin && !caseData.is_minor && (caseData.status === 'building' || caseData.status === 'live') && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <h2 className="text-sm font-semibold text-gray-900">Share on GRS Facebook Page</h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  Allow GRS to post this case on the GRS Facebook Page to reach more potential sponsors.
                  Admin will review the post before it goes live.
                </p>
              </div>
              <button
                role="switch"
                aria-checked={!!caseData.social_share_consent}
                disabled={fbShareSaving}
                onClick={async () => {
                  const next = !caseData.social_share_consent;
                  setFbShareSaving(true);
                  try {
                    await api.post(`/sponsorships/${caseData.id}/social-consent`, { consent: next });
                    setCaseData((prev) => prev ? { ...prev, social_share_consent: next } : prev);
                  } catch { /* silent */ } finally { setFbShareSaving(false); }
                }}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${caseData.social_share_consent ? 'bg-[#1a5c2a]' : 'bg-gray-200'} ${fbShareSaving ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                <span className={`mt-0.5 ml-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${caseData.social_share_consent ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>
          </div>
        )}

        {/* 9 — Post an update (live only) */}
        {isLive && isOwnerOrAdmin && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Post an Update</h2>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {UPDATE_TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  onClick={() => setUpdateText(t.text)}
                  className="rounded-full border border-[#1a5c2a]/30 px-2.5 py-1 text-xs text-[#1a5c2a] transition-colors hover:bg-[#1a5c2a]/5"
                >
                  {t.label}
                </button>
              ))}
            </div>
            <textarea
              value={updateText}
              onChange={(e) => setUpdateText(e.target.value)}
              placeholder="Share a progress update with your sponsors…"
              rows={4}
              maxLength={1000}
              className="w-full resize-none rounded-xl border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
            />
            {updateError && <p className="mt-1 text-xs text-red-600">{updateError}</p>}
            <div className="mt-2 flex gap-2">
              <button
                onClick={copyUpdateForWhatsApp}
                disabled={!updateText.trim()}
                className="flex-1 rounded-xl border border-[#1a5c2a] py-2 text-xs font-semibold text-[#1a5c2a] transition-colors hover:bg-[#1a5c2a]/5 disabled:opacity-40"
              >
                {updateCopied ? "Copied!" : "Copy for WhatsApp"}
              </button>
              <button
                onClick={postUpdate}
                disabled={updatePosting || !updateText.trim()}
                className="flex-1 rounded-xl bg-[#1a5c2a] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#145222] disabled:opacity-50"
              >
                {updatePosting ? "Posting…" : updatePosted ? "Posted!" : "Post Update"}
              </button>
            </div>
          </div>
        )}

        {/* 9b — Support paused banner + proof form (owner action required) */}
        {isLive && caseData.support_paused && token && isOwnerOrAdmin && (
          <div className="rounded-2xl border border-orange-300 bg-orange-50 p-5 space-y-4">
            <div>
              <p className="text-sm font-semibold text-orange-900">Direct support is paused</p>
              <p className="text-xs text-orange-700 mt-0.5">
                {caseData.support_paused_reason ?? "GRS has paused new direct support while awaiting confirmation from the payee."}
              </p>
              <p className="text-xs text-orange-600 mt-2">
                Ask the payee to reply to the GRS WhatsApp confirmation message, then post proof of receipt below. Once verified, support will resume.
              </p>
            </div>
            <ProofUpdateForm
              caseId={caseData.id}
              token={token}
              needItems={[]}
              kind="proof"
              title="Post proof of receipt"
              subtitle="Upload a photo showing the support was received. This will clear the pause once GRS reviews."
              onProofAdded={() => {
                setCaseData((prev) => prev ? { ...prev, support_paused: false, support_paused_reason: null } : prev);
              }}
            />
          </div>
        )}

        {/* 9c — Direct supporters list (owner/admin — phone visible only on verified rows) */}
        {isOwnerOrAdmin && directContribs.length > 0 && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">Direct Supporters</h2>
            <div className="space-y-3">
              {directContribs.map((c) => {
                const isVerified = !!c.verified_at;
                const isRejected = !!c.rejected_at;
                const amount = c.value_cents ? `$${(c.value_cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "—";
                return (
                  <div key={c.id} className={`rounded-xl border px-4 py-3 ${
                    isVerified ? "border-green-200 bg-green-50" :
                    isRejected ? "border-red-100 bg-red-50" :
                                 "border-gray-100 bg-gray-50"
                  }`}>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="font-semibold text-gray-900">{c.supporter_name ?? "—"}</span>
                      <span className="font-medium text-gray-700">{amount}</span>
                      {c.ecash_reference && <span className="font-mono text-gray-500">Ref: {c.ecash_reference}</span>}
                      {isVerified && c.supporter_phone && (
                        <span className="font-mono text-[#1a5c2a]">{c.supporter_phone}</span>
                      )}
                      {c.payee_confirmed === true  && <span className="bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">Payee YES</span>}
                      {c.payee_confirmed === false && <span className="bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">Payee NO</span>}
                      {c.payee_confirmed === null  && <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">Waiting</span>}
                      {isVerified  && <span className="text-green-700 font-semibold">✓ Verified</span>}
                      {isRejected  && <span className="text-red-700 font-semibold">✗ Rejected</span>}
                      {!isVerified && !isRejected && <span className="text-amber-600">Pending</span>}
                      <span className="text-gray-400">{new Date(c.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                    </div>
                    {isRejected && c.rejection_note && (
                      <p className="text-xs text-red-600 italic mt-1">{c.rejection_note}</p>
                    )}
                    {c.supporter_message && (
                      <p className="text-xs text-gray-600 italic mt-1">&ldquo;{c.supporter_message}&rdquo;</p>
                    )}
                    {c.screenshot_url?.startsWith("private:") && (
                      <button
                        onClick={() => viewContribScreenshot(c.id)}
                        disabled={screenshotWorking === c.id}
                        className="mt-2 text-xs font-medium text-[#1a5c2a] border border-[#1a5c2a] rounded-lg px-2.5 py-1 hover:bg-[#1a5c2a]/5 disabled:opacity-60 transition-colors"
                      >
                        {screenshotWorking === c.id ? "Loading…" : "Screenshot ↗"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 10 — Contributions + proof (live only) */}
        {isLive && token && isOwnerOrAdmin && (
          <>
            <ContributionReporter
              caseId={caseData.id}
              token={token}
              needItems={[]}
              onContributionAdded={() => setShowProofPrompt(true)}
            />
            {showProofPrompt && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <p className="mb-1 font-semibold">Support recorded — post proof now</p>
                <p className="text-xs text-emerald-700">Share a photo or receipt so sponsors and the public can see the support arrived.</p>
              </div>
            )}
            <ProofUpdateForm
              caseId={caseData.id}
              token={token}
              needItems={[]}
              onProofAdded={() => setShowProofPrompt(false)}
            />
          </>
        )}

        {/* 11 — Promised supporters */}
        {isOwnerOrAdmin && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-gray-900">Promised Supporters</h2>
              <p className="mt-0.5 text-xs text-gray-500">Log people who have verbally committed. When the case goes live, one-tap WhatsApp links appear.</p>
            </div>
            {suppLoading ? (
              <p className="text-xs text-gray-400">Loading…</p>
            ) : (
              <div className="mb-4 space-y-2">
                {supporters.map((s) => (
                  <div key={s.id} className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">{s.name}</p>
                      {s.whatsapp && <p className="text-xs text-gray-400">{s.whatsapp}</p>}
                      {s.note    && <p className="truncate text-xs text-gray-500">{s.note}</p>}
                      <span className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-xs font-medium ${
                        s.status === "connected" ? "bg-green-100 text-green-700"
                        : s.status === "messaged" ? "bg-blue-50 text-blue-700"
                        : "bg-gray-100 text-gray-600"
                      }`}>
                        {s.status}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {s.wame_link && (
                        <a href={s.wame_link} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-green-700 hover:underline">
                          WhatsApp →
                        </a>
                      )}
                      <button onClick={() => deleteSupporter(s.id)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                    </div>
                  </div>
                ))}
                {supporters.length === 0 && <p className="text-xs italic text-gray-400">No promised supporters yet.</p>}
              </div>
            )}
            {suppDeleteError && <p className="mb-2 text-xs text-red-600">{suppDeleteError}</p>}
            <div className="space-y-2 rounded-xl border border-dashed border-gray-300 p-3">
              <p className="text-xs font-medium text-gray-700">Add a supporter</p>
              <input type="text" value={newSuppName} onChange={(e) => setNewSuppName(e.target.value)} placeholder="Name" maxLength={100} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              <input type="text" value={newSuppWhatsapp} onChange={(e) => setNewSuppWhatsapp(e.target.value)} placeholder="WhatsApp number (optional)" maxLength={30} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              <input type="text" value={newSuppNote} onChange={(e) => setNewSuppNote(e.target.value)} placeholder="Note (optional)" maxLength={200} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              {suppError && <p className="text-xs text-red-600">{suppError}</p>}
              <button
                onClick={addSupporter}
                disabled={suppSaving || !newSuppName.trim()}
                className="w-full rounded-xl bg-[#1a5c2a] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#145222] disabled:opacity-50"
              >
                {suppSaving ? "Adding…" : "Add Supporter"}
              </button>
            </div>
          </div>
        )}

        {/* 12 — Ask GRS for media help (live only) */}
        {isLive && isOwnerOrAdmin && (
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Ask GRS for Media Help</h2>
                <p className="mt-0.5 text-xs text-gray-500">Request coverage — GRS will reach out to journalists on your behalf.</p>
              </div>
              {!showMediaForm && !mediaReqSent && (
                <button onClick={() => setShowMediaForm(true)} className="shrink-0 text-xs font-medium text-[#1a5c2a] hover:underline">
                  Request →
                </button>
              )}
            </div>
            {mediaReqSent && (
              <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700">
                Request sent! GRS will review and follow up.
              </p>
            )}
            {showMediaForm && !mediaReqSent && (
              <div className="mt-2 space-y-2">
                <textarea
                  value={mediaReqAngle}
                  onChange={(e) => setMediaReqAngle(e.target.value)}
                  placeholder="Describe the story angle (what makes this case newsworthy?)"
                  rows={3}
                  maxLength={2000}
                  className="w-full resize-none rounded-xl border border-gray-300 px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
                <textarea
                  value={mediaReqWhy}
                  onChange={(e) => setMediaReqWhy(e.target.value)}
                  placeholder="Why now? (optional — upcoming event, deadline, etc.)"
                  rows={2}
                  maxLength={1000}
                  className="w-full resize-none rounded-xl border border-gray-300 px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <p className="text-xs font-medium text-gray-700">Copyable press pitch</p>
                    <button
                      onClick={() => { navigator.clipboard.writeText(pressPitchTemplate); setMediaReqCopied(true); setTimeout(() => setMediaReqCopied(false), 2000); }}
                      className="text-xs font-medium text-[#1a5c2a] hover:underline"
                    >
                      {mediaReqCopied ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap text-xs leading-relaxed text-gray-500">{pressPitchTemplate}</pre>
                </div>
                {mediaReqError && <p className="text-xs text-red-600">{mediaReqError}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={() => { setShowMediaForm(false); setMediaReqAngle(""); setMediaReqWhy(""); }}
                    className="flex-1 rounded-lg border border-gray-300 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={sendMediaRequest}
                    disabled={mediaReqSending || mediaReqAngle.trim().length < 10}
                    className="flex-1 rounded-lg bg-[#1a5c2a] py-1.5 text-xs font-semibold text-white hover:bg-[#145222] disabled:opacity-50"
                  >
                    {mediaReqSending ? "Sending…" : "Send Request"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
