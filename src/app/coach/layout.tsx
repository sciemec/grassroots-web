// src/app/coach/layout.tsx
"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { syncOnboardingAnswers, clearOnboardingDataOnLogout } from "@/lib/sync-onboarding";
import { useSidebarStore } from "@/lib/sidebar-store";
import { CoachSidebar } from "@/components/layout/CoachSidebar";
import CoachBottomNav from "@/components/layout/CoachBottomNav";
import GuestBanner from "@/components/ui/guest-banner";
import { GuestGateProvider } from "@/components/ui/register-modal";
import dynamic from "next/dynamic";

const ThutoChatCoach = dynamic(() => import("@/components/thuto/ThutoChatCoach"), { ssr: false });
const GrassrootsNewsTicker = dynamic(() => import("@/components/ui/GrassrootsNewsTicker"), { ssr: false });

export default function CoachLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const isCollapsed = useSidebarStore((s) => s.isCollapsed);
  const prevTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    // Redirect wrong-role logged-in users to their own hub.
    // Guests (no user) are welcome — no /login redirect.
    if (user && user.role !== "coach" && user.role !== "admin") {
      router.push(`/${user.role}`);
    }
  }, [hasHydrated, user, router]);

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
        <CoachSidebar />
        <div className={`flex-1 flex flex-col min-w-0 transition-[margin-left] duration-300 ${isCollapsed ? 'lg:ml-16' : 'lg:ml-72'}`}>
          <GuestBanner />
          <main className="flex-1">
            {children}
          </main>
        </div>
      </div>
      <CoachBottomNav />
      <ThutoChatCoach />
      <GrassrootsNewsTicker />
    </GuestGateProvider>
  );
}