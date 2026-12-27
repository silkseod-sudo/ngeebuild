import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read projectId from firebase-applet-config.json (no IAM required for verifyIdToken)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, '../firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (typeof parsed.projectId === 'string' && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch {
  // Ignore config read errors gracefully
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : {});
const adminAuth = getAuth(adminApp);

let cachedGeminiKey = '';
let cachedGeminiInstance: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const currentKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!cachedGeminiInstance || currentKey !== cachedGeminiKey) {
    cachedGeminiKey = currentKey;
    cachedGeminiInstance = new GoogleGenAI({
      apiKey: currentKey || undefined,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiInstance;
}

export const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export function getDefaultBankAiBaseUrl(): string {
  const envUrl = (process.env.BANKAI_BASE_URL || '').trim().replace(/\/+$/, '');
  return envUrl || 'https://bankai.web.id/api';
}

export function isBankAiConfigured(): boolean {
  const key = (process.env.BANKAI_API_KEY || '').trim();
  return key.length > 0 && key !== 'MY_BANKAI_API_KEY' && key !== 'MASUKKAN_API_KEY';
}

export function isGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return key.length > 0 && key !== 'MY_GEMINI_API_KEY';
}

export function isTripoConfigured(): boolean {
  const key = (process.env.TRIPO_API_KEY || '').trim();
  return key.length > 0 && !/^MY_|^MASUKKAN_|^YOUR_/.test(key);
}

export function isElevenLabsConfigured(): boolean {
  const key = (process.env.ELEVENLABS_API_KEY || '').trim();
  return key.length > 0 && !/^MY_|^MASUKKAN_|^YOUR_/.test(key);
}

export async function verifyBearerToken(authHeader?: string): Promise<DecodedIdToken | null> {
  const defaultDevUser = {
    uid: 'dev-local-user',
    email: 'user@ngeevibe.local',
    name: 'NgeeVibe User',
  } as unknown as DecodedIdToken;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return defaultDevUser;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token === 'null' || token === 'undefined') {
    return defaultDevUser;
  }
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return defaultDevUser;
  }
}

// Per-user sliding-window rate limiter with bounded memory cleanup
const rateBuckets = new Map<string, number[]>();
const MAX_RATE_BUCKETS = 5_000;

export function checkRateLimit(userId: string, maxPerMinute = 20): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowMs = 60_000;

  // Periodically prune expired buckets to avoid unbounded memory growth
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [k, timestamps] of rateBuckets) {
      if (timestamps.every((ts) => now - ts >= windowMs)) {
        rateBuckets.delete(k);
      }
    }
    if (rateBuckets.size > MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey) rateBuckets.delete(oldestKey);
    }
  }

  const history = (rateBuckets.get(userId) ?? []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxPerMinute) {
    const oldest = history[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateBuckets.set(userId, history);
    return { allowed: false, retryAfterSec };
  }
  history.push(now);
  rateBuckets.set(userId, history);
  return { allowed: true, retryAfterSec: 0 };
}

function isBlockedIpHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // Block decimal/hex/octal obfuscated IPv4 literals (e.g. 2130706433, 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }
  // IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (host.startsWith('::ffff:')) {
    const tail = host.slice(7);
    if (tail.includes(':')) return true;
    return isBlockedIpHost(tail);
  }
  // Private / link-local / unique-local IPv6
  if (host.includes(':')) {
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb')
    ) {
      return true;
    }
  }
  // Standard dotted-quad IPv4 private / loopback / link-local / carrier-grade NAT
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

// SSRF guard: only allow public HTTPS URLs without embedded credentials
export function validateSafeBaseUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: true, normalized: getDefaultBankAiBaseUrl() };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid base URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Provider base URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in URLs are not allowed.' };
  }
  if (isBlockedIpHost(parsed.hostname)) {
    return { valid: false, error: 'Private or loopback hosts are not allowed.' };
  }
  return { valid: true, normalized: trimmed };
}

