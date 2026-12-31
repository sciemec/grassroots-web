"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Film, Upload, Trash2, Play, X, Plus, Copy, Check,
  HardDrive, Tag, Clock, AlertCircle, ChevronRight, Loader2, WifiOff, Share2, Camera,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { Sidebar } from "@/components/layout/sidebar";
import { postToArena } from "@/lib/arena-poster";
import api from "@/lib/api";
import { getUploadStrategy, type UploadStrategyResult } from "@/lib/use-upload-strategy";
import { flushQueue } from "@/lib/upload-queue";
import { UploadGate } from "@/components/upload/UploadGate";

function round1(n: number) { return Math.round(n * 10) / 10; }

// ─── localStorage fallback ────────────────────────────────────────────────────

const LS_KEY = "grassroots_vault_videos";

// Adapts a user_media record from /media?context=vault into PlayerVideo shape
function adaptMediaToVideo(m: Record<string, unknown>): PlayerVideo {
  const meta = (m.metadata as Record<string, unknown>) ?? {};
  const sizeBytes = Number(m.size_bytes ?? 0);
  return {
    id:            String(m.id),
    title:         String(m.title ?? meta.description ?? "Untitled"),
    description:   meta.description ? String(meta.description) : undefined,
    r2_key:        String(m.r2_key ?? ""),
    tag:           (meta.tag as VideoTag) ?? "Skills",
    duration:      m.duration_seconds ? Number(m.duration_seconds) : undefined,
    size_mb:       sizeBytes > 0 ? Math.round((sizeBytes / (1024 * 1024)) * 10) / 10 : 0,
    thumbnail_url: m.thumbnail_url ? String(m.thumbnail_url) : undefined,
    video_url:     String(m.r2_url ?? ""),
    created_at:    String(m.created_at ?? ""),
  };
}


function loadLocalVideos(): PlayerVideo[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); } catch { return []; }
}

