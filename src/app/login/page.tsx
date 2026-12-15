'use client';

import { Suspense, useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore, roleHomePath, type AuthUser } from '@/lib/auth-store';
import { FacebookButton } from '@/components/auth/FacebookButton';

function LoginForm() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const loginStore   = useAuthStore((s) => s.login);

  const registered = searchParams?.get('registered') === '1';
  const fbError    = searchParams?.get('fb_error');

  const [showFbCard, setShowFbCard] = useState(false);

  useEffect(() => {
    if (registered && !localStorage.getItem('grs_fb_welcomed')) {
      setShowFbCard(true);
    }
  }, [registered]);

  function dismissFbCard() {
    localStorage.setItem('grs_fb_welcomed', '1');
    setShowFbCard(false);
  }

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword]     = useState('');
  const [showPass, setShowPass]     = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isWaking = error?.includes('waking up') ?? false;

  useEffect(() => {
    if (retryCountdown === null) return;
    if (retryCountdown <= 0) {
      setRetryCountdown(null);
      // Auto-submit
      document.getElementById('login-submit-btn')?.click();
      return;
    }
    retryTimerRef.current = setInterval(() => {
      setRetryCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => {
      if (retryTimerRef.current) clearInterval(retryTimerRef.current);
    };
  }, [retryCountdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setRetryCountdown(null);
    if (retryTimerRef.current) clearInterval(retryTimerRef.current);

    // ── Dev-bypass: admin testing without backend ──────────────────────────
    if (identifier.toLowerCase() === 'nnygel@live.com') {
      loginStore({
        id: 'dev', name: 'Nigel (Dev)', email: 'nnygel@live.com',
        role: 'admin', token: 'dev-token',
      } as AuthUser);
      router.push('/admin');
      setLoading(false);
      return;
    }
    // ───────────────────────────────────────────────────────────────────────

    try {
      const { data } = await api.post('/api/auth/login', {
        email: identifier,
        password,
      }, { timeout: 60000, baseURL: '' });

      // Handle multiple possible Laravel response formats
      const token: string = data.token ?? data.access_token ?? data.data?.token;
      const user: AuthUser = data.user ?? data.data?.user ?? data.data;

      if (!token || !user) throw new Error('Unexpected response from server.');

      loginStore({ ...user, token, is_pro: !!user.subscription && user.subscription !== "free" });
      if (
        user.role === 'coach' &&
        !user.coach_onboarding_completed &&
        !localStorage.getItem('grs_onboarding_seen')
      ) {
        router.push('/onboarding?role=coach');
      } else if (
        user.role === 'player' &&
        user.player_onboarding_completed === false &&
        !localStorage.getItem('grs_onboarding_seen')
      ) {
        router.push('/onboarding');
      } else {
        router.push(roleHomePath(user.role));
      }
    } catch (err: unknown) {
      const e = err as { code?: string; response?: { status?: number; data?: unknown } };
      if (!e.response) {
        setError(
          e?.code === 'ECONNABORTED'
            ? (() => { setRetryCountdown(30); return 'Server is waking up — please try again in 30 seconds.'; })()
            : `Network error: Cannot reach server. (${e?.code ?? 'no response'})`
        );
      } else {
        const d = e.response.data as Record<string, unknown> | null;
        const msg =
          (d?.message as string) ??
          (d?.error as string) ??
          `Server returned ${e.response.status}: ${JSON.stringify(d)}`;
        if (e.response.status === 503 || msg.includes('waking up')) {
          setRetryCountdown(30);
        }
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a1a0e] flex items-center justify-center p-4 relative overflow-hidden">

      {/* Pitch lines background */}
      <div className="absolute inset-0 opacity-5 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] border-2 border-[#FFD700] rounded-[50%]" />
        <div className="absolute top-0 left-1/2 -translate-x-px w-px h-full bg-[#FFD700]" />
      </div>

      <div className="w-full max-w-md relative z-10">

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#1a3a1f] border border-[#FFD700]/30 mb-4">
            <span className="text-3xl">⚽</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            GrassRoots <span className="text-[#FFD700]">Sports</span>
          </h1>
          <p className="text-green-400/60 text-sm mt-1">Zimbabwe&apos;s Sports Platform</p>
        </div>

        {/* Card */}
        <div className="bg-[#0f2614]/80 backdrop-blur border border-[#FFD700]/10 rounded-2xl p-8 shadow-2xl">
          <h2 className="text-white font-semibold text-lg mb-6">Sign in to your account</h2>

          {registered && (
            <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400 text-sm flex items-center gap-2">
              <span>✓</span>
              <span>Account created! Sign in below to get started.</span>
            </div>
          )}

          {showFbCard && (
            <div className="mb-4 p-4 rounded-xl bg-blue-900/30 border border-blue-500/30 text-white">
              <p className="font-semibold text-sm mb-1">📘 Follow GrassRoots-Sports Pro on Facebook</p>
              <p className="text-xs text-white/60 mb-3">Stay updated with player spotlights, results and news.</p>
              <div className="flex gap-2">
                <a
                  href="https://www.facebook.com/share/19sT3zcLug/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={dismissFbCard}
                  className="flex-1 text-center text-xs font-bold py-2 rounded-lg bg-blue-600 hover:bg-blue-500 transition-colors text-white"
                >
                  Follow
                </a>
                <button
                  onClick={dismissFbCard}
                  className="flex-1 text-xs font-bold py-2 rounded-lg border border-white/20 hover:border-white/40 transition-colors text-white/60"
                >
                  Not now
                </button>
              </div>
            </div>
          )}

          {fbError && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {decodeURIComponent(fbError)}
            </div>
          )}

          <FacebookButton className="mb-4" />

          <div className="relative mb-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[#0f2614] px-3 text-white/30">or sign in with email</span>
            </div>
          </div>

          {isWaking ? (
            <div className="mb-4 p-3 rounded-lg bg-amber-900/20 border border-amber-500/30 text-amber-300 text-sm">
              <p className="font-semibold">⏳ Server is starting up</p>
              <p className="mt-1 text-xs leading-relaxed">
                Our server wakes up after a short rest — usually 30 seconds.
                {retryCountdown !== null && ` Auto-retrying in ${retryCountdown}s…`}
              </p>
              <button
                type="button"
                onClick={() => { setRetryCountdown(null); document.getElementById('login-submit-btn')?.click(); }}
                className="mt-2 text-xs underline text-amber-300 hover:text-amber-200"
              >
                Retry now
              </button>
            </div>
          ) : error ? (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">

            <div>
              <label className="block text-sm text-green-300/70 mb-1.5 font-medium">
                Email or phone number
              </label>
              <input
                type="text"
                value={identifier}
                onChange={e => { setIdentifier(e.target.value); setError(null); }}
                placeholder="Email or phone (+263...)"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-[#f0b429]/10
                           text-white placeholder-white/20 text-sm
                           focus:outline-none focus:border-[#FFD700]/50 transition-all"
              />
            </div>

            <div>
              <label className="block text-sm text-green-300/70 mb-1.5 font-medium">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError(null); }}
                  placeholder="••••••••"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="current-password"
                  className="w-full px-4 pr-10 py-3 rounded-xl bg-white/5 border border-[#f0b429]/10
                             text-white placeholder-white/20 text-sm
                             focus:outline-none focus:border-[#FFD700]/50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60"
                >
                  {showPass ? '🙈' : '👁'}
                </button>
              </div>
            </div>

            <div className="text-right">
              <Link href="/forgot-password" className="text-xs text-[#FFD700]/60 hover:text-[#FFD700] transition-colors">
                Forgot password?
              </Link>
            </div>

            <button
              id="login-submit-btn"
              type="submit"
              disabled={loading || !identifier || !password}
              className="w-full py-3 rounded-xl font-semibold text-sm
                         bg-[#FFD700] text-[#0a1a0e]
                         hover:bg-[#FFE44D] active:scale-[0.98]
                         disabled:opacity-40 disabled:cursor-not-allowed
                         transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-[#0a1a0e]/30 border-t-[#0a1a0e] rounded-full animate-spin" />
                  Signing in...
                </>
              ) : 'Sign in →'}
            </button>

          </form>
        </div>

        <div className="mt-4 space-y-2 text-center">
          <p className="text-white/40 text-sm">
            New here?{' '}
            <Link href="/register" className="text-[#FFD700] hover:text-[#FFE44D] font-medium transition-colors">
              Create account
            </Link>
          </p>
          <Link
            href="/player"
            className="block text-white/20 text-xs hover:text-white/40 transition-colors"
          >
            Continue exploring without an account →
          </Link>
        </div>

      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
