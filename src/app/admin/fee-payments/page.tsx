"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { CheckCircle2, XCircle, Clock, AlertCircle, Gift, Image, ShieldCheck } from "lucide-react";
import api from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FeeRow {
  id: string;
  player_name: string;
  player_email: string;
  grs_reference: string;
  ecocash_txn_id: string | null;
  status: "pending" | "confirmed" | "rejected" | "waived";
  amount_usd: number;
  admin_note: string | null;
  confirmed_at: string | null;
  created_at: string;
}

interface FeeResponse {
  data: FeeRow[];
  totals: {
    total_rows: number;
    pending_count: number;
    confirmed_count: number;
    rejected_count: number;
    collected_usd: number;
  };
  current_page: number;
  last_page: number;
}

type TabKey    = "verification" | "poster" | "gift-card";
type ActionType = "confirm" | "waive" | "reject";

// ── Tab config ────────────────────────────────────────────────────────────────

interface TabConfig {
  label:    string;
  endpoint: string;
  queryKey: string;
  hasWaive: boolean;
}

const TABS: Record<TabKey, TabConfig> = {
  verification: {
    label:    "Verification",
    endpoint: "/admin/player-verif-payments",
    queryKey: "player-verif-payments",
    hasWaive: false,
  },
  poster: {
    label:    "Poster",
    endpoint: "/admin/poster-fees",
    queryKey: "poster-fees",
    hasWaive: true,
  },
  "gift-card": {
    label:    "Gift Card",
    endpoint: "/admin/gift-card-fees",
    queryKey: "gift-card-fees",
    hasWaive: true,
  },
};

// ── Shared UI ─────────────────────────────────────────────────────────────────

const statusBadge: Record<string, string> = {
  pending:   "bg-amber-500/15 text-amber-700",
  confirmed: "bg-green-500/15 text-green-700",
  rejected:  "bg-red-500/15 text-red-700",
  waived:    "bg-blue-500/15 text-blue-700",
};

const BASE_FILTERS  = ["all", "pending", "confirmed", "rejected"] as const;
const WAIVE_FILTERS = ["all", "pending", "confirmed", "rejected", "waived"] as const;

