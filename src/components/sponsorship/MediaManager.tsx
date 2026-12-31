"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronUp, ChevronDown, Trash2, Star, Upload, Film, Youtube, X, Plus, Lock, Users,
} from "lucide-react";
import { compressImage } from "@/lib/compress-image";
import { fetchWithRetry } from "@/lib/upload-with-retry";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
const MAX_ITEMS = 12;

interface MediaItem {
  id: string;
  type: "photo" | "video";
  source: "arena" | "upload" | "youtube" | "highlight_vault";
  arena_post_id: string | null;
  url: string;
  thumbnail_url: string | null;
  caption: string | null;
  sort_order: number;
  is_cover: boolean;
  consent_ok: boolean;
  tagged_squad_member_ids?: string[] | null;
}

interface ArenaPost {
  id: string;
  video_url: string;
  thumbnail_url: string | null;
  duration_sec: number | null;
  visibility: string | null;
  caption: string | null;
  created_at: string;
}

interface SquadMember {
  id: string;
  first_name: string;
  surname?: string | null;
  shirt_no?: number | null;
  position?: string | null;
}

interface Props {
  caseId: string;
  token: string | null;
  isTeam?: boolean;
  /** Case public_code (e.g. "ABC12345"). When set, a WhatsApp fallback button is shown. */
  publicCode?: string;
  /** Called whenever the cover status changes (true = at least one item is_cover). */
  onCoverChange?: (hasCover: boolean) => void;
}

