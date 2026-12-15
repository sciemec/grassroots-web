// src/app/api/upload/photo/route.ts
// CORS-safe photo proxy: accepts multipart/form-data, writes to R2 server-side.
// Used as fallback when a direct presigned PUT fails (e.g. iOS PWA null-Origin CORS block).
//
// Auth: validates the Sanctum Bearer token against GET /me on the Laravel backend
//       before reading the multipart body.
//       401 — no token, or backend rejects it.
//       503 — backend unreachable or timed out (client falls back to Fix D).
//       The token value is never logged.
//
// Security: file type is verified by magic bytes, not by file.type, so a renamed HEIC
//           labelled as image/jpeg is rejected at this layer.
//
// Rate limiting: no rate-limit helper exists in this repo. Add one here when available.
//
// Unit tests for 401/503: validateToken() makes a real HTTP call to the backend,
//   so it cannot be tested with the pure-Node assert suite. Manual test commands:
//     # 401 — missing token:
//     curl -sD - -X POST https://grassrootssports.live/api/upload/photo
//     # 401 — invalid token:
//     curl -sD - -X POST https://grassrootssports.live/api/upload/photo \
//       -H "Authorization: Bearer invalid_token_here"
//     # 503 — set NEXT_PUBLIC_API_URL=http://127.0.0.1:19999 (nothing listening) locally,
//     #        then POST — should return 503 within 5 s.
//
// POST /api/upload/photo
// Headers: Authorization: Bearer <sanctum-token>
// Body: multipart/form-data, field "file" (image/jpeg | image/png | image/webp, max 3 MB)
// Returns: { publicUrl: string }

import { NextRequest, NextResponse }                     from 'next/server';
import { putBinaryObject, getPublicUrl, isR2Configured } from '@/lib/r2';
import { detectImageType }                               from '@/lib/photo-upload-helpers';

const MAX_BYTES = 3 * 1024 * 1024;
const API_URL   = process.env.NEXT_PUBLIC_API_URL ?? 'https://bhora-ai.onrender.com/api/v1';

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png':  'png',
  'image/webp': 'webp',
};

/**
 * Validate a Sanctum Bearer token against GET /me.
 * Returns 'ok', '401', or '503'. The token value is never logged.
 */
async function validateToken(token: string): Promise<'ok' | '401' | '503'> {
  const ctl   = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5_000);
  try {
    const res = await fetch(`${API_URL}/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal:  ctl.signal,
    });
    clearTimeout(timer);
    if (res.ok)                                         return 'ok';
    if (res.status === 401 || res.status === 403)       return '401';
    return '503'; // unexpected 5xx from backend
  } catch {
    clearTimeout(timer);
    return '503'; // network error or AbortError (timeout)
  }
}

export async function POST(req: NextRequest) {
  // — Auth: validate Bearer token before reading the body ——————————————————
  const authHeader = req.headers.get('authorization') ?? '';
  const token      = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const tokenResult = await validateToken(token);
  if (tokenResult === '401')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (tokenResult === '503')
    return NextResponse.json({ error: 'Auth service unavailable' }, { status: 503 });

  // — Storage configured? ————————————————————————————————————————————————
  if (!isR2Configured())
    return NextResponse.json({ error: 'Storage not configured' }, { status: 503 });

  // — Parse multipart body ————————————————————————————————————————————————
  let formData: FormData;
  try   { formData = await req.formData(); }
  catch { return NextResponse.json({ error: 'Invalid multipart body' }, { status: 400 }); }

  const entry = formData.get('file');
  if (!(entry instanceof File))
    return NextResponse.json({ error: 'Field "file" is required' }, { status: 400 });

  if (entry.size > MAX_BYTES)
    return NextResponse.json({ error: 'File exceeds 3 MB limit' }, { status: 413 });

  // Read file bytes once — used for both magic-byte check and storage
  let buffer: ArrayBuffer;
  try   { buffer = await entry.arrayBuffer(); }
  catch { return NextResponse.json({ error: 'Could not read file' }, { status: 400 }); }

  // — Magic-byte validation: never trust file.type ——————————————————————————
  const detectedType = detectImageType(new Uint8Array(buffer));
  if (!detectedType)
    return NextResponse.json(
      { error: 'File is not a supported image (jpeg, png, webp)' },
      { status: 415 },
    );

  const date   = new Date().toISOString().split('T')[0];
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ext    = EXT_MAP[detectedType];
  const key    = `player-photos/${date}/${unique}.${ext}`;

  // Store with the detected type — no byte-label mismatch possible
  const ok = await putBinaryObject(key, buffer, detectedType);
  if (!ok) return NextResponse.json({ error: 'Storage write failed' }, { status: 502 });

  return NextResponse.json({ publicUrl: getPublicUrl(key) });
}
