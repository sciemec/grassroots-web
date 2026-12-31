"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import TrustBadge, { TrustLevel } from "@/components/sponsorship/TrustBadge";
import EligibilityChecklist from "@/components/sponsorship/EligibilityChecklist";
import VerificationSealBadge from "@/components/sponsorship/VerificationSealBadge";

interface CaseDetail {
  id: string;
  public_code: string;
  title: string;
  sport: string;
  category: string;
  status: string;
  age_group: string | null;
  province: string | null;
  story_short: string | null;
  story: string | null;
  suggested_payee: string | null;
  target_cents: number | null;
  deadline_at: string | null;
  vouched_by: string | null;
  is_minor: boolean;
  guardian_name: string | null;
  beneficiary_type?: string | null;
  beneficiary_name?: string | null;
  story_answers?: { who?: string; current?: string; impact?: string; upcoming?: string } | null;
  introduction_count: number;
  is_featured_kitup?: boolean;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  trust_level?: string | null;
  // Verification seal (Part 2)
  seal_code?: string | null;
  verification_level?: "verified" | "vouched" | "unverified" | null;
  story_origin?: "owner_written" | "ai_assisted" | null;
  grs_verified?: boolean;
  grs_verified_note?: string | null;
  grs_verified_via_call?: boolean;
  pending_wa_verification?: boolean;
  wa_verify_media?: { id: string; type: string; url: string; created_at: string }[];
  rejection_reason?: string | null;
  edited_after_submit_at?: string | null;
  is_archived?: boolean;
  cover_image_url?: string | null;
  // Team letter fields
  admin_letter_status?: string | null;
  has_letter?: boolean;
  coach_declaration?: boolean;
  // No-child verification tick (team/school/academy cases)
  team_no_child_verified_at?: string | null;
  team_no_child_verified_by?: string | null;
  // Public gallery items (consent_ok=true) for the no-child verification panel
  media?: { id: string; type: string; source: string; url: string; thumbnail_url: string | null; caption: string | null; is_cover: boolean }[];
  // Change request
  change_request?: { reasons: string[]; note: string | null; requested_by: string; requested_at: string } | null;
  resubmitted_at?: string | null;
  // Direct support
  support_paused?: boolean;
  support_paused_reason?: string | null;
  // Financial literacy (from adminShow)
  owner_fl_passed?: boolean | null;
  player_fl_passed?: boolean | null;
  // 'met' | 'wa_reply_pending_call' | 'missing' | null (non-minor)
  guardian_consent_status?: 'met' | 'wa_reply_pending_call' | 'missing' | null;
}

interface AdminReport {
  id: string;
  writer: "thuto" | "amara";
  version: number;
  public_summary: string;
  level_band: string;
  generated_at: string;
  status: "draft" | "approved" | "flagged";
  flag_note?: string | null;
  private_detail?: Record<string, unknown> | null;
}

const PAYEE_LABELS: Record<string, string> = {
  send_money_directly: "Send money directly to a named account",
  items_direct:        "Items delivered directly to the athlete / team",
  pay_supplier:        "Pay a named shop or supplier on the athlete's behalf",
  pay_institution:     "Pay the school or academy directly",
};

const STATUS_COLORS: Record<string, string> = {
  live:               "bg-green-100 text-green-800",
  building:           "bg-yellow-100 text-yellow-800",
  in_review:          "bg-amber-100 text-amber-800",
  pending_vouch:      "bg-purple-100 text-purple-800",
  draft:              "bg-gray-100 text-gray-700",
  funded:             "bg-blue-100 text-blue-800",
  closed:             "bg-gray-100 text-gray-500",
  rejected:           "bg-red-100 text-red-700",
  changes_requested:  "bg-orange-100 text-orange-800",
};

