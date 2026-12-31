"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";

// ── Types ────────────────────────────────────────────────────────────────────

interface SponsorshipCase {
  id: string;
  title: string;
  sport: string;
  category: string;
  status: string;
  owner_name: string;
  province: string | null;
  age_group: string | null;
  vouched: boolean;
  introduction_count: number;
  flag_count?: number;
  created_at: string;
  submitted_at: string | null;
  hours_waiting: number | null;
  edited_after_submit_at: string | null;
  resubmitted_at: string | null;
  is_archived?: boolean;
  change_request_reasons?: string[] | null;
}

interface Agreement {
  id: string;
  status: "draft" | "confirmed";
  agreed_amount_cents: number | null;
  currency: string;
  payee_name: string | null;
  what_sponsor_provides: string | null;
  what_sponsor_receives: string | null;
  notes: string | null;
  updated_at: string;
  created_at: string;
  case_id: string;
  introduction_request_id: string;
  case_title: string;
  sponsor_name: string | null;
  sponsor_email: string;
  owner_name: string | null;
  owner_email: string;
}

interface CasesApiResponse {
  data: SponsorshipCase[];
  total?: number;
  last_page?: number;
  meta?: { current_page: number; last_page: number; total: number };
  counts?: CaseCounts;
}

interface AgreementsApiResponse {
  data: Agreement[];
  current_page: number;
  last_page: number;
  total: number;
}

type View = "cases" | "agreements" | "contributions";
type AgreementStatusFilter = "all" | "draft" | "confirmed";
type ContribStatusFilter = "pending" | "verified" | "rejected" | "all";
type ConfirmActionType = "approve" | "reject" | "close" | "delete" | "restore";

