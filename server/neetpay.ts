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
  baseAmountIdr?: number;
  ownerId: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  paidAt?: number;
  verifiedVia?: 'webhook' | 'api_poll';
  updatedAt: number;
}

// In-memory runtime overrides configured from Super Admin panel (never returned raw to browser, never written to disk)
let runtimeConfig: RuntimeNeetPayConfig = {};

// In-memory map of orders created or verified by NeetPay on this server instance (bounded to prevent memory leaks)
const MAX_TRACKED_ORDERS = 5_000;
const trackedOrders = new Map<string, VerifiedOrderRecord>();

function setTrackedOrder(orderId: string, record: VerifiedOrderRecord) {
  if (!trackedOrders.has(orderId) && trackedOrders.size >= MAX_TRACKED_ORDERS) {
    // Prefer evicting oldest non-paid order
    let evictKey: string | undefined;
    for (const [k, v] of trackedOrders) {
      if (v.status !== 'paid') {
        evictKey = k;
        break;
      }
    }
    const target = evictKey ?? trackedOrders.keys().next().value;
    if (target) trackedOrders.delete(target);
  }
  trackedOrders.set(orderId, record);
}

export function getTrackedOrderOwner(orderId: string): string | null {
  const rec = trackedOrders.get(orderId);
  return rec && rec.ownerId ? rec.ownerId : null;
}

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

const NEETPAY_USER_AGENT = 'Mozilla/5.0 (compatible; NgeeVibe/1.0; +https://ngeevibe.app)';

function buildNeetPayHeaders(key: string, includeJson = false): Record<string, string> {
  return {
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
    'User-Agent': NEETPAY_USER_AGENT,
    ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
  };
}

