// src/lib/upload-player-photo.ts
// Shared photo upload logic for coach player registration pages.
// Used by: src/app/coach/registered-players/page.tsx
//          src/app/coach/squad/[id]/page.tsx
//
// Flow: compress/type-check → presign (Fix A) → PUT to R2 (60 s timeout, Fix A)
//       → proxy fallback on any failure (Fix F, CORS-safe).
// Logging: each stage logs failures with [photo-upload] prefix.
//          Signed URLs and tokens are never logged.
// Fix D: callers use photoUploadDecision() to decide what to do with the result.

import { compressForPlayerPhoto } from './compress-image';
import { photoUploadDecision, type PhotoUploadResult } from './photo-upload-helpers';

export type { PhotoUploadResult };
export { photoUploadDecision };

const TIMEOUT_MS = 60_000;

/**
 * Upload a player photo file.
 *
 * @param file        - raw File from the browser file picker
 * @param token       - Sanctum token from auth-store (may be null for guests)
 * @param setUploading - React state setter; called with true at start, false when done
 * @returns PhotoUploadResult — { ok: true, publicUrl } or { ok: false, reason }
 */
export async function uploadPlayerPhoto(
  file: File,
  token: string | null,
  setUploading: (v: boolean) => void,
): Promise<PhotoUploadResult> {
  setUploading(true);
  try {
    // — B: Compress and derive content-type ——————————————————————————————————
    const compressed = await compressForPlayerPhoto(file);
    if (!compressed) {
      console.error('[photo-upload] compress', 'unsupported-type', file.type || '(empty)');
      return { ok: false, reason: 'unsupported-type' };
    }
    const { blob, contentType, ext } = compressed;
    const fileName                       = `photo-${Date.now()}.${ext}`;
    const authHeader: Record<string, string> = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    // — A: Presign ——————————————————————————————————————————————————————————
    // Send { fileName, contentType } — both must match the actual blob bytes.
    let uploadUrl = '';
    let publicUrl = '';
    {
      const ctl   = new AbortController();
      const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        const res = await fetch('/api/upload/presigned', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json', ...authHeader },
          body:    JSON.stringify({ fileName, contentType }),
          signal:  ctl.signal,
        });
        clearTimeout(timer);
        if (!res.ok) {
          console.error('[photo-upload] presign', res.status);
        } else {
          const data = await res.json() as { uploadUrl: string; publicUrl: string };
          uploadUrl = data.uploadUrl;
          publicUrl = data.publicUrl;
        }
      } catch (err) {
        clearTimeout(timer);
        console.error('[photo-upload] presign', 'network-error',
          err instanceof Error ? err.message : String(err));
      }
    }

    // — A: Direct PUT to R2 ————————————————————————————————————————————————
    // content-type header must equal the signed contentType — both come from
    // compressForPlayerPhoto, so they are always identical.
    if (uploadUrl) {
      const ctl   = new AbortController();
      const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(uploadUrl, {
          method:  'PUT',
          headers: { 'Content-Type': contentType },
          body:    blob,
          signal:  ctl.signal,
        });
        clearTimeout(timer);
        if (res.ok) return { ok: true, publicUrl };
        console.error('[photo-upload] PUT', res.status);
      } catch (err) {
        clearTimeout(timer);
        console.error('[photo-upload] PUT', 'network-error',
          err instanceof Error ? err.message : String(err));
      }
    }

    // — F: Proxy fallback (server-side R2 write, no CORS) ————————————————
    {
      const ctl   = new AbortController();
      const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        const form = new FormData();
        form.append('file', new File([blob], fileName, { type: contentType }));
        const res = await fetch('/api/upload/photo', {
          method:  'POST',
          headers: { ...authHeader },
          body:    form,
          signal:  ctl.signal,
        });
        clearTimeout(timer);
        if (!res.ok) {
          console.error('[photo-upload] proxy', res.status);
          return { ok: false, reason: 'upload-failed' };
        }
        const data = await res.json() as { publicUrl: string };
        return { ok: true, publicUrl: data.publicUrl };
      } catch (err) {
        clearTimeout(timer);
        console.error('[photo-upload] proxy', 'network-error',
          err instanceof Error ? err.message : String(err));
        return { ok: false, reason: 'upload-failed' };
      }
    }
  } finally {
    setUploading(false);
  }
}
