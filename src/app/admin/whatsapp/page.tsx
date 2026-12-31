// app/admin/whatsapp/page.tsx
"use client";

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Send, Users, DollarSign, ArrowLeft, Loader2, AlertTriangle } from 'lucide-react';
import { useAuthStore } from '@/lib/auth-store';

export default function WhatsAppAdminPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const token       = useAuthStore((s) => s.token);

  const [message, setMessage]                   = useState('');
  const [isSending, setIsSending]               = useState(false);
  const [target, setTarget]                     = useState('all');
  const [result, setResult]                     = useState<{ sent: number } | null>(null);
  const [sendError, setSendError]               = useState<string | null>(null);
  const [subscriberCount, setSubscriberCount]   = useState<number | null>(null);
  const [statsLoading, setStatsLoading]         = useState(false);
  const [statsError, setStatsError]             = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace('/login'); return; }
    if (user.role !== 'admin') { router.replace('/dashboard'); }
  }, [hasHydrated, user, router]);

  const fetchStats = useCallback(async () => {
    if (!token) return;
    setStatsLoading(true);
    setStatsError(null);
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const r = await fetch('/api/whatsapp/stats', {
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      });
      clearTimeout(tid);
      if (!r.ok) throw new Error(`Server returned ${r.status}`);
      const d = await r.json();
      setSubscriberCount(d.totalSubscribers ?? 0);
    } catch (e) {
      clearTimeout(tid);
      if (e instanceof DOMException && e.name === 'AbortError') {
        setStatsError('Request timed out after 30 seconds.');
      } else {
        setStatsError(e instanceof Error ? e.message : 'Failed to load subscriber count');
      }
    } finally {
      setStatsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) fetchStats();
  }, [token, fetchStats]);

  const handleBroadcast = async () => {
    if (!message.trim()) return;

    const confirmed = window.confirm(
      `Send this broadcast to ${target === 'premium' ? 'premium users' : `all ${subscriberCount ?? '...'} subscribers`}?`
    );
    if (!confirmed) return;

    setIsSending(true);
    setResult(null);
    setSendError(null);

    try {
      const response = await fetch('/api/whatsapp/broadcast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message, filterPremium: target === 'premium' }),
      });

      if (!response.ok) throw new Error(`Server returned ${response.status}`);

      const data = await response.json();
      setResult({ sent: data.sentCount || 0 });
      setMessage('');
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Broadcast failed.');
    } finally {
      setIsSending(false);
    }
  };

  if (!hasHydrated || !user) return null;

  return (
    <main className="gs-watermark overflow-auto p-6">
      <div className="max-w-4xl">

        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <Link href="/admin" className="rounded-lg p-1.5 hover:bg-gray-100 transition-colors">
            <ArrowLeft className="h-4 w-4 text-gray-700" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">WhatsApp Broadcast</h1>
            <p className="text-sm text-gray-500">Send messages via Meta Cloud API</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-bold mb-4 text-gray-900">Send Broadcast</h2>

          <div className="mb-4">
            <label className="block text-sm font-medium mb-2 text-gray-700">Target Audience</label>
            <div className="flex gap-3">
              <button
                onClick={() => setTarget('all')}
                className={`px-4 py-2 rounded-lg text-sm font-medium ${
                  target === 'all' ? 'bg-[#1a5c2a] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                <Users size={14} className="inline mr-1" />
                All Users
              </button>
              <button
                onClick={() => setTarget('premium')}
                className={`px-4 py-2 rounded-lg text-sm font-medium ${
                  target === 'premium' ? 'bg-[#1a5c2a] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                <DollarSign size={14} className="inline mr-1" />
                Premium Only
              </button>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium mb-2 text-gray-700">Message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={6}
              className="w-full p-3 border border-gray-200 rounded-lg text-sm text-gray-800"
              placeholder="Enter your broadcast message..."
            />
            <p className="text-xs text-gray-400 mt-1">{message.length} characters</p>
          </div>

          {/* Subscriber count — loading / error / value */}
          {statsLoading && (
            <div className="flex items-center gap-2 text-xs text-gray-400 mb-3">
              <Loader2 size={12} className="animate-spin" />
              Loading subscriber count…
            </div>
          )}
          {statsError && !statsLoading && (
            <div className="flex items-center gap-2 mb-3 p-2 bg-red-50 rounded-lg border border-red-100">
              <AlertTriangle size={13} className="text-red-400 flex-shrink-0" />
              <span className="text-xs text-red-600 flex-1">{statsError}</span>
              <button
                onClick={fetchStats}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 underline flex-shrink-0"
              >
                Retry
              </button>
            </div>
          )}
          {!statsLoading && !statsError && subscriberCount !== null && (
            <p className="text-xs text-gray-500 mb-3">
              {subscriberCount} subscriber{subscriberCount !== 1 ? 's' : ''} on record
            </p>
          )}

          <button
            onClick={handleBroadcast}
            disabled={isSending || !message.trim()}
            className="w-full bg-[#1a5c2a] text-white py-3 rounded-xl font-bold disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Send size={16} />
            {isSending ? 'Sending...' : 'Send Broadcast'}
          </button>

          {result && (
            <div className="mt-4 p-3 bg-green-50 rounded-lg text-center">
              <p className="text-sm text-green-700">Broadcast sent to {result.sent} users</p>
            </div>
          )}

          {sendError && (
            <div className="mt-4 p-3 bg-red-50 rounded-lg text-center">
              <p className="text-sm text-red-700">{sendError}</p>
            </div>
          )}
        </div>

        <div className="bg-gray-50 rounded-xl p-6">
          <h3 className="text-sm font-bold mb-3 text-gray-900">Quick Templates</h3>
          <div className="space-y-2">
            <button
              onClick={() => setMessage('⚽ LIVE: Match starting in 15 minutes!')}
              className="w-full text-left p-3 bg-white rounded-lg text-sm hover:bg-gray-100 text-gray-800"
            >
              📢 Pre-match reminder
            </button>
            <button
              onClick={() => setMessage(
                '🎙️ HALF-TIME ANALYSIS available now!\n\nReply "HALF" for AI analysis of the first half.'
              )}
              className="w-full text-left p-3 bg-white rounded-lg text-sm hover:bg-gray-100 text-gray-800"
            >
              🎙️ Halftime analysis
            </button>
            <button
              onClick={() => setMessage(
                '🏁 FULL TIME!\n\nFinal score and match summary available.\n\n📱 Share with friends!'
              )}
              className="w-full text-left p-3 bg-white rounded-lg text-sm hover:bg-gray-100 text-gray-800"
            >
              🏁 Full-time summary
            </button>
          </div>
        </div>

      </div>
    </main>
  );
}
