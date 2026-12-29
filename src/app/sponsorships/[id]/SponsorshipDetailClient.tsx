"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { trackEvent, trackCustomEvent } from "@/lib/meta-pixel";
import { PublicNavbar } from "@/components/layout/public-navbar";
import ProgressDisplay from "@/components/sponsorship/ProgressDisplay";
import RewardsPanel from "@/components/sponsorship/RewardsPanel";
import SupportNowModal from "@/components/sponsorship/SupportNowModal";
import VerificationSealBadge from "@/components/sponsorship/VerificationSealBadge";

interface MediaItem {
  id: string;
  type: "photo" | "video";
  source: "arena" | "upload" | "youtube";
  arena_post_id: string | null;
  url: string;
  thumbnail_url: string | null;
  caption: string | null;
  is_cover: boolean;
}

interface SponsorshipCase {
  id: string;
  public_code?: string;
  title: string;
  sport: string;
  category: string;
  story: string | null;
  story_short: string | null;
  cover_image_url: string | null;
  status: string;
  owner_name: string;
  owner_user_id?: string | null;
  province: string | null;
  age_group: string | null;
  vouched: boolean;
  introduction_count: number;
  target_cents: number | null;
  currency?: string | null;
  deadline_at?: string | null;
  suggested_payee: string | null;
  created_at: string;
  voucher_name?: string | null;
  voucher_org?: string | null;
  updates?: CaseUpdate[];
  my_introduction?: IntroRequest | null;
  vouches?: VouchRecord[];
  financial_literacy_complete?: boolean;
  player?: PlayerData | null;
  auto_accept_introductions?: boolean;
  media?: MediaItem[];
  report?: CaseReport | null;
  share_count?: number;
  supporters?: Supporter[];
  rewards?: Reward[];
  packages?: SponsorPackage[];   // backward compat
  tiers?: RecognitionTier[];     // backward compat
  support_paused?: boolean;
  support_paused_reason?: string | null;
  is_featured_kitup?: boolean;
  // Verification seal (Part 2)
  seal_code?: string | null;
  verification_level?: "verified" | "vouched" | "unverified" | null;
  story_origin?: "owner_written" | "ai_assisted" | null;
  beneficiary_type?: string | null;
  // Part 3B
  player_id?: string | null;
  registered_at?: string | null;      // "July 2025"
  roster_size?: number | null;
  player_profile_public?: boolean;
  // raw backend fields that need normalising
  vouched_by?: { org_name?: string | null; confirmed_at?: string | null } | null;
  financial_literacy?: { owner?: boolean; player?: boolean; guardian?: boolean } | null;
  is_minor?: boolean;
  progress?: {
    target_cents: number;
    verified_cents: number;
    unverified_cents: number;
    verified_pct: number;
    unverified_pct: number;
    disclaimer: string;
    needs: { id: string; item: string; qty: number; unit_cost_cents: number; total_cents: number; covered: boolean }[];
  } | null;
}

interface Supporter {
  organisation_name: string | null;
  logo_url: string | null;
  website_url: string | null;
  bio: string | null;
}

interface Reward {
  id: string;
  title: string;
  description: string | null;
  amount_cents: number | null;
  quantity_limit: number | null;
  claimed_count: number;
  needs_address: boolean;
  duration: string | null;
  photo_url: string | null;
  sort_order: number;
  tier_id: string | null;
  template_id: string | null;
  is_shoutout: boolean;
  social_platforms: string[] | null;
}

// Kept for one-release backward compat (old cases may still have these in the API response)
interface SponsorPackage {
  id: string;
  name: string;
  suggested_value_cents: number | null;
  description: string | null;
  sort_order: number;
}

interface RecognitionTier {
  id: string;
  title: string;
  min_value_cents: number;
  description: string | null;
  photo_url: string | null;
  quantity_limit: number | null;
  claimed_count: number;
}

interface SkillRating {
  skill_code: string;
  rating: number;
}

interface PlayerHighlight {
  id: string;
  event_type: string;
  speed_kmh: number | null;
  r2_url: string | null;
  created_at: string;
}

interface PlayerData {
  first_name: string;
  surname?: string;
  position?: string;
  sport?: string;
  age_group?: string;
  avatar_url?: string | null;
  club?: string | null;
  skill_ratings?: SkillRating[];
  highlights?: PlayerHighlight[];
}

interface VouchRecord {
  id: string;
  status: string;
  voucher_org_name: string | null;
  invite_whatsapp: string | null;
  voucher?: { id: string; name: string } | null;
}

interface CaseUpdate {
  id: string;
  kind?: string;
  title?: string;
  body: string;
  created_at: string;
}

interface CaseReport {
  id: string;
  writer: "thuto" | "amara";
  public_summary: string;
  level_band: string;
  generated_at: string;
  status: "draft" | "approved" | "flagged";
}

interface IntroRequest {
  id: string;
  status: string;
  offer_cents: number | null;
  message: string | null;
  created_at: string;
}

interface OwnerIntro {
  id: string;
  status: string;
  sponsor_user_id: string | null;
  offer_cents: number | null;
  message: string | null;
  sponsor_name: string | null;
  sponsor_email: string | null;
  created_at: string;
}

interface IntroAgreement {
  id: string;
  introduction_request_id: string;
  agreed_amount_cents: number | null;
  currency: string;
  payee_name: string | null;
  what_sponsor_provides: string | null;
  what_sponsor_receives: string | null;
  notes: string | null;
  status: "draft" | "confirmed";
  created_at: string;
  updated_at: string;
}

// ─── helpers ────────────────────────────────────────────────────────────────

function normalizeCase(raw: Record<string, unknown>): SponsorshipCase {
  const vouched_by = raw.vouched_by as SponsorshipCase["vouched_by"];
  const financial_literacy = raw.financial_literacy as SponsorshipCase["financial_literacy"];
  return {
    ...(raw as unknown as SponsorshipCase),
    voucher_org:
      (raw.voucher_org as string | null) ??
      vouched_by?.org_name ??
      null,
    financial_literacy_complete:
      (raw.financial_literacy_complete as boolean | undefined) ??
      financial_literacy?.owner ??
      false,
  };
}

function daysUntil(dateStr: string): number {
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
}

