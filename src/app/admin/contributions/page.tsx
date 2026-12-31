"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, ExternalLink, Loader2 } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

type Filter = "pending" | "verified" | "all";

function fmt(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

const TYPE_LABELS: Record<string, string> = {
  in_kind:          "In-kind donation",
  paid_to_supplier: "Paid to supplier",
  cash_to_payee:    "Cash to payee",
  agreement:        "Agreement payment",
};

const TYPE_COLORS: Record<string, string> = {
  in_kind:          "bg-purple-50 text-purple-700",
  paid_to_supplier: "bg-blue-50 text-blue-700",
  cash_to_payee:    "bg-green-50 text-green-700",
  agreement:        "bg-[#1a5c2a]/10 text-[#1a5c2a]",
};

interface ContribRow {
  id: string;
  case_id: string;
  case_title: string;
  case_status: string;
  type: string;
  description: string;
  value_cents: number;
  source_name: string | null;
  is_anonymous: boolean;
  evidence_url: string | null;
  need_item_id: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
  reporter_role: string | null;
  owner_name: string | null;
  owner_email: string | null;
  verified_by_admin: string | null;
  verified_at: string | null;
  created_at: string;
  // direct_support fields
  supporter_name: string | null;
  supporter_phone: string | null;
  supporter_message: string | null;
  payee_confirmed: boolean | null;
  ecash_reference: string | null;
  screenshot_url: string | null;
  reward_title: string | null;
}

interface PageMeta {
  data: ContribRow[];
  current_page: number;
  last_page: number;
  total: number;
}

export default function AdminContributionsPage() {
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const token       = useAuthStore((s) => s.token);

  const [filter,    setFilter]    = useState<Filter>("pending");
  const [page,      setPage]      = useState(1);
  const [pageMeta,  setPageMeta]  = useState<PageMeta | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState<string | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated || !token) return;
    setLoading(true);
    setError(null);
    fetch(`${BASE}/admin/contributions?status=${filter}&page=${page}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => setPageMeta(j))
      .catch(() => setError("Could not load contributions."))
      .finally(() => setLoading(false));
  }, [hasHydrated, token, filter, page]);

  // Reset to page 1 when filter changes
  const changeFilter = (f: Filter) => { setFilter(f); setPage(1); };

  const verify = async (id: string) => {
    if (!token) return;
    setVerifying(id);
    try {
      const res = await fetch(`${BASE}/admin/contributions/${id}/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      if (res.ok) {
        const j = await res.json();
        setPageMeta((prev) =>
          prev
            ? {
                ...prev,
                total: filter === "pending" ? prev.total - 1 : prev.total,
                data: filter === "pending"
                  ? prev.data.filter((r) => r.id !== id)
                  : prev.data.map((r) =>
                      r.id === id
                        ? { ...r, verified_at: j.data?.verified_at ?? new Date().toISOString(), verified_by_admin: j.data?.verified_by_admin ?? "admin" }
                        : r
                    ),
              }
            : prev
        );
      }
    } catch { /* silent */ }
    finally { setVerifying(null); }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Link href="/admin" className="text-xs text-gray-500 hover:underline">← Admin</Link>
        <h1 className="text-xl font-bold text-gray-900 mt-1">Contributions</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          All sponsor payments and in-kind support reported across cases. Verify to make them public.
        </p>
      </div>

      {/* Accountability note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800 mb-5">
        GRS does not handle money. Only verify after reviewing evidence (receipt, screenshot, or confirmation from the case owner).
        Verified contributions appear publicly on the case page and in the sponsor&apos;s dashboard.
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-5 flex-wrap">
        {(["pending", "verified", "all"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => changeFilter(f)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
              filter === f
                ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
            }`}
          >
            {f === "pending"  ? "Pending verification" :
             f === "verified" ? "Verified" : "All"}
            {pageMeta && filter === f ? ` (${pageMeta.total})` : ""}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-gray-500 py-8">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && !error && pageMeta?.data.length === 0 && (
        <p className="text-sm text-gray-500 italic">
          {filter === "pending" ? "No contributions pending verification." : "No contributions found."}
        </p>
      )}

      {!loading && !error && pageMeta && pageMeta.data.length > 0 && (
        <div className="space-y-3">
          {pageMeta.data.map((row) => (
            <div
              key={row.id}
              className={`bg-white rounded-2xl border p-5 ${
                row.verified_at ? "border-gray-200" : "border-amber-200"
              }`}
            >
              {/* Row header */}
              <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${TYPE_COLORS[row.type] ?? "bg-gray-100 text-gray-600"}`}>
                      {TYPE_LABELS[row.type] ?? row.type}
                    </span>
                    <span className="text-sm font-bold text-[#1a5c2a]">{fmt(row.value_cents)}</span>
                    {row.verified_at ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-green-700">
                        <CheckCircle2 size={12} /> Verified
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-medium text-amber-600">
                        <XCircle size={12} /> Pending
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-800">{row.description}</p>
                </div>

                {!row.verified_at && (
                  <button
                    onClick={() => verify(row.id)}
                    disabled={verifying === row.id}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white bg-[#1a5c2a] hover:bg-[#145222] disabled:opacity-50 rounded-xl px-4 py-2 transition-colors shrink-0"
                  >
                    {verifying === row.id ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                    Verify
                  </button>
                )}
              </div>

              {/* Detail grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-gray-600 mb-3">
                <div>
                  <span className="font-medium text-gray-500">Case: </span>
                  <Link href={`/admin/sponsorships/${row.case_id}`} className="text-[#1a5c2a] hover:underline font-medium">
                    {row.case_title}
                  </Link>
                  <span className="ml-1.5 text-gray-400 capitalize">({row.case_status?.replace(/_/g, " ")})</span>
                </div>

                <div>
                  <span className="font-medium text-gray-500">Player / owner: </span>
                  <span className="text-gray-900">{row.owner_name ?? row.owner_email ?? "—"}</span>
                </div>

                <div>
                  <span className="font-medium text-gray-500">Reported by: </span>
                  <span className="text-gray-900">
                    {row.is_anonymous ? "(anonymous)" : (row.source_name ?? row.reporter_name ?? "—")}
                  </span>
                  {row.reporter_role && (
                    <span className="ml-1 text-gray-400 capitalize">({row.reporter_role})</span>
                  )}
                </div>

                <div>
                  <span className="font-medium text-gray-500">Submitted: </span>
                  <span className="text-gray-900">
                    {new Date(row.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </div>

                {row.verified_at && (
                  <div>
                    <span className="font-medium text-gray-500">Verified on: </span>
                    <span className="text-green-700 font-medium">
                      {new Date(row.verified_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </div>
                )}
              </div>

              {/* Direct support details */}
              {row.type === "direct_support" && (
                <div className="mb-3 rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-xs space-y-1">
                  {row.supporter_name && (
                    <div><span className="font-medium text-gray-500">Supporter: </span><span className="text-gray-900">{row.supporter_name}</span></div>
                  )}
                  {row.supporter_phone && (
                    <div><span className="font-medium text-gray-500">Phone: </span><span className="text-gray-900 font-mono">{row.supporter_phone}</span></div>
                  )}
                  {row.ecash_reference && (
                    <div><span className="font-medium text-gray-500">Ref: </span><span className="text-gray-900 font-mono">{row.ecash_reference}</span></div>
                  )}
                  {row.supporter_message && (
                    <div><span className="font-medium text-gray-500">Message: </span><span className="text-gray-900 italic">&ldquo;{row.supporter_message}&rdquo;</span></div>
                  )}
                  {row.reward_title && (
                    <div><span className="font-medium text-gray-500">Reward: </span><span className="text-purple-700">{row.reward_title}</span></div>
                  )}
                  <div>
                    <span className="font-medium text-gray-500">Payee: </span>
                    {row.payee_confirmed === true  && <span className="text-green-700 font-medium">Confirmed ✓</span>}
                    {row.payee_confirmed === false && <span className="text-red-600 font-medium">Disputed ✗</span>}
                    {row.payee_confirmed === null  && <span className="text-gray-400">Waiting</span>}
                  </div>
                </div>
              )}

              {/* Evidence link */}
              {row.evidence_url && (
                <a
                  href={row.evidence_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1a5c2a] hover:underline border border-[#1a5c2a]/30 rounded-lg px-3 py-1.5"
                >
                  <ExternalLink size={12} /> View evidence (receipt / screenshot)
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pageMeta && pageMeta.last_page > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Prev
          </button>
          <span className="px-3 py-1.5 text-xs text-gray-500">{page} / {pageMeta.last_page}</span>
          <button
            onClick={() => setPage((p) => Math.min(pageMeta.last_page, p + 1))}
            disabled={page === pageMeta.last_page}
            className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
