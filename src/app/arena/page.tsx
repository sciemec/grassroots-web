// src/app/arena/page.tsx
"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Home, Users, Heart, MessageCircle, Share2, Image,
  Video, MapPin, Globe, LogIn, Plus, Send,
  Play, Eye, UserPlus, Filter, Briefcase, MessageSquare,
  MoreVertical, Pencil, Trash2, X, Check, GraduationCap, Flag,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { matchPlayerToScholarships, type MatchResult, type PlayerMatchData } from "@/lib/scholarship-matcher";
import ScholarshipAlertCard from "@/components/passport/ScholarshipAlertCard";
import { REEL_STORAGE_KEY, type ReelState } from "@/components/passport/ScholarshipReel";

const API       = process.env.NEXT_PUBLIC_API_URL;
const GRS_GREEN = "#1a5c2a";
const GRS_GOLD  = "#c8962a";
const BG        = "#f4f2ee";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function safeArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Arena Nav
// ─────────────────────────────────────────────────────────────────────────────
function ArenaNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  const initials = userName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  const links = [
    { href: "/arena",             label: "Feed" },
    { href: "/arena/network",     label: "Network" },
    { href: "/arena/clubs",       label: "Clubs" },
    { href: "/arena/recruitment", label: "Talent Board" },
    { href: "/arena/messages",    label: "Messages" },
  ];
  return (
    <header className="sticky top-0 z-40 bg-white border-b border-gray-200">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <Link href="/player" className="flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg border flex-shrink-0 transition-colors hover:bg-amber-50"
          style={{ color: GRS_GOLD, borderColor: GRS_GOLD }}>
          ← Hub
        </Link>
        <Link href="/arena" className="font-bold text-lg flex-shrink-0" style={{ color: GRS_GREEN }}>The Arena</Link>
        <nav className="hidden md:flex items-center gap-1">
          {links.map(({ href, label }) => (
            <Link key={href} href={href}
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${pathname === href ? "text-white" : "text-gray-600 hover:bg-gray-100"}`}
              style={pathname === href ? { background: GRS_GREEN } : {}}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0" style={{ background: GRS_GREEN }}>{initials}</div>
      </div>
    </header>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface Post {
  id: string;
  user_id: string;
  body: string;
  post_type: string;
  milestone_label?: string;
  image_url?: string;
  video_url?: string;
  aq_at_post?: number;
  rank_at_post?: string;
  test_tier?: string;
  video_source?: string;
  duration_sec?: number;
  like_count: number;
  comment_count: number;
  view_count?: number;
  sport?: string;
  province?: string;
  created_at: string;
  liked?: number;
  my_reaction?: string | null;
  reactions?: Record<string, number>;
  from_whatsapp?: boolean;
  recorded_by?: string;
  has_video?: boolean;
  activity_type?: string;
  activity_data?: Record<string, string | number | boolean | null | undefined>;
  share_token?: string;
  visibility?: string;
  for_player_id?: string | null;
  for_team_id?: string | null;
  user?: { id: string; name: string; role: string; sport?: string; province?: string; passport_token?: string };
}

interface Comment {
  id: string;
  body: string;
  created_at: string;
  user?: { id: string; name: string; first_name?: string; surname?: string; role: string };
}

interface SuggestedUser {
  id: string;
  initials: string;
  role: string;
  sport?: string;
  province?: string;
  match_reason: string;
  score: number;
  joined_ago: string;
}

// Showcase discover feed — GET /showcase/discover
interface ArenaVideo {
  id:             string;
  user_id:        string;
  skill_type:     string;
  video_url:      string;
  thumbnail_url?: string;
  ai_rating?:     number;
  top_strength?:  string;
  scout_note?:    string;
  view_count:     number;
  like_count:     number;
  open_for_scouting: boolean;
  created_at:     string;
  user?: { id: string; name: string; role: string; sport?: string; province?: string; position?: string };
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants for video filter dropdowns (from Document 14)
// ─────────────────────────────────────────────────────────────────────────────
const POSITIONS = ["All", "Striker", "Winger", "Midfielder", "Defender", "Goalkeeper"];
const PROVINCES = [
  "All provinces", "Harare", "Bulawayo", "Manicaland", "Masvingo",
  "Midlands", "Mashonaland East", "Mashonaland West", "Mashonaland Central",
  "Matabeleland North", "Matabeleland South",
];

// ─────────────────────────────────────────────────────────────────────────────
// Reads the ?play= search param — must be in its own component so it can be
// wrapped in <Suspense> (Next.js requirement for useSearchParams in App Router)
// ─────────────────────────────────────────────────────────────────────────────
function PlayParamReader({ setPlayId }: { setPlayId: (id: string | null) => void }) {
  const searchParams = useSearchParams();
  useEffect(() => {
    setPlayId(searchParams?.get("play") ?? null);
  }, [searchParams, setPlayId]);
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function ArenaPage() {
  const user        = useAuthStore((s) => s.user);
  const token       = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);

  // ── Social feed state (from Document 15) ──────────────────────────────────
  const [posts,             setPosts]             = useState<Post[]>([]);
  const [loadingPosts,      setLoadingPosts]       = useState(true);
  const [feedPage,          setFeedPage]           = useState(1);
  const [feedHasMore,       setFeedHasMore]        = useState(false);
  const [loadingMorePosts,  setLoadingMorePosts]   = useState(false);
  const [newPostBody,       setNewPostBody]        = useState("");
  const [submitting,        setSubmitting]         = useState(false);
  const [expandedComments,  setExpandedComments]   = useState<Record<string, Comment[]>>({});
  const [loadingComments,   setLoadingComments]    = useState<Record<string, boolean>>({});
  const [commentPages,      setCommentPages]       = useState<Record<string, number>>({});
  const [commentTotals,     setCommentTotals]      = useState<Record<string, number>>({});
  const [newComment,        setNewComment]         = useState<Record<string, string>>({});
  const [submittingComment, setSubmittingComment]  = useState<Record<string, boolean>>({});
  const [editingComment,    setEditingComment]     = useState<string | null>(null);
  const [editCommentBody,   setEditCommentBody]    = useState<string>("");
  const [reportingComment,  setReportingComment]   = useState<string | null>(null);
  const [reportedComments,  setReportedComments]   = useState<Set<string>>(new Set());
  const [reportingPost,     setReportingPost]      = useState<string | null>(null);
  const [reportedPosts,     setReportedPosts]      = useState<Set<string>>(new Set());
  const [showLoginPrompt,   setShowLoginPrompt]    = useState(false);
  const [copiedShare,       setCopiedShare]        = useState<Record<string, boolean>>({});
  const [mediaFile,         setMediaFile]          = useState<File | null>(null);
  const [mediaPreview,      setMediaPreview]       = useState<string | null>(null);
  const [mediaType,         setMediaType]          = useState<"image" | "video" | null>(null);
  const [uploadingMedia,    setUploadingMedia]     = useState(false);
  const [uploadProgress,    setUploadProgress]     = useState(0);
  const [mediaError,        setMediaError]         = useState<string | null>(null);
  const [visibilityNotice,  setVisibilityNotice]   = useState<string | null>(null);
  const [shareFb,           setShareFb]            = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const playRef       = useRef<HTMLDivElement>(null);
  const [playId, setPlayId] = useState<string | null>(null);

  // ── Edit / delete state ────────────────────────────────────────────────────
  const [postMenuOpen,   setPostMenuOpen]   = useState<string | null>(null);
  const [editingPostId,  setEditingPostId]  = useState<string | null>(null);
  const [editBody,       setEditBody]       = useState("");
  const [savingEdit,     setSavingEdit]     = useState(false);
  const [deletingPostId,  setDeletingPostId]  = useState<string | null>(null);
  const [promotingPostId, setPromotingPostId] = useState<string | null>(null);

  // ── Tag-for-sponsorship state ─────────────────────────────────────────────
  const [tagPickerPostId,   setTagPickerPostId]   = useState<string | null>(null);
  const [tagSquad,          setTagSquad]          = useState<{ id: string; name: string }[]>([]);
  const [tagSquadLoading,   setTagSquadLoading]   = useState(false);
  const [tagPlayerId,       setTagPlayerId]        = useState("");
  const [tagSaving,         setTagSaving]          = useState(false);

  // ── Add to sponsorship case state ─────────────────────────────────────────
  const [addToCasePostId,  setAddToCasePostId]  = useState<string | null>(null);
  const [userCases,        setUserCases]        = useState<{ id: string; title: string; status: string; beneficiary_type: string }[]>([]);
  const [userCasesLoading, setUserCasesLoading] = useState(false);
  const [addingToCase,     setAddingToCase]     = useState(false);
  const [addedToCases,     setAddedToCases]     = useState<Record<string, string>>({}); // postId → case title

  // ── Tab state ────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<"for-you" | "following" | "connections" | "videos" | "pathways">("for-you");

  // ── Pathways tab state ────────────────────────────────────────────────────
  const [scholarshipMatches, setScholarshipMatches] = useState<MatchResult[]>([]);

  // ── Activity filter chips (under social tabs, non-video tabs only) ─────────
  const [activityFilter, setActivityFilter] = useState<string>("all");

  // ── Video feed state (from Document 14) ───────────────────────────────────
  const [videos,       setVideos]       = useState<ArenaVideo[]>([]);
  const [loadingVideos,setLoadingVideos]= useState(false);
  const [position,     setPosition]     = useState("All");
  const [province,     setProvince]     = useState("All provinces");
  const [activeVideo,  setActiveVideo]  = useState<string | null>(null);
  const [following,    setFollowing]    = useState<Set<string>>(new Set());
  const [pipedPlayers, setPipedPlayers] = useState<Set<string>>(new Set());
  const [showFilters,  setShowFilters]  = useState(false);

  // ── Stories (posts from last 24h) ─────────────────────────────────────────
  const [stories, setStories] = useState<Post[]>([]);

  // ── Suggested users ("People you may know") ───────────────────────────────
  const [suggestions,          setSuggestions]          = useState<SuggestedUser[]>([]);
  const [followedSuggestions,  setFollowedSuggestions]  = useState<Set<string>>(new Set());
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Set<string>>(new Set());

  const authToken = token;

  // ── Build scholarship matches when pathways tab is opened ────────────────
  useEffect(() => {
    if (activeTab !== "pathways" || !user) return;
    const reel = (() => {
      try {
        const raw = typeof window !== "undefined" ? localStorage.getItem(REEL_STORAGE_KEY) : null;
        return raw ? (JSON.parse(raw) as ReelState) : null;
      } catch { return null; }
    })();
    const reelFilled = reel
      ? Object.values(reel).filter(Boolean).length
      : 0;
    const u = user as unknown as Record<string, unknown>;
    const data: PlayerMatchData = {
      sport:               (u.sport       as string)  ?? "football",
      position:            (u.position    as string)  ?? "",
      thuto_score:         (u.thuto_score as number)  ?? 0,
      target_pathway:      (u.target_pathway as string) ?? "",
      school_year:         (u.school_year as string)  ?? "form5",
      ncaa_registered:     !!(u.ncaa_registered),
      english_proficiency: (u.english_proficiency as string) ?? "basic",
      reel_complete:       reelFilled >= 4,
    };
    setScholarshipMatches(matchPlayerToScholarships(data));
  }, [activeTab, user]);

  // ── Fetch social feed ─────────────────────────────────────────────────────
  const fetchPosts = useCallback(async () => {
    if (activeTab === "videos" || activeTab === "pathways") return;
    setLoadingPosts(true);
    setFeedPage(1);
    setFeedHasMore(false);
    try {
      const urlMap: Record<string, string> = {
        "for-you":     `${API}/arena/feed`,
        "following":   `${API}/arena/feed/following`,
        "connections": `${API}/arena/feed/connections`,
      };
      const base = urlMap[activeTab];
      const params = new URLSearchParams({ page: "1" });
      if (activityFilter !== "all") params.set("type", activityFilter);
      const headers: HeadersInit = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`${base}?${params}`, { headers });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setPosts(safeArray<Post>(json.data ?? json));
      setFeedHasMore((json.current_page ?? 1) < (json.last_page ?? 1));
    } catch {}
    setLoadingPosts(false);
  }, [activeTab, activityFilter, authToken]);

  const loadMorePosts = async () => {
    if (loadingMorePosts || !feedHasMore) return;
    const nextPage = feedPage + 1;
    setLoadingMorePosts(true);
    try {
      const urlMap: Record<string, string> = {
        "for-you":     `${API}/arena/feed`,
        "following":   `${API}/arena/feed/following`,
        "connections": `${API}/arena/feed/connections`,
      };
      const base = urlMap[activeTab];
      const params = new URLSearchParams({ page: String(nextPage) });
      if (activityFilter !== "all") params.set("type", activityFilter);
      const headers: HeadersInit = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`${base}?${params}`, { headers });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setPosts(prev => [...prev, ...safeArray<Post>(json.data ?? json)]);
      setFeedPage(nextPage);
      setFeedHasMore((json.current_page ?? nextPage) < (json.last_page ?? nextPage));
    } catch {}
    setLoadingMorePosts(false);
  };

  // ── Fetch video feed — /showcase/discover (public endpoint) ──────────────
  const fetchVideos = useCallback(async () => {
    if (activeTab !== "videos") return;
    setLoadingVideos(true);
    try {
      const params = new URLSearchParams();
      if (position !== "All") params.set("position", position.toLowerCase());
      if (province !== "All provinces") params.set("province", province);
      const res = await fetch(`${API}/showcase/discover?${params}`);
      if (res.ok) {
        const d = await res.json();
        setVideos(safeArray<ArenaVideo>(d.data ?? d));
      }
    } catch {}
    setLoadingVideos(false);
  }, [activeTab, position, province]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  // ── Fetch stories (last 24h — public, no auth) ────────────────────────────
  useEffect(() => {
    fetch(`${API}/arena/stories`)
      .then(r => r.ok ? r.json() : { data: [] })
      .then(d => setStories(safeArray<Post>(d.data ?? d)))
      .catch(() => {});
  }, []);

  // ── Fetch suggested users (for-you tab only) ──────────────────────────────
  useEffect(() => {
    if (!token || !user || activeTab !== "for-you") return;
    fetch(`${API}/arena/suggested`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.data) setSuggestions(safeArray<SuggestedUser>(d.data)); })
      .catch(() => {});
  }, [token, user, activeTab]);

  // Scroll to the ?play= post once the feed has loaded
  useEffect(() => {
    if (!playId || loadingPosts) return;
    if (playRef.current) {
      playRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [playId, loadingPosts]);

  // ── Social actions (Document 15) ─────────────────────────────────────────

  const loadComments = async (postId: string) => {
    if (expandedComments[postId] !== undefined) {
      setExpandedComments(prev => { const s = { ...prev }; delete s[postId]; return s; });
      return;
    }
    // Open the section immediately so the spinner is visible before the API responds
    setExpandedComments(prev => ({ ...prev, [postId]: [] }));
    setLoadingComments(prev => ({ ...prev, [postId]: true }));
    try {
      const headers: HeadersInit = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`${API}/arena/posts/${postId}/comments?page=1`, { headers });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setExpandedComments(prev => ({ ...prev, [postId]: safeArray<Comment>(json.data ?? json) }));
      setCommentPages(prev => ({ ...prev, [postId]: 1 }));
      setCommentTotals(prev => ({ ...prev, [postId]: json.total ?? 0 }));
    } catch {
      // leave as [] — section stays open with "No comments yet" + input box
    }
    setLoadingComments(prev => ({ ...prev, [postId]: false }));
  };

  const loadMoreComments = async (postId: string) => {
    const nextPage = (commentPages[postId] ?? 1) + 1;
    setLoadingComments(prev => ({ ...prev, [postId]: true }));
    try {
      const headers: HeadersInit = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`${API}/arena/posts/${postId}/comments?page=${nextPage}`, { headers });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setExpandedComments(prev => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), ...safeArray<Comment>(json.data ?? json)],
      }));
      setCommentPages(prev => ({ ...prev, [postId]: nextPage }));
      setCommentTotals(prev => ({ ...prev, [postId]: json.total ?? prev[postId] ?? 0 }));
    } catch {}
    setLoadingComments(prev => ({ ...prev, [postId]: false }));
  };

  const deleteComment = async (postId: string, commentId: string) => {
    // Optimistic removal
    setExpandedComments(prev => ({
      ...prev,
      [postId]: (prev[postId] ?? []).filter(c => c.id !== commentId),
    }));
    setCommentTotals(prev => ({ ...prev, [postId]: Math.max(0, (prev[postId] ?? 1) - 1) }));
    try {
      await fetch(`${API}/arena/posts/${postId}/comments/${commentId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      // Update comment_count on the post card without a full refetch
      setPosts(prev => prev.map(p => p.id !== postId ? p : { ...p, comment_count: Math.max(0, p.comment_count - 1) }));
    } catch {
      // If it fails, re-fetch page 1 to restore state
      const headers: HeadersInit = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const cr = await fetch(`${API}/arena/posts/${postId}/comments?page=1`, { headers });
      if (cr.ok) {
        const cj = await cr.json();
        setExpandedComments(prev => ({ ...prev, [postId]: safeArray<Comment>(cj.data ?? cj) }));
        setCommentPages(prev => ({ ...prev, [postId]: 1 }));
        setCommentTotals(prev => ({ ...prev, [postId]: cj.total ?? 0 }));
      }
    }
  };

  const saveCommentEdit = async (postId: string, commentId: string) => {
    const body = editCommentBody.trim();
    if (!body) return;
    // Optimistic update
    setExpandedComments(prev => ({
      ...prev,
      [postId]: (prev[postId] ?? []).map(c => c.id === commentId ? { ...c, body } : c),
    }));
    setEditingComment(null);
    try {
      await fetch(`${API}/arena/posts/${postId}/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ body }),
      });
    } catch {
      // Revert on failure by re-fetching page 1
      const headers: HeadersInit = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const cr = await fetch(`${API}/arena/posts/${postId}/comments?page=1`, { headers });
      if (cr.ok) {
        const cj = await cr.json();
        setExpandedComments(prev => ({ ...prev, [postId]: safeArray<Comment>(cj.data ?? cj) }));
        setCommentPages(prev => ({ ...prev, [postId]: 1 }));
        setCommentTotals(prev => ({ ...prev, [postId]: cj.total ?? 0 }));
      }
    }
  };

  const submitReport = async (postId: string, commentId: string, reason: string) => {
    setReportingComment(null);
    setReportedComments(prev => new Set(prev).add(commentId));
    try {
      await fetch(`${API}/arena/posts/${postId}/comments/${commentId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ reason }),
      });
    } catch {
      // Silent — UI already shows "Reported"
    }
  };

  const submitPostReport = async (postId: string, reason: string) => {
    setReportingPost(null);
    setReportedPosts(prev => new Set(prev).add(postId));
    try {
      await fetch(`${API}/arena/posts/${postId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ reason }),
      });
    } catch {
      // Silent — UI already shows "Reported"
    }
  };

  const addComment = async (postId: string) => {
    const body = newComment[postId]?.trim();
    if (!body) return;
    if (!user) { setShowLoginPrompt(true); setTimeout(() => setShowLoginPrompt(false), 3000); return; }
    setSubmittingComment(prev => ({ ...prev, [postId]: true }));
    try {
      const res = await fetch(`${API}/arena/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ body }),
      });
      if (res.ok) {
        const json = await res.json();
        // Optimistically append — avoids a full re-fetch which would reset to page 1
        const newC: Comment = json.comment ?? {
          id: crypto.randomUUID(),
          body,
          created_at: new Date().toISOString(),
          user: { id: user.id, name: user.name, role: user.role },
        };
        setExpandedComments(prev => ({ ...prev, [postId]: [...(prev[postId] ?? []), newC] }));
        setCommentTotals(prev => ({ ...prev, [postId]: (prev[postId] ?? 0) + 1 }));
      }
      setNewComment(prev => ({ ...prev, [postId]: "" }));
      // Update comment_count on the post card without a full refetch
      setPosts(prev => prev.map(p => p.id !== postId ? p : { ...p, comment_count: p.comment_count + 1 }));
    } catch {}
    setSubmittingComment(prev => ({ ...prev, [postId]: false }));
  };

  const handleLike = async (postId: string, reaction = "heart") => {
    if (!user) { setShowLoginPrompt(true); setTimeout(() => setShowLoginPrompt(false), 3000); return; }
    // Optimistic: toggle off same reaction, otherwise mark new reaction
    setPosts(prev => prev.map(p => {
      if (p.id !== postId) return p;
      const toggling = p.my_reaction === reaction;
      return {
        ...p,
        liked:       toggling ? 0 : 1,
        like_count:  toggling ? p.like_count - 1 : (p.my_reaction ? p.like_count : p.like_count + 1),
        my_reaction: toggling ? null : reaction,
      };
    }));
    try {
      const res = await fetch(`${API}/arena/posts/${postId}/like`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reaction }),
      });
      if (res.ok) {
        const data = await res.json();
        // Sync server counts into state
        setPosts(prev => prev.map(p => p.id !== postId ? p : {
          ...p,
          like_count:  data.total  ?? p.like_count,
          my_reaction: data.reaction ?? null,
          reactions:   data.reactions ?? p.reactions,
          liked:       data.reaction ? 1 : 0,
        }));
      }
    } catch { fetchPosts(); }
  };

  const uploadMedia = async (file: File): Promise<string | null> => {
    try {
      // Guard: fail fast with a clear message if the session token is missing —
      // avoids sending "Authorization: Bearer null" to the backend.
      if (!authToken) {
        setMediaError("Your session has expired — please refresh the page and log in again.");
        return null;
      }
      // Step 1 — get presigned PUT URL (fast, <1s)
      const res = await fetch("/api/upload/presigned", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ fileName: file.name, contentType: file.type, source: "arena" }),
      });
      if (!res.ok) return null;
      const { uploadUrl, publicUrl } = await res.json();

      // R2 not configured on this server — uploadUrl will be empty string
      if (!uploadUrl) {
        setMediaError("Video uploads are not yet enabled. Post text-only for now, or contact the admin to enable storage.");
        return null;
      }
      if (!uploadUrl || !publicUrl) return null;

      // Step 2 — upload directly to R2 with progress tracking via XHR
      // Acquire screen wake lock so Samsung/Android battery manager doesn't kill
      // the TCP socket mid-upload when the screen dims.
      let wakeLock: WakeLockSentinel | null = null;
      try {
        if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
          wakeLock = await (navigator.wakeLock as { request: (type: string) => Promise<WakeLockSentinel> }).request("screen");
        }
      } catch { /* wake lock not supported — continue without it */ }

      try {
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("PUT", uploadUrl);
          xhr.setRequestHeader("Content-Type", file.type);
          // Fix 1 — explicit timeout so stalled mobile connections don't hang forever
          xhr.timeout = 120_000; // 2 minutes
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              setUploadProgress(Math.round((e.loaded / e.total) * 100));
            }
          };
          xhr.onload = () =>
            xhr.status >= 200 && xhr.status < 300
              ? resolve()
              : reject(new Error(`Upload failed (HTTP ${xhr.status}). Check R2 bucket permissions.`));
          // Fix 2 — timeout handler for stalled connections
          xhr.ontimeout = () =>
            reject(new Error("Upload timed out. Your connection may be too slow for this file size — try on Wi-Fi."));
          // onerror fires when the TCP connection is terminated with no HTTP response.
          // We cannot distinguish a cold-start rejection from a network drop or any
          // other connection failure — don't guess the cause in user-facing copy.
          xhr.onerror = () => {
            reject(new Error(
              "Connection dropped — could not upload the video. " +
              "Try switching to Wi-Fi or a stronger signal and try again."
            ));
          };
          xhr.send(file);
        });
      } finally {
        wakeLock?.release().catch(() => {});
      }

      return publicUrl as string;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown upload error";
      setMediaError(msg);
      console.error("uploadMedia error:", e);
      return null;
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaFile(file);
    setMediaType("image");
    setMediaPreview(URL.createObjectURL(file));
  };

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    const MB = file.size / (1024 * 1024);
    if (MB > 100) {
      setMediaError(`Video is ${Math.round(MB)}MB — max 100MB. Trim it or reduce resolution to 720p.`);
      if (videoInputRef.current) videoInputRef.current.value = "";
      return;
    }
    setMediaFile(file);
    setMediaType("video");
    setMediaPreview(URL.createObjectURL(file));
  };

  const clearMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    setMediaType(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
  };

  const handleCreatePost = async () => {
    if (!newPostBody.trim() && !mediaFile) return;
    if (!user) { setShowLoginPrompt(true); setTimeout(() => setShowLoginPrompt(false), 3000); return; }
    setSubmitting(true);
    try {
      let image_url: string | undefined;
      let video_url: string | undefined;
      if (mediaFile) {
        setUploadProgress(0);
        setUploadingMedia(true);
        const url = await uploadMedia(mediaFile);
        setUploadingMedia(false);
        setUploadProgress(0);
        if (!url) {
          // mediaError already set inside uploadMedia with the specific reason
          setSubmitting(false);
          return;
        }
        if (mediaType === "image") image_url = url;
        else video_url = url;
      }
      // Body is required by the backend — use a fallback when only media is posted
      const postBody = newPostBody.trim() || (mediaType === "image" ? "📸" : mediaType === "video" ? "🎥" : "");
      const payload: Record<string, unknown> = { body: postBody, post_type: "standard" };
      if (image_url) payload.image_url = image_url;
      if (video_url) payload.video_url = video_url;
      if (shareFb) payload.social_share_fb = true;
      // Guard: check token before sending to backend — avoids a confusing 401
      // when the session token is null (sends "Bearer null" without this check).
      if (!authToken) {
        throw new Error("Your session has expired — please refresh the page and log in again.");
      }
      const res = await fetch(`${API}/arena/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || `${res.status}`);
      }
      const json = await res.json();
      setNewPostBody("");
      clearMedia();
      setShareFb(false);
      setVisibilityNotice(json.visibility_notice ?? null);
      // Prepend the new post so pagination state is preserved
      const created: Post = json.post ?? json.data ?? { ...json, liked: 0, like_count: 0, comment_count: 0, created_at: new Date().toISOString() };
      if (created?.id) {
        setPosts(prev => [created, ...prev]);
      } else {
        fetchPosts();
      }
    } catch (e) { alert(`Could not create post: ${e instanceof Error ? e.message : "please try again"}`); }
    setSubmitting(false);
  };

  const handleDeletePost = async (postId: string) => {
    if (!window.confirm("Delete this post? This cannot be undone.")) return;
    setDeletingPostId(postId);
    try {
      await fetch(`${API}/arena/posts/${postId}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${authToken}` },
      });
      setPosts(prev => prev.filter(p => p.id !== postId));
    } catch { alert("Could not delete post. Please try again."); }
    setDeletingPostId(null);
    setPostMenuOpen(null);
  };

  const startEditPost = (post: Post) => {
    setEditingPostId(post.id);
    setEditBody(post.body);
    setPostMenuOpen(null);
  };

  const cancelEdit = () => {
    setEditingPostId(null);
    setEditBody("");
  };

  const handleSaveEdit = async (postId: string) => {
    const body = editBody.trim();
    if (!body) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`${API}/arena/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error();
      setPosts(prev => prev.map(p => p.id !== postId ? p : { ...p, body }));
      setEditingPostId(null);
      setEditBody("");
    } catch { alert("Could not save edit. Please try again."); }
    setSavingEdit(false);
  };

  const handleMakePublic = async (postId: string) => {
    setPromotingPostId(postId);
    setPostMenuOpen(null);
    try {
      const res = await fetch(`${API}/arena/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ visibility: "public" }),
      });
      if (!res.ok) throw new Error();
      setPosts(prev => prev.map(p => p.id !== postId ? p : { ...p, visibility: "public" }));
    } catch { alert("Could not update visibility. Please try again."); }
    setPromotingPostId(null);
  };

  const openTagPicker = async (postId: string) => {
    setTagPickerPostId(postId);
    setTagPlayerId("");
    setPostMenuOpen(null);
    if (user?.role === "coach" && tagSquad.length === 0) {
      setTagSquadLoading(true);
      try {
        const res = await fetch(`${API}/coach/squad`, {
          headers: { Authorization: `Bearer ${authToken}`, Accept: "application/json" },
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
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ for_player_id: tagPlayerId }),
      });
      if (!res.ok) throw new Error();
      setPosts(prev => prev.map(p => p.id !== tagPickerPostId ? p : { ...p, for_player_id: tagPlayerId }));
      setTagPickerPostId(null);
    } catch { alert("Could not tag this video. Please try again."); }
    setTagSaving(false);
  };

  const openAddToCase = async (postId: string) => {
    setAddToCasePostId(postId);
    setPostMenuOpen(null);
    if (userCases.length === 0) {
      setUserCasesLoading(true);
      try {
        const res = await fetch(`${API}/sponsorships/mine`, {
          headers: { Authorization: `Bearer ${authToken}`, Accept: "application/json" },
        });
        const j = await res.json();
        const all: { id: string; title: string; status: string; beneficiary_type: string }[] = j.data ?? [];
        // Coaches see only their team cases; players/others see all draft+live cases
        const filtered = user?.role === "coach"
          ? all.filter((c) => c.beneficiary_type === "team")
          : all.filter((c) => c.status === "draft" || c.status === "live");
        setUserCases(filtered);
      } catch { /* silent */ }
      setUserCasesLoading(false);
    }
  };

  const handleAddToCase = async (caseId: string, caseTitle: string) => {
    if (!addToCasePostId) return;
    setAddingToCase(true);
    const postId = addToCasePostId;
    try {
      const res = await fetch(`${API}/sponsorships/${caseId}/media/arena`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ arena_post_id: postId }),
      });
      if (!res.ok) throw new Error();
      setAddedToCases((prev) => ({ ...prev, [postId]: caseTitle }));
      setAddToCasePostId(null);
    } catch {
      alert("Could not add to case. Please try again.");
    }
    setAddingToCase(false);
  };

  const handleShare = async (postId: string) => {
    // If the post already has a share_token cached locally, use it immediately
    const cached = posts.find(p => p.id === postId)?.share_token;
    if (cached) {
      const url = `${window.location.origin}/v/${cached}`;
      await navigator.clipboard.writeText(url);
      setCopiedShare(prev => ({ ...prev, [postId]: true }));
      setTimeout(() => setCopiedShare(prev => ({ ...prev, [postId]: false })), 2500);
      return;
    }

    // No cached token — request one from the backend (requires auth)
    if (!authToken) { setShowLoginPrompt(true); setTimeout(() => setShowLoginPrompt(false), 3000); return; }

    try {
      const res = await fetch(`${API}/arena/posts/${postId}/share`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) throw new Error();
      const json = await res.json();
      const token: string = json.share_token;
      const url = `${window.location.origin}/v/${token}`;

      // Cache the token on the local post so future clicks are instant
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, share_token: token } : p));

      await navigator.clipboard.writeText(url);
      setCopiedShare(prev => ({ ...prev, [postId]: true }));
      setTimeout(() => setCopiedShare(prev => ({ ...prev, [postId]: false })), 2500);
    } catch {
      // Fallback: copy the standard (auth-required) Arena URL
      await navigator.clipboard.writeText(`${window.location.origin}/arena`);
      setCopiedShare(prev => ({ ...prev, [postId]: true }));
      setTimeout(() => setCopiedShare(prev => ({ ...prev, [postId]: false })), 2500);
    }
  };

  // ── Video actions (Document 14) ───────────────────────────────────────────

  const handleFollow = async (playerId: string) => {
    if (!authToken) { window.location.href = "/login"; return; }
    try {
      await fetch(`${API}/arena/follow/${playerId}`, {
        method: "POST", headers: { Authorization: `Bearer ${authToken}` },
      });
      setFollowing(prev => new Set([...prev, playerId]));
    } catch {}
  };

  const followSuggestion = async (id: string) => {
    setFollowedSuggestions(prev => new Set(prev).add(id));
    try {
      await fetch(`${API}/arena/follow/${id}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token ?? ""}` },
      });
    } catch {}
  };

  const handlePipeline = (userId: string, userName: string) => {
    if (!authToken) { window.location.href = "/login"; return; }
    sessionStorage.setItem("pipeline_add", JSON.stringify({ id: userId, name: userName }));
    window.location.href = "/scout/pipeline";
  };

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  if (!hasHydrated) return (
    <div className="min-h-screen" style={{ backgroundColor: BG }}>
      <div className="bg-gradient-to-r from-[#1a5c2a] to-[#0d3d1a] h-20" />
      <div className="max-w-4xl mx-auto px-4 py-6 animate-pulse space-y-4">
        {[1,2,3].map(i => (
          <div key={i} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
            <div className="flex gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-gray-200" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="h-3 bg-gray-200 rounded w-1/3" />
                <div className="h-2 bg-gray-100 rounded w-1/4" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-3 bg-gray-200 rounded w-full" />
              <div className="h-3 bg-gray-200 rounded w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ backgroundColor: BG }}>
      <Suspense fallback={null}>
        <PlayParamReader setPlayId={setPlayId} />
      </Suspense>
      <ArenaNav userName={user?.name ?? ""} />

      {/* Hero banner */}
      <div className="bg-gradient-to-r from-[#1a5c2a] to-[#0d3d1a] text-white">
        <div className="max-w-4xl mx-auto px-4 py-6">
          <div className="flex items-center gap-3">
            <Globe size={28} className="text-[#f0b429]" />
            <div>
              <h1 className="text-2xl font-black">The Arena</h1>
              <p className="text-white/70 text-sm">
                Where talent gets discovered.{" "}
                {!user && "Sign in to post, like, and comment."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Guest banner */}
      {!user && (
        <div className="bg-[#1a5c2a]/95 border-b border-[#f0b429]/20 py-3 px-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 text-white/90">
              <LogIn size={15} className="text-[#f0b429] shrink-0" />
              <span className="text-sm">You&apos;re browsing as a guest — join free to post, like, and comment.</span>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/login" className="px-4 py-1.5 border border-white/30 text-white rounded-lg text-sm font-semibold hover:bg-white/10 transition">
                Sign In
              </Link>
              <Link href="/register" className="px-4 py-1.5 bg-[#f0b429] text-[#1a3a1a] rounded-lg text-sm font-bold hover:bg-[#e0a420] transition">
                Join Free
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Menu backdrop — closes ⋮ menu on outside click */}
      {postMenuOpen && (
        <div className="fixed inset-0 z-10" onClick={() => setPostMenuOpen(null)} />
      )}

      {/* Tag-for-sponsorship picker modal */}
      {tagPickerPostId && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40"
          onClick={() => setTagPickerPostId(null)}>
          <div className="bg-white w-full sm:w-96 rounded-t-2xl sm:rounded-2xl p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-gray-900 mb-1">Tag video for sponsorship</h3>
            <p className="text-xs text-gray-500 mb-4">Link this video to a player&apos;s eligibility count.</p>
            {tagSquadLoading ? (
              <p className="text-sm text-gray-400">Loading squad…</p>
            ) : user?.role === "admin" ? (
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">Player ID</label>
                <input
                  value={tagPlayerId}
                  onChange={(e) => setTagPlayerId(e.target.value)}
                  placeholder="Paste player UUID…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                />
              </div>
            ) : tagSquad.length === 0 ? (
              <p className="text-sm text-gray-400">No active squad members found.</p>
            ) : (
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">Select squad member</label>
                <select
                  value={tagPlayerId}
                  onChange={(e) => setTagPlayerId(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                >
                  <option value="">— choose player —</option>
                  {tagSquad.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex gap-2 mt-4">
              <button
                onClick={handleTag}
                disabled={tagSaving || !tagPlayerId}
                className="flex-1 bg-[#1a5c2a] text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-[#145222] disabled:opacity-50 transition-colors"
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

      {/* Add-to-case picker modal */}
      {addToCasePostId && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40"
          onClick={() => setAddToCasePostId(null)}
        >
          <div
            className="bg-white w-full sm:w-96 rounded-t-2xl sm:rounded-2xl p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-gray-900 mb-1">Add video to a sponsorship case</h3>
            <p className="text-xs text-gray-500 mb-4">
              {user?.role === "coach"
                ? "Pick one of your team&apos;s cases to add this video to."
                : "Pick one of your cases to add this video to."}
            </p>
            {userCasesLoading ? (
              <p className="text-sm text-gray-400 py-2">Loading cases…</p>
            ) : userCases.length === 0 ? (
              <div className="text-sm text-gray-500 py-2 space-y-2">
                <p>No cases found.</p>
                <a
                  href={user?.role === "coach" ? "/sponsorships/new?type=team" : "/sponsorships/new"}
                  className="inline-block text-xs font-semibold text-[#1a5c2a] underline"
                >
                  Create a sponsorship case →
                </a>
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto mb-4">
                {userCases.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => handleAddToCase(c.id, c.title)}
                    disabled={addingToCase}
                    className="w-full flex items-center justify-between gap-3 border border-gray-200 rounded-xl px-3 py-2.5 text-left hover:border-[#1a5c2a] hover:bg-green-50 transition-colors disabled:opacity-50"
                  >
                    <span className="text-sm font-medium text-gray-800 truncate">{c.title}</span>
                    <span className={`flex-shrink-0 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                      c.status === "live"
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-500"
                    }`}>
                      {c.status}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => setAddToCasePostId(null)}
              className="w-full border border-gray-200 text-gray-700 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Login toast */}
      {showLoginPrompt && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-2 rounded-lg shadow-lg text-sm">
          Please sign in to interact with posts
        </div>
      )}

      <div className="max-w-4xl mx-auto px-4 py-6">

        {/* ── Tab navigation ───────────────────────────────────────────────── */}
        <div className="flex gap-2 mb-6 border-b border-gray-200 pb-2 overflow-x-auto">
          {([
            { key: "for-you",     label: "For You" },
            { key: "following",   label: "Following" },
            { key: "connections", label: "Connections" },
            { key: "videos",      label: "🎥 Videos" },
            { key: "pathways",    label: "🎓 Pathways" },
          ] as const).map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition whitespace-nowrap ${
                activeTab === t.key
                  ? "bg-[#1a5c2a] text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ── VIDEO TAB (from Document 14) ───────────────────────────────── */}
        {activeTab === "videos" && (
          <div>
            {/* Filter bar */}
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <h2 className="text-sm font-black text-gray-700 uppercase tracking-wide">Training videos</h2>
              <button onClick={() => setShowFilters(!showFilters)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition">
                <Filter size={14} /> Filter
              </button>
            </div>

            {showFilters && (
              <div className="flex gap-3 mb-4 flex-wrap">
                <select value={position} onChange={e => setPosition(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-gray-200 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]">
                  {POSITIONS.map(p => <option key={p}>{p}</option>)}
                </select>
                <select value={province} onChange={e => setProvince(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-gray-200 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]">
                  {PROVINCES.map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
            )}

            {loadingVideos ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-2 border-[#1a5c2a] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : videos.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
                <Video size={48} className="mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500 mb-4">
                  {position !== "All" || province !== "All provinces"
                    ? "No videos match your filters."
                    : "No training videos posted yet."
                  }
                </p>
                {user ? (
                  <Link href="/player/drills"
                    className="inline-block px-5 py-2 rounded-lg text-sm font-bold text-white"
                    style={{ background: GRS_GREEN }}>
                    Upload a drill video →
                  </Link>
                ) : (
                  <Link href="/register"
                    className="inline-block px-5 py-2 rounded-lg text-sm font-bold text-white"
                    style={{ background: GRS_GREEN }}>
                    Join free to share your videos →
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {videos.map(video => {
                  const playerName = video.user?.name ?? "Player";
                  const initial = playerName.charAt(0).toUpperCase();
                  const meta = [video.user?.position, video.user?.sport, video.user?.province].filter(Boolean).join(" · ");
                  return (
                  <div key={video.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">

                    {/* Player row */}
                    <div className="p-4 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm" style={{ background: GRS_GREEN }}>
                        {initial}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-gray-900 text-sm">{playerName}</div>
                        {meta && <div className="text-xs text-gray-400">{meta}</div>}
                      </div>
                      {video.ai_rating != null && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-50 text-green-700">
                          AI {video.ai_rating}/10
                        </span>
                      )}
                    </div>

                    {/* Inline video */}
                    <div
                      className="relative bg-black"
                      style={{ aspectRatio: "16/9", cursor: "pointer" }}
                      onClick={() => setActiveVideo(video.id)}>
                      {activeVideo === video.id ? (
                        <video src={video.video_url} controls autoPlay
                          className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gray-900">
                          <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm">
                            <Play size={24} className="text-white ml-1" />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Skill + stats */}
                    <div className="px-4 pt-3 pb-1">
                      <p className="text-sm font-semibold text-gray-800 capitalize">{video.skill_type}</p>
                      {video.top_strength && <p className="text-xs text-gray-500 mt-0.5">{video.top_strength}</p>}
                      <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                        <span className="flex items-center gap-1"><Eye size={11}/>{video.view_count}</span>
                        <span className="flex items-center gap-1"><Heart size={11}/>{video.like_count}</span>
                        <span className="ml-auto">{timeAgo(video.created_at)}</span>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="px-4 pb-4 pt-2 flex items-center gap-2 flex-wrap">
                      {video.user?.id && (
                        <Link href={`/arena/profile/${video.user.id}`}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-600 hover:border-[#1a5c2a] hover:text-[#1a5c2a] transition">
                          View Profile
                        </Link>
                      )}
                      {/* Follow */}
                      <button onClick={() => handleFollow(video.user_id)}
                        disabled={following.has(video.user_id)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          following.has(video.user_id)
                            ? "bg-gray-100 text-gray-400 cursor-default"
                            : "bg-[#1a5c2a] text-white hover:bg-[#2a6e3a]"
                        }`}>
                        <UserPlus size={12} />
                        {following.has(video.user_id) ? "Following" : "Follow"}
                      </button>
                      {/* Pipeline — scouts only */}
                      {user?.role === "scout" && (
                        <button onClick={() => handlePipeline(video.user_id, playerName)}
                          disabled={pipedPlayers.has(video.user_id)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition"
                          style={{
                            borderColor: GRS_GOLD,
                            color: pipedPlayers.has(video.user_id) ? "#aaa" : GRS_GOLD,
                            background: pipedPlayers.has(video.user_id) ? "#faeeda" : "transparent",
                          }}>
                          <Users size={12} />
                          {pipedPlayers.has(video.user_id) ? "In pipeline" : "+ Pipeline"}
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── PATHWAYS TAB ─────────────────────────────────────────────────── */}
        {activeTab === "pathways" && (
          <div>
            {!user ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                <GraduationCap size={40} className="mx-auto mb-3 text-gray-300" />
                <p className="text-gray-600 font-semibold mb-1">Sign in to see your scholarship matches</p>
                <p className="text-gray-400 text-sm mb-4">We match your THUTO score, position, and reel against 25+ programs.</p>
                <div className="flex items-center justify-center gap-3 flex-wrap">
                  <a href="/login" className="inline-block px-5 py-2 rounded-lg text-sm font-bold text-white" style={{ background: GRS_GREEN }}>
                    Sign in →
                  </a>
                  <a href="/register" className="inline-block px-5 py-2 rounded-lg text-sm font-bold border" style={{ borderColor: GRS_GREEN, color: GRS_GREEN }}>
                    Join free →
                  </a>
                </div>
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#f0fdf4" }}>
                      <GraduationCap size={20} color={GRS_GREEN} />
                    </div>
                    <div>
                      <p className="text-sm font-black text-gray-900">Scholarship Pathways</p>
                      <p className="text-xs text-gray-500">
                        {scholarshipMatches.length > 0
                          ? `${scholarshipMatches.length} programs matched · sorted by fit`
                          : "Complete your profile and reel for more matches"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Match cards */}
                {scholarshipMatches.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                    <p className="text-gray-500 text-sm mb-2">No matches yet.</p>
                    <p className="text-gray-400 text-xs mb-4">
                      Build your Scholarship Reel and set a target pathway in your passport to unlock matches.
                    </p>
                    <Link href="/player/passport" prefetch={false} className="inline-block px-5 py-2 rounded-lg text-sm font-bold text-white" style={{ background: GRS_GREEN }}>
                      Build My Passport →
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {scholarshipMatches.map((match) => (
                      <ScholarshipAlertCard
                        key={match.program.id}
                        match={match}
                        onAddToOutreach={(programId) => {
                          window.location.href = `/player/pathway?program=${programId}`;
                        }}
                      />
                    ))}
                  </div>
                )}

                {/* CTA to complete reel */}
                {scholarshipMatches.length > 0 && (
                  <div className="mt-4 bg-amber-50 border border-amber-200 rounded-2xl p-4 text-center">
                    <p className="text-xs text-amber-700 font-semibold mb-2">
                      Complete your Scholarship Reel to improve your match scores
                    </p>
                    <Link href="/player/passport" prefetch={false} className="inline-block px-4 py-2 rounded-lg text-xs font-bold text-white" style={{ background: GRS_GOLD }}>
                      Edit Reel →
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── SOCIAL FEED TABS ───────────────────────────────────────────────── */}
        {activeTab !== "videos" && activeTab !== "pathways" && (
          <>
            {/* ── Stories carousel (last 24h) ── */}
            {activeTab === "for-you" && stories.length > 0 && (
              <div className="mb-4 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                <div className="flex gap-3 pb-1" style={{ width: "max-content" }}>
                  {stories.map((story) => {
                    const name = story.user?.name ?? "?";
                    const initials = name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase();
                    const ringColor =
                      story.post_type === "achievement" ? "#c8962a" :
                      story.post_type === "milestone"   ? "#1a5c2a" :
                      story.post_type === "video"       ? "#0369a1" : "#6b7280";
                    return (
                      <a key={story.id}
                        href={story.share_token ? `/arena?play=${story.share_token}` : `/arena?play=${story.id}`}
                        className="flex flex-col items-center gap-1 flex-shrink-0 group">
                        <div className="w-14 h-14 rounded-full p-0.5" style={{ background: ringColor }}>
                          <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-sm font-bold" style={{ color: ringColor }}>
                            {initials}
                          </div>
                        </div>
                        <span className="text-xs text-gray-500 max-w-[56px] truncate group-hover:text-gray-800 transition-colors">
                          {name.split(" ")[0]}
                        </span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Create post — logged-in users only; guests see a join nudge */}
            {!user && (
              <Link href="/register" className="block bg-white rounded-2xl p-4 mb-6 shadow-sm border border-gray-200 hover:border-[#1a5c2a]/30 transition group">
                <div className="flex gap-3 items-center">
                  <div className="w-10 h-10 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center text-gray-400 group-hover:border-[#1a5c2a]/40 transition">
                    <span className="text-lg">+</span>
                  </div>
                  <span className="text-sm text-gray-400 group-hover:text-[#1a5c2a] transition">
                    Join free to share your progress, highlights, and achievements...
                  </span>
                </div>
              </Link>
            )}
            {user && (
              <div className="bg-white rounded-2xl p-4 mb-6 shadow-sm border border-gray-200">
                <div className="flex gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#1a5c2a] flex items-center justify-center text-white font-bold">
                    {user.name?.charAt(0) || "U"}
                  </div>
                  <div className="flex-1">
                    <textarea
                      value={newPostBody}
                      onChange={e => setNewPostBody(e.target.value)}
                      placeholder="Share your progress, highlight, or achievement..."
                      className="w-full p-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a] resize-none"
                      rows={2}
                    />
                    {/* Media preview */}
                    {mediaPreview && (
                      <div className="relative mt-2 rounded-xl overflow-hidden border border-gray-200">
                        {mediaType === "image"
                          ? <img src={mediaPreview} alt="Preview" className="w-full max-h-64 object-cover" />
                          : <video src={mediaPreview} className="w-full max-h-64" controls />
                        }
                        <button onClick={clearMedia}
                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 text-white text-xs flex items-center justify-center hover:bg-black/80">
                          ✕
                        </button>
                      </div>
                    )}
                    {/* Upload progress bar */}
                    {uploadingMedia && (
                      <div className="mt-2">
                        <div className="flex justify-between text-xs text-gray-500 mb-1">
                          <span>Uploading{mediaType === "video" ? " video" : " photo"}…</span>
                          <span>{uploadProgress}%</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-1.5">
                          <div
                            className="bg-[#1a5c2a] h-1.5 rounded-full transition-all duration-200"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {/* File size error */}
                    {mediaError && (
                      <p className="mt-2 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{mediaError}</p>
                    )}
                    {/* DOB missing — age cannot be verified */}
                    {!user.age_group && (
                      <div className="mt-2 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        <span className="text-amber-600 text-base leading-none mt-px">⚠️</span>
                        <p className="text-xs text-amber-700">
                          Your age hasn&apos;t been verified yet. Posts may be set to private until you{" "}
                          <Link href="/player/profile" prefetch={false} className="underline font-semibold">add your date of birth</Link>.
                        </p>
                      </div>
                    )}
                    {/* Visibility notice — returned by backend when post was forced private */}
                    {visibilityNotice && (
                      <div className="mt-2 flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                        <span className="text-blue-500 text-base leading-none mt-px">🔒</span>
                        <p className="text-xs text-blue-700 flex-1">{visibilityNotice}</p>
                        <button onClick={() => setVisibilityNotice(null)} className="text-blue-400 hover:text-blue-600 text-xs font-bold shrink-0">✕</button>
                      </div>
                    )}
                    <div className="flex justify-between items-center mt-2">
                      <div className="flex gap-2 items-center">
                        <button onClick={() => { setMediaError(null); imageInputRef.current?.click(); }}
                          className={`p-2 transition ${mediaType === "image" ? "text-[#1a5c2a]" : "text-gray-400 hover:text-[#1a5c2a]"}`}
                          title="Add photo">
                          <Image size={18} />
                        </button>
                        <button onClick={() => { setMediaError(null); videoInputRef.current?.click(); }}
                          className={`p-2 transition ${mediaType === "video" ? "text-[#1a5c2a]" : "text-gray-400 hover:text-[#1a5c2a]"}`}
                          title="Add video (MP4, 720p, under 50MB for fastest upload)">
                          <Video size={18} />
                        </button>
                      </div>
                      <button onClick={handleCreatePost}
                        disabled={submitting || uploadingMedia || (!newPostBody.trim() && !mediaFile)}
                        className="px-4 py-2 bg-[#1a5c2a] text-white rounded-lg text-sm font-bold hover:bg-[#2a6e3a] transition disabled:opacity-50">
                        {uploadingMedia ? `${uploadProgress}%` : submitting ? "Posting…" : "Post"}
                      </button>
                    </div>
                    {/* Facebook share opt-in — confirmed adults only (null/unknown age hidden) */}
                    {user && ["18_25", "26_plus"].includes(user.age_group ?? "") && (
                      <>
                        <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={shareFb}
                            onChange={(e) => setShareFb(e.target.checked)}
                            className="h-4 w-4 rounded border-gray-300 accent-[#1a5c2a]"
                          />
                          <span className="text-xs text-gray-500">Share on GRS Facebook Page</span>
                        </label>
                        <a
                          href="https://www.facebook.com/share/19sT3zcLug/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-6 text-xs text-blue-600 hover:underline"
                        >
                          Follow the GRS Facebook Page ↗
                        </a>
                      </>
                    )}
                    {/* Hidden file inputs */}
                    <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelect} />
                    <input ref={videoInputRef} type="file" accept="video/mp4,video/quicktime,video/*" className="hidden" onChange={handleVideoSelect} />
                  </div>
                </div>
              </div>
            )}

            {/* Facebook page follow nudge — hidden for under-13 users */}
            {user?.age_group !== 'under_13' && (
              <div className="flex items-center justify-end mb-2">
                <a
                  href="https://www.facebook.com/share/19sT3zcLug/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:underline font-medium"
                >
                  📘 Follow GRS on Facebook
                </a>
              </div>
            )}

            {/* Activity filter chips */}
            <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
              {[
                { key: "all",              label: "All" },
                { key: "drill_completion", label: "⚽ Drills" },
                { key: "aq_score",         label: "📈 AQ" },
                { key: "tier_unlock",      label: "🏆 Tiers" },
                { key: "session",          label: "🤖 Scored" },
                { key: "streak",           label: "🔥 Streaks" },
                { key: "gemini_drill",     label: "🤖 AI Drills" },
              ].map(chip => (
                <button
                  key={chip.key}
                  onClick={() => setActivityFilter(chip.key)}
                  className={`px-3 py-1 text-xs font-semibold rounded-full whitespace-nowrap transition ${
                    activityFilter === chip.key
                      ? "bg-[#1a5c2a] text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}>
                  {chip.label}
                </button>
              ))}
            </div>

            {/* People you may know — for-you tab only */}
            {activeTab === "for-you" && user && suggestions.filter(s => !dismissedSuggestions.has(s.id)).length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 px-1">People you may know</p>
                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                  {suggestions
                    .filter(s => !dismissedSuggestions.has(s.id))
                    .slice(0, 6)
                    .map(s => {
                      const roleColor = s.role === "coach" ? "#0369a1" : s.role === "scout" ? "#7c3aed" : GRS_GREEN;
                      const followed  = followedSuggestions.has(s.id);
                      return (
                        <div key={s.id} className="relative flex-shrink-0 w-36 bg-white rounded-2xl border border-gray-200 p-3 flex flex-col items-center gap-2">
                          <button
                            onClick={() => setDismissedSuggestions(prev => new Set(prev).add(s.id))}
                            className="absolute top-2 right-2 text-gray-300 hover:text-gray-500 transition-colors"
                            aria-label="Dismiss">
                            <X size={12} />
                          </button>
                          <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold"
                            style={{ background: roleColor }}>
                            {s.initials}
                          </div>
                          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full text-white"
                            style={{ background: roleColor }}>
                            {s.role}
                          </span>
                          <p className="text-[11px] text-gray-500 text-center leading-tight">{s.match_reason}</p>
                          <button
                            onClick={() => followSuggestion(s.id)}
                            disabled={followed}
                            className="w-full text-xs font-bold py-1 rounded-lg border transition-colors"
                            style={{
                              borderColor: followed ? "#d1d5db" : GRS_GREEN,
                              color:       followed ? "#9ca3af" : GRS_GREEN,
                              background:  followed ? "#f9fafb" : "transparent",
                            }}>
                            {followed ? "✓ Following" : "+ Follow"}
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Posts feed */}
            {!user && (activeTab === "following" || activeTab === "connections") ? (
              <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
                <Users size={48} className="mx-auto text-gray-300 mb-3" />
                <p className="text-gray-700 font-semibold mb-1">
                  {activeTab === "following"
                    ? "Sign in to see posts from people you follow"
                    : "Sign in to see posts from your connections"}
                </p>
                <p className="text-gray-400 text-sm mb-4">Join GrassRoots Sports to build your network.</p>
                <div className="flex items-center justify-center gap-3 flex-wrap">
                  <a href="/login" className="inline-block px-5 py-2 rounded-lg text-sm font-bold text-white" style={{ background: GRS_GREEN }}>
                    Sign in →
                  </a>
                  <a href="/register" className="inline-block px-5 py-2 rounded-lg text-sm font-bold border" style={{ borderColor: GRS_GREEN, color: GRS_GREEN }}>
                    Join free →
                  </a>
                </div>
              </div>
            ) : loadingPosts ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-2 border-[#1a5c2a] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : posts.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-2xl border border-gray-200">
                <Globe size={48} className="mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500">
                  {activeTab === "following"
                    ? "No posts from people you follow yet."
                    : activeTab === "connections"
                    ? "No posts from your connections yet."
                    : "No posts yet. Be the first to share!"
                  }
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {posts.map(post => {
                  const isOwner = user?.id === post.user_id || user?.id === post.user?.id;
                  const isEditing = editingPostId === post.id;
                  const isDeleting = deletingPostId === post.id;
                  const menuOpen = postMenuOpen === post.id;
                  return (
                  <div key={post.id}
                    ref={post.id === playId ? playRef : undefined}
                    className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden relative"
                    style={
                      post.id === playId
                        ? { borderColor: "#c8962a", boxShadow: "0 0 0 3px rgba(200,150,42,0.25)" }
                        : post.post_type === "milestone" || post.post_type === "achievement"
                        ? { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }
                        : post.post_type === "prediction_upgrade"
                        ? { borderColor: "#fde68a" }
                        : {}
                    }>

                    {/* Post header */}
                    <div className="p-4 flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-r from-[#1a5c2a] to-[#2a6e3a] flex items-center justify-center text-white font-bold flex-shrink-0">
                        {post.user?.name?.charAt(0) || "U"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-gray-900">{post.user?.name || post.user?.role || "Player"}</span>
                          <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">
                            {post.user?.role || "Player"}
                          </span>
                          {post.sport && (
                            <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">{post.sport}</span>
                          )}
                          {post.province && (
                            <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">📍 {post.province}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p className="text-xs text-gray-400">{timeAgo(post.created_at)}</p>
                          {post.from_whatsapp && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] bg-green-50 text-green-700 px-1.5 py-0.5 rounded-full border border-green-200">
                              <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.136.558 4.14 1.535 5.878L.057 23.25a.75.75 0 00.918.919l5.453-1.476A11.953 11.953 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.96 0-3.8-.53-5.383-1.453l-.386-.228-3.99 1.08 1.086-3.888-.245-.399A9.956 9.956 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/></svg>
                              WhatsApp
                            </span>
                          )}
                        </div>

                        {/* Body — inline editor or plain text */}
                        {isEditing ? (
                          <div className="mt-2">
                            <textarea
                              value={editBody}
                              onChange={e => setEditBody(e.target.value)}
                              maxLength={280}
                              rows={3}
                              className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a] resize-none"
                            />
                            <div className="flex gap-2 mt-1">
                              <button onClick={() => handleSaveEdit(post.id)}
                                disabled={savingEdit || !editBody.trim()}
                                className="flex items-center gap-1 px-3 py-1.5 bg-[#1a5c2a] text-white rounded-lg text-xs font-bold disabled:opacity-50">
                                <Check size={12} /> {savingEdit ? "Saving…" : "Save"}
                              </button>
                              <button onClick={cancelEdit}
                                className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 text-gray-600 rounded-lg text-xs font-medium">
                                <X size={12} /> Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-gray-800 mt-2 whitespace-pre-wrap">{post.body}</p>
                        )}

                        {post.aq_at_post && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <div className="inline-flex items-center gap-1 bg-green-50 text-green-700 text-[10px] px-2 py-0.5 rounded-full">
                              🏆 AQ: {post.aq_at_post}
                            </div>
                            {post.recorded_by && (
                              <div className={`inline-flex items-center text-[10px] px-2 py-0.5 rounded-full border ${
                                post.recorded_by === 'coach'
                                  ? 'bg-blue-50 text-blue-600 border-blue-200'
                                  : 'bg-gray-50 text-gray-500 border-gray-200'
                              }`}>
                                {post.recorded_by === 'coach' ? '👤 Coach-recorded' : '📱 Self-recorded'}{post.has_video ? ' · Video-verified' : ''}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Activity enrichment card */}
                        {post.activity_type === "drill_completion" && post.activity_data && (
                          <div className="mt-2 rounded-xl bg-green-50 border border-green-200 px-3 py-2 text-xs text-green-800">
                            <span className="font-bold">⚽ Drill completed</span>
                            {post.activity_data.drillName && (
                              <span className="ml-1 text-green-700">· {String(post.activity_data.drillName)}</span>
                            )}
                            {post.activity_data.position && (
                              <span className="ml-1 text-green-600">· {String(post.activity_data.position)}</span>
                            )}
                          </div>
                        )}
                        {post.activity_type === "session_milestone" && post.activity_data && (
                          <div className="mt-2 rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-800">
                            <span className="font-bold">📈 Score improved</span>
                            {post.activity_data.new_score !== undefined && (
                              <span className="ml-1">→ {String(post.activity_data.new_score)}</span>
                            )}
                          </div>
                        )}
                        {post.activity_type === "prediction_upgrade" && post.activity_data && (
                          <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                            <span className="font-bold">⬆️ Level up</span>
                            {post.activity_data.new_label && (
                              <span className="ml-1 font-semibold">· {String(post.activity_data.new_label)}</span>
                            )}
                          </div>
                        )}
                        {post.activity_type === "gemini_drill" && post.activity_data && (
                          <div className="mt-2 rounded-xl bg-purple-50 border border-purple-200 px-3 py-2 text-xs text-purple-800">
                            <span className="font-bold">🤖 AI Drill Analysis</span>
                            {post.activity_data.drillName && (
                              <span className="ml-1 text-purple-700">· {String(post.activity_data.drillName)}</span>
                            )}
                            {post.activity_data.score !== undefined && (
                              <span className="ml-2 font-semibold text-purple-900">{String(post.activity_data.score)}/10</span>
                            )}
                          </div>
                        )}

                        {/* Scout / coach action row — shown on player posts */}
                        {post.user?.role === "player" && !isOwner && (
                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            <Link
                              href={`/scout/pipeline?playerId=${post.user_id}`}
                              className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-[#1a5c2a] text-[#1a5c2a] hover:bg-green-50 transition">
                              + Add to Pipeline
                            </Link>
                            <Link
                              href={`/passport/${post.user?.passport_token ?? post.user_id}`}
                              className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition">
                              View Passport →
                            </Link>
                          </div>
                        )}
                      </div>

                      {/* ⋮ owner menu */}
                      {isOwner && !isEditing && (
                        <div className="relative flex-shrink-0">
                          <button onClick={() => setPostMenuOpen(menuOpen ? null : post.id)}
                            className="p-1.5 rounded-full text-gray-600 bg-gray-100 hover:bg-gray-200 hover:text-gray-900 transition">
                            <MoreVertical size={16} />
                          </button>
                          {menuOpen && (
                            <div className="absolute right-0 top-8 z-20 w-36 bg-white rounded-xl shadow-lg border border-gray-200 py-1 text-sm">
                              <button onClick={() => startEditPost(post)}
                                className="w-full flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50 transition">
                                <Pencil size={14} /> Edit
                              </button>
                              {post.video_url && post.visibility !== "public" && (
                                <button
                                  onClick={() => handleMakePublic(post.id)}
                                  disabled={promotingPostId === post.id}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-blue-600 hover:bg-blue-50 transition disabled:opacity-50">
                                  <Globe size={14} /> {promotingPostId === post.id ? "Saving…" : "Make Public"}
                                </button>
                              )}
                              {post.video_url && (user?.role === "coach" || user?.role === "admin") && (
                                <button
                                  onClick={() => openTagPicker(post.id)}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-[#1a5c2a] hover:bg-green-50 transition">
                                  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                                  Tag for sponsorship
                                </button>
                              )}
                              {post.video_url && (user?.role === "coach" || user?.role === "admin") && (
                                <button
                                  onClick={() => openAddToCase(post.id)}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-[#1a5c2a] hover:bg-green-50 transition">
                                  <Briefcase size={14} /> Add to case
                                </button>
                              )}
                              <button onClick={() => handleDeletePost(post.id)}
                                disabled={isDeleting}
                                className="w-full flex items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50 transition disabled:opacity-50">
                                <Trash2 size={14} /> {isDeleting ? "Deleting…" : "Delete"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      {/* 🚩 report button for non-owners */}
                      {!isOwner && user && !isEditing && (
                        <div className="relative flex-shrink-0">
                          {reportedPosts.has(post.id) ? (
                            <span className="text-[10px] text-red-400 font-semibold px-1">Reported</span>
                          ) : (
                            <button
                              onClick={() => setReportingPost(reportingPost === post.id ? null : post.id)}
                              title="Report post"
                              className="p-1.5 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition">
                              <Flag size={14} />
                            </button>
                          )}
                          {reportingPost === post.id && (
                            <div className="absolute right-0 top-8 z-20 w-44 bg-white rounded-xl shadow-lg border border-gray-200 py-1 text-xs">
                              {(["offensive", "spam", "harassment", "misinformation", "other"] as const).map(reason => (
                                <button key={reason}
                                  onClick={() => submitPostReport(post.id, reason)}
                                  className="w-full text-left px-3 py-2 text-gray-700 hover:bg-red-50 hover:text-red-700 capitalize transition">
                                  {reason}
                                </button>
                              ))}
                              <button onClick={() => setReportingPost(null)}
                                className="w-full text-left px-3 py-2 text-gray-400 hover:bg-gray-50 transition border-t border-gray-100">
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Media */}
                    {post.video_url && (
                      <div className="relative aspect-video bg-black">
                        <video src={post.video_url} className="w-full h-full object-cover" controls />
                      </div>
                    )}
                    {post.video_url && post.for_player_id && (
                      <div className="px-4 pt-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1a5c2a] bg-green-50 border border-[#1a5c2a]/20 rounded-full px-2 py-0.5">
                          <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                          Tagged for sponsorship
                        </span>
                      </div>
                    )}
                    {/* Inline "Add to case" button — for all owners with a video post */}
                    {isOwner && post.video_url && (
                      <div className="px-4 pt-2">
                        {addedToCases[post.id] ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1a5c2a] bg-green-50 border border-[#1a5c2a]/20 rounded-full px-2.5 py-1">
                            <Check size={10} /> Added to &ldquo;{addedToCases[post.id]}&rdquo;
                          </span>
                        ) : (
                          <button
                            onClick={() => openAddToCase(post.id)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1a5c2a] border border-[#1a5c2a]/40 rounded-full px-2.5 py-1 hover:bg-green-50 transition-colors"
                          >
                            <Briefcase size={11} /> Add to my sponsorship case
                          </button>
                        )}
                      </div>
                    )}
                    {post.image_url && !post.video_url && (
                      <img src={post.image_url} alt="Post" className="w-full" />
                    )}

                    {/* Stats */}
                    <div className="px-4 pt-2 text-xs text-gray-400 flex gap-3">
                      <span>{post.like_count} likes</span>
                      <span>{post.comment_count} comments</span>
                      {post.view_count !== undefined && <span>{post.view_count} views</span>}
                    </div>

                    {/* Action buttons */}
                    <div className="px-4 py-2 border-t border-gray-100 flex items-center gap-6">
                      {(post.post_type === "milestone" || post.post_type === "achievement") ? (
                        // Emoji reaction bar for milestone / achievement posts
                        <div className="flex items-center gap-1">
                          {([
                            { emoji: "🔥", key: "fire",   title: "Fire" },
                            { emoji: "💪", key: "strong", title: "Strong" },
                            { emoji: "🏆", key: "trophy", title: "Trophy" },
                            { emoji: "👏", key: "clap",   title: "Clap" },
                          ] as const).map(({ emoji, key, title }) => {
                            const active = post.my_reaction === key;
                            const count  = post.reactions?.[key] ?? 0;
                            return (
                              <button
                                key={key}
                                title={title}
                                onClick={() => handleLike(post.id, key)}
                                className={`flex items-center gap-0.5 text-sm px-2 py-1 rounded-full transition-all ${
                                  active
                                    ? "bg-amber-100 ring-1 ring-amber-400 scale-110"
                                    : "hover:bg-gray-100"
                                }`}>
                                <span className="text-base leading-none">{emoji}</span>
                                {count > 0 && <span className={`text-[11px] font-semibold ${active ? "text-amber-700" : "text-gray-500"}`}>{count}</span>}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <button onClick={() => handleLike(post.id)}
                          className={`flex items-center gap-2 text-sm transition ${post.liked === 1 ? "text-red-500" : "text-gray-500 hover:text-red-500"}`}>
                          <Heart size={16} fill={post.liked === 1 ? "currentColor" : "none"} />
                          Like
                        </button>
                      )}
                      <button onClick={() => loadComments(post.id)}
                        className="flex items-center gap-2 text-sm text-gray-500 hover:text-[#1a5c2a] transition">
                        <MessageCircle size={16} /> Comment
                      </button>
                      {post.visibility === "public" && (
                        <button onClick={() => handleShare(post.id)}
                          className={`flex items-center gap-2 text-sm transition ${copiedShare[post.id] ? "text-green-600 font-semibold" : "text-gray-500 hover:text-blue-500"}`}>
                          <Share2 size={16} /> {copiedShare[post.id] ? "Copied!" : "Share"}
                        </button>
                      )}
                    </div>

                    {/* Comments */}
                    {expandedComments[post.id] && (
                      <div className="border-t border-gray-100 bg-gray-50 p-4 space-y-3">
                        {loadingComments[post.id] ? (
                          <div className="text-center py-2">
                            <div className="inline-block w-4 h-4 border-2 border-[#1a5c2a] border-t-transparent rounded-full animate-spin" />
                          </div>
                        ) : expandedComments[post.id].length === 0 ? (
                          <p className="text-xs text-gray-400 text-center">No comments yet</p>
                        ) : (
                          expandedComments[post.id].map(comment => {
                            const displayName = comment.user
                              ? [comment.user.first_name, comment.user.surname].filter(Boolean).join(" ") || comment.user.name || "Unknown"
                              : "Unknown";
                            const role = comment.user?.role ?? "player";
                            const avatarBg: Record<string, string> = { coach: "bg-blue-500", scout: "bg-purple-500", admin: "bg-red-500" };
                            const roleBadge: Record<string, string> = { coach: "bg-blue-100 text-blue-700", scout: "bg-purple-100 text-purple-700", admin: "bg-red-100 text-red-700", fan: "bg-amber-100 text-amber-700" };
                            return (
                              <div key={comment.id} className="flex gap-2">
                                <div className={`w-7 h-7 rounded-full ${avatarBg[role] ?? "bg-[#1a5c2a]"} flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0`}>
                                  {displayName.charAt(0).toUpperCase()}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-bold text-gray-900">{displayName}</span>
                                    <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${roleBadge[role] ?? "bg-green-100 text-green-700"}`}>
                                      {role.charAt(0).toUpperCase() + role.slice(1)}
                                    </span>
                                    <span className="text-[9px] text-gray-400">{timeAgo(comment.created_at)}</span>
                                    {user && comment.user?.id === user.id && editingComment !== comment.id && (
                                      <button
                                        onClick={() => { setEditingComment(comment.id); setEditCommentBody(comment.body); }}
                                        className="text-gray-400 hover:text-[#1a5c2a] transition"
                                        title="Edit comment"
                                      >
                                        <Pencil size={13} />
                                      </button>
                                    )}
                                    {user && (comment.user?.id === user.id || post.user?.id === user.id || user.role === 'admin') && editingComment !== comment.id && (
                                      <button
                                        onClick={() => deleteComment(post.id, comment.id)}
                                        className="text-gray-400 hover:text-red-500 transition"
                                        title="Delete comment"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                    {user && comment.user?.id !== user.id && editingComment !== comment.id && (
                                      reportedComments.has(comment.id) ? (
                                        <span className="text-[9px] text-red-400 font-semibold">Reported</span>
                                      ) : (
                                        <button
                                          onClick={() => setReportingComment(reportingComment === comment.id ? null : comment.id)}
                                          className="text-gray-400 hover:text-orange-500 transition"
                                          title="Report comment"
                                        >
                                          <Flag size={13} />
                                        </button>
                                      )
                                    )}
                                  </div>
                                  {reportingComment === comment.id && (
                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                      {["offensive", "spam", "harassment", "other"].map(reason => (
                                        <button
                                          key={reason}
                                          onClick={() => submitReport(post.id, comment.id, reason)}
                                          className="text-[9px] px-2 py-0.5 rounded-full border border-orange-300 text-orange-600 hover:bg-orange-50 transition capitalize"
                                        >
                                          {reason}
                                        </button>
                                      ))}
                                      <button
                                        onClick={() => setReportingComment(null)}
                                        className="text-[9px] px-2 py-0.5 rounded-full border border-gray-200 text-gray-400 hover:bg-gray-50 transition"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  )}
                                  {editingComment === comment.id ? (
                                    <div className="flex gap-1.5 mt-1">
                                      <input
                                        autoFocus
                                        value={editCommentBody}
                                        onChange={e => setEditCommentBody(e.target.value)}
                                        onKeyDown={e => {
                                          if (e.key === "Enter") saveCommentEdit(post.id, comment.id);
                                          if (e.key === "Escape") setEditingComment(null);
                                        }}
                                        maxLength={280}
                                        className="flex-1 text-xs border border-[#1a5c2a] rounded px-2 py-1 focus:outline-none"
                                      />
                                      <button onClick={() => saveCommentEdit(post.id, comment.id)} className="text-[10px] font-bold text-white bg-[#1a5c2a] px-2 py-1 rounded">Save</button>
                                      <button onClick={() => setEditingComment(null)} className="text-[10px] font-bold text-gray-500 px-2 py-1 rounded border border-gray-200">Cancel</button>
                                    </div>
                                  ) : (
                                    <p className="text-xs text-gray-700 mt-0.5 break-words">{comment.body}</p>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                        {(() => {
                          const loaded = expandedComments[post.id]?.length ?? 0;
                          const total  = commentTotals[post.id] ?? 0;
                          if (loaded >= total || total === 0) return null;
                          return (
                            <button
                              onClick={() => loadMoreComments(post.id)}
                              disabled={loadingComments[post.id]}
                              className="w-full text-xs text-[#1a5c2a] font-semibold py-1.5 hover:bg-gray-100 rounded-lg transition disabled:opacity-50"
                            >
                              {loadingComments[post.id] ? "Loading..." : `Load more comments (${total - loaded} remaining)`}
                            </button>
                          );
                        })()}
                        {user && (
                          <div className="flex gap-2 mt-2">
                            <input type="text" value={newComment[post.id] || ""}
                              onChange={e => setNewComment(prev => ({ ...prev, [post.id]: e.target.value }))}
                              placeholder="Write a comment..."
                              className="flex-1 p-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1a5c2a]"
                            />
                            <button onClick={() => addComment(post.id)}
                              disabled={submittingComment[post.id] || !newComment[post.id]?.trim()}
                              className="px-3 py-2 bg-[#1a5c2a] text-white rounded-lg text-xs font-bold disabled:opacity-50">
                              {submittingComment[post.id] ? "..." : "Post"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}

            {/* Load more posts */}
            {feedHasMore && (
              <div className="mt-4 text-center">
                <button
                  onClick={loadMorePosts}
                  disabled={loadingMorePosts}
                  className="px-6 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
                >
                  {loadingMorePosts ? "Loading…" : "Load more posts"}
                </button>
              </div>
            )}
          </>
        )}

      </div>
    </div>
  );
}