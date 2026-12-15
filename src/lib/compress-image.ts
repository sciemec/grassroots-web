/**
 * Compress an image file in the browser before upload.
 *
 * - Resizes to at most maxPx on the longest side
 * - Encodes as WebP at the given quality (falls back to JPEG)
 * - Uses createImageBitmap with imageOrientation:'from-image' so phone photos
 *   are rotated correctly and EXIF (including GPS) is stripped from output
 * - PDFs and non-image files are returned unchanged
 */
export async function compressImage(
  file: File,
  maxPx = 1600,
  quality = 0.8,
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "application/pdf") {
    return file;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    } as ImageBitmapOptions);
  } catch {
    // createImageBitmap not supported — return original
    return file;
  }

  const { width: origW, height: origH } = bitmap;
  const scale = Math.min(1, maxPx / Math.max(origW, origH));
  const w = Math.round(origW * scale);
  const h = Math.round(origH * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  // Try WebP first
  const webpBlob = await toBlob(canvas, "image/webp", quality);
  if (webpBlob && webpBlob.type === "image/webp") {
    const ext = file.name.replace(/\.[^.]+$/, ".webp");
    return new File([webpBlob], ext, { type: "image/webp" });
  }

  // Fall back to JPEG
  const jpegBlob = await toBlob(canvas, "image/jpeg", quality);
  if (!jpegBlob) return file;
  const ext = file.name.replace(/\.[^.]+$/, ".jpg");
  return new File([jpegBlob], ext, { type: "image/jpeg" });
}

function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// ─── Player-photo specific export ────────────────────────────────────────────
// Used by upload-player-photo.ts. Returns a typed result with consistent
// contentType + ext, or null for HEIC / empty-type / unrecognised formats.
// Caller must apply Fix D (register without photo) when null is returned.

export type CompressResult = {
  blob:        Blob;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext:         'jpg' | 'png' | 'webp';
};

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

async function tryCompress(file: File, quality: number): Promise<CompressResult | null> {
  const out = await compressImage(file, 1280, quality);
  const t = out.type;
  if (t === 'image/jpeg' || t === 'image/jpg') return { blob: out, contentType: 'image/jpeg', ext: 'jpg' };
  if (t === 'image/webp')                       return { blob: out, contentType: 'image/webp', ext: 'webp' };
  if (t === 'image/png')                        return { blob: out, contentType: 'image/png',  ext: 'png' };
  return null; // HEIC, empty, or other unsupported type
}

/**
 * Compress a player photo and return a typed CompressResult, or null if the
 * image format is not supported (HEIC on Android, empty MIME type, etc.).
 *
 * Content-Type guarantee: the returned contentType is the actual MIME type of
 * the blob bytes — safe to use as the presign body contentType AND the PUT
 * Content-Type header without mismatch.
 */
export async function compressForPlayerPhoto(file: File): Promise<CompressResult | null> {
  const result = await tryCompress(file, 0.82);
  if (!result) return null;
  if (result.blob.size <= PHOTO_MAX_BYTES) return result;

  // Oversized after first pass — retry at lower quality (JPEG/WebP only)
  if (result.contentType === 'image/jpeg' || result.contentType === 'image/webp') {
    const second = await tryCompress(file, 0.60);
    if (second) return second;
  }
  return result; // return first pass if second fails (proxy enforces 3 MB hard limit)
}