interface ConfirmAction {
  type: ConfirmActionType;
  caseId: string;
  title: string;
  ownerName: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const CASE_STATUSES = ["all", "in_review", "flagged", "pending_vouch", "changes_requested", "building", "live", "draft", "funded", "closed", "rejected", "archived"];

const CASE_STATUS_COLORS: Record<string, string> = {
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

interface CaseCounts {
  in_review: number;
  pending_vouch: number;
  building?: number;
  live: number;
  draft: number;
  funded: number;
  closed: number;
  rejected: number;
  changes_requested: number;
  archived: number;
  flagged: number;
  all: number;
}

const AGR_STATUS_STYLES: Record<string, { badge: string; dot: string }> = {
  draft:     { badge: "bg-amber-50 text-amber-700 border-amber-200",   dot: "bg-amber-400" },
  confirmed: { badge: "bg-emerald-50 text-emerald-800 border-emerald-200", dot: "bg-emerald-500" },
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function dateShort(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fmtAmount(cents: number, currency: string) {
  return `${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })} ${currency}`;
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminSponsorshipsPage() {
  const token = useAuthStore((s) => s.token);
  const base  = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

  const [view, setView] = useState<View>("cases");

  // ── Cases state ──────────────────────────────────────────────────────────
  const [cases, setCases]               = useState<SponsorshipCase[]>([]);
  const [casesLoading, setCasesLoading] = useState(true);
  const [caseStatusFilter, setCaseStatusFilter] = useState("in_review");
  const [casesPage, setCasesPage]       = useState(1);
  const [casesLastPage, setCasesLastPage] = useState(1);
  const [casesTotal, setCasesTotal]     = useState(0);
  const [casesError, setCasesError]     = useState<string | null>(null);
  const [counts, setCounts]             = useState<CaseCounts | null>(null);

  // ── Agreements state ──────────────────────────────────────────────────────
  const [agreements, setAgreements]           = useState<Agreement[]>([]);
  const [agrLoading, setAgrLoading]           = useState(false);
  const [agrLoaded, setAgrLoaded]             = useState(false);
  const [agrStatusFilter, setAgrStatusFilter] = useState<AgreementStatusFilter>("all");
  const [agrPage, setAgrPage]                 = useState(1);
  const [agrLastPage, setAgrLastPage]         = useState(1);
  const [agrTotal, setAgrTotal]               = useState(0);
  const [agrError, setAgrError]               = useState<string | null>(null);
  const [expandedId, setExpandedId]           = useState<string | null>(null);

  // ── Contributions state ───────────────────────────────────────────────────
  interface ContribRow {
    id: string;
    case_id: string;
    type: string;
    value_cents: number | null;
    supporter_name: string | null;
    supporter_phone: string | null;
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
    case_title: string;
    reporter_name: string;
  }
  const [contribs, setContribs]               = useState<ContribRow[]>([]);
  const [contribsLoading, setContribsLoading] = useState(false);
  const [contribsLoaded, setContribsLoaded]   = useState(false);
  const [contribsError, setContribsError]     = useState<string | null>(null);
  const [contribStatusFilter, setContribStatusFilter] = useState<ContribStatusFilter>("pending");
  const [contribPage, setContribPage]         = useState(1);
  const [contribLastPage, setContribLastPage] = useState(1);
  const [contribTotal, setContribTotal]       = useState(0);
  const [contribPendingCount, setContribPendingCount] = useState<number | null>(null);
  const [contribAction, setContribAction]     = useState<{ type: "verify" | "reject"; id: string } | null>(null);
  const [contribRejectNote, setContribRejectNote] = useState("");
  const [contribWorking, setContribWorking]   = useState(false);
  const [screenshotWorking, setScreenshotWorking] = useState<string | null>(null);

  // ── Confirm modal state ───────────────────────────────────────────────────
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [approveError,   setApproveError]   = useState<string | null>(null);
  const [approveWorking, setApproveWorking] = useState(false);
  const [casesFetchKey,  setCasesFetchKey]  = useState(0);

  // ── Cases fetch ───────────────────────────────────────────────────────────
  useEffect(() => { setCasesPage(1); }, [caseStatusFilter]);

  useEffect(() => {
    if (!token) return;
    setCasesLoading(true);
    setCasesError(null);
    const params = new URLSearchParams({ page: String(casesPage) });
    if (caseStatusFilter !== "all") params.set("status", caseStatusFilter);
    fetch(`${base}/admin/sponsorships?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<CasesApiResponse>; })
      .then((json) => {
        setCases(json.data ?? []);
        setCasesLastPage(json.last_page ?? json.meta?.last_page ?? 1);
        setCasesTotal(json.total ?? json.meta?.total ?? 0);
        if (json.counts) setCounts(json.counts);
      })
      .catch(() => setCasesError("Failed to load cases."))
      .finally(() => setCasesLoading(false));
  }, [caseStatusFilter, casesPage, casesFetchKey, token, base]);

  // ── Agreements fetch (lazy — first switch to Agreements tab) ─────────────
  useEffect(() => { setAgrPage(1); }, [agrStatusFilter]);

  useEffect(() => {
    if (view !== "agreements") return;
    if (!token) return;
    setAgrLoading(true);
    setAgrError(null);
    const params = new URLSearchParams({ page: String(agrPage) });
    if (agrStatusFilter !== "all") params.set("status", agrStatusFilter);
    fetch(`${base}/admin/agreements?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<AgreementsApiResponse>; })
      .then((json) => {
        setAgreements(json.data ?? []);
        setAgrLastPage(json.last_page ?? 1);
        setAgrTotal(json.total ?? 0);
        setAgrLoaded(true);
      })
      .catch(() => setAgrError("Failed to load agreements."))
      .finally(() => setAgrLoading(false));
  }, [view, agrStatusFilter, agrPage, token, base]);

  // ── Contributions fetch (lazy — first switch to Contributions tab) ───────
  useEffect(() => { setContribPage(1); }, [contribStatusFilter]);

  useEffect(() => {
    if (view !== "contributions") return;
    if (!token) return;
    setContribsLoading(true);
    setContribsError(null);
    const params = new URLSearchParams({ status: contribStatusFilter, page: String(contribPage) });
    fetch(`${base}/admin/contributions?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j) => {
        setContribs(j.data ?? []);
        setContribLastPage(j.last_page ?? 1);
        setContribTotal(j.total ?? 0);
        setContribsLoaded(true);
      })
      .catch(() => setContribsError("Failed to load contributions."))
      .finally(() => setContribsLoading(false));
  }, [view, contribStatusFilter, contribPage, token, base]);

  // Fetch pending count on mount for the badge
  useEffect(() => {
    if (!token || contribPendingCount !== null) return;
    fetch(`${base}/admin/contributions?status=pending&page=1`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j) setContribPendingCount(j.total ?? 0); })
      .catch(() => {});
  }, [token, contribPendingCount, base]);

  const verifyContrib = async (contribId: string) => {
    if (!token || contribWorking) return;
    setContribWorking(true);
    try {
      const r = await fetch(`${base}/admin/contributions/${contribId}/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setContribs((prev) => prev.map((c) => c.id === contribId ? { ...c, verified_at: new Date().toISOString() } : c));
        setContribAction(null);
        if (contribStatusFilter === "pending") setContribs((prev) => prev.filter((c) => c.id !== contribId));
        setContribPendingCount((n) => n !== null && n > 0 ? n - 1 : 0);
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
        if (contribStatusFilter === "pending") setContribs((prev) => prev.filter((c) => c.id !== contribId));
        else setContribs((prev) => prev.map((c) => c.id === contribId ? { ...c, rejected_at: new Date().toISOString(), rejection_note: note } : c));
        setContribAction(null);
        setContribRejectNote("");
        setContribPendingCount((n) => n !== null && n > 0 ? n - 1 : 0);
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

  // ── Case status update ────────────────────────────────────────────────────
  const updateCaseStatus = async (caseId: string, newStatus: string) => {
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed");
      setCases((prev) => prev.map((c) => c.id === caseId ? { ...c, status: newStatus } : c));
    } catch {
      setCasesError("Could not update status. Please try again.");
    }
  };

  // Approve → Live must go through the guarded publish() path so gate
  // checks (vouch, financial literacy, minor consent) are enforced.
  const approveCase = async (caseId: string) => {
    setApproveError(null);
    setApproveWorking(true);
    try {
      const res = await fetch(`${base}/sponsorships/${caseId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      const j = await res.json();
      if (!res.ok) {
        setApproveError(j.message ?? j.error ?? "Could not publish this case.");
        return; // keep modal open so error is visible
      }
      const newStatus: string =
        (j.data as { status?: string } | undefined)?.status ??
        (j as { status?: string }).status ??
        "live";
      setCases((prev) => prev.map((c) => c.id === caseId ? { ...c, status: newStatus } : c));
      setConfirmAction(null);
      setCasesFetchKey((k) => k + 1); // re-fetch list + counts
    } catch {
      setApproveError("Network error — could not reach the server.");
    } finally {
      setApproveWorking(false);
    }
  };

  // ── Archive (soft-delete) a draft ────────────────────────────────────────
  const archiveCase = async (caseId: string) => {
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { message?: string };
        setCasesError(j.message ?? "Could not archive this case.");
        return;
      }
      setCases((prev) => prev.filter((c) => c.id !== caseId));
    } catch {
      setCasesError("Network error — could not archive the case.");
    }
  };

  // ── Restore a soft-deleted draft ─────────────────────────────────────────
  const restoreCase = async (caseId: string) => {
    try {
      const res = await fetch(`${base}/admin/sponsorships/${caseId}/restore`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { message?: string };
        setCasesError(j.message ?? "Could not restore this case.");
        return;
      }
      setCases((prev) => prev.filter((c) => c.id !== caseId));
    } catch {
      setCasesError("Network error — could not restore the case.");
    }
  };

  // ── Execute confirmed action ──────────────────────────────────────────────
  const executeConfirm = async () => {
    if (!confirmAction) return;
    const { type, caseId } = confirmAction;
    if (type === "approve") {
      await approveCase(caseId); // approveCase owns the modal lifecycle
      return;
    }
    setConfirmAction(null);
    if (type === "reject")       await updateCaseStatus(caseId, "rejected");
    else if (type === "close")   await updateCaseStatus(caseId, "closed");
    else if (type === "delete")  await archiveCase(caseId);
    else if (type === "restore") await restoreCase(caseId);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sponsorships</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {view === "cases"
              ? `${casesTotal} case${casesTotal !== 1 ? "s" : ""} · ${caseStatusFilter.replace(/_/g, " ")}`
              : view === "agreements"
              ? `${agrTotal} agreement${agrTotal !== 1 ? "s" : ""}${agrStatusFilter !== "all" ? ` · ${agrStatusFilter}` : ""}`
              : `${contribTotal} contribution${contribTotal !== 1 ? "s" : ""} · ${contribStatusFilter}`}
          </p>
        </div>
        <Link
          href="/admin/introductions"
          className="text-sm font-medium text-[#1a5c2a] border border-[#1a5c2a] rounded-lg px-4 py-2 hover:bg-[#1a5c2a]/5 transition-colors"
        >
          Introductions →
        </Link>
      </div>

      {/* View tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl w-fit mb-6">
        {(["cases", "agreements", "contributions"] as View[]).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors capitalize ${
              view === v
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {v}
            {v === "agreements" && agrLoaded && agrTotal > 0 && (
              <span className="ml-1.5 text-xs bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full font-semibold">
                {agrTotal}
              </span>
            )}
            {v === "contributions" && contribPendingCount !== null && contribPendingCount > 0 && (
              <span className="ml-1.5 text-xs bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded-full font-semibold">
                {contribPendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── CASES VIEW ─────────────────────────────────────────────────────── */}
      {view === "cases" && (
        <>
          <div className="flex gap-2 flex-wrap mb-5">
            {CASE_STATUSES.map((s) => {
              const count = counts?.[s as keyof CaseCounts];
              return (
                <button
                  key={s}
                  onClick={() => setCaseStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
                    caseStatusFilter === s
                      ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                      : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"
                  }`}
                >
                  {s.replace(/_/g, " ")}
                  {count != null && count > 0 && (
                    <span className={`ml-1.5 rounded-full px-1.5 py-0.5 font-semibold ${
                      caseStatusFilter === s ? "bg-white/20 text-white" : "bg-gray-100 text-gray-700"
                    }`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {casesError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">{casesError}</div>
          )}

          {casesLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-16 bg-gray-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : cases.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <div className="text-4xl mb-3">📋</div>
              <p className="font-medium">No cases with status &ldquo;{caseStatusFilter.replace(/_/g, " ")}&rdquo;</p>
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-gray-700">Case</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-700 hidden md:table-cell">Sport</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-700 hidden sm:table-cell">Owner</th>
                      <th className="text-center px-4 py-3 font-semibold text-gray-700">Status</th>
                      <th className="text-center px-4 py-3 font-semibold text-gray-700">Intros</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {cases.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <Link href={`/admin/sponsorships/${c.id}`} className="font-medium text-gray-900 hover:text-[#1a5c2a] hover:underline line-clamp-1">
                              {c.title}
                            </Link>
                            {c.flag_count && c.flag_count > 0 ? (
                              <span className="text-xs bg-red-100 text-red-700 rounded px-1.5 py-0.5">
                                {c.flag_count} flag{c.flag_count > 1 ? "s" : ""}
                              </span>
                            ) : null}
                            {c.edited_after_submit_at && (
                              <span className="text-xs bg-orange-100 text-orange-700 rounded px-1.5 py-0.5" title="Owner edited after submitting">
                                ✎ edited
                              </span>
                            )}
                            {c.resubmitted_at && (
                              <span className="text-xs bg-green-100 text-green-700 rounded px-1.5 py-0.5" title="Owner resubmitted after changes">
                                ↑ updated
                              </span>
                            )}
                            {c.status === "changes_requested" && (
                              <span className="text-xs font-semibold bg-yellow-100 text-yellow-800 border border-yellow-300 rounded px-1.5 py-0.5">
                                ⚠ Changes pending
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-2">
                            <span>{dateShort(c.created_at)}</span>
                            {c.hours_waiting != null && (
                              <span className="text-amber-600 font-medium">{c.hours_waiting}h waiting</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell capitalize text-gray-600">{c.sport}</td>
                        <td className="px-4 py-3 hidden sm:table-cell text-gray-600">{c.owner_name}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${CASE_STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-700"}`}>
                            {c.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-gray-700 font-medium">{c.introduction_count}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center gap-2 justify-end">
                            {/* Restore button — archived cases only */}
                            {c.is_archived && (
                              <button
                                onClick={() => setConfirmAction({ type: "restore", caseId: c.id, title: c.title, ownerName: c.owner_name })}
                                className="text-xs bg-[#1a5c2a] text-white px-2.5 py-1 rounded-lg hover:bg-[#154a22] transition-colors"
                              >
                                Restore
                              </button>
                            )}
                            {/* Normal action buttons — non-archived only */}
                            {!c.is_archived && (c.status === "in_review" || c.status === "pending_vouch") && (
                              <>
                                <button
                                  onClick={() => { setApproveError(null); setConfirmAction({ type: "approve", caseId: c.id, title: c.title, ownerName: c.owner_name }); }}
                                  className="text-xs bg-green-600 text-white px-2.5 py-1 rounded-lg hover:bg-green-700 transition-colors"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => setConfirmAction({ type: "reject", caseId: c.id, title: c.title, ownerName: c.owner_name })}
                                  className="text-xs bg-red-100 text-red-700 px-2.5 py-1 rounded-lg hover:bg-red-200 transition-colors"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {!c.is_archived && c.status === "live" && (
                              <button
                                onClick={() => setConfirmAction({ type: "close", caseId: c.id, title: c.title, ownerName: c.owner_name })}
                                className="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded-lg hover:bg-gray-200 transition-colors"
                              >
                                Close
                              </button>
                            )}
                            {!c.is_archived && c.status === "draft" && (
                              <button
                                onClick={() => setConfirmAction({ type: "delete", caseId: c.id, title: c.title, ownerName: c.owner_name })}
                                className="text-xs bg-red-50 text-red-600 px-2.5 py-1 rounded-lg hover:bg-red-100 transition-colors"
                              >
                                Archive
                              </button>
                            )}
                            {!c.is_archived && c.status === "changes_requested" && (
                              <Link
                                href={`/admin/sponsorships/${c.id}`}
                                className="text-xs bg-yellow-100 text-yellow-800 border border-yellow-300 px-2.5 py-1 rounded-lg hover:bg-yellow-200 transition-colors"
                                title="Open detail page to Publish as Building"
                              >
                                → Building
                              </Link>
                            )}
                            {!c.is_archived && (
                              <Link href={`/admin/sponsorships/${c.id}`} className="text-xs text-[#1a5c2a] hover:underline">
                                View →
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {casesLastPage > 1 && (
                <div className="flex justify-center items-center gap-3 mt-6">
                  <button onClick={() => setCasesPage((p) => Math.max(1, p - 1))} disabled={casesPage === 1} className="px-4 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Previous</button>
                  <span className="text-sm text-gray-600">Page {casesPage} of {casesLastPage}</span>
                  <button onClick={() => setCasesPage((p) => Math.min(casesLastPage, p + 1))} disabled={casesPage === casesLastPage} className="px-4 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Next</button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── AGREEMENTS VIEW ────────────────────────────────────────────────── */}
      {view === "agreements" && (
        <>
          {/* Status filter */}
          <div className="flex gap-2 mb-5">
            {(["all", "draft", "confirmed"] as AgreementStatusFilter[]).map((s) => (
              <button
                key={s}
                onClick={() => setAgrStatusFilter(s)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
                  agrStatusFilter === s
                    ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                    : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {agrError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">{agrError}</div>
          )}

          {agrLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : agreements.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <div className="text-4xl mb-3">🤝</div>
              <p className="font-medium text-gray-500">
                No {agrStatusFilter !== "all" ? agrStatusFilter : ""} agreements yet
              </p>
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden divide-y divide-gray-100">
                {agreements.map((agr) => {
                  const style    = AGR_STATUS_STYLES[agr.status] ?? AGR_STATUS_STYLES.draft;
                  const expanded = expandedId === agr.id;
                  const hasDetail = agr.what_sponsor_provides || agr.what_sponsor_receives || agr.notes || agr.payee_name;

                  return (
                    <div key={agr.id}>
                      {/* Main row */}
                      <div className="flex items-start gap-3 px-4 py-3">
                        <div className="flex-1 min-w-0">
                          {/* Sponsor → Case */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-gray-900">
                              {agr.sponsor_name ?? agr.sponsor_email}
                            </span>
                            <span className="text-gray-400 text-xs hidden sm:inline">→</span>
                            <Link
                              href={`/sponsorships/${agr.case_id}`}
                              className="text-xs text-[#1a5c2a] hover:underline truncate hidden sm:inline"
                            >
                              {agr.case_title}
                            </Link>
                          </div>
                          {/* Meta row */}
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className="text-xs text-gray-400">{agr.sponsor_email}</span>
                            {agr.agreed_amount_cents != null && (
                              <span className="text-xs bg-blue-50 text-blue-700 border border-blue-100 rounded px-1.5 py-0.5 font-medium">
                                {fmtAmount(agr.agreed_amount_cents, agr.currency)}
                              </span>
                            )}
                            <span className="text-xs text-gray-300">·</span>
                            <span className="text-xs text-gray-400">Updated {dateShort(agr.updated_at)}</span>
                          </div>
                          {/* Case title on mobile */}
                          <Link
                            href={`/sponsorships/${agr.case_id}`}
                            className="text-xs text-[#1a5c2a] hover:underline mt-0.5 block sm:hidden truncate"
                          >
                            {agr.case_title}
                          </Link>
                        </div>

                        {/* Right: status + expand */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border capitalize ${style.badge}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                            {agr.status}
                          </span>
                          {hasDetail && (
                            <button
                              onClick={() => setExpandedId(expanded ? null : agr.id)}
                              className="text-xs text-gray-400 hover:text-gray-700 px-1 transition-colors"
                              title={expanded ? "Collapse" : "Show details"}
                            >
                              {expanded ? "▲" : "▼"}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded detail */}
                      {expanded && (
                        <div className="px-4 pb-4 space-y-3">
                          {agr.payee_name && (
                            <div className="text-xs text-gray-500">
                              <span className="font-semibold text-gray-700">Payee:</span> {agr.payee_name}
                            </div>
                          )}
                          {agr.what_sponsor_provides && (
                            <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
                              <div className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-1">Sponsor provides</div>
                              <p className="text-sm text-blue-900 whitespace-pre-line">{agr.what_sponsor_provides}</p>
                            </div>
                          )}
                          {agr.what_sponsor_receives && (
                            <div className="bg-purple-50 border border-purple-100 rounded-xl px-4 py-3">
                              <div className="text-xs font-semibold text-purple-700 uppercase tracking-wide mb-1">Sponsor receives</div>
                              <p className="text-sm text-purple-900 whitespace-pre-line">{agr.what_sponsor_receives}</p>
                            </div>
                          )}
                          {agr.notes && (
                            <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
                              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Notes</div>
                              <p className="text-sm text-gray-700 whitespace-pre-line">{agr.notes}</p>
                            </div>
                          )}
                          <div className="flex items-center gap-3 pt-1">
                            <Link
                              href={`/sponsorships/${agr.case_id}/introductions/${agr.introduction_request_id}/agreement`}
                              className="text-xs font-semibold text-[#1a5c2a] hover:underline"
                            >
                              View full agreement →
                            </Link>
                            <span className="text-xs text-gray-400">
                              Owner: {agr.owner_name ?? agr.owner_email}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {agrLastPage > 1 && (
                <div className="flex justify-center items-center gap-3 mt-6">
                  <button onClick={() => setAgrPage((p) => Math.max(1, p - 1))} disabled={agrPage === 1} className="px-4 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Previous</button>
                  <span className="text-sm text-gray-600">Page {agrPage} of {agrLastPage}</span>
                  <button onClick={() => setAgrPage((p) => Math.min(agrLastPage, p + 1))} disabled={agrPage === agrLastPage} className="px-4 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Next</button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── CONTRIBUTIONS VIEW ─────────────────────────────────────────────── */}
      {view === "contributions" && (
        <>
          <div className="flex gap-2 flex-wrap mb-5">
            {(["pending", "verified", "rejected", "all"] as ContribStatusFilter[]).map((s) => (
              <button
                key={s}
                onClick={() => setContribStatusFilter(s)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
                  contribStatusFilter === s
                    ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                    : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {contribsError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">{contribsError}</div>
          )}

          {contribsLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : contribs.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <p className="font-medium text-gray-500">No {contribStatusFilter !== "all" ? contribStatusFilter : ""} contributions</p>
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden divide-y divide-gray-100">
                {contribs.map((row) => {
                  const isPending  = !row.verified_at && !row.rejected_at;
                  const isVerified = !!row.verified_at;
                  const name   = row.supporter_name ? row.supporter_name.split(" ")[0] : (row.source_name ?? "—");
                  const amount = row.value_cents ? `$${(row.value_cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "—";
                  return (
                    <div key={row.id} className="px-4 py-3">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mb-1.5">
                        <span className="font-semibold text-gray-900">{name}</span>
                        <span className="text-gray-700 font-medium">{amount}</span>
                        {row.supporter_phone && <span className="text-gray-600 font-mono">{row.supporter_phone}</span>}
                        {row.reward_title && (
                          <span className="text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded-full">{row.reward_title}</span>
                        )}
                        {row.ecash_reference && (
                          <span className="text-gray-500 font-mono">Ref: {row.ecash_reference}</span>
                        )}
                        {row.payee_confirmed === true  && <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">Payee YES</span>}
                        {row.payee_confirmed === false && <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">Payee NO</span>}
                        {row.payee_confirmed === null  && <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">Waiting</span>}
                        {isVerified && <span className="text-green-700 font-semibold">✓ Verified</span>}
                        {row.rejected_at && <span className="text-red-700 font-semibold">✗ Rejected</span>}
                        <span className="text-gray-400">{new Date(row.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                      </div>
                      <div className="text-xs text-gray-400 mb-2">
                        <Link href={`/admin/sponsorships/${row.case_id}`} className="text-[#1a5c2a] hover:underline">{row.case_title}</Link>
                      </div>
                      {row.rejected_at && row.rejection_note && (
                        <p className="text-xs text-red-600 italic mb-2">{row.rejection_note}</p>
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

              {contribLastPage > 1 && (
                <div className="flex justify-center items-center gap-3 mt-6">
                  <button onClick={() => setContribPage((p) => Math.max(1, p - 1))} disabled={contribPage === 1} className="px-4 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Previous</button>
                  <span className="text-sm text-gray-600">Page {contribPage} of {contribLastPage}</span>
                  <button onClick={() => setContribPage((p) => Math.min(contribLastPage, p + 1))} disabled={contribPage === contribLastPage} className="px-4 py-1.5 rounded-lg border text-sm disabled:opacity-40 hover:bg-gray-50">Next</button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── CONFIRM MODAL ──────────────────────────────────────────────────── */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-2">
              {confirmAction.type === "approve" ? "Approve case?"   :
               confirmAction.type === "delete"  ? "Archive draft?"  :
               confirmAction.type === "restore" ? "Restore draft?"  :
               confirmAction.type === "reject"  ? "Reject case?"    : "Close case?"}
            </h2>
            <p className="text-sm text-gray-600 mb-4">
              {confirmAction.type === "approve" && (
                <>Approve <strong>&ldquo;{confirmAction.title}&rdquo;</strong> and publish it Live? This will run all gate checks.</>
              )}
              {confirmAction.type === "delete" && (
                <>Archive draft <strong>&ldquo;{confirmAction.title}&rdquo;</strong> by {confirmAction.ownerName}? It can be restored by GRS.</>
              )}
              {confirmAction.type === "restore" && (
                <>Restore draft <strong>&ldquo;{confirmAction.title}&rdquo;</strong> by {confirmAction.ownerName}? It will return to the draft queue.</>
              )}
              {confirmAction.type === "reject" && (
                <>Reject <strong>&ldquo;{confirmAction.title}&rdquo;</strong>? This will notify the owner.</>
              )}
              {confirmAction.type === "close" && (
                <>Close <strong>&ldquo;{confirmAction.title}&rdquo;</strong>? This will notify the owner.</>
              )}
            </p>
            {confirmAction.type === "approve" && approveError && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">
                <div className="font-semibold mb-0.5">Gate check failed</div>
                <div>{approveError}</div>
              </div>
            )}
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => { setConfirmAction(null); setApproveError(null); }}
                disabled={approveWorking}
                className="px-4 py-2 rounded-lg text-sm border border-gray-300 hover:bg-gray-50 transition-colors disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                onClick={executeConfirm}
                disabled={confirmAction.type === "approve" && approveWorking}
                className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
                  confirmAction.type === "approve" ? "bg-green-600 hover:bg-green-700"   :
                  confirmAction.type === "restore" ? "bg-[#1a5c2a] hover:bg-[#154a22]"  :
                  confirmAction.type === "close"   ? "bg-gray-700 hover:bg-gray-800"    :
                                                     "bg-red-600 hover:bg-red-700"
                }`}
              >
                {confirmAction.type === "approve" ? (approveWorking ? "Checking…" : "Approve → Live") :
                 confirmAction.type === "delete"  ? "Archive draft" :
                 confirmAction.type === "restore" ? "Restore"       :
                 confirmAction.type === "reject"  ? "Reject"        : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
