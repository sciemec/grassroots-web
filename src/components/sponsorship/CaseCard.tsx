// src/components/sponsorship/CaseCard.tsx
// Shared sponsorship case card — used on /sponsorships and the home page CampaignStrip.

import Link from "next/link";
import TrustBadge, { TrustLevel } from "@/components/sponsorship/TrustBadge";

export const SPORT_EMOJI: Record<string, string> = {
  football: "⚽", rugby: "🏉", athletics: "🏃", netball: "🏐",
  basketball: "🏀", cricket: "🏏", swimming: "🏊", tennis: "🎾",
  volleyball: "🏐", hockey: "🏑",
};

export interface SponsorshipCase {
  id: string;
  public_code?: string;
  title: string;
  sport: string;
  category: string;
  story_short: string | null;
  cover_image_url: string | null;
  status: string;
  owner_name: string;
  province: string | null;
  age_group: string | null;
  vouched: boolean;
  trust_level?: string | null;
  is_strong_case?: boolean;
  introduction_count: number;
  target_cents: number | null;
  deadline_at: string | null;
  created_at: string;
  owner_user_id?: string;
}

function ownerShortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function CaseCard({
  c,
  currentUserId,
  activeCaseIds,
}: {
  c: SponsorshipCase;
  currentUserId?: string;
  activeCaseIds: Set<string>;
}) {
  const sportEmoji = SPORT_EMOJI[c.sport?.toLowerCase()] ?? "🏅";
  const excerpt    = c.story_short ?? c.title;
  const isOwner    = !!currentUserId && currentUserId === c.owner_user_id;
  const hasIntro   = activeCaseIds.has(c.id);

  return (
    <Link
      href={`/sponsorships/${c.public_code ?? c.id}`}
      className="group block bg-white rounded-2xl overflow-hidden border border-gray-200 hover:border-[#1a5c2a] hover:shadow-md transition-all"
    >
      <div className="relative h-44 bg-gradient-to-br from-[#1a5c2a] to-[#2e7d45] overflow-hidden">
        {c.cover_image_url ? (
          <img
            src={c.cover_image_url}
            alt={c.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="flex items-center justify-center h-full text-5xl opacity-60">
            {sportEmoji}
          </div>
        )}
        <span className="absolute top-3 left-3 bg-white/90 text-[#1a5c2a] text-xs font-semibold px-2 py-0.5 rounded-full capitalize">
          {sportEmoji} {c.sport}
        </span>
        <span className="absolute top-3 right-3 flex flex-col items-end gap-1">
          {c.status === "building" && (
            <span className="bg-yellow-400 text-yellow-900 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
              Building
            </span>
          )}
          {c.is_strong_case && (
            <span className="bg-[#c8962a] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
              &#x2605; Strong case
            </span>
          )}
          {c.trust_level && c.trust_level !== "unverified" && (
            <TrustBadge level={c.trust_level as TrustLevel} />
          )}
        </span>
      </div>

      <div className="p-4">
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
          <span className="capitalize">{c.category?.replace(/_/g, " ")}</span>
          {c.province && <><span>·</span><span>{c.province}</span></>}
          {c.age_group && (
            <>
              <span>·</span>
              <span className="capitalize">
                {c.age_group.replace(/(\d)_(\d)/g, "$1-$2").replace(/_/g, " ")}
              </span>
            </>
          )}
        </div>

        <h3 className="font-semibold text-gray-900 text-sm leading-snug mb-2 line-clamp-2 group-hover:text-[#1a5c2a] transition-colors">
          {c.title}
        </h3>

        {excerpt && (
          <p className="text-xs text-gray-500 line-clamp-2 mb-3">{excerpt}</p>
        )}

        {c.target_cents != null && (
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold" style={{ color: "#1a5c2a" }}>
              Seeking USD {(c.target_cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </span>
            {c.deadline_at && (() => {
              const days = Math.ceil(
                (new Date(c.deadline_at).getTime() - Date.now()) / 86_400_000,
              );
              return (
                <span className="text-xs" style={{ color: days <= 3 ? "#dc2626" : "#9ca3af" }}>
                  {days < 0 ? "Closed" : days === 0 ? "Last day!" : `${days}d left`}
                </span>
              );
            })()}
          </div>
        )}

        <div className="flex items-center justify-between mb-3">
          <span className="text-xs text-gray-500">
            {c.introduction_count > 0
              ? `${c.introduction_count} sponsor${c.introduction_count === 1 ? "" : "s"} interested`
              : "Be the first sponsor"}
          </span>
          <span className="text-xs text-gray-400">{ownerShortName(c.owner_name)}</span>
        </div>

        <div
          className={`w-full text-center text-xs font-semibold py-2 rounded-lg transition-colors ${
            isOwner
              ? "bg-gray-100 text-gray-500"
              : hasIntro
              ? "bg-green-700 text-white"
              : "bg-[#1a5c2a] hover:bg-[#145222] text-white"
          }`}
        >
          {isOwner ? "Your case" : hasIntro ? "Request sent \u2713" : "View case"}
        </div>
      </div>
    </Link>
  );
}
