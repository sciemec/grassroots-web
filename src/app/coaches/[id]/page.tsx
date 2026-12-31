"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { MapPin, ChevronLeft, Users, Shield, Flag } from "lucide-react";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { TeamInterestForm } from "@/components/team-interest-form";

// ── Types ─────────────────────────────────────────────────────────────────────

interface CoachDetail {
  id: string;
  name: string | null;
  photo_url: string | null;
  org_name: string | null;
  province: string | null;
  sport: string | null;
  district: string | null;
  area: string | null;
  age_groups_coached: string[];
  squad_gender: string | null;
  squad_count: number;
  is_verified: boolean;
  is_tfz: boolean;
  active_team_case_id: string | null;
  accepts_interest?: boolean;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const GRS_GREEN = "#1a5c2a";
const BG        = "#f4f2ee";

const PHASE_LABEL: Record<string, string> = {
  foundation: "Foundation", development: "Development", performance: "Performance",
};

const GENDER_LABEL: Record<string, string> = {
  boys: "Boys", girls: "Girls", mixed: "Mixed", open: "Open",
};

const SPORT_EMOJI: Record<string, string> = {
  football: "⚽", rugby: "🏉", athletics: "🏃", netball: "⛹️",
  basketball: "🏀", cricket: "🏏", swimming: "🏊", tennis: "🎾",
  volleyball: "🏐", hockey: "🏑",
};

// ── Skeleton ──────────────────────────────────────────────────────────────────

function PageSkeleton() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: BG }}>
      <PublicNavbar />
      <div className="max-w-2xl mx-auto px-4 pt-20 pb-12 animate-pulse space-y-4">
        <div className="h-4 w-24 bg-gray-200 rounded" />
        <div className="bg-white rounded-2xl border border-gray-200 p-6 flex gap-4">
          <div className="w-16 h-16 rounded-full bg-gray-200 shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-5 w-48 bg-gray-200 rounded" />
            <div className="h-3 w-32 bg-gray-100 rounded" />
            <div className="flex gap-1 mt-2">
              <div className="h-5 w-20 bg-gray-100 rounded-full" />
              <div className="h-5 w-16 bg-gray-100 rounded-full" />
            </div>
          </div>
        </div>
        <div className="h-16 bg-gray-200 rounded-2xl" />
        <div className="h-12 bg-gray-200 rounded-xl" />
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CoachPublicPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";

  const [coach, setCoach]         = useState<CoachDetail | null>(null);
  const [loading, setLoading]     = useState(true);
  const [notFound, setNotFound]   = useState(false);
  const [askDone, setAskDone]           = useState(false);
  const [askLoading, setAskLoading]     = useState(false);
  const [reported, setReported]         = useState(false);
  const [showInterestForm, setShowInterestForm] = useState(false);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/public/coaches/${id}`)
      .then((r) => {
        if (!r.ok) { setNotFound(true); return null; }
        return r.json();
      })
      .then((data) => { if (data) setCoach(data); })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAskForCase = async () => {
    setAskLoading(true);
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/public/coaches/${id}/ask-for-case`, {
        method: "POST",
      });
      setAskDone(true);
    } catch {
      setAskDone(true); // show success anyway — backend is best-effort
    } finally {
      setAskLoading(false);
    }
  };

  const handleReport = async () => {
    if (reported) return;
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/public/coaches/${id}/report`, {
        method: "POST",
      });
    } catch { /* silent */ }
    setReported(true);
  };

  if (loading) return <PageSkeleton />;

  if (notFound) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: BG }}>
        <PublicNavbar />
        <div className="max-w-2xl mx-auto px-4 pt-32 text-center">
          <p className="text-gray-500 text-sm mb-4">This coach listing is not available.</p>
          <Link href="/players?tab=coaches"
            className="text-sm font-semibold underline"
            style={{ color: GRS_GREEN }}>
            ← Back to Find a Coach
          </Link>
        </div>
      </div>
    );
  }

  if (!coach) return null;

  const initials   = (coach.name ?? "?").split(" ").map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  const sportKey   = coach.sport?.toLowerCase() ?? "";
  const sportEmoji = SPORT_EMOJI[sportKey] ?? "🏅";
  const sportLabel = coach.sport ? coach.sport.charAt(0).toUpperCase() + coach.sport.slice(1) : null;
  const locations  = [coach.province, coach.district, coach.area].filter(Boolean) as string[];

  return (
    <div style={{ minHeight: "100vh", backgroundColor: BG }}>
      <PublicNavbar />

      <div className="max-w-2xl mx-auto px-4 pt-20 pb-12">

        {/* Back link */}
        <Link
          href="/players?tab=coaches"
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-5"
        >
          <ChevronLeft size={15} /> Find a Coach
        </Link>

        {/* Profile header */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-4">
          <div className="flex items-start gap-4">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center text-white font-bold text-lg shrink-0 overflow-hidden"
              style={{ background: GRS_GREEN }}
            >
              {coach.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coach.photo_url} alt={initials} className="w-16 h-16 object-cover object-top" />
              ) : (
                initials
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-gray-900">{coach.name ?? "Coach"}</h1>
                {coach.is_verified && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700">
                    <Shield size={11} /> Verified
                  </span>
                )}
                {coach.is_tfz && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold text-white"
                    style={{ background: GRS_GREEN }}>
                    TFZ
                  </span>
                )}
              </div>

              <p className="text-sm text-gray-500 mt-0.5">
                {coach.org_name ?? "Independent Coach"}
              </p>

              {locations.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {locations.map((loc, i) => (
                    <span key={i} className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">
                      <MapPin size={10} /> {loc}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stats + tags */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-4">
          <div className="flex flex-wrap gap-2">
            {sportLabel && (
              <span className="px-3 py-1 rounded-full text-sm bg-green-50 font-medium"
                style={{ color: GRS_GREEN }}>
                {sportEmoji} {sportLabel}
              </span>
            )}
            <span className="flex items-center gap-1 px-3 py-1 rounded-full text-sm bg-gray-100 text-gray-600 font-medium">
              <Users size={13} /> {coach.squad_count} registered players
            </span>
            {coach.squad_gender && (
              <span className="px-3 py-1 rounded-full text-sm bg-blue-50 text-blue-700 font-medium">
                {GENDER_LABEL[coach.squad_gender] ?? coach.squad_gender}
              </span>
            )}
            {(coach.age_groups_coached ?? []).map((ag) => (
              <span key={ag} className="px-3 py-1 rounded-full text-sm bg-amber-50 text-amber-700 font-medium">
                {PHASE_LABEL[ag] ?? ag}
              </span>
            ))}
          </div>
        </div>

        {/* Support CTA */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-4">
          <h2 className="font-semibold text-gray-900 mb-1">Support this team</h2>
          <p className="text-sm text-gray-500 mb-4">
            Help this coach and their players by connecting with their sponsorship case.
          </p>

          {coach.active_team_case_id ? (
            <Link
              href={`/sponsorships/${coach.active_team_case_id}`}
              className="block w-full text-center rounded-xl px-5 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
              style={{ background: GRS_GREEN }}
            >
              View sponsorship case &rarr;
            </Link>
          ) : askDone ? (
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-700 font-medium text-center">
              The coach has been notified of your interest.
            </div>
          ) : (
            <button
              onClick={handleAskForCase}
              disabled={askLoading}
              className="w-full rounded-xl px-5 py-3 text-sm font-bold border-2 transition-colors disabled:opacity-50"
              style={{ borderColor: GRS_GREEN, color: GRS_GREEN }}
            >
              {askLoading ? "Sending…" : "Ask this coach to open a case"}
            </button>
          )}

          {coach.accepts_interest && (
            <>
              <div className="border-t border-gray-100 my-4" />
              {showInterestForm ? (
                <TeamInterestForm
                  coachId={id}
                  teamName={coach.org_name ?? "this team"}
                  onCancel={() => setShowInterestForm(false)}
                />
              ) : (
                <button
                  onClick={() => setShowInterestForm(true)}
                  className="w-full rounded-xl px-5 py-3 text-sm font-bold border-2 transition-colors"
                  style={{ borderColor: GRS_GREEN, color: GRS_GREEN }}
                >
                  I&apos;d like to help
                </button>
              )}
            </>
          )}

          <p className="text-xs text-gray-400 mt-3 leading-relaxed">
            GRS never holds money. All support arrangements are between you and the coach/team directly.
            GrassRoots Sports connects parties only — it does not facilitate payments.
          </p>
        </div>

        {/* Report */}
        <div className="text-center pt-2">
          {reported ? (
            <p className="text-xs text-gray-400">Reported. Our team will review this listing.</p>
          ) : (
            <button
              onClick={handleReport}
              className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-red-400 transition-colors"
            >
              <Flag size={11} /> Report this listing
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
