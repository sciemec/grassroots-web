// src/app/player/layout.tsx
"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { syncOnboardingAnswers, clearOnboardingDataOnLogout } from "@/lib/sync-onboarding";
import { useSidebarStore } from "@/lib/sidebar-store";
import { PlayerSidebar } from "@/components/layout/PlayerSidebar";
import GuestBanner from "@/components/ui/guest-banner";
import { GuestGateProvider } from "@/components/ui/register-modal";
import PlayerBottomNav from "@/components/layout/PlayerBottomNav";
import dynamic from "next/dynamic";
import { ProUpgradeBanner } from "@/components/player/ProUpgradeBanner";

// Dynamically import Thuto AI Coach widget without Server-Side Rendering
const ThutoChat = dynamic(() => import("@/components/thuto/ThutoChat"), { ssr: false });
const GrassrootsNewsTicker = dynamic(() => import("@/components/ui/GrassrootsNewsTicker"), { ssr: false });

// ── AdBanner intentionally removed from this layout ───────────────────────
// The banner-below-nav AdBanner was causing severe visual corruption on
// mobile (the striped/glitched pattern seen on the Player and Admin hubs).
// When the slot has no active ad and no fallback prop, it rendered an empty
// 728×90 div that overflowed and corrupted everything below it on small screens.
// Solution: removed completely from layout. Can be re-added inside individual
// pages using <AdBanner slot="banner-below-nav" fallback={false} /> if needed.

export default function PlayerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const isCollapsed = useSidebarStore((s) => s.isCollapsed);
  const prevTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    // Public player profile pages are accessible to everyone — scouts, coaches,
    // fans, unauthenticated visitors scanning a QR code. Never redirect away.
    if (pathname?.startsWith("/player/public/")) return;
    // If a logged-in user lands on the wrong hub, send them to their own dashboard.
    // Unauthenticated guests (no user) are welcome — no /login enforcement redirect.
    if (user && user.role !== "player" && user.role !== "admin") {
      router.push(`/${user.role}`);
    }
  }, [hasHydrated, user, router, pathname]);

  // Retry unsynced onboarding answers when the hub loads or after login.
  useEffect(() => {
    if (!hasHydrated || !token || !user?.id) return;
    syncOnboardingAnswers(token, user.id).catch(() => {});
  }, [hasHydrated, token]);

  // Clear onboarding data when the user logs out (token goes truthy → null).
  useEffect(() => {
    const prev = prevTokenRef.current;
    prevTokenRef.current = token;
    if (prev !== null && token === null) {
      clearOnboardingDataOnLogout();
    }
  }, [token]);

  // Brief spinner while Zustand rehydrates state from localStorage
  if (!hasHydrated) {
    return (
      <div className="flex h-screen bg-[#f4f2ee] items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1a5c2a] border-t-transparent" />
      </div>
    );
  }

  return (
    <GuestGateProvider>
      <div className="flex min-h-screen bg-[#f4f2ee]">

        {/* ── Desktop sidebar (hidden on mobile — bottom nav used instead) ── */}
        <PlayerSidebar />

        {/* ── Main content area ─────────────────────────────────────────── */}
        <div className={`flex-1 flex flex-col min-w-0 transition-[margin-left] duration-300 ${isCollapsed ? 'lg:ml-16' : 'lg:ml-72'}`}>
          {/* Guest awareness banner */}
          <GuestBanner />

          {/* Pro upgrade prompt — only renders for free-tier players, dismissible for 7 days */}
          <div className="px-4 pt-3">
            <ProUpgradeBanner />
          </div>

          {/* Page content */}
          <main className="flex-1 pb-20 lg:pb-0">
            {children}
          </main>
        </div>
      </div>

      {/* ── Mobile bottom navigation bar ──────────────────────────────────
           Appears only on screens smaller than md (768px).
           Gives instant access to the 5 core player screens without
           needing to open the hamburger drawer.                           */}
      <PlayerBottomNav />

      {/* ── Persistent THUTO AI assistant ─────────────────────────────── */}
      <ThutoChat />
      <GrassrootsNewsTicker />
    </GuestGateProvider>
  );
}