function saveLocalVideos(vids: PlayerVideo[]): void {
  try { localStorage.setItem(LS_KEY, JSON.stringify(vids)); } catch { /* quota */ }
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface PlayerVideo {
  id: string;
  title: string;
  description?: string;
  r2_key: string;
  tag: VideoTag;
  duration?: number;
  size_mb: number;
  thumbnail_url?: string;
  video_url: string;
  created_at: string;
}

interface StorageInfo {
  used_mb: number;
  limit_mb: number;
}

type VideoTag = "Goals" | "Skills" | "Assists" | "Defending" | "Full Match";

const TAG_COLORS: Record<VideoTag, string> = {
  Goals:       "bg-green-500/20 text-green-400 border-green-500/30",
  Skills:      "bg-blue-500/20 text-blue-400 border-blue-500/30",
  Assists:     "bg-amber-500/20 text-amber-400 border-amber-500/30",
  Defending:   "bg-red-500/20 text-red-400 border-red-500/30",
  "Full Match":"bg-purple-500/20 text-purple-400 border-purple-500/30",
};

const TAG_OPTIONS: VideoTag[] = ["Goals", "Skills", "Assists", "Defending", "Full Match"];

const TAG_STYLE: Record<VideoTag, { color: string; bg: string }> = {
  Goals:        { color: "#166534", bg: "#dcfce7" },
  Skills:       { color: "#1e40af", bg: "#dbeafe" },
  Assists:      { color: "#92400e", bg: "#fef3c7" },
  Defending:    { color: "#9f1239", bg: "#ffe4e6" },
  "Full Match": { color: "#581c87", bg: "#f3e8ff" },
};

function timeAgoVault(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30)  return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDuration(seconds?: number): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatSize(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb.toFixed(1)} MB`;
}

function StorageBar({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min((used / limit) * 100, 100);
  const color =
    pct > 90 ? "bg-red-500" : pct > 70 ? "bg-amber-500" : "bg-green-500";
  return (
    <div className="rounded-xl border border-[#f0b429]/15 bg-card/60 p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <HardDrive className="h-4 w-4" />
          <span>Storage</span>
        </div>
        <span className="text-xs text-muted-foreground">
          {formatSize(used)} / {formatSize(limit)}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {(100 - pct).toFixed(0)}% remaining
      </p>
    </div>
  );
}

// ─── Upload Form ──────────────────────────────────────────────────────────────

interface UploadState {
  file: File | null;
  title: string;
  tag: VideoTag;
  description: string;
  progress: number;
  uploading: boolean;
  error: string;
  dragging: boolean;
}

function UploadPanel({ onUploaded, localMode }: { onUploaded: (v: PlayerVideo) => void; localMode: boolean }) {
  const [state, setState] = useState<UploadState>({
    file: null, title: "", tag: "Skills", description: "",
    progress: 0, uploading: false, error: "", dragging: false,
  });
  const [gateProbing, setGateProbing]   = useState(false);
  const [gateStrategy, setGateStrategy] = useState<UploadStrategyResult | null>(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<UploadState>) =>
    setState((s) => ({ ...s, ...patch }));

  function acceptFile(file: File) {
    const allowed = ["video/mp4", "video/quicktime", "video/webm", "video/avi", "video/x-msvideo"];
    if (!allowed.includes(file.type)) {
      set({ error: "Only MP4, MOV, WebM or AVI files are accepted." });
      return;
    }
    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > 500) {
      set({ error: "File must be under 500 MB." });
      return;
    }
    set({ file, title: file.name.replace(/\.[^.]+$/, ""), error: "" });
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    set({ dragging: false });
    const file = e.dataTransfer.files[0];
    if (file) acceptFile(file);
  }

  async function doUpload() {
    if (!state.file || !state.title.trim()) {
      set({ error: "Please add a title." });
      return;
    }
    set({ uploading: true, error: "", progress: 0 });

    const file    = state.file;
    const sizeMb  = round1(file.size / (1024 * 1024));

    try {
      if (localMode) throw new Error("local");

      // Step 1 — get presigned PUT URL from Next.js
      set({ progress: 5 });
      const presignRes = await fetch("/api/upload/presigned", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          fileName:    file.name,
          contentType: file.type,
          source:      "vault",
        }),
      });
      if (!presignRes.ok) throw new Error("presign");
      const { uploadUrl, key, publicUrl: serverPublicUrl } = await presignRes.json() as { uploadUrl: string; key: string; publicUrl: string };

      // Step 2 — PUT file directly to R2 (progress via XHR for accurate %)
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) set({ progress: 10 + Math.round((e.loaded / e.total) * 80) });
        };
        xhr.onload  = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`r2:${xhr.status}`)));
        xhr.onerror = () => reject(new Error("r2:network"));
        xhr.send(file);
      });
      set({ progress: 92 });

      // Step 3 — save metadata to unified /media endpoint
      // Use publicUrl from the server (has access to R2_PUBLIC_URL) — never reconstruct client-side
      const publicUrl = serverPublicUrl || "";
      const res = await api.post("/media", {
        r2_key:     key,
        r2_url:     publicUrl,
        media_type: "video",
        title:      state.title,
        context:    "vault",
        visibility: "private",
        metadata: {
          tag:         state.tag,
          description: state.description || undefined,
        },
        size_bytes: state.file?.size,
      });
      const saved = res.data?.data ?? res.data;
      onUploaded(adaptMediaToVideo(saved as Record<string, unknown>));
      // Post to Arena feed (fire-and-forget)
      postToArena(
        `Added "${state.title}" to my Highlight Vault.`,
        { postType: "standard", activityType: "vault_upload", activityData: { tag: state.tag } },
      );
      set({ file: null, title: "", tag: "Skills", description: "", progress: 0, uploading: false, error: "" });
      if (inputRef.current) inputRef.current.value = "";

    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      // Fallback to localStorage when backend or R2 is unavailable
      if ((err as Error)?.message === "local" || (err as Error)?.message === "presign" || !status || status === 404 || status === 405 || status >= 500) {
        const localVideo: PlayerVideo = {
          id:          `local-${Date.now()}`,
          title:       state.title,
          description: state.description || undefined,
          r2_key:      "",
          tag:         state.tag,
          size_mb:     sizeMb,
          video_url:   "",
          created_at:  new Date().toISOString(),
        };
        onUploaded(localVideo);
        set({ file: null, title: "", tag: "Skills", description: "", progress: 0, uploading: false, error: "" });
        if (inputRef.current) inputRef.current.value = "";
        return;
      }
      const errData = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data;
      const fieldError = errData?.errors ? Object.values(errData.errors).flat()[0] : undefined;
      const msg = fieldError ?? errData?.message ?? "Upload failed. Please try again.";
      set({ uploading: false, error: msg });
    }
  }

  async function handleUpload() {
    if (!state.file || !state.title.trim()) { set({ error: "Please add a title." }); return; }
    setGateProbing(true);
    try {
      const strategy = await getUploadStrategy();
      setGateProbing(false);
      if (strategy.mode === "live") {
        void doUpload();
      } else {
        setGateStrategy(strategy);
      }
    } catch {
      setGateProbing(false);
      void doUpload(); // probe failed — attempt anyway
    }
  }

  return (
    <div className="rounded-xl border border-[#f0b429]/15 bg-card/60 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-accent/70">
        <Upload className="h-4 w-4" /> Upload Highlight
      </h2>

      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); set({ dragging: true }); }}
        onDragLeave={() => set({ dragging: false })}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`mb-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed py-8 transition-colors ${
          state.dragging
            ? "border-primary bg-primary/10"
            : "border-[#f0b429]/25 hover:border-primary/50 hover:bg-[#f0b429]/5"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/avi,video/x-msvideo"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) acceptFile(f); }}
        />
        {state.file ? (
          <>
            <Film className="mb-2 h-8 w-8 text-primary" />
            <p className="text-sm font-medium text-[#f0b429]">{state.file.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatSize(state.file.size / (1024 * 1024))}
            </p>
          </>
        ) : (
          <>
            <Upload className="mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Drag &amp; drop or click to select
            </p>
            <p className="text-xs text-muted-foreground">MP4, MOV, WebM, AVI · max 500 MB</p>
          </>
        )}
      </div>

      {/* Record short clip */}
      <div className="my-3 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-[#f0b429]/10" />
        <span>or</span>
        <div className="h-px flex-1 bg-[#f0b429]/10" />
      </div>
      <button
        onClick={() => setShowRecorder(true)}
        className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg border border-[#f0b429]/20 px-4 py-2.5 text-sm font-semibold text-[#f0b429] transition-colors hover:bg-[#f0b429]/5"
      >
        <Camera className="h-4 w-4" /> Record Short Clip (max 60s)
      </button>

      {showRecorder && (
        <RecordClipModal
          onRecorded={(file) => { acceptFile(file); setShowRecorder(false); }}
          onClose={() => setShowRecorder(false)}
        />
      )}

      {state.error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {state.error}
        </div>
      )}

      {/* Fields */}
      <div className="space-y-3">
        <input
          type="text"
          placeholder="Video title *"
          value={state.title}
          onChange={(e) => set({ title: e.target.value })}
          className="w-full rounded-lg border border-[#f0b429]/15 bg-background px-3 py-2.5 text-sm text-[#f0b429] placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />

        <select
          value={state.tag}
          onChange={(e) => set({ tag: e.target.value as VideoTag })}
          className="w-full rounded-lg border border-[#f0b429]/15 bg-background px-3 py-2.5 text-sm text-[#f0b429] focus:border-primary focus:outline-none"
        >
          {TAG_OPTIONS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        <textarea
          placeholder="Description (optional)"
          value={state.description}
          onChange={(e) => set({ description: e.target.value })}
          rows={2}
          className="w-full resize-none rounded-lg border border-[#f0b429]/15 bg-background px-3 py-2.5 text-sm text-[#f0b429] placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
      </div>

      {/* Progress */}
      {state.uploading && (
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>Uploading…</span>
            <span>{state.progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-200"
              style={{ width: `${state.progress}%` }}
            />
          </div>
        </div>
      )}

      {gateProbing || gateStrategy ? (
        <div className="mt-4">
          <UploadGate
            strategy={gateStrategy}
            probing={gateProbing}
            onForceUpload={() => { setGateStrategy(null); flushQueue(); void doUpload(); }}
            onQueue={() => {
              setGateStrategy(null);
              set({ error: "Connection too weak for video upload. Connect to WiFi and tap Upload again." });
            }}
          />
        </div>
      ) : (
        <button
          onClick={handleUpload}
          disabled={state.uploading || !state.file}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {state.uploading ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> Uploading…</>
          ) : gateProbing ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> Checking connection…</>
          ) : (
            <><Upload className="h-4 w-4" /> Upload Video</>
          )}
        </button>
      )}
    </div>
  );
}

