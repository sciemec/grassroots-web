export type UploadStatus = "uploading" | "retrying" | "failed";

export interface RetryOptions {
  maxAttempts?: number;
  /** Delay in ms before each retry attempt. Length determines max retries. */
  delays?: number[];
  onStatus?: (status: UploadStatus, attempt: number, total: number) => void;
}

/**
 * Wraps fetch() with automatic retries on network errors.
 * HTTP error responses (4xx/5xx) are returned immediately — only
 * thrown errors (network drop, timeout) trigger a retry.
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInit,
  { maxAttempts = 3, delays = [1000, 4000, 10000], onStatus }: RetryOptions = {},
): Promise<Response> {
  const total = maxAttempts;
  let lastError: Error = new Error("Upload failed");

  for (let attempt = 1; attempt <= total; attempt++) {
    try {
      onStatus?.("uploading", attempt, total);
      return await fetch(url, options);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Network error");
      if (attempt < total) {
        onStatus?.("retrying", attempt + 1, total);
        await sleep(delays[attempt - 1] ?? 4000);
      }
    }
  }

  onStatus?.("failed", total, total);
  throw lastError;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
