"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import {
  ArrowLeft, Clock, CheckCircle2, XCircle, MinusCircle, AlertCircle,
  FileText, ChevronDown, ChevronUp, Loader2, Briefcase, Trophy,
  RefreshCw, DollarSign, MapPin, Phone, CreditCard, Info,
} from "lucide-react";
import api from "@/lib/api";
import type { AxiosError } from "axios";

// ── Types ─────────────────────────────────────────────────────────────────────

type PayeeDetails = {
  method: string;
  provider?: string | null;
  account_name?: string | null;
  account_number?: string | null;
  name?: string | null;
  town?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  payment_method?: string | null;
  payment_instructions?: string | null;
};

type Agreement = {
  id: string;
  status: "draft" | "confirmed";
  agreed_amount_cents: number | null;
  currency: string;
  what_sponsor_provides: string | null;
  what_sponsor_receives: string | null;
  payee_snapshot: PayeeDetails | null;
  reward_id: string | null;
  recognition_tier_id: string | null;  // backward compat
  thank_you_delivered_at: string | null;
};

type DashboardIntro = {
  id: string;
  status: "pending" | "accepted" | "declined" | "withdrawn" | "expired";
  created_at: string;
  offer_cents: number | null;
  case: { id: string; title: string; sport: string | null; cover_url: string | null };
  agreement: Agreement | null;
  payee_details: PayeeDetails | null;
  reward: { title: string; amount_cents: number; description: string | null; duration: string | null } | null;
  tier: { title: string; min_value_cents: number; description: string | null } | null; // backward compat
};