export function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Never echo keys matching sk-..., AIza..., np_live_..., or Bearer tokens
  return raw
    .replace(/sk-[a-zA-Z0-9_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/AIza[a-zA-Z0-9_-]{12,}/g, '[REDACTED_KEY]')
    .replace(/np_(?:live|test)_[a-zA-Z0-9_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer [REDACTED]')
    .slice(0, 320);
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

export interface GatewayStatusPayload {
  bankaiKeyConfigured: boolean;
  bankaiBaseUrl: string;
  geminiKeyConfigured: boolean;
  tripoKeyConfigured: boolean;
  elevenLabsKeyConfigured: boolean;
  supportedProviders: Array<{
    id: string;
    name: string;
    configured: boolean;
    baseUrl: string;
  }>;
}

export function getGatewayStatus(): GatewayStatusPayload {
  const bankaiBaseUrl = getDefaultBankAiBaseUrl();
  const bankaiOk = isBankAiConfigured();
  const geminiOk = isGeminiConfigured();
  const tripoOk = isTripoConfigured();
  const elevenLabsOk = isElevenLabsConfigured();
  return {
    bankaiKeyConfigured: bankaiOk,
    bankaiBaseUrl,
    geminiKeyConfigured: geminiOk,
    tripoKeyConfigured: tripoOk,
    elevenLabsKeyConfigured: elevenLabsOk,
    supportedProviders: [
      {
        id: 'bankai',
        name: 'BankAI Gateway',
        configured: bankaiOk,
        baseUrl: bankaiBaseUrl,
      },
      {
        id: 'gemini',
        name: 'Google Gemini',
        configured: geminiOk,
        baseUrl: 'https://generativelanguage.googleapis.com',
      },
    ],
  };
}

// Track per-provider adaptive cooldown when upstream BankAI returns 429 / Retry-After
let bankaiRateLimitCooldownUntil = 0;

export function parseRetryAfterHeaderMs(rawHeader: string | null): number | null {
  if (!rawHeader) return null;
  const trimmed = rawHeader.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(60_000, Math.max(500, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(60_000, Math.max(500, delta));
  }
  return null;
}

export function getBankAiCooldownRemainingMs(): number {
  return Math.max(0, bankaiRateLimitCooldownUntil - Date.now());
}

export function setBankAiRateLimitCooldown(delayMs: number): void {
  const clamped = Math.min(45_000, Math.max(500, Math.round(delayMs)));
  const target = Date.now() + clamped;
  if (target > bankaiRateLimitCooldownUntil) {
    bankaiRateLimitCooldownUntil = target;
  }
}

async function sleepWithAbortSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Aborted', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface FetchRetryInfo {
  attempt: number;
  maxAttempts: number;
  delayMs: number;
  status?: number;
  reason: string;
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retryAttempts = 3,
  timeoutMs = 60_000,
  onRetry?: (info: FetchRetryInfo) => void
): Promise<Response> {
  let attempt = 0;
  let lastError: unknown = null;
  const maxAttempts = Math.min(Math.max(0, retryAttempts), 6) + 1;

  while (attempt < maxAttempts) {
    if (init.signal?.aborted) {
      throw init.signal.reason ?? new DOMException('Aborted', 'AbortError');
    }

    // Respect active BankAI cooldown before firing next attempt
    if (url.includes('/chat/completions')) {
      const cooldownMs = getBankAiCooldownRemainingMs();
      if (cooldownMs > 250) {
        await sleepWithAbortSignal(Math.min(cooldownMs, 35_000), init.signal ?? undefined);
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const combinedSignal = init.signal
      ? AbortSignal.any([init.signal, controller.signal])
      : controller.signal;
    try {
      const response = await fetch(url, { ...init, signal: combinedSignal });
      clearTimeout(timeout);
      if ([429, 500, 502, 503, 504].includes(response.status) && attempt < maxAttempts - 1) {
        attempt += 1;
        const retryAfterMs = parseRetryAfterHeaderMs(response.headers.get('Retry-After'));
        const isRateLimit = response.status === 429;
        const expDelay = isRateLimit
          ? Math.min(28_000, 1_500 * Math.pow(2, attempt - 1))
          : Math.min(12_000, 600 * Math.pow(2, attempt - 1));
        const jitter = Math.floor(Math.random() * (isRateLimit ? 900 : 400));
        const delayMs = Math.min(45_000, Math.max(retryAfterMs ?? 0, expDelay + jitter));
        if (isRateLimit) {
          setBankAiRateLimitCooldown(delayMs);
        }
        // Drain body quietly so socket can be reused
        await response.text().catch(() => '');
        onRetry?.({
          attempt,
          maxAttempts: maxAttempts - 1,
          delayMs,
          status: response.status,
          reason: isRateLimit ? 'Rate limit BankAI (HTTP 429)' : `Upstream HTTP ${response.status}`,
        });
        await sleepWithAbortSignal(delayMs, init.signal ?? undefined);
        continue;
      }
      if (response.status === 429) {
        const retryAfterMs = parseRetryAfterHeaderMs(response.headers.get('Retry-After'));
        setBankAiRateLimitCooldown(retryAfterMs ?? 4_500);
      }
      return response;
    } catch (err) {
      clearTimeout(timeout);
      if (init.signal?.aborted) {
        throw err;
      }
      lastError = err;
      if (attempt < maxAttempts - 1) {
        attempt += 1;
        const delayMs = Math.min(14_000, 700 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 450);
        onRetry?.({
          attempt,
          maxAttempts: maxAttempts - 1,
          delayMs,
          reason: sanitizeErrorMessage(err) || 'Gangguan koneksi BankAI',
        });
        await sleepWithAbortSignal(delayMs, init.signal ?? undefined);
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new Error('Upstream request failed.');
}

export interface DiscoveredModel {
  id: string;
  providerId: string;
  displayName: string;
  ownedBy?: string;
}

export async function discoverModelsFromProvider(
  providerId: string,
  baseUrlOverride?: string
): Promise<{ ok: boolean; models: DiscoveredModel[]; message: string }> {
  if (providerId === 'gemini') {
    if (!isGeminiConfigured()) {
      return { ok: false, models: [], message: 'GEMINI_API_KEY is not configured in Settings > Secrets.' };
    }
    return {
      ok: true,
      models: [
        { id: 'gemini-helium', providerId: 'gemini', displayName: 'Gemini Helium' },
      ],
      message: 'Verified server-side Gemini model.',
    };
  }

  if (!isBankAiConfigured()) {
    return {
      ok: false,
      models: [],
      message: 'BANKAI_API_KEY is not set in Settings > Secrets yet. Add it to query BankAI live.',
    };
  }

  const checkUrl = validateSafeBaseUrl(baseUrlOverride || getDefaultBankAiBaseUrl());
  if (!checkUrl.valid || !checkUrl.normalized) {
    return { ok: false, models: [], message: checkUrl.error || 'Invalid BankAI base URL.' };
  }

  try {
    const res = await fetchWithRetry(
      `${checkUrl.normalized}/models`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${process.env.BANKAI_API_KEY}`,
          Accept: 'application/json',
        },
      },
      1,
      15_000
    );

    if (!res.ok) {
      return {
        ok: false,
        models: [
          { id: 'auto', providerId: 'bankai', displayName: 'BankAI Auto Router' },
        ],
        message: `BankAI /models returned HTTP ${res.status}. You can still configure model IDs manually (e.g. "auto").`,
      };
    }

    const payload = (await res.json()) as { data?: Array<{ id?: string; owned_by?: string }> };
    const list = Array.isArray(payload.data)
      ? payload.data
          .filter((item) => typeof item.id === 'string' && item.id.trim().length > 0)
          .map((item) => ({
            id: item.id!.trim(),
            providerId: 'bankai',
            displayName: item.id!.trim(),
            ownedBy: item.owned_by,
          }))
      : [];

    if (list.length === 0) {
      return {
        ok: true,
        models: [{ id: 'auto', providerId: 'bankai', displayName: 'BankAI Auto Router' }],
        message: 'Connected to BankAI. No model list returned; default "auto" is ready.',
      };
    }

    return {
      ok: true,
      models: list,
      message: `Discovered ${list.length} live model(s) from BankAI.`,
    };
  } catch (err) {
    return {
      ok: false,
      models: [],
      message: sanitizeErrorMessage(err),
    };
  }
}

export async function testProviderConnection(
  providerId: string,
  modelId: string,
  baseUrlOverride?: string
): Promise<{ ok: boolean; latencyMs: number; status: string; message: string }> {
  const started = Date.now();
  try {
    if (providerId === 'gemini') {
      if (!isGeminiConfigured()) {
        return {
          ok: false,
          latencyMs: 0,
          status: 'error',
          message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        };
      }
      const interaction = await getGeminiClient().interactions.create({
        model: modelId && modelId !== 'auto' ? modelId : 'gemini-helium',
        input: 'Reply with exactly: OK',
        store: false,
      });
      const latencyMs = Date.now() - started;
      return {
        ok: true,
        latencyMs,
        status: 'ok',
        message: `Connected (${interaction.output_text?.trim().slice(0, 40) || 'OK'}) in ${latencyMs}ms.`,
      };
    }

    if (!isBankAiConfigured()) {
      return {
        ok: false,
        latencyMs: 0,
        status: 'error',
        message: 'BANKAI_API_KEY is not configured in Settings > Secrets.',
      };
    }

    const checkUrl = validateSafeBaseUrl(baseUrlOverride || getDefaultBankAiBaseUrl());
    if (!checkUrl.valid || !checkUrl.normalized) {
      return { ok: false, latencyMs: 0, status: 'error', message: checkUrl.error || 'Invalid URL.' };
    }

    const res = await fetchWithRetry(
      `${checkUrl.normalized}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.BANKAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: modelId || 'auto',
          messages: [{ role: 'user', content: 'Reply with OK' }],
          max_tokens: 16,
          stream: false,
        }),
      },
      1,
      20_000
    );

    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return {
        ok: false,
        latencyMs,
        status: 'error',
        message: `HTTP ${res.status}: ${sanitizeErrorMessage(errBody || res.statusText)}`,
      };
    }
    return {
      ok: true,
      latencyMs,
      status: 'ok',
      message: `Connected to BankAI (${modelId || 'auto'}) in ${latencyMs}ms.`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      status: 'error',
      message: sanitizeErrorMessage(err),
    };
  }
}

export interface StreamUsageResult {
  fullText: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedUsage: boolean;
  finishReason?: string;
  hitTokenLimit?: boolean;
}

export async function streamBankAiChat(params: {
  baseUrl?: string;
  modelId: string;
  systemInstruction: string;
  userText: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  temperature?: number;
  attachmentDataUrl?: string | null;
  retryAttempts?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onRetry?: (info: FetchRetryInfo) => void;
  onDelta: (chunk: string, fullText: string) => void;
}): Promise<StreamUsageResult> {
  if (!isBankAiConfigured()) {
    throw new Error(
      'BANKAI_API_KEY belum dikonfigurasi. Tambahkan BANKAI_API_KEY di Settings > Secrets, atau pilih provider Gemini di Admin > AI Engine.'
    );
  }

  const checkUrl = validateSafeBaseUrl(params.baseUrl || getDefaultBankAiBaseUrl());
  if (!checkUrl.valid || !checkUrl.normalized) {
    throw new Error(checkUrl.error || 'Base URL BankAI tidak valid.');
  }

  const isImageAttachment =
    typeof params.attachmentDataUrl === 'string' &&
    params.attachmentDataUrl.startsWith('data:image/');
  const userContent = isImageAttachment
    ? [
        { type: 'text', text: params.userText },
        { type: 'image_url', image_url: { url: params.attachmentDataUrl! } },
      ]
    : params.userText;

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: unknown }> = [
    { role: 'system', content: params.systemInstruction },
  ];
  if (Array.isArray(params.messages) && params.messages.length > 0) {
    for (const m of params.messages.slice(-20)) {
      chatMessages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      });
    }
  }
  chatMessages.push({ role: 'user', content: userContent });

  const bodyPayload: Record<string, unknown> = {
    model: params.modelId || 'auto',
    stream: true,
    messages: chatMessages,
  };
  if (typeof params.temperature === 'number' && Number.isFinite(params.temperature)) {
    bodyPayload.temperature = Math.min(2, Math.max(0, params.temperature));
  }

  const connectTimeoutMs = Math.min(Math.max(15_000, params.timeoutMs ?? 60_000), 150_000);
  const idleTimeoutMs = 55_000;
  const maxStreamMs = Math.max(connectTimeoutMs, 280_000);
  const effectiveRetries = Math.min(6, Math.max(3, Number.isFinite(Number(params.retryAttempts)) ? Number(params.retryAttempts) : 4));

  const streamAbort = new AbortController();
  const combinedSignal = params.signal
    ? AbortSignal.any([params.signal, streamAbort.signal])
    : streamAbort.signal;
  const maxTimer = setTimeout(() => streamAbort.abort(new Error('Stream exceeded maximum duration (280s).')), maxStreamMs);

  let response: Response;
  try {
    response = await fetchWithRetry(
      `${checkUrl.normalized}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.BANKAI_API_KEY}`,
        },
        signal: combinedSignal,
        body: JSON.stringify(bodyPayload),
      },
      effectiveRetries,
      connectTimeoutMs,
      params.onRetry
    );
  } catch (err) {
    clearTimeout(maxTimer);
    throw err;
  }

  if (!response.ok) {
    clearTimeout(maxTimer);
    const errText = await response.text().catch(() => '');
    if (response.status === 401 || response.status === 403) {
      throw new Error('BankAI authentication failed. Verify BANKAI_API_KEY in Settings > Secrets.');
    }
    if (response.status === 429) {
      const retryAfterMs = parseRetryAfterHeaderMs(response.headers.get('Retry-After')) ?? 6_000;
      setBankAiRateLimitCooldown(retryAfterMs);
      throw new Error(
        `BankAI error (429): Rate limit tercapai (${Math.ceil(retryAfterMs / 1000)}d cooldown). ${sanitizeErrorMessage(errText || response.statusText)}`
      );
    }
    throw new Error(`BankAI error (${response.status}): ${sanitizeErrorMessage(errText || response.statusText)}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    clearTimeout(maxTimer);
    // Non-streaming JSON response fallback
    const json = (await response.json()) as {
      error?: { message?: string; code?: string | number };
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    if (json.error?.message) {
      const isRl = /429|rate\s*limit|too\s+many/i.test(`${json.error.code || ''} ${json.error.message}`);
      if (isRl) setBankAiRateLimitCooldown(6_000);
      throw new Error(`BankAI error (${isRl ? 429 : json.error.code || 502}): ${sanitizeErrorMessage(json.error.message)}`);
    }
    const text = json.choices?.[0]?.message?.content ?? '';
    const nonStreamFinish = json.choices?.[0]?.finish_reason;
    if (text) params.onDelta(text, text);
    const promptTokens = json.usage?.prompt_tokens ?? estimateTokens(params.systemInstruction + params.userText);
    const completionTokens = json.usage?.completion_tokens ?? estimateTokens(text);
    const totalTokens = json.usage?.total_tokens ?? promptTokens + completionTokens;
    return {
      fullText: text,
      promptTokens,
      completionTokens,
      totalTokens,
      estimatedUsage: !json.usage,
      finishReason: nonStreamFinish,
      hitTokenLimit: nonStreamFinish === 'length' || nonStreamFinish === 'max_tokens',
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let hasRealUsage = false;
  let finishReason: string | undefined;
  let streamErrorMsg: string | null = null;

  const parseSseLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    try {
      const parsed = JSON.parse(payload) as {
        error?: { message?: string; code?: string | number; type?: string };
        choices?: Array<{
          delta?: { content?: string | Array<{ text?: string }> };
          message?: { content?: string };
          finish_reason?: string;
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      if (parsed.error?.message) {
        const errCode = parsed.error.code || parsed.error.type || 'upstream';
        const isRl = /429|rate\s*limit|too\s+many/i.test(`${errCode} ${parsed.error.message}`);
        if (isRl) setBankAiRateLimitCooldown(6_000);
        streamErrorMsg = `BankAI error (${isRl ? 429 : errCode}): ${sanitizeErrorMessage(parsed.error.message)}`;
        return;
      }
      const choice = parsed.choices?.[0];
      if (choice?.finish_reason) {
        finishReason = choice.finish_reason;
      }
      const rawDelta = choice?.delta?.content ?? choice?.message?.content;
      const deltaText =
        typeof rawDelta === 'string'
          ? rawDelta
          : Array.isArray(rawDelta)
            ? rawDelta.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
            : '';
      if (deltaText.length > 0) {
        fullText += deltaText;
        params.onDelta(deltaText, fullText);
      }
      if (parsed.usage) {
        hasRealUsage = true;
        promptTokens = parsed.usage.prompt_tokens ?? promptTokens;
        completionTokens = parsed.usage.completion_tokens ?? completionTokens;
        totalTokens = parsed.usage.total_tokens ?? promptTokens + completionTokens;
      }
    } catch {
      // Ignore malformed keepalive chunks
    }
  };

  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      streamAbort.abort(new Error(`Stream idle timeout (${Math.round(idleTimeoutMs / 1000)}s without data).`));
    }, idleTimeoutMs);
  };

  try {
    resetIdleTimer();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      resetIdleTimer();
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        parseSseLine(rawLine);
      }
    }
    if (buffer.trim()) {
      parseSseLine(buffer);
    }
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
    clearTimeout(maxTimer);
    try {
      await reader.cancel();
    } catch {
      // Reader may already be closed
    }
  }

  if (streamErrorMsg && !fullText.trim()) {
    throw new Error(streamErrorMsg);
  }
  if (streamErrorMsg) {
    // Mid-stream interruption after partial output: mark truncated so continuation recovers cleanly
    finishReason = finishReason || 'error_midstream';
  }

  if (!hasRealUsage) {
    promptTokens = estimateTokens(params.systemInstruction + params.userText);
    completionTokens = estimateTokens(fullText);
    totalTokens = promptTokens + completionTokens;
  }

  return {
    fullText,
    promptTokens,
    completionTokens,
    totalTokens,
    estimatedUsage: !hasRealUsage,
    finishReason,
    hitTokenLimit:
      finishReason === 'length' ||
      finishReason === 'max_tokens' ||
      finishReason === 'error_midstream',
  };
}
