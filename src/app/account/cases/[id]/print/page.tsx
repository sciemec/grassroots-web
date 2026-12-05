"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import QRCode from "qrcode";
import type { AxiosError } from "axios";

interface NeedItem {
  id: string;
  item: string;
  qty: number;
  unit_cost_cents: number;
}

interface PrintCaseData {
  id: string;
  public_code: string | null;
  title: string;
  sport: string;
  age_group: string | null;
  province: string | null;
  story: string | null;
  cover_image_url: string | null;
  is_minor: boolean;
  owner_name: string | null;
  grs_verified: boolean;
  currency: string;
  target_cents: number | null;
}

function fmtAgeGroup(ag: string | null): string {
  if (!ag) return "";
  if (ag === "under_13") return "Under 13";
  if (ag === "13_17") return "13–17";
  return "18+";
}

export default function CasePrintPage() {
  const params    = useParams() ?? {};
  const id        = typeof params.id === "string" ? params.id : (params.id as string[])?.[0] ?? "";
  const token     = useAuthStore((s) => s.token);
  const hydrated  = useAuthStore((s) => s._hasHydrated);

  const [caseData, setCaseData] = useState<PrintCaseData | null>(null);
  const [needs,    setNeeds]    = useState<NeedItem[]>([]);
  const [qrSrc,    setQrSrc]   = useState<string>("");
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);

  // ── Fetch data ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!hydrated || !token || !id) return;

    Promise.all([
      api.get(`/sponsorships/${id}/detail`),
      api.get(`/sponsorships/${id}/needs`),
    ])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(([caseRes, needsRes]) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const d = (caseRes.data as any)?.data as PrintCaseData | undefined;
        if (!d) throw new Error("not found");
        setCaseData(d);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setNeeds((needsRes.data as any)?.data ?? []);
      })
      .catch((err: AxiosError) => {
        setError(err.response?.status === 403 ? "You do not have access to this case." : "Could not load case data.");
      })
      .finally(() => setLoading(false));
  }, [hydrated, token, id]);

  // ── Generate QR code ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!caseData?.public_code) return;
    const url = `https://www.grassrootssports.live/sponsorships/${caseData.public_code}`;
    QRCode.toDataURL(url, { width: 180, margin: 1, color: { dark: "#1a5c2a" } })
      .then(setQrSrc)
      .catch(() => {});
  }, [caseData?.public_code]);

  // ── Auto-print once fully rendered ────────────────────────────────────────
  useEffect(() => {
    if (!loading && !error && caseData && (qrSrc || !caseData.public_code)) {
      const tid = setTimeout(() => window.print(), 500);
      return () => clearTimeout(tid);
    }
  }, [loading, error, caseData, qrSrc]);

  // ── Loading / error states ─────────────────────────────────────────────────
  if (!hydrated || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-gray-500">Preparing PDF…</p>
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-red-500">{error ?? "Case not found."}</p>
      </div>
    );
  }

  // For minors: first word of name only (no surname)
  const rawName    = caseData.owner_name ?? "";
  const displayName = caseData.is_minor ? rawName.split(" ")[0] : rawName;

  const publicUrl = caseData.public_code
    ? `https://www.grassrootssports.live/sponsorships/${caseData.public_code}`
    : null;

  const totalCents = needs.length > 0
    ? needs.reduce((sum, n) => sum + n.qty * n.unit_cost_cents, 0)
    : caseData.target_cents;

  const fmtMoney = (cents: number) =>
    `${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })} ${caseData.currency}`;

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          @page { size: A4; margin: 18mm 20mm; }
        }
        body { font-family: system-ui, -apple-system, sans-serif; background: white; }
      `}</style>

      {/* ── Print / Close controls (screen only) ─────────────────────────── */}
      <div className="no-print fixed right-4 top-4 z-50 flex gap-2">
        <button
          onClick={() => window.print()}
          className="rounded-xl bg-[#1a5c2a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#145222] transition-colors"
        >
          Save as PDF
        </button>
        <button
          onClick={() => window.close()}
          className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          Close
        </button>
      </div>

      {/* ── Page body ─────────────────────────────────────────────────────── */}
      <div className="mx-auto max-w-[680px] px-8 py-10 text-gray-900">

        {/* Cover image */}
        {caseData.cover_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={caseData.cover_image_url}
            alt={caseData.title}
            className="mb-6 h-52 w-full rounded-xl object-cover"
          />
        )}

        {/* Title */}
        <h1 className="mb-1 text-[22px] font-bold leading-tight text-gray-900">{caseData.title}</h1>

        {/* Meta line */}
        <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
          {displayName && <span className="font-semibold text-gray-800">{displayName}</span>}
          {caseData.age_group && (
            <>
              <span className="text-gray-300">·</span>
              <span>{fmtAgeGroup(caseData.age_group)}</span>
            </>
          )}
          <span className="text-gray-300">·</span>
          <span className="capitalize">{caseData.sport}</span>
          {caseData.province && (
            <>
              <span className="text-gray-300">·</span>
              <span>{caseData.province}</span>
            </>
          )}
        </div>

        {/* Story */}
        {caseData.story && (
          <div className="mb-6">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-gray-400">Story</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">{caseData.story}</p>
          </div>
        )}

        {/* Needs table */}
        {needs.length > 0 && (
          <div className="mb-6">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-gray-400">What&apos;s Needed</h2>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="py-2 text-left font-semibold text-gray-700">Item</th>
                  <th className="w-14 py-2 text-center font-semibold text-gray-700">Qty</th>
                  <th className="w-32 py-2 text-right font-semibold text-gray-700">Amount</th>
                </tr>
              </thead>
              <tbody>
                {needs.map((n) => (
                  <tr key={n.id} className="border-b border-gray-100">
                    <td className="py-1.5 text-gray-800">{n.item}</td>
                    <td className="py-1.5 text-center text-gray-500">{n.qty}</td>
                    <td className="py-1.5 text-right text-gray-800">{fmtMoney(n.qty * n.unit_cost_cents)}</td>
                  </tr>
                ))}
                {totalCents != null && totalCents > 0 && (
                  <tr>
                    <td colSpan={2} className="pt-2 font-bold text-gray-900">Total needed</td>
                    <td className="pt-2 text-right font-bold text-[#1a5c2a]">{fmtMoney(totalCents)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer: GRS branding + QR code */}
        <div className="mt-8 flex items-end justify-between border-t border-gray-200 pt-6">
          <div>
            {/* GRS wordmark */}
            <div className="mb-1 flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded bg-[#1a5c2a]">
                <span className="text-[9px] font-black text-white">GRS</span>
              </div>
              <span className="text-sm font-bold text-[#1a5c2a]">GrassRoots Sports</span>
            </div>
            <p className="text-xs text-gray-500">Verified by GrassRoots Sports</p>
            {publicUrl && (
              <p className="mt-1 break-all text-[10px] text-gray-400">{publicUrl}</p>
            )}
          </div>

          {qrSrc && (
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrSrc} alt="QR code" className="h-24 w-24" />
              <p className="mt-1 text-[9px] text-gray-400">Scan to view online</p>
            </div>
          )}
        </div>

      </div>
    </>
  );
}
