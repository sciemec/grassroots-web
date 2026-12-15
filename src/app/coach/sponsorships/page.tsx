"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface CoachCase {
  id: string;
  title: string;
  beneficiary_type: string;
  beneficiary_name: string | null;
  squad_member_id: string | null;
  status: string;
  is_minor: boolean;
  missing: string[];
  created_at: string;
  edit_url: string;
  view_url: string;
}

const STATUS_LABEL: Record<string, string> = {
  draft:         "Draft",
  pending_vouch: "Pending Vouch",
  in_review:     "In Review",
  live:          "Live",
  paused:        "Paused",
  closed:        "Closed",
  rejected:      "Rejected",
};

const STATUS_COLOR: Record<string, string> = {
  draft:         "bg-gray-100 text-gray-700",
  pending_vouch: "bg-yellow-100 text-yellow-800",
  in_review:     "bg-blue-100 text-blue-800",
  live:          "bg-green-100 text-green-800",
  paused:        "bg-orange-100 text-orange-700",
  closed:        "bg-gray-200 text-gray-600",
  rejected:      "bg-red-100 text-red-700",
};

const MISSING_LABEL: Record<string, string> = {
  guardian_consent:        "⏳ Awaiting parent consent",
  consent_pending:         "📱 Consent code sent",
  consent_phone_mismatch:  "⚠️ Consent: check phone",
  team_guardian_consent:   "☑️ Parents/guardian media consent needed",
  coach_declaration:       "☑️ Coach declaration needed",
  team_letter:             "📄 Upload club letter",
  letter_pending:          "🔍 Letter under review",
  letter_rejected:         "❌ Letter rejected",
  cover_photo:             "🖼️ No cover photo",
  story:                   "✍️ Story too short",
};

const LETTER_CHIP_TAGS = new Set(["team_letter", "letter_rejected"]);

function MissingChip({ tag, href }: { tag: string; href?: string }) {
  const label = MISSING_LABEL[tag] ?? tag;
  const isWarn = tag.includes("mismatch") || tag.includes("rejected");
  const cls = `inline-flex items-center text-xs px-2 py-0.5 rounded-full font-medium mr-1 mb-1 ${
    isWarn ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
  }`;
  if (href) {
    return (
      <Link href={href} className={cls + " underline-offset-2 hover:underline"}>
        {label}
      </Link>
    );
  }
  return <span className={cls}>{label}</span>;
}

function CaseRow({ c }: { c: CoachCase }) {
  const statusColor = STATUS_COLOR[c.status] ?? "bg-gray-100 text-gray-700";
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-2 shadow-sm">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <p className="font-semibold text-gray-900 text-sm leading-tight">{c.title}</p>
          {c.beneficiary_name && (
            <p className="text-xs text-gray-500 mt-0.5">{c.beneficiary_name}</p>
          )}
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${statusColor}`}>
          {STATUS_LABEL[c.status] ?? c.status}
        </span>
      </div>

      {c.missing.length > 0 && (
        <div className="flex flex-wrap mt-1">
          {c.missing.map((m) => (
            <MissingChip
              key={m}
              tag={m}
              href={LETTER_CHIP_TAGS.has(m) ? `/account/cases/${c.id}` : undefined}
            />
          ))}
        </div>
      )}

      <div className="flex gap-2 mt-1 flex-wrap">
        <Link
          href={c.edit_url}
          className="text-xs px-3 py-1.5 rounded-lg bg-[#1a5c2a] text-white font-medium hover:bg-[#154f24] transition-colors"
        >
          Edit
        </Link>
        {c.status === "live" && (
          <Link
            href={c.view_url}
            className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
          >
            View
          </Link>
        )}
        {c.status === "live" && (
          <Link
            href={
              c.squad_member_id
                ? `/coach/cards?template=player&id=${c.squad_member_id}`
                : `/coach/cards?template=team`
            }
            className="text-xs px-3 py-1.5 rounded-lg border border-[#c8962a] text-[#c8962a] font-medium hover:bg-amber-50 transition-colors"
          >
            Make a card
          </Link>
        )}
      </div>
    </div>
  );
}

export default function CoachSponsorshipsPage() {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const user  = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [cases, setCases]       = useState<CoachCase[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [consentUrl, setConsentUrl] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [copied, setCopied]     = useState(false);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || (user.role !== "coach" && user.role !== "admin")) {
      router.push("/login");
      return;
    }
    fetchCases();
  }, [hasHydrated, user]);

  async function fetchCases() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/coach/sponsorship-cases`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      setCases(json.data ?? []);
    } catch {
      setError("Could not load cases. Please refresh.");
    } finally {
      setLoading(false);
    }
  }

  async function generateConsentLink() {
    setLinkLoading(true);
    try {
      const res = await fetch(`${API}/coach/consent-link`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      setConsentUrl(json.url);
    } catch {
      alert("Failed to generate consent link. Please try again.");
    } finally {
      setLinkLoading(false);
    }
  }

  async function copyConsentLink() {
    if (!consentUrl) return;
    await navigator.clipboard.writeText(consentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!hasHydrated) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1a5c2a] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <h1 className="text-xl font-bold text-gray-900">My players&apos; cases</h1>
        <div className="flex gap-2 flex-wrap">
          <Link
            href="/sponsorships/new?for=player"
            className="text-sm px-4 py-2 rounded-lg bg-[#1a5c2a] text-white font-semibold hover:bg-[#154f24] transition-colors"
          >
            + Case for a player
          </Link>
          <Link
            href="/sponsorships/new?type=team&for=team"
            className="text-sm px-4 py-2 rounded-lg border border-[#1a5c2a] text-[#1a5c2a] font-semibold hover:bg-green-50 transition-colors"
          >
            + Case for a team
          </Link>
        </div>
      </div>

      {/* Parent consent link card */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-5">
        <p className="text-sm font-semibold text-blue-900 mb-1">Parent consent link</p>
        <p className="text-xs text-blue-700 mb-3">
          Share this link in your parents&apos; WhatsApp group. Parents pick their child and confirm consent — no account needed.
        </p>
        {consentUrl ? (
          <div className="flex items-center gap-2 flex-wrap">
            <code className="text-xs bg-white border border-blue-200 rounded px-2 py-1 flex-1 truncate">
              {consentUrl}
            </code>
            <button
              onClick={copyConsentLink}
              className="text-xs px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent("Parents: tap this link to give consent for your child to have a sponsorship case on Grassroots Sports: " + consentUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs px-3 py-1.5 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700 transition-colors whitespace-nowrap"
            >
              Share on WhatsApp
            </a>
          </div>
        ) : (
          <button
            onClick={generateConsentLink}
            disabled={linkLoading}
            className="text-xs px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {linkLoading ? "Generating…" : "Generate consent link"}
          </button>
        )}
      </div>

      {/* Cases list */}
      {loading && (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-7 w-7 border-2 border-[#1a5c2a] border-t-transparent" />
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{error}</div>
      )}

      {!loading && !error && cases.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <p className="text-sm">No cases yet.</p>
          <p className="text-xs mt-1">Create a case for one of your players to get started.</p>
        </div>
      )}

      {!loading && cases.length > 0 && (
        <div className="flex flex-col gap-3">
          {cases.map((c) => (
            <CaseRow key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}
