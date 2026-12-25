import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  LogIn,
  Trash2,
  X,
} from 'lucide-react';
import {
  isValidPublishSlug,
  publishProjectSite,
  slugifyProjectName,
  unpublishProjectSite,
} from '../services/saasStore';
import { buildPreviewSrcDoc } from '../utils/previewBundler';
import type { BuilderProject, PublishedSite } from '../types';

interface PublishModalProps {
  open: boolean;
  project: BuilderProject;
  ownerId: string | null;
  onClose: () => void;
  onSignIn: () => void;
  onPublished: (site: PublishedSite) => void;
  onUnpublished: () => void;
}

const MAX_PUBLISH_BYTES = 395_000;

export function PublishModal({
  open,
  project,
  ownerId,
  onClose,
  onSignIn,
  onPublished,
  onUnpublished,
}: PublishModalProps) {
  const [slug, setSlug] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justPublishedSlug, setJustPublishedSlug] = useState<string | null>(null);

  const bundledHtml = useMemo(() => {
    if (!open || Object.keys(project.files).length === 0) return '';
    return buildPreviewSrcDoc(project.files, false);
  }, [open, project.files]);

  const sizeKb = useMemo(() => (bundledHtml.length / 1024).toFixed(1), [bundledHtml]);
  const exceedsLimit = bundledHtml.length > MAX_PUBLISH_BYTES;

  useEffect(() => {
    if (!open) return;
    setSlug(project.publishedSlug || slugifyProjectName(project.name));
    setError(null);
    setCopied(false);
    setConfirmUnpublish(false);
    setJustPublishedSlug(null);
  }, [open, project.id, project.name, project.publishedSlug]);

  if (!open) return null;

  const normalizedSlug = slug.trim().toLowerCase();
  const slugValid = isValidPublishSlug(normalizedSlug);
  const activeSlug = justPublishedSlug || project.publishedSlug || null;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const previewUrl = `${origin}/sites/${normalizedSlug || 'nama-aplikasi'}`;
  const liveUrl = activeSlug ? `${origin}/sites/${activeSlug}` : null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerId) {
      onSignIn();
      return;
    }
    if (!slugValid) {
      setError('Gunakan 3–64 karakter: huruf kecil, angka, dan tanda hubung (-).');
      return;
    }
    if (exceedsLimit) {
      setError('Ukuran build melebihi batas publikasi 395 KB.');
      return;
    }

    setPublishing(true);
    setError(null);
    try {
      const site = await publishProjectSite({
        ownerId,
        project,
        slug: normalizedSlug,
        html: bundledHtml,
        previousSlug: project.publishedSlug,
      });
      setJustPublishedSlug(site.slug);
      onPublished(site);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mempublikasikan proyek.');
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (!activeSlug) return;
    setUnpublishing(true);
    setError(null);
    try {
      await unpublishProjectSite(project.id, activeSlug);
      setJustPublishedSlug(null);
      setConfirmUnpublish(false);
      onUnpublished();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus publikasi.');
    } finally {
      setUnpublishing(false);
    }
  };

  const handleCopyLink = async () => {
    if (!liveUrl) return;
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Tidak dapat menyalin otomatis. Silakan salin URL dari kolom di atas.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Publikasikan aplikasi
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Terbitkan hasil build ke tautan publik yang bisa dibuka siapa saja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handlePublish} className="p-6 space-y-5">
          {!ownerId && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between gap-3">
              <p className="text-xs text-amber-800 dark:text-amber-200">
                Masuk dengan akun Google untuk mempublikasikan tautan permanen.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk</span>
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Alamat tautan (slug)
            </label>
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f131a] focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 overflow-hidden">
              <span className="pl-3 pr-1 text-xs font-mono text-slate-500 dark:text-slate-400 select-none whitespace-nowrap">
                /sites/
              </span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                  if (error) setError(null);
                }}
                maxLength={64}
                placeholder="aplikasi-saya"
                className="flex-1 py-2.5 pr-3 bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate font-mono">{previewUrl}</span>
              <span className={`font-mono tabular-nums shrink-0 ${exceedsLimit ? 'text-red-600' : ''}`}>
                {sizeKb} KB / 395 KB
              </span>
            </div>
            {slug && !slugValid && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                Slug minimal 3 karakter dan tidak boleh diawali/diakhiri tanda hubung.
              </p>
            )}
          </div>

          {liveUrl && (
            <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  {justPublishedSlug ? 'Berhasil dipublikasikan!' : 'Sedang tayang'}
                </span>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  v{Math.max(1, project.versions.length)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={liveUrl}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0f131a] border border-emerald-200 dark:border-emerald-900/60 text-xs font-mono text-slate-700 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#171b24] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Disalin' : 'Salin'}</span>
                </button>
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka</span>
                </a>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              {activeSlug && ownerId && (
                confirmUnpublish ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={unpublishing}
                      onClick={() => void handleUnpublish()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {unpublishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      <span>Ya, turunkan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnpublish(false)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmUnpublish(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus publikasi</span>
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={publishing || exceedsLimit || !bundledHtml || (Boolean(ownerId) && !slugValid)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                <span>
                  {publishing
                    ? 'Mempublikasikan...'
                    : activeSlug && normalizedSlug === activeSlug
                      ? 'Perbarui situs'
                      : 'Publikasikan'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
