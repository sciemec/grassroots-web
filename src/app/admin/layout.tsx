// src/app/admin/layout.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { useSidebarStore } from "@/lib/sidebar-store";
import { AdminSidebar } from "@/components/layout/AdminSidebar";
import AdminBottomNav from "@/components/layout/AdminBottomNav";
import dynamic from "next/dynamic";

// Paths where coaches are permitted alongside admins.
const COACH_ALLOWED = ["/admin/skill-challenge"];

const ThutoChatAdmin = dynamic(() => import("@/components/thuto/ThutoChatAdmin"), { ssr: false });
const GrassrootsNewsTicker = dynamic(() => import("@/components/ui/GrassrootsNewsTicker"), { ssr: false });

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const isCollapsed = useSidebarStore((s) => s.isCollapsed);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!hasHydrated) return;

    if (!user) {
      router.push("/login");
      return;
    }
    const isCoachAllowed =
      user.role === "coach" && COACH_ALLOWED.some((p) => pathname.startsWith(p));
    if (user.role !== "admin" && !isCoachAllowed) {
      router.push(`/${user.role}`);
      return;
    }
    setIsLoading(false);
  }, [hasHydrated, user, router, pathname]);

  if (!hasHydrated || isLoading) {
    return (
      <div className="flex h-screen bg-[#f4f2ee] items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1a5c2a] border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <div className="flex min-h-screen bg-[#f4f2ee]">
        <AdminSidebar />
        <main className={`flex-1 transition-[margin-left] duration-300 ${isCollapsed ? 'lg:ml-16' : 'lg:ml-72'} pt-14 pb-20 lg:pt-0 lg:pb-0`}>
          {children}
        </main>
      </div>
      <AdminBottomNav />
      <ThutoChatAdmin />
      <GrassrootsNewsTicker />
    </>
  );
}