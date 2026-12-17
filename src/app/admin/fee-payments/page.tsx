"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { CheckCircle2, XCircle, Clock, AlertCircle } from "lucide-react";
import api from "@/lib/api";

interface Payment {
  id: string;
  user_id: string;
  player_name: string;
  player_email: string;
  grs_reference: string;
  ecocash_txn_id: string | null;
  status: "pending" | "confirmed" | "rejected";
  amount_usd: number;
  admin_note: string | null;
  confirmed_at: string | null;
  created_at: string;
}

interface Totals {
  total_rows: number;
  pending_count: number;
  confirmed_count: number;
  rejected_count: number;
  collected_usd: number;
}

interface ApiResponse {
  data: Payment[];
  totals: Totals;
  current_page: number;
  last_page: number;
}

const STATUS_FILTERS = ["all", "pending", "confirmed", "rejected"] as const;

const statusBadge: Record<string, string> = {
  pending:   "bg-amber-500/15 text-amber-700",
  confirmed: "bg-green-500/15 text-green-700",
  rejected:  "bg-red-500/15 text-red-700",
};

const StatusIcon = ({ status }: { status: string }) => {
  if (status === "confirmed") return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (status === "rejected")  return <XCircle className="h-3.5 w-3.5" />;
  return <Clock className="h-3.5 w-3.5" />;
};

export default function FeePaymentsPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [page, setPage] = useState(1);
  const [actionRow, setActionRow] = useState<{ id: string; action: "confirm" | "reject" } | null>(null);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");

  const { data, isLoading } = useQuery<ApiResponse>({
    queryKey: ["player-verif-payments", statusFilter, page],
    queryFn: async () => {
      const res = await api.get("/admin/player-verif-payments", {
        params: { status: statusFilter, page },
      });
      return res.data;
    },
  });

  const mutation = useMutation({
    mutationFn: async ({ id, action, note }: { id: string; action: "confirm" | "reject"; note: string }) => {
      await api.post(`/admin/player-verif-payments/${id}/${action}`, { note });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["player-verif-payments"] });
      setActionRow(null);
      setNote("");
      setActionError("");
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setActionError(msg ?? "Action failed. Please try again.");
    },
  });

  const totals = data?.totals;

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Fee Payments</h1>
        <p className="text-sm text-muted-foreground">Player identity verification fee — manual EcoCash</p>
      </div>

      {/* Stat summary */}
      {totals && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Pending",   value: totals.pending_count,   color: "text-amber-700",  bg: "bg-amber-500/10" },
            { label: "Confirmed", value: totals.confirmed_count, color: "text-green-700",  bg: "bg-green-500/10" },
            { label: "Rejected",  value: totals.rejected_count,  color: "text-red-700",    bg: "bg-red-500/10" },
            { label: "Collected", value: `$${Number(totals.collected_usd).toFixed(2)}`, color: "text-primary", bg: "bg-primary/5" },
          ].map(({ label, value, color, bg }) => (
            <div key={label} className={`rounded-xl border p-4 ${bg}`}>
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filter tabs */}
      <div className="mb-4 flex gap-2">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => { setStatusFilter(f); setPage(1); }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
              statusFilter === f
                ? "bg-primary text-primary-foreground"
                : "border hover:bg-muted"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : !data?.data.length ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center">
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No payments match this filter.</p>
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/30">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Player</th>
                <th className="px-4 py-3 font-medium">GRS Ref</th>
                <th className="px-4 py-3 font-medium">EcoCash Txn ID</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.data.map((row) => (
                <tr key={row.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium">{row.player_name}</p>
                    <p className="text-xs text-muted-foreground">{row.player_email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{row.grs_reference}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {row.ecocash_txn_id ?? <span className="text-muted-foreground italic">not submitted</span>}
                  </td>
                  <td className="px-4 py-3 font-semibold">${row.amount_usd}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleDateString("en-ZW", {
                      day: "numeric", month: "short", year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${statusBadge[row.status] ?? ""}`}>
                      <StatusIcon status={row.status} />
                      {row.status}
                    </span>
                    {row.admin_note && (
                      <p className="mt-0.5 text-xs text-muted-foreground truncate max-w-[180px]">{row.admin_note}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {row.status === "pending" && row.ecocash_txn_id && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setActionRow({ id: row.id, action: "confirm" }); setNote(""); setActionError(""); }}
                          className="rounded-lg bg-green-500/15 px-2 py-1 text-xs font-semibold text-green-700 hover:bg-green-500/30 transition-colors"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => { setActionRow({ id: row.id, action: "reject" }); setNote(""); setActionError(""); }}
                          className="rounded-lg bg-red-500/15 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-500/30 transition-colors"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                    {row.status === "pending" && !row.ecocash_txn_id && (
                      <span className="text-xs text-muted-foreground italic">awaiting txn ID</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          {data.last_page > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-xs text-muted-foreground">Page {data.current_page} of {data.last_page}</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(data.last_page, p + 1))}
                  disabled={page === data.last_page}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirm / Reject modal */}
      {actionRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-background p-6 shadow-xl">
            <h2 className="mb-4 text-base font-bold capitalize">
              {actionRow.action} payment
            </h2>

            {actionRow.action === "reject" && (
              <div className="mb-4">
                <label className="mb-1.5 block text-sm font-medium">
                  Reason (required)
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="e.g. Transaction ID not found in EcoCash system"
                  className="w-full rounded-xl border bg-muted/30 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            )}

            {actionRow.action === "confirm" && (
              <div className="mb-4">
                <label className="mb-1.5 block text-sm font-medium">
                  Admin note (optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Verified in EcoCash portal"
                  className="w-full rounded-xl border bg-muted/30 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            )}

            {actionError && (
              <p className="mb-3 text-sm text-destructive">{actionError}</p>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => { setActionRow(null); setNote(""); setActionError(""); }}
                className="flex-1 rounded-xl border py-2.5 text-sm font-semibold hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => mutation.mutate({ id: actionRow.id, action: actionRow.action, note })}
                disabled={mutation.isPending || (actionRow.action === "reject" && note.trim().length < 5)}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50 transition-colors ${
                  actionRow.action === "confirm"
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {mutation.isPending ? "Saving…" : actionRow.action === "confirm" ? "Confirm payment" : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
