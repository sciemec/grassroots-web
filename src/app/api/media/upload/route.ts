// src/app/api/media/upload/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// Unified Media Upload — Phase 1
//
// Step 1: POST here with file metadata → returns { uploadUrl, publicUrl, key }
// Step 2: Browser XHR PUTs file directly to R2 using uploadUrl
// Step 3: Browser calls POST /api/media/confirm with the key + Laravel metadata
//         → Next.js forwards to Laravel POST /media to register the DB record
//
// Why two steps?
//   Large video bytes never hit Next.js or Laravel.
//   Only the metadata flows through our servers.
// ─────────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from 'next/server';
import { generatePresignedPutUrl, getPublicUrl } from '@/lib/r2';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

async function validateToken(token: string): Promise<'ok' | '401' | '503'> {
  const ctl   = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5_000);
  try {
    const res = await fetch(`${API_URL}/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal:  ctl.signal,
    });
    clearTimeout(timer);
    if (res.ok)                                   return 'ok';
    if (res.status === 401 || res.status === 403) return '401';
    return '503';
  } catch {
    clearTimeout(timer);
    return '503';
  }
}

export async function POST(req: NextRequest) {
  // ── Auth: validate Bearer token before reading the body ──────────────────
  const authHeader = req.headers.get('authorization') ?? '';
  const token      = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const tokenResult = await validateToken(token);
  if (tokenResult === '401')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (tokenResult === '503')
    return NextResponse.json({ error: 'Auth service unavailable' }, { status: 503 });

  let body: {
    fileName:    string;
    contentType?: string;
    context:     string;   // showcase | vault | fan_hub | drill_analysis | arena_post | match_eye | training
    userId?:     string;   // included so the R2 key is namespaced per user
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.fileName) {
    return NextResponse.json({ error: 'fileName is required' }, { status: 400 });
  }
  if (!body.context) {
    return NextResponse.json({ error: 'context is required' }, { status: 400 });
  }

  const VALID_CONTEXTS = [
    'showcase', 'vault', 'fan_hub', 'drill_analysis',
    'arena_post', 'match_eye', 'training', 'whatsapp',
  ];
  if (!VALID_CONTEXTS.includes(body.context)) {
    return NextResponse.json({ error: `Invalid context: ${body.context}` }, { status: 400 });
  }

  // R2 not configured — degrade gracefully
  if (
    (!process.env.CLOUDFLARE_ACCOUNT_ID && !process.env.R2_ACCOUNT_ID) ||
    !process.env.R2_ACCESS_KEY_ID ||
    !process.env.R2_SECRET_ACCESS_KEY
  ) {
    return NextResponse.json({ uploadUrl: '', publicUrl: '', key: '' });
  }

  try {
    const contentType = body.contentType ?? 'video/mp4';
    const ext         = body.fileName.split('.').pop() ?? 'mp4';
    const unique      = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const userSegment = body.userId ? `${body.userId}/` : '';

    // Unified R2 path: media/{user_id}/{context}/{unique}.ext
    const key = `media/${userSegment}${body.context}/${unique}.${ext}`;

    const uploadUrl = await generatePresignedPutUrl({
      key,
      contentType,
      expiresInSec: 900, // 15 minutes
    });

    const publicUrl = getPublicUrl(key);

    return NextResponse.json({ uploadUrl, publicUrl, key });

  } catch (err) {
    console.error('[media/upload] presign error:', err);
    return NextResponse.json({ error: 'Failed to generate upload URL' }, { status: 500 });
  }
}
