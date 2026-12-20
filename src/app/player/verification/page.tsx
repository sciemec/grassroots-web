"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, ShieldCheck, Upload, Clock, CheckCircle2,
  XCircle, Camera, RefreshCw, Video, Copy, Check, Image as ImageIcon,
} from "lucide-react";
import { CameraPermissionHelp } from "@/components/ui/camera-permission-help";
import { useAuthStore } from "@/lib/auth-store";
import { QRProfileCard } from "@/components/ui/qr-profile-card";
import api from "@/lib/api";

type VerifStatus = "not_submitted" | "pending" | "flagged" | "approved" | "rejected";

interface VerificationData {
  status: VerifStatus;
  document_type: string | null;
  ai_confidence_score: number | null;
  admin_notes: string | null;
  created_at: string | null;
  reviewed_at: string | null;
  selfie_url: string | null;
  fee_paid: boolean;
}

const STATUS_CONFIG: Record<VerifStatus, { icon: typeof ShieldCheck; label: string; color: string; bg: string; desc: string }> = {
  not_submitted: {
    icon: ShieldCheck,
    label: "Not submitted",
    color: "text-gray-700",   // was text-muted-foreground (#c8edd0 mint — invisible on white bg)
    bg: "bg-gray-100",        // was bg-muted (rgba(255,255,255,0.06) — near-invisible on white bg)
    desc: "Submit a selfie and valid ID document to become a verified player. Verification increases trust with scouts.",
  },
  pending: {
    icon: Clock,
    label: "Under review",
    color: "text-yellow-600",
    bg: "bg-yellow-500/10",
    desc: "Your document has been submitted and is being reviewed by our team. This usually takes 1–2 business days.",
  },
  flagged: {
    icon: Clock,
    label: "Under review",
    color: "text-yellow-600",
    bg: "bg-yellow-500/10",
    desc: "Your document has been submitted and is being reviewed by our team. This usually takes 1–2 business days.",
  },
  approved: {
    icon: CheckCircle2,
    label: "Verified",
    color: "text-green-600",
    bg: "bg-green-500/10",
    desc: "Your identity is verified. Scouts can see your verified badge on your profile. Scan your QR code below.",
  },
  rejected: {
    icon: XCircle,
    label: "Rejected",
    color: "text-red-600",
    bg: "bg-red-500/10",
    desc: "Your submission was rejected. Please re-submit with a clearer selfie and document image.",
  },
};

const DOCUMENT_TYPES = [
  { value: "national_id", label: "Zimbabwe National ID" },
  { value: "passport", label: "Passport" },
  { value: "birth_certificate", label: "Birth Certificate" },
  { value: "school_id", label: "School ID Card" },
];

/**
 * Scale an image File down to at most maxPx on its longest side and
 * re-encode as JPEG at the given quality. PDFs and non-image types are
 * returned unchanged. Falls back to the original File on any error.
 */
