"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface SquadMember {
  id: string;
  display: string; // "John D." — first name + last initial
}

type Step = "pick" | "form" | "confirm" | "done" | "error";

export default function ConsentPage() {
  const params = useParams();
  const token  = (params?.token ?? "") as string;

  const [step, setStep]           = useState<Step>("pick");
  const [members, setMembers]     = useState<SquadMember[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected,      setSelected]      = useState<SquadMember | null>(null);
  const [parentName,    setParentName]    = useState("");
  const [relationship,  setRelationship]  = useState("");
  const [parentPhone,   setParentPhone]   = useState("");
  const [consentProfile,     setConsentProfile]     = useState(false);
  const [consentSponsorship, setConsentSponsorship] = useState(false);
  const [consentMedia,       setConsentMedia]       = useState(false);
  const [submitting,    setSubmitting]    = useState(false);
  const [waLink,        setWaLink]        = useState<string | null>(null);
  const [shortCode,     setShortCode]     = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`${API}/consent/${token}`)
      .then((r) => {
        if (!r.ok) throw new Error("invalid");
        return r.json();
      })
      .then((j) => setMembers(j.data ?? []))
      .catch(() => {
        setLoadError(
          "This consent link has expired or is not valid. Ask your coach to share a new one."
        );
        setStep("error");
      });
  }, [token]);

  async function handleSubmit() {
    const atLeastOne = consentProfile || consentSponsorship || consentMedia;
    if (!selected || !parentName.trim() || !relationship.trim() || !atLeastOne) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/consent/${token}/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          squad_member_id:      selected.id,
          parent_name:          parentName.trim(),
          relationship:         relationship.trim(),
          guardian_phone:       parentPhone.trim() || null,
          consent_profile:      consentProfile,
          consent_sponsorship:  consentSponsorship,
          consent_media:        consentMedia,
        }),
      });

      if (res.status === 429) {
        alert("Too many requests. Please wait a while and try again.");
        setSubmitting(false);
        return;
      }

      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.message ?? "Request failed");
      }

      const json = await res.json();
      setWaLink(json.wa_link);
      setShortCode(json.short_code);
      setStep("confirm");
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // ── Error / expired ───────────────────────────────────────────────────────
  if (step === "error") {
    return (
      <PageShell>
        <div className="text-center py-8">
          <p className="text-2xl mb-3">⚠️</p>
          <p className="text-sm text-gray-700">{loadError}</p>
        </div>
      </PageShell>
    );
  }

  // ── Pick child ────────────────────────────────────────────────────────────
  if (step === "pick") {
    return (
      <PageShell>
        <h1 className="text-lg font-bold text-gray-900 mb-1">Parent consent</h1>
        <p className="text-sm text-gray-600 mb-5">
          Your child&apos;s coach wants to create a sponsorship case for them on Grassroots Sports.
          Please confirm you agree.
        </p>

        <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">
          Select your child
        </label>
        <div className="flex flex-col gap-2 mb-5">
          {members.map((m) => (
            <button
              key={m.id}
              onClick={() => { setSelected(m); setStep("form"); }}
              className="w-full text-left px-4 py-3 rounded-xl border-2 border-gray-200 font-medium text-gray-800 hover:border-[#1a5c2a] hover:bg-green-50 transition-colors"
            >
              {m.display}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-400">
          Only first name and last initial are shown to protect privacy.
          If you can&apos;t find your child, contact their coach.
        </p>
      </PageShell>
    );
  }

  // ── Fill in details ───────────────────────────────────────────────────────
  if (step === "form") {
    return (
      <PageShell>
        <button
          onClick={() => setStep("pick")}
          className="text-xs text-gray-500 hover:text-gray-700 mb-4 flex items-center gap-1"
        >
          ← Back
        </button>
        <h1 className="text-lg font-bold text-gray-900 mb-1">
          Confirm consent for {selected?.display}
        </h1>
        <p className="text-sm text-gray-600 mb-5">
          Your details will be shown to the coach and an admin — they are never public.
        </p>

        <div className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Your name</label>
            <input
              type="text"
              value={parentName}
              onChange={(e) => setParentName(e.target.value)}
              placeholder="e.g. Mary Moyo"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Your relationship to the child</label>
            <select
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
            >
              <option value="">Select…</option>
              <option value="parent">Parent</option>
              <option value="guardian">Legal guardian</option>
              <option value="grandparent">Grandparent</option>
              <option value="other">Other carer</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Your WhatsApp number <span className="font-normal text-gray-400">(optional)</span></label>
            <input
              type="tel"
              value={parentPhone}
              onChange={(e) => setParentPhone(e.target.value)}
              placeholder="+263 77…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">
              I agree to (tick at least one):
            </p>
            {[
              {
                key:   "profile" as const,
                label: `${selected?.display.split(" ")[0]} having a GRS profile`,
                desc:  "Their profile will be visible to registered scouts and coaches.",
                val:   consentProfile,
                set:   setConsentProfile,
              },
              {
                key:   "sponsorship" as const,
                label: `A sponsorship case for ${selected?.display.split(" ")[0]}`,
                desc:  "Their coach can create a case on their behalf. No money is held by GRS.",
                val:   consentSponsorship,
                set:   setConsentSponsorship,
              },
              {
                key:   "media" as const,
                label: "Photos & videos on GRS social media",
                desc:  "GRS may share content on Facebook etc. to help find sponsors.",
                val:   consentMedia,
                set:   setConsentMedia,
              },
            ].map(({ key, label, desc, val, set }) => (
              <label key={key} className="flex items-start gap-3 cursor-pointer mb-3">
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => set(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#1a5c2a]"
                />
                <span className="text-sm text-gray-700">
                  <span className="font-medium">{label}.</span>{" "}
                  <span className="text-gray-500">{desc}</span>
                </span>
              </label>
            ))}
          </div>

          <button
            onClick={handleSubmit}
            disabled={!parentName.trim() || !relationship || !(consentProfile || consentSponsorship || consentMedia) || submitting}
            className="w-full py-3 rounded-xl bg-[#1a5c2a] text-white font-semibold text-sm disabled:opacity-50 hover:bg-[#154f24] transition-colors"
          >
            {submitting ? "Please wait…" : "Confirm on WhatsApp →"}
          </button>
        </div>
      </PageShell>
    );
  }

  // ── Confirm via WhatsApp ──────────────────────────────────────────────────
  if (step === "confirm") {
    return (
      <PageShell>
        <h1 className="text-lg font-bold text-gray-900 mb-2">One last step</h1>
        <p className="text-sm text-gray-700 mb-5">
          Tap the button below to send a WhatsApp message from your phone. That confirms it&apos;s really you.
        </p>

        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 mb-5 font-mono text-sm text-gray-800 select-all">
          CONSENT {shortCode}
        </div>

        {waLink ? (
          <a
            href={waLink}
            onClick={() => setTimeout(() => setStep("done"), 1500)}
            className="block w-full text-center py-3.5 rounded-xl bg-[#25D366] text-white font-bold text-sm shadow hover:opacity-90 transition-opacity"
          >
            Send on WhatsApp
          </a>
        ) : (
          <div className="text-sm text-gray-600">
            <p className="mb-2">Send this message to the Grassroots Sports WhatsApp bot:</p>
            <code className="bg-gray-100 px-2 py-1 rounded">CONSENT {shortCode}</code>
          </div>
        )}

        <p className="text-xs text-gray-400 mt-4 text-center">
          This code expires in 7 days and can only be used once.
        </p>
      </PageShell>
    );
  }

  // ── Done ──────────────────────────────────────────────────────────────────
  return (
    <PageShell>
      <div className="text-center py-6">
        <p className="text-4xl mb-3">✅</p>
        <h1 className="text-lg font-bold text-gray-900 mb-2">Thank you!</h1>
        <p className="text-sm text-gray-600 mb-4">
          Consent for <strong>{selected?.display}</strong> has been recorded.
          Their coach can now publish their sponsorship case.
        </p>
        <p className="text-xs text-gray-400">
          You can withdraw consent at any time. A withdrawal link will be sent
          to your WhatsApp once the coach confirms the code.
        </p>
      </div>
    </PageShell>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f4f2ee] flex items-start justify-center px-4 pt-10 pb-16">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-md p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-7 h-7 rounded-full bg-[#1a5c2a] flex items-center justify-center">
            <span className="text-white text-xs font-bold">G</span>
          </div>
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Grassroots Sports
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}
