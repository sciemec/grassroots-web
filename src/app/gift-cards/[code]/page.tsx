"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import {
  Loader2, Gift, MapPin, User, Clock, AlertCircle, CheckCircle2, Play, CreditCard,
} from "lucide-react";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface Video {
  id: string;
  title: string | null;
  thumbnail_url: string | null;
  r2_url: string | null;
  duration_seconds: number | null;
}

interface PublicCard {
  id: string;
  public_code: string;
  display_code: string;
  first_name: string;
  age: number | null;
  position: string | null;
  province: string | null;
  photo_url: string | null;
  goal_text: string | null;
  purpose_text: string | null;
  level_cents: number;
  level_label: string;
  received_cents: number;
  target_cents: number;
  target_met: boolean;
  pledge_count: number;
  published_at: string | null;
  closes_at: string | null;
  days_left: number;
  videos: Video[];
  payee_type: string | null;
  masked_payee_account: string | null;
  payee_provider: string | null;
  payee_name: string | null;
  disclaimer: string;
}

interface PledgePayee {
  payee_type: string;
  payee_name: string;
  payee_provider: string;
  payee_account_number: string;
}

interface PledgeResult {
  pledge_id: string;
  amount_cents: number;
  payee: PledgePayee | null;
  payee_hint: string;
}

const PAYEE_LABELS: Record<string, string> = {
  guardian: "Parent / Guardian",
  coach: "Coach",
  supplier: "Supplier",
};

// ── Page ─────────────────────────────────────────────────────────────────────