function fmt(cents: number, currency = "USD") {
  return `${currency} ${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

// ─── constants ───────────────────────────────────────────────────────────────

const SPORT_EMOJI: Record<string, string> = {
  football: "⚽", rugby: "🏉", athletics: "🏃", netball: "🏐",
  basketball: "🏀", cricket: "🏏", swimming: "🏊", tennis: "🎾",
  volleyball: "🏐", hockey: "🏑",
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; step: number }> = {
  draft:         { label: "Draft",         color: "#6b7280", bg: "#f3f4f6", step: 0 },
  pending_vouch: { label: "Pending Vouch", color: "#7c3aed", bg: "#ede9fe", step: 1 },
  in_review:     { label: "Under Review",  color: "#d97706", bg: "#fef3c7", step: 2 },
  building:      { label: "Building",      color: "#b45309", bg: "#fef3c7", step: 3 },
  live:          { label: "Active",        color: "#16a34a", bg: "#dcfce7", step: 4 },
  funded:        { label: "Funded",        color: "#0369a1", bg: "#dbeafe", step: 5 },
  closed:        { label: "Closed",        color: "#6b7280", bg: "#f3f4f6", step: 6 },
};

const JOURNEY_STEPS = ["Draft", "Vouch", "Review", "Live"];

const PAYEE_LABELS: Record<string, string> = {
  send_money_directly: "Send money directly to a named account (EcoCash, OneMoney, InnBucks, or bank)",
  items_direct:        "Items delivered directly to the athlete",
  pay_supplier:        "Pay a named shop or supplier on the athlete's behalf",
  pay_institution:     "Pay the school or academy directly",
};

// ─── component ───────────────────────────────────────────────────────────────

export default function SponsorshipDetailClient({ id, submitted = false, previewMode = false }: { id: string; submitted?: boolean; previewMode?: boolean }) {
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const router = useRouter();

  const [caseData, setCaseData] = useState<SponsorshipCase | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [notFound, setNotFound] = useState(false);

  // share
  const [copied, setCopied] = useState(false);

  // intro request modal
  const [showIntroModal,    setShowIntroModal]    = useState(false);
  const [introMessage,      setIntroMessage]      = useState("");
  const [introOffer,        setIntroOffer]         = useState("");
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [submitting,        setSubmitting]         = useState(false);
  const [introError,        setIntroError]         = useState<string | null>(null);
  const [introSuccess,      setIntroSuccess]       = useState(false);

  // vouch request (owner, draft / pending_vouch)
  const [showVouchForm,     setShowVouchForm]     = useState(false);
  const [vouchMode,         setVouchMode]         = useState<"platform" | "whatsapp">("platform");
  const [vouchUserId,       setVouchUserId]       = useState("");
  const [vouchWhatsapp,     setVouchWhatsapp]     = useState("");
  const [vouchSubmitting,   setVouchSubmitting]   = useState(false);
  const [vouchError,        setVouchError]        = useState<string | null>(null);
  const [vouchSuccess,      setVouchSuccess]      = useState(false);
  const [eligibleCoaches,   setEligibleCoaches]   = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [eligibleLoading,   setEligibleLoading]   = useState(false);

  // proof of use (owner, live)
  const [showProofForm,   setShowProofForm]   = useState(false);
  const [proofBody,       setProofBody]       = useState("");
  const [proofKind,       setProofKind]       = useState<"photo" | "screenshot" | "link">("photo");
  const [proofLink,       setProofLink]       = useState("");
  const [proofSubmitting, setProofSubmitting] = useState(false);
  const [proofError,      setProofError]      = useState<string | null>(null);
  const [proofSuccess,    setProofSuccess]    = useState(false);

  // agreement badge (sponsor whose intro was accepted)
  const [agreement,       setAgreement]       = useState<IntroAgreement | null>(null);
  const [agreementLoaded, setAgreementLoaded] = useState(false);

  // owner intro panel
  const [ownerIntros,       setOwnerIntros]       = useState<OwnerIntro[]>([]);
  const [ownerIntrosLoaded, setOwnerIntrosLoaded] = useState(false);
  const [respondingId,      setRespondingId]      = useState<string | null>(null);
  const [respondError,      setRespondError]      = useState<string | null>(null);
  const [introTab,          setIntroTab]          = useState<"pending" | "accepted" | "expired">("pending");

  // auto-accept
  const [autoAccept,       setAutoAccept]      = useState(false);
  const [autoAcceptSaving, setAutoAcceptSaving] = useState(false);

  // gallery lightbox
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);

  // share kit
  const [shareCount,     setShareCount]     = useState<number | null>(null);

  // report flag (owner)
  const [showFlagForm,   setShowFlagForm]   = useState(false);
  const [flagNote,       setFlagNote]       = useState("");
  const [flagSubmitting, setFlagSubmitting] = useState(false);
  const [flagSuccess,    setFlagSuccess]    = useState(false);
  const [flagError,      setFlagError]      = useState<string | null>(null);

  // auto-accept error
  const [autoAcceptError, setAutoAcceptError] = useState<string | null>(null);

  // direct support modal
  const [showSupportModal,       setShowSupportModal]       = useState(false);
  const [supportRewardId,        setSupportRewardId]        = useState<string | null>(null);
  const [supportRewardAmtCents,  setSupportRewardAmtCents]  = useState<number | null>(null);

  // withdraw intro (inline confirm + loading state)
  const [withdrawingId,     setWithdrawingId]     = useState<string | null>(null);
  const [withdrawError,     setWithdrawError]      = useState<string | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);

  // network load error (not 404) with auto-retry
  const [loadError,    setLoadError]    = useState<string | null>(null);
  const [loadRetryKey, setLoadRetryKey] = useState(0);
  const [notLiveYet,   setNotLiveYet]   = useState(false);
  const autoRetriedId = useRef<string | null>(null);

  const base = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
  const isPublicCode = typeof id === "string" && id.length === 8;

  // ─── data loading ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (!hasHydrated) return;
    // Guard: id should be a UUID or 8-char public code — never the string "undefined"/"null"
    if (!id || id === "undefined" || id === "null") {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setNotFound(false);
    setNotLiveYet(false);
    setLoadError(null);
    setLoading(true);

    // Preview mode with no token: not authorised to preview
    if (previewMode && !token) {
      setNotLiveYet(true);
      setLoading(false);
      return;
    }

    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    // Public endpoint: 404 or 403 means the case exists but isn't live yet (not a network error).
    const fetchPublic = () => {
      const url = isPublicCode
        ? `${base}/sponsorships/by-code/${id}`
        : `${base}/sponsorships/${id}`;
      return fetch(url, { headers }).then((r) => {
        if (r.status === 404) { setNotFound(true); return null; }
        if (r.status === 403) { setNotLiveYet(true); return null; }
        if (!r.ok) throw new Error(`server:${r.status}`);
        return r.json();
      });
    };

    // Preview mode: always use authenticated /detail so non-live cases load for owner/admin.
    // All other modes: use /detail for token+UUID requests (falls back to public on 403),
    // or the public endpoint directly for public-code requests.
    const load: Promise<unknown> = previewMode
      ? fetch(`${base}/sponsorships/${id}/detail`, { headers }).then((r) => {
          if (r.status === 403 || r.status === 404) { setNotLiveYet(true); return null; }
          if (!r.ok) throw new Error(`server:${r.status}`);
          return r.json();
        })
      : token && !isPublicCode
        ? fetch(`${base}/sponsorships/${id}/detail`, { headers }).then((r) => {
            if (r.status === 403) return fetchPublic();
            if (r.status === 404) { setNotFound(true); return null; }
            if (!r.ok) throw new Error(`server:${r.status}`);
            return r.json();
          })
        : fetchPublic();

    let autoRetryTimer: ReturnType<typeof setTimeout> | null = null;

    load
      .then((json) => {
        if (json) {
          const raw = (json as { data?: unknown }).data ?? json;
          setCaseData(normalizeCase(raw as Record<string, unknown>));
        }
      })
      .catch((err: unknown) => {
        // 404/403 are handled inside each fetch branch above (set state, return null).
        // This catch fires only on real network errors or unexpected HTTP statuses (5xx).
        const isServerError = err instanceof Error && err.message.startsWith("server:");
        if (autoRetriedId.current !== id) {
          // First failure — auto-retry once after 3 s (Render cold start).
          autoRetriedId.current = id;
          autoRetryTimer = setTimeout(() => setLoadRetryKey((k) => k + 1), 3000);
        } else {
          // Already auto-retried — show explicit error with Retry button.
          setLoadError(isServerError ? "server" : "network");
        }
      })
      .finally(() => setLoading(false));

    return () => { if (autoRetryTimer) clearTimeout(autoRetryTimer); };
  }, [id, token, base, isPublicCode, hasHydrated, loadRetryKey, previewMode]);

  useEffect(() => {
    const intro = caseData?.my_introduction;
    if (!intro || intro.status !== "accepted" || !token || agreementLoaded) return;
    setAgreementLoaded(true);
    fetch(`${base}/sponsorships/${caseData!.id}/introductions/${intro.id}/agreement`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => { if (json?.data) setAgreement(json.data); })
      .catch(() => {});
  }, [caseData?.my_introduction, token, base, id, agreementLoaded]);

  useEffect(() => {
    if (!caseData || !user || !token || ownerIntrosLoaded) return;
    if (user.id !== caseData.owner_user_id) return;
    setOwnerIntrosLoaded(true);
    fetch(`${base}/sponsorships/${caseData!.id}/introductions`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => { if (Array.isArray(json?.data)) setOwnerIntros(json.data); })
      .catch(() => {});
  }, [caseData, user, token, base, id, ownerIntrosLoaded]);

  useEffect(() => {
    if (caseData?.auto_accept_introductions !== undefined) {
      setAutoAccept(!!caseData.auto_accept_introductions);
    }
  }, [caseData?.auto_accept_introductions]);

  useEffect(() => {
    if (caseData?.share_count !== undefined) setShareCount(caseData.share_count ?? 0);
  }, [caseData?.share_count]);

  // Track ViewContent once per page load when case data first arrives
  const hasTrackedView = useRef(false);
  useEffect(() => {
    if (!caseData || hasTrackedView.current) return;
    hasTrackedView.current = true;
    trackEvent('ViewContent', {
      content_name:     caseData.title,
      content_category: caseData.sport,
      content_type:     'sponsorship_case',
      content_ids:      [caseData.public_code ?? caseData.id],
    });
  }, [caseData]);

  // Track SupportNowOpened each time the modal transitions to open
  useEffect(() => {
    if (!showSupportModal || !caseData) return;
    trackCustomEvent('SupportNowOpened', {
      content_id: caseData.public_code ?? caseData.id,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSupportModal]);

  // ─── actions ───────────────────────────────────────────────────────────────

  const copyLink = () => {
    const url = `${window.location.origin}/sponsorships/${caseData?.public_code ?? id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
    logShare("copy");
  };

  const logShare = (channel: "whatsapp" | "facebook" | "x" | "copy") => {
    const cid = caseData?.id;
    if (!cid) return;
    fetch(`${base}/sponsorships/${cid}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel }),
    })
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j?.share_count !== undefined) setShareCount(j.share_count); })
      .catch(() => {});
  };

  const shareWhatsApp = () => {
    const url = `${window.location.origin}/sponsorships/${caseData?.public_code ?? id}?ref=wa`;
    const need = caseData?.story_short ?? caseData?.category?.replace(/_/g, " ") ?? "support";
    const text = `${caseData?.title ?? "Sponsorship case"} — ${need}\n\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    logShare("whatsapp");
    trackCustomEvent('Share', { content_id: caseData?.public_code ?? id, method: 'whatsapp' });
  };

  const shareFacebook = () => {
    const url = `${window.location.origin}/sponsorships/${caseData?.public_code ?? id}?ref=fb`;
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, "_blank", "noopener");
    logShare("facebook");
    trackCustomEvent('Share', { content_id: caseData?.public_code ?? id, method: 'facebook' });
  };

  const shareX = () => {
    const url = `${window.location.origin}/sponsorships/${caseData?.public_code ?? id}?ref=x`;
    const need = caseData?.story_short ?? caseData?.category?.replace(/_/g, " ") ?? "support";
    const text = `${caseData?.title ?? "Sponsorship case"} — ${need}`;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener");
    logShare("x");
    trackCustomEvent('Share', { content_id: caseData?.public_code ?? id, method: 'x' });
  };

  const toggleAutoAccept = async () => {
    if (!token || autoAcceptSaving) return;
    const next = !autoAccept;
    setAutoAccept(next);
    setAutoAcceptSaving(true);
    setAutoAcceptError(null);
    try {
      await fetch(`${base}/sponsorships/${caseData!.id}/settings`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ auto_accept_introductions: next }),
      });
    } catch {
      setAutoAccept(!next);
      setAutoAcceptError("Could not save. Please try again.");
    } finally {
      setAutoAcceptSaving(false);
    }
  };

  const respondIntro = async (introId: string, action: "accept" | "decline") => {
    if (!token) return;
    setRespondingId(introId);
    setRespondError(null);
    try {
      const r = await fetch(`${base}/sponsorships/${caseData!.id}/introductions/${introId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setRespondError((j as { message?: string }).message ?? "Something went wrong.");
        return;
      }
      const newStatus = action === "accept" ? "accepted" : "declined";
      setOwnerIntros((prev) =>
        prev.map((i) => (i.id === introId ? { ...i, status: newStatus } : i))
      );
      if (action === "accept") setIntroTab("accepted");
    } catch {
      setRespondError("Could not send response. Please try again.");
    } finally {
      setRespondingId(null);
    }
  };

  const submitIntro = async () => {
    if (!user) { router.push("/login"); return; }
    setSubmitting(true);
    setIntroError(null);

    const body: Record<string, unknown> = {};
    if (introMessage.trim()) body.message = introMessage.trim();
    if (introOffer.trim()) body.offer_cents = Math.round(parseFloat(introOffer) * 100);
    if (selectedPackageId) body.selected_package_id = selectedPackageId;

    try {
      const res = await fetch(`${base}/sponsorships/${caseData!.id}/introductions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setIntroError(json.message ?? "Could not submit request. Please try again.");
        return;
      }
      setIntroSuccess(true);
      setShowIntroModal(false);
      setSelectedPackageId(null);
      setCaseData((prev) => prev
        ? { ...prev, introduction_count: prev.introduction_count + 1, my_introduction: json.data }
        : prev);
    } catch {
      setIntroError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const withdrawIntro = async (introId: string) => {
    setWithdrawingId(introId);
    setWithdrawError(null);
    setConfirmWithdrawId(null);
    try {
      const r = await fetch(`${base}/sponsor/introductions/${introId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setWithdrawError((j as { message?: string }).message ?? "Could not withdraw. Please try again.");
        return;
      }
      setCaseData((prev) => prev
        ? { ...prev, my_introduction: { ...prev.my_introduction!, status: "withdrawn" } }
        : prev);
    } catch {
      setWithdrawError("Network error. Please try again.");
    } finally {
      setWithdrawingId(null);
    }
  };

  const requestVouch = async () => {
    setVouchSubmitting(true);
    setVouchError(null);
    const body: Record<string, string> =
      vouchMode === "platform"
        ? { voucher_user_id: vouchUserId.trim() }
        : { invite_whatsapp: vouchWhatsapp.trim() };
    try {
      const res = await fetch(`${base}/sponsorships/${caseData!.id}/vouch/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setVouchError(json.message ?? "Could not send vouch request.");
        return;
      }
      setVouchSuccess(true);
      setShowVouchForm(false);
      setVouchUserId("");
      setVouchWhatsapp("");
      setCaseData((prev) => prev
        ? {
            ...prev,
            status: prev.status === "draft" ? "pending_vouch" : prev.status,
            vouches: [...(prev.vouches ?? []), json.data],
          }
        : prev);
    } catch {
      setVouchError("Network error. Please try again.");
    } finally {
      setVouchSubmitting(false);
    }
  };

  const postProof = async () => {
    setProofSubmitting(true);
    setProofError(null);
    try {
      const res = await fetch(`${base}/sponsorships/${caseData!.id}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          body:       proofBody.trim(),
          kind:       "proof",
          proof_kind: proofKind,
          proof_link: proofKind === "link" ? proofLink.trim() : undefined,
          notify_sponsors: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setProofError(json.message ?? "Could not post proof. Please try again.");
        return;
      }
      setProofSuccess(true);
      setShowProofForm(false);
      setProofBody("");
      setProofLink("");
      setCaseData((prev) => prev ? { ...prev, updates: [json.data, ...(prev.updates ?? [])] } : prev);
    } catch {
      setProofError("Network error. Please try again.");
    } finally {
      setProofSubmitting(false);
    }
  };

  const flagReport = async () => {
    if (!caseData || !token) return;
    setFlagSubmitting(true);
    setFlagError(null);
    try {
      const r = await fetch(`${base}/sponsorships/${caseData.id}/report/flag`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ flag_note: flagNote.trim() }),
      });
      if (r.ok) {
        setFlagSuccess(true);
        setShowFlagForm(false);
        setFlagNote("");
      } else {
        const j = await r.json().catch(() => ({}));
        setFlagError((j as { message?: string }).message ?? "Could not flag report. Please try again.");
      }
    } catch {
      setFlagError("Network error. Please try again.");
    } finally {
      setFlagSubmitting(false);
    }
  };

  // ─── loading / 404 ─────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <PublicNavbar />
        <div className="max-w-5xl mx-auto px-4 py-10 animate-pulse space-y-4">
          <div className="h-64 bg-gray-200 rounded-2xl" />
          <div className="flex gap-5">
            <div className="flex-1 space-y-3">
              <div className="h-7 bg-gray-200 rounded w-2/3" />
              <div className="h-4 bg-gray-200 rounded w-1/3" />
              <div className="h-40 bg-gray-200 rounded-xl" />
            </div>
            <div className="w-72 space-y-3 hidden lg:block">
              <div className="h-48 bg-gray-200 rounded-xl" />
              <div className="h-14 bg-gray-200 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    const isServerError = loadError === "server";
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <PublicNavbar />
        <div className="max-w-xl mx-auto px-4 py-20 text-center">
          <div className="text-5xl mb-4">{isServerError ? "⚠️" : "📡"}</div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Couldn&apos;t load this case</h1>
          <p className="text-gray-500 text-sm mb-6">
            {isServerError
              ? "Server error — please try again later."
              : "Check your connection and try again."}
          </p>
          <button
            onClick={() => { setLoadError(null); setLoading(true); setLoadRetryKey((k) => k + 1); }}
            className="bg-[#1a5c2a] text-white text-sm font-semibold px-5 py-2.5 rounded-full"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (notLiveYet) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <PublicNavbar />
        <div className="max-w-xl mx-auto px-4 py-20 text-center">
          <div className="text-5xl mb-4">🔒</div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">This case isn&apos;t live yet</h1>
          <p className="text-gray-500 text-sm mb-6">Check back soon, or browse other active cases.</p>
          <Link href="/sponsorships" className="bg-[#1a5c2a] text-white text-sm font-semibold px-5 py-2.5 rounded-full">
            Browse Cases
          </Link>
        </div>
      </div>
    );
  }

  if (notFound || !caseData) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <PublicNavbar />
        <div className="max-w-xl mx-auto px-4 py-20 text-center">
          <div className="text-5xl mb-4">🔍</div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Case not found</h1>
          <p className="text-gray-500 text-sm mb-6">This case may have been removed or the link is incorrect.</p>
          <Link href="/sponsorships" className="bg-[#1a5c2a] text-white text-sm font-semibold px-5 py-2.5 rounded-full">
            Browse Cases
          </Link>
        </div>
      </div>
    );
  }

  // ─── derived state ─────────────────────────────────────────────────────────

  const c           = caseData;
  const sportEmoji  = SPORT_EMOJI[c.sport?.toLowerCase()] ?? "🏅";
  const statusCfg   = STATUS_CONFIG[c.status] ?? { label: c.status, color: "#6b7280", bg: "#f3f4f6", step: -1 };
  const myIntro     = c.my_introduction;
  const mediaItems  = c.media ?? [];
  const coverItem   = mediaItems.find((m) => m.is_cover);
  // Cover image: prefer media cover, fall back to legacy cover_image_url
  const heroImageUrl = coverItem?.url ?? c.cover_image_url ?? null;
  // Gallery: non-cover items for the thumbnail strip
  const galleryItems = mediaItems;
  const isOwner     = user?.id === c.owner_user_id;
  const INTRO_ALLOWED_ROLES: string[] = ["fan", "business", "scout", "coach", "admin"];
  const canRequestIntro = c.status === "live"
    && !isOwner
    && !!user
    && !previewMode
    && INTRO_ALLOWED_ROLES.includes(user.role)
    && (!myIntro || myIntro.status === "withdrawn" || myIntro.status === "expired");
  const deadlineDays = c.deadline_at ? daysUntil(c.deadline_at) : null;
  const deadlineSoon = deadlineDays !== null && deadlineDays > 0 && deadlineDays <= 7;

  const pendingCount  = ownerIntros.filter((i) => i.status === "pending").length;
  const acceptedCount = ownerIntros.filter((i) => i.status === "accepted").length;
  const expiredCount  = ownerIntros.filter((i) => i.status === "expired").length;

  // ─── render ────────────────────────────────────────────────────────────────

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
      <PublicNavbar />

      {/* Preview banner — shown for admin/owner preview of non-live cases */}
      {previewMode && (
        <div className="sticky top-0 z-50 bg-yellow-400 text-yellow-900 text-sm font-semibold text-center px-4 py-2.5 shadow-sm">
          PREVIEW — not live yet. This is how supporters will see it.
        </div>
      )}

      {/* ── Cover hero ─────────────────────────────────────────────────────── */}
      <div className="relative h-60 md:h-80 overflow-hidden">
        {heroImageUrl ? (
          <img src={heroImageUrl} alt={c.title} className="w-full h-full object-cover" />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-8xl"
            style={{ background: "linear-gradient(135deg, #1a5c2a 0%, #2e7d45 60%, #c8962a 100%)" }}
          >
            <span className="opacity-30">{sportEmoji}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />

        {/* badges */}
        <div className="absolute bottom-4 left-4 flex flex-wrap gap-2">
          <span className="bg-white/90 text-[#1a5c2a] text-xs font-semibold px-2.5 py-1 rounded-full capitalize">
            {sportEmoji} {c.sport}
          </span>
          <span
            className="text-xs font-semibold px-2.5 py-1 rounded-full text-white"
            style={{ backgroundColor: statusCfg.color }}
          >
            {statusCfg.label}
          </span>
          {c.vouched && (
            <span className="bg-[#f0b429] text-[#1a3a1a] text-xs font-bold px-2.5 py-1 rounded-full">
              ✓ Vouched
            </span>
          )}
          {c.verification_level && (
            <VerificationSealBadge
              level={c.verification_level}
              sealCode={c.seal_code}
              badgeOnly
            />
          )}
          {c.financial_literacy_complete && (
            <span className="bg-emerald-600 text-white text-xs font-bold px-2.5 py-1 rounded-full">
              📚 Financially Literate
            </span>
          )}
          {(c.updates ?? []).some((u) => u.kind === "proof") && (
            <span className="bg-emerald-700 text-white text-xs font-bold px-2.5 py-1 rounded-full">
              🧾 Proof posted ✓
            </span>
          )}
        </div>

        {/* share kit */}
        <div className="absolute bottom-4 right-4 flex items-center gap-1.5 flex-wrap justify-end">
          {shareCount !== null && shareCount > 0 && (
            <span className="text-white/80 text-xs mr-1">{shareCount} share{shareCount !== 1 ? "s" : ""}</span>
          )}
          <button
            onClick={shareWhatsApp}
            className="bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-semibold px-2.5 py-1.5 rounded-full flex items-center gap-1 transition-colors"
            title="Share on WhatsApp"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
            <span className="hidden sm:inline">WhatsApp</span>
          </button>
          <button
            onClick={shareFacebook}
            className="bg-[#1877f2] hover:bg-[#166fe5] text-white text-xs font-semibold px-2.5 py-1.5 rounded-full flex items-center gap-1 transition-colors"
            title="Share on Facebook"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
            <span className="hidden sm:inline">Facebook</span>
          </button>
          <button
            onClick={shareX}
            className="bg-black hover:bg-gray-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-full flex items-center gap-1 transition-colors"
            title="Share on X"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.911-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            <span className="hidden sm:inline">X</span>
          </button>
          <button
            onClick={copyLink}
            className="bg-white/90 hover:bg-white text-gray-700 text-xs font-semibold px-2.5 py-1.5 rounded-full flex items-center gap-1 transition-colors"
          >
            {copied ? "✓ Copied!" : "⎘ Copy"}
          </button>
        </div>
      </div>

      {/* ── Main 2-column layout ───────────────────────────────────────────── */}
      <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col lg:flex-row gap-5 items-start">

        {/* ══ LEFT COLUMN ═══════════════════════════════════════════════════ */}
        <div className={`flex-1 min-w-0 space-y-5 ${!isOwner && (c.status === "live" || c.status === "building") && !previewMode && (canRequestIntro || !user || c.status === "building") ? "pb-20 lg:pb-0" : ""}`}>

          {/* Case submitted success banner */}
          {submitted && (
            <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-4 py-3 text-sm font-medium">
              Your case has been submitted! Our team will review it and you&apos;ll be notified when it goes live.
            </div>
          )}

          {/* Building status banner — shown to all visitors */}
          {c.status === "building" && (
            <div className="bg-yellow-50 border border-yellow-300 rounded-xl px-4 py-3 text-sm">
              <span className="font-semibold text-yellow-900">Building case — not yet verified.</span>
              <span className="text-yellow-800 ml-1">
                This case is publicly visible while completing verification. Support opens once fully verified.
              </span>
            </div>
          )}

          {/* Title + meta */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5">
            <h1 className="text-2xl font-bold text-gray-900 leading-tight mb-2">{c.title}</h1>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-500">
              <span className="capitalize">{c.category?.replace(/_/g, " ")}</span>
              {c.province && <><span>·</span><span>{c.province}</span></>}
              {c.age_group && <><span>·</span><span className="capitalize">{c.age_group.replace(/_/g, " ")}</span></>}
              <span>·</span>
              <span>Posted by {c.owner_name}</span>
            </div>

            {/* Owner: status journey strip — hidden in preview (shows what public sees) */}
            {isOwner && !previewMode && statusCfg.step >= 0 && statusCfg.step < JOURNEY_STEPS.length && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <p className="text-xs font-medium text-gray-500 mb-3">Case progress</p>
                <div className="flex items-center gap-0">
                  {JOURNEY_STEPS.map((label, i) => {
                    const done   = i < statusCfg.step;
                    const active = i === statusCfg.step;
                    return (
                      <div key={label} className="flex items-center flex-1 last:flex-none">
                        <div className="flex flex-col items-center gap-1">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                              done   ? "bg-[#1a5c2a] border-[#1a5c2a] text-white" :
                              active ? "bg-white border-[#1a5c2a] text-[#1a5c2a] ring-2 ring-[#1a5c2a]/20" :
                                       "bg-gray-100 border-gray-200 text-gray-400"
                            }`}
                          >
                            {done ? "✓" : i + 1}
                          </div>
                          <span className={`text-xs font-medium ${active ? "text-[#1a5c2a]" : done ? "text-gray-600" : "text-gray-400"}`}>
                            {label}
                          </span>
                        </div>
                        {i < JOURNEY_STEPS.length - 1 && (
                          <div className={`flex-1 h-0.5 mb-5 mx-1 ${done ? "bg-[#1a5c2a]" : "bg-gray-200"}`} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Vouch info */}
          {c.vouched && (c.voucher_org || c.voucher_name) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm flex items-start gap-2">
              <span className="text-lg flex-shrink-0 mt-0.5">✓</span>
              <div>
                <span className="font-semibold text-amber-800">Vouched by </span>
                <span className="text-amber-700">{c.voucher_org ?? c.voucher_name}</span>
                <p className="text-amber-600 text-xs mt-0.5">Verified by a trusted coach or organisation.</p>
              </div>
            </div>
          )}

          {/* GRS Verification Seal */}
          {c.verification_level && c.verification_level !== "unverified" && (
            <div className="flex items-center gap-3 px-4 py-2.5 bg-white border border-slate-200 rounded-xl">
              <VerificationSealBadge
                level={c.verification_level}
                sealCode={c.seal_code}
              />
              {c.seal_code && (
                <span className="text-xs text-slate-400 font-mono">{c.seal_code}</span>
              )}
            </div>
          )}

          {/* Sponsor intro status (non-owner) — hidden in preview */}
          {!isOwner && !previewMode && (
            <>
              {introSuccess && (
                <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-4 py-3 text-sm font-medium flex items-center justify-between gap-3">
                  <span>Your introduction request has been submitted. The athlete will be notified.</span>
                  <Link href="/sponsor/dashboard" className="text-xs font-semibold underline hover:no-underline whitespace-nowrap">
                    View dashboard →
                  </Link>
                </div>
              )}
              {myIntro && myIntro.status !== "withdrawn" && (
                <div className={`rounded-xl px-4 py-3 text-sm border ${
                  myIntro.status === "expired" ? "bg-slate-50 border-slate-200" : "bg-blue-50 border-blue-200"
                }`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className={`font-semibold capitalize ${myIntro.status === "expired" ? "text-slate-600" : "text-blue-800"}`}>
                        Request {myIntro.status}
                      </span>
                      {myIntro.status === "pending"   && <span className="text-blue-600"> — awaiting athlete response</span>}
                      {myIntro.status === "accepted"  && <span className="text-green-700"> — GRS will be in touch to facilitate the introduction.</span>}
                      {myIntro.status === "declined"  && <span className="text-gray-600"> — the athlete has declined at this time.</span>}
                      {myIntro.status === "expired"   && <span className="text-slate-500"> — no response within 7 days. You can re-apply if the case is still live.</span>}
                    </div>
                    {myIntro.status === "pending" && (
                      confirmWithdrawId === myIntro.id ? (
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-xs text-gray-600">Sure?</span>
                          <button
                            onClick={() => withdrawIntro(myIntro.id)}
                            disabled={withdrawingId === myIntro.id}
                            className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                          >
                            {withdrawingId === myIntro.id ? "Withdrawing…" : "Yes, withdraw"}
                          </button>
                          <button
                            onClick={() => setConfirmWithdrawId(null)}
                            className="text-xs text-gray-500 hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmWithdrawId(myIntro.id)}
                          disabled={withdrawingId !== null}
                          className="text-xs text-red-600 hover:underline flex-shrink-0 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      )
                    )}
                  </div>
                  {withdrawError && (
                    <p className="text-xs text-red-600 mt-2">{withdrawError}</p>
                  )}
                </div>
              )}

              {/* Agreement card — sponsor whose intro was accepted */}
              {myIntro?.status === "accepted" && (
                <Link
                  href={`/sponsorships/${caseData!.id}/introductions/${myIntro.id}/agreement`}
                  className="block bg-white rounded-2xl border border-gray-200 p-4 hover:border-[#1a5c2a]/40 transition-colors group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base">🤝</span>
                      <div>
                        <div className="text-sm font-semibold text-gray-900">Sponsorship Agreement</div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {agreement?.status === "confirmed"
                            ? `Confirmed ${new Date(agreement.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                            : agreement?.status === "draft"
                            ? "Draft saved — tap to edit or confirm"
                            : "Tap to record agreed terms"}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {agreement?.status === "confirmed" && (
                        <span className="text-xs font-semibold bg-green-100 text-green-800 px-2 py-0.5 rounded-full">✓ Confirmed</span>
                      )}
                      {agreement?.status === "draft" && (
                        <span className="text-xs font-medium bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">Draft</span>
                      )}
                      {!agreement && (
                        <span className="text-xs font-medium bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">Not started</span>
                      )}
                      <span className="text-gray-400 group-hover:text-[#1a5c2a] transition-colors text-sm">→</span>
                    </div>
                  </div>
                </Link>
              )}
            </>
          )}

          {/* Media gallery — before story per public page order */}
          {galleryItems.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-4">Gallery</h2>

              {/* Horizontally scrollable thumbnail strip */}
              <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
                {galleryItems.map((item, idx) => (
                  <button
                    key={item.id}
                    onClick={() => setGalleryIndex(idx)}
                    className={`flex-shrink-0 w-24 h-24 rounded-xl overflow-hidden relative border-2 transition-colors ${
                      item.is_cover ? "border-[#1a5c2a]" : "border-transparent hover:border-gray-300"
                    }`}
                  >
                    {item.thumbnail_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={item.thumbnail_url} alt={item.caption ?? ""} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    ) : item.type === "photo" ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={item.url} alt={item.caption ?? ""} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-400 text-2xl">
                        ▶
                      </div>
                    )}
                    {item.type === "video" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <div className="w-7 h-7 bg-black/60 rounded-full flex items-center justify-center">
                          <div className="w-0 h-0 border-t-[5px] border-b-[5px] border-l-[9px] border-transparent border-l-white ml-1" />
                        </div>
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {/* Lightbox */}
              {galleryIndex !== null && galleryItems[galleryIndex] && (() => {
                const item = galleryItems[galleryIndex];
                return (
                  <div
                    className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
                    onClick={() => setGalleryIndex(null)}
                  >
                    <button
                      className="absolute top-4 right-4 text-white/70 hover:text-white text-2xl font-light"
                      onClick={() => setGalleryIndex(null)}
                    >
                      ✕
                    </button>

                    {/* Nav arrows */}
                    {galleryIndex > 0 && (
                      <button
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white text-3xl font-light"
                        onClick={(e) => { e.stopPropagation(); setGalleryIndex(galleryIndex - 1); }}
                      >
                        ‹
                      </button>
                    )}
                    {galleryIndex < galleryItems.length - 1 && (
                      <button
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white text-3xl font-light"
                        onClick={(e) => { e.stopPropagation(); setGalleryIndex(galleryIndex + 1); }}
                      >
                        ›
                      </button>
                    )}

                    {/* Media content — videos load only on tap (data-light) */}
                    <div
                      className="max-w-2xl w-full"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.type === "photo" ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.url}
                          alt={item.caption ?? ""}
                          className="w-full max-h-[70vh] object-contain rounded-xl"
                        />
                      ) : item.source === "youtube" ? (
                        <div className="aspect-video rounded-xl overflow-hidden">
                          <iframe
                            src={item.url.replace("watch?v=", "embed/").replace("youtu.be/", "www.youtube.com/embed/").replace("shorts/", "embed/")}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full"
                            title={item.caption ?? "Video"}
                          />
                        </div>
                      ) : (
                        <video
                          src={item.url}
                          controls
                          autoPlay
                          className="w-full max-h-[70vh] rounded-xl bg-black"
                          playsInline
                        />
                      )}
                      {item.caption && (
                        <p className="text-white/80 text-sm text-center mt-3">{item.caption}</p>
                      )}
                    </div>

                    {/* Dot indicators */}
                    <div className="absolute bottom-6 flex gap-1.5">
                      {galleryItems.map((_, i) => (
                        <button
                          key={i}
                          onClick={(e) => { e.stopPropagation(); setGalleryIndex(i); }}
                          className={`w-2 h-2 rounded-full transition-colors ${
                            i === galleryIndex ? "bg-white" : "bg-white/40"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Money notice — always shown on live cases */}
          <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 text-xs text-blue-800 leading-relaxed">
            You send money directly to the recipient. GRS verifies cases but does not handle or guarantee funds.
          </div>

          {/* Story */}
          {c.story && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-3">The Story</h2>
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">{c.story}</p>
            </div>
          )}

          {/* THUTO/Amara AI report */}
          {c.report?.public_summary && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <h2 className="font-semibold text-gray-900">
                    {c.report.writer === "amara" ? "Amara" : "THUTO"} Assessment
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Independent report written by AI from verified GRS passport data.
                    Updated {new Date(c.report.generated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
                  </p>
                </div>
                {c.report.level_band && (
                  <span className="flex-shrink-0 text-xs font-semibold bg-[#1a5c2a]/10 text-[#1a5c2a] px-2.5 py-1 rounded-full capitalize">
                    {c.report.level_band}
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">{c.report.public_summary}</p>

              {/* Owner: flag button — hidden in preview */}
              {isOwner && !previewMode && !flagSuccess && (
                <div className="mt-4 pt-4 border-t border-gray-100">
                  {!showFlagForm ? (
                    <button
                      onClick={() => setShowFlagForm(true)}
                      className="text-xs text-gray-500 hover:text-red-600 transition-colors"
                    >
                      Something wrong with this report? Flag it for review →
                    </button>
                  ) : (
                    <div className="space-y-2">
                      {flagError && (
                        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{flagError}</p>
                      )}
                      <label className="text-xs font-medium text-gray-700 block">
                        What is incorrect or needs changing?
                      </label>
                      <textarea
                        value={flagNote}
                        onChange={(e) => setFlagNote(e.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder="Describe what needs to be corrected…"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setShowFlagForm(false); setFlagNote(""); }}
                          className="flex-1 border border-gray-300 text-gray-600 text-xs font-medium py-1.5 rounded-lg hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={flagReport}
                          disabled={flagSubmitting || flagNote.trim().length < 10}
                          className="flex-1 bg-red-600 text-white text-xs font-semibold py-1.5 rounded-lg hover:bg-red-700 disabled:opacity-60"
                        >
                          {flagSubmitting ? "Sending…" : "Flag for review"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {isOwner && flagSuccess && (
                <p className="mt-3 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Report flagged — GRS admin will review and update it.
                </p>
              )}
            </div>
          )}

          {/* Player Profile */}
          {c.player && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-4">About the Athlete</h2>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-[#1a5c2a]/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  {c.player.avatar_url ? (
                    <img src={c.player.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl font-bold text-[#1a5c2a]">{c.player.first_name?.[0] ?? "?"}</span>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-gray-900 text-sm">
                    {c.player.first_name}{c.player.surname ? ` ${c.player.surname}` : ""}
                  </div>
                  <div className="text-xs text-gray-500 flex flex-wrap gap-x-2 mt-0.5">
                    {c.player.position && <span className="capitalize">{c.player.position}</span>}
                    {c.player.age_group && <><span>·</span><span className="capitalize">{c.player.age_group.replace(/_/g, " ")}</span></>}
                    {c.player.club && <><span>·</span><span>{c.player.club}</span></>}
                  </div>
                </div>
              </div>

              {c.player.skill_ratings && c.player.skill_ratings.length > 0 && (
                <div className="mb-4">
                  <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Coach Ratings</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    {c.player.skill_ratings.map((r) => (
                      <div key={r.skill_code}>
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs text-gray-600 capitalize">{r.skill_code.replace(/_/g, " ")}</span>
                          <span className="text-xs font-semibold text-[#1a5c2a]">{r.rating.toFixed(1)}</span>
                        </div>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#1a5c2a] rounded-full" style={{ width: `${(r.rating / 10) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {c.player.highlights && c.player.highlights.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Recent Highlights</div>
                  <div className="flex flex-wrap gap-2">
                    {c.player.highlights.map((h) => (
                      <span
                        key={h.id}
                        className="inline-flex items-center gap-1.5 bg-[#1a5c2a]/8 text-[#1a5c2a] text-xs font-medium px-2.5 py-1 rounded-full capitalize"
                      >
                        🎬 {h.event_type.replace(/_/g, " ")}
                        {h.speed_kmh ? ` · ${h.speed_kmh} km/h` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Suggested support */}
          {c.suggested_payee && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-1">Suggested Support</h2>
              <p className="text-sm text-gray-600">{PAYEE_LABELS[c.suggested_payee!] ?? null}</p>
            </div>
          )}

          {/* Part 3B — Registered on GRS + profile link */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
            {/* Registration line */}
            {c.beneficiary_type === "player" || (!c.beneficiary_type && c.registered_at) ? (
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <span className="text-[#1a5c2a] font-bold">✓</span>
                <span>
                  {c.registered_at
                    ? <>Registered on GRS · <span className="font-medium">{c.registered_at}</span></>
                    : "Registered on GRS"}
                </span>
              </div>
            ) : c.roster_size != null ? (
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <span className="text-[#1a5c2a] font-bold">✓</span>
                <span>
                  Club registered
                  {c.registered_at && <> · <span className="font-medium">{c.registered_at}</span></>}
                  {" · "}
                  <span className="font-medium">Club roster on GRS: {c.roster_size} player{c.roster_size !== 1 ? "s" : ""}</span>
                </span>
              </div>
            ) : null}

            {/* Profile link / privacy notice */}
            {c.player_id && (
              c.player_profile_public ? (
                <a
                  href={`/player/public/${c.player_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1a5c2a] hover:underline"
                >
                  View player profile →
                </a>
              ) : (
                <p className="text-sm text-gray-500 italic">
                  Profile private. GRS has verified this player.
                </p>
              )
            )}
          </div>

          {/* Updates */}
          {c.updates && c.updates.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-4">Updates</h2>
              <div className="space-y-4">
                {c.updates.map((u) => (
                  <div key={u.id} className={`border-l-2 pl-3 ${u.kind === "proof" ? "border-emerald-500" : "border-[#1a5c2a]"}`}>
                    <div className="text-xs text-gray-400 mb-0.5">
                      {new Date(u.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </div>
                    {u.kind === "proof" && (
                      <div className="flex items-center gap-1 mb-0.5">
                        <span className="text-xs font-semibold text-emerald-700">🧾 Proof of Use</span>
                      </div>
                    )}
                    {u.title && <div className="font-medium text-sm text-gray-900">{u.title}</div>}
                    <p className="text-sm text-gray-600 mt-0.5">{u.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Phase 5: Progress bar + needs checklist */}
          {c.progress && (
            <ProgressDisplay progress={c.progress} />
          )}

          {/* Supporters block */}
          {(c.supporters ?? []).length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-4 text-sm">Supported by</h2>
              <div className="space-y-3">
                {c.supporters!.map((s, i) => (
                  <div key={i} className="flex items-center gap-3">
                    {s.logo_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={s.logo_url}
                        alt={s.organisation_name ?? "Sponsor"}
                        className="w-10 h-10 rounded-lg object-contain border border-gray-100 bg-gray-50 p-1 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-[#1a5c2a]/10 flex-shrink-0 flex items-center justify-center text-xs font-bold text-[#1a5c2a]">
                        {(s.organisation_name ?? "?")[0]?.toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      {s.website_url ? (
                        <a
                          href={s.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-semibold text-[#1a5c2a] hover:underline truncate block"
                        >
                          {s.organisation_name}
                        </a>
                      ) : (
                        <span className="text-sm font-semibold text-gray-900 truncate block">
                          {s.organisation_name}
                        </span>
                      )}
                      {s.bio && (
                        <p className="text-xs text-gray-500 truncate">{s.bio}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rewards — public: live cases; clicking a reward pre-selects it in the SupportNow modal */}
          {c.status === "live" && !isOwner && (c.rewards ?? []).length > 0 && !previewMode && (
            <RewardsPanel
              rewards={c.rewards!}
              selectedId={supportRewardId}
              onSelectReward={(id) => {
                const rw = (c.rewards ?? []).find((r) => r.id === id);
                setSupportRewardId(id);
                setSupportRewardAmtCents(rw?.amount_cents ?? null);
                setShowSupportModal(true);
              }}
            />
          )}

          {/* Rewards — owner preview only (non-interactive display) */}
          {(isOwner || previewMode) && (c.rewards ?? []).length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-1 text-sm">Rewards</h2>
              <p className="text-xs text-gray-500 mb-3">These rewards will be shown to supporters on the live case page.</p>
              <div className="space-y-2">
                {c.rewards!.map((reward) => {
                  const remaining = reward.quantity_limit != null ? reward.quantity_limit - reward.claimed_count : null;
                  return (
                    <div key={reward.id} className="border border-gray-100 bg-gray-50 rounded-xl px-3 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-900">{reward.title}</p>
                        {reward.amount_cents != null && (
                          <span className="text-sm font-bold text-[#1a5c2a] shrink-0">
                            ${(reward.amount_cents / 100).toFixed(0)}{reward.duration ? ` · ${reward.duration}` : ""}
                          </span>
                        )}
                      </div>
                      {reward.description && <p className="text-xs text-gray-500 mt-0.5">{reward.description}</p>}
                      {remaining !== null && (
                        <span className={`text-xs font-medium mt-1 block ${remaining <= 0 ? "text-red-600" : "text-gray-500"}`}>
                          {remaining <= 0 ? "Sold out" : `${remaining} left`}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Proof of Use — owner only, live cases, hidden in preview */}
          {isOwner && !previewMode && c.status === "live" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <div className="flex items-center justify-between mb-1">
                <h2 className="font-semibold text-gray-900">Proof of Use</h2>
                {!showProofForm && (
                  <button
                    onClick={() => { setShowProofForm(true); setProofSuccess(false); }}
                    className="text-xs font-medium text-[#1a5c2a] hover:underline"
                  >
                    + Add proof
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500 mb-4">
                Keep sponsors informed by sharing a note or receipt showing how support was used. Connected sponsors will be notified.
              </p>
              {proofSuccess && (
                <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-3 py-2 text-xs font-medium mb-3">
                  Proof posted — connected sponsors have been notified.
                </div>
              )}
              {showProofForm && (
                <div className="border border-gray-200 rounded-xl p-4">
                  {proofError && (
                    <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs mb-3">{proofError}</div>
                  )}
                  {/* Proof kind toggle */}
                  <div className="flex gap-2 mb-3">
                    {(["photo", "screenshot", "link"] as const).map((k) => (
                      <button key={k} type="button"
                        onClick={() => setProofKind(k)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${proofKind === k ? 'bg-[#1a5c2a] text-white border-[#1a5c2a]' : 'border-gray-300 text-gray-600 hover:border-[#1a5c2a]/40'}`}
                      >
                        {k === "photo" ? "Photo" : k === "screenshot" ? "Screenshot" : "Link"}
                      </button>
                    ))}
                  </div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">What did the support go towards?</label>
                  <textarea
                    value={proofBody}
                    onChange={(e) => setProofBody(e.target.value)}
                    maxLength={1000}
                    rows={4}
                    placeholder={proofKind === "link" ? "Describe what the link shows, e.g. receipt for boots purchased on 1 Dec." : "e.g. Purchased boots and training kit for the upcoming season. Receipt sent to GRS via WhatsApp."}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 mb-3"
                  />
                  {proofKind === "link" && (
                    <input type="url" value={proofLink} onChange={(e) => setProofLink(e.target.value)}
                      placeholder="https://…"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 mb-3"
                    />
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowProofForm(false); setProofError(null); setProofBody(""); setProofLink(""); }}
                      className="flex-1 border border-gray-300 text-gray-700 text-xs font-medium py-2 rounded-lg hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={postProof}
                      disabled={proofSubmitting || !proofBody.trim()}
                      className="flex-1 bg-[#1a5c2a] text-white text-xs font-semibold py-2 rounded-lg hover:bg-[#145222] disabled:opacity-60"
                    >
                      {proofSubmitting ? "Posting…" : "Post Proof"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* How it works */}
          <div className="bg-[#1a5c2a]/5 border border-[#1a5c2a]/20 rounded-2xl p-5">
            <h2 className="font-semibold text-[#1a5c2a] mb-3">How the connection works</h2>
            <ol className="text-sm text-gray-700 space-y-2 list-decimal list-inside">
              <li>You submit an introduction request (optional message and sponsorship idea).</li>
              <li>The athlete reviews your request and accepts or declines.</li>
              <li>If accepted, GRS facilitates the formal introduction so you can discuss terms directly.</li>
            </ol>
            <p className="text-xs text-gray-500 mt-3">GRS does not collect or hold any money. Sponsors and the case owner agree support directly, paid to the supplier or provider.</p>
          </div>

          <Link href="/sponsorships" className="inline-block text-sm text-[#1a5c2a] hover:underline pb-6">
            ← Back to Sponsorships
          </Link>
        </div>

        {/* ══ RIGHT COLUMN (sticky) ══════════════════════════════════════════ */}
        <div className="w-full lg:w-80 xl:w-96 flex-shrink-0 space-y-5 lg:sticky lg:top-4 lg:self-start">

          {/* Stats card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5">
            {c.target_cents != null && (
              <div className="mb-4 pb-4 border-b border-gray-100">
                <div className="text-3xl font-bold text-[#1a5c2a] leading-none">
                  {fmt(c.target_cents, c.currency ?? "USD")}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">support needed</div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-50 rounded-xl p-3 text-center">
                <div className="text-xl font-bold text-gray-800">{c.introduction_count ?? 0}</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  sponsor{(c.introduction_count ?? 0) === 1 ? "" : "s"} interested
                </div>
              </div>

              {deadlineDays !== null && (
                <div className={`rounded-xl p-3 text-center ${deadlineSoon ? "bg-red-50" : "bg-gray-50"}`}>
                  <div className={`text-xl font-bold ${deadlineSoon ? "text-red-600" : "text-gray-800"}`}>
                    {deadlineDays !== null && deadlineDays <= 0 ? "Closed" : `${deadlineDays}d`}
                  </div>
                  <div className={`text-xs mt-0.5 ${deadlineSoon ? "text-red-500" : "text-gray-500"}`}>
                    {deadlineDays !== null && deadlineDays <= 0 ? "deadline passed" : "left"}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CTA card — building cases */}
          {!isOwner && c.status === "building" && !previewMode && (
            <div className="bg-white rounded-2xl border border-yellow-200 p-5">
              {c.is_featured_kitup ? (
                <>
                  <button
                    onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Support ${c.title} on GrassRoots Sports: ${typeof window !== "undefined" ? window.location.href : ""}`)}`, "_blank")}
                    className="w-full bg-[#25D366] hover:bg-[#1ebe5a] text-white font-semibold text-sm py-3 rounded-xl transition-colors"
                  >
                    Follow &amp; share — support opens soon
                  </button>
                  <p className="text-xs text-yellow-700 text-center mt-3">
                    Share their story now. Direct support opens once verification is complete.
                  </p>
                </>
              ) : (
                <>
                  <button
                    disabled
                    className="w-full bg-gray-200 text-gray-400 font-semibold text-sm py-3 rounded-xl cursor-not-allowed"
                  >
                    Support opens once verified
                  </button>
                  <p className="text-xs text-yellow-700 text-center mt-3">
                    This case is building towards full verification. Check back soon.
                  </p>
                </>
              )}
            </div>
          )}

          {/* CTA card — non-owner on live cases; always hidden in preview */}
          {!isOwner && c.status === "live" && !previewMode && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">

              {/* support_paused warning */}
              {c.support_paused && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-3 py-2 text-xs text-yellow-800">
                  <span className="font-semibold">Direct support paused.</span>{" "}
                  {c.support_paused_reason ?? "The case owner is awaiting proof of receipt. Check back soon."}
                </div>
              )}

              {/* Explanation */}
              <div className="text-xs text-gray-500 space-y-1.5 pb-2 border-b border-gray-100">
                <p>💸 <span className="font-semibold text-gray-700">Support now</span> — pay the verified payee directly via EcoCash or bank.</p>
                <p>🤝 <span className="font-semibold text-gray-700">Sponsor as a company or organisation</span> — formal partnership arranged by GRS.</p>
              </div>

              {/* Primary: Support now */}
              {!c.support_paused ? (
                <button
                  onClick={() => { setSupportRewardId(null); setSupportRewardAmtCents(null); setShowSupportModal(true); }}
                  className="w-full bg-[#1a5c2a] hover:bg-[#145222] text-white font-semibold text-sm py-3 rounded-xl transition-colors"
                >
                  Support now (send money directly to the verified payee)
                </button>
              ) : (
                <button
                  disabled
                  className="w-full bg-gray-200 text-gray-400 font-semibold text-sm py-3 rounded-xl cursor-not-allowed"
                >
                  Support paused
                </button>
              )}

              {/* Secondary: Sponsor as a company or organisation (intro flow) */}
              {(canRequestIntro || !user) && (
                !user ? (
                  <Link
                    href={`/login?redirect=/sponsorships/${c.public_code ?? c.id}`}
                    className="block w-full text-center border border-[#1a5c2a] text-[#1a5c2a] hover:bg-[#f0fdf4] font-semibold text-sm py-2.5 rounded-xl transition-colors"
                  >
                    Sponsor as a company or organisation (introduction by GRS)
                  </Link>
                ) : (
                  <button
                    onClick={() => setShowIntroModal(true)}
                    className="w-full border border-[#1a5c2a] text-[#1a5c2a] hover:bg-[#f0fdf4] font-semibold text-sm py-2.5 rounded-xl transition-colors"
                  >
                    Sponsor as a company or organisation (introduction by GRS)
                  </button>
                )
              )}
            </div>
          )}

          {/* Owner: vouch management panel (draft / pending_vouch) — hidden in preview */}
          {isOwner && !previewMode && (c.status === "draft" || c.status === "pending_vouch") && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-semibold text-gray-900 mb-1 text-sm">Awaiting a Vouch</h2>
              <p className="text-xs text-gray-500 mb-4">
                A coach, teacher, or club official must vouch for this case before it can go live.
              </p>

              {c.vouches && c.vouches.length > 0 && (
                <div className="mb-4 space-y-2">
                  {c.vouches.map((v) => (
                    <div key={v.id} className="bg-gray-50 rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-800 truncate">
                        {v.voucher_org_name ?? v.voucher?.name ?? (v.invite_whatsapp ? `WhatsApp: ${v.invite_whatsapp}` : "Pending")}
                      </span>
                      <span className={`flex-shrink-0 px-2 py-0.5 rounded-full font-medium ${
                        v.status === "confirmed" ? "bg-green-100 text-green-800"
                        : v.status === "declined" || v.status === "revoked" ? "bg-red-100 text-red-700"
                        : "bg-purple-100 text-purple-800"
                      }`}>
                        {v.status === "requested" ? "Waiting" : v.status.charAt(0).toUpperCase() + v.status.slice(1)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {vouchSuccess && (
                <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-3 py-2 text-xs font-medium mb-3">
                  Vouch request sent!
                </div>
              )}

              {!showVouchForm ? (
                <button
                  onClick={() => {
                    setShowVouchForm(true);
                    setVouchSuccess(false);
                    if (eligibleCoaches.length === 0 && !eligibleLoading) {
                      setEligibleLoading(true);
                      fetch(`${base}/sponsorships/${caseData!.id}/eligible-vouchers`, {
                        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
                      })
                        .then((r) => r.ok ? r.json() : Promise.reject())
                        .then((j) => setEligibleCoaches(j.data ?? []))
                        .catch(() => {/* no eligible coaches found — fallback to manual entry */})
                        .finally(() => setEligibleLoading(false));
                    }
                  }}
                  className="w-full border-2 border-dashed border-[#1a5c2a]/30 hover:border-[#1a5c2a]/60 text-[#1a5c2a] text-sm font-medium py-2.5 rounded-xl transition-colors"
                >
                  + Request a Voucher
                </button>
              ) : (
                <div className="border border-gray-200 rounded-xl p-4">
                  {/* Plain-English explanation */}
                  <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 mb-3 text-xs text-amber-800">
                    <p className="font-semibold mb-0.5">What is a vouch?</p>
                    <p>A vouch is a written confirmation from a coach, teacher, or club official who personally knows this athlete. It tells GRS the case is real. Once a voucher confirms, GRS reviews the case and—if approved—it goes live for sponsors to find.</p>
                  </div>

                  <div className="flex gap-2 mb-3">
                    <button
                      onClick={() => setVouchMode("platform")}
                      className={`flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors ${vouchMode === "platform" ? "bg-[#1a5c2a] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                    >
                      Choose a Coach
                    </button>
                    <button
                      onClick={() => setVouchMode("whatsapp")}
                      className={`flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors ${vouchMode === "whatsapp" ? "bg-[#1a5c2a] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                    >
                      Invite by WhatsApp
                    </button>
                  </div>
                  {vouchError && (
                    <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs mb-3">{vouchError}</div>
                  )}
                  {vouchMode === "platform" ? (
                    <div className="mb-3">
                      {eligibleLoading ? (
                        <p className="text-xs text-gray-400 py-2">Loading eligible coaches…</p>
                      ) : eligibleCoaches.length > 0 ? (
                        <>
                          <label className="text-xs font-medium text-gray-700 block mb-1">Coaches who know this athlete</label>
                          <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {eligibleCoaches.map((coach) => (
                              <button
                                key={coach.id}
                                onClick={() => setVouchUserId(coach.id)}
                                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-colors ${
                                  vouchUserId === coach.id
                                    ? "border-[#1a5c2a] bg-[#f0fdf4]"
                                    : "border-gray-200 hover:border-gray-300 bg-white"
                                }`}
                              >
                                <span className="w-7 h-7 rounded-full bg-[#1a5c2a] text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                                  {(coach.name ?? "?")[0].toUpperCase()}
                                </span>
                                <span className="text-sm font-medium text-gray-800 truncate">{coach.name}</span>
                                {vouchUserId === coach.id && (
                                  <span className="ml-auto text-[#1a5c2a] text-xs font-semibold">Selected</span>
                                )}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="text-xs text-gray-500 mb-2">No coaches found who have this athlete on their squad or registry. You can invite one by WhatsApp instead, or enter their GRS user ID below if you know it.</p>
                          <label className="text-xs font-medium text-gray-700 block mb-1">Coach&apos;s GRS User ID</label>
                          <input
                            type="text"
                            value={vouchUserId}
                            onChange={(e) => setVouchUserId(e.target.value)}
                            placeholder="Paste the coach's user ID from their profile"
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                          />
                          <p className="text-xs text-gray-400 mt-1">The person must have a coach or admin role on GRS.</p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mb-3">
                      <label className="text-xs font-medium text-gray-700 block mb-1">Coach&apos;s WhatsApp number</label>
                      <input
                        type="tel"
                        value={vouchWhatsapp}
                        onChange={(e) => setVouchWhatsapp(e.target.value)}
                        placeholder="e.g. 0771 234 567"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                      />
                      <p className="text-xs text-gray-400 mt-1">We&apos;ll send them a WhatsApp message with a link to vouch for this case.</p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowVouchForm(false); setVouchError(null); }}
                      className="flex-1 border border-gray-300 text-gray-700 text-xs font-medium py-2 rounded-lg hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={requestVouch}
                      disabled={vouchSubmitting || (vouchMode === "platform" ? !vouchUserId.trim() : !vouchWhatsapp.trim())}
                      className="flex-1 bg-[#1a5c2a] text-white text-xs font-semibold py-2 rounded-lg hover:bg-[#145222] disabled:opacity-60"
                    >
                      {vouchSubmitting ? "Sending…" : "Send Vouch Request"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Owner: tabbed intro panel (all statuses, once loaded) — hidden in preview */}
          {isOwner && !previewMode && ownerIntrosLoaded && (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              {/* tab bar */}
              <div className="flex border-b border-gray-100">
                {(["pending", "accepted", "expired"] as const).map((tab) => {
                  const count = tab === "pending" ? pendingCount : tab === "accepted" ? acceptedCount : expiredCount;
                  return (
                    <button
                      key={tab}
                      onClick={() => setIntroTab(tab)}
                      className={`flex-1 py-3 text-xs font-semibold capitalize flex items-center justify-center gap-1.5 transition-colors ${
                        introTab === tab
                          ? "border-b-2 border-[#1a5c2a] text-[#1a5c2a]"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      {tab}
                      {count > 0 && (
                        <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
                          introTab === tab ? "bg-[#1a5c2a] text-white" : "bg-gray-100 text-gray-600"
                        }`}>{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="p-4">
                {respondError && (
                  <p className="text-xs text-red-600 mb-3 bg-red-50 px-3 py-2 rounded-lg">{respondError}</p>
                )}

                {/* Pending tab */}
                {introTab === "pending" && (
                  <>
                    {pendingCount === 0 ? (
                      <p className="text-sm text-gray-400 text-center py-4">No pending requests yet.</p>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {ownerIntros.filter((i) => i.status === "pending").map((intro) => (
                          <div key={intro.id} className="py-4 first:pt-0">
                            <div className="flex items-start justify-between gap-3 mb-2">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-gray-900 truncate">
                                  {intro.sponsor_name ?? intro.sponsor_email ?? "Sponsor"}
                                </div>
                                {intro.sponsor_user_id && (
                                  <Link href={`/sponsor/${intro.sponsor_user_id}`} className="text-xs text-[#1a5c2a] hover:underline mt-0.5 inline-block">
                                    View profile →
                                  </Link>
                                )}
                                <div className="text-xs text-gray-400 mt-0.5">
                                  {new Date(intro.created_at).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                                </div>
                              </div>
                              {intro.offer_cents != null && (
                                <span className="text-xs font-semibold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full flex-shrink-0">
                                  {fmt(intro.offer_cents)}
                                </span>
                              )}
                            </div>
                            {intro.message && (
                              <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-3 py-2 mb-3 leading-relaxed italic">
                                &ldquo;{intro.message}&rdquo;
                              </p>
                            )}
                            <div className="flex gap-2">
                              <button
                                onClick={() => respondIntro(intro.id, "accept")}
                                disabled={respondingId !== null}
                                className="flex-1 bg-[#1a5c2a] text-white text-xs font-semibold py-2.5 rounded-lg hover:bg-[#145222] disabled:opacity-50 transition-colors"
                              >
                                {respondingId === intro.id ? "Saving…" : "Accept"}
                              </button>
                              <button
                                onClick={() => respondIntro(intro.id, "decline")}
                                disabled={respondingId !== null}
                                className="flex-1 border border-gray-300 text-gray-600 text-xs font-semibold py-2.5 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {/* Accepted tab */}
                {introTab === "accepted" && (
                  <>
                    {acceptedCount === 0 ? (
                      <p className="text-sm text-gray-400 text-center py-4">No accepted introductions yet.</p>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {ownerIntros.filter((i) => i.status === "accepted").map((intro) => (
                          <div key={intro.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-gray-900 truncate">
                                {intro.sponsor_name ?? intro.sponsor_email ?? "Sponsor"}
                              </div>
                              {intro.sponsor_user_id && (
                                <Link href={`/sponsor/${intro.sponsor_user_id}`} className="text-xs text-[#1a5c2a] hover:underline mt-0.5 inline-block">
                                  View profile →
                                </Link>
                              )}
                              {intro.offer_cents != null && (
                                <div className="text-xs text-gray-500 mt-0.5">Offer: {fmt(intro.offer_cents)}</div>
                              )}
                            </div>
                            <Link
                              href={`/sponsorships/${caseData!.id}/introductions/${intro.id}/agreement`}
                              className="flex items-center gap-1.5 flex-shrink-0"
                            >
                              <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: "#fef3c7", color: "#92400e" }}>
                                Agreement →
                              </span>
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {/* Expired tab */}
                {introTab === "expired" && (
                  <>
                    {expiredCount === 0 ? (
                      <p className="text-sm text-gray-400 text-center py-4">No expired requests.</p>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {ownerIntros.filter((i) => i.status === "expired").map((intro) => (
                          <div key={intro.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-gray-900 truncate">
                                {intro.sponsor_name ?? intro.sponsor_email ?? "Sponsor"}
                              </div>
                              {intro.sponsor_user_id && (
                                <Link href={`/sponsor/${intro.sponsor_user_id}`} className="text-xs text-[#1a5c2a] hover:underline mt-0.5 inline-block">
                                  View profile →
                                </Link>
                              )}
                              {intro.offer_cents != null && (
                                <div className="text-xs text-gray-500 mt-0.5">Offer: {fmt(intro.offer_cents)}</div>
                              )}
                            </div>
                            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 flex-shrink-0">
                              Expired
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Auto-accept toggle — owner only, live cases, hidden in preview */}
          {isOwner && !previewMode && c.status === "live" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-semibold text-gray-900 text-sm">Auto-accept requests</span>
                    {autoAccept && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">On</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    {autoAccept
                      ? "All sponsor requests accepted instantly."
                      : "You review each request before accepting."}
                  </p>
                </div>
                <button
                  onClick={toggleAutoAccept}
                  disabled={autoAcceptSaving}
                  aria-label="Toggle auto-accept"
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${autoAccept ? "bg-[#1a5c2a]" : "bg-gray-200"} ${autoAcceptSaving ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${autoAccept ? "translate-x-5" : "translate-x-0"}`} />
                </button>
              </div>
              {autoAcceptError && (
                <p className="text-xs text-red-600 mt-2">{autoAcceptError}</p>
              )}
            </div>
          )}

        </div>
        {/* ══ END RIGHT COLUMN ══════════════════════════════════════════════ */}
      </div>

      {/* Mobile sticky CTA — building case */}
      {!isOwner && c.status === "building" && !previewMode && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-yellow-200 px-4 py-3 z-40">
          {c.is_featured_kitup ? (
            <button
              onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Support ${c.title} on GrassRoots Sports: ${typeof window !== "undefined" ? window.location.href : ""}`)}`, "_blank")}
              className="w-full bg-[#25D366] hover:bg-[#1ebe5a] text-white font-semibold text-sm py-3 rounded-xl transition-colors"
            >
              Follow &amp; share — support opens soon
            </button>
          ) : (
            <button disabled className="w-full bg-gray-200 text-gray-400 font-semibold text-sm py-3 rounded-xl cursor-not-allowed">
              Support opens once verified
            </button>
          )}
        </div>
      )}

      {/* Mobile sticky CTA — live case, non-owner, hidden in preview */}
      {!isOwner && c.status === "live" && !previewMode && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 py-3 z-40">
          {c.support_paused ? (
            <button disabled className="w-full bg-gray-200 text-gray-400 font-semibold text-sm py-3 rounded-xl cursor-not-allowed">
              Support paused
            </button>
          ) : (
            <button
              onClick={() => { setSupportRewardId(null); setSupportRewardAmtCents(null); setShowSupportModal(true); }}
              className="w-full bg-[#1a5c2a] text-white font-semibold text-sm py-3 rounded-xl"
            >
              Support now
            </button>
          )}
        </div>
      )}

      {/* Support Now Modal */}
      {showSupportModal && caseData && (
        <SupportNowModal
          caseId={caseData.id}
          caseTitle={caseData.title}
          base={base}
          rewards={caseData.rewards ?? []}
          initialRewardId={supportRewardId}
          initialAmountCents={supportRewardAmtCents}
          onClose={() => { setShowSupportModal(false); setSupportRewardAmtCents(null); }}
        />
      )}

      {/* Intro Request Modal */}
      {showIntroModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h2 className="font-bold text-gray-900 text-lg mb-1">Ask to Connect</h2>
            <p className="text-xs text-gray-500 mb-4">
              Your request will be reviewed by the athlete. GRS will facilitate the introduction if accepted.
            </p>
            {introError && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs mb-3">{introError}</div>
            )}
            <div className="space-y-3 mb-4">
              {/* Reward selection */}
              {(caseData?.rewards ?? []).length > 0 && (
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-2">
                    Choose a reward <span className="text-gray-400">(optional)</span>
                  </label>
                  <div className="space-y-2">
                    {caseData!.rewards!.map((rw) => {
                      const rem = rw.quantity_limit != null ? rw.quantity_limit - rw.claimed_count : null;
                      const isSoldOut = rem !== null && rem <= 0;
                      const isSelected = selectedPackageId === rw.id;
                      return (
                        <button
                          key={rw.id}
                          type="button"
                          disabled={isSoldOut}
                          onClick={() => {
                            if (isSoldOut) return;
                            if (isSelected) {
                              setSelectedPackageId(null);
                              setIntroOffer("");
                            } else {
                              setSelectedPackageId(rw.id);
                              if (rw.amount_cents) {
                                setIntroOffer(String(rw.amount_cents / 100));
                              }
                            }
                          }}
                          className={`w-full text-left border rounded-xl px-3 py-2.5 text-sm transition-colors ${
                            isSoldOut
                              ? "border-gray-200 opacity-50 cursor-not-allowed"
                              : isSelected
                                ? "border-[#1a5c2a] bg-[#1a5c2a]/5"
                                : "border-gray-200 hover:border-[#1a5c2a]/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-gray-900">{rw.title}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {rw.amount_cents != null && (
                                <span className="text-xs text-[#1a5c2a] font-semibold">
                                  ${(rw.amount_cents / 100).toLocaleString()}{rw.duration ? ` · ${rw.duration}` : ''}
                                </span>
                              )}
                              {rem !== null && (
                                <span className={`text-xs font-medium ${isSoldOut ? 'text-red-600' : rem <= 3 ? 'text-amber-700' : 'text-gray-400'}`}>
                                  {isSoldOut ? 'Sold out' : `${rem} left`}
                                </span>
                              )}
                            </div>
                          </div>
                          {rw.description && (
                            <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{rw.description}</p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">
                  Message <span className="text-gray-400">(optional)</span>
                </label>
                <textarea
                  value={introMessage}
                  onChange={(e) => setIntroMessage(e.target.value)}
                  maxLength={1000}
                  rows={4}
                  placeholder="Introduce yourself and explain how you'd like to support this athlete..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
                <div className="text-xs text-gray-400 text-right mt-0.5">{introMessage.length}/1000</div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">
                  Offer amount in USD <span className="text-gray-400">(optional)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={introOffer}
                  onChange={(e) => setIntroOffer(e.target.value)}
                  placeholder="e.g. 500"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setShowIntroModal(false); setIntroError(null); setSelectedPackageId(null); setIntroMessage(""); setIntroOffer(""); }}
                className="flex-1 border border-gray-300 text-gray-700 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={submitIntro}
                disabled={submitting}
                className="flex-1 bg-[#1a5c2a] text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-[#145222] transition-colors disabled:opacity-60"
              >
                {submitting ? "Submitting…" : "Submit Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