async function compressImage(file: File, maxPx = 1600, quality = 0.8): Promise<File> {
  if (file.type === "application/pdf" || !file.type.startsWith("image/")) return file;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width: w, height: h } = img;
      if (Math.max(w, h) > maxPx) {
        if (w >= h) { h = Math.round(h * maxPx / w); w = maxPx; }
        else        { w = Math.round(w * maxPx / h); h = maxPx; }
      }
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d")?.drawImage(img, 0, 0, w, h);
      c.toBlob((blob) => {
        resolve(blob
          ? new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" })
          : file);
      }, "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

function PlayerVerificationPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const _hasHydrated = useAuthStore((s) => s._hasHydrated);
  const returnTo = searchParams?.get('return') ?? '/player/profile';

  const [verif, setVerif] = useState<VerificationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [docType, setDocType] = useState("national_id");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  // EcoCash payment state (Step 3 — submitted with the document)
  const [feeRef, setFeeRef] = useState<{ grs_reference: string; status: string; ecocash_txn_id: string | null } | null>(null);
  const [feeAmount, setFeeAmount] = useState<number>(1);
  const [feeInstructions, setFeeInstructions] = useState<string>("");
  const [ecocashNumber, setEcocashNumber] = useState<string>("");
  const [ecocashMerchantCode, setEcocashMerchantCode] = useState<string>("");
  const [loadingFeeRef, setLoadingFeeRef] = useState(false);
  const [feeRefError, setFeeRefError] = useState(false);
  const [txnId, setTxnId] = useState("");
  const [copied, setCopied] = useState(false);

  // Selfie state
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [selfieBlob, setSelfieBlob] = useState<Blob | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState("");

  const retryStatus = () => {
    setStatusError(false);
    setLoading(true);
    api.get("/verification/status")
      .then((res) => setVerif(res.data))
      .catch(() => setStatusError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!_hasHydrated) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent("/player/verification")}`); return; }
    api.get("/verification/status")
      .then((res) => setVerif(res.data))
      .catch(() => setStatusError(true))
      .finally(() => setLoading(false));
  }, [_hasHydrated, user, router]);

  const fetchFeeRef = () => {
    setFeeRefError(false);
    setLoadingFeeRef(true);
    api.get("/verification/fee/request")
      .then((res) => {
        setFeeAmount(res.data.amount_usd ?? 1);
        setFeeInstructions(res.data.instructions ?? "");
        setEcocashNumber(res.data.ecocash_number ?? "");
        setEcocashMerchantCode(res.data.ecocash_merchant_code ?? "");
        if (res.data.fee_paid) {
          setVerif((v) => v ? { ...v, fee_paid: true } : v);
        } else if (res.data.data) {
          const ref = res.data.data;
          setFeeRef(ref);
          // Pre-populate txnId if the player already submitted one (e.g. retry after failed upload)
          if (ref.ecocash_txn_id) setTxnId(ref.ecocash_txn_id);
        }
      })
      .catch(() => setFeeRefError(true))
      .finally(() => setLoadingFeeRef(false));
  };

  // Fetch the GRS reference code when the fee is not yet paid.
  useEffect(() => {
    if (!_hasHydrated || !user || verif?.fee_paid) return;
    if (verif?.status === undefined) return;
    fetchFeeRef();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_hasHydrated, user, verif?.fee_paid, verif?.status]);

  // Stop camera on unmount
  useEffect(() => {
    return () => { streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const copyRef = async () => {
    if (!feeRef?.grs_reference) return;
    await navigator.clipboard.writeText(feeRef.grs_reference).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const startCamera = async () => {
    setCameraError("");
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        });
      } catch (e) {
        const name = e instanceof DOMException ? e.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") throw e;
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
      setCameraActive(true);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      const msg  = err instanceof Error ? err.message.toLowerCase() : "";
      const isDenied  = name === "NotAllowedError" || name === "PermissionDeniedError" || msg.includes("permission") || msg.includes("notallowed") || msg.includes("denied");
      const isNotFound = name === "NotFoundError" || name === "DevicesNotFoundError" || msg.includes("notfound") || msg.includes("devices");
      if (isDenied)        setCameraError("permission denied");
      else if (isNotFound) setCameraError("No camera found on this device.");
      else                 setCameraError("Could not open camera. Try a different browser or check your camera settings.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const capturePhoto = () => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    // Scale down to at most 1600 px on the long side before encoding
    const MAX_PX = 1600;
    let w = video.videoWidth, h = video.videoHeight;
    if (Math.max(w, h) > MAX_PX) {
      if (w >= h) { h = Math.round(h * MAX_PX / w); w = MAX_PX; }
      else        { w = Math.round(w * MAX_PX / h); h = MAX_PX; }
    }
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")?.drawImage(video, 0, 0, w, h);
    canvas.toBlob((blob) => {
      if (!blob) {
        // canvas.toBlob can return null in rare cases (empty canvas, OOM)
        setCameraError("Could not capture the photo. Please try again.");
        return;
      }
      setSelfieBlob(blob);
      setSelfiePreview(canvas.toDataURL("image/jpeg"));
      stopCamera();
    }, "image/jpeg", 0.8);
  };

  const retakeSelfie = () => {
    setSelfieBlob(null);
    setSelfiePreview(null);
    // Do not auto-start camera — let the player choose camera or gallery again
  };

  /** Pick a selfie from the device gallery instead of the camera. */
  const handleSelfieFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    // Reset so the same file can be re-picked after a retake
    e.target.value = "";
    setCameraError("");
    try {
      const compressed = await compressImage(f);
      setSelfieBlob(compressed);
      const reader = new FileReader();
      reader.onload = (ev) => setSelfiePreview(ev.target?.result as string);
      reader.readAsDataURL(compressed);
    } catch {
      setCameraError("Could not load that photo. Please try another.");
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setSubmitError("File is too large. Maximum size is 10MB. Please use a smaller image.");
      return;
    }
    setSubmitError("");
    const compressed = await compressImage(f);
    setFile(compressed);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(compressed));
  };

  const clearFile = () => {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setSubmitError("");
  };

  const submit = async () => {
    if (!file || !selfieBlob) return;
    if (!feePaid && txnId.trim().length < 6) {
      setSubmitError("Please enter your EcoCash transaction ID (at least 6 characters) in Step 3.");
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    const formData = new FormData();
    formData.append("document_type", docType);
    formData.append("document", file);
    formData.append("selfie_image", selfieBlob, "selfie.jpg");
    if (!(verif?.fee_paid ?? false) && txnId.trim()) {
      formData.append("ecocash_txn_id", txnId.trim());
    }
    try {
      // Use a 120 s timeout — the global api instance has 15 s which is too short for image uploads.
      const res = await api.post("/verification/submit", formData, { timeout: 120_000 });
      const returnedStatus = (res.data.status as VerifStatus) ?? "pending";
      setSubmitted(true);
      setVerif((v) => v ? { ...v, status: returnedStatus, document_type: docType, created_at: new Date().toISOString() } : v);
    } catch (e: unknown) {
      const err = e as {
        code?: string;
        message?: string;
        response?: { status?: number; data?: { message?: string; errors?: Record<string, string[]> } };
      };
      if (err.code === "ECONNABORTED" || err.message?.toLowerCase().includes("timeout")) {
        setSubmitError("The upload took too long. Check your connection and try again.");
      } else if (err.response?.status === 413) {
        setSubmitError("That photo is too large. Try a smaller one.");
      } else {
        const data = err.response?.data;
        const fieldErrors = data?.errors;
        if (fieldErrors) {
          // Show each field's first message, joined — e.g. "The document field is required."
          const msg = Object.values(fieldErrors).map((msgs) => msgs[0]).filter(Boolean).join(" ");
          setSubmitError(msg || data?.message || "Failed to submit. Please try again.");
        } else {
          setSubmitError(data?.message ?? "Failed to submit. Please try again.");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="mx-auto max-w-xl space-y-4">
          <div className="h-8 w-40 animate-pulse rounded-lg bg-muted" />
          <div className="h-32 animate-pulse rounded-xl bg-muted" />
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  // Fail-closed: never show the form until fee_paid is confirmed from a successful API response.
  if (statusError) {
    return (
      <div className="p-6 bg-white">
        <div className="mx-auto max-w-xl">
          <div className="mb-8 flex items-center gap-3">
            <Link href="/player" className="rounded-lg p-1.5 hover:bg-gray-100 transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-2xl font-bold text-gray-900">Identity Verification</h1>
          </div>
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-8 text-center">
            <XCircle className="mx-auto mb-3 h-10 w-10 text-destructive" />
            <p className="font-semibold text-destructive">Could not load verification status</p>
            <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
            <button
              type="button"
              onClick={retryStatus}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const status = verif?.status ?? "not_submitted";
  const feePaid = verif?.fee_paid ?? false;
  const cfg = STATUS_CONFIG[status];
  const StatusIcon = cfg.icon;
  const canSubmit = !!file && !!selfieBlob && !submitting && (feePaid || txnId.trim().length >= 6);

  return (
    <div className="p-6 bg-white">
      <div className="mx-auto max-w-xl">

        {/* Header */}
        <div className="mb-8 flex items-center gap-3">
          <Link href="/player" className="rounded-lg p-1.5 hover:bg-gray-100 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Identity Verification</h1>
            <p className="text-sm text-muted-foreground">Get verified to increase scout trust</p>
          </div>
        </div>

        {/* Status card */}
        <div className={`mb-6 rounded-xl border p-5 ${cfg.bg}`}>
          <div className="flex items-center gap-3">
            <StatusIcon className={`h-6 w-6 flex-shrink-0 ${cfg.color}`} />
            <div>
              <p className={`font-semibold ${cfg.color}`}>{cfg.label}</p>
              <p className="mt-0.5 text-sm text-gray-600">{cfg.desc}</p>
            </div>
          </div>
          {verif?.admin_notes && (
            <div className="mt-3 rounded-lg bg-background/60 px-3 py-2 text-sm text-muted-foreground">
              <span className="font-medium">Admin note:</span> {verif.admin_notes}
            </div>
          )}
          {verif?.created_at && status === "pending" && (
            <p className="mt-2 text-xs text-muted-foreground">
              Submitted {new Date(verif.created_at).toLocaleDateString("en-ZW", { day: "numeric", month: "long", year: "numeric" })} · Expected review: 1–2 business days
            </p>
          )}
          {verif != null && verif.ai_confidence_score !== null && status === "approved" && (
            <p className="mt-2 text-xs text-green-700 font-medium">
              Identity match: {Math.round((verif.ai_confidence_score ?? 0) * 100)}%
            </p>
          )}
          {verif?.reviewed_at && (
            <p className="mt-2 text-xs text-muted-foreground">
              Reviewed {new Date(verif.reviewed_at).toLocaleDateString("en-ZW", { day: "numeric", month: "long", year: "numeric" })}
            </p>
          )}
        </div>

        {/* QR Card — shown when approved */}
        {status === "approved" && user && (
          <div className="mb-6">
            <QRProfileCard
              playerId={String(user.id)}
              playerName={user.name}
              ageGroup={user.age_group}
              province={user.province}
              selfieUrl={verif?.selfie_url ?? undefined}
            />
          </div>
        )}

        {/* Why verify section */}
        <div className="mb-6 rounded-xl border bg-white p-5">
          <h2 className="mb-3 font-semibold text-gray-900">Why verify?</h2>
          <ul className="space-y-2">
            {[
              { icon: ShieldCheck,  text: "Get a trusted account badge" },
              { icon: CheckCircle2, text: "Get your account seen by scouts and sponsors" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-gray-700">
                <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Submission form — Steps 1, 2, 3 always visible for not_submitted/rejected */}
        {(status === "not_submitted" || status === "rejected") && !submitted && (
          <div className="space-y-4">

            {/* Step 1 — Selfie */}
            <div className="rounded-xl border bg-card p-5">
              <input
                ref={selfieInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelfieFile}
                className="sr-only"
              />
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">1</span>
                <h2 className="font-semibold text-white">Take a selfie <span className="text-destructive">*</span></h2>
                <span className="ml-auto text-xs text-muted-foreground">Required</span>
              </div>

              {selfiePreview ? (
                <div className="flex flex-col items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selfiePreview} alt="Your selfie" className="h-48 w-48 rounded-full object-cover border-4 border-primary/30" />
                  <button type="button" onClick={retakeSelfie} className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                    <RefreshCw className="h-3.5 w-3.5" /> Retake selfie
                  </button>
                </div>
              ) : cameraActive ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="relative overflow-hidden rounded-full border-4 border-primary/40 h-48 w-48">
                    <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover scale-x-[-1]" />
                  </div>
                  <canvas ref={canvasRef} className="sr-only" />
                  <button type="button" onClick={capturePhoto} className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors">
                    <Camera className="h-4 w-4" /> Take Photo
                  </button>
                  <button type="button" onClick={stopCamera} className="text-xs text-muted-foreground hover:underline">Cancel</button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 py-4">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
                    <Video className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <p className="text-center text-sm text-muted-foreground">We need a photo of your face to match against your ID document.</p>
                  {cameraError && cameraError.includes("permission") ? (
                    <>
                      <CameraPermissionHelp onRetry={startCamera} />
                      <button type="button" onClick={() => selfieInputRef.current?.click()} className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20 transition-colors">
                        <ImageIcon className="h-4 w-4" /> Choose a photo
                      </button>
                    </>
                  ) : cameraError ? (
                    <>
                      <p className="text-center text-sm text-destructive">{cameraError}</p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button type="button" onClick={startCamera} className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20 transition-colors">
                          <Camera className="h-4 w-4" /> Try Again
                        </button>
                        <button type="button" onClick={() => selfieInputRef.current?.click()} className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20 transition-colors">
                          <ImageIcon className="h-4 w-4" /> Choose a photo
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap justify-center gap-2">
                      <button type="button" onClick={startCamera} className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20 transition-colors">
                        <Camera className="h-4 w-4" /> Open Camera
                      </button>
                      <button type="button" onClick={() => selfieInputRef.current?.click()} className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20 transition-colors">
                        <ImageIcon className="h-4 w-4" /> Choose a photo
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 2 — Document */}
            <div className="rounded-xl border bg-card p-5">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">2</span>
                <h2 className="font-semibold text-white">
                  {status === "rejected" ? "Re-submit document" : "Upload ID document"} <span className="text-destructive">*</span>
                </h2>
              </div>

              <div className="mb-4">
                <label className="mb-1.5 block text-sm font-medium text-white">Document type</label>
                <div className="grid grid-cols-2 gap-2">
                  {DOCUMENT_TYPES.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDocType(value)}
                      className={`rounded-xl border p-3 text-left text-sm font-medium transition-all ${
                        docType === value ? "border-primary bg-primary/5 text-primary" : "border-muted text-white hover:bg-muted"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-4">
                <label className="mb-1.5 block text-sm font-medium text-white">Document photo</label>
                <label className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 transition-colors hover:bg-muted/40 ${preview ? "border-primary/40" : "border-muted"}`}>
                  <input type="file" accept="image/*,.pdf" onChange={handleFile} className="sr-only" />
                  {preview ? (
                    <div className="flex flex-col items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={preview} alt="Document preview" className="max-h-48 rounded-lg object-contain" />
                      <span className="text-xs text-primary font-medium">Tap to change photo</span>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="text-sm font-medium text-white">Tap to upload a photo</p>
                        <p className="text-xs text-muted-foreground">JPG, PNG, PDF · Max 10MB · Must be clearly readable</p>
                      </div>
                    </>
                  )}
                </label>
                {file && (
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-xs text-muted-foreground truncate">{file.name}</p>
                    <button type="button" onClick={clearFile} className="ml-2 flex-shrink-0 text-xs text-destructive hover:underline">Remove</button>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
                Your selfie and document are processed by AI and reviewed by our admin team. They are never shared with scouts or third parties. We only confirm identity — no data is stored beyond what is needed for verification.
              </div>
            </div>

            {/* Step 3 — Fee */}
            <div className="rounded-xl border bg-card p-5">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">3</span>
                <div>
                  <h2 className="font-semibold text-white">Pay $1 verification fee</h2>
                  <p className="text-xs text-muted-foreground">Paid once, valid for life — covers admin review cost</p>
                </div>
              </div>

              {feePaid ? (
                <div className="flex items-center gap-3 rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3">
                  <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-green-700">Fee paid ✓</p>
                    <p className="text-xs text-muted-foreground">Your verification fee is confirmed. Submit your documents below.</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Amount + EcoCash number + merchant code */}
                  <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-700">Amount</span>
                      <span className="text-sm font-bold text-amber-900">${feeAmount}</span>
                    </div>
                    {ecocashNumber && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-700">GRS EcoCash number</span>
                        <span className="text-sm font-mono font-semibold text-amber-900">{ecocashNumber}</span>
                      </div>
                    )}
                    {ecocashMerchantCode && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-700">Merchant code</span>
                        <span className="text-sm font-mono font-semibold text-amber-900">{ecocashMerchantCode}</span>
                      </div>
                    )}
                  </div>

                  {/* Numbered steps */}
                  <div className="mb-4 space-y-2.5">
                    {[
                      "Dial *151# on your phone",
                      `Send $${feeAmount} to ${ecocashNumber || "the GRS EcoCash number"} — use ${feeRef?.grs_reference ?? "your GRS reference"} as the payment description`,
                      "Paste the transaction ID from your EcoCash SMS confirmation below",
                    ].map((step, i) => (
                      <div key={i} className="flex items-start gap-3 text-sm text-muted-foreground">
                        <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-xs font-bold text-amber-700">
                          {i + 1}
                        </span>
                        {step}
                      </div>
                    ))}
                  </div>

                  <p className="mb-4 text-xs italic text-muted-foreground">
                    $1 keeps GRS running and keeps every card genuine.
                  </p>

                  {/* Reference code — with retry on error */}
                  {loadingFeeRef ? (
                    <div className="mb-4 flex items-center justify-center gap-2 py-2">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <span className="text-xs text-muted-foreground">Loading your reference code…</span>
                    </div>
                  ) : feeRefError && !feeRef ? (
                    <div className="mb-4 flex items-center justify-between rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
                      <p className="text-sm text-destructive">Could not load reference code.</p>
                      <button
                        type="button"
                        onClick={fetchFeeRef}
                        className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry
                      </button>
                    </div>
                  ) : feeRef ? (
                    <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
                      <p className="text-xs font-semibold text-amber-700 mb-1">Your GRS reference code</p>
                      <div className="flex items-center gap-2">
                        <span className="flex-1 rounded-lg bg-background border px-3 py-2 text-lg font-mono font-bold tracking-widest text-center">
                          {feeRef.grs_reference}
                        </span>
                        <button type="button" onClick={copyRef} className="rounded-lg border p-2 hover:bg-muted transition-colors" title="Copy reference">
                          {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Transaction ID input */}
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-white">
                      EcoCash transaction ID <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="text"
                      value={txnId}
                      onChange={(e) => { setTxnId(e.target.value); setSubmitError(""); }}
                      placeholder="e.g. FT26AB1234567"
                      className="w-full rounded-xl border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">Found in your EcoCash SMS confirmation. At least 6 characters.</p>
                  </div>
                </>
              )}
            </div>

            {/* Submit requirements checklist */}
            <div className="rounded-xl border bg-card px-4 py-3 space-y-1.5">
              <div className={`flex items-center gap-2 text-xs ${selfieBlob ? "text-green-600" : "text-muted-foreground"}`}>
                {selfieBlob ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                Selfie photo
              </div>
              <div className={`flex items-center gap-2 text-xs ${file ? "text-green-600" : "text-muted-foreground"}`}>
                {file ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                ID document photo
              </div>
              {!feePaid && (
                <div className={`flex items-center gap-2 text-xs ${txnId.trim().length >= 6 ? "text-green-600" : "text-muted-foreground"}`}>
                  {txnId.trim().length >= 6 ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  EcoCash transaction ID
                </div>
              )}
            </div>

            {submitError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              {submitting ? "Submitting…" : feePaid ? "Submit for verification" : "Pay & submit for verification"}
            </button>
          </div>
        )}

        {/* Submitted success */}
        {submitted && (
          <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-5 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-green-500" />
            <p className="font-semibold text-green-700">
              {verif?.status === "approved" ? "Identity verified!" : "Document submitted!"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {verif?.status === "approved"
                ? "Your identity has been verified. Your verified badge is now active on your profile."
                : verif?.status === "flagged"
                ? "Our team will review your document manually. This usually takes 1–2 business days."
                : "Our team will review it within 1–2 business days. You\u2019ll receive a notification once it\u2019s processed."}
            </p>
            <Link href={returnTo} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors">
              Back to profile
            </Link>
          </div>
        )}

        {status === "approved" && (
          <div className="text-center">
            <Link href={returnTo} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors">
              Back to profile
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PlayerVerificationPage() {
  return (
    <Suspense>
      <PlayerVerificationPageInner />
    </Suspense>
  );
}
