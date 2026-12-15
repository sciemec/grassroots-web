"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import {
  Loader2, Gift, MapPin, User, Clock, AlertCircle, CheckCircle2, Play,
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
  first_name: string;
  age: number | null;
  position: string | null;
  province: string | null;
  photo_url: string | null;
  goal_text: string | null;
  level_cents: number;
  level_label: string | null;
  level_includes: string[];
  level_rewards: string[];
  received_cents: number;
  target_cents: number;
  target_met: boolean;
  pledge_count: number;
  published_at: string | null;
  closes_at: string | null;
  days_left: number;
  videos: Video[];
  disclaimer: string;
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function PublicGiftCardPage() {
  const params = useParams();
  const code = params?.code as string | undefined;

  const [card, setCard]           = useState<PublicCard | null>(null);
  const [loading, setLoading]     = useState(true);
  const [notFound, setNotFound]   = useState(false);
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
              <span>Goal: ${(card.target_cents / 100)} — {card.level_label ?? ""}</span>
            </div>
            <div className="h-2.5 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#ccff00] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs text-white/60">
              <span>{card.pledge_count} sponsor{card.pledge_count !== 1 ? "s" : ""}</span>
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

        {/* Goal */}
        {card.goal_text && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-2">Goal</h2>
            <p className="text-sm text-gray-800 leading-relaxed">{card.goal_text}</p>
          </section>
        )}

        {/* What the kit includes */}
        {card.level_includes.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3">
              What this kit includes
            </h2>
            <ul className="space-y-1.5">
              {card.level_includes.map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm text-gray-700">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#1a4329] shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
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

        {/* Sponsor button */}
        {!card.target_met && card.days_left > 0 && (
          <section>
            {!showPledge ? (
              <button
                onClick={() => setShowPledge(true)}
                className="w-full py-4 bg-[#1a4329] text-white font-black rounded-2xl text-base shadow-md active:scale-[0.98] transition-transform"
              >
                Sponsor {card.first_name}
              </button>
            ) : (
              <PledgeForm card={card} onDone={() => setShowPledge(false)} />
            )}
          </section>
        )}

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
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone]       = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) { setError("Please enter your name."); return; }
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/gift-cards/${card.public_code}/pledge`, {
        sponsor_name:  name.trim(),
        sponsor_email: email.trim() || null,
        amount_cents:  card.target_cents,
        message:       message.trim() || null,
      });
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
      <div className="bg-green-50 border border-green-200 rounded-2xl px-5 py-6 text-center">
        <CheckCircle2 size={32} className="text-green-500 mx-auto mb-3" />
        <h3 className="text-base font-black text-gray-900">Thank you!</h3>
        <p className="text-sm text-gray-600 mt-1">
          GRS will be in touch to arrange the sponsorship. Your pledge has been recorded.
        </p>
        <button
          onClick={onDone}
          className="mt-4 text-sm font-bold text-[#1a4329] underline"
        >
          Back to card
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-5 space-y-4">
      <div>
        <h3 className="text-sm font-black text-gray-900">Sponsor {card.first_name}</h3>
        <p className="text-xs text-gray-400 mt-0.5">
          Amount: <strong>${(card.target_cents / 100)}</strong> — {card.level_label}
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
            placeholder="A message for the player..."
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#1a4329]/30 resize-none bg-gray-50"
            maxLength={500}
          />
        </div>
      </div>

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
