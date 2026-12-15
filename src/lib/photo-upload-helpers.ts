// src/lib/photo-upload-helpers.ts
// Pure, DOM-free utilities shared by player photo upload on both coach pages.
// Safe to import in browser, Next.js server, and Node test environments.

/** MIME types that may be stored verbatim or produced by canvas compression. */
export const SAFE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg', // non-standard alias sent by some older Android browsers
  'image/png',
  'image/webp',
]);

/**
 * Returns true when mimeType is a type we are willing to sign or store.
 * Rejects HEIC, HEIF, BMP, GIF, empty string, and anything else.
 */
export function isSafeImageType(mimeType: string): boolean {
  return SAFE_IMAGE_TYPES.has(mimeType);
}

/**
 * Identify image format from the first 12 bytes of the file buffer.
 * Returns null for HEIC / unknown / too-short buffers.
 * Used by the proxy route instead of trusting file.type.
 */
export function detectImageType(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47)
    return 'image/png';
  // WebP: "RIFF" at bytes 0-3, "WEBP" at bytes 8-11
  const isRiff =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  const isWebp =
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (isRiff && isWebp) return 'image/webp';
  return null;
}

export type PhotoUploadResult =
  | { ok: true;  publicUrl: string }
  | { ok: false; reason: 'unsupported-type' | 'upload-failed' };

/**
 * Fix D: decide what to do after a photo upload attempt.
 * Never blocks the containing form — always sets proceed=true.
 * Sets showWarning=true when the user selected a photo but the upload failed or was skipped.
 */
export function photoUploadDecision(
  photoWasSelected: boolean,
  result: PhotoUploadResult | null,
): { photoUrl: string | undefined; showWarning: boolean } {
  if (!photoWasSelected || result === null)
    return { photoUrl: undefined, showWarning: false };
  if (result.ok)
    return { photoUrl: result.publicUrl, showWarning: false };
  return { photoUrl: undefined, showWarning: true };
}