export default function PublicGiftCardPage() {
  const params = useParams();
  const code = params?.code as string | undefined;

  const [card, setCard]             = useState<PublicCard | null>(null);
  const [loading, setLoading]       = useState(true);
  const [notFound, setNotFound]     = useState(false);
  const [showPledge, setShowPledge] = useState(false);

  useEffect(() => {
    if (!code) { setLoading(false); setNotFound(true); return; }
    api.get(`/gift-cards/${code}`)
      .then((r) => setCard(r.data))
      .catch((e) => { if (e?.response?.status === 404) setNotFound(true); })
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f4f2ee]">
        <Loader2 className="animate-spin text-[#1a4329]" size={28} />
      </div>
    );
  }

  if (notFound || !card) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f4f2ee] px-6 text-center">
        <Gift size={40} className="text-gray-300 mb-4" />
        <h1 className="text-lg font-black text-gray-700">Card not found</h1>
        <p className="text-sm text-gray-400 mt-2">This card may have closed or the link is incorrect.</p>
      </div>
    );
  }

  const pct = Math.min(100, Math.round((card.received_cents / card.target_cents) * 100));

  return (
    <div className="min-h-screen bg-[#f4f2ee]">
      {/* Hero */}
      <div className="bg-[#1a4329] text-white">
        <div className="max-w-lg mx-auto px-5 pt-10 pb-8">
          <div className="flex items-start gap-4">
            {card.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={card.photo_url}
                alt={card.first_name}
                className="w-20 h-20 rounded-2xl object-cover shrink-0 border-2 border-white/20"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                <User size={32} className="text-white/40" />
              </div>
            )}
            <div className="flex-1 min-w-0 pt-1">
              <h1 className="text-2xl font-black leading-tight">{card.first_name}</h1>
              <div className="flex flex-wrap gap-2 mt-2">
                {card.age && (
                  <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-bold">
                    Age {card.age}
                  </span>
                )}
                {card.position && (
                  <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-bold">
                    {card.position}
                  </span>
                )}
                {card.province && (
                  <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                    <MapPin size={10} /> {card.province}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-6">
            <div className="flex justify-between text-xs text-white/70 mb-1.5">
              <span>${(card.received_cents / 100).toFixed(0)} received</span>
              <span>Goal: {card.level_label || `$${card.level_cents / 100}`}</span>
            </div>
            <div className="h-2.5 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#ccff00] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs text-white/60">
              <span>{card.pledge_count} supporter{card.pledge_count !== 1 ? "s" : ""}</span>
              <span className="flex items-center gap-1">
                <Clock size={11} /> {card.days_left} day{card.days_left !== 1 ? "s" : ""} left
              </span>
            </div>
          </div>

          {card.target_met && (
            <div className="mt-4 flex items-center gap-2 bg-[#ccff00]/20 border border-[#ccff00]/30 rounded-xl px-4 py-2.5">
              <CheckCircle2 size={16} className="text-[#ccff00] shrink-0" />
              <p className="text-sm font-bold text-[#ccff00]">Target reached!</p>
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="max-w-lg mx-auto px-5 py-6 space-y-5">

        {/* What the money is for */}
        {card.purpose_text && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-2">
              What the money is for
            </h2>
            <p className="text-sm text-gray-800 leading-relaxed">{card.purpose_text}</p>
          </section>
        )}

        {/* Payment destination */}
        {card.payee_type && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3">
              Payment destination
            </h2>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-100 rounded-lg shrink-0">
                <CreditCard size={16} className="text-gray-500" />
              </div>
              <div>
                <p className="text-sm font-bold text-gray-900">
                  {card.payee_type === "self"
                    ? `Pay ${card.first_name} directly`
                    : (PAYEE_LABELS[card.payee_type] ?? card.payee_type)}
                  {card.payee_provider && (
                    <span className="font-normal text-gray-500"> · {card.payee_provider}</span>
                  )}
                </p>
                {card.masked_payee_account && (
                  <p className="text-xs font-mono text-gray-500 mt-0.5">{card.masked_payee_account}</p>
                )}
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-3">
              GRS never holds your money. You pay the verified payee directly.
            </p>
          </section>
        )}

        {/* Videos */}
        {card.videos.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3">
              Training Videos
            </h2>
            <div className="space-y-2">
              {card.videos.map((v) => (
                <VideoRow key={v.id} video={v} />
              ))}
            </div>
          </section>
        )}

        {/* Support button */}
        {!card.target_met && card.days_left > 0 && (
          <section>
            {!showPledge ? (
              <button
                onClick={() => setShowPledge(true)}
                className="w-full py-4 bg-[#1a4329] text-white font-black rounded-2xl text-base shadow-md active:scale-[0.98] transition-transform"
              >
                I want to support {card.first_name}
              </button>
            ) : (
              <PledgeForm card={card} onDone={() => setShowPledge(false)} />
            )}
          </section>
        )}

        {/* Verify CTA */}
        <div className="bg-white rounded-2xl border border-gray-200 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-black text-gray-700">Card ID</p>
            <p className="font-mono text-sm font-bold text-gray-900 tracking-widest mt-0.5">
              {card.display_code ?? card.public_code}
            </p>
          </div>
          <a
            href={`/gift-cards/verify?code=${encodeURIComponent(card.display_code ?? card.public_code)}`}
            className="shrink-0 px-4 py-2 border border-[#1a4329] text-[#1a4329] font-black text-xs rounded-xl hover:bg-[#1a4329] hover:text-white transition-colors"
          >
            Check this card ID
          </a>
        </div>

        {/* Disclaimer */}
        <p className="text-xs text-gray-400 italic text-center px-2">{card.disclaimer}</p>
      </div>
    </div>
  );
}

// ── Video row ─────────────────────────────────────────────────────────────────

