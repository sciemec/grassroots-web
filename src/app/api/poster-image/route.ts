// src/app/api/poster-image/route.ts
// Server-side proxy for GRS SPORT TIMES poster images stored in R2.
// Purpose: R2 buckets may not have browser-facing CORS configured, so we
// fetch the image server-side and re-serve it, allowing Share / Save to work.
//
// Security: only proxy https:// URLs; block localhost and RFC-1918 ranges.

import { NextRequest, NextResponse } from "next/server";

function isPrivateHost(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "::1") return true;
  if (hostname === "127.0.0.1") return true;
  // RFC-1918 / link-local prefixes
  if (/^10\./.test(hostname)) return true;
  if (/^192\.168\./.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true;
  if (/^169\.254\./.test(hostname)) return true;
  if (hostname.endsWith(".internal") || hostname.endsWith(".local")) return true;
  return false;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const url = req.nextUrl.searchParams.get("url");

  if (!url) {
    return new NextResponse("Missing url param", { status: 400 });
  }

  if (!url.startsWith("https://")) {
    return new NextResponse("Only https URLs are proxied", { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return new NextResponse("Invalid url", { status: 400 });
  }

  if (isPrivateHost(parsed.hostname)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  try {
    const upstream = await fetch(url, {
      signal: AbortSignal.timeout(12_000),
    });

    if (!upstream.ok) {
      return new NextResponse(`Upstream ${upstream.status}`, { status: 502 });
    }

    const buffer = await upstream.arrayBuffer();
    const contentType =
      upstream.headers.get("content-type") ?? "image/jpeg";

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        // Cache for 1 hour; allow stale for 24 hours while revalidating
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        // Triggers Save As dialog in browsers when used with <a download>
        "Content-Disposition": 'attachment; filename="grs-sport-times.jpg"',
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "fetch failed";
    return new NextResponse(`Proxy error: ${msg}`, { status: 502 });
  }
}
