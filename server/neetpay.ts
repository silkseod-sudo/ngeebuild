import crypto from 'node:crypto';
import {
  fetchWithRetry,
  sanitizeErrorMessage,
  validateSafeBaseUrl,
} from './aiGateway.ts';

const DEFAULT_NEETPAY_BASE_URL = 'https://api.neetpay.web.id';
const ALLOWED_PLACEHOLDERS = new Set([
  '',
  'MY_NEETPAY_API_KEY',
  'MY_NEETPAY_WEBHOOK_SECRET',
  'MASUKKAN_API_KEY',
]);

interface RuntimeNeetPayConfig {
  baseUrl?: string;
  apiKey?: string;
  webhookSecret?: string;
  merchantName?: string;
  qrExpiryMinutes?: number;
  updatedAt?: number;
}

interface VerifiedOrderRecord {
  orderId: string;
  providerTxId?: string;
  amountIdr: number;
  ownerId: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  paidAt?: number;
  verifiedVia?: 'webhook' | 'api_poll';
  updatedAt: number;
}

// In-memory runtime overrides configured from Super Admin panel (never returned raw to browser, never written to disk)
let runtimeConfig: RuntimeNeetPayConfig = {};

// In-memory map of orders created or verified by NeetPay on this server instance
const trackedOrders = new Map<string, VerifiedOrderRecord>();

function cleanSecret(raw?: string): string {
  const val = (raw || '').trim();
  return ALLOWED_PLACEHOLDERS.has(val) ? '' : val;
}

export function getNeetPayBaseUrl(): string {
  const fromRuntime = (runtimeConfig.baseUrl || '').trim().replace(/\/+$/, '');
  if (fromRuntime) return fromRuntime;
  const fromEnv = (process.env.NEETPAY_BASE_URL || '').trim().replace(/\/+$/, '');
  return fromEnv || DEFAULT_NEETPAY_BASE_URL;
}

export function getNeetPayApiKey(): { key: string; source: 'runtime' | 'env' | 'none' } {
  const rt = cleanSecret(runtimeConfig.apiKey);
  if (rt) return { key: rt, source: 'runtime' };
  const env = cleanSecret(process.env.NEETPAY_API_KEY);
  if (env) return { key: env, source: 'env' };
  return { key: '', source: 'none' };
}

export function getNeetPayWebhookSecret(): { secret: string; source: 'runtime' | 'env' | 'none' } {
  const rt = cleanSecret(runtimeConfig.webhookSecret);
  if (rt) return { secret: rt, source: 'runtime' };
  const env = cleanSecret(process.env.NEETPAY_WEBHOOK_SECRET);
  if (env) return { secret: env, source: 'env' };
  return { secret: '', source: 'none' };
}

export function getMerchantName(): string {
  return (runtimeConfig.merchantName || 'NgeeVibe').trim().slice(0, 100) || 'NgeeVibe';
}

export function maskSecret(secret: string): string {
  if (!secret) return '';
  if (secret.length <= 8) return '••••••••';
  return `${secret.slice(0, 6)}••••${secret.slice(-4)}`;
}

export function getPublicPaymentStatus() {
  const { key } = getNeetPayApiKey();
  return {
    provider: 'neetpay',
    qrisEnabled: key.length > 0,
    configured: key.length > 0,
    merchantName: getMerchantName(),
  };
}

export function getAdminPaymentConfigStatus(appBaseUrl: string) {
  const { key, source: keySource } = getNeetPayApiKey();
  const { secret, source: webhookSource } = getNeetPayWebhookSecret();
  const webhookUrl = `${appBaseUrl.replace(/\/+$/, '')}/api/payments/webhook/neetpay`;
  return {
    provider: 'neetpay',
    baseUrl: getNeetPayBaseUrl(),
    merchantName: getMerchantName(),
    qrExpiryMinutes: runtimeConfig.qrExpiryMinutes ?? 30,
    apiKeyConfigured: key.length > 0,
    apiKeyMasked: maskSecret(key),
    apiKeySource: keySource,
    webhookSecretConfigured: secret.length > 0,
    webhookSecretMasked: maskSecret(secret),
    webhookSecretSource: webhookSource,
    webhookUrl,
    updatedAt: runtimeConfig.updatedAt ?? 0,
  };
}