function VideoRow({ video }: { video: Video }) {
  return (
    <a
      href={video.r2_url ?? "#"}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 hover:border-gray-300 transition-colors"
    >
      <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
        {video.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={video.thumbnail_url} alt="" className="w-full h-full object-cover" />
        ) : (
          <Play size={18} className="text-gray-400" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-gray-900 truncate">{video.title ?? "Training clip"}</p>
        {video.duration_seconds != null && (
          <p className="text-xs text-gray-400">{Math.floor(video.duration_seconds / 60)}m {video.duration_seconds % 60}s</p>
        )}
      </div>
      <Play size={16} className="text-gray-300 shrink-0" />
    </a>
  );
}

// ── Pledge form ───────────────────────────────────────────────────────────────

function PledgeForm({ card, onDone }: { card: PublicCard; onDone: () => void }) {
  const [name, setName]       = useState("");
  const [email, setEmail]     = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting]   = useState(false);
  const [done, setDone]               = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [pledgeResult, setPledgeResult] = useState<PledgeResult | null>(null);

  const submit = async () => {
    if (!name.trim()) { setError("Please enter your name."); return; }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post(`/gift-cards/${card.public_code}/pledge`, {
        sponsor_name:  name.trim(),
        sponsor_email: email.trim() || null,
        amount_cents:  card.target_cents,
        message:       message.trim() || null,
      });
      setPledgeResult(res.data);
      setDone(true);
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not submit pledge. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl px-5 py-6">
        <div className="text-center mb-4">
          <CheckCircle2 size={32} className="text-green-500 mx-auto mb-3" />
          <h3 className="text-base font-black text-gray-900">Thank you!</h3>
          <p className="text-sm text-gray-600 mt-1">
            {pledgeResult?.payee
              ? "Here are the payment details to send the funds directly."
              : "GRS will be in touch once the payee details have been verified."}
          </p>
        </div>

        {pledgeResult?.payee && (
          <div className="bg-white border border-green-200 rounded-xl px-4 py-4 space-y-2 mb-4">
            <p className="text-xs font-black text-gray-500 uppercase tracking-wider mb-2">How to pay</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-gray-500 shrink-0">Payee</span>
                <span className="font-bold text-gray-900 text-right">{pledgeResult.payee.payee_name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-500 shrink-0">Provider</span>
                <span className="font-bold text-gray-900 text-right">{pledgeResult.payee.payee_provider}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-500 shrink-0">Account</span>
                <span className="font-bold font-mono text-gray-900 text-right">{pledgeResult.payee.payee_account_number}</span>
              </div>
            </div>
            <p className="text-xs text-gray-400 pt-2 border-t border-gray-100 mt-2">
              {pledgeResult.payee_hint}
            </p>
          </div>
        )}

        <button
          onClick={onDone}
          className="w-full text-sm font-bold text-[#1a4329] underline text-center block"
        >
          Back to card
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-5 space-y-4">
      <div>
        <h3 className="text-sm font-black text-gray-900">Support {card.first_name}</h3>
        <p className="text-xs text-gray-400 mt-0.5">
          Amount: <strong>{card.level_label || `$${card.level_cents / 100}`}</strong>
        </p>
      </div>

      <div className="space-y-3">
        <FormField label="Your name *" value={name} onChange={setName} placeholder="Full name" />
        <FormField label="Email (optional)" value={email} onChange={setEmail} placeholder="For GRS to contact you" type="email" />
        <div>
          <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-1.5">
            Message (optional)
          </label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="A message for the player…"
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 resize-none bg-gray-50"
            maxLength={500}
          />
        </div>
      </div>

      <p className="text-xs text-gray-400 italic">
        GRS never holds your money. You pay the verified payee directly after confirming this pledge.
      </p>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
          <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
          <p className="text-xs text-red-600">{error}</p>
        </div>
      )}

      <div className="flex gap-3">
        <button
          onClick={onDone}
          className="flex-1 py-3 border border-gray-200 text-gray-600 font-bold rounded-xl text-sm"
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={submitting}
          className="flex-1 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {submitting && <Loader2 size={14} className="animate-spin" />}
          Confirm Pledge
        </button>
      </div>
    </div>
  );
}

function FormField({ label, value, onChange, placeholder, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label className="text-xs font-black text-gray-700 uppercase tracking-wider block mb-1.5">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 bg-gray-50"
      />
    </div>
  );
}
