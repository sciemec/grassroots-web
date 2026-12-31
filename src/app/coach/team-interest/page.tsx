"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import { safeArray } from "@/lib/safe-array";

interface TeamInterest {
  id: string;
  name: string;
  help_types: string[];
  contact: string;
  contact_type: "phone" | "email";
  note: string | null;
  status: "new" | "seen" | "contacted";
  created_at: string;
}

const HELP_LABELS: Record<string, string> = {
  players:    "Players",
  kit:        "Kit or equipment",
  friendlies: "Friendlies",
  video:      "Video",
  courses:    "Courses",
  sponsors:   "Sponsorship",
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function StatusBadge({ status }: { status: TeamInterest["status"] }) {
  const map: Record<TeamInterest["status"], { bg: string; color: string; label: string }> = {
    new:       { bg: "#dcfce7", color: "#15803d", label: "New" },
    seen:      { bg: "#fef9c3", color: "#a16207", label: "Seen" },
    contacted: { bg: "#dbeafe", color: "#1d4ed8", label: "Contacted" },
  };
  const s = map[status];
  return (
    <span
      className="inline-flex items-center text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full"
      style={{ backgroundColor: s.bg, color: s.color }}
    >
      {s.label}
    </span>
  );
}

function InterestCard({
  item,
  onStatusChange,
  onBlocked,
}: {
  item: TeamInterest;
  onStatusChange: (id: string, status: "seen" | "contacted") => void;
  onBlocked: (id: string) => void;
}) {
  const [blockStep, setBlockStep] = useState<0 | 1>(0);
  const [submitting, setSubmitting] = useState(false);
  const [cardError, setCardError] = useState("");

  async function markContacted() {
    setSubmitting(true);
    setCardError("");
    try {
      await api.patch(`/coach/team-interests/${item.id}`, { status: "contacted" });
      onStatusChange(item.id, "contacted");
    } catch {
      setCardError("Could not update status. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBlock() {
    if (blockStep === 0) {
      setBlockStep(1);
      return;
    }
    setSubmitting(true);
    setCardError("");
    try {
      await api.post(`/coach/team-interests/${item.id}/block`);
      onBlocked(item.id);
    } catch {
      setCardError("Could not block. Please try again.");
      setBlockStep(0);
    } finally {
      setSubmitting(false);
    }
  }

  const contactHref =
    item.contact_type === "phone" ? `tel:${item.contact}` : `mailto:${item.contact}`;

  const helpLabel = item.help_types
    .map((h) => HELP_LABELS[h] ?? h)
    .join(", ");

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <StatusBadge status={item.status} />
          <span className="text-[10px] text-gray-400">{timeAgo(item.created_at)}</span>
        </div>

        <h3 className="text-sm font-bold text-gray-900 leading-tight mb-1">
          {item.name}
        </h3>

        <p className="text-xs text-gray-500">
          <span className="font-semibold text-gray-700">Can help with: </span>
          {helpLabel}
        </p>

        <a
          href={contactHref}
          className="inline-block mt-2 text-xs font-semibold underline"
          style={{ color: "#1a5c2a" }}
        >
          {item.contact}
        </a>

        {item.note && (
          <p className="mt-2 text-xs text-gray-500 leading-relaxed">{item.note}</p>
        )}

        {cardError && (
          <p className="text-xs text-red-500 mt-2">{cardError}</p>
        )}
      </div>

      <div className="border-t border-gray-100 px-5 py-3 flex gap-2 flex-wrap">
        {item.status !== "contacted" && (
          <button
            onClick={markContacted}
            disabled={submitting}
            className="flex-1 text-xs font-bold py-2 rounded-xl text-white disabled:opacity-40 transition-colors"
            style={{ backgroundColor: "#1a5c2a" }}
          >
            {submitting && blockStep === 0 ? "Updating…" : "Mark contacted"}
          </button>
        )}
        <button
          onClick={handleBlock}
          disabled={submitting}
          className={`px-4 text-xs font-semibold py-2 rounded-xl border disabled:opacity-40 transition-colors ${
            blockStep === 1
              ? "border-red-400 bg-red-50 text-red-600"
              : "border-gray-300 text-gray-600 hover:bg-gray-50"
          }`}
        >
          {blockStep === 1 ? "Tap again to block" : "Block"}
        </button>
      </div>
    </div>
  );
}

export default function TeamInterestPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [items, setItems]     = useState<TeamInterest[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "coach" && user.role !== "admin") {
      router.replace("/coach");
      return;
    }
  }, [hasHydrated, user, router]);

  function fetchInterests() {
    if (!token) return;
    setLoading(true);
    setFetchError("");
    api
      .get("/coach/team-interests")
      .then((res) => {
        setItems(safeArray<TeamInterest>(res.data));
      })
      .catch(() => {
        setFetchError("Could not load interested people. Please try again.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (!token || !user) return;
    if (user.role !== "coach" && user.role !== "admin") return;
    fetchInterests();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user]);

  if (!hasHydrated || !user) return null;

  function handleStatusChange(id: string, status: "seen" | "contacted") {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, status } : it))
    );
  }

  function handleBlocked(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-4 sticky top-0 z-40">
        <Link href="/coach" className="text-gray-400 hover:text-gray-600 text-sm">
          ← Coach Hub
        </Link>
        <span className="text-gray-300">/</span>
        <h1 className="font-semibold text-gray-900">Interested people</h1>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Warning banner */}
        <div
          className="rounded-xl px-4 py-3 mb-6 text-sm font-medium"
          style={{
            backgroundColor: "#fef9c3",
            color: "#78350f",
            border: "1px solid #fde68a",
          }}
        >
          ⚠️ GRS does not verify these people. Never send money or personal details first.
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-gray-200 p-5 animate-pulse"
              >
                <div className="h-3 bg-gray-100 rounded w-1/3 mb-2" />
                <div className="h-2 bg-gray-100 rounded w-2/3 mb-4" />
                <div className="h-8 bg-gray-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
            <p className="text-sm text-red-500 mb-4">{fetchError}</p>
            <button
              onClick={fetchInterests}
              className="text-xs font-bold px-4 py-2 rounded-xl text-white"
              style={{ backgroundColor: "#1a5c2a" }}
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
            <div className="text-4xl mb-3">🤝</div>
            <h2 className="font-bold text-gray-800 mb-1">
              No one has shown interest yet.
            </h2>
            <p className="text-sm text-gray-400 leading-relaxed max-w-xs mx-auto">
              When someone expresses interest in helping your team, they will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <InterestCard
                key={item.id}
                item={item}
                onStatusChange={handleStatusChange}
                onBlocked={handleBlocked}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
