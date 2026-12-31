'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/lib/auth-store';
import {
  CheckCircle, XCircle, Edit2, AlertTriangle, RefreshCw,
  RotateCcw, Globe, ArrowLeft,
} from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

// ── Types ──────────────────────────────────────────────────────────────────────

type SocialPost = {
  id: string;
  type: 'case' | 'arena' | 'looking_for_club' | 'player_poster' | 'seeking_players' | 'coach_poster' | 'coach_team_needs';
  ref_id: string;
  status: 'pending' | 'approved' | 'posted' | 'failed' | 'skipped';
  caption: string;
  meta_json: Record<string, unknown>;
  fb_post_id: string | null;
  error: string | null;
  posted_at: string | null;
  approved_at: string | null;
  created_at: string;
  // consent guard fields
  opt_out: boolean;
  requires_manual: boolean;
  withdrawal_flagged_at: string | null;
  coach_declared_consent: boolean | null;
  // case fields
  case_title: string | null;
  case_cover: string | null;
  is_minor: boolean;
  case_public_code: string | null;
  case_has_changes: boolean;
  // arena fields
  arena_body: string | null;
  arena_video_url: string | null;
  arena_image_url: string | null;
  // lfc fields
  lfc_first_name: string | null;
  lfc_position: string | null;
  lfc_sport: string | null;
  lfc_province: string | null;
};

type PaginatedResponse = {
  data: SocialPost[];
  current_page: number;
  last_page: number;
  total: number;
};

// ── Constants ──────────────────────────────────────────────────────────────────

const STATUS_COLOURS: Record<string, string> = {
  pending:  'bg-yellow-100 text-yellow-800',
  approved: 'bg-blue-100 text-blue-800',
  posted:   'bg-green-100 text-green-800',
  failed:   'bg-red-100 text-red-800',
  skipped:  'bg-gray-100 text-gray-600',
};

const VERIF_COLOURS: Record<string, string> = {
  'GRS verified':       'bg-green-100 text-green-800 border border-green-200',
  'WhatsApp confirmed': 'bg-amber-100 text-amber-800 border border-amber-200',
  'Not verified':       'bg-gray-100  text-gray-600  border border-gray-200',
};

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Determine age warning level.
 *
 * player_poster: use meta_json.age_tier (under_13 / 13_17 / 16_17 / adult).
 *   Missing tier = unknown = block (same rule as backend).
 *
 * case / arena / looking_for_club: the API only returns is_minor:boolean.
 *   No date_of_birth or age_tier is supplied for these types — exact age is
 *   unknown. Per backend rule: unknown age = treat as under 16 = block.
 *   (Backend would need to add age_tier/under_16 to social-posts response
 *   for these types to allow a 16-17 "warn" path here.)
 */
function getAgeWarning(post: SocialPost): 'block' | 'warn' | null {
  if (post.type === 'player_poster') {
    const tier = typeof post.meta_json.age_tier === 'string' ? post.meta_json.age_tier : null;
    if (tier === null) return 'block';            // unknown → treat as under 16
    if (tier === 'under_13' || tier === '13_17') return 'block';
    if (tier === '16_17') return 'warn';
    return null;                                  // 'adult'
  }
  // For case / arena / lfc: is_minor=true means under-18 but exact age unknown.
  // Cannot distinguish 15 from 17 — treat as under 16 and block.
  if (post.is_minor) return 'block';
  return null;
}

/** Only show a source link for types where one is meaningful. */
function getSourceLink(post: SocialPost): { label: string; href: string } | null {
  if (post.type === 'case') {
    return {
      label: post.case_title ?? post.case_public_code ?? 'View case',
      href: `/admin/campaigns/${post.ref_id}`,
    };
  }
  if (post.type === 'arena') {
    return { label: 'View Arena approvals', href: '/admin/arena-approvals' };
  }
  return null;
}

/**
 * Which image URL to use for the preview — only for types that actually post one.
 * LFC posts are text-only: return null.
 * Case posts use case_cover (if present).
 * Arena posts use arena_image_url (if present).
 * player_poster uses meta_json.poster_url.
 */
