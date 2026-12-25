import JSZip from 'jszip';
import type { BuilderProject } from '../types';
import { buildPreviewSrcDoc } from './previewBundler';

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

export async function exportProjectAsZip(project: BuilderProject): Promise<void> {
  const zip = new JSZip();

  for (const [filePath, content] of Object.entries(project.files)) {
    zip.file(filePath, content);
  }

  if (!project.files['README.md']) {
    const readme = `# ${project.name}\n\n${project.description}\n\n## Run locally\n\nOpen \`index.html\` directly in your browser, or serve this folder with any static server:\n\n\`\`\`bash\nnpx serve .\n\`\`\`\n`;
    zip.file('README.md', readme);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${slugify(project.name)}.zip`);
}

export function exportProjectAsStandaloneHtml(project: BuilderProject): void {
  const html = buildPreviewSrcDoc(project.files, false);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${slugify(project.name)}.html`);
}
