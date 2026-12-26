import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFirestoreActionError,
  getUtf8ByteLength,
  isValidCustomDomain,
  isValidPublishSlug,
  MAX_PUBLISH_BYTES,
  normalizeCustomDomain,
  slugifyProjectName,
} from '../src/utils/publishUtils.ts';
import { buildPreviewSrcDoc } from '../src/utils/previewBundler.ts';
import { bundleVirtualReactProject } from '../server/reactBundler.ts';

test('slugifyProjectName generates deterministic valid slugs for short, Unicode, or empty names', () => {
  assert.equal(slugifyProjectName('Arena Kristal 3D'), 'arena-kristal-3d');
  assert.equal(slugifyProjectName('a'), 'a-app');
  assert.equal(slugifyProjectName('   '), 'aplikasi-saya');
  assert.equal(slugifyProjectName('🚀🔥'), 'aplikasi-saya');
  assert.equal(isValidPublishSlug(slugifyProjectName('A')), true);
  assert.equal(isValidPublishSlug(slugifyProjectName('')), true);
});

test('isValidPublishSlug and isValidCustomDomain enforce Firestore rules constraints', () => {
  assert.equal(isValidPublishSlug('ab'), false);
  assert.equal(isValidPublishSlug('-abc'), false);
  assert.equal(isValidPublishSlug('abc-'), false);
  assert.equal(isValidPublishSlug('my-game-3d'), true);

  assert.equal(normalizeCustomDomain('HTTPS://App.BrandKamu.com/path:443'), 'app.brandkamu.com');
  assert.equal(isValidCustomDomain('app.brandkamu.com'), true);
  assert.equal(isValidCustomDomain('localhost'), false);
  assert.equal(isValidCustomDomain('192.168.1.1'), false);
  assert.equal(isValidCustomDomain('site.local'), false);
});

test('getUtf8ByteLength accurately measures multi-byte UTF-8 payloads against MAX_PUBLISH_BYTES', () => {
  const ascii = 'a'.repeat(100);
  const emoji = '🚀'.repeat(100);
  assert.equal(getUtf8ByteLength(ascii), 100);
  assert.equal(getUtf8ByteLength(emoji), 400);
  assert.equal(MAX_PUBLISH_BYTES, 395_000);
});

test('formatFirestoreActionError converts raw handleFirestoreError JSON blobs into clear Indonesian messages', () => {
  const permErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'published_sites/test-app',
      authInfo: { userId: 'u1', emailVerified: false },
    })
  );
  const formattedUnverified = formatFirestoreActionError(permErr, 'Gagal');
  assert.ok(formattedUnverified.includes('belum terverifikasi'));
  assert.ok(!formattedUnverified.includes('{'));

  const offlineErr = new Error(
    JSON.stringify({
      error: 'Failed to get document because the client is offline.',
      operationType: 'get',
      path: 'published_sites/test-app',
    })
  );
  const formattedOffline = formatFirestoreActionError(offlineErr, 'Gagal');
  assert.ok(formattedOffline.includes('offline'));
});

test('buildPreviewSrcDoc(..., false) includes sandbox runtime storage shim without builder inspector bridge', () => {
  const html = buildPreviewSrcDoc(
    {
      'index.html': '<!doctype html><html><head><title>App</title></head><body><div id="app"></div></body></html>',
    },
    false
  );
  assert.ok(html.includes('data-source="sandbox-runtime-shim"'));
  assert.ok(html.includes('localStorage'));
  assert.ok(!html.includes('builder:console'));
  assert.ok(!html.includes('builder:element-selected'));
});

test('bundleVirtualReactProject with minify: true produces compact HTML and includes sandbox shim', async () => {
  const files = {
    'index.html': '<!doctype html><html><head><title>Game 3D</title></head><body><div id="root"></div></body></html>',
    'src/App.tsx':
      'export default function App() { const veryLongDescriptiveVariableName = "Arena"; return <main className="p-6">{veryLongDescriptiveVariableName}</main>; }',
    'src/main.tsx':
      "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };

  const unminified = await bundleVirtualReactProject(files, { minify: false });
  const minified = await bundleVirtualReactProject(files, { minify: true });

  assert.equal(unminified.ok, true);
  assert.equal(minified.ok, true);
  assert.ok(minified.html && unminified.html);
  assert.ok(minified.html.length < unminified.html.length);
  assert.ok(minified.html.includes('localStorage'));
  assert.ok(!minified.html.includes('builder:console'));
});
