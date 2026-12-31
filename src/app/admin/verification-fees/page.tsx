"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";

interface FeeRow {
  id: string;
  case_id: string;
  case_title: string;
  public_code: string | null;
  owner_id: string;
  owner_name: string;
  amount: number;
  currency: string;
  status: string;
  payment_reference: string | null;
  owner_reference: string | null;
  note: string | null;
  marked_at: string | null;
  created_at: string;
}

interface Totals {
  total_rows: number;
  paid_count: number;
  waived_count: number;
  due_count: number;
  collected_usd: number;
}

interface PagedResponse {
  data: FeeRow[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  next_page_url: string | null;
  prev_page_url: string | null;
  totals: Totals;
}

function dateShort(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const STATUS_COLORS: Record<string, string> = {
  paid:   "bg-green-100 text-green-800",
  waived: "bg-blue-100 text-blue-800",
  due:    "bg-amber-100 text-amber-800",
};

export default function AdminVerificationFeesPage() {
  const token = useAuthStore((s) => s.token);
  const base  = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

  const [rows,    setRows]    = useState<FeeRow[]>([]);
  const [totals,  setTotals]  = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [page,    setPage]    = useState(1);
  const [lastPage,setLastPage]= useState(1);
  const [status,  setStatus]  = useState("all");
  const [search,  setSearch]  = useState("");
  const [searchInput, setSearchInput] = useState("");

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (status && status !== "all") params.set("status", status);
    if (search) params.set("search", search);
    params.set("page", String(page));
    fetch(`${base}/admin/verification-fees?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then((j: PagedResponse) => {
        setRows(j.data ?? []);
        setTotals(j.totals ?? null);
        setLastPage(j.last_page ?? 1);
      })
      .catch((err: Error) => setError(err.message ?? "Could not load verification fees."))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, status, search, page]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const exportCsv = () => {
    if (!token) return;
    const url = `${base}/admin/verification-fees/export`;
    // Open with token via a temporary anchor — header auth not possible for window.open
    // so we fetch the blob and trigger download
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.ok ? r.blob() : Promise.reject())
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `verification-fees-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
      })
      .catch(() => alert("Could not download CSV."));
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Nav */}
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <Link href="/admin" className="text-sm text-[#1a5c2a] hover:underline">← Admin</Link>
        <span className="text-gray-300">/</span>
        <span className="text-sm font-semibold text-gray-700">Verification Fees</span>
        <button
          onClick={exportCsv}
          className="ml-auto text-xs font-semibold text-[#1a5c2a] border border-[#1a5c2a] rounded-lg px-3 py-1.5 hover:bg-[#1a5c2a]/5 transition-colors"
        >
          Export CSV ↓
        </button>
      </div>

      {/* Totals */}
      {totals && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: "Total rows",  value: totals.total_rows },
            { label: "Due",         value: totals.due_count,    color: "text-amber-700" },
            { label: "Paid",        value: totals.paid_count,   color: "text-green-700" },
            { label: "Collected",   value: `$${Number(totals.collected_usd).toFixed(2)}`, color: "text-[#1a5c2a]" },
          ].map((t) => (
            <div key={t.label} className="bg-white rounded-xl border border-gray-200 px-4 py-3 text-center">
              <p className={`text-xl font-bold ${t.color ?? "text-gray-900"}`}>{t.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5 items-center">
        <div className="flex gap-1.5">
          {["all", "due", "paid", "waived"].map((s) => (
            <button
              key={s}
              onClick={() => { setStatus(s); setPage(1); }}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors capitalize ${
                status === s
                  ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                  : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <form onSubmit={handleSearch} className="flex gap-2 ml-auto">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search case, reference…"
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 w-56"
          />
          <button type="submit" className="text-xs font-semibold text-[#1a5c2a] border border-[#1a5c2a] rounded-lg px-3 py-1.5 hover:bg-[#1a5c2a]/5 transition-colors">
            Search
          </button>
        </form>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-5">{error}</div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 bg-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 px-6 py-10 text-center text-sm text-gray-500">
          No verification fees found.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden mb-5">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left text-xs font-semibold text-gray-500 px-4 py-3">Case</th>
                <th className="text-left text-xs font-semibold text-gray-500 px-4 py-3">Owner</th>
                <th className="text-left text-xs font-semibold text-gray-500 px-4 py-3">Status</th>
                <th className="text-left text-xs font-semibold text-gray-500 px-4 py-3 hidden sm:table-cell">Reference</th>
                <th className="text-left text-xs font-semibold text-gray-500 px-4 py-3 hidden sm:table-cell">Date</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900 truncate max-w-[200px]">{row.case_title}</p>
                    {row.public_code && (
                      <p className="text-xs text-gray-400 font-mono">{row.public_code}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-700 text-xs">{row.owner_name}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${STATUS_COLORS[row.status] ?? "bg-gray-100 text-gray-700"}`}>
                      {row.status}
                    </span>
                    {row.owner_reference && row.status === "due" && (
                      <p className="text-xs text-gray-500 mt-0.5 font-mono truncate max-w-[120px]">{row.owner_reference}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500 font-mono hidden sm:table-cell">
                    {row.payment_reference ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-400 hidden sm:table-cell">
                    {dateShort(row.created_at)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/sponsorships/${row.case_id}`}
                      className="text-xs font-semibold text-[#1a5c2a] hover:underline"
                    >
                      View →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {lastPage > 1 && (
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="text-sm text-[#1a5c2a] disabled:text-gray-400 hover:underline disabled:no-underline"
          >
            ← Previous
          </button>
          <span className="text-xs text-gray-500">Page {page} of {lastPage}</span>
          <button
            onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
            disabled={page >= lastPage}
            className="text-sm text-[#1a5c2a] disabled:text-gray-400 hover:underline disabled:no-underline"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
