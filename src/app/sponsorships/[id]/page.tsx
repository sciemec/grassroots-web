import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SponsorshipDetailClient from "./SponsorshipDetailClient";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchCase(id: string) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
  const url = UUID_RE.test(id)
    ? `${base}/sponsorships/${id}`
    : `${base}/sponsorships/by-code/${id}`;
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) return null;
  const json = await res.json();
  return json.data ?? json;
}

const APP_URL = "https://grassrootssports.live";
const FALLBACK_OG = `${APP_URL}/og-image.png`;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const { id } = await params;
    const c = await fetchCase(id);
    if (!c) throw new Error("Not found");

    const sport = c.sport ? `${c.sport.charAt(0).toUpperCase() + c.sport.slice(1)} · ` : "";
    const description = c.story_short ?? `${sport}Athlete sponsorship case on GrassRoots Sports.`;
    const canonicalUrl = `${APP_URL}/sponsorships/${c.public_code ?? id}`;
    const coverUrl = c.is_minor === false ? c.cover_image_url : null;
    const ogImages = coverUrl
      ? [{ url: coverUrl, width: 1200, height: 630, alt: c.title }]
      : [{ url: FALLBACK_OG, width: 1200, height: 630, alt: "GrassRoots Sports" }];

    return {
      title: `${c.title} | GRS Sponsorships`,
      description,
      alternates: { canonical: canonicalUrl },
      openGraph: {
        type: "website",
        url: canonicalUrl,
        siteName: "GrassRoots Sports",
        locale: "en_ZW",
        title: c.title,
        description,
        images: ogImages,
      },
      twitter: {
        card: "summary_large_image",
        site: "@grassrootsports",
        title: c.title,
        description,
        images: coverUrl ? [coverUrl] : [FALLBACK_OG],
      },
    };
  } catch {
    return { title: "Sponsorship Case | GRS" };
  }
}

export default async function SponsorshipDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const sp = searchParams ? await searchParams : undefined;

  const preview   = sp?.preview   === "1";
  const submitted = sp?.submitted === "1";

  // Redirect legacy UUID links to canonical public_code URLs.
  // redirect() throws a NEXT_REDIRECT error internally — it must NOT be inside
  // a try/catch or the redirect is silently swallowed.
  // Skip redirect in preview mode (UUID is needed so the client hits /detail with auth).
  if (!preview && UUID_RE.test(id)) {
    const c = await fetchCase(id).catch(() => null);
    if (c?.public_code) {
      const qs = new URLSearchParams();
      if (submitted) qs.set("submitted", "1");
      const qsStr = qs.toString() ? `?${qs.toString()}` : "";
      redirect(`/sponsorships/${c.public_code}${qsStr}`);
    }
  }

  return <SponsorshipDetailClient id={id} submitted={submitted} previewMode={preview} />;
}
