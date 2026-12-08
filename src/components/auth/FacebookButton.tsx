'use client';

import { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

interface Props {
  label?: string;
  className?: string;
}

/**
 * "Continue with Facebook" button.
 * Calls GET /api/v1/auth/facebook (returns { url }), then navigates the browser
 * to the Facebook OAuth consent screen. The backend callback handles the rest.
 */
export function FacebookButton({ label = 'Continue with Facebook', className = '' }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const handleClick = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/auth/facebook`);
      if (!res.ok) throw new Error('Could not start Facebook login. Please try again.');
      const json = await res.json() as { url?: string };
      if (!json.url) throw new Error('No redirect URL returned from server.');
      window.location.href = json.url;
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Facebook login failed.');
    }
  };

  return (
    <div className={`w-full ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl
                   bg-[#1877F2] hover:bg-[#166fe5] active:scale-[0.98]
                   text-white font-semibold text-sm transition-all
                   disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {/* Facebook "f" icon */}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
        </svg>
        {loading ? 'Connecting…' : label}
      </button>
      {error && (
        <p className="mt-2 text-xs text-red-400 text-center">{error}</p>
      )}
    </div>
  );
}