function dateShort(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminCaseDetailPage() {
  const params    = useParams<{ id: string }>();
  const id        = params?.id;
  const token     = useAuthStore((s) => s.token);
  const base      = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [kitupWorking, setKitupWorking] = useState(false);
  const [actionMsg,   setActionMsg]   = useState<string | null>(null); // success (green)
  const [actionError, setActionError] = useState<string | null>(null); // error (red)
  const [publishError, setPublishError] = useState<string | null>(null);
  const [showGrsForm, setShowGrsForm] = useState(false);
  const [grsNote, setGrsNote] = useState("");
  const [grsViaCall, setGrsViaCall] = useState(false);
  const [grsSaving, setGrsSaving] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  // FL override — set when publish returns 422 with allow_fl_override: true
  const [flGates,          setFlGates]          = useState<{ key: string; label: string; detail: string }[]>([]);
  const [flOverrideReason, setFlOverrideReason] = useState("");
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason,   setRejectReason]   = useState("");

  // Building / verify-live
  const [buildingWorking,    setBuildingWorking]    = useState(false);
  const [buildingError,      setBuildingError]      = useState<string | null>(null);
  const [verifyLiveWorking,  setVerifyLiveWorking]  = useState(false);
  const [verifyLiveError,    setVerifyLiveError]    = useState<string | null>(null);
  const [confirmBuildingOpen, setConfirmBuildingOpen] = useState(false);

  // Confirm modal for Close / Re-open
  const [confirmStatus, setConfirmStatus] = useState<"closed" | "in_review" | null>(null);

  // Confirm modal for Move to review (draft → in_review)
  const [confirmMoveToReview, setConfirmMoveToReview] = useState(false);

  // Archive / restore
  const [archiveWorking,  setArchiveWorking]  = useState(false);
  const [restoreWorking,  setRestoreWorking]  = useState(false);

  // Request changes modal
  const [showChangesModal,   setShowChangesModal]   = useState(false);
  const [changesReasons,     setChangesReasons]     = useState<string[]>([]);
  const [changesNote,        setChangesNote]        = useState("");
  const [changesConfirm,     setChangesConfirm]     = useState(false);
  const [changesSaving,      setChangesSaving]      = useState(false);

  // Team letter review
  const [letterWorking,         setLetterWorking]         = useState(false);
  const [letterMsg,             setLetterMsg]             = useState<string | null>(null);
  const [letterViewUrl,         setLetterViewUrl]         = useState<string | null>(null);
  const [letterViewLoading,     setLetterViewLoading]     = useState(false);
  const [showLetterApproveConfirm, setShowLetterApproveConfirm] = useState(false);
  const [showLetterRejectConfirm,  setShowLetterRejectConfirm]  = useState(false);
  const [letterRejectNote,      setLetterRejectNote]      = useState("");

  // No-child verification panel (team/school/academy cases)
  const [showNoChildPanel, setShowNoChildPanel] = useState(false);
  const [noChildWorking,   setNoChildWorking]   = useState(false);
  const [noChildMsg,       setNoChildMsg]       = useState<string | null>(null);

  // Report panel
  const [report,           setReport]           = useState<AdminReport | null>(null);
  const [reportLoaded,     setReportLoaded]      = useState(false);
  const [reportWorking,    setReportWorking]     = useState(false);
  const [reportMsg,        setReportMsg]         = useState<string | null>(null);
  const [showPrivateDetail,setShowPrivateDetail] = useState(false);
  const [resolveNote,      setResolveNote]       = useState("");

  // Clear proof pause
  const [confirmClearPause, setConfirmClearPause] = useState(false);
  const [clearPauseWorking, setClearPauseWorking] = useState(false);

  // Guardian consent phone confirmation
  const [guardianConsentNote,    setGuardianConsentNote]    = useState("");
  const [guardianConsentWorking, setGuardianConsentWorking] = useState(false);
  const [guardianConsentErr,     setGuardianConsentErr]     = useState<string | null>(null);

  // Verification fee panel
  interface VerifFee { id: string; status: string; amount: number; currency: string; payment_reference: string | null; owner_reference: string | null; note: string | null; marked_at: string | null; created_at: string }
  const [fee,            setFee]            = useState<VerifFee | null>(null);
  const [feeLoaded,      setFeeLoaded]      = useState(false);
  const [feeMarkPaidRef, setFeeMarkPaidRef] = useState("");
  const [feeMarkPaidNote,setFeeMarkPaidNote]= useState("");
  const [feeWaiveNote,   setFeeWaiveNote]   = useState("");
  const [feeWorking,     setFeeWorking]     = useState(false);
  const [feeMsg,         setFeeMsg]         = useState<string | null>(null);
  const [feeErr,         setFeeErr]         = useState<string | null>(null);

  const clearProofPause = async () => {
    if (!token || clearPauseWorking) return;
    setClearPauseWorking(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/clear-proof-pause`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setCaseData((prev) => prev ? { ...prev, support_paused: false, support_paused_reason: null } : prev);
        setActionMsg("Support pause cleared — direct support is now open again.");
      } else {
        setActionError((j as { message?: string }).message ?? "Could not clear pause.");
      }
    } catch {
      setActionError("Network error.");
    } finally {
      setClearPauseWorking(false);
      setConfirmClearPause(false);
    }
  };

  // Contributions panel
  interface ContribRow {
    id: string;
    type: string;
    value_cents: number | null;
    supporter_name: string | null;
    supporter_phone: string | null;
    supporter_message: string | null;
    supporter_message_held: boolean;
    source_name: string | null;
    ecash_reference: string | null;
    reward_id: string | null;
    reward_title: string | null;
    payee_confirmed: boolean | null;
    screenshot_url: string | null;
    verified_at: string | null;
    rejected_at: string | null;
    rejection_note: string | null;
    created_at: string;
    case_title?: string;
    reporter_name?: string;
  }
  const [contribs, setContribs]           = useState<ContribRow[]>([]);
  const [contribsLoading, setContribsLoading] = useState(false);
  const [contribsLoaded, setContribsLoaded]   = useState(false);
  const [contribsError, setContribsError]     = useState<string | null>(null);
  const [contribAction, setContribAction]     = useState<{ type: "verify" | "reject"; id: string } | null>(null);
  const [contribRejectNote, setContribRejectNote] = useState("");
  const [contribWorking, setContribWorking]   = useState(false);
  const [screenshotWorking, setScreenshotWorking] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !id || contribsLoaded) return;
    setContribsLoaded(true);
    setContribsLoading(true);
    fetch(`${base}/admin/contributions?case_id=${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setContribs(j.data ?? []))
      .catch(() => setContribsError("Could not load contributions."))
      .finally(() => setContribsLoading(false));
  }, [token, id, contribsLoaded, base]);

  const verifyContrib = async (contribId: string) => {
    if (!token || contribWorking) return;
    setContribWorking(true);
    try {
      const r = await fetch(`${base}/admin/contributions/${contribId}/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({})) as { data?: ContribRow; message?: string; minor_payee_warning?: boolean };
      if (r.ok) {
        setContribs((prev) => prev.map((c) => c.id === contribId ? { ...c, verified_at: j.data?.verified_at ?? new Date().toISOString(), supporter_message_held: false } : c));
        setContribAction(null);
        if (j.minor_payee_warning) {
          setContribsError("⚠️ Minor case — confirm the payee on record is the guardian or coach, not the child.");
        }
      } else {
        setContribsError((j as { message?: string }).message ?? "Verify failed.");
      }
    } catch {
      setContribsError("Network error.");
    } finally {
      setContribWorking(false);
    }
  };

  const rejectContrib = async (contribId: string, note: string) => {
    if (!token || contribWorking) return;
    setContribWorking(true);
    try {
      const r = await fetch(`${base}/admin/contributions/${contribId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rejection_note: note }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setContribs((prev) => prev.map((c) => c.id === contribId ? { ...c, rejected_at: (j.data as ContribRow)?.rejected_at ?? new Date().toISOString(), rejection_note: note } : c));
        setContribAction(null);
        setContribRejectNote("");
      } else {
        setContribsError((j as { message?: string }).message ?? "Reject failed.");
      }
    } catch {
      setContribsError("Network error.");
    } finally {
      setContribWorking(false);
    }
  };

  const viewScreenshot = async (contribId: string) => {
    if (screenshotWorking) return;
    setScreenshotWorking(contribId);
    try {
      const r = await fetch(`${base}/admin/contributions/${contribId}/screenshot`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && (j as { url?: string }).url) {
        window.open((j as { url: string }).url, "_blank");
      } else {
        setContribsError("Could not load screenshot.");
      }
    } catch {
      setContribsError("Network error loading screenshot.");
    } finally {
      setScreenshotWorking(null);
    }
  };

  // Payee details
  interface PayeeDetails {
    method: string;
    provider: string | null; account_name: string | null; account_number: string | null;
    account_screenshot_url: string | null;
    name: string | null; town: string | null;
    contact_name: string | null; contact_phone: string | null;
    payment_method: string | null; payment_instructions: string | null;
    quote_file_url: string | null; verified_by_admin: boolean; verified_at: string | null;
  }
  const [payee,          setPayee]          = useState<PayeeDetails | null>(null);
  const [payeeLoaded,    setPayeeLoaded]    = useState(false);
  const [payeeVerifying, setPayeeVerifying] = useState(false);
  const [payeeMsg,       setPayeeMsg]       = useState<string | null>(null);

  useEffect(() => {
    if (!token || !id) return;
    fetch(`${base}/admin/sponsorships/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((json) => setCaseData(json.data ?? json))
      .catch(() => setError("Could not load case."))
      .finally(() => setLoading(false));
  }, [id, token, base]);

  const reloadCase = async () => {
    if (!token || !id) return;
    const r = await fetch(`${base}/admin/sponsorships/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (r.ok) {
      const json = await r.json().catch(() => ({}));
      setCaseData(json.data ?? json);
    }
  };

  const confirmGuardianConsent = async () => {
    if (!token || guardianConsentWorking || guardianConsentNote.length < 10) return;
    setGuardianConsentWorking(true);
    setGuardianConsentErr(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/guardian-consent/confirm`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ note: guardianConsentNote }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setGuardianConsentNote("");
        await reloadCase();
      } else {
        setGuardianConsentErr((j as { message?: string }).message ?? "Could not confirm guardian consent.");
      }
    } catch {
      setGuardianConsentErr("Network error — please try again.");
    } finally {
      setGuardianConsentWorking(false);
    }
  };

  // Load verification fee
  useEffect(() => {
    if (!token || !id || feeLoaded) return;
    setFeeLoaded(true);
    fetch(`${base}/admin/sponsorships/${id}/verif-fee`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j?.data) setFee(j.data); })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id, feeLoaded]);

  const feeMarkPaid = async () => {
    if (!token || !id || feeWorking || feeMarkPaidRef.trim().length < 6 || feeMarkPaidNote.trim().length < 4) return;
    setFeeWorking(true);
    setFeeMsg(null);
    setFeeErr(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/verif-fee/mark-paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ payment_reference: feeMarkPaidRef.trim(), note: feeMarkPaidNote.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setFee((j as { data?: VerifFee }).data ?? fee);
        setFeeMsg("Fee marked as paid.");
        setFeeMarkPaidRef("");
        setFeeMarkPaidNote("");
      } else {
        setFeeErr((j as { message?: string }).message ?? "Could not mark paid.");
      }
    } catch {
      setFeeErr("Network error.");
    } finally {
      setFeeWorking(false);
    }
  };

  const feeWaive = async () => {
    if (!token || !id || feeWorking || feeWaiveNote.trim().length < 10) return;
    setFeeWorking(true);
    setFeeMsg(null);
    setFeeErr(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/verif-fee/waive`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ note: feeWaiveNote.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setFee((j as { data?: VerifFee }).data ?? fee);
        setFeeMsg("Fee waived.");
        setFeeWaiveNote("");
      } else {
        setFeeErr((j as { message?: string }).message ?? "Could not waive fee.");
      }
    } catch {
      setFeeErr("Network error.");
    } finally {
      setFeeWorking(false);
    }
  };

  useEffect(() => {
    if (!token || !id || payeeLoaded) return;
    setPayeeLoaded(true);
    fetch(`${base}/sponsorships/${id}/payee-details`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.data) setPayee(j.data); })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id, payeeLoaded]);

  const verifyPayee = async () => {
    if (!token || payeeVerifying) return;
    setPayeeVerifying(true);
    setPayeeMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/payee-details/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.data) {
        setPayee(j.data);
        setPayeeMsg("Payee details verified.");
      } else {
        setPayeeMsg((j as { message?: string }).message ?? "Could not verify.");
      }
    } catch {
      setPayeeMsg("Network error.");
    } finally {
      setPayeeVerifying(false);
    }
  };

  useEffect(() => {
    if (!token || !id || reportLoaded) return;
    setReportLoaded(true);
    fetch(`${base}/admin/sponsorships/${id}/report`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const raw = j?.data;
        const item = Array.isArray(raw) ? (raw[0] ?? null) : (raw ?? null);
        if (item?.id) setReport(item);
      })
      .catch(() => {});
  }, [token, id, base, reportLoaded]);

  const fetchLetterUrl = async () => {
    if (!token || !id || letterViewLoading) return;
    setLetterViewLoading(true);
    setLetterMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/team-letter`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.url) {
        setLetterViewUrl(j.url);
        window.open(j.url, "_blank", "noopener,noreferrer");
      } else {
        setLetterMsg((j as { message?: string }).message ?? "Could not load letter.");
      }
    } catch {
      setLetterMsg("Network error — could not load letter.");
    } finally {
      setLetterViewLoading(false);
    }
  };

  const reviewLetter = async (status: "approved" | "rejected", note?: string) => {
    if (!token || !id || letterWorking) return;
    setLetterWorking(true);
    setLetterMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/letter-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, note: note ?? undefined }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j as { message?: string }).message ?? "Failed");
      setCaseData((prev) => prev ? { ...prev, admin_letter_status: status } : prev);
      setLetterMsg(status === "approved" ? "✅ Letter approved — coach notified." : "❌ Letter rejected — coach notified.");
      setShowLetterApproveConfirm(false);
      setShowLetterRejectConfirm(false);
      setLetterRejectNote("");
    } catch (err: unknown) {
      setLetterMsg((err as Error).message ?? "Could not submit review.");
    } finally {
      setLetterWorking(false);
    }
  };

  const handleTeamNoChildVerify = async () => {
    if (!token || !id || noChildWorking) return;
    setNoChildWorking(true);
    setNoChildMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/team-no-child`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const data = (j as { data?: { team_no_child_verified_at?: string; team_no_child_verified_by?: string } }).data;
        setCaseData((prev) => prev ? {
          ...prev,
          team_no_child_verified_at: data?.team_no_child_verified_at ?? new Date().toISOString(),
          team_no_child_verified_by: data?.team_no_child_verified_by ?? null,
        } : prev);
        setNoChildMsg("✅ Verified — the cover image gate is now cleared for this case.");
        setShowNoChildPanel(false);
      } else {
        setNoChildMsg("❌ " + ((j as { message?: string }).message ?? "Could not save."));
      }
    } catch {
      setNoChildMsg("❌ Network error.");
    } finally {
      setNoChildWorking(false);
    }
  };

  const generateReport = async () => {
    if (!token || reportWorking) return;
    setReportWorking(true);
    setReportMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/report/generate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.data) {
        setReport(j.data);
        setReportMsg("Report generated successfully.");
      } else {
        setReportMsg((j as { message?: string }).message ?? "Generation failed.");
      }
    } catch {
      setReportMsg("Network error.");
    } finally {
      setReportWorking(false);
    }
  };

  const approveReport = async () => {
    if (!token || !report || reportWorking) return;
    setReportWorking(true);
    setReportMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/report/approve`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        setReport((prev) => prev ? { ...prev, status: "approved" } : prev);
        setReportMsg("Report approved and now public.");
      } else {
        const j = await r.json().catch(() => ({}));
        setReportMsg((j as { message?: string }).message ?? "Approval failed.");
      }
    } catch {
      setReportMsg("Network error.");
    } finally {
      setReportWorking(false);
    }
  };

  const resolveFlagReport = async () => {
    if (!token || !report || reportWorking) return;
    setReportWorking(true);
    setReportMsg(null);
    try {
      const r = await fetch(`${base}/admin/sponsorships/${id}/report/resolve-flag`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ resolve_note: resolveNote.trim() || undefined }),
      });
      if (r.ok) {
        setReport((prev) => prev ? { ...prev, status: "approved" } : prev);
        setReportMsg("Flag resolved — report re-approved.");
        setResolveNote("");
      } else {
        const j = await r.json().catch(() => ({}));
        setReportMsg((j as { message?: string }).message ?? "Could not resolve flag.");
      }
    } catch {
      setReportMsg("Network error.");
    } finally {
      setReportWorking(false);
    }
  };

  const updateStatus = async (newStatus: string) => {
    if (!caseData || updating) return;
    setUpdating(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseData.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.message ?? "Failed");
      }
      setCaseData((prev) => prev ? { ...prev, status: newStatus } : prev);
      setActionMsg(`Status updated to "${newStatus.replace(/_/g, " ")}"`);
    } catch (err: unknown) {
      setActionError((err as Error).message ?? "Could not update status.");
    } finally {
      setUpdating(false);
    }
  };

  const toggleKitup = async () => {
    if (!caseData || kitupWorking) return;
    setKitupWorking(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const res = await fetch(
        `${base}/admin/sponsorships/${caseData.id}/kitup-feature`,
        { method: "PATCH", headers: { Authorization: `Bearer ${token}` } }
      );
      const j = await res.json();
      if (!res.ok) throw new Error(j.message ?? "Failed");
      setCaseData((prev) =>
        prev ? { ...prev, is_featured_kitup: j.data.is_featured_kitup } : prev
      );
      setActionMsg(
        j.data.is_featured_kitup ? "Added to Kit Up featured." : "Removed from Kit Up featured."
      );
    } catch (err: unknown) {
      setActionError((err as Error).message ?? "Could not toggle Kit Up feature.");
    } finally {
      setKitupWorking(false);
    }
  };

  const publishCase = async () => {
    if (!caseData || updating) return;
    setUpdating(true);
    setActionMsg(null);
    setActionError(null);
    setPublishError(null);
    setFlGates([]);
    try {
      const body: Record<string, string> = {};
      if (overrideReason.trim().length >= 10)   body.override_reason    = overrideReason.trim();
      if (flOverrideReason.trim().length >= 10)  body.fl_override_reason = flOverrideReason.trim();
      const res = await fetch(`${base}/sponsorships/${caseData.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      if (!res.ok) {
        const msg = j.message ?? j.error ?? "Could not publish this case.";
        setPublishError(msg);
        if (j.allow_fl_override && Array.isArray(j.fl_gates)) {
          setFlGates(j.fl_gates);
        }
        return;
      }
      setCaseData((prev) => prev ? { ...prev, status: "live" } : prev);
      setActionMsg("Case is now Live.");
      setFlGates([]);
      setFlOverrideReason("");
    } catch {
      setPublishError("Network error — could not reach the server.");
    } finally {
      setUpdating(false);
    }
  };

  const publishAsBuilding = async () => {
    if (!caseData || buildingWorking) return;
    setBuildingWorking(true);
    setBuildingError(null);
    setActionMsg(null);
    setActionError(null);
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseData.id}/publish-building`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const j = await res.json().catch(() => ({})) as { message?: string; data?: unknown };
      if (!res.ok) {
        setBuildingError(j.message ?? `Server error (${res.status}) — check logs.`);
        return;
      }
      setCaseData((prev) => prev ? { ...prev, status: "building" } : prev);
      setActionMsg("Case is now publicly visible with Building status.");
      setConfirmBuildingOpen(false);
    } catch (err) {
      setBuildingError(err instanceof Error ? err.message : "Network error — could not reach the server.");
    } finally {
      setBuildingWorking(false);
    }
  };

  const verifyLive = async () => {
    if (!caseData || verifyLiveWorking) return;
    setVerifyLiveWorking(true);
    setVerifyLiveError(null);
    setActionMsg(null);
    setActionError(null);
    try {
      const body: Record<string, string> = {};
      if (overrideReason.trim().length >= 10) body.override_reason = overrideReason.trim();
      const res = await fetch(`${base}/admin/sponsorships/${caseData.id}/verify-live`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      if (!res.ok) {
        setVerifyLiveError(j.message ?? "Could not verify as Live.");
        return;
      }
      setCaseData((prev) => prev ? { ...prev, status: "live" } : prev);
      setActionMsg("Case is now fully Live.");
    } catch {
      setVerifyLiveError("Network error — could not reach the server.");
    } finally {
      setVerifyLiveWorking(false);
    }
  };

  const sendRequestChanges = async () => {
    if (!caseData || changesSaving) return;
    setChangesSaving(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseData.id}/request-changes`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reasons: changesReasons, note: changesNote.trim() || null }),
      });
      const j = await res.json();
      if (!res.ok) {
        setActionError(j.message ?? "Could not send change request.");
        return;
      }
      setCaseData((prev) => prev ? { ...prev, status: "changes_requested", change_request: j.data?.change_request ?? null, resubmitted_at: null } : prev);
      setActionMsg("Change request sent. The owner has been notified.");
      setShowChangesModal(false);
      setChangesReasons([]);
      setChangesNote("");
      setChangesConfirm(false);
    } catch {
      setActionError("Network error — could not reach the server.");
    } finally {
      setChangesSaving(false);
    }
  };

  const archiveCase = async () => {
    if (!caseData || archiveWorking) return;
    setArchiveWorking(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseData.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { message?: string };
        setActionError(j.message ?? "Could not archive this case.");
        return;
      }
      setCaseData((prev) => prev ? { ...prev, is_archived: true } : prev);
      setActionMsg("Draft archived. Use Restore to bring it back.");
    } catch {
      setActionError("Network error — could not archive the case.");
    } finally {
      setArchiveWorking(false);
    }
  };

  const restoreCase = async () => {
    if (!caseData || restoreWorking) return;
    setRestoreWorking(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseData.id}/restore`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { message?: string };
        setActionError(j.message ?? "Could not restore this case.");
        return;
      }
      setCaseData((prev) => prev ? { ...prev, is_archived: false } : prev);
      setActionMsg("Draft restored to the draft queue.");
    } catch {
      setActionError("Network error — could not restore the case.");
    } finally {
      setRestoreWorking(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-10 bg-gray-200 rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">
          {error ?? "Case not found."}
        </div>
        <Link href="/admin/sponsorships" className="text-sm text-[#1a5c2a] hover:underline">
          ← Back to Sponsorships
        </Link>
      </div>
    );
  }

  const c = caseData;
  const isArchived = !!c.is_archived;
  const canApprove            = !isArchived && (c.status === "in_review" || c.status === "pending_vouch");
  const canPublishAsBuilding  = !isArchived && ["draft", "in_review", "pending_vouch", "changes_requested"].includes(c.status);
  const canVerifyLive         = !isArchived && c.status === "building";
  const canReject             = !isArchived && (c.status === "in_review" || c.status === "pending_vouch");
  const canRequestChanges     = !isArchived && ["draft", "pending_vouch", "in_review", "changes_requested", "building"].includes(c.status);
  const canClose   = !isArchived && (c.status === "live" || c.status === "building");
  const canReopen  = !isArchived && (c.status === "closed" || c.status === "rejected");
  const canArchive       = !isArchived && c.status === "draft";
  const canMoveToReview  = !isArchived && c.status === "draft";

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Nav */}
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <Link href="/admin/sponsorships" className="text-sm text-[#1a5c2a] hover:underline">
          ← Sponsorships
        </Link>
        <span className="text-gray-300">/</span>
        <span className="text-sm text-gray-500 truncate max-w-xs">{c.title}</span>
        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          <Link
            href={`/sponsorships/${c.id}?preview=1`}
            target="_blank"
            className="text-xs text-amber-700 border border-amber-400 bg-amber-50 rounded-lg px-3 py-1.5 hover:bg-amber-100 transition-colors"
          >
            Preview ↗
          </Link>
          {!isArchived && (c.status === "live" || c.status === "building") && (
            <Link
              href={`/sponsorships/${c.public_code ?? c.id}`}
              target="_blank"
              className="text-xs text-[#1a5c2a] border border-[#1a5c2a] rounded-lg px-3 py-1.5 hover:bg-[#1a5c2a]/5 transition-colors"
            >
              Public page ↗
            </Link>
          )}
        </div>
      </div>

      {/* Archived banner — shown instead of all actions */}
      {isArchived && (
        <div className="bg-gray-100 border border-gray-300 rounded-2xl px-5 py-4 mb-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-sm font-semibold text-gray-700">Archived draft</p>
            <p className="text-xs text-gray-500 mt-0.5">
              This case was archived by an admin. It is hidden from all public and owner listings.
            </p>
          </div>
          <button
            onClick={restoreCase}
            disabled={restoreWorking}
            className="text-sm font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-60 px-4 py-2 rounded-xl transition-colors"
          >
            {restoreWorking ? "Restoring…" : "Restore"}
          </button>
        </div>
      )}

      {/* Title + status */}
      <div className="flex items-start gap-3 mb-5 flex-wrap">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-gray-900 leading-snug">{c.title}</h1>
            {c.edited_after_submit_at && (
              <span className="text-xs bg-orange-100 text-orange-700 rounded px-1.5 py-0.5" title="Owner edited after submitting">
                ✎ edited
              </span>
            )}
            {c.resubmitted_at && (
              <span className="text-xs bg-green-100 text-green-700 rounded px-1.5 py-0.5" title={`Owner resubmitted ${dateShort(c.resubmitted_at)}`}>
                ↑ resubmitted {dateShort(c.resubmitted_at)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap text-sm text-gray-500">
            <span className="capitalize font-medium">{c.sport}</span>
            <span className="text-gray-300">·</span>
            <span className="capitalize">{c.category.replace(/_/g, " ")}</span>
            {c.age_group && (<><span className="text-gray-300">·</span><span>{c.age_group.replace(/_/g, " ")}</span></>)}
            {c.province && (<><span className="text-gray-300">·</span><span>{c.province}</span></>)}
            <span className="text-gray-300">·</span>
            <span>{dateShort(c.created_at)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-700"}`}>
            {c.status.replace(/_/g, " ")}
          </span>
          {c.change_request && c.status === "changes_requested" && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-yellow-100 text-yellow-800 border border-yellow-300">
              ⚠ Changes pending
            </span>
          )}
          <TrustBadge level={c.trust_level as TrustLevel} />
          {c.verification_level && (
            <VerificationSealBadge
              level={c.verification_level}
              sealCode={c.seal_code}
              badgeOnly
            />
          )}
        </div>
      </div>

      {/* Verification Seal info block */}
      {(c.seal_code || c.verification_level || c.story_origin) && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {c.verification_level && (
            <div className="flex items-center gap-2">
              <span className="text-slate-500 text-xs uppercase tracking-wide">Level</span>
              <VerificationSealBadge
                level={c.verification_level}
                sealCode={c.seal_code}
                badgeOnly
              />
            </div>
          )}
          {c.seal_code && (
            <div className="flex items-center gap-2">
              <span className="text-slate-500 text-xs uppercase tracking-wide">Seal code</span>
              <code className="font-mono text-xs bg-white border border-slate-200 px-2 py-0.5 rounded">
                {c.seal_code}
              </code>
              <button
                onClick={() => navigator.clipboard.writeText(c.seal_code!)}
                className="text-xs text-blue-600 hover:underline"
                title="Copy seal code"
              >
                Copy
              </button>
            </div>
          )}
          {c.story_origin && (
            <div className="flex items-center gap-2">
              <span className="text-slate-500 text-xs uppercase tracking-wide">Story</span>
              <span className="text-slate-700 text-xs">
                {c.story_origin === "ai_assisted" ? "AI-assisted (THUTO)" : "Owner-written"}
              </span>
            </div>
          )}
          {c.verification_level === "unverified" && (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
              Facebook not queued — verification required
            </span>
          )}
        </div>
      )}

      {/* Action feedback */}
      {actionMsg && (
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-4 py-2.5 text-sm mb-4">
          {actionMsg}
        </div>
      )}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-2.5 text-sm mb-4">
          {actionError}
        </div>
      )}

      {/* Change request + resubmission history */}
      {c.change_request && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl px-5 py-4 mb-5">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <h3 className="text-xs font-semibold text-orange-900 uppercase tracking-wide">
              Change request sent
            </h3>
            <span className="text-xs text-orange-700">
              {c.change_request.requested_by} · {dateShort(c.change_request.requested_at)}
            </span>
          </div>
          <ul className="list-disc ml-4 text-sm text-orange-800 space-y-0.5 mb-2">
            {c.change_request.reasons.map((r) => (
              <li key={r}>{({
                story_too_short:   "Story needs more detail",
                clearer_photo:     "Clearer profile photo needed",
                add_video:         "Add a video",
                needs_with_prices: "List needs with prices",
                get_a_vouch:       "Get a coach / teacher to vouch",
                guardian_consent:  "Guardian consent required",
                payment_details:   "Add payment details",
                safety_issue:      "Safety/privacy fix needed (personal info or unsuitable content)",
              } as Record<string, string>)[r] ?? r}</li>
            ))}
          </ul>
          {c.change_request.note && (
            <p className="text-xs text-orange-700 italic">&ldquo;{c.change_request.note}&rdquo;</p>
          )}
          {c.resubmitted_at ? (
            <p className="text-xs text-green-700 font-semibold mt-2">
              ↑ Owner resubmitted {dateShort(c.resubmitted_at)}
            </p>
          ) : (
            <p className="text-xs text-orange-500 mt-2">Waiting for owner to resubmit…</p>
          )}
        </div>
      )}

      {/* Eligibility checklist — only for non-archived, non-terminal cases */}
      {!isArchived && c.status !== "live" && c.status !== "closed" && c.status !== "rejected" && (
        <div className="mb-5">
          <EligibilityChecklist
            caseId={c.id}
            token={token ?? ""}
            adminMode
            overrideReason={overrideReason}
            onOverrideReasonChange={setOverrideReason}
          />
        </div>
      )}

      {/* ── Verification fee panel ─────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Verification Fee</p>
          {fee ? (
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              fee.status === "paid"   ? "bg-green-100 text-green-800" :
              fee.status === "waived" ? "bg-blue-100 text-blue-800" :
                                        "bg-amber-100 text-amber-800"
            }`}>
              {fee.status === "paid" ? "Paid" : fee.status === "waived" ? "Waived" : "Due"}
            </span>
          ) : (
            <span className="text-xs text-gray-400">{feeLoaded ? "No fee row" : "Loading…"}</span>
          )}
        </div>

        {fee && (
          <div className="text-sm text-gray-700 space-y-1 mb-3">
            <div className="flex gap-2 text-xs">
              <span className="text-gray-500 w-32 flex-shrink-0">Amount</span>
              <span>{fee.currency} {fee.amount.toFixed(2)}</span>
            </div>
            {fee.owner_reference && (
              <div className="flex gap-2 text-xs">
                <span className="text-gray-500 w-32 flex-shrink-0">Owner ref</span>
                <span className="font-mono">{fee.owner_reference}</span>
              </div>
            )}
            {fee.payment_reference && (
              <div className="flex gap-2 text-xs">
                <span className="text-gray-500 w-32 flex-shrink-0">Payment ref</span>
                <span className="font-mono">{fee.payment_reference}</span>
              </div>
            )}
            {fee.note && (
              <div className="flex gap-2 text-xs">
                <span className="text-gray-500 w-32 flex-shrink-0">Note</span>
                <span className="italic">{fee.note}</span>
              </div>
            )}
            {fee.marked_at && (
              <div className="flex gap-2 text-xs">
                <span className="text-gray-500 w-32 flex-shrink-0">Marked at</span>
                <span>{new Date(fee.marked_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
              </div>
            )}
          </div>
        )}

        {feeMsg && <p className="text-xs text-green-700 font-medium mb-2">{feeMsg}</p>}
        {feeErr && <p className="text-xs text-red-600 mb-2">{feeErr}</p>}

        {/* Mark paid form — shown when fee is due or absent */}
        {(!fee || fee.status === "due") && (
          <details className="mb-2">
            <summary className="text-xs font-semibold text-[#1a5c2a] cursor-pointer hover:underline">
              Mark fee paid ▸
            </summary>
            <div className="mt-2 space-y-2">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">
                  EcoCash reference <span className="text-red-500">*</span> (min 6 chars)
                </label>
                <input
                  type="text"
                  value={feeMarkPaidRef}
                  onChange={(e) => setFeeMarkPaidRef(e.target.value)}
                  maxLength={100}
                  placeholder="e.g. ECD2912345678"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">
                  Note <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={feeMarkPaidNote}
                  onChange={(e) => setFeeMarkPaidNote(e.target.value)}
                  maxLength={1000}
                  placeholder="Confirmed via EcoCash transaction…"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
              </div>
              <button
                onClick={feeMarkPaid}
                disabled={feeWorking || feeMarkPaidRef.trim().length < 6 || feeMarkPaidNote.trim().length < 4}
                className="bg-green-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-green-700 disabled:opacity-50 transition-colors"
              >
                {feeWorking ? "Saving…" : "Mark Paid"}
              </button>
            </div>
          </details>
        )}

        {/* Waive form — shown when fee is due or absent */}
        {(!fee || fee.status === "due") && (
          <details>
            <summary className="text-xs font-semibold text-amber-700 cursor-pointer hover:underline">
              Waive fee ▸
            </summary>
            <div className="mt-2 space-y-2">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">
                  Reason <span className="text-red-500">*</span> (min 10 chars)
                </label>
                <input
                  type="text"
                  value={feeWaiveNote}
                  onChange={(e) => setFeeWaiveNote(e.target.value)}
                  maxLength={1000}
                  placeholder="e.g. Rural athlete — internet access issues"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                />
                {feeWaiveNote.length > 0 && feeWaiveNote.trim().length < 10 && (
                  <p className="text-xs text-red-600 mt-1">Reason must be at least 10 characters.</p>
                )}
              </div>
              <button
                onClick={feeWaive}
                disabled={feeWorking || feeWaiveNote.trim().length < 10}
                className="bg-amber-500 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-amber-600 disabled:opacity-50 transition-colors"
              >
                {feeWorking ? "Saving…" : "Waive Fee"}
              </button>
            </div>
          </details>
        )}
      </div>

      {/* Financial literacy checklist — always shown for admin when data is available */}
      {c.owner_fl_passed != null && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-5">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Financial Literacy</p>
          <ul className="divide-y divide-gray-50">
            <li className="flex items-center gap-2.5 py-1.5">
              <span className={`text-sm font-bold ${c.owner_fl_passed ? "text-green-600" : "text-red-500"}`}>
                {c.owner_fl_passed ? "✓" : "✕"}
              </span>
              <span className="text-sm text-gray-700">
                {c.owner_fl_passed ? "Owner has completed FL module" : "Owner has NOT completed FL module"}
              </span>
            </li>
            {c.player_fl_passed != null && (
              <li className="flex items-center gap-2.5 py-1.5">
                <span className={`text-sm font-bold ${c.player_fl_passed ? "text-green-600" : "text-red-500"}`}>
                  {c.player_fl_passed ? "✓" : "✕"}
                </span>
                <span className="text-sm text-gray-700">
                  {c.player_fl_passed ? "Player has completed FL module" : "Player has NOT completed FL module"}
                </span>
              </li>
            )}
          </ul>
        </div>
      )}

      {publishError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm mb-4">
          <div className="font-semibold mb-0.5">Cannot approve — gate check failed</div>
          <div>{publishError}</div>
        </div>
      )}

      {/* FL override panel — shown when publish returns 422 with allow_fl_override: true */}
      {flGates.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 mb-5 space-y-3">
          <p className="text-sm font-semibold text-amber-900">Financial Literacy override required</p>
          <ul className="space-y-1">
            {flGates.map((g) => (
              <li key={g.key} className="flex items-start gap-2 text-sm text-amber-800">
                <span className="mt-0.5 font-bold text-red-500 flex-shrink-0">✕</span>
                <span><span className="font-medium">{g.label}</span> — {g.detail}</span>
              </li>
            ))}
          </ul>
          <div>
            <label className="block text-xs font-semibold text-amber-900 mb-1">
              Written reason to override (≥ 10 chars — logged to audit log)
            </label>
            <textarea
              value={flOverrideReason}
              onChange={(e) => setFlOverrideReason(e.target.value)}
              rows={2}
              placeholder="e.g. Rural athlete — no internet access to complete the quiz. Waiver approved by GRS director."
              className="w-full border border-amber-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400/40"
            />
            {flOverrideReason.trim().length > 0 && flOverrideReason.trim().length < 10 && (
              <p className="text-xs text-red-600 mt-1">Reason must be at least 10 characters.</p>
            )}
          </div>
          <button
            onClick={publishCase}
            disabled={updating || flOverrideReason.trim().length < 10}
            className="bg-amber-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-amber-700 disabled:opacity-50 transition-colors"
          >
            {updating ? "Overriding…" : "Override FL gate & Approve → Live"}
          </button>
        </div>
      )}

      {c.status === "pending_vouch" && !c.grs_verified && !c.vouched_by && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-sm mb-4">
          <span className="font-semibold">Trust gate not yet met.</span>{" "}
          Needs a confirmed vouch <em>or</em> GRS Verification before Approve will pass.
        </div>
      )}

      {/* Building / verify-live error banners */}
      {buildingError && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3 text-sm mb-4">
          <div className="font-semibold mb-0.5">Cannot publish as Building</div>
          <div>{buildingError}</div>
        </div>
      )}
      {verifyLiveError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm mb-4">
          <div className="font-semibold mb-0.5">Cannot verify as Live</div>
          <div>{verifyLiveError}</div>
        </div>
      )}

      {/* Confirm Building modal */}
      {confirmBuildingOpen && (
        <div className="bg-yellow-50 border border-yellow-300 rounded-2xl px-5 py-4 mb-5">
          <h3 className="text-sm font-semibold text-yellow-900 mb-1">Publish as Building?</h3>
          <p className="text-xs text-yellow-800 mb-3">
            The case will appear publicly with a yellow &ldquo;Building&rdquo; badge. Support buttons
            will be disabled for visitors. Full gates (vouch, payee, FL) are not required yet.
          </p>
          <div className="flex gap-2">
            <button
              onClick={publishAsBuilding}
              disabled={buildingWorking}
              className="bg-yellow-500 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-yellow-600 disabled:opacity-60 transition-colors"
            >
              {buildingWorking ? "Publishing…" : "Yes, publish as Building"}
            </button>
            <button
              onClick={() => setConfirmBuildingOpen(false)}
              className="text-sm text-gray-600 px-4 py-2 rounded-xl hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Admin actions — hidden for archived cases */}
      {!isArchived && (
        <div className="flex gap-2 flex-wrap mb-6">
          {canApprove && (
            <button
              onClick={publishCase}
              disabled={updating}
              className="bg-green-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-green-700 transition-colors disabled:opacity-60"
            >
              {updating ? "Checking…" : "Approve → Live"}
            </button>
          )}
          {canPublishAsBuilding && !confirmBuildingOpen && (
            <button
              onClick={() => { setBuildingError(null); setConfirmBuildingOpen(true); }}
              disabled={buildingWorking}
              className="bg-yellow-100 text-yellow-800 border border-yellow-300 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-yellow-200 transition-colors disabled:opacity-60"
            >
              Publish as Building
            </button>
          )}
          {canVerifyLive && (
            <button
              onClick={verifyLive}
              disabled={verifyLiveWorking}
              className="bg-green-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-green-700 transition-colors disabled:opacity-60"
            >
              {verifyLiveWorking ? "Verifying…" : "Verify → Live"}
            </button>
          )}
          {canReject && !showRejectForm && (
            <button
              onClick={() => setShowRejectForm(true)}
              disabled={updating}
              className="bg-red-50 text-red-700 border border-red-200 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-red-100 transition-colors disabled:opacity-60"
            >
              Reject
            </button>
          )}
          {canClose && (
            <button
              onClick={() => setConfirmStatus("closed")}
              disabled={updating}
              className="bg-gray-100 text-gray-700 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-gray-200 transition-colors disabled:opacity-60"
            >
              Close
            </button>
          )}
          {canReopen && (
            <button
              onClick={() => setConfirmStatus("in_review")}
              disabled={updating}
              className="bg-amber-50 text-amber-700 border border-amber-200 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-amber-100 transition-colors disabled:opacity-60"
            >
              Re-open for review
            </button>
          )}
          {canArchive && (
            <button
              onClick={archiveCase}
              disabled={archiveWorking}
              className="bg-gray-50 text-gray-600 border border-gray-300 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-gray-100 transition-colors disabled:opacity-60"
            >
              {archiveWorking ? "Archiving…" : "Archive draft"}
            </button>
          )}
          {canMoveToReview && (
            <button
              onClick={() => setConfirmMoveToReview(true)}
              disabled={updating}
              className="bg-amber-50 text-amber-700 border border-amber-200 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-amber-100 transition-colors disabled:opacity-60"
            >
              Move to review
            </button>
          )}
          {canRequestChanges && (
            <button
              onClick={() => { setShowChangesModal(true); setChangesConfirm(false); }}
              disabled={updating || changesSaving}
              className="bg-orange-50 text-orange-700 border border-orange-200 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-orange-100 transition-colors disabled:opacity-60"
            >
              Request changes
            </button>
          )}
          {(c.status === "live" || c.status === "building") && (
            <button
              onClick={toggleKitup}
              disabled={kitupWorking}
              className={`text-sm font-semibold px-4 py-2 rounded-xl border transition-colors disabled:opacity-60 ${
                c.is_featured_kitup
                  ? "bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200"
                  : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
              }`}
            >
              {kitupWorking ? "…" : c.is_featured_kitup ? "Kit Up: Featured" : "Kit Up: Feature"}
            </button>
          )}
          {!c.grs_verified && (canApprove || c.status === "draft") && (
            <button
              onClick={() => setShowGrsForm((v) => !v)}
              className="bg-blue-50 text-blue-700 border border-blue-200 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-blue-100 transition-colors"
            >
              GRS Verify
            </button>
          )}
          {c.grs_verified && (
            <span className="text-xs text-blue-700 font-semibold self-center">
              ✓ GRS Verified{c.grs_verified_via_call ? " (call)" : ""}
            </span>
          )}
          {c.support_paused && (
            <button
              onClick={() => setConfirmClearPause(true)}
              disabled={clearPauseWorking}
              className="bg-orange-50 text-orange-700 border border-orange-200 text-sm font-semibold px-4 py-2 rounded-xl hover:bg-orange-100 transition-colors disabled:opacity-60"
            >
              Clear proof pause
            </button>
          )}
          <Link
            href={`/admin/introductions?case=${c.id}`}
            className="ml-auto text-xs text-[#1a5c2a] hover:underline self-center"
          >
            {c.introduction_count} intro{c.introduction_count !== 1 ? "s" : ""} →
          </Link>
        </div>
      )}

      {/* Reject form */}
      {!isArchived && showRejectForm && (
        <div className="bg-red-50 border border-red-200 rounded-2xl px-5 py-4 mb-5">
          <h3 className="text-sm font-semibold text-red-900 mb-1">Reject this case</h3>
          <p className="text-xs text-red-700 mb-3">
            This will notify the owner. Provide a clear reason so they can understand what needs to change.
          </p>
          <textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
            placeholder="Reason for rejection (required)…"
            className="w-full border border-red-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 mb-3 bg-white"
          />
          <div className="flex gap-2">
            <button
              disabled={updating || rejectReason.trim().length < 5}
              onClick={async () => {
                if (!caseData || updating) return;
                setUpdating(true);
                setActionMsg(null);
                setActionError(null);
                try {
                  const res = await fetch(`${base}/admin/sponsorships/${caseData.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ status: "rejected", rejection_reason: rejectReason.trim() }),
                  });
                  if (!res.ok) {
                    const j = await res.json();
                    throw new Error(j.message ?? "Failed");
                  }
                  setCaseData((prev) => prev ? { ...prev, status: "rejected", rejection_reason: rejectReason.trim() } : prev);
                  setShowRejectForm(false);
                  setRejectReason("");
                  setActionMsg("Case rejected — owner notified.");
                } catch (err: unknown) {
                  setActionError((err as Error).message ?? "Could not reject.");
                } finally {
                  setUpdating(false);
                }
              }}
              className="bg-red-700 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-red-800 disabled:opacity-50 transition-colors"
            >
              {updating ? "Rejecting…" : "Confirm Rejection"}
            </button>
            <button
              onClick={() => { setShowRejectForm(false); setRejectReason(""); }}
              className="bg-white text-gray-700 border border-gray-200 text-sm px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Request changes modal */}
      {showChangesModal && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl px-5 py-4 mb-5">
          {!changesConfirm ? (
            <>
              <h3 className="text-sm font-semibold text-orange-900 mb-1">Request changes</h3>
              <p className="text-xs text-orange-700 mb-3">Select one or more reasons, add a note, then preview before sending.</p>
              <div className="space-y-2 mb-3">
                {/* safety_issue — shown first, styled red, note becomes required */}
                <label className="flex items-start gap-2 text-sm cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={changesReasons.includes("safety_issue")}
                    onChange={(e) => setChangesReasons((prev) =>
                      e.target.checked ? [...prev, "safety_issue"] : prev.filter((r) => r !== "safety_issue")
                    )}
                    className="mt-0.5 rounded border-red-300 accent-red-600"
                  />
                  <span className="font-semibold text-red-800">Safety/privacy fix needed (personal info or unsuitable content)</span>
                </label>
                {([
                  ["story_too_short",   "Story needs more detail"],
                  ["clearer_photo",     "Clearer profile photo needed"],
                  ["add_video",         "Add a video"],
                  ["needs_with_prices", "List needs with prices"],
                  ["get_a_vouch",       "Get a coach / teacher to vouch"],
                  ["guardian_consent",  "Guardian consent required"],
                  ["payment_details",   "Add payment details"],
                ] as [string, string][]).map(([val, label]) => (
                  <label key={val} className="flex items-center gap-2 text-sm text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={changesReasons.includes(val)}
                      onChange={(e) => setChangesReasons((prev) =>
                        e.target.checked ? [...prev, val] : prev.filter((r) => r !== val)
                      )}
                      className="rounded border-gray-300 accent-orange-600"
                    />
                    {label}
                  </label>
                ))}
              </div>
              {changesReasons.includes("safety_issue") && (
                <p className="text-xs font-semibold text-red-700 mb-1">
                  Note is required — tell the owner exactly what to remove or change.
                </p>
              )}
              <textarea
                value={changesNote}
                onChange={(e) => setChangesNote(e.target.value)}
                rows={2}
                maxLength={1000}
                placeholder={changesReasons.includes("safety_issue")
                  ? "Tell the owner exactly what to remove or change, e.g. remove school name from story"
                  : "Optional note to the applicant…"}
                className={`w-full border rounded-xl px-3 py-2 text-sm focus:outline-none mb-3 bg-white ${
                  changesReasons.includes("safety_issue")
                    ? "border-red-300 focus:ring-2 focus:ring-red-300"
                    : "border-orange-200 focus:ring-2 focus:ring-orange-300"
                }`}
              />
              <div className="flex gap-2">
                <button
                  disabled={changesReasons.length === 0 || (changesReasons.includes("safety_issue") && !changesNote.trim())}
                  onClick={() => setChangesConfirm(true)}
                  className="bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-orange-700 disabled:opacity-50 transition-colors"
                >
                  Preview →
                </button>
                <button
                  onClick={() => { setShowChangesModal(false); setChangesReasons([]); setChangesNote(""); setChangesConfirm(false); }}
                  className="bg-white text-gray-700 border border-gray-200 text-sm px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <h3 className="text-sm font-semibold text-orange-900 mb-1">Confirm — send this feedback?</h3>
              <ul className="list-disc ml-4 text-sm text-gray-800 mb-2 space-y-0.5">
                {changesReasons.map((r) => (
                  <li key={r}>{({
                    story_too_short:   "Story needs more detail",
                    clearer_photo:     "Clearer profile photo needed",
                    add_video:         "Add a video",
                    needs_with_prices: "List needs with prices",
                    get_a_vouch:       "Get a coach / teacher to vouch",
                    guardian_consent:  "Guardian consent required",
                    payment_details:   "Add payment details",
                    safety_issue:      "Safety/privacy fix needed (personal info or unsuitable content)",
                  } as Record<string,string>)[r] ?? r}</li>
                ))}
              </ul>
              {changesNote.trim() &&<p className="text-xs text-gray-600 italic mb-3">&ldquo;{changesNote.trim()}&rdquo;</p>}
              <div className="flex gap-2">
                <button
                  disabled={changesSaving}
                  onClick={sendRequestChanges}
                  className="bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-orange-700 disabled:opacity-50 transition-colors"
                >
                  {changesSaving ? "Sending…" : "Send request"}
                </button>
                <button
                  onClick={() => setChangesConfirm(false)}
                  className="bg-white text-gray-700 border border-gray-200 text-sm px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  ← Back
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* WhatsApp VERIFY ME banner */}
      {!isArchived && c.pending_wa_verification && !c.grs_verified && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl px-5 py-4 mb-5">
          <p className="text-sm font-semibold text-amber-900 mb-1">
            WhatsApp verification media received
          </p>
          <p className="text-xs text-amber-800 mb-3">
            This case owner sent media via the VERIFY ME command. Review the files below, then click <strong>GRS Verify</strong> to verify the case.
          </p>
          {c.wa_verify_media && c.wa_verify_media.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {c.wa_verify_media.map((m) => (
                <a
                  key={m.id}
                  href={m.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs font-medium text-amber-900 bg-amber-100 border border-amber-300 rounded-lg px-3 py-1.5 hover:bg-amber-200 transition-colors"
                >
                  {m.type === "video" ? "Video" : "Photo"}{" "}
                  <span className="text-amber-600">
                    {new Date(m.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                  <span className="text-amber-500 ml-0.5">&#8599;</span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* GRS verify form */}
      {!isArchived && showGrsForm && !c.grs_verified && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl px-5 py-4 mb-5">
          <h3 className="text-sm font-semibold text-blue-900 mb-1">GRS Evidence Verification</h3>
          <p className="text-xs text-blue-700 mb-3">
            Use this when no adult voucher is available. Review the athlete&apos;s Talent Passport,
            Arena videos, and registration date, then document your verification below.
          </p>
          <textarea
            value={grsNote}
            onChange={(e) => setGrsNote(e.target.value)}
            rows={3}
            placeholder="Describe the evidence reviewed (e.g. TP scores, Arena clips, registration date, voice call details)…"
            className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 mb-3 bg-white"
          />
          <label className="flex items-center gap-2 text-xs text-blue-800 mb-4 cursor-pointer">
            <input
              type="checkbox"
              checked={grsViaCall}
              onChange={(e) => setGrsViaCall(e.target.checked)}
              className="rounded"
            />
            Verified by call or voice note
          </label>
          <div className="flex gap-2">
            <button
              disabled={grsSaving || grsNote.trim().length < 10}
              onClick={async () => {
                setGrsSaving(true);
                try {
                  const res = await fetch(`${base}/admin/sponsorships/${c.id}/grs-verify`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ note: grsNote.trim(), verified_via_call: grsViaCall }),
                  });
                  const j = await res.json();
                  if (!res.ok) throw new Error(j.message ?? "Failed");
                  setCaseData((prev) =>
                    prev
                      ? { ...prev, grs_verified: true, grs_verified_note: grsNote.trim(), grs_verified_via_call: grsViaCall, status: "in_review" }
                      : prev
                  );
                  setShowGrsForm(false);
                  setActionMsg("Case GRS-verified and moved to in_review.");
                } catch (err: unknown) {
                  setActionError((err as Error).message ?? "Could not GRS-verify.");
                } finally {
                  setGrsSaving(false);
                }
              }}
              className="bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-xl hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              {grsSaving ? "Saving…" : "Confirm GRS Verification"}
            </button>
            <button
              onClick={() => { setShowGrsForm(false); setGrsNote(""); setGrsViaCall(false); }}
              className="bg-white text-gray-700 border border-gray-200 text-sm px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* GRS verification detail — read mode */}
      {c.grs_verified && c.grs_verified_note && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-800 mb-5">
          <span className="font-semibold block mb-0.5">
            GRS Verification note{c.grs_verified_via_call ? " · verified by call" : ""}
          </span>
          {c.grs_verified_note}
        </div>
      )}

      {/* Rejection reason — read mode */}
      {c.rejection_reason && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800 mb-5">
          <span className="font-semibold block mb-0.5">Rejection reason</span>
          {c.rejection_reason}
        </div>
      )}

      {/* Team letter review — shown for team/school/academy cases */}
      {(c.has_letter || c.admin_letter_status || c.coach_declaration) && (
        <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Club / School Letter
            </h2>
            {c.admin_letter_status ? (
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                c.admin_letter_status === "approved" ? "bg-green-100 text-green-800" :
                c.admin_letter_status === "rejected" ? "bg-red-100 text-red-700" :
                                                        "bg-amber-100 text-amber-800"
              }`}>
                {c.admin_letter_status === "approved" ? "✓ Letter approved" :
                 c.admin_letter_status === "rejected" ? "✗ Letter rejected" :
                                                         "Letter pending review"}
              </span>
            ) : (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-500">
                No letter uploaded yet
              </span>
            )}
          </div>

          {c.coach_declaration && (
            <p className="text-xs text-gray-500 mb-3">
              ✓ Coach declared they have authority to create this team case.
            </p>
          )}

          {letterMsg && (
            <div className={`text-xs rounded-lg px-3 py-2 mb-3 font-medium ${
              letterMsg.startsWith("✅") ? "bg-green-50 border border-green-200 text-green-800" :
              letterMsg.startsWith("❌") ? "bg-red-50 border border-red-200 text-red-700" :
                                           "bg-amber-50 border border-amber-200 text-amber-800"
            }`}>
              {letterMsg}
            </div>
          )}

          <div className="flex gap-2 flex-wrap">
            {c.has_letter && (
              <button
                onClick={fetchLetterUrl}
                disabled={letterViewLoading}
                className="text-sm font-semibold text-[#1a5c2a] border border-[#1a5c2a] px-4 py-2 rounded-xl hover:bg-[#1a5c2a]/5 disabled:opacity-60 transition-colors"
              >
                {letterViewLoading ? "Loading…" : "View Letter ↗"}
              </button>
            )}
            {c.has_letter && c.admin_letter_status !== "approved" && !showLetterApproveConfirm && !showLetterRejectConfirm && (
              <button
                onClick={() => setShowLetterApproveConfirm(true)}
                disabled={letterWorking}
                className="text-sm font-semibold text-white bg-green-600 px-4 py-2 rounded-xl hover:bg-green-700 disabled:opacity-60 transition-colors"
              >
                Approve
              </button>
            )}
            {c.has_letter && c.admin_letter_status !== "rejected" && !showLetterApproveConfirm && !showLetterRejectConfirm && (
              <button
                onClick={() => setShowLetterRejectConfirm(true)}
                disabled={letterWorking}
                className="text-sm font-semibold text-red-700 border border-red-200 bg-red-50 px-4 py-2 rounded-xl hover:bg-red-100 disabled:opacity-60 transition-colors"
              >
                Reject
              </button>
            )}
          </div>

          {/* Approve confirm modal */}
          {showLetterApproveConfirm && (
            <div className="mt-4 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
              <p className="text-sm text-green-900 font-semibold mb-1">Approve this letter?</p>
              <p className="text-xs text-green-800 mb-3">
                This clears the letter gate and allows the case to proceed to publish. The coach will be notified.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => reviewLetter("approved")}
                  disabled={letterWorking}
                  className="text-sm font-semibold text-white bg-green-600 px-4 py-2 rounded-xl hover:bg-green-700 disabled:opacity-60 transition-colors"
                >
                  {letterWorking ? "Approving…" : "Yes, approve"}
                </button>
                <button
                  onClick={() => setShowLetterApproveConfirm(false)}
                  className="text-sm text-gray-700 border border-gray-200 bg-white px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Reject confirm modal */}
          {showLetterRejectConfirm && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <p className="text-sm text-red-900 font-semibold mb-1">Reject this letter?</p>
              <p className="text-xs text-red-800 mb-2">
                Provide a reason so the coach knows what to fix before re-uploading.
              </p>
              <textarea
                value={letterRejectNote}
                onChange={(e) => setLetterRejectNote(e.target.value)}
                rows={3}
                placeholder="Reason for rejection (required)…"
                className="w-full border border-red-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 mb-3 bg-white"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => reviewLetter("rejected", letterRejectNote)}
                  disabled={letterWorking || letterRejectNote.trim().length < 5}
                  className="text-sm font-semibold text-white bg-red-700 px-4 py-2 rounded-xl hover:bg-red-800 disabled:opacity-50 transition-colors"
                >
                  {letterWorking ? "Rejecting…" : "Confirm rejection"}
                </button>
                <button
                  onClick={() => { setShowLetterRejectConfirm(false); setLetterRejectNote(""); }}
                  className="text-sm text-gray-700 border border-gray-200 bg-white px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── THUTO/Amara Report Panel ───────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            {report?.writer === "amara" ? "Amara" : "THUTO"} Assessment Report
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            {report && (
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                report.status === "approved" ? "bg-green-100 text-green-800" :
                report.status === "flagged"  ? "bg-red-100 text-red-700" :
                                               "bg-gray-100 text-gray-600"
              }`}>
                {report.status}{report.version != null ? ` · v${report.version}` : ""}
              </span>
            )}
            <button
              onClick={generateReport}
              disabled={reportWorking}
              className="text-xs font-semibold text-white bg-[#1a5c2a] px-3 py-1.5 rounded-lg hover:bg-[#145222] disabled:opacity-60"
            >
              {reportWorking ? "Working…" : report ? "Re-generate" : "Generate"}
            </button>
            {report && report.status !== "approved" && (
              <button
                onClick={approveReport}
                disabled={reportWorking}
                className="text-xs font-semibold text-white bg-green-600 px-3 py-1.5 rounded-lg hover:bg-green-700 disabled:opacity-60"
              >
                Approve
              </button>
            )}
          </div>
        </div>

        {reportMsg && (
          <div className={`text-xs rounded-lg px-3 py-2 mb-3 font-medium ${
            reportMsg.toLowerCase().includes("fail") || reportMsg.toLowerCase().includes("error")
              ? "bg-red-50 border border-red-200 text-red-700"
              : "bg-green-50 border border-green-200 text-green-800"
          }`}>
            {reportMsg}
          </div>
        )}

        {!report && (
          <p className="text-sm text-gray-400 italic">No report generated yet. Click Generate to create one.</p>
        )}

        {report && (
          <>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="text-xs text-gray-400">
                {report.generated_at
                  ? `Generated ${new Date(report.generated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                  : "Generation time unknown"}
              </div>
              {report.level_band && (
                <span className="flex-shrink-0 text-xs font-semibold bg-[#1a5c2a]/10 text-[#1a5c2a] px-2 py-0.5 rounded-full capitalize">
                  {report.level_band}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-700 leading-relaxed mb-3">{report.public_summary}</p>

            {report.status === "flagged" && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-3">
                <div className="text-xs font-semibold text-red-700 mb-1">Flagged by owner</div>
                {report.flag_note && <p className="text-xs text-red-600">{report.flag_note}</p>}
                <div className="mt-2 space-y-1">
                  <input
                    type="text"
                    placeholder="Resolve note (optional)"
                    value={resolveNote}
                    onChange={(e) => setResolveNote(e.target.value)}
                    className="w-full text-xs border border-red-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-red-300"
                  />
                  <button
                    onClick={resolveFlagReport}
                    disabled={reportWorking}
                    className="w-full text-xs font-semibold text-white bg-red-600 py-1.5 rounded-lg hover:bg-red-700 disabled:opacity-60"
                  >
                    {reportWorking ? "Resolving…" : "Resolve flag & re-approve"}
                  </button>
                </div>
              </div>
            )}

            {report.private_detail && (
              <div>
                <button
                  onClick={() => setShowPrivateDetail((v) => !v)}
                  className="text-xs text-[#1a5c2a] hover:underline"
                >
                  {showPrivateDetail ? "Hide private detail ↑" : "View private detail ↓"}
                </button>
                {showPrivateDetail && (
                  <pre className="mt-2 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(report.private_detail, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Meta cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {c.target_cents != null && (
          <div className="bg-green-50 border border-green-100 rounded-xl px-3 py-2.5">
            <div className="text-xs text-green-600 font-semibold uppercase tracking-wide mb-0.5">Seeking</div>
            <div className="text-sm font-bold text-green-800">
              USD {(c.target_cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </div>
          </div>
        )}
        {c.deadline_at && (
          <div className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5">
            <div className="text-xs text-gray-500 font-semibold uppercase tracking-wide mb-0.5">Deadline</div>
            <div className="text-sm font-bold text-gray-800">{dateShort(c.deadline_at)}</div>
          </div>
        )}
        {c.vouched_by && (
          <div className="bg-purple-50 border border-purple-100 rounded-xl px-3 py-2.5">
            <div className="text-xs text-purple-600 font-semibold uppercase tracking-wide mb-0.5">Vouched by</div>
            <div className="text-sm font-bold text-purple-800">{c.vouched_by}</div>
          </div>
        )}
        <div className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5">
          <div className="text-xs text-gray-500 font-semibold uppercase tracking-wide mb-0.5">Submitted by</div>
          <div className="text-sm font-bold text-gray-800 truncate">{c.owner_name ?? "—"}</div>
          {c.owner_email && (
            <div className="text-xs text-gray-400 truncate">{c.owner_email}</div>
          )}
        </div>
      </div>

      {/* Individual minor player safeguarding notice */}
      {c.is_minor && c.beneficiary_type !== "team" && c.beneficiary_type !== "school" && c.beneficiary_type !== "academy" && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 mb-5 flex gap-2">
          <span className="text-base">⚠️</span>
          <div>
            <strong>Minor beneficiary.</strong> Guardian consent required before going live.
            {c.guardian_name && <span> Guardian: <strong>{c.guardian_name}</strong>.</span>}
          </div>
        </div>
      )}

      {/* Guardian consent status — minor cases only (null means adult, show nothing) */}
      {c.guardian_consent_status != null && (
        <div className="mb-5">
          {c.guardian_consent_status === "wa_reply_pending_call" && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl px-5 py-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-base">📞</span>
                <strong className="text-amber-900 text-sm">Guardian replied YES on WhatsApp. Phone the guardian to confirm.</strong>
              </div>
              <p className="text-xs text-amber-800 mb-3">
                The WhatsApp reply alone does not satisfy the minors gate. An admin must call the guardian and confirm below.
              </p>
              <textarea
                value={guardianConsentNote}
                onChange={(e) => setGuardianConsentNote(e.target.value)}
                placeholder="Who you spoke to and when (at least 10 characters)"
                rows={2}
                className="w-full border border-amber-300 rounded-lg px-3 py-2 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none mb-2"
              />
              {guardianConsentErr && (
                <p className="text-xs text-red-700 mb-2">{guardianConsentErr}</p>
              )}
              <button
                onClick={confirmGuardianConsent}
                disabled={guardianConsentNote.length < 10 || guardianConsentWorking}
                className="text-sm font-semibold text-white bg-[#1a5c2a] px-4 py-2 rounded-xl hover:bg-[#145022] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {guardianConsentWorking ? "Saving…" : "Confirm guardian by phone"}
              </button>
            </div>
          )}
          {c.guardian_consent_status === "met" && (
            <div className="flex items-center gap-2 text-sm text-green-800 bg-green-50 border border-green-200 rounded-xl px-4 py-2.5">
              <span>✅</span>
              <span>Guardian consent: confirmed</span>
            </div>
          )}
          {c.guardian_consent_status === "missing" && (
            <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5">
              <span>○</span>
              <span>Guardian consent: not yet received</span>
            </div>
          )}
        </div>
      )}

      {/* Team/school/academy: child safeguarding — no-child verification panel */}
      {(c.beneficiary_type === "team" || c.beneficiary_type === "school" || c.beneficiary_type === "academy") && (
        <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Child Safeguarding — Public Content Check
            </h2>
            {c.team_no_child_verified_at ? (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-green-100 text-green-800">
                ✓ Verified {dateShort(c.team_no_child_verified_at)}
              </span>
            ) : (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Not yet verified
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mb-3">
            Before this case can be published, an admin must confirm that{" "}
            <strong>nothing publicly visible shows an identifiable child</strong> — cover photo,
            story, story short, and gallery items (consent_ok=true). An approved club/school
            letter also satisfies this gate. <strong>This tick resets automatically if the cover,
            story, story short, title, or any media item changes.</strong>{" "}
            Case-update feed posts are reviewed separately in the social-posts queue — this tick
            does not cover them.
            {c.admin_letter_status === "approved" && (
              <span className="text-green-700 font-medium"> An approved club letter is on file — either satisfies the gate.</span>
            )}
          </p>

          {!c.team_no_child_verified_at && !showNoChildPanel && (
            <button
              onClick={() => setShowNoChildPanel(true)}
              className="text-sm font-semibold text-white bg-[#1a5c2a] px-4 py-2 rounded-xl hover:bg-[#145022] transition-colors"
            >
              Review &amp; verify →
            </button>
          )}

          {noChildMsg && (
            <div className={`text-xs rounded-lg px-3 py-2 mt-3 font-medium ${
              noChildMsg.startsWith("✅") ? "bg-green-50 border border-green-200 text-green-800"
                                          : "bg-red-50 border border-red-200 text-red-700"
            }`}>
              {noChildMsg}
            </div>
          )}

          {showNoChildPanel && (
            <div className="mt-4 border border-gray-200 rounded-xl overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                <p className="text-xs font-semibold text-gray-700">What is publicly visible on this case:</p>
              </div>

              {/* Cover image */}
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-xs text-gray-500 mb-2 font-medium">Cover image</p>
                {c.cover_image_url ? (
                  <img
                    src={c.cover_image_url}
                    alt="Cover"
                    className="max-h-48 rounded-lg object-cover border border-gray-200"
                  />
                ) : (
                  <p className="text-xs text-gray-400 italic">No cover image set.</p>
                )}
              </div>

              {/* Story */}
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-xs text-gray-500 mb-1 font-medium">Story short</p>
                <p className="text-sm text-gray-700 italic mb-3">{c.story_short ?? "—"}</p>
                <p className="text-xs text-gray-500 mb-1 font-medium">Full story (first 400 chars)</p>
                <p className="text-sm text-gray-700 whitespace-pre-line">
                  {c.story ? c.story.slice(0, 400) + (c.story.length > 400 ? "…" : "") : "—"}
                </p>
              </div>

              {/* Gallery (consent_ok = true items) */}
              {c.media && c.media.length > 0 ? (
                <div className="px-4 py-3 border-b border-gray-100">
                  <p className="text-xs text-gray-500 mb-2 font-medium">
                    Public gallery items — {c.media.length} item{c.media.length !== 1 ? "s" : ""} (consent_ok=true)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {c.media.map((item) => (
                      <div key={item.id} className="relative">
                        {item.type === "photo" ? (
                          <img
                            src={item.thumbnail_url ?? item.url}
                            alt={item.caption ?? "Photo"}
                            className="w-20 h-20 object-cover rounded-lg border border-gray-200"
                          />
                        ) : (
                          <div className="w-20 h-20 bg-gray-100 rounded-lg border border-gray-200 flex flex-col items-center justify-center text-xs text-gray-500 text-center px-1 gap-1">
                            <span>{item.type === "video" ? "🎥" : "📎"}</span>
                            <span className="truncate w-full text-center">{item.caption ?? item.source}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="px-4 py-3 border-b border-gray-100 text-xs text-gray-400 italic">
                  No public gallery items (consent_ok=true).
                </div>
              )}

              {/* Confirm */}
              <div className="px-4 py-3 bg-amber-50">
                <p className="text-sm font-semibold text-amber-900 mb-1">
                  Confirm: nothing shown above identifies an individual child.
                </p>
                <p className="text-xs text-amber-800 mb-3">
                  By confirming you certify that the cover, story, and all gallery items above show no
                  identifiable child. This tick resets automatically if any of this content changes.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={handleTeamNoChildVerify}
                    disabled={noChildWorking}
                    className="text-sm font-semibold text-white bg-[#1a5c2a] px-4 py-2 rounded-xl hover:bg-[#145022] disabled:opacity-60 transition-colors"
                  >
                    {noChildWorking ? "Saving…" : "Confirm — no identifiable child"}
                  </button>
                  <button
                    onClick={() => setShowNoChildPanel(false)}
                    className="text-sm text-gray-700 border border-gray-200 bg-white px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Summary */}
      {c.story_short && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-sm text-blue-800 italic mb-5">
          &ldquo;{c.story_short}&rdquo;
        </div>
      )}

      {/* Full story */}
      <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Full Story</h2>
        {c.story ? (
          <p className="text-sm text-gray-700 whitespace-pre-line leading-relaxed">{c.story}</p>
        ) : (
          <p className="text-sm text-gray-400 italic">No story provided.</p>
        )}
      </div>

      {/* Story answers — guided Q&A */}
      {c.story_answers && (c.story_answers.who || c.story_answers.current) && (
        <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
            Story Answers (Guided)
          </h2>
          <dl className="space-y-3 text-sm">
            {c.story_answers.who && (
              <div>
                <dt className="text-xs font-medium text-gray-500 mb-0.5">Who are you?</dt>
                <dd className="text-gray-800">{c.story_answers.who}</dd>
              </div>
            )}
            {c.story_answers.current && (
              <div>
                <dt className="text-xs font-medium text-gray-500 mb-0.5">What are you using now?</dt>
                <dd className="text-gray-800">{c.story_answers.current}</dd>
              </div>
            )}
            {c.story_answers.impact && (
              <div>
                <dt className="text-xs font-medium text-gray-500 mb-0.5">What will this help you do?</dt>
                <dd className="text-gray-800">{c.story_answers.impact}</dd>
              </div>
            )}
            {c.story_answers.upcoming && (
              <div>
                <dt className="text-xs font-medium text-gray-500 mb-0.5">Anything coming up?</dt>
                <dd className="text-gray-800">{c.story_answers.upcoming}</dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {/* Suggested payee */}
      {c.suggested_payee && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-700 mb-5">
          <span className="font-semibold text-gray-500 text-xs uppercase tracking-wide block mb-1">Suggested payee / support</span>
          {PAYEE_LABELS[c.suggested_payee!] ?? c.suggested_payee}
        </div>
      )}

      {/* Payee details */}
      {payee ? (
        <div className="border border-gray-200 rounded-xl p-4 mb-5 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <span className="font-semibold text-sm text-gray-800">Payee Details</span>
            {payee.verified_by_admin ? (
              <span className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">✓ Verified</span>
            ) : (
              <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">Pending verification</span>
            )}
          </div>
          {payee.method === "send_money_directly" && (() => {
            const expectedHolder = c?.beneficiary_type === "team"
              ? `Coach / academy account (owner: ${c?.owner_name ?? "—"})`
              : c?.is_minor
                ? `Guardian account — NOT the child (guardian: ${c?.guardian_name ?? "—"})`
                : `Player's own account (${c?.beneficiary_name ?? c?.owner_name ?? "—"})`;
            return (
              <div className="mb-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs">
                <span className="font-semibold text-amber-800">Expected account holder:</span>
                <span className="text-amber-700 ml-1">{expectedHolder}</span>
              </div>
            );
          })()}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <dt className="text-gray-500">Method</dt><dd className="text-gray-900 font-medium">{payee.method}</dd>
            {payee.provider && <><dt className="text-gray-500">Provider</dt><dd className="text-gray-900 font-semibold">{payee.provider}</dd></>}
            {payee.account_name && <><dt className="text-gray-500">Account name</dt><dd className="text-gray-900 font-semibold">{payee.account_name}</dd></>}
            {payee.account_number && <><dt className="text-gray-500">Account number</dt><dd className="text-gray-900 font-mono">{payee.account_number}</dd></>}
            {payee.name && <><dt className="text-gray-500">Name</dt><dd className="text-gray-900">{payee.name}</dd></>}
            {payee.town && <><dt className="text-gray-500">Town</dt><dd className="text-gray-900">{payee.town}</dd></>}
            {payee.contact_name && <><dt className="text-gray-500">Contact</dt><dd className="text-gray-900">{payee.contact_name}</dd></>}
            {payee.contact_phone && <><dt className="text-gray-500">Phone</dt><dd className="text-gray-900">{payee.contact_phone}</dd></>}
            {payee.payment_method && <><dt className="text-gray-500">Payment</dt><dd className="text-gray-900">{payee.payment_method}</dd></>}
            {payee.payment_instructions && (
              <>
                <dt className="text-gray-500 col-span-2">Instructions</dt>
                <dd className="text-gray-900 col-span-2 bg-gray-50 rounded px-2 py-1 font-mono text-xs">{payee.payment_instructions}</dd>
              </>
            )}
          </dl>
          {payee.account_screenshot_url && (
            <a href={payee.account_screenshot_url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#1a5c2a] underline mt-1">
              View account name screenshot
            </a>
          )}
          {payee.quote_file_url && (
            <a href={payee.quote_file_url} target="_blank" rel="noopener noreferrer"
              className="inline-block text-xs text-[#1a5c2a] underline mt-1">View quote / invoice</a>
          )}
          {!payee.verified_by_admin && (
            <div className="pt-2">
              <button onClick={verifyPayee} disabled={payeeVerifying}
                className="text-xs font-semibold text-white bg-[#1a5c2a] hover:bg-[#145222] disabled:opacity-50 rounded-lg px-4 py-1.5 transition-colors">
                {payeeVerifying ? "Verifying…" : "Verify payee details"}
              </button>
              {payeeMsg && <p className="text-xs text-gray-500 mt-1">{payeeMsg}</p>}
            </div>
          )}
          {payee.verified_by_admin && payeeMsg && (
            <p className="text-xs text-green-600 mt-1">{payeeMsg}</p>
          )}
        </div>
      ) : (
        c.suggested_payee && (
          <div className="border border-dashed border-gray-200 rounded-xl px-4 py-3 text-xs text-gray-400 mb-5">
            Payee details not yet submitted by owner.
          </div>
        )
      )}

      {/* ── CONTRIBUTIONS PANEL ──────────────────────────────────────────── */}
      {(c.status === "live" || c.status === "building") && (
        <div className="bg-white border border-gray-200 rounded-2xl px-5 py-4 mb-5">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Contributions
            </h2>
            {c.support_paused && (
              <span className="text-xs font-semibold bg-orange-100 text-orange-800 border border-orange-200 px-2 py-0.5 rounded-full">
                Support paused
              </span>
            )}
          </div>

          {contribsError && (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
              {contribsError}
            </div>
          )}

          {contribsLoading ? (
            <p className="text-xs text-gray-400">Loading…</p>
          ) : contribs.length === 0 ? (
            <p className="text-xs text-gray-400 italic">No contributions yet.</p>
          ) : (
            <div className="space-y-3">
              {contribs.map((row) => {
                const isPending  = !row.verified_at && !row.rejected_at;
                const isVerified = !!row.verified_at;
                const isRejected = !!row.rejected_at;
                const name = row.supporter_name ? row.supporter_name.split(" ")[0] : "—";
                const amount = row.value_cents ? `$${(row.value_cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "—";
                const payeeBadge = row.payee_confirmed === true
                  ? <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">Payee YES</span>
                  : row.payee_confirmed === false
                  ? <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">Payee NO</span>
                  : <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">Waiting</span>;
                return (
                  <div key={row.id} className={`rounded-xl border px-4 py-3 ${
                    isVerified ? "border-green-200 bg-green-50" :
                    isRejected ? "border-red-100 bg-red-50" :
                                 "border-gray-200 bg-white"
                  }`}>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mb-2">
                      <span className="font-semibold text-gray-900">{name}</span>
                      <span className="text-gray-700 font-medium">{amount}</span>
                      {row.type !== "direct_support" && (
                        <span className="text-xs bg-blue-50 text-blue-700 border border-blue-100 px-1.5 py-0.5 rounded-full capitalize">{row.type.replace(/_/g, " ")}</span>
                      )}
                      {row.supporter_phone && <span className="text-gray-600 font-mono">{row.supporter_phone}</span>}
                      {row.reward_title && <span className="text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded-full">{row.reward_title}</span>}
                      {row.ecash_reference && <span className="text-gray-500 font-mono">Ref: {row.ecash_reference}</span>}
                      {payeeBadge}
                      {isVerified && <span className="text-green-700 font-semibold">✓ Verified</span>}
                      {isRejected && <span className="text-red-700 font-semibold">✗ Rejected</span>}
                      <span className="text-gray-400">{new Date(row.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                    </div>
                    {isRejected && row.rejection_note && (
                      <p className="text-xs text-red-600 italic mb-2">{row.rejection_note}</p>
                    )}
                    {row.supporter_message && (
                      <p className="text-xs text-gray-600 italic mb-2">&ldquo;{row.supporter_message}&rdquo;</p>
                    )}
                    {row.supporter_message_held && !row.supporter_message && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mb-2">
                        ⚠️ Minor case — message held for review. Verify contribution to release to owner.
                      </p>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      {row.screenshot_url?.startsWith("private:") && (
                        <button
                          onClick={() => viewScreenshot(row.id)}
                          disabled={screenshotWorking === row.id}
                          className="text-xs font-medium text-[#1a5c2a] border border-[#1a5c2a] rounded-lg px-2.5 py-1 hover:bg-[#1a5c2a]/5 disabled:opacity-60 transition-colors"
                        >
                          {screenshotWorking === row.id ? "Loading…" : "Screenshot ↗"}
                        </button>
                      )}
                      {isPending && contribAction?.id !== row.id && (
                        <>
                          <button
                            onClick={() => setContribAction({ type: "verify", id: row.id })}
                            className="text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-lg px-3 py-1 transition-colors"
                          >
                            Verify
                          </button>
                          <button
                            onClick={() => { setContribAction({ type: "reject", id: row.id }); setContribRejectNote(""); }}
                            className="text-xs font-semibold text-red-700 border border-red-200 bg-red-50 hover:bg-red-100 rounded-lg px-3 py-1 transition-colors"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {contribAction?.id === row.id && contribAction.type === "verify" && (
                        <div className="flex gap-2 items-center">
                          <span className="text-xs text-gray-600">Confirm verify?</span>
                          <button onClick={() => verifyContrib(row.id)} disabled={contribWorking}
                            className="text-xs font-semibold text-white bg-green-600 rounded-lg px-3 py-1 disabled:opacity-60">
                            {contribWorking ? "…" : "Yes, verify"}
                          </button>
                          <button onClick={() => setContribAction(null)} className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                        </div>
                      )}
                      {contribAction?.id === row.id && contribAction.type === "reject" && (
                        <div className="w-full mt-1 space-y-2">
                          <textarea
                            value={contribRejectNote}
                            onChange={(e) => setContribRejectNote(e.target.value)}
                            rows={2}
                            maxLength={1000}
                            placeholder="Reason for rejection (required, min 5 chars)…"
                            className="w-full border border-red-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-red-300 bg-white"
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => rejectContrib(row.id, contribRejectNote)}
                              disabled={contribWorking || contribRejectNote.trim().length < 5}
                              className="text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg px-3 py-1.5 disabled:opacity-50 transition-colors"
                            >
                              {contribWorking ? "Rejecting…" : "Confirm rejection"}
                            </button>
                            <button onClick={() => { setContribAction(null); setContribRejectNote(""); }}
                              className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── CONFIRM MODAL (Clear proof pause) ───────────────────────────── */}
      {confirmClearPause && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-2">Clear proof pause?</h2>
            <p className="text-sm text-gray-600 mb-6">
              This will re-enable direct support submissions for <strong>&ldquo;{c.title}&rdquo;</strong>.
              Only do this after confirming with the payee that receipt is acknowledged.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmClearPause(false)}
                className="px-4 py-2 rounded-lg text-sm border border-gray-300 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={clearProofPause}
                disabled={clearPauseWorking}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-60 transition-colors"
              >
                {clearPauseWorking ? "Clearing…" : "Yes, clear pause"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CONFIRM MODAL (Move to review) ───────────────────────────────── */}
      {confirmMoveToReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-2">Move to review?</h2>
            <p className="text-sm text-gray-600 mb-6">
              Move <strong>&ldquo;{c.title}&rdquo;</strong> to review on behalf of the owner?
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmMoveToReview(false)}
                className="px-4 py-2 rounded-lg text-sm border border-gray-300 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={async () => { setConfirmMoveToReview(false); await updateStatus("in_review"); }}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 transition-colors"
              >
                Move to review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CONFIRM MODAL (Close / Re-open) ──────────────────────────────── */}
      {confirmStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-2">
              {confirmStatus === "closed" ? "Close case?" : "Re-open for review?"}
            </h2>
            <p className="text-sm text-gray-600 mb-6">
              {confirmStatus === "closed"
                ? <>Close <strong>&ldquo;{c.title}&rdquo;</strong>? This will notify the owner.</>
                : <>Move <strong>&ldquo;{c.title}&rdquo;</strong> back to the in-review queue?</>}
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmStatus(null)}
                className="px-4 py-2 rounded-lg text-sm border border-gray-300 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const s = confirmStatus;
                  setConfirmStatus(null);
                  await updateStatus(s);
                }}
                className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors ${
                  confirmStatus === "closed" ? "bg-gray-700 hover:bg-gray-800" : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {confirmStatus === "closed" ? "Close" : "Re-open"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