function parseNeetPayErrorBody(rawBody: string, fallback: string): { code?: string; message: string } {
  const trimmed = (rawBody || '').trim();
  if (!trimmed) return { message: fallback };
  if (trimmed.toLowerCase().includes('<html') && trimmed.toLowerCase().includes('403 forbidden')) {
    return {
      code: 'NGINX_403',
      message: 'Permintaan ditolak oleh firewall server NeetPay (HTTP 403). Coba ulangi beberapa saat lagi atau cek Base URL.',
    };
  }
  try {
    const parsed = JSON.parse(trimmed) as {
      message?: string;
      error?: { code?: string; message?: string; details?: unknown };
    };
    const code = typeof parsed?.error?.code === 'string' ? parsed.error.code : undefined;
    const msg =
      typeof parsed?.message === 'string' && parsed.message.trim()
        ? parsed.message.trim()
        : typeof parsed?.error?.message === 'string' && parsed.error.message.trim()
          ? parsed.error.message.trim()
          : fallback;
    return { code, message: sanitizeErrorMessage(msg) };
  } catch {
    return { message: sanitizeErrorMessage(trimmed.slice(0, 240)) || fallback };
  }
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
    // Official NeetPay OpenAPI v1 authenticated read endpoint
    const res = await fetchWithRetry(
      `${checkUrl.normalized}/v1/payment-channels`,
      {
        method: 'GET',
        headers: buildNeetPayHeaders(key),
      },
      1,
      15_000
    );
    const latencyMs = Date.now() - started;
    const rawBody = await res.text().catch(() => '');

    if (res.ok) {
      let channelSummary = '';
      try {
        const parsed = JSON.parse(rawBody) as { data?: Array<{ name?: string; provider?: string }> };
        const channels = Array.isArray(parsed?.data) ? parsed.data : [];
        if (channels.length > 0) {
          const names = channels
            .slice(0, 3)
            .map((c) => c.name || c.provider || 'QRIS')
            .join(', ');
          channelSummary = ` Channel aktif (${channels.length}): ${names}.`;
        } else {
          channelSummary = ' Belum ada channel pembayaran aktif di dashboard NeetPay.';
        }
      } catch {
        // Ignore parse failures on OK response
      }
      return {
        ok: true,
        status: 'ok',
        latencyMs,
        message: `Terhubung ke NeetPay (${latencyMs} ms). API Key valid.${channelSummary}`,
      };
    }

    const errInfo = parseNeetPayErrorBody(rawBody, res.statusText);
    if (res.status === 401 || errInfo.code === 'INVALID_API_KEY' || errInfo.code === 'UNAUTHORIZED') {
      return {
        ok: false,
        status: 'error',
        latencyMs,
        message:
          'API Key NeetPay tidak valid atau sudah dirotasi (HTTP 401). Salin key terbaru (awalan np_live_...) dari dashboard NeetPay.',
      };
    }

    if (res.status === 403) {
      return {
        ok: false,
        status: 'error',
        latencyMs,
        message: errInfo.code === 'NGINX_403'
          ? errInfo.message
          : `Akses ditolak oleh NeetPay (HTTP 403): ${errInfo.message}`,
      };
    }

    return {
      ok: false,
      status: 'error',
      latencyMs,
      message: `NeetPay mengembalikan HTTP ${res.status}: ${errInfo.message}`,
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
  externalRefNo?: string;
  amountIdr: number;
  baseAmountIdr?: number;
  feeAmount?: number;
  uniqueCode?: number;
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
  paymentAccountId?: string;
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

  const expiryMinutes = runtimeConfig.qrExpiryMinutes ?? 5;
  const fallbackExpiresAt = Date.now() + expiryMinutes * 60_000;

  const cleanPhone = (params.customerPhone || '').replace(/[^\d+]/g, '').slice(0, 25);
  const cleanEmail = (params.customerEmail || '').trim().slice(0, 120);

  // Match official NeetPay OpenAPI v1 CreateTransactionRequest schema
  const payload: Record<string, unknown> = {
    orderId: params.orderId.slice(0, 100),
    amount: cleanAmount,
    customerName: (params.customerName || 'Pelanggan NgeeVibe').slice(0, 100),
    metadata: {
      ownerId: params.ownerId,
      description: params.description.slice(0, 120),
    },
  };
  if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    payload.customerEmail = cleanEmail;
  }
  if (cleanPhone && cleanPhone.length >= 8) {
    payload.customerPhone = cleanPhone;
  }
  if (params.paymentAccountId && params.paymentAccountId.trim()) {
    payload.paymentAccountId = params.paymentAccountId.trim().slice(0, 128);
  }

  const res = await fetchWithRetry(
    `${checkUrl.normalized}/v1/transactions`,
    {
      method: 'POST',
      headers: buildNeetPayHeaders(key, true),
      body: JSON.stringify(payload),
    },
    1,
    20_000
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const errInfo = parseNeetPayErrorBody(errText, res.statusText);
    if (res.status === 401 || errInfo.code === 'INVALID_API_KEY' || errInfo.code === 'UNAUTHORIZED') {
      throw new Error(
        'API Key NeetPay tidak valid atau sudah dirotasi (HTTP 401). Cek Panel Admin > Pembayaran QRIS dan pastikan key berawalan np_live_...'
      );
    }
    if (errInfo.code === 'MONTHLY_LIMIT_EXCEEDED') {
      throw new Error('Kuota transaksi bulanan akun NeetPay sudah habis. Upgrade paket NeetPay atau coba bulan depan.');
    }
    if (errInfo.code === 'NO_ACTIVE_PAYMENT_ACCOUNT') {
      throw new Error('Belum ada akun pembayaran GoBiz/QRIS aktif di dashboard NeetPay.');
    }
    if (errInfo.code === 'DUPLICATE_PENDING_AMOUNT') {
      throw new Error('Ada transaksi menunggu dengan nominal sama. Tunggu beberapa menit atau aktifkan kode unik di dashboard NeetPay.');
    }
    if (errInfo.code === 'DUPLICATE_PENDING_ORDER') {
      throw new Error('Order ID ini masih memiliki transaksi aktif yang menunggu pembayaran.');
    }
    if (res.status === 403) {
      throw new Error(
        errInfo.code === 'NGINX_403'
          ? errInfo.message
          : `NeetPay menolak izin transaksi (HTTP 403): ${errInfo.message}`
      );
    }
    throw new Error(`NeetPay menolak transaksi (HTTP ${res.status}): ${errInfo.message}`);
  }

  const json = await res.json();
  const data = unwrapPayload(json);
  const paymentObj =
    data.payment && typeof data.payment === 'object'
      ? (data.payment as Record<string, unknown>)
      : {};

  const providerTxId = String(
    data.id ?? data.transactionId ?? data.external_ref_no ?? data.reference ?? params.orderId
  ).slice(0, 128);
  const externalRefNo =
    typeof data.external_ref_no === 'string' && data.external_ref_no.trim()
      ? data.external_ref_no.trim().slice(0, 128)
      : undefined;

  const totalAmountRaw = Number(data.total_amount ?? data.totalAmount ?? data.amount ?? cleanAmount);
  const totalAmount = Number.isFinite(totalAmountRaw) && totalAmountRaw >= 1 ? Math.round(totalAmountRaw) : cleanAmount;
  const feeAmount = Number.isFinite(Number(data.fee_amount)) ? Number(data.fee_amount) : 0;
  const uniqueCode = Number.isFinite(Number(data.unique_code)) ? Number(data.unique_code) : 0;

  const rawQrString =
    data.qr_string ??
    data.qrString ??
    data.qris ??
    data.qrisString ??
    data.qrPayload ??
    paymentObj.qr_string ??
    paymentObj.qrString;
  const qrString =
    typeof rawQrString === 'string' && rawQrString.trim().length > 0 && rawQrString.length <= 2000
      ? rawQrString.trim()
      : undefined;

  const qrImageUrl = sanitizeSafeHttpsUrl(
    data.qr_image_url ??
      data.qrImageUrl ??
      data.qrUrl ??
      data.qr_url ??
      data.qrCode ??
      paymentObj.qrImageUrl
  );

  const checkoutUrl = sanitizeSafeHttpsUrl(
    data.checkout_url ??
      data.checkoutUrl ??
      data.paymentUrl ??
      data.payment_url ??
      data.url ??
      paymentObj.checkoutUrl
  );

  const rawExpiry = data.expires_at ?? data.expiresAt ?? data.expiredAt ?? data.expired_at;
  const parsedExpiry = rawExpiry ? new Date(String(rawExpiry)).getTime() : NaN;
  const expiresAt = Number.isFinite(parsedExpiry) && parsedExpiry > Date.now() ? parsedExpiry : fallbackExpiresAt;

  const status = normalizeNeetPayStatus(data.status);

  setTrackedOrder(params.orderId, {
    orderId: params.orderId,
    providerTxId: externalRefNo || providerTxId,
    amountIdr: totalAmount,
    baseAmountIdr: cleanAmount,
    ownerId: params.ownerId,
    status,
    updatedAt: Date.now(),
  });

  return {
    orderId: params.orderId,
    providerTxId,
    externalRefNo,
    amountIdr: totalAmount,
    baseAmountIdr: cleanAmount,
    feeAmount,
    uniqueCode,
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
  const candidates = Array.from(new Set([orderId, lookupId, cached?.providerTxId || ''].filter(Boolean)));

  for (const id of candidates) {
    try {
      const res = await fetchWithRetry(
        `${checkUrl.normalized}/v1/transactions/${encodeURIComponent(id)}`,
        {
          method: 'GET',
          headers: buildNeetPayHeaders(key),
        },
        0,
        12_000
      );
      if (!res.ok) continue;
      const json = await res.json();
      const data = unwrapPayload(json);
      const status = normalizeNeetPayStatus(data.status);
      const paidAtRaw = data.paid_at ?? data.paidAt ?? data.settledAt;
      const paidAtParsed = paidAtRaw ? new Date(String(paidAtRaw)).getTime() : NaN;
      const paidAt = status === 'paid' ? (Number.isFinite(paidAtParsed) ? paidAtParsed : Date.now()) : undefined;

      if (cached) {
        cached.status = status;
        if (paidAt) cached.paidAt = paidAt;
        if (status === 'paid') cached.verifiedVia = 'api_poll';
        cached.updatedAt = Date.now();
        setTrackedOrder(orderId, cached);
      } else if (status === 'paid') {
        setTrackedOrder(orderId, {
          orderId,
          providerTxId: lookupId,
          amountIdr: Number(data.total_amount ?? data.amount ?? 0) || 0,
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
  signatureHeader?: string,
  timestampHeader?: string
): boolean {
  const { secret } = getNeetPayWebhookSecret();
  if (!secret || !signatureHeader) return false;
  const cleaned = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-fA-F0-9]{64}$/.test(cleaned)) return false;

  const providedBuf = Buffer.from(cleaned, 'hex');

  // Official NeetPay OpenAPI v1: HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
  const ts = (timestampHeader || '').trim();
  if (ts) {
    // Reject stale replay timestamps (> 5 minutes skew) when parseable
    const numericTs = Number(ts);
    const parsedMs = Number.isFinite(numericTs)
      ? numericTs < 1e12
        ? numericTs * 1000
        : numericTs
      : Date.parse(ts);
    if (Number.isFinite(parsedMs) && Math.abs(Date.now() - parsedMs) > 5 * 60_000) {
      return false;
    }
    const signedPayload = `${ts}.${rawBody.toString('utf8')}`;
    const expectedTs = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
    const expectedTsBuf = Buffer.from(expectedTs, 'hex');
    if (expectedTsBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedTsBuf, providedBuf)) {
      return true;
    }
    return false;
  }

  // Fallback compatibility when no timestamp header is sent: rawBody only
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');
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
  const orderId = String(
    data.reference ?? data.orderId ?? data.order_id ?? topObj.orderId ?? ''
  ).trim();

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
  const incomingAmount = Number(data.total_amount ?? data.amount ?? data.total ?? 0);
  const existing = trackedOrders.get(orderId);

  if (existing && incomingAmount > 0 && existing.amountIdr > 0) {
    const minAcceptable = existing.baseAmountIdr ?? existing.amountIdr;
    if (incomingAmount < minAcceptable || incomingAmount > existing.amountIdr + 1000) {
      return { ok: false, reason: 'Webhook amount mismatch.' };
    }
  }

  // Do not downgrade an already verified paid order via late/out-of-order events
  const finalStatus = existing?.status === 'paid' ? 'paid' : status;

  setTrackedOrder(orderId, {
    orderId,
    providerTxId: String(data.external_ref_no ?? data.id ?? data.transactionId ?? existing?.providerTxId ?? orderId).slice(0, 128),
    amountIdr: existing?.amountIdr || (Number.isFinite(incomingAmount) ? incomingAmount : 0),
    baseAmountIdr: existing?.baseAmountIdr,
    ownerId: existing?.ownerId || '',
    status: finalStatus,
    paidAt: finalStatus === 'paid' ? existing?.paidAt ?? Date.now() : existing?.paidAt,
    verifiedVia: finalStatus === 'paid' ? existing?.verifiedVia ?? 'webhook' : existing?.verifiedVia,
    updatedAt: Date.now(),
  });

  return { ok: true, orderId, status: finalStatus };
}

export function listVerifiedPaidOrders(): VerifiedOrderRecord[] {
  return Array.from(trackedOrders.values()).filter((r) => r.status === 'paid');
}
