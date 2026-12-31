"use client";

import { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft, Loader2, Gift, ShieldAlert, CheckCircle2, EyeOff,
  Play, AlertTriangle, Phone, Mail,
  Eye, ChevronDown, ChevronUp, Download, Copy, Check, Link2,
} from "lucide-react";
import { toPng } from "html-to-image";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import { PublicCardPreview, PublicPreview } from "@/components/gift-cards/PublicCardPreview";

// ── Types ────────────────────────────────────────────────────────────────────

interface Video {
  id: string;
  title: string | null;
  thumbnail_url: string | null;
  r2_url: string | null;
  duration_seconds: number | null;
}

interface Pledge {
  id: string;
  sponsor_name: string;
  sponsor_email: string | null;
  amount_cents: number;
  message: string | null;
  status: "pledged" | "received";
  received_at: string | null;
}

interface GuardianInfo {
  whatsapp: string | null;
  email: string | null;
}

interface AdminCard {
  id: string;
  public_code: string;
  player_user_id: string;
  status: string;
  first_name: string;
  age: number | null;
  is_minor: boolean;
  position: string | null;
  province: string | null;
  photo_url: string | null;
  goal_text: string | null;
  level_cents: number;
  level_label: string | null;
  received_cents: number;
  submitted_at: string | null;
  published_at: string | null;
  closes_at: string | null;
  funded_at: string | null;
  admin_approved_at: string | null;
  minor_parent_confirmed: boolean;
  hidden_reason: string | null;
  delivery_proof_at: string | null;
  player_dob: string | null;
  guardian_info: GuardianInfo | null;
  selected_videos: Video[];
  pledges: Pledge[];
  engagement: { total_views: number; unique_visitors: number; button_taps: number };
  // Payee
  payee_type: string | null;
  payee_type_label: string | null;
  payee_name: string | null;
  payee_provider: string | null;
  payee_account_number: string | null;
  payee_verified: boolean;
  payee_verified_at: string | null;
  // Public preview payload + share caption (added by backend)
  public_preview: PublicPreview | null;
  share_caption: string | null;
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminGiftCardDetailPage() {
  const params = useParams();
  const id     = params?.id as string | undefined;
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [card, setCard]               = useState<AdminCard | null>(null);
  const [loading, setLoading]         = useState(true);
  const [notFound, setNotFound]       = useState(false);

  // Minor guard tick
  const [parentConfirmed, setParentConfirmed] = useState(false);

  // Preview
  const [previewOpen, setPreviewOpen]     = useState(true);
  const [downloading, setDownloading]     = useState(false);
  const [copiedLink, setCopiedLink]       = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  // Actions
  const [approving, setApproving]     = useState(false);
  const [hiding, setHiding]           = useState(false);
  const [hideReason, setHideReason]   = useState("");
  const [showHideForm, setShowHideForm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionOk, setActionOk]       = useState<string | null>(null);
  const [verifying, setVerifying]     = useState(false);
  const [verifyNote, setVerifyNote]   = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || user.role !== "admin") { router.push("/login"); return; }
    if (id) load();
  }, [hasHydrated, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const downloadPng = async () => {
    if (!previewRef.current || !card?.public_preview) return;
    setDownloading(true);

    const node = previewRef.current;
    const photoUrl = card.public_preview.photo_url;

    // Find the photo img (marked with data-preview-photo) and try to swap its
    // src to a data URL so html-to-image can inline it without CORS issues.
    const photoImg = photoUrl
      ? node.querySelector<HTMLImageElement>("img[data-preview-photo]")
      : null;
    let didPatch = false;

    if (photoImg && photoUrl) {
      try {
        const res = await fetch(photoUrl);
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        photoImg.src = dataUrl;
        didPatch = true;
      } catch {
        // No CORS on the image host — hide the img so the green placeholder
        // shows in the PNG instead of a broken/blank image.
        photoImg.style.display = "none";
      }
    }

    try {
      const w = node.offsetWidth || 360;
      const dataUrl = await toPng(node, {
        pixelRatio: 1080 / w,
        cacheBust: true,
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${card.public_code}.png`;
      a.click();
    } catch {
      // silent — preview is still visible on screen
    } finally {
      // Restore the img to its original state
      if (photoImg) {
        if (didPatch) {
          photoImg.src = photoUrl!;
        } else {
          photoImg.style.display = "";
        }
      }
      setDownloading(false);
    }
  };

  const copyLink = () => {
    if (!card) return;
    navigator.clipboard.writeText(
      `https://grassrootssports.live/gift-cards/${card.public_code}`
    );
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const copyCaption = () => {
    if (!card?.share_caption) return;
    navigator.clipboard.writeText(card.share_caption);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 2000);
  };

  const load = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get(`/admin/gift-cards/${id}`);
      setCard(res.data);
    } catch (e: unknown) {
      if ((e as { response?: { status?: number } })?.response?.status === 404) setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  const approve = async () => {
    if (!card) return;
    setApproving(true);
    setActionError(null);
    setActionOk(null);
    try {
      await api.post(`/admin/gift-cards/${card.id}/approve`, {
        minor_parent_confirmed: parentConfirmed,
      });
      setActionOk("Card is now live.");
      await load();
    } catch (err: unknown) {
      setActionError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not approve card."
      );
    } finally {
      setApproving(false);
    }
  };

  const hide = async () => {
    if (!card) return;
    setHiding(true);
    setActionError(null);
    setActionOk(null);
    try {
      await api.post(`/admin/gift-cards/${card.id}/hide`, { reason: hideReason || null });
      setActionOk("Card hidden.");
      setShowHideForm(false);
      await load();
    } catch (err: unknown) {
      setActionError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not hide card."
      );
    } finally {
      setHiding(false);
    }
  };

  const markReceived = async (pledgeId: string) => {
    if (!card) return;
    setActionError(null);
    setActionOk(null);
    try {
      await api.post(`/admin/gift-cards/${card.id}/pledges/${pledgeId}/received`);
      setActionOk("Pledge marked received.");
      await load();
    } catch (err: unknown) {
      setActionError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not update pledge."
      );
    }
  };

  const recordDelivery = async () => {
    if (!card) return;
    setActionError(null);
    setActionOk(null);
    try {
      await api.post(`/admin/gift-cards/${card.id}/delivery-proof`);
      setActionOk("Delivery proof recorded.");
      await load();
    } catch (err: unknown) {
      setActionError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not record delivery proof."
      );
    }
  };

  const verifyPayee = async () => {
    if (!card) return;
    setVerifying(true);
    setActionError(null);
    setActionOk(null);
    setVerifyNote(null);
    try {
      const res = await api.post(`/admin/gift-cards/${card.id}/verify-payee`);
      setActionOk("Payee verified.");
      if (res.data.verification_note) setVerifyNote(res.data.verification_note);
      await load();
    } catch (err: unknown) {
      setActionError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? "Could not verify payee."
      );
    } finally {
      setVerifying(false);
    }
  };

  if (!hasHydrated || loading) {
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
        <p className="text-sm text-gray-500">Card not found.</p>
        <button onClick={() => router.push("/admin/gift-cards")} className="mt-4 text-sm font-bold text-[#1a4329] underline">
          Back to list
        </button>
      </div>
    );
  }

  const isInReview    = card.status === "in_review";
  const isLive        = card.status === "live";
  const isClosedOrFunded = ["closed", "funded"].includes(card.status);

  return (
    <div className="min-h-screen bg-[#f4f2ee] pb-24">
      <div className="max-w-lg mx-auto px-4 pt-5 space-y-5">

        {/* Back + header */}
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/admin/gift-cards")} className="p-2 hover:bg-gray-100 rounded-xl">
            <ArrowLeft size={18} className="text-gray-600" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-black text-gray-900">{card.first_name}</h1>
            <p className="text-xs text-gray-400">
              {card.public_code} · {card.status.replace("_", " ").toUpperCase()}
              {card.is_minor && " · MINOR"}
            </p>
          </div>
          <Gift size={18} className="text-gray-400 shrink-0" />
        </div>

        {/* Action feedback */}
        {actionOk && (
          <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
            <CheckCircle2 size={14} className="text-green-500 shrink-0" />
            <p className="text-sm font-bold text-green-700">{actionOk}</p>
          </div>
        )}
        {verifyNote && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <AlertTriangle size={14} className="text-amber-500 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-700">{verifyNote}</p>
          </div>
        )}
        {actionError && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <AlertTriangle size={14} className="text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-600">{actionError}</p>
          </div>
        )}

        {/* Player details */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider">Player</h2>
          </div>
          <div className="px-5 py-4 grid grid-cols-2 gap-3">
            <Field label="Name" value={card.first_name} />
            <Field label="Age" value={card.age != null ? String(card.age) : "Unknown"} />
            {card.player_dob && <Field label="DOB (admin only)" value={card.player_dob} />}
            {card.position && <Field label="Position" value={card.position} />}
            {card.province && <Field label="Province" value={card.province} />}
            <Field label="Level" value={card.level_label ?? `$${card.level_cents / 100}`} />
          </div>
        </section>

        {/* Guardian info (minors) */}
        {card.is_minor && (
          <section className="bg-amber-50 border border-amber-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-amber-200 flex items-center gap-2">
              <ShieldAlert size={16} className="text-amber-600" />
              <h2 className="text-xs font-black text-amber-700 uppercase tracking-wider">Minor — Guardian Contact</h2>
            </div>
            {card.guardian_info ? (
              <div className="px-5 py-4 space-y-2">
                {card.guardian_info.whatsapp && (
                  <div className="flex items-center gap-2 text-sm text-gray-800">
                    <Phone size={14} className="text-amber-600 shrink-0" />
                    <span className="font-bold">{card.guardian_info.whatsapp}</span>
                  </div>
                )}
                {card.guardian_info.email && (
                  <div className="flex items-center gap-2 text-sm text-gray-800">
                    <Mail size={14} className="text-amber-600 shrink-0" />
                    <span>{card.guardian_info.email}</span>
                  </div>
                )}
                {card.minor_parent_confirmed && (
                  <div className="flex items-center gap-2 text-sm text-green-700 font-bold mt-2">
                    <CheckCircle2 size={14} />
                    Parent/guardian previously confirmed
                  </div>
                )}
              </div>
            ) : (
              <p className="px-5 py-4 text-sm text-amber-700">No active guardian link found for this player.</p>
            )}
          </section>
        )}

        {/* Goal */}
        {card.goal_text && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
            <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-2">Goal</h2>
            <p className="text-sm text-gray-800 leading-relaxed">{card.goal_text}</p>
          </section>
        )}

        {/* Selected videos */}
        {card.selected_videos.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider">Player-selected Videos</h2>
            </div>
            <div className="px-5 py-4 space-y-2">
              {card.selected_videos.map((v) => (
                <a
                  key={v.id}
                  href={v.r2_url ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 hover:border-gray-300 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
                    {v.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={v.thumbnail_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Play size={14} className="text-gray-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">{v.title ?? "Untitled"}</p>
                    {v.duration_seconds != null && (
                      <p className="text-xs text-gray-400">{Math.floor(v.duration_seconds / 60)}m {v.duration_seconds % 60}s</p>
                    )}
                  </div>
                  <Play size={14} className="text-gray-300 shrink-0" />
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Engagement */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
          <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3">Engagement</h2>
          <div className="grid grid-cols-3 gap-3 text-center">
            <EngStat label="Views" value={card.engagement.total_views} />
            <EngStat label="Unique" value={card.engagement.unique_visitors} />
            <EngStat label="Button taps" value={card.engagement.button_taps} />
          </div>
        </section>

        {/* ── Public card preview ── */}
        {card.public_preview && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Collapsible header */}
            <button
              onClick={() => setPreviewOpen((o) => !o)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Eye size={16} className="text-gray-500" />
                <h2 className="text-xs font-black text-gray-900 uppercase tracking-wider">
                  Public card preview
                </h2>
              </div>
              {previewOpen
                ? <ChevronUp size={16} className="text-gray-400" />
                : <ChevronDown size={16} className="text-gray-400" />}
            </button>

            {previewOpen && (
              <>
                {/* Action bar */}
                <div className="px-5 pb-4 border-t border-gray-100 pt-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={copyLink}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                    >
                      {copiedLink
                        ? <Check size={12} className="text-green-500" />
                        : <Link2 size={12} />}
                      {copiedLink ? "Copied!" : "Copy link"}
                    </button>

                    {card.share_caption && (
                      <button
                        onClick={copyCaption}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                      >
                        {copiedCaption
                          ? <Check size={12} className="text-green-500" />
                          : <Copy size={12} />}
                        {copiedCaption ? "Copied!" : "Copy caption"}
                      </button>
                    )}

                    <button
                      onClick={downloadPng}
                      disabled={downloading}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {downloading
                        ? <Loader2 size={12} className="animate-spin" />
                        : <Download size={12} />}
                      Download PNG
                    </button>
                  </div>
                  {!isLive && (
                    <p className="text-xs text-amber-600 mt-2">
                      Not live yet: the link on this image only works after you approve the card.
                    </p>
                  )}
                </div>

                {/* Preview — fixed 360 px wide so pixelRatio × 360 = 1080 */}
                <div className="border-t border-gray-100 bg-[#f4f2ee] py-4">
                  <div className="w-[360px] mx-auto">
                    <div ref={previewRef}>
                      <PublicCardPreview
                        preview={card.public_preview}
                        status={card.status}
                        showLink={isLive}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {/* ── Payee details ── */}
        {(card.payee_type || card.payee_name) && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider">Payee Details</h2>
              {card.payee_verified ? (
                <span className="flex items-center gap-1 text-xs font-bold text-green-600">
                  <CheckCircle2 size={12} /> Verified
                </span>
              ) : (
                <span className="text-xs font-bold text-amber-600">Not yet verified</span>
              )}
            </div>
            <div className="px-5 py-4 grid grid-cols-2 gap-3">
              {card.payee_type_label && <Field label="Type" value={card.payee_type_label} />}
              {card.payee_name       && <Field label="Name" value={card.payee_name} />}
              {card.payee_provider   && <Field label="Provider" value={card.payee_provider} />}
              {card.payee_account_number && (
                <Field label="Account" value={card.payee_account_number} />
              )}
              {card.payee_verified_at && (
                <p className="col-span-2 text-xs text-gray-400">
                  Verified {new Date(card.payee_verified_at).toLocaleDateString()}
                </p>
              )}
            </div>
            {!card.payee_verified && card.payee_account_number && (
              <div className="px-5 pb-5 space-y-3">
                {card.payee_type === "self" && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800">
                    <strong>Self-payment card.</strong> Before clicking Verify, confirm the name
                    above matches the identity-verified name on file for this player.
                  </div>
                )}
                <button
                  onClick={verifyPayee}
                  disabled={verifying}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
                >
                  {verifying && <Loader2 size={14} className="animate-spin" />}
                  Verify Payee
                </button>
              </div>
            )}
          </section>
        )}

        {/* ── Approval (in_review only) ── */}
        {isInReview && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-green-600" />
              <h2 className="text-xs font-black text-gray-900 uppercase tracking-wider">Approve Card</h2>
            </div>
            <div className="px-5 py-5 space-y-4">
              {/* Minor tick — required for minors */}
              {card.is_minor && !card.minor_parent_confirmed && (
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={parentConfirmed}
                    onChange={(e) => setParentConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#1a4329] shrink-0"
                  />
                  <span className="text-sm text-gray-800 leading-snug">
                    <strong>Parent/guardian confirmed</strong> they agree to this public card
                    appearing on the GrassRoots Sports platform.
                    <span className="block text-xs text-amber-600 mt-1">
                      Required before approving a minor&apos;s card.
                    </span>
                  </span>
                </label>
              )}
              {card.is_minor && card.minor_parent_confirmed && (
                <div className="flex items-center gap-2 text-sm text-green-700">
                  <CheckCircle2 size={14} />
                  Parent/guardian confirmed previously.
                </div>
              )}
              <p className="text-xs text-gray-400">
                Approving will set the card to <strong>live</strong>, publish it publicly, and start
                the 60-day fundraising window.
              </p>
              <button
                onClick={approve}
                disabled={approving || (card.is_minor && !card.minor_parent_confirmed && !card.minor_parent_confirmed)}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#1a4329] text-white font-black rounded-xl text-sm disabled:opacity-50"
              >
                {approving && <Loader2 size={14} className="animate-spin" />}
                Approve & Make Live
              </button>
            </div>
          </section>
        )}

        {/* ── Hide card (live or in_review) ── */}
        {(isInReview || isLive) && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
              <EyeOff size={16} className="text-red-500" />
              <h2 className="text-xs font-black text-gray-900 uppercase tracking-wider">Hide Card</h2>
            </div>
            <div className="px-5 py-5 space-y-3">
              {!showHideForm ? (
                <button
                  onClick={() => setShowHideForm(true)}
                  className="w-full py-2.5 border border-red-200 text-red-600 font-bold rounded-xl text-sm hover:bg-red-50 transition-colors"
                >
                  Hide this card
                </button>
              ) : (
                <>
                  <textarea
                    rows={3}
                    value={hideReason}
                    onChange={(e) => setHideReason(e.target.value)}
                    placeholder="Reason (optional — stored for audit trail)…"
                    className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-red-300/40 resize-none bg-gray-50"
                    maxLength={500}
                  />
                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowHideForm(false)}
                      className="flex-1 py-2.5 border border-gray-200 text-gray-600 font-bold rounded-xl text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={hide}
                      disabled={hiding}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-red-600 text-white font-bold rounded-xl text-sm disabled:opacity-50"
                    >
                      {hiding && <Loader2 size={14} className="animate-spin" />}
                      Confirm Hide
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {/* ── Pledges ── */}
        {card.pledges.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-xs font-black text-gray-400 uppercase tracking-wider">
                Pledges ({card.pledges.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-100">
              {card.pledges.map((p) => (
                <div key={p.id} className="px-5 py-3.5 flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900">{p.sponsor_name}</p>
                    {p.sponsor_email && (
                      <p className="text-xs text-gray-400">{p.sponsor_email}</p>
                    )}
                    {p.message && (
                      <p className="text-xs text-gray-500 mt-1 italic line-clamp-2">&ldquo;{p.message}&rdquo;</p>
                    )}
                    <p className="text-xs font-bold text-gray-700 mt-1">
                      ${(p.amount_cents / 100).toFixed(0)} ·{" "}
                      <span className={p.status === "received" ? "text-green-600" : "text-amber-600"}>
                        {p.status}
                      </span>
                    </p>
                  </div>
                  {p.status === "pledged" && isLive && (
                    <button
                      onClick={() => markReceived(p.id)}
                      className="shrink-0 px-3 py-1.5 text-xs font-bold bg-green-50 border border-green-200 text-green-700 rounded-lg hover:bg-green-100 transition-colors"
                    >
                      Mark received
                    </button>
                  )}
                  {p.status === "received" && (
                    <CheckCircle2 size={16} className="text-green-500 shrink-0 mt-0.5" />
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Delivery proof ── */}
        {isClosedOrFunded && (
          <section className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-5">
            {card.delivery_proof_at ? (
              <div className="flex items-center gap-2 text-sm text-green-700">
                <CheckCircle2 size={16} />
                <span>Delivery proof recorded on {new Date(card.delivery_proof_at).toLocaleDateString()}</span>
              </div>
            ) : (
              <>
                <p className="text-sm text-gray-700 mb-3">Record that the kit was delivered to the player.</p>
                <button
                  onClick={recordDelivery}
                  className="w-full py-2.5 bg-[#1a4329] text-white font-black rounded-xl text-sm"
                >
                  Record Delivery Proof
                </button>
              </>
            )}
          </section>
        )}

        {/* Spacer for bottom nav */}
        <div className="h-4" />
      </div>
    </div>
  );
}

// ── Helper components ─────────────────────────────────────────────────────────

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-sm font-bold text-gray-900 mt-0.5">{value}</p>
    </div>
  );
}

function EngStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-gray-50 rounded-xl py-3">
      <p className="text-lg font-black text-gray-900">{value}</p>
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mt-0.5">{label}</p>
    </div>
  );
}