export default function MediaManager({ caseId, token, isTeam = false, publicCode, onCoverChange }: Props) {
  const [items,         setItems]         = useState<MediaItem[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [addMode,       setAddMode]       = useState<"photo" | "video" | "arena" | "youtube" | null>(null);
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const [success,       setSuccess]       = useState<string | null>(null);

  // Photo upload
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoCaption, setPhotoCaption] = useState("");

  // Video upload
  const videoFileRef = useRef<HTMLInputElement>(null);
  const [videoCaption,   setVideoCaption]   = useState("");
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress,  setVideoProgress]  = useState(0);
  const [videoQueued,    setVideoQueued]    = useState(false);
  const [videoFileSizeMB,  setVideoFileSizeMB]  = useState<number | null>(null);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);

  // Photo upload retry status
  const [photoRetryMsg, setPhotoRetryMsg] = useState<string | null>(null);

  // Arena / Vault picker — tabbed
  const [arenaOwn,     setArenaOwn]     = useState<ArenaPost[]>([]);
  const [arenaTagged,  setArenaTagged]  = useState<ArenaPost[]>([]);
  const [vaultPosts,   setVaultPosts]   = useState<ArenaPost[]>([]);
  const [arenaLoading, setArenaLoading] = useState(false);
  const [arenaTab,     setArenaTab]     = useState<"own" | "tagged" | "vault">("own");
  const [arenaCaption, setArenaCaption] = useState("");
  const [privateConfirmId, setPrivateConfirmId] = useState<string | null>(null);

  // YouTube
  const [ytUrl,     setYtUrl]     = useState("");
  const [ytCaption, setYtCaption] = useState("");

  // Caption inline edit
  const [editingId,     setEditingId]     = useState<string | null>(null);
  const [editingCaption,setEditingCaption] = useState("");

  // Squad / tag players (team cases only)
  const [squadMembers,  setSquadMembers]  = useState<SquadMember[]>([]);
  const [squadLoaded,   setSquadLoaded]   = useState(false);
  const [squadLoading,  setSquadLoading]  = useState(false);
  const [taggingId,     setTaggingId]     = useState<string | null>(null);
  const [stagedTagIds,  setStagedTagIds]  = useState<string[]>([]);
  const [tagSaving,     setTagSaving]     = useState(false);

  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };

  // ── Load media ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch(`${BASE}/sponsorships/${caseId}/media`, { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.data) setItems(j.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, token]);

  // Notify parent whenever cover status changes
  useEffect(() => {
    onCoverChange?.(items.some((i) => i.is_cover));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const notify = (msg: string, isError = false) => {
    if (isError) setError(msg); else setSuccess(msg);
    setTimeout(() => { setError(null); setSuccess(null); }, 4000);
  };

  // ── Reorder (up / down arrow) ─────────────────────────────────────────────

  const moveItem = async (index: number, direction: -1 | 1) => {
    const newItems = [...items];
    const target   = index + direction;
    if (target < 0 || target >= newItems.length) return;
    [newItems[index], newItems[target]] = [newItems[target], newItems[index]];
    setItems(newItems);

    const ids = newItems.map((i) => i.id);
    await fetch(`${BASE}/sponsorships/${caseId}/media/reorder`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
  };

  // ── Set cover ──────────────────────────────────────────────────────────────

  const setCover = async (mediaId: string) => {
    setSaving(true);
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/${mediaId}/cover`, {
      method: "PATCH",
      headers,
    });
    if (r.ok) {
      setItems((prev) => prev.map((i) => ({ ...i, is_cover: i.id === mediaId })));
      notify("Cover photo updated.");
    }
    setSaving(false);
  };

  // ── Delete ──────────────────────────────────────────────────────────────────

  const deleteItem = async (mediaId: string) => {
    if (!confirm("Remove this item from the gallery?")) return;
    setSaving(true);
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/${mediaId}`, {
      method: "DELETE",
      headers,
    });
    if (r.ok) {
      setItems((prev) => prev.filter((i) => i.id !== mediaId));
      notify("Item removed.");
    } else {
      notify("Could not delete. Try again.", true);
    }
    setSaving(false);
  };

  // ── Save caption inline ────────────────────────────────────────────────────

  const saveCaption = async (mediaId: string) => {
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/${mediaId}`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ caption: editingCaption || null }),
    });
    if (r.ok) {
      setItems((prev) =>
        prev.map((i) => (i.id === mediaId ? { ...i, caption: editingCaption || null } : i))
      );
    }
    setEditingId(null);
  };

  // ── Upload photo ──────────────────────────────────────────────────────────

  const uploadPhoto = async (file: File) => {
    setSaving(true);
    setError(null);
    setPhotoRetryMsg(null);

    // Compress before upload (strips EXIF/GPS, corrects phone rotation)
    const compressed = await compressImage(file);

    const noCoverYet = !items.some((i) => i.is_cover);
    const fd = new FormData();
    fd.append("photo", compressed, compressed.name);
    if (photoCaption.trim()) fd.append("caption", photoCaption.trim());

    let r: Response;
    try {
      r = await fetchWithRetry(
        `${BASE}/sponsorships/${caseId}/media/photo`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          body: fd,
        },
        {
          onStatus: (status, attempt, total) => {
            if (status === "retrying") setPhotoRetryMsg(`Retrying… (${attempt - 1}/${total - 1})`);
            if (status === "failed")   setPhotoRetryMsg(null);
          },
        },
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Network error";
      const sizeMB = (file.size / 1024 / 1024).toFixed(1);
      notify(`Upload failed (${sizeMB} MB, ${file.type}) — tap to retry.`, true);
      setPhotoRetryMsg(null);
      setSaving(false);
      // Fire-and-forget server log so we can diagnose real-device failures
      fetch(`${BASE}/sponsorships/${caseId}/media/upload-error`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ file_size_bytes: file.size, file_type: file.type, error_message: errMsg }),
      }).catch(() => {});
      return;
    }
    setPhotoRetryMsg(null);

    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const sizeMB = (compressed.size / 1024 / 1024).toFixed(1);
      notify((j as { message?: string }).message ?? `Upload failed (${sizeMB} MB, ${file.type}).`, true);
      // Log server-side rejections (422 HEIC, 503 GD missing, etc.)
      fetch(`${BASE}/sponsorships/${caseId}/media/upload-error`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ file_size_bytes: file.size, file_type: file.type, error_message: `HTTP ${r.status}: ${(j as { message?: string }).message ?? ""}` }),
      }).catch(() => {});
      setSaving(false);
      return;
    }
    if (r.ok && j.data) {
      let newItem = j.data;
      if (noCoverYet) {
        // Auto-set cover when no cover is set yet (first upload or resumed draft with no cover)
        const cr = await fetch(`${BASE}/sponsorships/${caseId}/media/${newItem.id}/cover`, {
          method: "PATCH",
          headers,
        });
        if (cr.ok) newItem = { ...newItem, is_cover: true };
      }
      setItems((prev) => noCoverYet
        ? [...prev.map((i) => ({ ...i, is_cover: false })), newItem]
        : [...prev, newItem]);
      setAddMode(null);
      setPhotoCaption("");
      notify(noCoverYet ? "Photo added and set as cover." : "Photo added.");
    }
    setSaving(false);
  };

  // ── Upload video (Arena pipeline — presigned URL → R2 → /arena/posts) ───

  const uploadVideo = async (file: File) => {
    if (file.size > 100 * 1024 * 1024) {
      notify("Video must be under 100 MB.", true);
      return;
    }

    // Detect slow connection → show queued banner
    const conn = (navigator as unknown as { connection?: { effectiveType?: string } }).connection;
    const isSlowConn = conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g";
    if (isSlowConn) setVideoQueued(true);

    setVideoUploading(true);
    setVideoProgress(0);
    setError(null);

    // Wake lock — keep screen on during upload
    let wakeLock: { release: () => Promise<void> } | null = null;
    try {
      wakeLock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } })
        .wakeLock?.request("screen") ?? null;
    } catch { /* optional — not supported on all browsers */ }

    try {
      // Step 1: Presigned URL from Next.js API route
      const presignRes = await fetch("/api/upload/presigned", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      if (!presignRes.ok) throw new Error("Could not start upload.");
      const { uploadUrl, publicUrl } = await presignRes.json();

      // Step 2: XHR PUT to R2 with progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) setVideoProgress(Math.round((e.loaded / e.total) * 100));
        });
        xhr.addEventListener("load", () => (xhr.status < 300 ? resolve() : reject(new Error("Upload failed"))));
        xhr.addEventListener("error", () => reject(new Error("Network error")));
        xhr.addEventListener("timeout", () => reject(new Error("Upload timed out")));
        xhr.timeout = 120_000;
        xhr.open("PUT", uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.send(file);
      });

      // Step 3: Create Arena post
      const postRes = await fetch(`${BASE}/arena/posts`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          body: videoCaption.trim() || "🎥",
          post_type: "standard",
          video_url: publicUrl,
        }),
      });
      if (!postRes.ok) throw new Error("Could not save video to Arena.");
      const postJson = await postRes.json();
      const postId: string = postJson.data?.id ?? postJson.id;

      // Step 4: Link Arena post to this case's media
      setSaving(true);
      const linkBody: Record<string, string> = { arena_post_id: postId };
      if (videoCaption.trim()) linkBody.caption = videoCaption.trim();
      const linkRes = await fetch(`${BASE}/sponsorships/${caseId}/media/arena`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(linkBody),
      });
      const linkJson = await linkRes.json().catch(() => ({}));
      setSaving(false);

      if (linkRes.ok && linkJson.data) {
        setItems((prev) => [...prev, linkJson.data]);
        notify("Video uploaded and added.");
      } else {
        notify((linkJson as { message?: string }).message ?? "Video uploaded but could not link to case.", true);
      }

      setAddMode(null);
      setVideoCaption("");
      setVideoQueued(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Video upload failed.";
      notify(msg + " Please try again.", true);
      setVideoQueued(false);
      setSaving(false);
    } finally {
      setVideoUploading(false);
      setVideoProgress(0);
      wakeLock?.release().catch(() => {});
    }
  };

  // ── Add Arena video ───────────────────────────────────────────────────────

  const loadArenaPicker = async () => {
    setArenaLoading(true);
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/arena-picker`, { headers });
    const j = await r.json().catch(() => ({}));
    if (j.data) {
      setArenaOwn(j.data.own ?? []);
      setArenaTagged(j.data.tagged ?? []);
      setVaultPosts(j.data.vault ?? []);
    }
    setArenaLoading(false);
  };

  const addArena = async (postId: string) => {
    setSaving(true);
    const body: Record<string, string> = { arena_post_id: postId };
    if (arenaCaption.trim()) body.caption = arenaCaption.trim();
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/arena`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.data) {
      setItems((prev) => [...prev, j.data]);
      setAddMode(null);
      setArenaCaption("");
      notify("Video added.");
    } else {
      notify((j as { message?: string }).message ?? "Could not add video.", true);
    }
    setSaving(false);
  };

  const addVault = async (highlightId: string) => {
    setSaving(true);
    const body: Record<string, string> = { highlight_id: highlightId };
    if (arenaCaption.trim()) body.caption = arenaCaption.trim();
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/highlight-vault`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.data) {
      setItems((prev) => [...prev, j.data]);
      setAddMode(null);
      setArenaCaption("");
      notify("Highlight added.");
    } else {
      notify((j as { message?: string }).message ?? "Could not add highlight.", true);
    }
    setSaving(false);
  };

  // ── Add YouTube link ──────────────────────────────────────────────────────

  const addYoutube = async () => {
    if (!ytUrl.trim()) return;
    setSaving(true);
    const body: Record<string, string> = { url: ytUrl.trim() };
    if (ytCaption.trim()) body.caption = ytCaption.trim();
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/youtube`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.data) {
      setItems((prev) => [...prev, j.data]);
      setAddMode(null);
      setYtUrl("");
      setYtCaption("");
      notify("YouTube video added.");
    } else {
      notify((j as { message?: string }).message ?? "Invalid URL.", true);
    }
    setSaving(false);
  };

  // ── Squad member loading (team cases) ────────────────────────────────────

  const ensureSquadLoaded = async () => {
    if (squadLoaded || squadLoading) return;
    setSquadLoading(true);
    try {
      const r = await fetch(`${BASE}/sponsorships/${caseId}/media/squad-members`, { headers });
      const j = await r.json().catch(() => ({}));
      if (j.data) setSquadMembers(j.data);
      setSquadLoaded(true);
    } catch {
      // silent — squad won't show if request fails
    } finally {
      setSquadLoading(false);
    }
  };

  const openTagPicker = (item: MediaItem) => {
    setStagedTagIds(item.tagged_squad_member_ids ?? []);
    setTaggingId(item.id);
    ensureSquadLoaded();
  };

  const toggleTag = (memberId: string) => {
    setStagedTagIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const saveTags = async (mediaId: string) => {
    setTagSaving(true);
    const r = await fetch(`${BASE}/sponsorships/${caseId}/media/${mediaId}/players`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ squad_member_ids: stagedTagIds }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.data) {
      setItems((prev) =>
        prev.map((i) => (i.id === mediaId ? { ...i, ...j.data } : i))
      );
      notify(stagedTagIds.length === 0 ? "Tags cleared." : "Players tagged.");
    } else {
      notify((j as { message?: string }).message ?? "Could not save tags.", true);
    }
    setTagSaving(false);
    setTaggingId(null);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="h-4 bg-gray-100 rounded w-1/3 mb-3 animate-pulse" />
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => (
            <div key={n} className="aspect-square bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const atCapacity = items.length >= MAX_ITEMS;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-semibold text-gray-900 text-sm">Media Gallery</h2>
        <span className="text-xs text-gray-400">{items.length}/{MAX_ITEMS}</span>
      </div>
      <p className="text-xs text-gray-500 mb-4">
        Add photos, Arena videos, or YouTube links. Set one as the cover for the public page.
        {isTeam && " Tag squad members in team photos to enable consent visibility."}
      </p>

      {/* Notifications */}
      {success && (
        <div className="mb-3 rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-xs font-medium text-green-800">
          {success}
        </div>
      )}
      {error && (
        <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Item list */}
      {items.length > 0 ? (
        <div className="space-y-2 mb-4">
          {items.map((item, i) => (
            <div key={item.id}>
              <div
                className={`flex items-center gap-3 rounded-xl border p-2 ${
                  item.is_cover ? "border-[#1a5c2a] bg-[#1a5c2a]/5" : "border-gray-200"
                }`}
              >
                {/* Thumbnail */}
                <div className="w-14 h-14 flex-shrink-0 rounded-lg overflow-hidden bg-gray-100 relative">
                  {item.thumbnail_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={item.thumbnail_url} alt="" className="w-full h-full object-cover" />
                  ) : item.type === "photo" ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={item.url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      <Film size={20} />
                    </div>
                  )}
                  {item.type === "video" && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-5 h-5 bg-black/50 rounded-full flex items-center justify-center">
                        <div className="w-0 h-0 border-t-[4px] border-b-[4px] border-l-[7px] border-transparent border-l-white ml-0.5" />
                      </div>
                    </div>
                  )}
                  {/* Padlock overlay for team items without consent */}
                  {isTeam && !item.consent_ok && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <Lock size={14} className="text-white" />
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                    <span className="text-xs font-medium text-gray-700 capitalize">
                      {item.source === "youtube" ? "YouTube" : item.source === "arena" ? "Arena" : item.source === "highlight_vault" ? "Vault" : "Photo"}
                    </span>
                    {item.is_cover && (
                      <span className="text-xs font-semibold text-[#1a5c2a] bg-[#1a5c2a]/10 px-1.5 py-0.5 rounded-full">
                        Cover
                      </span>
                    )}
                    {isTeam && !item.consent_ok && (
                      <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Lock size={9} />
                        Private — tag players
                      </span>
                    )}
                    {isTeam && item.consent_ok && (item.tagged_squad_member_ids?.length ?? 0) > 0 && (
                      <span className="text-xs text-green-700 bg-green-50 px-1.5 py-0.5 rounded-full">
                        {item.tagged_squad_member_ids!.length} tagged
                      </span>
                    )}
                    {!isTeam && !item.consent_ok && (
                      <span className="text-xs text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">
                        Hidden (consent)
                      </span>
                    )}
                  </div>
                  {/* Caption */}
                  {editingId === item.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={editingCaption}
                        onChange={(e) => setEditingCaption(e.target.value)}
                        maxLength={200}
                        autoFocus
                        className="flex-1 text-xs border border-gray-300 rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-[#1a5c2a]/30"
                        onKeyDown={(e) => { if (e.key === "Enter") saveCaption(item.id); if (e.key === "Escape") setEditingId(null); }}
                      />
                      <button onClick={() => saveCaption(item.id)} className="text-xs text-[#1a5c2a] font-medium">Save</button>
                      <button onClick={() => setEditingId(null)} className="text-xs text-gray-400">✕</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setEditingId(item.id); setEditingCaption(item.caption ?? ""); }}
                      className="text-xs text-gray-400 hover:text-gray-600 truncate block max-w-full text-left"
                    >
                      {item.caption ?? "Add caption…"}
                    </button>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 flex-shrink-0">
                  {isTeam && (
                    <button
                      onClick={() => taggingId === item.id ? setTaggingId(null) : openTagPicker(item)}
                      disabled={saving}
                      className={`p-1 rounded transition-colors ${
                        taggingId === item.id
                          ? "text-[#1a5c2a] bg-[#1a5c2a]/10"
                          : "text-gray-400 hover:text-[#1a5c2a]"
                      }`}
                      title="Tag squad members"
                    >
                      <Users size={15} />
                    </button>
                  )}
                  <button
                    onClick={() => moveItem(i, -1)}
                    disabled={i === 0 || saving}
                    className="p-1 rounded text-gray-400 hover:text-gray-700 disabled:opacity-25"
                    aria-label="Move up"
                  >
                    <ChevronUp size={15} />
                  </button>
                  <button
                    onClick={() => moveItem(i, 1)}
                    disabled={i === items.length - 1 || saving}
                    className="p-1 rounded text-gray-400 hover:text-gray-700 disabled:opacity-25"
                    aria-label="Move down"
                  >
                    <ChevronDown size={15} />
                  </button>
                  {!item.is_cover && (
                    <button
                      onClick={() => setCover(item.id)}
                      disabled={saving}
                      className="p-1 rounded text-gray-400 hover:text-[#c8962a] disabled:opacity-50"
                      title="Set as cover"
                    >
                      <Star size={15} />
                    </button>
                  )}
                  <button
                    onClick={() => deleteItem(item.id)}
                    disabled={saving}
                    className="p-1 rounded text-gray-400 hover:text-red-500 disabled:opacity-50"
                    aria-label="Delete"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Squad tag picker (team cases) */}
              {isTeam && taggingId === item.id && (
                <div className="ml-2 mt-1 border border-[#1a5c2a]/30 rounded-xl p-3 bg-[#1a5c2a]/3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-700">Tag players in this item</span>
                    <button onClick={() => setTaggingId(null)} className="text-gray-400 hover:text-gray-700">
                      <X size={13} />
                    </button>
                  </div>
                  {squadLoading ? (
                    <p className="text-xs text-gray-400 py-2">Loading squad…</p>
                  ) : squadMembers.length === 0 ? (
                    <p className="text-xs text-gray-400 py-2">No squad members found. Add members to your squad first.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {squadMembers.map((m) => {
                        const selected = stagedTagIds.includes(m.id);
                        const name = `${m.first_name}${m.surname ? ` ${m.surname}` : ""}`;
                        return (
                          <button
                            key={m.id}
                            onClick={() => toggleTag(m.id)}
                            className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                              selected
                                ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                                : "bg-white text-gray-700 border-gray-300 hover:border-[#1a5c2a]"
                            }`}
                          >
                            {m.shirt_no ? `#${m.shirt_no} ` : ""}{name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => setTaggingId(null)}
                      className="flex-1 border border-gray-300 text-gray-600 text-xs font-medium py-1.5 rounded-lg hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => saveTags(item.id)}
                      disabled={tagSaving || squadLoading}
                      className="flex-1 bg-[#1a5c2a] text-white text-xs font-semibold py-1.5 rounded-lg hover:bg-[#145222] disabled:opacity-60"
                    >
                      {tagSaving ? "Saving…" : "Save tags"}
                    </button>
                  </div>
                  {stagedTagIds.length === 0 && (
                    <p className="text-xs text-gray-400 mt-2">
                      No players tagged — item will stay private.
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-6 text-sm text-gray-400 mb-4">
          <p>No media yet. Add a photo, Arena video, or YouTube link.</p>
          <p className="mt-1 text-xs">
            No videos yet?{" "}
            <a href="/arena" target="_blank" rel="noopener noreferrer" className="text-[#1a5c2a] underline">Post a training clip in The Arena</a>
            {" "}or{" "}
            <a href="/player/vault" target="_blank" rel="noopener noreferrer" className="text-[#1a5c2a] underline">save a highlight to your Vault</a>.
          </p>
        </div>
      )}

      {/* Add controls */}
      {!atCapacity && addMode === null && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setAddMode("photo")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 border border-gray-300 rounded-lg px-3 py-1.5 hover:border-[#1a5c2a] hover:text-[#1a5c2a]"
          >
            <Upload size={13} /> Upload photo
          </button>
          <button
            onClick={() => setAddMode("video")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 border border-gray-300 rounded-lg px-3 py-1.5 hover:border-[#1a5c2a] hover:text-[#1a5c2a]"
          >
            <Film size={13} /> Upload video
          </button>
          <button
            onClick={() => { setAddMode("arena"); loadArenaPicker(); }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 border border-gray-300 rounded-lg px-3 py-1.5 hover:border-[#1a5c2a] hover:text-[#1a5c2a]"
          >
            <Film size={13} /> Choose from my videos
          </button>
          <button
            onClick={() => setAddMode("youtube")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 border border-gray-300 rounded-lg px-3 py-1.5 hover:border-[#1a5c2a] hover:text-[#1a5c2a]"
          >
            <Youtube size={13} /> YouTube link
          </button>
        </div>
      )}
      {atCapacity && (
        <p className="text-xs text-gray-400 mt-2">Gallery is full (max {MAX_ITEMS} items).</p>
      )}

      {/* WhatsApp fallback — shown when publicCode is available */}
      {publicCode && (
        <div className="mt-3 border border-gray-100 rounded-xl px-4 py-3 bg-gray-50 space-y-1">
          <p className="text-xs font-medium text-gray-600">Can&apos;t upload here? Send directly on WhatsApp:</p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "263713825479"}?text=${encodeURIComponent(`ADD MEDIA ${publicCode}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[#25D366] hover:bg-[#1ebe5d] rounded-lg px-3 py-1.5 transition-colors"
            >
              <Upload size={12} /> Send photos on WhatsApp
            </a>
          </div>
          <p className="text-xs text-gray-400">Reply <strong>ADD MEDIA {publicCode}</strong> in WhatsApp then send your photos.</p>
        </div>
      )}

      {/* ── Add mode panels ──────────────────────────────────────────────── */}

      {addMode === "photo" && (
        <div className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">Upload Photo</span>
            <button onClick={() => { setAddMode(null); setPhotoCaption(""); }} className="text-gray-400 hover:text-gray-700"><X size={15} /></button>
          </div>
          <input
            type="text"
            placeholder="Caption (optional)"
            value={photoCaption}
            onChange={(e) => setPhotoCaption(e.target.value)}
            maxLength={200}
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadPhoto(f);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={saving}
            className="w-full bg-[#1a5c2a] text-white text-sm font-semibold py-2 rounded-lg hover:bg-[#145222] disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {saving ? (photoRetryMsg ?? "Uploading…") : <><Plus size={15} /> Choose Photo</>}
          </button>
          <p className="text-xs text-gray-400">JPG or PNG. Max 20 MB. EXIF and GPS data stripped automatically.</p>
        </div>
      )}

      {addMode === "video" && (
        <div className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">Upload Video</span>
            <button
              onClick={() => { setAddMode(null); setVideoCaption(""); setVideoQueued(false); }}
              disabled={videoUploading}
              className="text-gray-400 hover:text-gray-700 disabled:opacity-40"
            >
              <X size={15} />
            </button>
          </div>

          {/* Queued / uploading banner */}
          {videoQueued && videoUploading && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
              Uploading on a slow connection… it will appear here when done.
            </div>
          )}

          {/* Progress bar */}
          {videoUploading && videoProgress > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-gray-500">
                <span>Uploading…</span>
                <span>{videoProgress}%</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1a5c2a] rounded-full transition-all duration-300"
                  style={{ width: `${videoProgress}%` }}
                />
              </div>
            </div>
          )}

          <input
            type="text"
            placeholder="Caption (optional)"
            value={videoCaption}
            onChange={(e) => setVideoCaption(e.target.value)}
            maxLength={200}
            disabled={videoUploading}
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 disabled:opacity-50"
          />
          <input
            ref={videoFileRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              e.target.value = "";
              const mb = f.size / (1024 * 1024);
              setVideoFileSizeMB(mb);
              if (mb > 50) {
                // Show warning — user must confirm before upload starts
                setPendingVideoFile(f);
              } else {
                setPendingVideoFile(null);
                uploadVideo(f);
              }
            }}
          />

          {/* Large-file warning */}
          {pendingVideoFile && !videoUploading && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg px-3 py-2.5 text-sm text-amber-900 space-y-2">
              <p className="font-semibold">
                {pendingVideoFile.name} &mdash; {videoFileSizeMB?.toFixed(1)} MB
              </p>
              <p className="text-xs text-amber-800">
                This will use a lot of data — try a shorter clip or send it via WhatsApp instead.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => { uploadVideo(pendingVideoFile); setPendingVideoFile(null); }}
                  className="text-xs font-semibold bg-amber-700 text-white px-3 py-1.5 rounded-lg hover:bg-amber-800 transition-colors"
                >
                  Upload anyway
                </button>
                <button
                  onClick={() => { setPendingVideoFile(null); setVideoFileSizeMB(null); }}
                  className="text-xs font-semibold text-amber-800 border border-amber-300 bg-white px-3 py-1.5 rounded-lg hover:bg-amber-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Normal upload button — hidden while pending warning is shown */}
          {!pendingVideoFile && (
            <button
              onClick={() => videoFileRef.current?.click()}
              disabled={videoUploading}
              className="w-full bg-[#1a5c2a] text-white text-sm font-semibold py-2 rounded-lg hover:bg-[#145222] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {videoUploading
                ? (videoProgress > 0 ? `Uploading ${videoProgress}%…` : "Starting…")
                : <><Film size={15} /> Choose Video File</>
              }
            </button>
          )}

          {videoFileSizeMB !== null && !pendingVideoFile && !videoUploading && (
            <p className="text-xs text-gray-400">{videoFileSizeMB.toFixed(1)} MB selected</p>
          )}
          <p className="text-xs text-gray-400">
            MP4, MOV, or WebM. Max 100 MB. Video is saved to your Arena and linked to this case.
          </p>
        </div>
      )}

      {addMode === "arena" && (
        <div className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">Pick a Video</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { loadArenaPicker(); }}
                disabled={arenaLoading}
                title="Refresh"
                className="text-xs text-[#1a5c2a] hover:underline disabled:opacity-50"
              >
                {arenaLoading ? "Loading…" : "↻ Refresh"}
              </button>
              <button onClick={() => { setAddMode(null); setArenaCaption(""); setPrivateConfirmId(null); }} className="text-gray-400 hover:text-gray-700"><X size={15} /></button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex border border-gray-200 rounded-lg overflow-hidden text-xs font-medium">
            {(["own", "tagged", "vault"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setArenaTab(tab)}
                className={`flex-1 py-1.5 transition-colors ${
                  arenaTab === tab
                    ? "bg-[#1a5c2a] text-white"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                {tab === "own" ? "My Arena" : tab === "tagged" ? "Tagged" : "Vault"}
              </button>
            ))}
          </div>

          <input
            type="text"
            placeholder="Caption (optional)"
            value={arenaCaption}
            onChange={(e) => setArenaCaption(e.target.value)}
            maxLength={200}
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
          />

          {arenaLoading ? (
            <div className="text-xs text-gray-400 text-center py-4">Loading videos…</div>
          ) : (() => {
            const posts = arenaTab === "own" ? arenaOwn : arenaTab === "tagged" ? arenaTagged : vaultPosts;
            const isVault = arenaTab === "vault";
            const emptyMsg = arenaTab === "own"
              ? <>No Arena videos yet. <a href="/arena" target="_blank" rel="noopener noreferrer" className="text-[#1a5c2a] underline">Post a training clip</a> first, then click ↻ Refresh.</>
              : arenaTab === "tagged"
              ? "No videos tagged to this player yet."
              : <>No Vault highlights yet. <a href="/player/vault" target="_blank" rel="noopener noreferrer" className="text-[#1a5c2a] underline">Save a highlight</a> first.</>;

            if (posts.length === 0) {
              return (
                <div className="text-xs text-gray-400 text-center py-4">{emptyMsg}</div>
              );
            }

            return (
              <div className="space-y-2">
                {/* Private confirmation banner */}
                {privateConfirmId && (() => {
                  const post = posts.find((p) => p.id === privateConfirmId);
                  if (!post) return null;
                  return (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 space-y-2">
                      <p><strong>Private video:</strong> Adding this will make it visible on the public case page. Confirm?</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setPrivateConfirmId(null); isVault ? addVault(post.id) : addArena(post.id); }}
                          className="bg-[#1a5c2a] text-white text-xs font-semibold px-3 py-1 rounded-lg"
                        >
                          Add anyway
                        </button>
                        <button onClick={() => setPrivateConfirmId(null)} className="text-gray-500 text-xs px-3 py-1 rounded-lg border border-gray-200">
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-3 gap-2 max-h-60 overflow-y-auto">
                  {posts.map((p) => {
                    const alreadyAdded = isVault
                      ? items.some((i) => i.source === "highlight_vault" && i.url === p.video_url)
                      : items.some((i) => i.arena_post_id === p.id);
                    const isPrivate = !isVault && (p.visibility ?? "public") !== "public";
                    return (
                      <button
                        key={p.id}
                        disabled={saving || alreadyAdded}
                        onClick={() => {
                          if (isPrivate && !alreadyAdded) {
                            setPrivateConfirmId(p.id);
                          } else {
                            isVault ? addVault(p.id) : addArena(p.id);
                          }
                        }}
                        className={`aspect-square rounded-lg overflow-hidden relative border-2 transition-colors ${
                          alreadyAdded
                            ? "border-green-400 opacity-60 cursor-not-allowed"
                            : privateConfirmId === p.id
                            ? "border-amber-400"
                            : "border-transparent hover:border-[#1a5c2a]"
                        }`}
                      >
                        {p.thumbnail_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={p.thumbnail_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-400">
                            <Film size={18} />
                          </div>
                        )}
                        {alreadyAdded && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <span className="text-white text-xs font-bold">✓</span>
                          </div>
                        )}
                        {isPrivate && !alreadyAdded && (
                          <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[9px] font-semibold text-center py-0.5">
                            Private
                          </div>
                        )}
                        <div className="absolute top-0.5 left-0.5 bg-black/60 text-white text-[9px] px-1 rounded">
                          {new Date(p.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        </div>
                        {p.duration_sec != null && (
                          <div className="absolute top-0.5 right-0.5 bg-black/60 text-white text-[9px] px-1 rounded">
                            {Math.floor(p.duration_sec / 60)}:{String(p.duration_sec % 60).padStart(2, "0")}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {addMode === "youtube" && (
        <div className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">YouTube Link</span>
            <button onClick={() => { setAddMode(null); setYtUrl(""); setYtCaption(""); }} className="text-gray-400 hover:text-gray-700"><X size={15} /></button>
          </div>
          <input
            type="url"
            placeholder="https://www.youtube.com/watch?v=…"
            value={ytUrl}
            onChange={(e) => setYtUrl(e.target.value)}
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
          />
          <input
            type="text"
            placeholder="Caption (optional)"
            value={ytCaption}
            onChange={(e) => setYtCaption(e.target.value)}
            maxLength={200}
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
          />
          <button
            onClick={addYoutube}
            disabled={saving || !ytUrl.trim()}
            className="w-full bg-[#1a5c2a] text-white text-sm font-semibold py-2 rounded-lg hover:bg-[#145222] disabled:opacity-60"
          >
            {saving ? "Adding…" : "Add Video"}
          </button>
        </div>
      )}
    </div>
  );
}