export function updateRuntimeNeetPayConfig(input: {
  baseUrl?: string;
  apiKey?: string;
  webhookSecret?: string;
  merchantName?: string;
  qrExpiryMinutes?: number;
  clearApiKey?: boolean;
  clearWebhookSecret?: boolean;
}): { ok: boolean; error?: string } {
  if (typeof input.baseUrl === 'string' && input.baseUrl.trim()) {
    const check = validateSafeBaseUrl(input.baseUrl);
    if (!check.valid || !check.normalized) {
      return { ok: false, error: check.error || 'Base URL NeetPay tidak valid.' };
    }
    runtimeConfig.baseUrl = check.normalized;
  }

  if (input.clearApiKey) {
    delete runtimeConfig.apiKey;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const trimmed = input.apiKey.trim();
    if (trimmed.length < 8 || trimmed.length > 300) {
      return { ok: false, error: 'Format API Key NeetPay tidak valid (8–300 karakter).' };
    }
    runtimeConfig.apiKey = trimmed;
  }

  if (input.clearWebhookSecret) {
    delete runtimeConfig.webhookSecret;
  } else if (typeof input.webhookSecret === 'string' && input.webhookSecret.trim()) {
    const trimmed = input.webhookSecret.trim();
    if (trimmed.length < 8 || trimmed.length > 300) {
      return { ok: false, error: 'Format Webhook Secret tidak valid (8–300 karakter).' };
    }
    runtimeConfig.webhookSecret = trimmed;
  }

  if (typeof input.merchantName === 'string' && input.merchantName.trim()) {
    runtimeConfig.merchantName = input.merchantName.trim().slice(0, 100);
  }

  if (typeof input.qrExpiryMinutes === 'number' && Number.isFinite(input.qrExpiryMinutes)) {
    runtimeConfig.qrExpiryMinutes = Math.min(1440, Math.max(5, Math.round(input.qrExpiryMinutes)));
  }

  runtimeConfig.updatedAt = Date.now();
  return { ok: true };
}

function sanitizeSafeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/png;base64,') || trimmed.startsWith('data:image/jpeg;base64,')) {
    return trimmed.length <= 200_000 ? trimmed : undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed.slice(0, 500);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeNeetPayStatus(raw: unknown): 'pending' | 'paid' | 'expired' | 'failed' {
  const s = String(raw || '').toLowerCase().trim();
  if (['paid', 'settlement', 'settled', 'success', 'completed', 'lunas'].includes(s)) {
    return 'paid';
  }
  if (['expired', 'expire', 'kadaluarsa', 'kedaluwarsa'].includes(s)) {
    return 'expired';
  }
  if (['failed', 'fail', 'canceled', 'cancelled', 'batal', 'rejected'].includes(s)) {
    return 'failed';
  }
  return 'pending';
}

function unwrapPayload(json: unknown): Record<string, unknown> {
  if (!json || typeof json !== 'object') return {};
  const obj = json as Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    return obj.data as Record<string, unknown>;
  }
  return obj;
}

