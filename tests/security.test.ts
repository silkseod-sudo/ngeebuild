import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  checkRateLimit,
  sanitizeErrorMessage,
  validateSafeBaseUrl,
} from '../server/aiGateway.ts';
import {
  recordWebhookPaidEvent,
  updateRuntimeNeetPayConfig,
  verifyNeetPayWebhookSignature,
} from '../server/neetpay.ts';
import { buildPreviewSrcDoc } from '../src/utils/previewBundler.ts';

test('validateSafeBaseUrl blocks HTTP, credentials, loopback, private IPv4/IPv6, and obfuscated IPs', () => {
  assert.equal(validateSafeBaseUrl('https://api.example.com/v1').valid, true);
  assert.equal(validateSafeBaseUrl('http://api.example.com/v1').valid, false);
  assert.equal(validateSafeBaseUrl('https://user:pass@api.example.com').valid, false);
  assert.equal(validateSafeBaseUrl('https://127.0.0.1/admin').valid, false);
  assert.equal(validateSafeBaseUrl('https://localhost:3000').valid, false);
  assert.equal(validateSafeBaseUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateSafeBaseUrl('https://10.0.0.5').valid, false);
  assert.equal(validateSafeBaseUrl('https://192.168.1.1').valid, false);
  assert.equal(validateSafeBaseUrl('https://172.16.0.1').valid, false);
  assert.equal(validateSafeBaseUrl('https://100.64.0.1').valid, false);
  assert.equal(validateSafeBaseUrl('https://[::1]/').valid, false);
  assert.equal(validateSafeBaseUrl('https://[fd00::1]/').valid, false);
  assert.equal(validateSafeBaseUrl('https://[::ffff:127.0.0.1]/').valid, false);
  assert.equal(validateSafeBaseUrl('https://2130706433/').valid, false);
  assert.equal(validateSafeBaseUrl('https://0x7f000001/').valid, false);
});

test('sanitizeErrorMessage redacts API keys and bearer tokens', () => {
  const msg = sanitizeErrorMessage(
    new Error('Auth failed with Bearer super_secret_token, sk-abcdefghij12345, AIzaSyTestKey1234567890, np_live_abcdef123456789')
  );
  assert.ok(!msg.includes('super_secret_token'));
  assert.ok(!msg.includes('sk-abcdefghij12345'));
  assert.ok(!msg.includes('AIzaSyTestKey1234567890'));
  assert.ok(!msg.includes('np_live_abcdef123456789'));
});

test('checkRateLimit enforces sliding window threshold', () => {
  const key = `test-rl-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2).allowed, true);
  assert.equal(checkRateLimit(key, 2).allowed, true);
  const third = checkRateLimit(key, 2);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSec >= 1);
});

test('verifyNeetPayWebhookSignature enforces HMAC, replay timestamp window, and rejects tampering', () => {
  const secret = 'whsec_test_secret_1234567890';
  updateRuntimeNeetPayConfig({ webhookSecret: secret });
  const body = Buffer.from(JSON.stringify({ event: 'transaction.paid', reference: 'ORD_SEC_1', amount: 25000 }));
  const nowSec = String(Math.floor(Date.now() / 1000));
  const validTsSig = crypto.createHmac('sha256', secret).update(`${nowSec}.${body.toString('utf8')}`).digest('hex');
  assert.equal(verifyNeetPayWebhookSignature(body, validTsSig, nowSec), true);

  // Reject stale replay timestamp (> 5 minutes old)
  const staleSec = String(Math.floor(Date.now() / 1000) - 600);
  const staleSig = crypto.createHmac('sha256', secret).update(`${staleSec}.${body.toString('utf8')}`).digest('hex');
  assert.equal(verifyNeetPayWebhookSignature(body, staleSig, staleSec), false);

  // Reject rawBody fallback signature when timestamp header is present
  const rawOnlySig = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyNeetPayWebhookSignature(body, rawOnlySig, nowSec), false);
  // Valid rawBody fallback when no timestamp header is sent
  assert.equal(verifyNeetPayWebhookSignature(body, rawOnlySig, ''), true);

  // Clean up runtime secret
  updateRuntimeNeetPayConfig({ clearWebhookSecret: true });
});

test('recordWebhookPaidEvent rejects amount mismatch and prevents paid downgrade', () => {
  const orderId = `ORD_UNIT_${Date.now()}`;
  const paid = recordWebhookPaidEvent({
    event: 'transaction.paid',
    data: { reference: orderId, amount: 50000, status: 'paid' },
  });
  assert.equal(paid.ok, true);
  assert.equal(paid.status, 'paid');

  // Amount mismatch must be rejected
  const badAmt = recordWebhookPaidEvent({
    event: 'transaction.paid',
    data: { reference: orderId, amount: 1000, status: 'paid' },
  });
  assert.equal(badAmt.ok, false);

  // Late expired event must NOT downgrade a paid order
  const downgrade = recordWebhookPaidEvent({
    event: 'transaction.expired',
    data: { reference: orderId, amount: 50000, status: 'expired' },
  });
  assert.equal(downgrade.ok, true);
  assert.equal(downgrade.status, 'paid');
});

test('buildPreviewSrcDoc escapes inline </script and </style tags', () => {
  const html = buildPreviewSrcDoc(
    {
      'index.html': '<!doctype html><html><head><link rel="stylesheet" href="styles.css" /></head><body><script src="app.js"></script></body></html>',
      'styles.css': 'body::after { content: "</style><script>evil()</script>"; }',
      'app.js': 'const s = "</script><img src=x onerror=alert(1)>";',
    },
    false
  );
  assert.ok(!html.includes('</style><script>evil()</script>'));
  assert.ok(!html.includes('</script><img src=x onerror=alert(1)>'));
  assert.ok(html.includes('<\\/style>'));
  assert.ok(html.includes('<\\/script>'));
});

test('injectBridgeIntoHtml injects sandbox storage polyfill after importmap', async () => {
  const { injectBridgeIntoHtml } = await import('../src/utils/previewBundler.ts');
  const input =
    '<!doctype html><html><head><title>App</title><script type="importmap">{"imports":{"react":"https://esm.sh/react@19.0.1"}}</script></head><body><script type="module">console.log(1)</script></body></html>';
  const out = injectBridgeIntoHtml(input);
  const mapIdx = out.indexOf('type="importmap"');
  const polyIdx = out.indexOf('makeMemoryStorage');
  const modIdx = out.indexOf('type="module"');
  assert.ok(mapIdx > -1 && polyIdx > mapIdx && modIdx > polyIdx);
  assert.ok(out.includes('localStorage'));
  assert.ok(out.includes('pushState'));
});
