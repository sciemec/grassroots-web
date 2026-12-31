"use client";

import { useRef, useState } from "react";
import api from "@/lib/api";

// ── Help options ───────────────────────────────────────────────────────────────

const HELP_OPTIONS = [
  { key: "players",    label: "Players" },
  { key: "kit",        label: "Kit or equipment" },
  { key: "friendlies", label: "Friendlies" },
  { key: "video",      label: "Video" },
  { key: "courses",    label: "Courses" },
  { key: "sponsors",   label: "Sponsorship" },
] as const;

type HelpKey = (typeof HELP_OPTIONS)[number]["key"];

// ── Types ──────────────────────────────────────────────────────────────────────

interface ApiError {
  response?: {
    status: number;
    data?: {
      message?: string;
      errors?: Record<string, string[]>;
    };
  };
}

interface Props {
  coachId: string;
  teamName: string;
  onCancel: () => void;
}

const GRS_GREEN = "#1a5c2a";

// ── Component ──────────────────────────────────────────────────────────────────

export function TeamInterestForm({ coachId, teamName, onCancel }: Props) {
  const [name, setName]                   = useState("");
  const [helpTypes, setHelpTypes]         = useState<HelpKey[]>([]);
  const [contact, setContact]             = useState("");
  const [note, setNote]                   = useState("");
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [sending, setSending]             = useState(false);
  const [done, setDone]                   = useState(false);
  const [error, setError]                 = useState<string | null>(null);
  const websiteRef                        = useRef<HTMLInputElement>(null);

  const toggleHelp = (key: HelpKey) => {
    setHelpTypes((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 4) return prev;
      return [...prev, key];
    });
  };

  const canSubmit =
    name.trim().length >= 2 &&
    helpTypes.length >= 1 &&
    contact.trim().length > 0 &&
    adultConfirmed &&
    !sending;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    setError(null);

    try {
      const res = await api.post(`/public/coaches/${coachId}/interest`, {
        name:           name.trim(),
        help_types:     helpTypes,
        contact:        contact.trim(),
        note:           note.trim() || undefined,
        adult_confirmed: true,
        website:        websiteRef.current?.value ?? "",
      });

      if (res.data?.ok) {
        setDone(true);
      } else {
        setError(res.data?.message ?? "Something went wrong. Please try again.");
      }
    } catch (err: unknown) {
      const axErr  = err as ApiError;
      const status = axErr?.response?.status;
      const data   = axErr?.response?.data;

      if (status === 404) {
        setError("This team isn't taking requests right now.");
      } else if (status === 429) {
        const msg = data?.message;
        setError(
          !msg || msg.trim().toLowerCase() === "too many attempts."
            ? "Too many requests. Please try again in a minute."
            : msg
        );
      } else if (status === 422) {
        const firstFieldError = data?.errors
          ? Object.values(data.errors)[0]?.[0]
          : undefined;
        setError(firstFieldError ?? data?.message ?? "Please check your details and try again.");
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-700 font-medium text-center">
        Thank you. The coach will contact you.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900 text-sm">
          I&apos;d like to help {teamName}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Cancel"
        >
          Cancel
        </button>
      </div>

      {/* Name */}
      <div>
        <label htmlFor="interest-name" className="block text-xs font-medium text-gray-700 mb-1">
          Your name
        </label>
        <input
          id="interest-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          required
          autoComplete="name"
          placeholder="Full name"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-transparent"
        />
      </div>

      {/* Help type chips */}
      <div>
        <span
          id="help-chips-label"
          className="block text-xs font-medium text-gray-700 mb-2"
        >
          How can you help?
        </span>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-labelledby="help-chips-label"
        >
          {HELP_OPTIONS.map(({ key, label }) => {
            const selected = helpTypes.includes(key);
            const disabled = !selected && helpTypes.length >= 4;
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => toggleHelp(key)}
                className={[
                  "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                  selected
                    ? "bg-green-700 border-green-700 text-white"
                    : disabled
                    ? "bg-gray-50 border-gray-200 text-gray-300 cursor-not-allowed"
                    : "bg-white border-gray-200 text-gray-600 hover:border-green-700 hover:text-green-700",
                ].join(" ")}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contact */}
      <div>
        <label htmlFor="interest-contact" className="block text-xs font-medium text-gray-700 mb-1">
          Your phone or email
        </label>
        <input
          id="interest-contact"
          type="text"
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          required
          autoComplete="email"
          placeholder="e.g. +263 77 123 4567 or name@example.com"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-transparent"
        />
      </div>

      {/* Note (optional) */}
      <div>
        <label htmlFor="interest-note" className="block text-xs font-medium text-gray-700 mb-1">
          Message{" "}
          <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <textarea
          id="interest-note"
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 300))}
          maxLength={300}
          rows={3}
          placeholder="Tell the coach a bit more about how you'd like to help…"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-transparent resize-none"
        />
        <p className="text-right text-xs text-gray-400 mt-0.5" aria-live="polite">
          {note.length}/300
        </p>
      </div>

      {/* 18+ confirmation */}
      <label className="flex items-start gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={adultConfirmed}
          onChange={(e) => setAdultConfirmed(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-green-700"
        />
        <span className="text-xs text-gray-700">I am 18 or older</span>
      </label>

      {/* Honeypot — must remain empty; bots fill it, humans don't */}
      <input
        ref={websiteRef}
        name="website"
        type="text"
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
        defaultValue=""
        style={{
          position: "absolute",
          left: "-9999px",
          width: "1px",
          height: "1px",
          overflow: "hidden",
        }}
      />

      {/* Inline error */}
      {error && (
        <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Privacy notice */}
      <p className="text-xs text-gray-400 leading-relaxed text-center">
        Only this team&apos;s coach will see your name and contact details. They are deleted after 180 days.
      </p>

      {/* Submit */}
      <button
        type="submit"
        disabled={!canSubmit}
        className="w-full rounded-xl px-5 py-3 text-sm font-bold text-white transition-opacity disabled:opacity-40"
        style={{ background: GRS_GREEN }}
      >
        {sending ? "Sending\u2026" : "Send"}
      </button>

    </form>
  );
}