export async function testNeetPayConnection(): Promise<{
  ok: boolean;
  status: 'ok' | 'error';
  latencyMs: number;
  message: string;
}> {
  const { key } = getNeetPayApiKey();
  if (!key) {
    return {
      ok: false,
      status: 'error',
      latencyMs: 0,
      message: 'API Key NeetPay belum diisi. Masukkan API Key di formulir di atas atau di Settings > Secrets (NEETPAY_API_KEY).',
    };
  }

  const baseUrl = getNeetPayBaseUrl();
  const checkUrl = validateSafeBaseUrl(baseUrl);
  if (!checkUrl.valid || !checkUrl.normalized) {
    return {
      ok: false,
      status: 'error',
      latencyMs: 0,
      message: checkUrl.error || 'Base URL NeetPay tidak valid.',
    };
  }

  const started = Date.now();
  try {
    // Query a harmless read endpoint to confirm auth & connectivity without creating a real invoice
    const res = await fetchWithRetry(
      `${checkUrl.normalized}/v1/transactions?limit=1`,
      {
        method: 'GET',
        headers: {
          'X-API-KEY': key,
          Accept: 'application/json',
        },
      },
      1,
      15_000
    );
    const latencyMs = Date.now() - started;

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: 'error',
        latencyMs,
        message: `Autentikasi ditolak oleh NeetPay (HTTP ${res.status}). Periksa kembali X-API-KEY Anda.`,
      };
    }

    if (res.ok || res.status === 404) {
      // 404 on listing means host is reachable and key was not rejected as unauthorized
      return {
        ok: true,
        status: 'ok',
        latencyMs,
        message: res.ok
          ? `Terhubung ke NeetPay (${latencyMs} ms). API Key valid.`
          : `Server NeetPay terjangkau (${latencyMs} ms). Endpoint siap dipakai.`,
      };
    }

    const body = await res.text().catch(() => '');
    return {
      ok: false,
      status: 'error',
      latencyMs,
      message: `NeetPay mengembalikan HTTP ${res.status}: ${sanitizeErrorMessage(body || res.statusText)}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      latencyMs: Date.now() - started,
      message: sanitizeErrorMessage(err),
    };
  }
}

export interface CreateQrisResult {
  orderId: string;
  providerTxId: string;
  amountIdr: number;
  qrString?: string;
  qrImageUrl?: string;
  checkoutUrl?: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  expiresAt: number;
}

export async function createNeetPayQrisTransaction(params: {
  orderId: string;
  ownerId: string;
  amountIdr: number;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  description: string;
  callbackUrl: string;
}): Promise<CreateQrisResult> {
  const { key } = getNeetPayApiKey();
  if (!key) {
    throw new Error(
      'Pembayaran QRIS NeetPay belum diaktifkan oleh admin. Atur API Key NeetPay terlebih dahulu di Panel Admin > Pembayaran QRIS.'
    );
  }

  const checkUrl = validateSafeBaseUrl(getNeetPayBaseUrl());
  if (!checkUrl.valid || !checkUrl.normalized) {
    throw new Error(checkUrl.error || 'Base URL NeetPay tidak valid.');
  }

  const cleanAmount = Math.round(Number(params.amountIdr));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1000) {
    throw new Error('Nominal pembayaran QRIS minimal Rp 1.000.');
  }

  const expiryMinutes = runtimeConfig.qrExpiryMinutes ?? 30;
  const fallbackExpiresAt = Date.now() + expiryMinutes * 60_000;

  const payload = {
    orderId: params.orderId,
    amount: cleanAmount,
    customerName: (params.customerName || 'Pelanggan NgeeVibe').slice(0, 80),
    customerPhone: (params.customerPhone || '080000000000').slice(0, 20),
    ...(params.customerEmail ? { customerEmail: params.customerEmail.slice(0, 120) } : {}),
    description: params.description.slice(0, 180),
    callbackUrl: params.callbackUrl,
  };

  const res = await fetchWithRetry(
    `${checkUrl.normalized}/v1/transactions`,
    {
      method: 'POST',
      headers: {
        'X-API-KEY': key,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    },
    1,
    20_000
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      throw new Error('API Key NeetPay tidak valid atau tidak punya izin. Cek Panel Admin > Pembayaran QRIS.');
    }
    throw new Error(`NeetPay menolak transaksi (HTTP ${res.status}): ${sanitizeErrorMessage(errText || res.statusText)}`);
  }

  const json = await res.json();
  const data = unwrapPayload(json);
  const paymentObj =
    data.payment && typeof data.payment === 'object'
      ? (data.payment as Record<string, unknown>)
      : {};

  const providerTxId = String(
    data.id ?? data.transactionId ?? data.reference ?? data.ref ?? params.orderId
  ).slice(0, 128);

  const rawQrString =
    data.qrString ??
    data.qr_string ??
    data.qris ??
    data.qrisString ??
    data.qrPayload ??
    paymentObj.qrString ??
    paymentObj.qr_string;
  const qrString =
    typeof rawQrString === 'string' && rawQrString.trim().length > 0 && rawQrString.length <= 2000
      ? rawQrString.trim()
      : undefined;

  const qrImageUrl = sanitizeSafeHttpsUrl(
    data.qrImageUrl ??
      data.qr_image_url ??
      data.qrUrl ??
      data.qr_url ??
      data.qrCode ??
      paymentObj.qrImageUrl
  );

  const checkoutUrl = sanitizeSafeHttpsUrl(
    data.checkoutUrl ??
      data.checkout_url ??
      data.paymentUrl ??
      data.payment_url ??
      data.url ??
      paymentObj.checkoutUrl
  );

  const rawExpiry = data.expiresAt ?? data.expires_at ?? data.expiredAt ?? data.expired_at;
  const parsedExpiry = rawExpiry ? new Date(String(rawExpiry)).getTime() : NaN;
  const expiresAt = Number.isFinite(parsedExpiry) && parsedExpiry > Date.now() ? parsedExpiry : fallbackExpiresAt;

  const status = normalizeNeetPayStatus(data.status);

  trackedOrders.set(params.orderId, {
    orderId: params.orderId,
    providerTxId,
    amountIdr: cleanAmount,
    ownerId: params.ownerId,
    status,
    updatedAt: Date.now(),
  });

  return {
    orderId: params.orderId,
    providerTxId,
    amountIdr: cleanAmount,
    qrString,
    qrImageUrl,
    checkoutUrl,
    status,
    expiresAt,
  };
}

export async function checkNeetPayOrderStatus(
  orderId: string,
  providerTxId?: string
): Promise<{
  orderId: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  paidAt?: number;
  verifiedVia?: 'webhook' | 'api_poll';
  message: string;
}> {
  const cached = trackedOrders.get(orderId);
  if (cached?.status === 'paid') {
    return {
      orderId,
      status: 'paid',
      paidAt: cached.paidAt ?? cached.updatedAt,
      verifiedVia: cached.verifiedVia ?? 'webhook',
      message: 'Pembayaran QRIS sudah dikonfirmasi lunas oleh NeetPay.',
    };
  }

  const { key } = getNeetPayApiKey();
  if (!key) {
    return {
      orderId,
      status: cached?.status ?? 'pending',
      message: 'API Key NeetPay belum dikonfigurasi di server.',
    };
  }

  const checkUrl = validateSafeBaseUrl(getNeetPayBaseUrl());
  if (!checkUrl.valid || !checkUrl.normalized) {
    return {
      orderId,
      status: cached?.status ?? 'pending',
      message: 'Base URL NeetPay tidak valid.',
    };
  }

  const lookupId = (providerTxId || cached?.providerTxId || orderId).trim();
  const candidates = Array.from(new Set([orderId, lookupId].filter(Boolean)));

  for (const id of candidates) {
    try {
      const res = await fetchWithRetry(
        `${checkUrl.normalized}/v1/transactions/${encodeURIComponent(id)}`,
        {
          method: 'GET',
          headers: {
            'X-API-KEY': key,
            Accept: 'application/json',
          },
        },
        0,
        12_000
      );
      if (!res.ok) continue;
      const json = await res.json();
      const data = unwrapPayload(json);
      const status = normalizeNeetPayStatus(data.status);
      const paidAtRaw = data.paidAt ?? data.paid_at ?? data.settledAt;
      const paidAtParsed = paidAtRaw ? new Date(String(paidAtRaw)).getTime() : NaN;
      const paidAt = status === 'paid' ? (Number.isFinite(paidAtParsed) ? paidAtParsed : Date.now()) : undefined;

      if (cached) {
        cached.status = status;
        if (paidAt) cached.paidAt = paidAt;
        if (status === 'paid') cached.verifiedVia = 'api_poll';
        cached.updatedAt = Date.now();
        trackedOrders.set(orderId, cached);
      } else if (status === 'paid') {
        trackedOrders.set(orderId, {
          orderId,
          providerTxId: lookupId,
          amountIdr: Number(data.amount ?? 0) || 0,
          ownerId: '',
          status: 'paid',
          paidAt,
          verifiedVia: 'api_poll',
          updatedAt: Date.now(),
        });
      }

      return {
        orderId,
        status,
        paidAt,
        verifiedVia: status === 'paid' ? 'api_poll' : undefined,
        message:
          status === 'paid'
            ? 'Pembayaran QRIS terverifikasi lunas oleh NeetPay.'
            : status === 'expired'
              ? 'Kode QRIS sudah kedaluwarsa. Silakan buat tagihan baru.'
              : status === 'failed'
                ? 'Transaksi gagal atau dibatalkan.'
                : 'Menunggu pembayaran QRIS terdeteksi...',
      };
    } catch {
      // Try next candidate
    }
  }

  return {
    orderId,
    status: cached?.status ?? 'pending',
    message: 'Menunggu konfirmasi pembayaran dari NeetPay...',
  };
}

export function verifyNeetPayWebhookSignature(
  rawBody: Buffer,
  signatureHeader?: string
): boolean {
  const { secret } = getNeetPayWebhookSecret();
  if (!secret || !signatureHeader) return false;
  const cleaned = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-fA-F0-9]{64}$/.test(cleaned)) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(cleaned, 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function recordWebhookPaidEvent(payload: unknown): {
  ok: boolean;
  orderId?: string;
  status?: 'pending' | 'paid' | 'expired' | 'failed';
  reason?: string;
} {
  const data = unwrapPayload(payload);
  const topObj = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const eventName = String(topObj.event ?? data.event ?? '').toLowerCase();
  const orderId = String(data.orderId ?? data.order_id ?? topObj.orderId ?? '').trim();

  if (!orderId || !/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
    return { ok: false, reason: 'Invalid orderId in webhook payload.' };
  }

  const rawStatus =
    eventName === 'transaction.paid'
      ? 'paid'
      : eventName === 'transaction.expired'
        ? 'expired'
        : eventName === 'transaction.failed'
          ? 'failed'
          : data.status;

  const status = normalizeNeetPayStatus(rawStatus);
  const incomingAmount = Number(data.amount ?? data.total ?? 0);
  const existing = trackedOrders.get(orderId);

  if (existing && incomingAmount > 0 && existing.amountIdr > 0 && Math.abs(incomingAmount - existing.amountIdr) > 1) {
    return { ok: false, reason: 'Webhook amount mismatch.' };
  }

  trackedOrders.set(orderId, {
    orderId,
    providerTxId: String(data.id ?? data.transactionId ?? existing?.providerTxId ?? orderId).slice(0, 128),
    amountIdr: existing?.amountIdr || (Number.isFinite(incomingAmount) ? incomingAmount : 0),
    ownerId: existing?.ownerId || '',
    status,
    paidAt: status === 'paid' ? Date.now() : existing?.paidAt,
    verifiedVia: status === 'paid' ? 'webhook' : existing?.verifiedVia,
    updatedAt: Date.now(),
  });

  return { ok: true, orderId, status };
}

export function listVerifiedPaidOrders(): VerifiedOrderRecord[] {
  return Array.from(trackedOrders.values()).filter((r) => r.status === 'paid');
}