// ─── Record Clip Modal ────────────────────────────────────────────────────────

const MAX_RECORD_SECONDS = 60;

function RecordClipModal({
  onRecorded,
  onClose,
}: {
  onRecorded: (file: File) => void;
  onClose: () => void;
}) {
  const [phase, setPhase]         = useState<"idle" | "recording" | "done">("idle");
  const [secondsLeft, setSeconds] = useState(MAX_RECORD_SECONDS);
  const [error, setError]         = useState("");

  const streamRef   = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef   = useRef<Blob[]>([]);
  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimerRef= useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewRef  = useRef<HTMLVideoElement>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      timerRef.current && clearInterval(timerRef.current);
      stopTimerRef.current && clearTimeout(stopTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function startRecording() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (previewRef.current) {
        previewRef.current.srcObject = stream;
        previewRef.current.play().catch(() => {});
      }

      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "video/webm" });
        const file = new File([blob], `clip-${Date.now()}.webm`, { type: "video/webm" });
        onRecorded(file);
      };

      recorder.start(100); // collect chunks every 100ms
      setPhase("recording");
      setSeconds(MAX_RECORD_SECONDS);

      // Countdown tick
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s <= 1) {
            timerRef.current && clearInterval(timerRef.current);
            return 0;
          }
          return s - 1;
        });
      }, 1000);

      // Auto-stop at 60s
      stopTimerRef.current = setTimeout(() => {
        stopRecording();
      }, MAX_RECORD_SECONDS * 1000);

    } catch {
      setError("Camera access denied. Please allow camera and microphone permissions.");
    }
  }

  function stopRecording() {
    timerRef.current && clearInterval(timerRef.current);
    stopTimerRef.current && clearTimeout(stopTimerRef.current);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setPhase("done");
  }

  // SVG ring progress
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const progress = phase === "recording" ? secondsLeft / MAX_RECORD_SECONDS : 1;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 9000,
        background: "rgba(0,0,0,0.85)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#111", borderRadius: 16, padding: 24,
          width: "min(380px, 95vw)", display: "flex", flexDirection: "column", gap: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ color: "#f0b429", fontWeight: 700, fontSize: 14 }}>
            Record Clip
          </span>
          <button
            onClick={onClose}
            style={{ background: "rgba(255,255,255,0.1)", border: "none", borderRadius: "50%",
              width: 28, height: 28, color: "#fff", cursor: "pointer", fontSize: 16,
              display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            ×
          </button>
        </div>

        {/* Live preview */}
        <video
          ref={previewRef}
          muted
          playsInline
          style={{ width: "100%", borderRadius: 10, background: "#000",
            aspectRatio: "16/9", objectFit: "cover" }}
        />

        {/* Countdown ring */}
        {phase === "recording" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <svg width={70} height={70}>
              <circle cx={35} cy={35} r={radius}
                fill="none" stroke="#333" strokeWidth={4} />
              <circle cx={35} cy={35} r={radius}
                fill="none" stroke="#f0b429" strokeWidth={4}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                transform="rotate(-90 35 35)" />
              <text x={35} y={40} textAnchor="middle"
                fill="#fff" fontSize={14} fontWeight={700}>
                {secondsLeft}s
              </text>
            </svg>
            <span style={{ color: "#f0b429", fontSize: 12, fontWeight: 600 }}>
              Recording… tap Stop when done
            </span>
          </div>
        )}

        {error && (
          <p style={{ color: "#f87171", fontSize: 12, textAlign: "center" }}>{error}</p>
        )}

        {/* Controls */}
        {phase === "idle" && (
          <button
            onClick={startRecording}
            style={{ background: "#1a5c2a", color: "#f0b429", border: "none", borderRadius: 10,
              padding: "12px", fontWeight: 700, fontSize: 14, cursor: "pointer", display: "flex",
              alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <Camera size={16} /> Start Recording
          </button>
        )}
        {phase === "recording" && (
          <button
            onClick={stopRecording}
            style={{ background: "#dc2626", color: "#fff", border: "none", borderRadius: 10,
              padding: "12px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
          >
            Stop &amp; Use Clip
          </button>
        )}
        {phase === "done" && (
          <p style={{ color: "#4ade80", fontSize: 13, textAlign: "center", fontWeight: 600 }}>
            Clip ready — add a title and upload below.
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Video Card ───────────────────────────────────────────────────────────────

function VideoCard({
  video,
  onPlay,
  onDelete,
  onShareToArena,
  selected,
  selectable,
  onToggleSelect,
}: {
  video: PlayerVideo;
  onPlay?: (v: PlayerVideo) => void;
  onDelete: (id: string) => void;
  onShareToArena?: (v: PlayerVideo) => void;
  selected?: boolean;
  selectable?: boolean;
  onToggleSelect?: (id: string) => void;
}) {
  const [playing,  setPlaying]  = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm(`Delete "${video.title}"?`)) return;
    setDeleting(true);
    if (video.id.startsWith("local-")) { onDelete(video.id); return; }
    try {
      await api.delete(`/media/${video.id}`);
      onDelete(video.id);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status !== 404) {
        onDelete(video.id);
      }
    }
  }

  // ── Selectable tile — used inside Create Reel modal ───────────────────────
  if (selectable) {
    return (
      <div
        onClick={() => onToggleSelect?.(video.id)}
        className={`group relative cursor-pointer overflow-hidden rounded-xl border transition-all ${
          selected
            ? "border-primary bg-primary/10 ring-1 ring-primary"
            : "border-[#f0b429]/15 bg-card/60 hover:border-[#f0b429]/25 hover:bg-card"
        }`}
      >
        <div className="relative aspect-video w-full overflow-hidden bg-black/40">
          {video.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={video.thumbnail_url} alt={video.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center"><span className="text-4xl">⚽</span></div>
          )}
          <div className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
            selected ? "border-primary bg-primary" : "border-[#f0b429]/60 bg-black/40"
          }`}>
            {selected && <Check className="h-3.5 w-3.5 text-white" />}
          </div>
          <div className="absolute left-2 top-2">
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${TAG_COLORS[video.tag]}`}>
              {video.tag}
            </span>
          </div>
        </div>
        <div className="p-2">
          <p className="truncate text-xs font-medium text-[#f0b429]">{video.title}</p>
        </div>
      </div>
    );
  }

  // ── Normal list row (matches coach video library style) ───────────────────
  const tagStyle = TAG_STYLE[video.tag] ?? { color: "#374151", bg: "#f3f4f6" };

  return (
    <div style={{ backgroundColor: "white", borderRadius: 12, padding: "14px 18px", border: "1px solid #e5e7eb" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        {/* Thumbnail */}
        <div style={{ width: 40, height: 40, borderRadius: 8, flexShrink: 0, overflow: "hidden",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: video.thumbnail_url ? undefined : "#f0fdf4" }}>
          {video.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={video.thumbnail_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <Film size={18} color="#1a5c2a" />
          )}
        </div>

        {/* Title + meta */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 3 }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: "#111", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {video.title}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: tagStyle.color,
              backgroundColor: tagStyle.bg, padding: "1px 8px", borderRadius: 10 }}>
              {video.tag}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: "#6b7280" }}>
            {video.duration ? formatDuration(video.duration) : ""}
            {video.duration && video.size_mb ? " · " : ""}
            {video.size_mb ? formatSize(video.size_mb) : ""}
            {video.created_at ? ` · ${timeAgoVault(video.created_at)}` : ""}
          </p>
        </div>

        {/* Delete */}
        <button onClick={handleDelete} disabled={deleting} title="Delete"
          style={{ background: "none", border: "none", cursor: "pointer", color: "#d1d5db", padding: 4, flexShrink: 0 }}>
          {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
        </button>
      </div>

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button onClick={() => setPlaying((p) => !p)}
          style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 12px",
            backgroundColor: playing ? "#1a3d26" : "#1a5c2a", color: "white",
            borderRadius: 7, fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer" }}>
          {playing ? <><X size={11} /> Close</> : <><Play size={11} fill="white" /> Play</>}
        </button>

        {onShareToArena && video.video_url && !video.id.startsWith("local-") && (
          <button onClick={() => onShareToArena(video)}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 12px",
              backgroundColor: "#f3f4f6", color: "#374151",
              borderRadius: 7, fontSize: 12, fontWeight: 700, border: "1px solid #e5e7eb", cursor: "pointer" }}>
            <Share2 size={11} /> Share to Arena
          </button>
        )}

        {video.video_url && (
          <a href={video.video_url} download target="_blank" rel="noreferrer"
            style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 12px",
              backgroundColor: "#f3f4f6", color: "#374151",
              borderRadius: 7, fontSize: 12, fontWeight: 700, textDecoration: "none", border: "1px solid #e5e7eb" }}>
            <HardDrive size={11} /> Download
          </a>
        )}
      </div>

      {/* Inline player */}
      {playing && (
        <div style={{ marginTop: 14 }}>
          {video.video_url ? (
            <video controls autoPlay src={video.video_url}
              style={{ width: "100%", display: "block", borderRadius: 10, backgroundColor: "#000", maxHeight: 420 }} />
          ) : (
            <div style={{ padding: 24, backgroundColor: "#f9fafb", borderRadius: 10, textAlign: "center", fontSize: 13, color: "#9ca3af" }}>
              Video saved locally — playback available after upload to cloud storage.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Create Reel Modal ────────────────────────────────────────────────────────

function CreateReelModal({
  videos,
  onClose,
  onCreated,
}: {
  videos: PlayerVideo[];
  onClose: () => void;
  onCreated: (shareUrl: string, title: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCreate() {
    if (!title.trim()) { setError("Please enter a reel title."); return; }
    if (selected.size === 0) { setError("Select at least one video."); return; }
    setCreating(true);
    setError("");
    try {
      const res = await api.post("/player/vault/reel", {
        title,
        video_ids: Array.from(selected),
      });
      onCreated(res.data.share_url, title);
    } catch (err: unknown) {
      const reelErrData = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data;
      const reelFieldError = reelErrData?.errors ? Object.values(reelErrData.errors).flat()[0] : undefined;
      setError(reelFieldError ?? reelErrData?.message ?? "Failed to create reel.");
      setCreating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f0b429]/15 px-5 py-4">
          <h3 className="flex items-center gap-2 font-semibold text-[#f0b429]">
            <Film className="h-5 w-5 text-primary" /> Create Highlight Reel
          </h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-[#f0b429]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <input
            type="text"
            placeholder="Reel title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mb-4 w-full rounded-lg border border-[#f0b429]/15 bg-background px-3 py-2.5 text-sm text-[#f0b429] placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />

          <p className="mb-3 text-xs font-medium uppercase tracking-widest text-accent/70">
            Select videos ({selected.size} selected)
          </p>

          <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
            {videos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onPlay={() => {}}
                onDelete={() => {}}
                selectable
                selected={selected.has(v.id)}
                onToggleSelect={toggle}
              />
            ))}
          </div>

          {error && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          <button
            onClick={handleCreate}
            disabled={creating}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {creating ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Creating…</>
            ) : (
              <><Plus className="h-4 w-4" /> Create &amp; Get Share Link</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Share Link Panel ────────────────────────────────────────────────────────

function ShareLinkPanel({ url, title, onDismiss }: { url: string; title: string; onDismiss: () => void }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/10 p-4">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold text-[#f0b429]">Reel created: {title}</p>
        <button onClick={onDismiss} className="text-muted-foreground hover:text-[#f0b429]">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        Share this link with scouts and coaches:
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-[#f0b429]/15 bg-background px-3 py-2">
        <span className="flex-1 truncate text-xs text-accent">{url}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
        >
          {copied ? <><Check className="h-3 w-3" /> Copied!</> : <><Copy className="h-3 w-3" /> Copy</>}
        </button>
      </div>
    </div>
  );
}

// ─── Share to Arena Modal ─────────────────────────────────────────────────────

function ShareToArenaModal({
  video,
  onClose,
  onShared,
}: {
  video: PlayerVideo;
  onClose: () => void;
  onShared: () => void;
}) {
  const [caption, setCaption] = useState(`New video: ${video.title}`);
  const [sharing, setSharing] = useState(false);
  const [error, setError]     = useState("");

  async function handleShare() {
    setSharing(true);
    setError("");
    try {
      await api.post("/arena/posts/share-video", {
        video_url: video.video_url,
        body:      caption.trim() || `New video: ${video.title}`,
      });
      onShared();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Could not share — please try again.";
      setError(msg);
      setSharing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-2xl bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f0b429]/15 px-5 py-4">
          <h3 className="flex items-center gap-2 font-semibold text-[#f0b429]">
            <Share2 className="h-5 w-5 text-primary" /> Share to The Arena
          </h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-[#f0b429]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-muted-foreground">
            This will post <span className="font-semibold text-[#f0b429]">{video.title}</span> to The Arena feed where scouts and coaches can discover it.
          </p>

          <textarea
            value={caption}
            onChange={e => setCaption(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Add a caption..."
            className="w-full resize-none rounded-lg border border-[#f0b429]/15 bg-background px-3 py-2.5 text-sm text-[#f0b429] placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
          <p className="text-right text-[10px] text-muted-foreground">{caption.length}/500</p>

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 rounded-lg border border-[#f0b429]/15 px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleShare}
              disabled={sharing}
              className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {sharing ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Posting…</>
              ) : (
                <><Share2 className="h-4 w-4" /> Post to Arena</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PlayerVaultPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [videos, setVideos] = useState<PlayerVideo[]>([]);
  const [storage, setStorage] = useState<StorageInfo>({ used_mb: 0, limit_mb: 500 });
  const [loading, setLoading] = useState(true);
  const [localMode, setLocalMode] = useState(false);
  const [showReelModal, setShowReelModal] = useState(false);
  const [shareLink, setShareLink] = useState<{ url: string; title: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<PlayerVideo | null>(null);
  const [arenaShared, setArenaShared] = useState(false);

  const fetchVault = useCallback(async () => {
    try {
      // Try unified /media endpoint first
      const res = await api.get("/media?context=vault");
      const raw = res.data?.data ?? res.data?.items ?? res.data;
      const arr = Array.isArray(raw) ? raw : (raw?.data ?? []);
      const vids: PlayerVideo[] = arr.map((m: Record<string, unknown>) => adaptMediaToVideo(m));
      const usedBytes = arr.reduce((sum: number, m: Record<string, unknown>) => sum + Number(m.size_bytes ?? 0), 0);
      setVideos(vids);
      const limitMb = (user as { has_premium?: boolean })?.has_premium ? 5120 : 500;
      setStorage({ used_mb: Math.round((usedBytes / (1024 * 1024)) * 10) / 10, limit_mb: limitMb });
      setLocalMode(false);
    } catch {
      // Fall back to legacy /player/vault endpoint
      try {
        const res = await api.get("/player/vault");
        setVideos(res.data.videos ?? []);
        setStorage(res.data.storage ?? { used_mb: 0, limit_mb: 500 });
        setLocalMode(false);
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (!status || status === 404 || status === 405 || status >= 500) {
          const local = loadLocalVideos();
          setVideos(local);
          const usedMb = local.reduce((sum, v) => sum + (v.size_mb ?? 0), 0);
          setStorage({ used_mb: usedMb, limit_mb: 500 });
          setLocalMode(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) { setLoading(false); return; } // guests see empty vault
    if (user.role !== "player" && user.role !== "admin") { router.push("/dashboard"); return; }
    fetchVault();
  }, [user, router, fetchVault]);

  function handleUploaded(video: PlayerVideo) {
    setVideos((prev) => {
      const next = [video, ...prev];
      if (localMode) saveLocalVideos(next);
      return next;
    });
    setStorage((prev) => ({
      ...prev,
      used_mb: round1(prev.used_mb + video.size_mb),
    }));
  }

  function handleDeleted(id: string) {
    const deleted = videos.find((v) => v.id === id);
    setVideos((prev) => {
      const next = prev.filter((v) => v.id !== id);
      if (localMode) saveLocalVideos(next);
      return next;
    });
    if (deleted) {
      setStorage((prev) => ({
        ...prev,
        used_mb: round1(Math.max(0, prev.used_mb - deleted.size_mb)),
      }));
    }
  }

  function handleReelCreated(url: string, title: string) {
    setShowReelModal(false);
    setShareLink({ url, title });
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />

      <main className="flex-1 overflow-auto p-6 pt-16 lg:pt-6">
        {/* Header */}
        <div className="mb-6">
          <Link href="/player" prefetch={false} className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#f0b429] transition-colors">
            <ChevronRight className="h-3.5 w-3.5 rotate-180" /> Player Hub
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-[#f0b429]">
            <Film className="h-6 w-6 text-primary" />
            Highlight Vault
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Upload, manage and share your best sports highlights with scouts
          </p>
        </div>

        {/* My Videos — quick access to Showcase and Capture */}
        <div className="mb-5 grid grid-cols-2 gap-3">
          <Link href="/player/showcase" prefetch={false} className="flex items-center gap-3 rounded-xl border border-[#f0b429]/15 bg-card/60 px-4 py-3 transition-colors hover:bg-[#f0b429]/5">
            <span className="text-xl">🏅</span>
            <div>
              <p className="text-sm font-semibold text-[#f0b429]">Talent Showcase</p>
              <p className="text-xs text-muted-foreground">Upload skill clips for scouts</p>
            </div>
          </Link>
          <Link href="/player/match-eye" prefetch={false} className="flex items-center gap-3 rounded-xl border border-[#f0b429]/15 bg-card/60 px-4 py-3 transition-colors hover:bg-[#f0b429]/5">
            <span className="text-xl">📷</span>
            <div>
              <p className="text-sm font-semibold text-[#f0b429]">Moment Capture</p>
              <p className="text-xs text-muted-foreground">Record &amp; get THUTO feedback</p>
            </div>
          </Link>
        </div>

        {/* Local mode banner */}
        {localMode && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <WifiOff className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-amber-300">Local mode — cloud storage not connected</p>
              <p className="mt-0.5 text-xs text-amber-400/80">
                Videos are saved on this device only. Scouts cannot view them yet. Cloud storage is temporarily unavailable — your clips are safe and will sync automatically when the connection is restored.
              </p>
            </div>
          </div>
        )}

        {/* Share link panel */}
        {shareLink && (
          <div className="mb-6">
            <ShareLinkPanel
              url={shareLink.url}
              title={shareLink.title}
              onDismiss={() => setShareLink(null)}
            />
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          {/* Left column — storage + upload */}
          <div className="space-y-5">
            <StorageBar used={storage.used_mb} limit={storage.limit_mb} />
            <UploadPanel onUploaded={handleUploaded} localMode={localMode} />
          </div>

          {/* Right column — video grid */}
          <div>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-widest text-accent/70">
                Your Videos ({videos.length})
              </p>
              {videos.length > 1 && (
                <button
                  onClick={() => setShowReelModal(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-primary/20 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/30"
                >
                  <Plus className="h-3.5 w-3.5" /> Create Highlight Reel
                </button>
              )}
            </div>

            {loading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="animate-pulse rounded-xl bg-muted" style={{ height: 72 }} />
                ))}
              </div>
            ) : videos.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#f0b429]/25 py-16 text-center">
                <Film className="mb-3 h-10 w-10 text-muted-foreground" />
                <p className="font-medium text-[#f0b429]">No videos yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Upload your first highlight to get started
                </p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {videos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    onDelete={handleDeleted}
                    onShareToArena={setShareTarget}
                  />
                ))}
              </div>
            )}

            {/* Tag legend */}
            {videos.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                {TAG_OPTIONS.map((tag) => (
                  <span key={tag} className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${TAG_COLORS[tag]}`}>
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* CTA for single-video accounts */}
            {videos.length === 1 && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#f0b429]/15 bg-card/60 px-4 py-3 text-sm text-muted-foreground">
                <AlertCircle className="h-4 w-4 flex-shrink-0 text-accent" />
                Upload at least 2 videos to create a shareable highlight reel.
                <ChevronRight className="h-4 w-4 ml-auto" />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Create reel modal */}
      {showReelModal && (
        <CreateReelModal
          videos={videos}
          onClose={() => setShowReelModal(false)}
          onCreated={handleReelCreated}
        />
      )}

      {/* Share to Arena modal */}
      {shareTarget && (
        <ShareToArenaModal
          video={shareTarget}
          onClose={() => setShareTarget(null)}
          onShared={() => {
            setShareTarget(null);
            setArenaShared(true);
            setTimeout(() => setArenaShared(false), 5000);
          }}
        />
      )}

      {/* Arena success toast */}
      {arenaShared && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-2xl bg-[#1a5c2a] px-5 py-3 shadow-xl">
          <Check className="h-4 w-4 text-green-400" />
          <span className="text-sm font-semibold text-white">Posted to The Arena!</span>
          <a href="/arena" className="text-xs font-bold text-[#f0b429] hover:underline ml-1">View →</a>
        </div>
      )}
    </div>
  );
}