function getPreviewImage(post: SocialPost): string | null {
  if (post.type === 'looking_for_club') return null;
  if (post.type === 'case') return post.case_cover ?? null;
  if (post.type === 'arena') return post.arena_image_url ?? null;
  if (post.type === 'player_poster' || post.type === 'seeking_players' || post.type === 'coach_poster' || post.type === 'coach_team_needs') {
    return typeof post.meta_json.poster_url === 'string' ? post.meta_json.poster_url : null;
  }
  return null;
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function FacebookQueuePage() {
  const token = useAuthStore((s) => s.token);

  const [posts, setPosts]               = useState<SocialPost[]>([]);
  const [page, setPage]                 = useState(1);
  const [lastPage, setLastPage]         = useState(1);
  const [total, setTotal]               = useState(0);
  const [loading, setLoading]           = useState(false);
  const [fetchError, setFetchError]     = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter]     = useState('');
  const [editingId, setEditingId]       = useState<string | null>(null);
  const [editCaption, setEditCaption]   = useState('');
  const [savingCaption, setSavingCaption] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast]               = useState<{ msg: string; ok: boolean } | null>(null);
  const [previewUrl, setPreviewUrl]     = useState<string | null>(null);
  const [expandedCaptions, setExpandedCaptions] = useState<Set<string>>(new Set());

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const toggleCaption = (id: string) => {
    setExpandedCaptions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const fetchPosts = async (p = page) => {
    if (!token) return;
    setLoading(true);
    setFetchError(null);
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const qs = new URLSearchParams({ page: String(p) });
      if (statusFilter) qs.set('status', statusFilter);
      if (typeFilter)   qs.set('type',   typeFilter);
      const res = await fetch(`${API}/admin/social-posts?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      });
      clearTimeout(tid);
      if (!res.ok) throw new Error(await res.text());
      const json: PaginatedResponse = await res.json();
      setPosts(json.data);
      setLastPage(json.last_page);
      setTotal(json.total);
    } catch (e: unknown) {
      clearTimeout(tid);
      if (e instanceof DOMException && e.name === 'AbortError') {
        setFetchError('Request timed out after 30 seconds. Check your connection and retry.');
      } else {
        setFetchError((e as Error).message || 'Failed to load posts');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPosts(page); }, [page, statusFilter, typeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Mutations ────────────────────────────────────────────────────────────────

  const saveCaption = async (id: string) => {
    if (!token) return;
    setSavingCaption(true);
    try {
      const res = await fetch(`${API}/admin/social-posts/${id}/caption`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ caption: editCaption }),
      });
      if (!res.ok) throw new Error(await res.text());
      setPosts((prev) => prev.map((p) => p.id === id ? { ...p, caption: editCaption } : p));
      setEditingId(null);
      showToast('Caption saved');
    } catch {
      showToast('Failed to save caption', false);
    } finally {
      setSavingCaption(false);
    }
  };

  const approve = async (id: string) => {
    if (!token) return;
    setActionLoading(id + ':approve');
    try {
      const res = await fetch(`${API}/admin/social-posts/${id}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      setPosts((prev) => prev.map((p) => p.id === id ? { ...p, status: 'approved' } : p));
      showToast('Approved — job dispatched');
    } catch (e: unknown) {
      showToast((e as Error).message || 'Failed to approve', false);
    } finally {
      setActionLoading(null);
    }
  };

  const optOut = async (id: string) => {
    if (!token) return;
    setActionLoading(id + ':optout');
    try {
      const res = await fetch(`${API}/admin/social-posts/${id}/opt-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      setPosts((prev) => prev.map((p) => p.id === id ? { ...p, status: 'skipped', opt_out: true } : p));
      showToast('Opted out — post removed from queue');
    } catch (e: unknown) {
      showToast((e as Error).message || 'Failed to opt out', false);
    } finally {
      setActionLoading(null);
    }
  };

  const skip = async (id: string) => {
    if (!token) return;
    setActionLoading(id + ':skip');
    try {
      const res = await fetch(`${API}/admin/social-posts/${id}/skip`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      setPosts((prev) => prev.map((p) => p.id === id ? { ...p, status: 'skipped' } : p));
      showToast('Skipped');
    } catch {
      showToast('Failed to skip', false);
    } finally {
      setActionLoading(null);
    }
  };

  const canRetry = (post: SocialPost): boolean => {
    if (post.status === 'failed') return true;
    if (post.status === 'approved' && post.approved_at) {
      return Date.now() - new Date(post.approved_at).getTime() > 10 * 60 * 1000;
    }
    return false;
  };

  const retry = async (id: string) => {
    if (!token) return;
    setActionLoading(id + ':retry');
    try {
      const res = await fetch(`${API}/admin/social-posts/${id}/retry`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      setPosts((prev) => prev.map((p) => p.id === id ? { ...p, status: 'approved', error: null } : p));
      showToast('Re-queued — job retrying');
    } catch (e: unknown) {
      showToast((e as Error).message || 'Failed to retry', false);
    } finally {
      setActionLoading(null);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg shadow text-sm font-medium text-white ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}

      {/* Page header */}
      <div className="flex items-center gap-3 mb-6">
        <Link href="/admin" className="flex items-center justify-center w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700">
          <ArrowLeft size={15} />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Facebook Queue</h1>
          <p className="text-sm text-gray-500">{total} post{total !== 1 ? 's' : ''} total</p>
        </div>
        <div className="ml-auto flex gap-2 items-center flex-wrap">
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className="text-sm border rounded-lg px-3 py-1.5 bg-white text-gray-700"
          >
            <option value="">All types</option>
            <option value="case">Case</option>
            <option value="arena">Arena</option>
            <option value="looking_for_club">Looking For Club</option>
            <option value="player_poster">Player Poster</option>
            <option value="seeking_players">Seeking Players</option>
            <option value="coach_poster">Coach Poster</option>
            <option value="coach_team_needs">Coach team needs</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="text-sm border rounded-lg px-3 py-1.5 bg-white text-gray-700"
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="posted">Posted</option>
            <option value="failed">Failed</option>
            <option value="skipped">Skipped</option>
          </select>
          <button
            onClick={() => fetchPosts(page)}
            className="p-1.5 rounded-lg border hover:bg-gray-50 text-gray-600"
            title="Refresh"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading && posts.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400 gap-3">
          <RefreshCw size={24} className="animate-spin" />
          <p className="text-sm">Loading…</p>
        </div>
      )}

      {/* Persistent error state */}
      {fetchError && !loading && (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-2xl border border-red-100 text-center px-6">
          <AlertTriangle size={28} className="text-red-400 mb-3" />
          <p className="font-semibold text-gray-800 mb-1">Failed to load posts</p>
          <p className="text-xs text-gray-500 mb-5 max-w-sm">{fetchError}</p>
          <button
            onClick={() => fetchPosts(page)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a5c2a] text-white text-sm font-semibold hover:bg-[#154d23]"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {/* Post cards */}
      {!fetchError && (
        <div className="space-y-5">
          {posts.map((post) => {
            const isPoster          = post.type === 'player_poster';
            const isCoachType       = post.type === 'seeking_players' || post.type === 'coach_poster';
            const ageTierRaw        = isPoster && typeof post.meta_json.age_tier           === 'string' ? post.meta_json.age_tier           : null;
            const verificationLabel = (isPoster || isCoachType) && typeof post.meta_json.verification_label === 'string' ? post.meta_json.verification_label : null;
            const ageTierDisplay    = ageTierRaw === '16_17' ? '16–17' : ageTierRaw === 'adult' ? 'Adult' : ageTierRaw === 'under_13' ? 'Under 13' : ageTierRaw === '13_17' ? '13–17' : null;
            const previewImage      = getPreviewImage(post);
            const ageWarning        = getAgeWarning(post);
            const sourceLink        = getSourceLink(post);
            const isLfc             = post.type === 'looking_for_club';
            const captionLong       = post.caption.length > 300;
            const captionExpanded   = expandedCaptions.has(post.id);

            return (
              <div
                key={post.id}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${post.withdrawal_flagged_at ? 'border-amber-400' : 'border-gray-200'}`}
              >
                {/* Consent withdrawn banner */}
                {post.withdrawal_flagged_at && (
                  <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border-b border-amber-300 text-amber-800 text-xs font-semibold">
                    <AlertTriangle size={14} className="flex-shrink-0" />
                    Consent withdrawn — remove this post from the Facebook Page manually.
                  </div>
                )}

                {/* Age BLOCK banner — under 16, age unknown, or is_minor on non-poster */}
                {ageWarning === 'block' && (
                  <div className="flex items-center gap-2 px-4 py-3 bg-red-600 text-white text-sm font-bold">
                    <XCircle size={16} className="flex-shrink-0" />
                    {post.type === 'player_poster'
                      ? 'BLOCKED: player is under 16 or age is unknown.'
                      : 'BLOCKED: this involves a minor and the exact age is not available here.'}
                  </div>
                )}

                {/* Age WARN banner — confirmed 16-17 (player_poster only) */}
                {ageWarning === 'warn' && (
                  <div className="flex items-center gap-2 px-4 py-2.5 bg-orange-50 border-b border-orange-200 text-orange-800 text-sm font-semibold">
                    <AlertTriangle size={14} className="flex-shrink-0" />
                    Player is 16–17. Only use first name. Remove school, location, or any identifying info before approving.
                  </div>
                )}

                {/* Media preview — only for types that actually post media */}
                {previewImage && (
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(previewImage)}
                    className="block w-full focus:outline-none focus:ring-2 focus:ring-inset focus:ring-green-500"
                    title="Click to view full size"
                  >
                    <img
                      src={previewImage}
                      alt="Post media"
                      className="w-full object-cover"
                      style={{ maxHeight: 360, display: 'block', backgroundColor: '#f3f4f6' }}
                    />
                  </button>
                )}
                {!previewImage && post.type === 'arena' && post.arena_video_url && (
                  <div className="bg-black">
                    <video
                      src={post.arena_video_url}
                      controls
                      preload="none"
                      className="w-full"
                      style={{ maxHeight: 360, display: 'block' }}
                    />
                  </div>
                )}

                {/* LFC text-only note */}
                {isLfc && (
                  <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 border-b border-gray-100 text-gray-400 text-xs">
                    <span className="font-medium">Text-only post</span>
                    <span>·</span>
                    <span>No player photo (Looking for Club posts are text only)</span>
                  </div>
                )}

                {/* Facebook post header */}
                <div className="px-4 pt-3 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#1a5c2a] flex items-center justify-center text-white text-xs font-bold flex-shrink-0 select-none">
                    GRS
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 leading-tight">GrassRoots Sports Zimbabwe</p>
                    <div className="flex items-center gap-1 text-xs text-gray-400">
                      <Globe size={10} />
                      <span>{new Date(post.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${STATUS_COLOURS[post.status] ?? 'bg-gray-100 text-gray-700'}`}>
                    {post.status.toUpperCase()}
                  </span>
                </div>

                {/* Caption — full text, expandable */}
                <div className="px-4 py-3">
                  {editingId === post.id ? (
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-1 block">Edit Caption</label>
                      <textarea
                        value={editCaption}
                        onChange={(e) => setEditCaption(e.target.value)}
                        rows={5}
                        maxLength={2000}
                        className="w-full text-sm border rounded-lg px-3 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-green-500 text-gray-800"
                      />
                      <p className="text-xs text-gray-400 mt-1 text-right">{editCaption.length}/2000</p>
                      <div className="flex gap-2 justify-end mt-2">
                        <button
                          onClick={() => setEditingId(null)}
                          className="text-xs px-3 py-1.5 rounded-lg border hover:bg-gray-50 text-gray-700"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => saveCaption(post.id)}
                          disabled={savingCaption}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {savingCaption ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className={`text-sm text-gray-800 whitespace-pre-line leading-relaxed ${!captionExpanded && captionLong ? 'line-clamp-5' : ''}`}>
                        {post.caption}
                      </p>
                      {captionLong && (
                        <button
                          onClick={() => toggleCaption(post.id)}
                          className="mt-1.5 text-xs font-medium text-blue-600 hover:text-blue-800"
                        >
                          {captionExpanded ? 'Show less' : 'Show more'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Metadata row */}
                <div className="mx-4 mb-2 pb-2 border-b border-gray-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  <span className="font-semibold text-gray-700 uppercase tracking-wide">
                    {post.type === 'seeking_players' ? 'Seeking Players poster' : post.type === 'coach_poster' ? 'Coach poster' : post.type.replace(/_/g, ' ')}
                  </span>
                  {post.case_public_code && (
                    <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-500">{post.case_public_code}</span>
                  )}
                  {isLfc && (post.lfc_position || post.lfc_sport || post.lfc_province) && (
                    <span>{[post.lfc_first_name, post.lfc_position, post.lfc_sport, post.lfc_province].filter(Boolean).join(' · ')}</span>
                  )}
                  {sourceLink && (
                    <Link href={sourceLink.href} target="_blank" className="text-blue-600 hover:underline">
                      {sourceLink.label} ↗
                    </Link>
                  )}
                  {post.fb_post_id && (
                    <span className="text-green-600 font-medium">FB ID: {post.fb_post_id}</span>
                  )}
                  {post.posted_at && (
                    <span>Posted {new Date(post.posted_at).toLocaleDateString()}</span>
                  )}
                </div>

                {/* Error message */}
                {post.error && (
                  <div className="mx-4 mb-2 p-2 bg-red-50 rounded-lg text-xs text-red-600 border border-red-100">
                    {post.error}
                  </div>
                )}

                {/* Badge row */}
                {(post.requires_manual || post.case_has_changes || ageTierDisplay || verificationLabel) && (
                  <div className="px-4 pb-3 flex flex-wrap gap-2">
                    {post.requires_manual && !post.opt_out && (
                      <span className="text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
                        MANUAL REVIEW
                      </span>
                    )}
                    {post.case_has_changes && (
                      <span className="text-xs font-semibold text-yellow-800 bg-yellow-100 border border-yellow-300 px-2 py-0.5 rounded-full">
                        Changes pending
                      </span>
                    )}
                    {ageTierDisplay && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        {ageTierDisplay}
                      </span>
                    )}
                    {verificationLabel && (
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${VERIF_COLOURS[verificationLabel] ?? 'bg-gray-100 text-gray-600 border border-gray-200'}`}>
                        {verificationLabel}
                      </span>
                    )}
                  </div>
                )}

                {/* Action buttons — hidden for posted/skipped */}
                {!['posted', 'skipped'].includes(post.status) && (
                  <div className="px-4 pb-4 pt-2 flex gap-2 flex-wrap border-t border-gray-100">
                    {/* Edit caption */}
                    {editingId !== post.id && (
                      <button
                        onClick={() => { setEditingId(post.id); setEditCaption(post.caption); }}
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50"
                      >
                        <Edit2 size={12} />
                        Edit Caption
                      </button>
                    )}

                    {/* Approve — disabled when age is blocked */}
                    {post.status === 'pending' && (
                      <button
                        onClick={() => approve(post.id)}
                        disabled={ageWarning === 'block' || actionLoading === post.id + ':approve'}
                        title={ageWarning === 'block' ? 'Cannot approve — player is under 16 or age unknown' : 'Approve and queue for posting'}
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <CheckCircle size={13} />
                        {actionLoading === post.id + ':approve' ? 'Approving…' : 'Approve'}
                      </button>
                    )}

                    {/* Retry / Re-queue */}
                    {canRetry(post) && (
                      <button
                        onClick={() => retry(post.id)}
                        disabled={actionLoading === post.id + ':retry'}
                        title={post.status === 'failed' ? 'Re-send this failed post' : 'Job appears stuck — re-queue it'}
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50"
                      >
                        <RotateCcw size={13} />
                        {post.status === 'failed' ? 'Retry' : 'Re-queue'}
                      </button>
                    )}

                    {/* Skip */}
                    <button
                      onClick={() => skip(post.id)}
                      disabled={actionLoading === post.id + ':skip'}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <XCircle size={13} />
                      {actionLoading === post.id + ':skip' ? 'Skipping…' : 'Skip'}
                    </button>

                    {/* Opt out */}
                    {post.requires_manual && (
                      <button
                        onClick={() => optOut(post.id)}
                        disabled={actionLoading === post.id + ':optout'}
                        title="Admin explicit opt-out — sets opt_out = true"
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-orange-300 text-orange-700 hover:bg-orange-50 disabled:opacity-50"
                      >
                        <XCircle size={13} />
                        {actionLoading === post.id + ':optout' ? 'Opting out…' : 'Opt Out'}
                      </button>
                    )}
                  </div>
                )}

                {/* Footer for posted/skipped */}
                {['posted', 'skipped'].includes(post.status) && (
                  <div className="px-4 pb-3 pt-2 border-t border-gray-100 text-xs text-gray-400">
                    {post.status === 'posted' && post.posted_at
                      ? `Posted ${new Date(post.posted_at).toLocaleString()}`
                      : 'Skipped'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Empty state */}
      {posts.length === 0 && !loading && !fetchError && (
        <p className="text-center text-gray-400 text-sm py-12">No posts found.</p>
      )}

      {/* Pagination */}
      {lastPage > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 text-sm rounded-lg border disabled:opacity-40 hover:bg-gray-50 text-gray-700"
          >
            Previous
          </button>
          <span className="px-3 py-1.5 text-sm text-gray-600">
            Page {page} of {lastPage}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
            disabled={page === lastPage}
            className="px-3 py-1.5 text-sm rounded-lg border disabled:opacity-40 hover:bg-gray-50 text-gray-700"
          >
            Next
          </button>
        </div>
      )}

      {/* Poster full-size preview modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="relative max-h-screen max-w-sm w-full px-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setPreviewUrl(null)}
              className="absolute -top-8 right-4 text-white/70 hover:text-white text-sm font-medium"
            >
              Close ✕
            </button>
            <img
              src={previewUrl}
              alt="Full preview"
              className="w-full rounded-xl shadow-2xl object-contain max-h-[90vh]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
