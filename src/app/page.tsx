import type { Metadata } from "next";
import Link from "next/link";
import { Award, Zap, ChevronRight, Users, Brain, Video, QrCode, Shield, CheckCircle } from "lucide-react";
import { PublicNavbar } from "@/components/layout/public-navbar";
import {
  DynamicPlayerStories    as PlayerStories,
  DynamicPublicVideoGrid  as PublicVideoGrid,
  DynamicThutoChatVisitor as ThutoChatVisitor,
  DynamicCampaignStrip    as CampaignStrip,
  DynamicHomeBannerStrip  as HomeBannerStrip,
  DynamicHeroSeasonalCta  as HeroSeasonalCta,
  DynamicHeroFestiveStars as HeroFestiveStars,
  DynamicKitUpAthletes    as KitUpAthletes,
} from "@/components/home/LandingDynamic";

export const metadata: Metadata = {
  title: "Grassroots Sports — Zimbabwe's #1 Talent Discovery Platform",
  description:
    "AI-powered athletic scoring, personalised training plans, and a digital Talent Passport that gets African grassroots athletes discovered by scouts worldwide — with nothing but a smartphone.",
  openGraph: {
    title: "Grassroots Sports — Identify. Nurture. Market.",
    description:
      "AI sports coaching, video analysis, and a Talent Passport for every Zimbabwean athlete. Free to join.",
    url: "https://grassrootssports.live",
    siteName: "Grassroots Sports",
    images: [
      {
        url: "https://grassrootssports.live/og-image.png",
        width: 1200,
        height: 630,
        alt: "Grassroots Sports — Zimbabwe's AI Talent Platform",
      },
    ],
    locale: "en_ZW",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Grassroots Sports — Zimbabwe's #1 Talent Discovery Platform",
    description: "AI coaching, video analysis, and a digital Talent Passport for every African athlete.",
    images: ["https://grassrootssports.live/og-image.png"],
  },
};

