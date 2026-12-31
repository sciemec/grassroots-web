"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { Trash2, Plus, ArrowLeft } from "lucide-react";

interface District {
  id: string;
  name: string;
  province: string;
  created_at: string;
}

export default function CommunityPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [province, setProvince] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "admin") { router.replace("/dashboard"); }
  }, [hasHydrated, user, router]);

  const { data: districts, isLoading } = useQuery<District[]>({
    queryKey: ["poverty-districts"],
    queryFn: async () => {
      const res = await api.get("/admin/poverty-districts");
      return res.data?.data ?? res.data;
    },
    enabled: !!user && user.role === "admin",
  });

  const add = useMutation({
    mutationFn: () => api.post("/admin/poverty-districts", { name, province }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["poverty-districts"] });
      setName("");
      setProvince("");
      setError("");
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg ?? "Failed to add district.");
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/poverty-districts/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["poverty-districts"] }),
  });

  const provinces = [
    "Harare", "Bulawayo", "Manicaland", "Masvingo",
    "Mashonaland East", "Mashonaland West", "Mashonaland Central",
    "Matabeleland North", "Matabeleland South", "Midlands",
  ];

  if (!hasHydrated || !user) return null;

  return (
    <main className="gs-watermark max-w-[100vw] text-gray-900 lg:max-w-none overflow-auto p-6">
      <div className="max-w-4xl">
      <div className="mb-6 flex items-center gap-3">
        <Link href="/admin" className="rounded-lg p-1.5 hover:bg-gray-100 transition-colors">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-[#1a5c2a]">Community Access</h1>
          <p className="text-sm text-gray-600">
            Manage poverty districts — players in these areas get free premium access
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Add district */}
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">Add Poverty District</h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium">District Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Epworth"
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-green-700"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Province</label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-green-700"
              >
                <option value="">Select province</option>
                {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              onClick={() => add.mutate()}
              disabled={!name.trim() || !province || add.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1a5c2a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#144a21] transition-colors disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {add.isPending ? "Adding…" : "Add District"}
            </button>
          </div>
        </div>

        {/* District list */}
        <div className="rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-200 px-5 py-4">
            <h2 className="font-semibold">Registered Districts</h2>
            <p className="text-xs text-gray-600">{districts?.length ?? 0} districts</p>
          </div>
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[...Array(5)].map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-gray-200" />)}
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {districts?.map((d) => (
                <li key={d.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium">{d.name}</p>
                    <p className="text-xs text-gray-600">{d.province}</p>
                  </div>
                  <button
                    onClick={() => remove.mutate(d.id)}
                    disabled={remove.isPending}
                    className="rounded-lg p-1.5 text-gray-600 hover:bg-red-500/10 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {!districts?.length && (
                <li className="px-5 py-8 text-center text-sm text-gray-600">
                  No districts added yet
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
      </div>
    </main>
  );
}
