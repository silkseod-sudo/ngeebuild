export interface RetryStatusInfo {
  active: boolean;
  attempt: number;
  maxRetries: number;
  delayMs: number;
  remainingSeconds: number;
  reason: string;
  target: string;
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  target?: string;
  onRetry?: (info: RetryStatusInfo) => void;
  onCountdown?: (info: RetryStatusInfo) => void;
  onResolved?: () => void;
}

const RETRYABLE_HTTP_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);

const RETRYABLE_MESSAGE_REGEX =
  /\b(timeout|timed\s*out|econnreset|etimedout|econnrefused|enotfound|network|failed\s+to\s+fetch|fetch\s+failed|load\s+failed|rate\s*limit|too\s+many\s+requests|429|500|502|503|504|overloaded|temporarily\s+unavailable|service\s+unavailable|bad\s+gateway|gateway\s+timeout|provider\s+error|stream\s+error|upstream|koneksi\s+terputus|terganggu|kapasitas\s+penuh|quota\s+exceeded\s+for\s+minute)\b/i;

export class RetryableHttpError extends Error {
  status: number;
  retryAfterMs?: number;

  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'RetryableHttpError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export function isRetryableHttpStatus(status: number): boolean {
  return RETRYABLE_HTTP_STATUSES.has(status);
}

export function parseRetryAfterMs(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const trimmed = headerVal.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(30_000, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) return Math.min(30_000, diff);
  }
  return undefined;
}

export function isRetryableError(err: unknown, httpStatus?: number): boolean {
  if (typeof httpStatus === 'number') {
    if (isRetryableHttpStatus(httpStatus)) return true;
    if (httpStatus >= 400 && httpStatus < 500) return false;
  }
  if (!err) return false;
  if (err instanceof RetryableHttpError) {
    return isRetryableHttpStatus(err.status);
  }
  const e = err as { name?: string; message?: string; status?: number };
  if (e.name === 'AbortError') return false;
  if (e.name === 'TimeoutError') return true;
  if (typeof e.status === 'number' && isRetryableHttpStatus(e.status)) return true;
  if (err instanceof TypeError && /fetch|network|load/i.test(e.message || '')) return true;
  return RETRYABLE_MESSAGE_REGEX.test(String(e.message || err));
}

export function computeBackoffDelayMs(
  retryAttempt: number,
  options?: {
    baseDelayMs?: number;
    maxDelayMs?: number;
    jitterRatio?: number;
    retryAfterMs?: number;
  }
): number {
  const base = Math.max(250, options?.baseDelayMs ?? 1_000);
  const maxDelay = Math.max(base, options?.maxDelayMs ?? 16_000);
  const jitterRatio = Math.min(0.5, Math.max(0, options?.jitterRatio ?? 0.25));
  if (typeof options?.retryAfterMs === 'number' && options.retryAfterMs > 0) {
    return Math.min(maxDelay, Math.max(500, options.retryAfterMs));
  }
  const exponential = Math.min(maxDelay, base * Math.pow(2, Math.max(0, retryAttempt - 1)));
  const jitter = Math.floor(Math.random() * exponential * jitterRatio);
  return Math.min(maxDelay, exponential + jitter);
}

export function formatRetryReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Gangguan jaringan sementara');
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (/timeout|timed\s*out/i.test(clean)) return 'Network timeout';
  if (/429|rate\s*limit|too\s+many/i.test(clean)) return 'Batas laju provider (429)';
  if (/502|503|504|overloaded|unavailable|gateway/i.test(clean)) return 'Provider sedang sibuk / error sementara';
  if (/failed\s+to\s+fetch|network/i.test(clean)) return 'Koneksi jaringan terputus';
  return clean.slice(0, 120) || 'Error sementara';
}

