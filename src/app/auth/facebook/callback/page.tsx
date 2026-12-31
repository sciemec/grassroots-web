'use client';

import { Suspense, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore, roleHomePath, type AuthUser } from '@/lib/auth-store';
import { trackEvent } from '@/lib/meta-pixel';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

function FacebookCallbackInner() {
  const router     = useRouter();
  const params     = useSearchParams();
  const setAuth    = useAuthStore((s) => s.setAuth);
  const processed  = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const token      = params?.get('token');
    const needsSetup = params?.get('needs_setup') === '1';
    const noEmail    = params?.get('no_email') === '1';
    const error      = params?.get('error');

    if (error) {
      router.replace(`/login?fb_error=${encodeURIComponent(error)}`);
      return;
    }

    if (!token) {
      router.replace('/login?fb_error=No+token+returned');
      return;
    }

    fetch(`${API_BASE}/auth/user`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    })
      .then((r) => r.json())
      .then((json: { data?: AuthUser; user?: AuthUser }) => {
        const user = (json.data ?? json.user) as AuthUser;
        if (!user?.id) throw new Error('Bad user response');

        setAuth(token, {
          ...user,
          token,
          is_pro: !!user.subscription && user.subscription !== 'free',
        });

        if (needsSetup) {
          trackEvent('CompleteRegistration');
          router.replace(`/auth/facebook/setup?no_email=${noEmail ? '1' : '0'}`);
        } else {
          router.replace(roleHomePath(user.role));
        }
      })
      .catch(() => router.replace('/login?fb_error=Login+failed'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-[#0a1a0e] flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 border-2 border-[#FFD700]/30 border-t-[#FFD700] rounded-full animate-spin mx-auto" />
        <p className="text-white/60 text-sm">Signing you in with Facebook…</p>
      </div>
    </div>
  );
}

export default function FacebookCallbackPage() {
  return (
    <Suspense>
      <FacebookCallbackInner />
    </Suspense>
  );
}
