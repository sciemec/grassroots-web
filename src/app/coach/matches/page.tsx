"use client";

import { useState } from "react";
import Link from "next/link";
import { 
  ArrowLeft, Plus, Trophy, X, ChevronDown, ChevronUp, 
  MessageCircle, Loader2, Copy, Check, Video, Film, CloudUpload 
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth-store";
import { queryAI } from "@/lib/ai-query";
import api from "@/lib/api";

interface MatchRecord {
  id: string;
  opponent: string;
  venue: "home" | "away" | "neutral";
  date: string;
  our_score: number;
  their_score: number;
  formation: string | null;
  scorers: string | null;
  yellow_cards: number;
  red_cards: number;
  notes: string | null;
  outcome: "W" | "D" | "L";
  video_url?: string | null; // Tracks uploaded match film
}

const FORMATIONS = ["4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "5-3-2"];

const OUTCOME_STYLES = {
  W: "bg-green-500/15 text-green-700",
  D: "bg-blue-500/15 text-blue-700",
  L: "bg-red-500/15 text-red-700",
};

const EMPTY_FORM = {
  opponent: "", venue: "home" as const,
  match_date: new Date().toISOString().slice(0, 10),
  our_score: 0, their_score: 0, formation: "4-3-3",
  scorers: "", yellow_cards: 0, red_cards: 0, notes: "",
};

export default function CoachMatchesPage() {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reportLoading, setReportLoading] = useState<string | null>(null);
  const [reports, setReports] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Video Upload Local States
  const [uploadingMatchId, setUploadingMatchId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string>("");

  const { data, isLoading } = useQuery<{ data: MatchRecord[] }>({
    queryKey: ["coach-matches"],
    queryFn: () => api.get("/matches").then((r) => r.data),
    enabled: !!user,
  });

  const addMatch = useMutation({
    mutationFn: (body: typeof EMPTY_FORM) => api.post("/matches", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-matches"] });
      setShowForm(false);
      setForm(EMPTY_FORM);
    },
  });

  const deleteMatch = useMutation({
    mutationFn: (id: string) => api.delete(`/matches/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coach-matches"] }),
  });

  // Save the video URL path reference to your database backend
  const updateMatchVideo = useMutation({
    mutationFn: ({ matchId, videoUrl }: { matchId: string; videoUrl: string }) => 
      api.put(`/matches/${matchId}`, { video_url: videoUrl }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-matches"] });
      setUploadProgress("Match film attached successfully! 🎉");
      setTimeout(() => setUploadProgress(""), 4000);
    },
    onError: () => {
      setUploadProgress("Failed to link video file to match logs.");
    }
  });

  // Direct Storage Bucket Upload Pipeline (Bypassing server payloads)
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>, matchId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingMatchId(matchId);
      setUploadProgress("Getting secure upload link...");

      // Step 1: Call your backend API endpoint to create a temporary secure Presigned ticket URL
      const response = await fetch("/api/upload/presigned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });

      const { uploadUrl, key } = await response.json();
      if (!uploadUrl) throw new Error("Unauthorized storage payload configuration");

      setUploadProgress("Streaming match film to storage bucket...");

      // Step 2: PUT the file directly into Cloudflare R2 / S3 storage (Zero Vercel Timeout Risk)
      const uploadResult = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });

      if (!uploadResult.ok) throw new Error("Direct-to-bucket multi-part streaming failed");

      setUploadProgress("Saving link reference to system database...");

      // Step 3: Mutate your match log record with the final relative file path url key string
      updateMatchVideo.mutate({ matchId, videoUrl: key });

    } catch (err) {
      console.error(err);
      setUploadProgress("Error uploading match file. Please verify bucket parameters.");
    } finally {
      setUploadingMatchId(null);
    }
  };

  const generateReport = async (m: MatchRecord) => {
    setReportLoading(m.id);
    try {
      const prompt = `Generate a WhatsApp match report for coach. Match: ${m.our_score}-${m.their_score} vs ${m.opponent} (${m.venue}). Formation: ${m.formation ?? "N/A"}. Scorers: ${m.scorers ?? "none"}. Yellow cards: ${m.yellow_cards}, Red cards: ${m.red_cards}. Notes: ${m.notes ?? "none"}. Keep it short, WhatsApp-friendly with emojis.`;
      const reply = await queryAI(prompt, "coach");
      setReports((prev) => ({ ...prev, [m.id]: reply }));
    } catch {
      setReports((prev) => ({ ...prev, [m.id]: "Could not generate report. Please try again." }));
    } finally {
      setReportLoading(null);
    }
  };

  const copyReport = async (id: string) => {
    await navigator.clipboard.writeText(reports[id] ?? "");
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  if (!user) return null;

  const matches = data?.data ?? [];
  const wins   = matches.filter((m) => m.outcome === "W").length;
  const draws  = matches.filter((m) => m.outcome === "D").length;
  const losses = matches.filter((m) => m.outcome === "L").length;
  const goalsFor     = matches.reduce((s, m) => s + m.our_score, 0);
  const goalsAgainst = matches.reduce((s, m) => s + m.their_score, 0);

  return (
    <div className="flex h-screen bg-background">
      <main className="flex-1 overflow-auto p-6">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3 ml-10 lg:ml-0">
            <Link href="/coach" className="rounded-lg p-1.5 hover:bg-muted transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-white">Match Record</h1>
              <p className="text-sm text-muted-foreground">Log results and review performance</p>
            </div>
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" /> Log match
          </button>
        </div>

        {/* Season summary */}
        {matches.length > 0 && (
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: "Played",  value: matches.length,  color: "text-foreground" },
              { label: "Won",     value: wins,            color: "text-green-500" },
              { label: "Drawn",   value: draws,           color: "text-blue-500" },
              { label: "Lost",    value: losses,          color: "text-red-500" },
              { label: "GD",      value: `${goalsFor > goalsAgainst ? "+" : ""}${goalsFor - goalsAgainst}`, color: goalsFor >= goalsAgainst ? "text-green-500" : "text-red-500" },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-xl border bg-card p-4 text-center">
                <p className={`text-2xl font-bold ${color}`}>{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Add match form */}
        {showForm && (
          <div className="mb-6 rounded-xl border bg-card p-5">
            <h2 className="mb-4 font-semibold">Log a match</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="mb-1.5 block text-sm font-medium">Opponent</label>
                <input
                  type="text"
                  placeholder="e.g. Dynamos FC"
                  value={form.opponent}
                  onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Date</label>
                <input
                  type="date"
                  value={form.match_date}
                  onChange={(e) => setForm((f) => ({ ...f, match_date: e.target.value }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Venue</label>
                <select
                  value={form.venue}
                  onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value as typeof form.venue }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="home">Home</option>
                  <option value="away">Away</option>
                  <option value="neutral">Neutral</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Our score</label>
                <input type="number" min={0}
                  value={form.our_score}
                  onChange={(e) => setForm((f) => ({ ...f, our_score: Number(e.target.value) }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Their score</label>
                <input type="number" min={0}
                  value={form.their_score}
                  onChange={(e) => setForm((f) => ({ ...f, their_score: Number(e.target.value) }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Formation</label>
                <select
                  value={form.formation}
                  onChange={(e) => setForm((f) => ({ ...f, formation: e.target.value }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                >
                  {FORMATIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1.5 block text-sm font-medium">Goalscorers <span className="font-normal text-muted-foreground">(optional)</span></label>
                <input type="text" placeholder="e.g. Chikwanda 23&apos;, Moyo 67&apos;"
                  value={form.scorers}
                  onChange={(e) => setForm((f) => ({ ...f, scorers: e.target.value }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Yellow cards</label>
                <input type="number" min={0}
                  value={form.yellow_cards}
                  onChange={(e) => setForm((f) => ({ ...f, yellow_cards: Number(e.target.value) }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Red cards</label>
                <input type="number" min={0}
                  value={form.red_cards}
                  onChange={(e) => setForm((f) => ({ ...f, red_cards: Number(e.target.value) }))}
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1.5 block text-sm font-medium">Match notes <span className="font-normal text-muted-foreground">(optional)</span></label>
                <textarea rows={3} placeholder="Observations, key moments…"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full resize-none rounded-xl border bg-background px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => addMatch.mutate(form)}
                disabled={!form.opponent.trim() || addMatch.isPending}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
              >
                {addMatch.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : "Save match"}
              </button>
              <button onClick={() => setShowForm(false)} className="rounded-xl border px-4 py-2.5 text-sm hover:bg-muted transition-colors">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Match list */}
        {isLoading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />)}
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-xl border border-dashed p-12 text-center">
            <Trophy className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="font-medium text-white">No matches recorded yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Log your first match using the button above</p>
          </div>
        ) : (
          <div className="space-y-2">
            {matches.map((m) => {
              const isOpen = expanded === m.id;
              const isCurrentlyUploading = uploadingMatchId === m.id;
              return (
                <div key={m.id} className="overflow-hidden rounded-xl border bg-card">
                  <button
                    className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-muted/20 transition-colors"
                    onClick={() => setExpanded(isOpen ? null : m.id)}
                  >
                    <span className={`w-8 flex-shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-bold ${OUTCOME_STYLES[m.outcome]}`}>
                      {m.outcome}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3">
                        <p className="font-semibold">{m.our_score} – {m.their_score} vs {m.opponent}</p>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize text-muted-foreground">{m.venue}</span>
                        {m.formation && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{m.formation}</span>}
                        {m.video_url && <span className="flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-600">🎬 Film Linked</span>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(m.date).toLocaleDateString("en-ZW", { day: "numeric", month: "long", year: "numeric" })}
                        {m.scorers && ` · ⚽ ${m.scorers}`}
                      </p>
                    </div>
                    {isOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </button>

                  {isOpen && (
                    <div className="border-t px-5 py-4 bg-card/50">
                      <div className="mb-3 flex flex-wrap gap-4 text-sm">
                        <span>🟨 {m.yellow_cards} yellow{m.yellow_cards !== 1 ? "s" : ""}</span>
                        <span>🟥 {m.red_cards} red{m.red_cards !== 1 ? "s" : ""}</span>
                        {m.scorers && <span>⚽ {m.scorers}</span>}
                      </div>
                      {m.notes && (
                        <p className="mb-4 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">{m.notes}</p>
                      )}

                      {/* INTEGRATED: VIDEO PLAYER & UPLOADER MATRIX CONTAINER */}
                      <div className="mb-4 border-t pt-4">
                        <h4 className="text-xs font-bold tracking-wider uppercase text-muted-foreground mb-2 flex items-center gap-1.5">
                          <Film className="h-3.5 w-3.5" /> Match Video Analysis
                        </h4>
                        
                        {m.video_url ? (
                          <div className="rounded-xl border bg-background p-3 max-w-xl">
                            <div className="flex items-center gap-2 text-sm text-blue-600 font-medium mb-2">
                              <Video className="h-4 w-4" /> Attached Performance Media
                            </div>
                            {/* Uses browser stream player safely optimized for storage endpoints */}
                            <video 
                              src={`${process.env.NEXT_PUBLIC_STORAGE_CDN_URL || ''}/${m.video_url}`} 
                              controls 
                              className="w-full rounded-lg bg-black aspect-video max-h-64"
                            />
                          </div>
                        ) : (
                          <div className="max-w-md rounded-xl border border-dashed p-4 bg-background">
                            <label className="flex flex-col items-center justify-center gap-2 cursor-pointer p-2">
                              <CloudUpload className={`h-6 w-6 ${isCurrentlyUploading ? 'text-primary animate-bounce' : 'text-muted-foreground'}`} />
                              <div className="text-center">
                                <span className="text-xs font-semibold text-primary block">
                                  {isCurrentlyUploading ? "Transferring file..." : "Click to attach match film"}
                                </span>
                                <span className="text-[11px] text-muted-foreground">Accepts raw .mp4, .mov game files</span>
                              </div>
                              <input 
                                type="file" 
                                accept="video/*" 
                                className="hidden" 
                                disabled={isCurrentlyUploading}
                                onChange={(e) => handleVideoUpload(e, m.id)}
                              />
                            </label>
                            
                            {uploadingMatchId === m.id && uploadProgress && (
                              <div className="mt-2 text-center text-xs font-medium text-blue-600 animate-pulse flex items-center justify-center gap-1.5">
                                <Loader2 className="h-3 w-3 animate-spin" /> {uploadProgress}
                              </div>
                            )}
                          </div>
                        )}
                        {/* Dynamic global update message overlay filter row */}
                        {!isCurrentlyUploading && uploadProgress && expanded === m.id && (
                          <div className="mt-2 text-xs font-semibold text-green-600">{uploadProgress}</div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 border-t pt-3">
                        <button
                          onClick={() => generateReport(m)}
                          disabled={reportLoading === m.id}
                          className="flex items-center gap-1.5 rounded-lg bg-green-500/10 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-500/20 disabled:opacity-50 transition-colors"
                        >
                          {reportLoading === m.id
                            ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating…</>
                            : <><MessageCircle className="h-3.5 w-3.5" /> WhatsApp report</>}
                        </button>
                        <button
                          onClick={() => deleteMatch.mutate(m.id)}
                          disabled={deleteMatch.isPending && deleteMatch.variables === m.id}
                          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-red-600 hover:bg-red-500/10 transition-colors"
                        >
                          <X className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>

                      {reports[m.id] && (
                        <div className="mt-3 rounded-xl border border-green-500/20 bg-green-500/5 p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-xs font-semibold text-green-700">WhatsApp Report</p>
                            <button onClick={() => copyReport(m.id)} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted transition-colors">
                              {copied === m.id ? <><Check className="h-3 w-3 text-green-600" /> Copied!</> : <><Copy className="h-3 w-3" /> Copy</>}
                            </button>
                          </div>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">{reports[m.id]}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}