export async function sleepWithBackoffCountdown(params: {
  delayMs: number;
  attempt: number;
  maxRetries: number;
  reason: string;
  target: string;
  signal?: AbortSignal;
  onCountdown?: (info: RetryStatusInfo) => void;
}): Promise<void> {
  const { delayMs, attempt, maxRetries, reason, target, signal, onCountdown } = params;
  if (signal?.aborted) {
    throw new DOMException('Permintaan dibatalkan oleh pengguna.', 'AbortError');
  }

  const endAt = Date.now() + delayMs;
  onCountdown?.({
    active: true,
    attempt,
    maxRetries,
    delayMs,
    remainingSeconds: Math.max(1, Math.ceil(delayMs / 1000)),
    reason,
    target,
  });

  await new Promise<void>((resolve, reject) => {
    const tick = setInterval(() => {
      const remMs = endAt - Date.now();
      if (remMs <= 0) {
        cleanup();
        resolve();
        return;
      }
      onCountdown?.({
        active: true,
        attempt,
        maxRetries,
        delayMs,
        remainingSeconds: Math.max(1, Math.ceil(remMs / 1000)),
        reason,
        target,
      });
    }, 250);

    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, delayMs);

    const onAbort = () => {
      cleanup();
      reject(new DOMException('Retry dibatalkan oleh pengguna.', 'AbortError'));
    };

    const cleanup = () => {
      clearInterval(tick);
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Wraps fetch with per-attempt timeout + exponential backoff + jitter + Retry-After support.
 * Never retries explicit user cancellations or non-retryable 4xx validation/auth errors.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options?: RetryOptions
): Promise<Response> {
  const maxRetries = Math.min(5, Math.max(0, options?.maxRetries ?? 3));
  const baseDelayMs = options?.baseDelayMs ?? 1_000;
  const maxDelayMs = options?.maxDelayMs ?? 16_000;
  const jitterRatio = options?.jitterRatio ?? 0.25;
  const timeoutMs = options?.timeoutMs ?? 45_000;
  const target = options?.target ?? 'Permintaan';
  const externalSignal = options?.signal;

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (externalSignal?.aborted) {
      throw new DOMException('Permintaan dibatalkan oleh pengguna.', 'AbortError');
    }

    const attemptController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    const forwardAbort = () => attemptController.abort();
    externalSignal?.addEventListener('abort', forwardAbort, { once: true });

    try {
      const response = await fetch(url, {
        ...init,
        signal: attemptController.signal,
      });
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', forwardAbort);

      if (response.ok || !isRetryableHttpStatus(response.status) || attempt >= maxRetries) {
        if (attempt > 0 && response.ok) {
          options?.onResolved?.();
        }
        return response;
      }

      const retryAfterMs = parseRetryAfterMs(response.headers.get('Retry-After'));
      const errText = await response.text().catch(() => '');
      const message = errText.slice(0, 160) || `HTTP ${response.status}`;
      const retryErr = new RetryableHttpError(message, response.status, retryAfterMs);
      lastError = retryErr;

      const delayMs = computeBackoffDelayMs(attempt + 1, {
        baseDelayMs,
        maxDelayMs,
        jitterRatio,
        retryAfterMs,
      });
      const reason = formatRetryReason(retryErr);
      const info: RetryStatusInfo = {
        active: true,
        attempt: attempt + 1,
        maxRetries,
        delayMs,
        remainingSeconds: Math.max(1, Math.ceil(delayMs / 1000)),
        reason,
        target,
      };
      options?.onRetry?.(info);
      await sleepWithBackoffCountdown({
        delayMs,
        attempt: attempt + 1,
        maxRetries,
        reason,
        target,
        signal: externalSignal,
        onCountdown: options?.onCountdown,
      });
    } catch (err) {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', forwardAbort);

      // If caller cancelled explicitly, stop immediately
      if (externalSignal?.aborted) {
        throw new DOMException('Permintaan dibatalkan oleh pengguna.', 'AbortError');
      }

      const normalizedErr = timedOut
        ? new DOMException(`Timeout setelah ${Math.round(timeoutMs / 1000)} detik.`, 'TimeoutError')
        : err;
      lastError = normalizedErr;

      if (!isRetryableError(normalizedErr) || attempt >= maxRetries) {
        throw normalizedErr;
      }

      const delayMs = computeBackoffDelayMs(attempt + 1, {
        baseDelayMs,
        maxDelayMs,
        jitterRatio,
      });
      const reason = formatRetryReason(normalizedErr);
      const info: RetryStatusInfo = {
        active: true,
        attempt: attempt + 1,
        maxRetries,
        delayMs,
        remainingSeconds: Math.max(1, Math.ceil(delayMs / 1000)),
        reason,
        target,
      };
      options?.onRetry?.(info);
      await sleepWithBackoffCountdown({
        delayMs,
        attempt: attempt + 1,
        maxRetries,
        reason,
        target,
        signal: externalSignal,
        onCountdown: options?.onCountdown,
      });
    }
  }

  throw lastError ?? new Error('Permintaan gagal setelah beberapa kali percobaan.');
}
