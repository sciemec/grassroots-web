"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Smartphone, Monitor, Tablet, Globe, TrendingUp, Calendar, Download, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";

interface PwaStats {
  total: number;
  today: number;
  this_week: number;
  this_month: number;
  by_platform: { platform: string; count: number }[];
  by_browser:  { browser:   string; count: number }[];
  by_device:   { device_type: string; count: number }[];
  recent: {
    name: string;
    platform: string;
    browser: string;
    device_type: string;
    installed_at: string;
  }[];
}

const PLATFORM_EMOJI: Record<string, string> = {
  android: "🤖", ios: "🍎", windows: "🪟", macos: "🍏", linux: "🐧", unknown: "❓",
};

const DEVICE_ICON = { mobile: Smartphone, desktop: Monitor, tablet: Tablet };

export default function PwaStatsPage() {
  const router       = useRouter();
  const user         = useAuthStore((s) => s.user);
  const _hasHydrated = useAuthStore((s) => s._hasHydrated);

  useEffect(() => {
    if (!_hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "admin") { router.replace("/dashboard"); }
  }, [_hasHydrated, user, router]);

  const { data, isLoading } = useQuery<PwaStats>({
    queryKey: ["admin-pwa-stats"],
    queryFn: async () => {
      const res = await api.get("/admin/pwa-stats");
      return res.data;
    },
    enabled: !!user && user.role === "admin",
    refetchInterval: 30_000,
  });

  if (!_hasHydrated || !user) return null;

  const topCards = [
    { label: "Total Installs",   value: data?.total,      icon: Download,    color: "text-[#8a6410]" },
    { label: "Today",            value: data?.today,      icon: Calendar,    color: "text-green-600" },
    { label: "This Week",        value: data?.this_week,  icon: TrendingUp,  color: "text-blue-600" },
    { label: "This Month",       value: data?.this_month, icon: Globe,       color: "text-purple-600" },
  ];

  return (
    <main className="gs-watermark max-w-[100vw] text-gray-900 lg:max-w-none overflow-auto p-6">

        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <Link href="/admin" className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-[#8a6410]">Admin · PWA</p>
            <h1 className="mt-0.5 text-2xl font-bold text-[#1a5c2a]">PWA Install Tracker</h1>
            <p className="mt-0.5 text-sm text-gray-600 italic">
              Track who installed Grassroots Sport on their device
            </p>
          </div>
        </div>

        {/* Top stat cards */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {topCards.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="rounded-2xl border border-gray-200 bg-white shadow-sm p-4">
              <Icon className={`mb-2 h-4 w-4 ${color}`} />
              <p className="text-2xl font-bold text-gray-900">
                {isLoading ? "—" : (value ?? 0).toLocaleString()}
              </p>
              <p className="mt-0.5 text-xs text-gray-600">{label}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-3">

          {/* By Platform */}
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[#8a6410]">By Platform</p>
            {isLoading ? (
              <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-gray-200" />)}</div>
            ) : data?.by_platform.length ? (
              <div className="space-y-3">
                {data.by_platform.map(({ platform, count }) => {
                  const pct = data.total ? Math.round((count / data.total) * 100) : 0;
                  return (
                    <div key={platform}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5 capitalize text-gray-900">
                          {PLATFORM_EMOJI[platform] ?? "📱"} {platform}
                        </span>
                        <span className="text-gray-600">{count} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-gray-200">
                        <div className="h-1.5 rounded-full bg-[#f0b429]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-gray-600">No data yet</p>
            )}
          </div>

          {/* By Browser */}
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[#8a6410]">By Browser</p>
            {isLoading ? (
              <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-gray-200" />)}</div>
            ) : data?.by_browser.length ? (
              <div className="space-y-3">
                {data.by_browser.map(({ browser, count }) => {
                  const pct = data.total ? Math.round((count / data.total) * 100) : 0;
                  return (
                    <div key={browser}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="capitalize text-gray-900">{browser}</span>
                        <span className="text-gray-600">{count} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-gray-200">
                        <div className="h-1.5 rounded-full bg-green-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-gray-600">No data yet</p>
            )}
          </div>

          {/* By Device Type */}
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[#8a6410]">By Device</p>
            {isLoading ? (
              <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-gray-200" />)}</div>
            ) : data?.by_device.length ? (
              <div className="space-y-3">
                {data.by_device.map(({ device_type, count }) => {
                  const pct = data.total ? Math.round((count / data.total) * 100) : 0;
                  const Icon = DEVICE_ICON[device_type as keyof typeof DEVICE_ICON] ?? Smartphone;
                  return (
                    <div key={device_type}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5 capitalize text-gray-900">
                          <Icon className="h-3.5 w-3.5 text-blue-600" /> {device_type}
                        </span>
                        <span className="text-gray-600">{count} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-gray-200">
                        <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-gray-600">No data yet</p>
            )}
          </div>
        </div>

        {/* Recent Installs */}
        <div className="mt-5 rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[#8a6410]">Recent Installs</p>
          {isLoading ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-200" />)}</div>
          ) : data?.recent.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs text-gray-600">
                    <th className="pb-2 pr-4 font-medium">User</th>
                    <th className="pb-2 pr-4 font-medium">Platform</th>
                    <th className="pb-2 pr-4 font-medium">Browser</th>
                    <th className="pb-2 pr-4 font-medium">Device</th>
                    <th className="pb-2 font-medium">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.recent.map((install, i) => (
                    <tr key={i} className="text-gray-800">
                      <td className="py-2.5 pr-4 font-mono text-xs">{install.name}</td>
                      <td className="py-2.5 pr-4 capitalize">
                        {PLATFORM_EMOJI[install.platform] ?? "📱"} {install.platform}
                      </td>
                      <td className="py-2.5 pr-4 capitalize">{install.browser}</td>
                      <td className="py-2.5 pr-4 capitalize">{install.device_type}</td>
                      <td className="py-2.5 text-xs text-gray-600">
                        {new Date(install.installed_at).toLocaleDateString("en-ZW", {
                          day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center">
              <Download className="mx-auto mb-2 h-6 w-6 text-gray-600" />
              <p className="text-sm text-gray-600">No installs recorded yet</p>
              <p className="mt-1 text-xs text-gray-600">
                Installs are tracked when users add the app to their home screen
              </p>
            </div>
          )}
        </div>

    </main>
  );
}
