"use client";

// src/components/home/KitUpAthletes.tsx
// Homepage section showing up to 6 featured Kit Up athletes during the festive season.
// Returns null if season is inactive or no featured cases exist.
//
// NOTE: GET /sponsorships does not support a featured_kitup query param — the backend
// returns all live cases and we filter client-side by is_featured_kitup, same pattern
// as KitUpClient.tsx.

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSeasonal } from "@/hooks/useSeasonal";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

const CATEGORY_LABELS: Record<string, string> = {
  kit: "Kit",
  training: "Training",
  travel: "Travel",
  scholarship: "Scholarship",
  trial_fee: "Trial Fee",
  other: "Other",
};

interface FeaturedCase {
  id: string;
  public_code?: string;
  title: string;
  sport: string;
  category: string;
  story_short: string | null;
  cover_image_url: string | null;
  province: string | null;
}

export default function KitUpAthletes() {
  const { isActive } = useSeasonal();
  const [cases, setCases] = useState<FeaturedCase[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!isActive) return;
    fetch(`${BASE}/sponsorships?status=live&featured_kitup=1&per_page=6`)
      .then((r) => r.json())
      .then((j) => {
        const _r = j?.data?.data ?? j?.data;
        setCases(Array.isArray(_r) ? _r : []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [isActive]);

  if (!isActive || !loaded || cases.length === 0) return null;

  return (
    <section className="py-12 px-6" style={{ background: "#f4f2ee" }}>
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-xs font-black uppercase tracking-widest mb-1" style={{ color: "#c8962a" }}>
              Kit Up for 2027
            </p>
            <h2 className="text-xl font-black text-gray-900">Athletes seeking support</h2>
          </div>
          <Link
            href="/kitup"
            className="text-xs font-bold text-[#1a5c2a] hover:underline hidden sm:block"
          >
            See all →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cases.map((c) => (
            <Link
              key={c.id}
              href={`/sponsorships/${c.public_code ?? c.id}`}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden hover:shadow-md hover:border-[#c8962a]/40 transition-all group"
            >
              <div className="relative h-32 bg-gradient-to-br from-[#1a5c2a]/10 to-[#c8962a]/10">
                {c.cover_image_url ? (
                  <Image
                    src={c.cover_image_url}
                    alt={c.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-3xl">
                    ⚽
                  </div>
                )}
                <div className="absolute top-2 left-2 bg-[#c8962a] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  Featured
                </div>
              </div>
              <div className="px-3.5 py-3">
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#c8962a]">
                    {CATEGORY_LABELS[c.category] ?? c.category}
                  </span>
                  {c.province && (
                    <>
                      <span className="text-gray-200">·</span>
                      <span className="text-[10px] text-gray-400">{c.province}</span>
                    </>
                  )}
                </div>
                <h3 className="text-sm font-bold text-gray-900 leading-snug line-clamp-2">
                  {c.title}
                </h3>
                {c.story_short && (
                  <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{c.story_short}</p>
                )}
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-5 text-center sm:hidden">
          <Link href="/kitup" className="text-sm font-bold text-[#1a5c2a] hover:underline">
            See all Kit Up athletes →
          </Link>
        </div>
      </div>
    </section>
  );
}
