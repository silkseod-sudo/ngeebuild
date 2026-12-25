import JSZip from 'jszip';
import type { BuilderProject } from '../types';
import { buildPreviewSrcDoc, isReactTsProject } from './previewBundler';

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ngeevibe-project'
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildMinimalPackageJson(project: BuilderProject): string {
  const deps: Record<string, string> = {
    react: '^19.0.1',
    'react-dom': '^19.0.1',
  };
  const combined = Object.values(project.files).join('\n');
  if (/from\s+['"]lucide-react['"]/.test(combined)) deps['lucide-react'] = '^0.546.0';
  if (/from\s+['"]recharts['"]/.test(combined)) deps.recharts = '^3.1.2';
  if (/from\s+['"]clsx['"]/.test(combined)) deps.clsx = '^2.1.1';
  if (/from\s+['"]tailwind-merge['"]/.test(combined)) deps['tailwind-merge'] = '^2.6.0';
  if (/from\s+['"]date-fns['"]/.test(combined)) deps['date-fns'] = '^4.1.0';
  if (/from\s+['"]framer-motion['"]/.test(combined)) deps['framer-motion'] = '^12.0.0';
  if (/from\s+['"]zod['"]/.test(combined)) deps.zod = '^3.24.2';
  const usesThree = /from\s+['"]three['"]|three\/addons/.test(combined);
  if (usesThree) deps.three = '^0.184.0';
  if (/from\s+['"]lil-gui['"]/.test(combined)) deps['lil-gui'] = '^0.21.0';

  const devDeps: Record<string, string> = {
    '@types/react': '^19.0.0',
    '@types/react-dom': '^19.0.0',
    '@vitejs/plugin-react': '^4.3.4',
    typescript: '^5.7.0',
    vite: '^6.0.0',
  };
  if (usesThree) {
    devDeps['@types/three'] = '^0.184.0';
  }

  return JSON.stringify(
    {
      name: slugify(project.name),
      private: true,
      version: '0.1.0',
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'vite build',
        preview: 'vite preview',
      },
      dependencies: deps,
      devDependencies: devDeps,
    },
    null,
    2
  );
}

const MINIMAL_TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      target: 'ES2022',
      useDefineForClassFields: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      skipLibCheck: true,
      moduleResolution: 'bundler',
      allowImportingTsExtensions: true,
      isolatedModules: true,
      moduleDetection: 'force',
      noEmit: true,
      jsx: 'react-jsx',
      strict: true,
    },
    include: ['src'],
  },
  null,
  2
);

const MINIMAL_VITE_CONFIG = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
`;

export async function exportProjectAsZip(project: BuilderProject): Promise<void> {
  const zip = new JSZip();
  const isReactTs = isReactTsProject(project.files);

  for (const [filePath, content] of Object.entries(project.files)) {
    zip.file(filePath, content);
  }

  if (isReactTs) {
    if (!project.files['package.json']) {
      zip.file('package.json', buildMinimalPackageJson(project));
    }
    if (!project.files['tsconfig.json']) {
      zip.file('tsconfig.json', MINIMAL_TSCONFIG);
    }
    if (!project.files['vite.config.ts'] && !project.files['vite.config.js']) {
      zip.file('vite.config.ts', MINIMAL_VITE_CONFIG);
    }
    if (!project.files['README.md']) {
      const readme = `# ${project.name}\n\n${project.description}\n\n## Menjalankan secara lokal (React + TypeScript + Vite)\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\nUntuk build produksi:\n\n\`\`\`bash\nnpm run build\n\`\`\`\n`;
      zip.file('README.md', readme);
    }
  } else if (!project.files['README.md']) {
    const readme = `# ${project.name}\n\n${project.description}\n\n## Run locally\n\nOpen \`index.html\` directly in your browser, or serve this folder with any static server:\n\n\`\`\`bash\nnpx serve .\n\`\`\`\n`;
    zip.file('README.md', readme);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${slugify(project.name)}.zip`);
}

export function exportProjectAsStandaloneHtml(
  project: BuilderProject,
  compiledHtml?: string
): void {
  const html = compiledHtml || buildPreviewSrcDoc(project.files, false);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${slugify(project.name)}.html`);
}
