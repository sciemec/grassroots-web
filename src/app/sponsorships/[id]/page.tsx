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

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const { id } = await params;
    const c = await fetchCase(id);
    if (!c) throw new Error("Not found");

    const sport = c.sport ? `${c.sport.charAt(0).toUpperCase() + c.sport.slice(1)} · ` : "";
    const baseDescription = c.story_short ?? `${sport}Athlete sponsorship case on GrassRoots Sports.`;
    const sealSuffix = c.seal_code
      ? ` Verify at: ${APP_URL}/verify-case/${c.seal_code}`
      : "";
    const description = baseDescription + sealSuffix;
    const canonicalUrl = `${APP_URL}/sponsorships/${c.public_code ?? id}`;

    // openGraph.images is intentionally omitted — opengraph-image.tsx generates
    // the OG image with a verification footer. Next.js merges both; the file-based
    // image takes precedence. If opengraph-image is not present, Next.js falls back
    // to any images set here, so keep this empty.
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
      },
      twitter: {
        card: "summary_large_image",
        site: "@grassrootsports",
        title: c.title,
        description,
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
