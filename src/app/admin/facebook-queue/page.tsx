'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/lib/auth-store';
import { CheckCircle, XCircle, Edit2, AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

type SocialPost = {
  id: string;
  type: 'case' | 'arena' | 'looking_for_club' | 'player_poster';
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

export default function FacebookQueuePage() {
  const token = useAuthStore((s) => s.token);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter]     = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [savingCaption, setSavingCaption] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchPosts = async (p = page) => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(p) });
      if (statusFilter) qs.set('status', statusFilter);
      if (typeFilter)   qs.set('type',   typeFilter);
      const res = await fetch(`${API}/admin/social-posts?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await res.text());
      const json: PaginatedResponse = await res.json();
      setPosts(json.data);
      setLastPage(json.last_page);
      setTotal(json.total);
    } catch {
      showToast('Failed to load posts', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPosts(page); }, [page, statusFilter, typeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Retry is allowed for failed posts, or approved posts stuck for over 10 minutes.
  const canRetry = (post: SocialPost): boolean => {
    if (post.status === 'failed') return true;
    if (post.status === 'approved' && post.approved_at) {
      const ageMs = Date.now() - new Date(post.approved_at).getTime();
      return ageMs > 10 * 60 * 1000;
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

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg shadow text-sm font-medium text-white ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}

      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Facebook Queue</h1>
          <p className="text-sm text-gray-500 mt-0.5">{total} post{total !== 1 ? 's' : ''} total</p>
        </div>
        <div className="flex gap-2 items-center">
          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            className="text-sm border rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="">All types</option>
            <option value="case">Case</option>
            <option value="arena">Arena</option>
            <option value="looking_for_club">Looking For Club</option>
            <option value="player_poster">Player Poster</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="text-sm border rounded-lg px-3 py-1.5 bg-white"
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

      {loading && posts.length === 0 && (
        <p className="text-gray-400 text-sm py-12 text-center">Loading…</p>
      )}

      <div className="space-y-4">
        {posts.map((post) => {
          const isPoster          = post.type === 'player_poster';
          const posterUrl         = isPoster && typeof post.meta_json.poster_url         === 'string' ? post.meta_json.poster_url         : null;
          const ageTierRaw        = isPoster && typeof post.meta_json.age_tier           === 'string' ? post.meta_json.age_tier           : null;
          const verificationLabel = isPoster && typeof post.meta_json.verification_label === 'string' ? post.meta_json.verification_label : null;
          const ageTierDisplay    = ageTierRaw === '16_17' ? '16–17' : ageTierRaw === 'adult' ? 'Adult' : null;
          return (
          <div key={post.id} className={`bg-white rounded-xl border shadow-sm overflow-hidden ${post.withdrawal_flagged_at ? 'border-amber-400' : 'border-gray-200'}`}>
            {post.withdrawal_flagged_at && (
              <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-300 text-amber-800 text-xs font-semibold">
                <AlertTriangle size={14} className="flex-shrink-0" />
                Consent withdrawn — Remove this from the Facebook Page manually
              </div>
            )}
            <div className="p-4">
              {/* Header row */}
              <div className="flex items-start gap-3 flex-wrap">
                {/* Thumbnail */}
                {(post.case_cover || post.arena_image_url) && (
                  <img
                    src={(post.case_cover || post.arena_image_url)!}
                    alt=""
                    className="w-16 h-16 rounded-lg object-cover flex-shrink-0"
                  />
                )}
                {posterUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(posterUrl)}
                    className="flex-shrink-0 rounded-lg overflow-hidden focus:outline-none focus:ring-2 focus:ring-green-500"
                    title="Click to view full poster"
                  >
                    <img
                      src={posterUrl}
                      alt="Poster preview"
                      className="w-14 rounded-lg object-cover"
                      style={{ height: '4.5rem' }}
                    />
                  </button>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_COLOURS[post.status] ?? 'bg-gray-100 text-gray-700'}`}>
                      {post.status.toUpperCase()}
                    </span>
                    <span className="text-xs text-gray-400 uppercase tracking-wide">{post.type}</span>
                    {post.is_minor && (
                      <span className="flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                        <AlertTriangle size={11} />
                        MINOR — check caption for surname, school, location
                      </span>
                    )}
                    {post.requires_manual && !post.opt_out && (
                      <span className="text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
                        MANUAL REVIEW
                      </span>
                    )}
                    {post.type === 'looking_for_club' && (
                      <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                        Looking for Club
                      </span>
                    )}
                    {post.case_has_changes && (
                      <span className="text-xs font-semibold text-yellow-800 bg-yellow-100 border border-yellow-300 px-2 py-0.5 rounded-full">
                        ⚠ Changes pending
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

                  <p className="text-sm font-semibold text-gray-800 truncate">
                    {post.type === 'looking_for_club'
                      ? (post.lfc_first_name ?? 'Player') + ' — Looking for Club'
                      : isPoster
                      ? 'GRS Sport Times Poster'
                      : (post.case_title ?? post.arena_body?.slice(0, 80) ?? post.ref_id)}
                  </p>
                  {post.type === 'looking_for_club' && (post.lfc_position || post.lfc_sport || post.lfc_province) && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      {[post.lfc_position, post.lfc_sport, post.lfc_province].filter(Boolean).join(' · ')}
                    </p>
                  )}

                  {post.case_public_code && (
                    <p className="text-xs text-gray-400">{post.case_public_code}</p>
                  )}

                  {post.arena_video_url && (
                    <p className="text-xs text-blue-500 mt-0.5">Video post</p>
                  )}

                  {post.error && (
                    <p className="text-xs text-red-500 mt-1 line-clamp-2">{post.error}</p>
                  )}

                  {post.fb_post_id && (
                    <p className="text-xs text-green-600 mt-1">FB ID: {post.fb_post_id}</p>
                  )}
                </div>

                {/* Actions */}
                {!['posted', 'skipped'].includes(post.status) && (
                  <div className="flex gap-2 flex-shrink-0 flex-wrap">
                    <button
                      onClick={() => { setEditingId(post.id); setEditCaption(post.caption); }}
                      className="p-1.5 rounded-lg border hover:bg-gray-50 text-gray-500"
                      title="Edit caption"
                    >
                      <Edit2 size={14} />
                    </button>
                    {post.status === 'pending' && (
                      <button
                        onClick={() => approve(post.id)}
                        disabled={actionLoading === post.id + ':approve'}
                        className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                      >
                        <CheckCircle size={13} />
                        Approve
                      </button>
                    )}
                    {canRetry(post) && (
                      <button
                        onClick={() => retry(post.id)}
                        disabled={actionLoading === post.id + ':retry'}
                        title={post.status === 'failed' ? 'Re-send this failed post' : 'Job appears stuck — re-queue it'}
                        className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50"
                      >
                        <RotateCcw size={13} />
                        {post.status === 'failed' ? 'Retry' : 'Re-queue'}
                      </button>
                    )}
                    {post.requires_manual && (
                      <button
                        onClick={() => optOut(post.id)}
                        disabled={actionLoading === post.id + ':optout'}
                        title="Admin explicit opt-out — sets opt_out = true"
                        className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-orange-300 text-orange-700 hover:bg-orange-50 disabled:opacity-50"
                      >
                        <XCircle size={13} />
                        Opt out
                      </button>
                    )}
                    <button
                      onClick={() => skip(post.id)}
                      disabled={actionLoading === post.id + ':skip'}
                      className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <XCircle size={13} />
                      Skip
                    </button>
                  </div>
                )}
              </div>

              {/* Caption inline editor */}
              {editingId === post.id && (
                <div className="mt-3 border-t pt-3">
                  <label className="text-xs font-medium text-gray-500 mb-1 block">Caption</label>
                  <textarea
                    value={editCaption}
                    onChange={(e) => setEditCaption(e.target.value)}
                    rows={4}
                    maxLength={2000}
                    className="w-full text-sm border rounded-lg px-3 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <div className="flex gap-2 justify-end mt-2">
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-xs px-3 py-1.5 rounded-lg border hover:bg-gray-50"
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
              )}

              {/* Caption preview (collapsed) */}
              {editingId !== post.id && (
                <p className="mt-2 text-xs text-gray-500 line-clamp-2 whitespace-pre-line">{post.caption}</p>
              )}
            </div>

            <div className="px-4 py-2 bg-gray-50 border-t text-xs text-gray-400">
              Created {new Date(post.created_at).toLocaleString()}
              {post.posted_at && ` · Posted ${new Date(post.posted_at).toLocaleString()}`}
            </div>
          </div>
          );
        })}
      </div>

      {posts.length === 0 && !loading && (
        <p className="text-center text-gray-400 text-sm py-12">No posts found.</p>
      )}

      {/* Pagination */}
      {lastPage > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 text-sm rounded-lg border disabled:opacity-40 hover:bg-gray-50"
          >
            Previous
          </button>
          <span className="px-3 py-1.5 text-sm text-gray-600">
            Page {page} of {lastPage}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
            disabled={page === lastPage}
            className="px-3 py-1.5 text-sm rounded-lg border disabled:opacity-40 hover:bg-gray-50"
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
              alt="Full poster"
              className="w-full rounded-xl shadow-2xl object-contain max-h-[90vh]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
