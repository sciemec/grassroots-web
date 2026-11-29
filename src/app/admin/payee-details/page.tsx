"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, ExternalLink, FileText } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

type Filter = "all" | "pending" | "verified";

interface PayeeRow {
  id: string;
  case_id: string;
  case_title: string;
  case_status: string;
  beneficiary_type: string | null;
  owner_name: string | null;
  owner_email: string | null;
  method: string;
  provider: string | null;
  account_name: string | null;
  account_number: string | null;
  account_screenshot_url: string | null;
  name: string | null;
  town: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  payment_method: string | null;
  payment_instructions: string | null;
  quote_file_url: string | null;
  verified_by_admin: boolean;
  verified_at: string | null;
  created_at: string;
}

const METHOD_LABELS: Record<string, string> = {
  send_money_directly: "Send money directly",
  pay_supplier:        "Pay supplier",
  items_direct:        "Items direct",
  pay_institution:     "Pay institution",
};

const CASE_STATUS_COLORS: Record<string, string> = {
  draft:         "bg-gray-100 text-gray-600",
  pending_vouch: "bg-amber-100 text-amber-700",
  in_review:     "bg-blue-50 text-blue-700",
  live:          "bg-green-100 text-green-700",
  paused:        "bg-yellow-100 text-yellow-700",
  closed:        "bg-gray-200 text-gray-500",
  rejected:      "bg-red-100 text-red-600",
};

export default function AdminPayeeDetailsPage() {
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [rows,     setRows]     = useState<PayeeRow[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [filter,   setFilter]   = useState<Filter>("pending");
  const [verifying, setVerifying] = useState<string | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated || !token) return;
    setLoading(true);
    fetch(`${BASE}/admin/payee-details`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => setRows(j.data ?? []))
      .catch(() => setError("Could not load payee details."))
      .finally(() => setLoading(false));
  }, [hasHydrated, token]);

  const verify = async (caseId: string) => {
    if (!token) return;
    setVerifying(caseId);
    setVerifyErr(null);
    try {
      const res = await fetch(`${BASE}/admin/sponsorships/${caseId}/payee-details/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      if (!res.ok) throw new Error(await res.text());
      const j = await res.json();
      setRows((prev) =>
        prev.map((r) =>
          r.case_id === caseId
            ? { ...r, verified_by_admin: j.data?.verified_by_admin ?? true, verified_at: j.data?.verified_at ?? new Date().toISOString() }
            : r
        )
      );
    } catch {
      setVerifyErr("Could not verify — try again.");
    } finally {
      setVerifying(null);
    }
  };

  const displayed = rows.filter((r) => {
    if (filter === "pending")  return !r.verified_by_admin;
    if (filter === "verified") return r.verified_by_admin;
    return true;
  });

  const pendingCount  = rows.filter((r) => !r.verified_by_admin).length;
  const verifiedCount = rows.filter((r) => r.verified_by_admin).length;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Link href="/admin" className="text-xs text-gray-500 hover:underline">← Admin</Link>
        <h1 className="text-xl font-bold text-gray-900 mt-1">Payee Details Verification</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Review and verify payee details submitted by case owners. Verifying unblocks the{" "}
          <span className="font-medium text-gray-700">payee_verified</span> eligibility gate.
        </p>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-5">
        {(["pending", "verified", "all"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
              filter === f
                ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
            }`}
          >
            {f === "pending"  ? `Pending (${pendingCount})`  :
             f === "verified" ? `Verified (${verifiedCount})` : `All (${rows.length})`}
          </button>
        ))}
      </div>

      {verifyErr && (
        <div className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {verifyErr}
        </div>
      )}

      {loading && <p className="text-sm text-gray-500">Loading…</p>}
      {error   && <p className="text-sm text-red-600">{error}</p>}

      {!loading && !error && displayed.length === 0 && (
        <p className="text-sm text-gray-500 italic">
          {filter === "pending" ? "No pending verifications." : "No records."}
        </p>
      )}

      {!loading && displayed.length > 0 && (
        <div className="space-y-4">
          {displayed.map((row) => (
            <div
              key={row.id}
              className={`bg-white rounded-2xl border p-5 ${
                row.verified_by_admin ? "border-green-200" : "border-amber-200"
              }`}
            >
              {/* Row header */}
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-gray-900 truncate">{row.case_title}</p>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${CASE_STATUS_COLORS[row.case_status] ?? "bg-gray-100 text-gray-600"}`}>
                      {row.case_status.replace(/_/g, " ")}
                    </span>
                    {row.beneficiary_type && row.beneficiary_type !== "player" && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 capitalize">
                        {row.beneficiary_type}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {row.owner_name ?? row.owner_email ?? "Unknown owner"} ·{" "}
                    Submitted {new Date(row.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {row.verified_by_admin ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-2.5 py-1 rounded-full">
                      <CheckCircle2 size={12} /> Verified
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                      <XCircle size={12} /> Pending
                    </span>
                  )}
                  <Link
                    href={`/admin/sponsorships/${row.case_id}`}
                    className="text-xs text-[#1a5c2a] hover:underline font-medium"
                  >
                    View case →
                  </Link>
                </div>
              </div>

              {/* Payee details grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs mb-4">
                <Detail label="Method" value={METHOD_LABELS[row.method] ?? row.method} />

                {/* send_money_directly fields */}
                {row.provider      && <Detail label="Provider"       value={row.provider} />}
                {row.account_name  && <Detail label="Account name"   value={row.account_name} />}
                {row.account_number && <Detail label="Account / phone" value={row.account_number} />}

                {/* pay_supplier / legacy fields */}
                {row.name          && <Detail label="Supplier name"  value={row.name} />}
                {row.town          && <Detail label="Town"           value={row.town} />}
                {row.contact_name  && <Detail label="Contact name"   value={row.contact_name} />}
                {row.contact_phone && <Detail label="Contact phone"  value={row.contact_phone} />}
                {row.payment_method && <Detail label="Payment method" value={row.payment_method} />}
              </div>

              {row.payment_instructions && (
                <div className="mb-3">
                  <p className="text-xs font-medium text-gray-500 mb-0.5">Payment instructions</p>
                  <p className="text-xs text-gray-700 whitespace-pre-wrap">{row.payment_instructions}</p>
                </div>
              )}

              {/* File links */}
              <div className="flex flex-wrap gap-3 mb-4">
                {row.quote_file_url && (
                  <a
                    href={row.quote_file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1a5c2a] hover:underline border border-[#1a5c2a]/30 rounded-lg px-3 py-1.5"
                  >
                    <FileText size={12} /> View quote / invoice
                  </a>
                )}
                {row.account_screenshot_url && (
                  <a
                    href={row.account_screenshot_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline border border-blue-200 rounded-lg px-3 py-1.5"
                  >
                    <ExternalLink size={12} /> Account screenshot
                  </a>
                )}
              </div>

              {/* Verify action */}
              {!row.verified_by_admin && (
                <button
                  onClick={() => verify(row.case_id)}
                  disabled={verifying === row.case_id}
                  className="w-full sm:w-auto bg-[#1a5c2a] text-white text-xs font-semibold px-5 py-2 rounded-xl hover:bg-[#145222] disabled:opacity-50 transition-colors"
                >
                  {verifying === row.case_id ? "Verifying…" : "Mark as verified"}
                </button>
              )}

              {row.verified_by_admin && row.verified_at && (
                <p className="text-xs text-green-700 font-medium">
                  Verified on {new Date(row.verified_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="font-medium text-gray-500">{label}: </span>
      <span className="text-gray-900">{value}</span>
    </div>
  );
}
