"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Film, CheckCircle, Trash2, Eye, AlertTriangle, Loader2, RefreshCw, ArrowLeft } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth-store";
import { Pager, useClampPage, useTabPage, type PageInfo } from "@/components/admin/Pager";
import api from "@/lib/api";
import { safeArray } from "@/lib/safe-array";

interface FanHubVideo {
  id: string;
  title: string;
  clip_type: string;
  r2_url: string;
  thumbnail_url: string | null;
  province: string | null;
  uploader_name: string | null;
  is_ai_generated: boolean;
  is_live: boolean;
  report_count: number;
  view_count: number;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  tagged_player_id: string | null;
  match_id: string | null;
}

type StatusTab = "pending" | "approved";

const CLIP_TYPE_COLOURS: Record<string, string> = {
  highlight:  "bg-amber-100 text-amber-800",
  full:       "bg-blue-100 text-blue-800",
  goals:      "bg-green-100 text-green-800",
  training:   "bg-purple-100 text-purple-800",
  analysis:   "bg-cyan-100 text-cyan-800",
  live:       "bg-red-100 text-red-800",
};

function VideoSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-200" />
      ))}
    </div>
  );
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function AdminFanHubPage() {
  const router      = useRouter();
  const user        = useAuthStore((s) => s.user);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const queryClient = useQueryClient();
  const [statusTab, setStatusTab] = useState<StatusTab>("pending");
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "admin") { router.replace("/dashboard"); }
  }, [hasHydrated, user, router]);

  const [page, setPage] = useTabPage(statusTab);

  const { data, isLoading, refetch, isRefetching } = useQuery<{ data: FanHubVideo[] } & PageInfo>({
    queryKey: ["admin-fan-hub", statusTab, page],
    queryFn: async () => {
      const res = await api.get("/admin/fan-hub/videos", { params: { status: statusTab, page } });
      return res.data;
    },
    enabled: !!user && user.role === "admin",
  });

  const videos = safeArray<FanHubVideo>(data);
  const pastEnd = useClampPage(page, setPage, data);

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/fan-hub/videos/${id}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-fan-hub"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/fan-hub/videos/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-fan-hub"] });
      setPreviewId(null);
    },
  });

  const previewVideo = videos.find((v) => v.id === previewId);

  if (!hasHydrated || !user) return null;

  return (
    <main className="gs-watermark max-w-[100vw] overflow-auto p-6 lg:max-w-none">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="rounded-lg p-1.5 text-[#1a5c2a] hover:bg-black/5 transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Film className="h-6 w-6 text-[#c8962a]" />
            <div>
              <h1 className="text-xl font-bold text-[#1a5c2a]">Fan Hub Moderation</h1>
              <p className="text-xs text-gray-600">Review and approve community video submissions</p>
            </div>
          </div>
          <button
            onClick={() => refetch()}
            disabled={isRefetching}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-700 transition-colors hover:bg-gray-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Status tabs */}
        <div className="mb-5 flex gap-2">
          {(["pending", "approved"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusTab(tab)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
                statusTab === tab
                  ? "border border-[#1a5c2a] bg-[#1a5c2a] text-white"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              {tab}
              {tab === "pending" && videos.length > 0 && statusTab === "pending" && (
                <span className="ml-2 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {data?.total ?? videos.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Content */}
        {isLoading || pastEnd ? (
          <VideoSkeleton />
        ) : videos.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white text-center">
            <CheckCircle className="mb-3 h-8 w-8 text-green-600" />
            <p className="text-sm font-medium text-gray-600">
              {statusTab === "pending" ? "No videos awaiting review" : "No approved videos yet"}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {videos.map((video) => {
              const isApproving = approveMutation.isPending && approveMutation.variables === video.id;
              const isDeleting = deleteMutation.isPending && deleteMutation.variables === video.id;

              return (
                <div
                  key={video.id}
                  className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-nowrap"
                >
                  {/* Thumbnail */}
                  <div
                    className="relative h-16 w-28 flex-shrink-0 cursor-pointer overflow-hidden rounded-lg bg-gray-700"
                    onClick={() => setPreviewId(previewId === video.id ? null : video.id)}
                  >
                    {video.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={video.thumbnail_url}
                        alt={video.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Film className="h-6 w-6 text-white/50" />
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity hover:opacity-100">
                      <Eye className="h-4 w-4 text-white" />
                    </div>
                  </div>

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${CLIP_TYPE_COLOURS[video.clip_type] ?? "bg-gray-100 text-gray-700"}`}>
                        {video.clip_type}
                      </span>
                      {video.is_ai_generated && (
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase text-purple-800">
                          THUTO AI
                        </span>
                      )}
                      {video.is_live && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-800">
                          LIVE
                        </span>
                      )}
                      {video.report_count >= 3 && (
                        <span className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                          <AlertTriangle className="h-3 w-3" />
                          {video.report_count} reports
                        </span>
                      )}
                    </div>
                    <p className="break-words text-sm font-medium text-gray-900 sm:truncate">{video.title}</p>
                    <p className="mt-0.5 text-xs text-gray-600">
                      {video.uploader_name ?? "Anonymous"}
                      {video.province ? ` · ${video.province}` : ""}
                      {" · "}
                      {timeAgo(video.created_at)}
                      {video.view_count > 0 ? ` · ${video.view_count} views` : ""}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex w-full flex-shrink-0 gap-2 sm:w-auto">
                    {statusTab === "pending" && (
                      <button
                        onClick={() => approveMutation.mutate(video.id)}
                        disabled={isApproving || isDeleting}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-green-100 px-3 py-2.5 text-xs font-semibold text-green-800 transition-colors hover:bg-green-200 sm:flex-none sm:py-1.5 disabled:opacity-50"
                      >
                        {isApproving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle className="h-3.5 w-3.5" />
                        )}
                        Approve
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (confirm(`Delete "${video.title}"? This cannot be undone.`)) {
                          deleteMutation.mutate(video.id);
                        }
                      }}
                      disabled={isApproving || isDeleting}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-100 px-3 py-2.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-200 sm:flex-none sm:py-1.5 disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
            <Pager page={page} setPage={setPage} info={data} label={statusTab === "pending" ? "waiting" : statusTab} />
          </div>
        )}

        {/* Inline video preview */}
        {previewVideo && (
          <div className="mt-4 overflow-hidden rounded-xl border border-[#f0b429]/10 bg-black">
            <div className="flex items-center justify-between bg-white/5 px-4 py-2">
              <p className="text-xs font-medium text-white/70 truncate">{previewVideo.title}</p>
              <button
                onClick={() => setPreviewId(null)}
                className="text-[10px] text-white/40 hover:text-white/70"
              >
                Close preview
              </button>
            </div>
            <video
              src={previewVideo.r2_url}
              controls
              className="w-full"
              style={{ maxHeight: "360px" }}
            />
          </div>
        )}
    </main>
  );
}
