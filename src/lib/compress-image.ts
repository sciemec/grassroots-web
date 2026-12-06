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
