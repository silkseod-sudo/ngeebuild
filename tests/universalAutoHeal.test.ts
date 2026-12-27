import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoHealProjectFiles,
  bundleVirtualReactProject,
  checkFilesSyntax,
} from '../server/reactBundler.ts';
import {
  planAutomaticTaskSplitting,
  resolveModelTokenBudget,
} from '../server/promptContextOptimizer.ts';
import { analyzeRequirements } from '../server/builderEngine.ts';

test('autoHealProjectFiles recovers static-web missing index.html from CSS/JS or alternate HTML', () => {
  const fromAssets = autoHealProjectFiles(
    {
      'styles.css': 'body { margin: 0; background: #111; }',
      'app.js': 'console.log("ready");',
    },
    { targetStack: 'static-web', title: 'Landing Page' }
  );
  assert.ok(fromAssets.addedPaths.includes('index.html'));
  assert.ok(fromAssets.files['index.html'].includes('styles.css'));
  assert.ok(fromAssets.files['index.html'].includes('app.js'));

  const fromAltHtml = autoHealProjectFiles(
    { 'home.html': '<!doctype html><html><body><h1>Halo</h1></body></html>' },
    { targetStack: 'static-web' }
  );
  assert.ok(fromAltHtml.addedPaths.includes('index.html'));
  assert.ok(fromAltHtml.files['index.html'].includes('<h1>Halo</h1>'));
});

test('autoHealProjectFiles recovers React web app missing App.tsx/main.tsx from real pages with tab navigation', async () => {
  const partialWebApp: Record<string, string> = {
    'src/pages/DashboardPage.tsx': `export function DashboardPage() { return <section><h1>Dashboard</h1></section>; }`,
    'src/pages/SettingsPage.tsx': `export default function SettingsPage() { return <section><h2>Settings</h2></section>; }`,
    'src/types.ts': `export interface User { id: string; name: string; }`,
  };

  const healed = autoHealProjectFiles(partialWebApp, {
    targetStack: 'react-ts',
    title: 'Admin Console',
  });
  assert.ok(healed.addedPaths.includes('src/App.tsx'));
  assert.ok(healed.addedPaths.includes('src/main.tsx'));
  assert.equal(healed.files['src/pages/DashboardPage.tsx'], partialWebApp['src/pages/DashboardPage.tsx']);
  assert.equal(healed.files['src/pages/SettingsPage.tsx'], partialWebApp['src/pages/SettingsPage.tsx']);

  const syntax = checkFilesSyntax(healed.files);
  assert.equal(syntax.errors.length, 0, syntax.errors.join('; '));

  const bundled = await bundleVirtualReactProject(healed.files);
  assert.equal(bundled.ok, true, bundled.diagnostics.join('; '));
});

test('autoHealProjectFiles fixes case mismatches, missing barrels, default/named mismatches, and three/addons .js extensions', async () => {
  const brokenApp: Record<string, string> = {
    'index.html': `<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>`,
    'src/index.css': `body { margin: 0; }`,
    'src/main.tsx': `import { createRoot } from 'react-dom/client';
import App from './App';
createRoot(document.getElementById('root')!).render(<App />);`,
    'src/App.tsx': `import Header from './components/header';
import { Footer } from './components/Footer';
import { HomePage, AboutPage } from './pages';
export function App() {
  return <div><Header /><HomePage /><AboutPage /><Footer /></div>;
}`,
    'src/components/Header.tsx': `export function Header() { return <header>Header</header>; }`,
    'src/components/Footer.tsx': `export default function Footer() { return <footer>Footer</footer>; }`,
    'src/pages/HomePage.tsx': `export function HomePage() { return <main>Home</main>; }`,
    'src/pages/AboutPage.tsx': `export default function AboutPage() { return <main>About</main>; }`,
    'src/game/sceneHelper.ts': `import { OrbitControls } from 'three/addons/controls/OrbitControls';
export const hasControls = Boolean(OrbitControls);`,
  };

  const preBundle = await bundleVirtualReactProject(brokenApp);
  assert.equal(preBundle.ok, false);

  const healed = autoHealProjectFiles(brokenApp, { targetStack: 'react-ts' });
  assert.ok(healed.addedPaths.includes('src/pages/index.ts'), 'Expected missing barrel src/pages/index.ts');
  assert.ok(healed.files['src/App.tsx'].includes("'./components/Header'"), 'Expected case mismatch fix');
  assert.ok(healed.files['src/components/Header.tsx'].includes('export default Header;'));
  assert.ok(healed.files['src/components/Footer.tsx'].includes('export { Footer };'));
  assert.ok(healed.files['src/App.tsx'].includes('export default App;'));
  assert.ok(healed.files['src/game/sceneHelper.ts'].includes("'three/addons/controls/OrbitControls.js'"));

  const bundled = await bundleVirtualReactProject(healed.files);
  assert.equal(bundled.ok, true, bundled.diagnostics.join('; '));
});

test('autoHealProjectFiles never fabricates missing leaf modules', async () => {
  const brokenLeaf: Record<string, string> = {
    'src/main.tsx': `import { createRoot } from 'react-dom/client';
import App from './App';
createRoot(document.getElementById('root')!).render(<App />);`,
    'src/App.tsx': `import { MissingThing } from './doesNotExist';
export default function App() { return <div>{String(MissingThing)}</div>; }`,
  };

  const healed = autoHealProjectFiles(brokenLeaf, { targetStack: 'react-ts' });
  assert.equal(healed.addedPaths.includes('src/doesNotExist.ts'), false);
  const bundled = await bundleVirtualReactProject(healed.files);
  assert.equal(bundled.ok, false);
});

test('non-game web/app task splitting is entry-first', () => {
  const bigWebPrompt = `
    Bangun web app SaaS ERP multi-cabang lengkap:
    - Autentikasi user multi-role (admin, kasir, gudang) dengan manajemen profil
    - Dashboard analitik penjualan real-time dengan grafik tren harian/bulanan dan filter tanggal
    - Modul inventori stok produk, kategori, supplier, purchase order, dan notifikasi stok menipis
    - Modul kasir POS dengan keranjang belanja, diskon, pajak, cetak struk, dan riwayat transaksi
    - Manajemen pelanggan CRM, laporan laba rugi export CSV, pengaturan cabang, dan shift karyawan
    - Responsif penuh mobile, tablet, desktop dengan localStorage persistence
  `;
  const reqs = analyzeRequirements({
    prompt: bigWebPrompt,
    currentFiles: {},
    recommendedStack: 'react-ts',
    stackReason: 'SaaS ERP',
  });
  const budget = resolveModelTokenBudget({ providerId: 'bankai', modelId: 'qwen2.5-coder-7b' });
  const split = planAutomaticTaskSplitting({
    prompt: bigWebPrompt,
    optimizedPrompt: bigWebPrompt,
    requirements: reqs,
    budget,
    hasExistingFiles: false,
  });

  assert.equal(split.shouldSplit, true);
  assert.equal(split.stages[0].scope, 'foundation');
  assert.ok(split.stages[0].targetPatterns.includes('src/main.tsx'));
  assert.ok(split.stages[0].targetPatterns.includes('src/App.tsx'));
});
