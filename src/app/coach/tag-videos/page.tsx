"use client";
// src/app/coach/tag-videos/page.tsx
// Coach's own Arena video posts — inline "Tag for sponsorship" button (not hidden in ⋮)

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { ArrowLeft, Film } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL;

interface Post {
  id: string;
  user_id: string;
  body: string;
  video_url: string;
  for_player_id?: string | null;
  view_count?: number;
  created_at: string;
}

export default function TagVideosPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  const [posts,           setPosts]           = useState<Post[]>([]);
  const [loading,         setLoading]         = useState(true);
  const [tagPickerPostId, setTagPickerPostId] = useState<string | null>(null);
  const [tagSquad,        setTagSquad]        = useState<{ id: string; name: string }[]>([]);
  const [tagSquadLoading, setTagSquadLoading] = useState(false);
  const [tagPlayerId,     setTagPlayerId]     = useState("");
  const [tagSaving,       setTagSaving]       = useState(false);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (!token) return;

    fetch(`${API}/arena/feed?mine=1`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const all: Post[] = json?.data ?? [];
        setPosts(all.filter((p) => !!p.video_url));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [hasHydrated, user, token, router]);

  const openTagPicker = async (postId: string) => {
    setTagPickerPostId(postId);
    setTagPlayerId("");
    if (tagSquad.length === 0) {
      setTagSquadLoading(true);
      try {
        const res = await fetch(`${API}/coach/squad`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        });
        const j = await res.json();
        setTagSquad(j.data ?? []);
      } catch { /* keep empty */ }
      setTagSquadLoading(false);
    }
  };

  const handleTag = async () => {
    if (!tagPickerPostId || !tagPlayerId) return;
    setTagSaving(true);
    try {
      const res = await fetch(`${API}/arena-posts/${tagPickerPostId}/tag`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ for_player_id: tagPlayerId }),
      });
      if (!res.ok) throw new Error();
      setPosts((prev) =>
        prev.map((p) => (p.id !== tagPickerPostId ? p : { ...p, for_player_id: tagPlayerId }))
      );
      setTagPickerPostId(null);
    } catch {
      alert("Could not tag this video. Please try again.");
    }
    setTagSaving(false);
  };

  if (!hasHydrated) return null;

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>

      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-4">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-900">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-lg font-bold text-gray-900">Tag Videos for Sponsorship</h1>
            <p className="text-sm text-gray-500">Link your Arena videos to a player&apos;s eligibility count</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-6 space-y-4">

        {/* Loading skeletons */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-56 rounded-2xl bg-white animate-pulse" />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && posts.length === 0 && (
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center">
            <Film size={36} className="mx-auto mb-3 text-gray-300" />
            <p className="font-semibold text-gray-700">No videos posted yet</p>
            <p className="mt-1 text-sm text-gray-500">
              Post videos to The Arena, then come back here to tag them for sponsorship eligibility.
            </p>
          </div>
        )}

        {/* Video cards */}
        {!loading && posts.map((post) => (
          <div key={post.id} className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
            <div className="relative aspect-video bg-black">
              <video src={post.video_url} className="w-full h-full object-cover" controls />
            </div>
            <div className="p-4">
              {post.body && (
                <p className="text-sm text-gray-700 mb-3 line-clamp-2">{post.body}</p>
              )}
              <div className="flex items-center justify-between gap-3">
                {post.for_player_id ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a5c2a] bg-green-50 border border-[#1a5c2a]/20 rounded-full px-3 py-1">
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                      <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/>
                      <line x1="7" y1="7" x2="7.01" y2="7"/>
                    </svg>
                    Tagged for sponsorship
                  </span>
                ) : (
                  <span className="text-xs text-gray-400">Not yet tagged</span>
                )}
                <button
                  onClick={() => openTagPicker(post.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1a5c2a] px-3 py-1.5 text-xs font-semibold text-[#1a5c2a] hover:bg-green-50 transition-colors shrink-0"
                >
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/>
                    <line x1="7" y1="7" x2="7.01" y2="7"/>
                  </svg>
                  {post.for_player_id ? "Re-tag" : "Tag for sponsorship"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tag picker modal */}
      {tagPickerPostId && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40"
          onClick={() => setTagPickerPostId(null)}
        >
          <div
            className="bg-white w-full sm:w-96 rounded-t-2xl sm:rounded-2xl p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-gray-900 mb-1">Tag video for sponsorship</h3>
            <p className="text-xs text-gray-500 mb-4">Link this video to a player&apos;s eligibility count.</p>
            {tagSquadLoading ? (
              <p className="text-sm text-gray-400">Loading squad…</p>
            ) : tagSquad.length === 0 ? (
              <p className="text-sm text-gray-400">No squad members found. Register players first.</p>
            ) : (
              <select
                value={tagPlayerId}
                onChange={(e) => setTagPlayerId(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
              >
                <option value="">Select a player…</option>
                {tagSquad.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            <div className="flex gap-2 mt-2">
              <button
                onClick={handleTag}
                disabled={!tagPlayerId || tagSaving}
                className="flex-1 bg-[#1a5c2a] text-white text-sm font-semibold py-2.5 rounded-xl disabled:opacity-40 hover:bg-[#145222] transition-colors"
              >
                {tagSaving ? "Saving…" : "Tag video"}
              </button>
              <button
                onClick={() => setTagPickerPostId(null)}
                className="flex-1 border border-gray-200 text-gray-700 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
