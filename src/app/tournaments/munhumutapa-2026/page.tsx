import Link from "next/link";
import { Trophy, Calendar, ChevronRight } from "lucide-react";

// Hidden, not removed: fixtures are saved only in the admin's browser, so visitors
// see an empty page. Set to true to show the link again.
const SHOW_FIXTURES: boolean = false;

export default function MunhumutapaPage() {
  return (
    <div className="min-h-screen bg-[#0a1f0e]">

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-gradient-to-b from-[#0D4A1F] to-[#0a1f0e] px-5 pb-10 pt-12">

        {/* Co-branding */}
        <div className="relative mb-6 flex items-center justify-between">
          <div className="rounded-xl border border-[#f0b429]/30 bg-[#f0b429]/10 px-3 py-1.5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#f0b429]">Zimbabwe · Open National</p>
          </div>
          <div className="rounded-xl border border-[#f0b429]/20 bg-white/5 px-3 py-1.5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/70">Grassroots Sports</p>
          </div>
        </div>

        {/* Trophy + title */}
        <div className="relative text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#f0b429]/10 ring-2 ring-[#f0b429]/40">
            <Trophy className="h-10 w-10 text-[#f0b429]" />
          </div>
          <h1 className="text-2xl font-black uppercase tracking-wide text-white">
            Munhumutapa<br />Challenge Cup 2026
          </h1>
          <p className="mt-2 text-sm font-semibold text-[#f0b429]">Open to Clubs &amp; Schools Across Zimbabwe</p>

          {/* Category pills */}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {["U14 Boys", "U16 Boys", "U14 Girls", "U16 Girls"].map(c => (
              <span key={c} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">{c}</span>
            ))}
          </div>
        </div>

      </div>

      <div className="px-5 pb-16 space-y-6 pt-6">

        {/* ── Fixtures & Standings ─────────────────────────────────────────── */}
        {SHOW_FIXTURES && (
          <Link
            href="/tournaments/munhumutapa-2026/fixtures"
            className="group flex items-center justify-between rounded-2xl border border-[#f0b429]/30 bg-[#f0b429]/5 p-5 hover:bg-[#f0b429]/10 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0b429]/20">
                <Calendar className="h-5 w-5 text-[#f0b429]" />
              </div>
              <div>
                <p className="font-bold text-white">Fixtures &amp; Standings</p>
                <p className="text-xs text-white/50">Live schedule, results and group tables</p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#f0b429] group-hover:translate-x-1 transition-transform" />
          </Link>
        )}

        {/* ── Admin link ───────────────────────────────────────────────────── */}
        <div className="text-center">
          <Link href="/admin/tournaments/munhumutapa-2026" className="text-xs text-white/20 hover:text-white/40">
            Admin View →
          </Link>
        </div>

      </div>
    </div>
  );
}
