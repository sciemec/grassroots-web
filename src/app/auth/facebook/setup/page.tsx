'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore, roleHomePath, type AuthUser } from '@/lib/auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

const ROLES = [
  { value: 'player',  label: 'Football Player',  desc: 'Get scouted, track progress, access drills' },
  { value: 'coach',   label: 'Coach',             desc: 'Manage squad, assign drills, track talent' },
  { value: 'scout',   label: 'Scout',             desc: 'Discover talent, generate reports' },
  { value: 'fan',     label: 'Fan / Supporter',   desc: 'Follow local talent, share passports' },
  { value: 'analyst', label: 'Data Analyst',      desc: 'xG, heatmaps, tactical AI reports' },
];

function FBSetupInner() {
  const router     = useRouter();
  const params     = useSearchParams();
  const noEmail    = params?.get('no_email') === '1';
  const token      = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [role, setRole]       = useState('');
  const [dob, setDob]         = useState('');
  const [phone, setPhone]     = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const isPlayer = role === 'player';

  const ageYears = dob
    ? Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000))
    : null;
  const isUnder18 = ageYears !== null && ageYears < 18;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) { router.replace('/login'); return; }
    if (isPlayer && !dob)         { setError('Please enter your date of birth.'); return; }
    if (noEmail  && !phone)       { setError('Please enter your WhatsApp number.'); return; }
    if (isPlayer && isUnder18) {
      router.replace('/register/player?from=facebook');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const body: Record<string, string> = { role };
      if (isPlayer && dob)  body.date_of_birth = dob;
      if (noEmail  && phone) body.phone         = phone;

      const res = await fetch(`${API_BASE}/auth/facebook/setup`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { message?: string };
        throw new Error(j.message ?? 'Setup failed — please try again.');
      }

      const j = await res.json() as { user?: AuthUser };
      if (j.user) updateUser({ ...j.user });

      router.replace(roleHomePath(role as AuthUser['role']));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a1a0e] flex items-center justify-center p-4">
      <div className="w-full max-w-md">

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#1a3a1f] border border-[#FFD700]/30 mb-4">
            <span className="text-3xl">⚽</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">One last step</h1>
          <p className="text-green-400/60 text-sm mt-1">Tell us a bit about yourself</p>
        </div>

        <div className="bg-[#0f2614]/80 backdrop-blur border border-[#FFD700]/10 rounded-2xl p-8 shadow-2xl">

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className="block text-sm text-green-300/70 mb-2 font-medium">
                I am a… <span className="text-red-400">*</span>
              </label>
              <div className="grid grid-cols-1 gap-2">
                {ROLES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setRole(r.value)}
                    className={`w-full text-left px-4 py-3 rounded-xl border transition-all
                      ${role === r.value
                        ? 'bg-[#FFD700]/10 border-[#FFD700]/60 text-white'
                        : 'bg-white/5 border-white/10 text-white/60 hover:border-white/30'
                      }`}
                  >
                    <span className="font-semibold text-sm">{r.label}</span>
                    <span className="block text-xs mt-0.5 opacity-70">{r.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {isPlayer && (
              <div>
                <label className="block text-sm text-green-300/70 mb-1.5 font-medium">
                  Date of birth <span className="text-red-400">*</span>
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  max={new Date().toISOString().split('T')[0]}
                  required
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-[#f0b429]/10
                             text-white text-sm focus:outline-none focus:border-[#FFD700]/50 transition-all"
                />
                {isUnder18 && (
                  <p className="mt-2 text-xs text-amber-400">
                    Players under 18 require a parent or guardian to register. You will be redirected to the standard registration form.
                  </p>
                )}
              </div>
            )}

            {noEmail && (
              <div>
                <label className="block text-sm text-green-300/70 mb-1.5 font-medium">
                  WhatsApp number <span className="text-red-400">*</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+263 7XX XXX XXX"
                  required
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-[#f0b429]/10
                             text-white placeholder-white/20 text-sm
                             focus:outline-none focus:border-[#FFD700]/50 transition-all"
                />
                <p className="mt-1 text-xs text-green-400/50">
                  Facebook didn&apos;t share your email. We use WhatsApp to reach you.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !role || (isPlayer && !dob) || (noEmail && !phone)}
              className="w-full py-3 rounded-xl font-semibold text-sm
                         bg-[#FFD700] text-[#0a1a0e]
                         hover:bg-[#FFE44D] active:scale-[0.98]
                         disabled:opacity-40 disabled:cursor-not-allowed
                         transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-[#0a1a0e]/30 border-t-[#0a1a0e] rounded-full animate-spin" />
                  Saving…
                </>
              ) : 'Complete setup →'}
            </button>

          </form>
        </div>
      </div>
    </div>
  );
}

export default function FacebookSetupPage() {
  return (
    <Suspense>
      <FBSetupInner />
    </Suspense>
  );
}