type CaseUpdate = {
  id: string;
  body: string;
  kind: string;
  created_at: string;
  case_id: string;
  case_title: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_CFG = {
  pending:   { label: "Pending",   color: "#92400e", bg: "#fef3c7", icon: <Clock size={13} /> },
  accepted:  { label: "Accepted",  color: "#065f46", bg: "#d1fae5", icon: <CheckCircle2 size={13} /> },
  declined:  { label: "Declined",  color: "#7f1d1d", bg: "#fee2e2", icon: <XCircle size={13} /> },
  withdrawn: { label: "Withdrawn", color: "#374151", bg: "#f3f4f6", icon: <MinusCircle size={13} /> },
  expired:   { label: "Expired",   color: "#374151", bg: "#f3f4f6", icon: <AlertCircle size={13} /> },
} as const;

function fmt(cents: number | null, currency = "USD") {
  if (!cents) return null;
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function PayeeCard({ payee }: { payee: PayeeDetails }) {
  const METHOD_LABELS: Record<string, string> = {
    send_money_directly: "Direct transfer / mobile money",
    items_direct:        "Items delivered to a location",
    pay_supplier:        "Pay a supplier directly",
    pay_institution:     "Pay an institution",
  };

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5 text-sm">
      <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide">Payment details</p>
      <p className="text-xs text-amber-700 font-medium">{METHOD_LABELS[payee.method] ?? payee.method}</p>

      {payee.method === "send_money_directly" && (
        <div className="space-y-1.5">
          {payee.provider      && <Row icon={<CreditCard size={13} />} label="Provider"       value={payee.provider} />}
          {payee.account_name  && <Row icon={<Info size={13} />}       label="Account holder" value={payee.account_name} />}
          {payee.account_number && <Row icon={<CreditCard size={13} />} label="Account number" value={payee.account_number} />}
        </div>
      )}

      {(payee.method === "items_direct" || payee.method === "pay_institution") && (
        <div className="space-y-1.5">
          {payee.name          && <Row icon={<Briefcase size={13} />} label="Name"          value={payee.name} />}
          {payee.town          && <Row icon={<MapPin size={13} />}    label="Town"          value={payee.town} />}
          {payee.contact_name  && <Row icon={<Info size={13} />}      label="Contact"       value={payee.contact_name} />}
          {payee.contact_phone && <Row icon={<Phone size={13} />}     label="Phone"         value={payee.contact_phone} />}
        </div>
      )}

      {payee.method === "pay_supplier" && (
        <div className="space-y-1.5">
          {payee.name                && <Row icon={<Briefcase size={13} />} label="Supplier"       value={payee.name} />}
          {payee.town                && <Row icon={<MapPin size={13} />}    label="Town"            value={payee.town} />}
          {payee.payment_method      && <Row icon={<CreditCard size={13} />} label="Pay via"        value={payee.payment_method} />}
          {payee.payment_instructions && (
            <div className="text-xs text-gray-700 mt-1 bg-white rounded-lg px-3 py-2 border border-amber-200">
              {payee.payment_instructions}
            </div>
          )}
        </div>
      )}

      <div className="mt-2 rounded-lg bg-amber-100 border border-amber-200 px-3 py-2 text-xs text-amber-900">
        You send money directly to the recipient. GRS verifies cases but does not handle or guarantee funds.
      </div>
    </div>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2 text-xs text-gray-700">
      <span className="mt-0.5 text-gray-400 flex-shrink-0">{icon}</span>
      <span className="text-gray-500 w-24 flex-shrink-0">{label}</span>
      <span className="font-medium break-all">{value}</span>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

type Tab = "requests" | "accepted" | "thankyou" | "updates";

export default function SponsorDashboardPage() {
  const router      = useRouter();
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);

  const [tab,       setTab]      = useState<Tab>("requests");
  const [intros,    setIntros]   = useState<DashboardIntro[]>([]);
  const [updates,   setUpdates]  = useState<CaseUpdate[]>([]);
  const [loading,   setLoading]  = useState(true);
  const [error,     setError]    = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    loadDashboard();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, user]);

  const loadDashboard = async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.get<{ data: { introductions: DashboardIntro[]; case_updates: CaseUpdate[] } }>("/sponsor/dashboard");
      setIntros(res.data.data.introductions ?? []);
      setUpdates(res.data.data.case_updates ?? []);
    } catch {
      setError("Could not load your dashboard. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  if (!hasHydrated || !user) return null;

  const accepted   = intros.filter((i) => i.status === "accepted");
  const thankyou   = intros.filter((i) => i.reward || i.tier || i.agreement?.thank_you_delivered_at);
  const pending    = intros.filter((i) => !["withdrawn", "expired"].includes(i.status));

  const TABS: { key: Tab; label: string; count: number }[] = [
    { key: "requests",  label: "My Requests",  count: pending.length },
    { key: "accepted",  label: "Accepted",     count: accepted.length },
    { key: "thankyou",  label: "Thank-yous",   count: thankyou.length },
    { key: "updates",   label: "Updates",      count: updates.length },
  ];

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-4">
        <div className="mx-auto max-w-2xl flex items-center gap-3">
          <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-900">
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-gray-900">Sponsor Dashboard</h1>
            <p className="text-xs text-gray-500">Your introductions &amp; active cases</p>
          </div>
          <button
            onClick={loadDashboard}
            disabled={loading}
            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
          <Link
            href="/sponsorships"
            className="text-xs font-semibold text-white px-3 py-1.5 rounded-lg"
            style={{ backgroundColor: "#1a5c2a" }}
          >
            Browse Cases
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-200 sticky top-[65px] z-10">
        <div className="mx-auto max-w-2xl flex overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex-shrink-0 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                tab === t.key
                  ? "border-[#1a5c2a] text-[#1a5c2a]"
                  : "border-transparent text-gray-500 hover:text-gray-900"
              }`}
            >
              {t.label}
              {t.count > 0 && (
                <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full font-semibold ${
                  tab === t.key ? "bg-[#1a5c2a] text-white" : "bg-gray-100 text-gray-600"
                }`}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-4 py-6 space-y-4">
        {/* Loading */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => <div key={n} className="h-24 rounded-2xl bg-white animate-pulse" />)}
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* ── Requests tab ── */}
        {!loading && !error && tab === "requests" && (
          <>
            {intros.length === 0 ? (
              <EmptyState
                icon={<Briefcase size={36} className="text-gray-300" />}
                title="No introduction requests yet"
                sub="Browse sponsorship cases and ask to connect with an athlete."
                href="/sponsorships"
                cta="Browse Cases"
              />
            ) : (
              intros.map((intro) => (
                <RequestCard
                  key={intro.id}
                  intro={intro}
                  token={token!}
                  onWithdrawn={(id) =>
                    setIntros((prev) => prev.map((i) => i.id === id ? { ...i, status: "withdrawn" } : i))
                  }
                />
              ))
            )}
          </>
        )}

        {/* ── Accepted tab ── */}
        {!loading && !error && tab === "accepted" && (
          <>
            {accepted.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 size={36} className="text-gray-300" />}
                title="No accepted introductions yet"
                sub="When an athlete accepts your request, the agreement and payment details will appear here."
              />
            ) : (
              accepted.map((intro) => (
                <AcceptedCard
                  key={intro.id}
                  intro={intro}
                  token={token!}
                  onAgreementConfirmed={(id, agr) =>
                    setIntros((prev) =>
                      prev.map((i) => i.id === id ? { ...i, agreement: agr } : i)
                    )
                  }
                  onContributionRecorded={() => {}}
                />
              ))
            )}
          </>
        )}

        {/* ── Thank-yous tab ── */}
        {!loading && !error && tab === "thankyou" && (
          <>
            {thankyou.length === 0 ? (
              <EmptyState
                icon={<Trophy size={36} className="text-gray-300" />}
                title="No recognition yet"
                sub="Rewards and thank-you statuses from confirmed agreements will appear here."
              />
            ) : (
              thankyou.map((intro) => <ThankYouCard key={intro.id} intro={intro} />)
            )}
          </>
        )}

        {/* ── Updates tab ── */}
        {!loading && !error && tab === "updates" && (
          <>
            {updates.length === 0 ? (
              <EmptyState
                icon={<RefreshCw size={36} className="text-gray-300" />}
                title="No updates yet"
                sub="Progress updates from cases you support will appear here once your introduction is accepted."
              />
            ) : (
              updates.map((u) => (
                <div key={u.id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <Link
                      href={`/sponsorships/${u.case_id}`}
                      className="text-sm font-semibold text-[#1a5c2a] hover:underline truncate"
                    >
                      {u.case_title}
                    </Link>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${
                      u.kind === "milestone" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600"
                    }`}>
                      {u.kind}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed">{u.body}</p>
                  <p className="text-xs text-gray-400 mt-2">{fmtDate(u.created_at)}</p>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function EmptyState({ icon, title, sub, href, cta }: {
  icon: React.ReactNode; title: string; sub: string; href?: string; cta?: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-3 flex items-center justify-center">{icon}</div>
      <p className="font-semibold text-gray-700">{title}</p>
      <p className="mt-1 text-sm text-gray-500">{sub}</p>
      {href && cta && (
        <Link
          href={href}
          className="mt-4 inline-block rounded-lg px-5 py-2 text-sm font-semibold text-white"
          style={{ backgroundColor: "#1a5c2a" }}
        >
          {cta}
        </Link>
      )}
    </div>
  );
}

function RequestCard({ intro, token, onWithdrawn }: {
  intro: DashboardIntro;
  token: string;
  onWithdrawn: (id: string) => void;
}) {
  const [withdrawing, setWithdrawing] = useState(false);
  const cfg = STATUS_CFG[intro.status];

  const handleWithdraw = async () => {
    if (!confirm("Withdraw this introduction request?")) return;
    setWithdrawing(true);
    try {
      await api.delete(`/sponsor/introductions/${intro.id}`);
      onWithdrawn(intro.id);
    } catch {
      /* silent */
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-start gap-3">
        {intro.case.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={intro.case.cover_url} alt="" className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
        ) : (
          <div className="w-14 h-14 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-bold text-lg"
            style={{ backgroundColor: "#1a5c2a" }}>
            {(intro.case.title ?? "?")[0].toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/sponsorships/${intro.case.id}`}
              className="font-semibold text-gray-900 hover:underline truncate text-sm">
              {intro.case.title}
            </Link>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
            {intro.case.sport && <span className="capitalize">{intro.case.sport}</span>}
            <span>· {fmtDate(intro.created_at)}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{ color: cfg.color, backgroundColor: cfg.bg }}>
              {cfg.icon} {cfg.label}
            </span>
            {intro.offer_cents && (
              <span className="text-xs text-gray-500">Offer: {fmt(intro.offer_cents)}</span>
            )}
          </div>
        </div>
      </div>

      {(intro.status === "pending" || intro.status === "accepted") && (
        <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-2">
          {intro.status === "accepted" && (
            <Link href={`/sponsorships/${intro.case.id}/introductions/${intro.id}/agreement`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white px-3 py-1.5 rounded-lg"
              style={{ backgroundColor: "#1a5c2a" }}>
              <FileText size={13} /> View Agreement
            </Link>
          )}
          <button onClick={handleWithdraw} disabled={withdrawing}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 border border-gray-200 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-50">
            {withdrawing ? <Loader2 size={13} className="animate-spin" /> : <MinusCircle size={13} />}
            {withdrawing ? "Withdrawing…" : "Withdraw"}
          </button>
        </div>
      )}
    </div>
  );
}

function AcceptedCard({ intro, token, onAgreementConfirmed, onContributionRecorded }: {
  intro: DashboardIntro;
  token: string;
  onAgreementConfirmed: (introId: string, agreement: Agreement) => void;
  onContributionRecorded: () => void;
}) {
  const [showPayee,     setShowPayee]     = useState(false);
  const [confirming,    setConfirming]    = useState(false);
  const [confirmErr,    setConfirmErr]    = useState<string | null>(null);
  const [showPayForm,   setShowPayForm]   = useState(false);
  const [payAmount,     setPayAmount]     = useState("");
  const [payMethod,     setPayMethod]     = useState("EcoCash");
  const [payEvidence,   setPayEvidence]   = useState("");
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [paySuccess,    setPaySuccess]    = useState(false);
  const [payErr,        setPayErr]        = useState<string | null>(null);

  const agr = intro.agreement;
  const payee = agr?.payee_snapshot ?? intro.payee_details;

  const handleConfirm = async () => {
    setConfirming(true); setConfirmErr(null);
    try {
      const res = await api.post<{ data: Agreement }>(
        `/sponsorships/${intro.case.id}/introductions/${intro.id}/agreement/confirm`
      );
      onAgreementConfirmed(intro.id, res.data.data);
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setConfirmErr(ax.response?.data?.message ?? "Could not confirm agreement. Please try again.");
    } finally {
      setConfirming(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!payAmount || parseFloat(payAmount) <= 0) return;
    setPaySubmitting(true); setPayErr(null);
    try {
      await api.post("/sponsor/contributions", {
        intro_id:     intro.id,
        amount_cents: Math.round(parseFloat(payAmount) * 100),
        method:       payMethod,
        evidence_url: payEvidence.trim() || undefined,
      });
      setPaySuccess(true);
      setShowPayForm(false);
      onContributionRecorded();
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setPayErr(ax.response?.data?.message ?? "Could not record payment. Please try again.");
    } finally {
      setPaySubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
      {/* Case header */}
      <div className="flex items-center gap-3 p-4 border-b border-gray-100">
        {intro.case.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={intro.case.cover_url} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
        ) : (
          <div className="w-12 h-12 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-bold"
            style={{ backgroundColor: "#1a5c2a" }}>
            {(intro.case.title ?? "?")[0].toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <Link href={`/sponsorships/${intro.case.id}`}
            className="text-sm font-semibold text-gray-900 hover:underline block truncate">
            {intro.case.title}
          </Link>
          <span className="inline-flex items-center gap-1 text-xs font-semibold mt-0.5"
            style={{ color: STATUS_CFG.accepted.color }}>
            <CheckCircle2 size={12} /> Accepted
          </span>
        </div>
        <Link href={`/sponsorships/${intro.case.id}/introductions/${intro.id}/agreement`}
          className="text-xs font-semibold text-[#1a5c2a] hover:underline flex-shrink-0">
          Agreement →
        </Link>
      </div>

      <div className="p-4 space-y-4">
        {/* Agreement summary */}
        {agr ? (
          <div className="space-y-2">
            {agr.agreed_amount_cents && (
              <div className="flex items-center gap-2 text-sm">
                <DollarSign size={15} className="text-green-600 flex-shrink-0" />
                <span className="font-semibold text-gray-900">{fmt(agr.agreed_amount_cents, agr.currency)}</span>
                <span className="text-gray-500">agreed</span>
              </div>
            )}
            {agr.what_sponsor_provides && (
              <div className="text-xs text-gray-600">
                <span className="font-medium text-gray-900">You provide: </span>{agr.what_sponsor_provides}
              </div>
            )}
            {agr.what_sponsor_receives && (
              <div className="text-xs text-gray-600">
                <span className="font-medium text-gray-900">You receive: </span>{agr.what_sponsor_receives}
              </div>
            )}

            {/* Confirm button — only for draft agreements */}
            {agr.status === "draft" && (
              <div className="pt-1">
                {confirmErr && (
                  <p className="text-xs text-red-600 mb-2">{confirmErr}</p>
                )}
                <button onClick={handleConfirm} disabled={confirming}
                  className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-white py-2.5 rounded-xl transition-colors disabled:opacity-50"
                  style={{ backgroundColor: "#1a5c2a" }}>
                  {confirming ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  {confirming ? "Confirming…" : "Confirm Agreement"}
                </button>
                <p className="text-xs text-gray-400 text-center mt-1.5">
                  Confirming locks the agreement and notifies the athlete.
                </p>
              </div>
            )}

            {agr.status === "confirmed" && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-800 bg-green-100 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 size={12} /> Agreement confirmed
              </span>
            )}
          </div>
        ) : (
          <div className="text-sm text-gray-500">
            No agreement created yet.{" "}
            <Link href={`/sponsorships/${intro.case.id}/introductions/${intro.id}/agreement`}
              className="text-[#1a5c2a] font-medium hover:underline">
              Start agreement →
            </Link>
          </div>
        )}

        {/* Payment details toggle */}
        {payee && (
          <div>
            <button onClick={() => setShowPayee((p) => !p)}
              className="flex items-center gap-1.5 text-xs font-medium text-amber-800 hover:text-amber-900">
              {showPayee ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {showPayee ? "Hide" : "Show"} payment details
            </button>
            {showPayee && <div className="mt-2"><PayeeCard payee={payee} /></div>}
          </div>
        )}

        {/* Record payment — only after agreement is confirmed */}
        {agr?.status === "confirmed" && (
          <div>
            {paySuccess && (
              <div className="text-xs font-medium text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2 mb-2">
                Payment recorded — a GRS admin will verify it shortly.
              </div>
            )}
            {!paySuccess && (
              <>
                <button onClick={() => setShowPayForm((p) => !p)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#1a5c2a] border border-[#1a5c2a] px-3 py-1.5 rounded-lg hover:bg-[#1a5c2a]/5 transition-colors">
                  <DollarSign size={13} />
                  Record my contribution
                </button>
                {showPayForm && (
                  <div className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50">
                    <p className="text-xs font-semibold text-gray-700">Record your payment for admin verification</p>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Amount (USD)</label>
                      <input type="number" min="0.01" step="0.01" value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="e.g. 50.00"
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Payment method</label>
                      <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white">
                        {["EcoCash", "OneMoney", "InnBucks", "Bank Transfer", "Cash", "Other"].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Proof screenshot URL (optional)</label>
                      <input type="url" value={payEvidence} onChange={(e) => setPayEvidence(e.target.value)}
                        placeholder="https://…"
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                    </div>
                    {payErr && <p className="text-xs text-red-600">{payErr}</p>}
                    <div className="flex gap-2">
                      <button onClick={() => setShowPayForm(false)}
                        className="flex-1 border border-gray-300 text-gray-700 text-sm font-medium py-2 rounded-lg hover:bg-gray-50">
                        Cancel
                      </button>
                      <button onClick={handleRecordPayment} disabled={paySubmitting || !payAmount}
                        className="flex-1 text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-50 flex items-center justify-center gap-1.5"
                        style={{ backgroundColor: "#1a5c2a" }}>
                        {paySubmitting ? <Loader2 size={13} className="animate-spin" /> : null}
                        {paySubmitting ? "Saving…" : "Save"}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ThankYouCard({ intro }: { intro: DashboardIntro }) {
  const agr = intro.agreement;
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-center gap-3 mb-3">
        {intro.case.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={intro.case.cover_url} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
        ) : (
          <div className="w-12 h-12 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-bold"
            style={{ backgroundColor: "#1a5c2a" }}>
            {(intro.case.title ?? "?")[0].toUpperCase()}
          </div>
        )}
        <div>
          <Link href={`/sponsorships/${intro.case.id}`}
            className="text-sm font-semibold text-gray-900 hover:underline block">{intro.case.title}</Link>
          {intro.case.sport && <p className="text-xs text-gray-500 capitalize">{intro.case.sport}</p>}
        </div>
      </div>

      {(intro.reward ?? intro.tier) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 mb-3">
          <div className="flex items-center gap-2 mb-1">
            <Trophy size={15} className="text-amber-600" />
            <span className="text-sm font-semibold text-amber-900">
              {intro.reward?.title ?? intro.tier?.title}
            </span>
            <div className="ml-auto flex items-center gap-2">
              {(intro.reward?.amount_cents ?? intro.tier?.min_value_cents) && (
                <span className="text-xs text-amber-700">
                  {fmt(intro.reward?.amount_cents ?? intro.tier?.min_value_cents ?? null)}
                </span>
              )}
              {intro.reward?.duration && (
                <span className="text-xs text-amber-700 bg-amber-100 border border-amber-200 rounded px-1.5 py-0.5">
                  {intro.reward.duration}
                </span>
              )}
            </div>
          </div>
          {(intro.reward?.description ?? intro.tier?.description) && (
            <p className="text-xs text-amber-800">{intro.reward?.description ?? intro.tier?.description}</p>
          )}
        </div>
      )}

      {agr?.thank_you_delivered_at ? (
        <div className="flex items-center gap-2 text-sm text-green-800">
          <CheckCircle2 size={15} className="text-green-600 flex-shrink-0" />
          <span>Thank-you delivered · {fmtDate(agr.thank_you_delivered_at)}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Clock size={15} className="flex-shrink-0" />
          <span>Thank-you pending from athlete</span>
        </div>
      )}
    </div>
  );
}