function StatusIcon({ status }: { status: string }) {
  if (status === "confirmed" || status === "waived") return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (status === "rejected")  return <XCircle className="h-3.5 w-3.5" />;
  return <Clock className="h-3.5 w-3.5" />;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FeePaymentsPage() {
  const qc = useQueryClient();

  const [activeTab,     setActiveTab]     = useState<TabKey>("verification");
  const [statusFilter,  setStatusFilter]  = useState<string>("pending");
  const [page,          setPage]          = useState(1);
  const [actionRow,     setActionRow]     = useState<{ id: string; action: ActionType } | null>(null);
  const [note,          setNote]          = useState("");
  const [actionError,   setActionError]   = useState("");
  const [editRow,       setEditRow]       = useState<{ id: string; txnId: string } | null>(null);
  const [editError,     setEditError]     = useState("");

  const tab = TABS[activeTab];

  const { data, isLoading } = useQuery<FeeResponse>({
    queryKey: [tab.queryKey, statusFilter, page],
    queryFn: async () => {
      const res = await api.get(tab.endpoint, { params: { status: statusFilter, page } });
      return res.data;
    },
  });

  const mutation = useMutation({
    mutationFn: async ({ id, action, note: n }: { id: string; action: ActionType; note: string }) => {
      await api.post(`${tab.endpoint}/${id}/${action}`, { note: n });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [tab.queryKey] });
      setActionRow(null);
      setNote("");
      setActionError("");
    },
    onError: (e: unknown) => {
      const data = (e as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data;
      const msg = data?.message ?? "Action failed. Please try again.";
      const fieldErrors = data?.errors ? Object.values(data.errors).flat().join(" ") : "";
      setActionError(fieldErrors ? `${msg} ${fieldErrors}` : msg);
    },
  });

  const editMutation = useMutation({
    mutationFn: async ({ id, txnId }: { id: string; txnId: string }) => {
      await api.patch(`${tab.endpoint}/${id}`, { ecocash_txn_id: txnId });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [tab.queryKey] });
      setEditRow(null);
      setEditError("");
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setEditError(msg ?? "Update failed.");
    },
  });

  const totals = data?.totals;

  const switchTab = (key: TabKey) => {
    setActiveTab(key);
    setStatusFilter("pending");
    setPage(1);
  };

  const isModalDisabled =
    mutation.isPending ||
    !actionRow ||
    (actionRow.action === "reject" && note.trim().length < 5) ||
    (actionRow.action === "waive"  && note.trim().length < 3);

  const filters = tab.hasWaive ? WAIVE_FILTERS : BASE_FILTERS;

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Fee Payments</h1>
        <p className="text-sm text-muted-foreground">Manual EcoCash payment review — Confirm, Waive, or Reject</p>
      </div>

      {/* Tab switcher */}
      <div className="mb-6 flex gap-0 border-b">
        {(Object.entries(TABS) as [TabKey, TabConfig][]).map(([key, cfg]) => {
          const Icon = key === "verification" ? ShieldCheck : key === "poster" ? Image : Gift;
          return (
            <button
              key={key}
              onClick={() => switchTab(key)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === key
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {cfg.label}
            </button>
          );
        })}
      </div>

      {/* Stat summary */}
      {totals && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Pending",   value: totals.pending_count,   color: "text-amber-700", bg: "bg-amber-500/10" },
            { label: "Confirmed", value: totals.confirmed_count, color: "text-green-700", bg: "bg-green-500/10" },
            { label: "Rejected",  value: totals.rejected_count,  color: "text-red-700",   bg: "bg-red-500/10" },
            { label: "Collected", value: `$${Number(totals.collected_usd).toFixed(2)}`, color: "text-primary", bg: "bg-primary/5" },
          ].map(({ label, value, color, bg }) => (
            <div key={label} className={`rounded-xl border p-4 ${bg}`}>
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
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
                <th className="px-4 py-3 font-medium">Date</th>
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
                    {editRow?.id === row.id ? (
                      <div className="space-y-1">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={editRow.txnId}
                            onChange={(e) => setEditRow({ ...editRow, txnId: e.target.value })}
                            className="w-44 rounded border bg-background px-2 py-0.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-primary/40"
                            placeholder="Approval Code"
                            autoFocus
                          />
                          <button
                            onClick={() => editMutation.mutate({ id: editRow.id, txnId: editRow.txnId })}
                            disabled={editMutation.isPending || editRow.txnId.trim().length < 6}
                            className="rounded bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground disabled:opacity-50 hover:bg-primary/90"
                          >
                            {editMutation.isPending ? "…" : "Save"}
                          </button>
                          <button
                            onClick={() => { setEditRow(null); setEditError(""); }}
                            className="rounded border px-2 py-0.5 text-xs hover:bg-muted"
                          >
                            ✕
                          </button>
                        </div>
                        {editError && <p className="text-xs text-destructive">{editError}</p>}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span>
                          {row.ecocash_txn_id ?? (
                            <span className="text-muted-foreground italic">not submitted</span>
                          )}
                        </span>
                        {row.status === "pending" && activeTab === "verification" && (
                          <button
                            onClick={() => { setEditRow({ id: row.id, txnId: row.ecocash_txn_id ?? "" }); setEditError(""); }}
                            className="text-xs text-primary hover:underline shrink-0"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    )}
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
                    {row.status === "pending" && (
                      <div className="flex flex-wrap gap-2">
                        {/* Confirm — only when player has submitted a txn ID */}
                        {row.ecocash_txn_id && (
                          <button
                            onClick={() => { setActionRow({ id: row.id, action: "confirm" }); setNote(""); setActionError(""); }}
                            className="rounded-lg bg-green-500/15 px-2 py-1 text-xs font-semibold text-green-700 hover:bg-green-500/30 transition-colors"
                          >
                            Confirm
                          </button>
                        )}
                        {/* Waive — available on poster and gift-card tabs; no txn ID required */}
                        {tab.hasWaive && (
                          <button
                            onClick={() => { setActionRow({ id: row.id, action: "waive" }); setNote(""); setActionError(""); }}
                            className="rounded-lg bg-blue-500/15 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-500/30 transition-colors"
                          >
                            Waive
                          </button>
                        )}
                        {/* Reject — always available */}
                        <button
                          onClick={() => { setActionRow({ id: row.id, action: "reject" }); setNote(""); setActionError(""); }}
                          className="rounded-lg bg-red-500/15 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-500/30 transition-colors"
                        >
                          Reject
                        </button>
                        {/* Verification-only: no actions until txn ID received */}
                        {!row.ecocash_txn_id && !tab.hasWaive && (
                          <span className="text-xs text-muted-foreground italic">awaiting txn ID</span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          {data.last_page > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Page {data.current_page} of {data.last_page}
              </p>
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

      {/* Action modal */}
      {actionRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-background p-6 shadow-xl">
            <h2 className="mb-4 text-base font-bold capitalize">
              {actionRow.action === "waive" ? "Waive fee" : `${actionRow.action} payment`}
            </h2>

            {/* Note field */}
            {actionRow.action === "confirm" ? (
              <div className="mb-4">
                <label className="mb-1.5 block text-sm font-medium">Admin note (optional)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Verified in EcoCash portal"
                  className="w-full rounded-xl border bg-muted/30 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            ) : (
              <div className="mb-4">
                <label className="mb-1.5 block text-sm font-medium">
                  {actionRow.action === "waive" ? "Waiver reason (required)" : "Rejection reason (required)"}
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder={
                    actionRow.action === "waive"
                      ? "e.g. Scholarship waiver — approved by admin"
                      : "e.g. Transaction ID not found in EcoCash system"
                  }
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
                disabled={isModalDisabled}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50 transition-colors ${
                  actionRow.action === "confirm"
                    ? "bg-green-600 hover:bg-green-700"
                    : actionRow.action === "waive"
                    ? "bg-blue-600 hover:bg-blue-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {mutation.isPending
                  ? "Saving…"
                  : actionRow.action === "confirm"
                  ? "Confirm payment"
                  : actionRow.action === "waive"
                  ? "Waive fee"
                  : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