export default function GrassrootsSportsLanding() {
  return (
    <div className="min-h-screen bg-[#f4f2ee] text-[#1c3d22] selection:bg-[#f0b429]/30 antialiased font-sans">

      {/* Navigation */}
      <PublicNavbar />

      {/* Spacer so content doesn't hide under fixed navbar */}
      <div className="h-16" />

      {/* Player Moments — 24-hour stories strip */}
      <PlayerStories />

      {/* Banner strip: festive during season, live activity wire otherwise */}
      <HomeBannerStrip />

      {/* ── HERO ─────────────────────────────────────────────────── */}
      <header className="relative overflow-hidden py-16 lg:py-20 px-6 text-center bg-gradient-to-br from-[#e2f0d9] via-[#f0f9e8] to-[#f4f2ee]">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Badge */}
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 border text-xs font-black uppercase tracking-wider mb-2"
            style={{
              borderColor: "rgba(240,180,41,0.4)",
              color: "#f0b429",
              background: "rgba(240,180,41,0.08)",
            }}
          >
            <Zap size={13} />
            Zimbabwe&apos;s #1 Talent Discovery Platform
          </div>

          {/* Headline */}
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-none text-gray-900">
            Identify. Nurture.{" "}
            <span style={{ color: "#f0b429", borderBottom: "4px solid #f0b429" }}>Market.</span>
          </h1>

          {/* Sub-headline */}
          <p className="text-sm sm:text-base font-semibold text-zinc-600 max-w-2xl mx-auto leading-relaxed">
            AI-powered athletic scoring, personalised training curricula, and a
            digital Talent Passport built to get African grassroots athletes
            discovered by scouts &mdash; with nothing but a smartphone.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider transition-colors hover:brightness-110"
              style={{ background: "#f0b429", color: "#1c3d22" }}
            >
              Get Started <ChevronRight size={14} />
            </Link>
            <Link
              href="/players"
              className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider border border-gray-300 bg-white text-gray-700 transition-colors hover:bg-gray-50"
            >
              Discover Talent <Users size={14} />
            </Link>
            <a
              href="https://wa.me/263713825479?text=GET%20SPONSORED"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider transition-colors hover:brightness-110"
              style={{ background: "#25D366", color: "#fff" }}
            >
              <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
              Get Sponsored
            </a>
            <HeroSeasonalCta />
          </div>
        </div>
        {/* Gold star decorations — visible during festive season only */}
        <HeroFestiveStars />
      </header>

      {/* Featured Kit Up athletes — visible during festive season, hidden if 0 cases */}
      <KitUpAthletes />

      {/* Public athlete video grid */}
      <div id="features">
        <PublicVideoGrid />
      </div>

      {/* Campaign strip — live athlete crowdfunding preview */}
      <CampaignStrip />

      {/* ── HOW IT WORKS ─────────────────────────────────────────── */}
      <section className="py-16 px-6 bg-white border-y border-gray-100">
        <div className="max-w-4xl mx-auto text-center mb-10">
          <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: "#f0b429" }}>
            Simple as 1 – 2 – 3
          </p>
          <h2 className="text-2xl sm:text-3xl font-black text-gray-900">How it works</h2>
        </div>
        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            {
              step: "01",
              title: "Register free",
              body: "Sign up in two minutes with just your phone. Choose your sport, position, and province. No credit card.",
            },
            {
              step: "02",
              title: "Log training & matches",
              body: "Record sessions, upload skill clips, and run GRS fitness tests. THUTO AI scores your performance after every session.",
            },
            {
              step: "03",
              title: "Get discovered",
              body: "Your AI-generated Talent Passport is public. Scouts and coaches find you by sport, province, and position — anywhere in the world.",
            },
          ].map(({ step, title, body }) => (
            <div key={step} className="flex flex-col items-center text-center gap-3">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-black"
                style={{ background: "#1c3d22", color: "#f0b429" }}
              >
                {step}
              </div>
              <h3 className="font-black text-gray-900 text-base">{title}</h3>
              <p className="text-sm text-gray-500 leading-relaxed max-w-xs">{body}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link
            href="/register"
            className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-wider transition-colors hover:brightness-110"
            style={{ background: "#1c3d22", color: "#f0b429" }}
          >
            Create your free profile <ChevronRight size={14} />
          </Link>
        </div>
      </section>

      {/* ── KEY FEATURES ─────────────────────────────────────────── */}
      <section className="py-16 px-6" style={{ background: "#f4f2ee" }}>
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: "#f0b429" }}>
              Built for Zimbabwe
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
              Everything a grassroots athlete needs
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                Icon: Brain,
                title: "THUTO AI Coach",
                body: "Your personal AI sports coach — answers training questions, builds weekly plans, and analyses your stats in plain language.",
              },
              {
                Icon: QrCode,
                title: "Talent Passport",
                body: "A shareable, QR-linked profile with your stats, fitness scores, and highlight clips. Hand it to any scout — no paper CV needed.",
              },
              {
                Icon: Video,
                title: "Video Analysis",
                body: "Upload a drill or match clip. AI breaks down your technique and gives drill recommendations in seconds.",
              },
              {
                Icon: Shield,
                title: "Verified Performance",
                body: "Coach-verified EUROFIT tests and GRS fitness scores. Scouts know your numbers are real, not self-reported.",
              },
              {
                Icon: Users,
                title: "Multi-sport",
                body: "Football, rugby, athletics, netball, basketball, cricket and more. One platform, all sports — with sport-specific stats for each.",
              },
              {
                Icon: Zap,
                title: "Works on 2G",
                body: "Designed for Zimbabwe's network conditions. Fast, lightweight, and fully functional on low-bandwidth mobile data.",
              },
            ].map(({ Icon, title, body }) => (
              <div
                key={title}
                className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-sm transition-shadow"
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center mb-3"
                  style={{ background: "#e8f5e9" }}
                >
                  <Icon size={20} style={{ color: "#1c3d22" }} />
                </div>
                <h3 className="font-bold text-gray-900 mb-1">{title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ──────────────────────────────────────────────── */}
      <section id="pricing" className="py-16 px-6 bg-white border-t border-gray-100">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: "#f0b429" }}>
              Affordable for every Zimbabwean
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">Simple pricing</h2>
            <p className="text-sm text-gray-500 mt-2">Start free. Upgrade when you&apos;re ready.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[
              {
                name: "Free",
                price: "$0",
                period: "forever",
                color: "#1c3d22",
                features: ["Player profile & Talent Passport", "Training log", "THUTO AI chat", "1 sport", "Public discovery listing"],
                cta: "Get started free",
                href: "/register",
                highlight: false,
              },
              {
                name: "School",
                price: "$10",
                period: "per month",
                color: "#f0b429",
                features: ["Everything in Free", "Up to 3 sports", "20 video uploads/month", "Team roster management", "Coach dashboard"],
                cta: "Start free trial",
                href: "/register",
                highlight: true,
              },
              {
                name: "Pro-Local",
                price: "$25",
                period: "per month",
                color: "#1c3d22",
                features: ["Everything in School", "All 10 sports", "Unlimited video", "Live match dashboard", "Scout recruitment tools"],
                cta: "Start free trial",
                href: "/register",
                highlight: false,
              },
            ].map(({ name, price, period, color, features, cta, href, highlight }) => (
              <div
                key={name}
                className={`rounded-2xl border p-6 flex flex-col ${highlight ? "shadow-lg" : ""}`}
                style={{
                  borderColor: highlight ? "#f0b429" : "#e5e7eb",
                  background:  highlight ? "#fffbeb" : "white",
                }}
              >
                {highlight && (
                  <span
                    className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full self-start mb-3"
                    style={{ background: "#f0b429", color: "#1c3d22" }}
                  >
                    Most popular
                  </span>
                )}
                <p className="font-black text-gray-900 text-base">{name}</p>
                <div className="mt-2 mb-4">
                  <span className="text-3xl font-black" style={{ color }}>{price}</span>
                  <span className="text-xs text-gray-400 ml-1">/{period}</span>
                </div>
                <ul className="space-y-2 mb-6 flex-1">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                      <CheckCircle size={14} className="mt-0.5 shrink-0" style={{ color }} />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={href}
                  className="block text-center rounded-xl py-2.5 text-sm font-bold transition-colors hover:brightness-110"
                  style={
                    highlight
                      ? { background: "#f0b429", color: "#1c3d22" }
                      : { background: "#1c3d22", color: "#f0b429" }
                  }
                >
                  {cta}
                </Link>
              </div>
            ))}
          </div>
          <p className="text-center text-xs text-gray-400 mt-6">
            Prices in USD · EcoCash &amp; Stripe accepted · Cancel any time
          </p>
        </div>
      </section>

      {/* WhatsApp CTA */}
      {process.env.NEXT_PUBLIC_WHATSAPP_NUMBER && (
        <section className="py-10 px-4 text-center" style={{ background: "#1c3d22" }}>
          <p className="text-white text-sm font-bold mb-1">Already have a smartphone?</p>
          <p className="text-green-200 text-xs mb-4">Chat with THUTO — your AI coach — directly on WhatsApp.</p>
          <a
            href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER}?text=${encodeURIComponent("START")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-[#25D366] text-white font-bold text-sm px-6 py-3 rounded-xl"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            Start chatting with THUTO
          </a>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-8 px-4">
        <div className="max-w-4xl mx-auto flex flex-col items-center gap-3">
          <Award size={32} style={{ color: "#1c3d22" }} />
          <p className="text-[10px] font-black text-gray-800 uppercase tracking-widest text-center">
            Grassroots Sports Development Network &copy; 2026 &middot; Identify, Nurture, and Market Talent
          </p>
          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider text-center">
            Zimbabwe&apos;s First AI-Powered Multi-Sport Talent Discovery Platform
          </p>
          <div className="flex items-center gap-4 mt-1">
            <Link href="/privacy" className="text-[10px] text-gray-400 hover:text-gray-600 transition-colors">Privacy Policy</Link>
            <Link href="/terms"   className="text-[10px] text-gray-400 hover:text-gray-600 transition-colors">Terms of Service</Link>
            <a href="mailto:sciemeq@gmail.com" className="text-[10px] text-gray-400 hover:text-gray-600 transition-colors">Contact</a>
          </div>
        </div>
      </footer>

      <ThutoChatVisitor />
    </div>
  );
}
