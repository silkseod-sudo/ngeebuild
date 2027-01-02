import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  LogIn,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  fetchCustomDomainBySlug,
  isValidCustomDomain,
  isValidPublishSlug,
  markCustomDomainVerified,
  normalizeCustomDomain,
  publishProjectSite,
  removeCustomDomain,
  saveCustomDomain,
  slugifyProjectName,
  unpublishProjectSite,
  verifyCustomDomainDns,
} from '../services/saasStore';
import { buildPreviewSrcDoc, isReactTsProject } from '../utils/previewBundler';
import type {
  BuilderProject,
  CustomDomainRecord,
  DomainVerifyResponse,
  PublishedSite,
} from '../types';

interface PublishModalProps {
  open: boolean;
  project: BuilderProject;
  ownerId: string | null;
  firebaseUser?: User | null;
  onClose: () => void;
  onSignIn: () => void;
  onPublished: (site: PublishedSite) => void;
  onUnpublished: () => void;
  onCustomDomainChanged?: (domain: string | undefined) => void;
}

const MAX_PUBLISH_BYTES = 395_000;

export function PublishModal({
  open,
  project,
  ownerId,
  firebaseUser,
  onClose,
  onSignIn,
  onPublished,
  onUnpublished,
  onCustomDomainChanged,
}: PublishModalProps) {
  const [slug, setSlug] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justPublishedSlug, setJustPublishedSlug] = useState<string | null>(null);

  // Custom domain state
  const [domainInput, setDomainInput] = useState('');
  const [domainRecord, setDomainRecord] = useState<CustomDomainRecord | null>(null);
  const [loadingDomain, setLoadingDomain] = useState(false);
  const [savingDomain, setSavingDomain] = useState(false);
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [removingDomain, setRemovingDomain] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<DomainVerifyResponse | null>(null);

  const isReactTs = useMemo(() => isReactTsProject(project.files), [project.files]);
  const [compiledReactHtml, setCompiledReactHtml] = useState<string>('');
  const [compilingBundle, setCompilingBundle] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !isReactTs || Object.keys(project.files).length === 0) {
      setCompiledReactHtml('');
      setCompilingBundle(false);
      setBundleError(null);
      return;
    }
    let active = true;
    setCompilingBundle(true);
    setBundleError(null);
    fetch('/api/preview/bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: project.files }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          html?: string;
          error?: string;
          diagnostics?: string[];
        };
        if (!active) return;
        if (!res.ok || !data.html) {
          setCompiledReactHtml('');
          setBundleError(
            data.error ||
              data.diagnostics?.[0] ||
              'Gagal mengompilasi proyek React + TypeScript sebelum publikasi.'
          );
        } else {
          setCompiledReactHtml(data.html);
          setBundleError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        setCompiledReactHtml('');
        setBundleError(err instanceof Error ? err.message : 'Gagal menghubungi server bundler.');
      })
      .finally(() => {
        if (active) setCompilingBundle(false);
      });
    return () => {
      active = false;
    };
  }, [open, isReactTs, project.files]);

  const bundledHtml = useMemo(() => {
    if (!open || Object.keys(project.files).length === 0) return '';
    if (isReactTs) return compiledReactHtml;
    return buildPreviewSrcDoc(project.files, false);
  }, [open, isReactTs, compiledReactHtml, project.files]);

  const sizeKb = useMemo(() => (bundledHtml.length / 1024).toFixed(1), [bundledHtml]);
  const exceedsLimit = bundledHtml.length > MAX_PUBLISH_BYTES;

  const activeSlug = justPublishedSlug || project.publishedSlug || null;

  useEffect(() => {
    if (!open) return;
    setSlug(project.publishedSlug || slugifyProjectName(project.name));
    setError(null);
    setCopied(false);
    setCopiedField(null);
    setConfirmUnpublish(false);
    setJustPublishedSlug(null);
    setDomainError(null);
    setVerifyResult(null);
  }, [open, project.id, project.name, project.publishedSlug]);

  useEffect(() => {
    if (!open || !ownerId || !activeSlug) {
      setDomainRecord(null);
      setDomainInput(project.customDomain || '');
      return;
    }
    let active = true;
    setLoadingDomain(true);
    fetchCustomDomainBySlug(ownerId, activeSlug)
      .then((rec) => {
        if (!active) return;
        setDomainRecord(rec);
        setDomainInput(rec?.domain || project.customDomain || '');
      })
      .catch(() => {
        if (active) setDomainRecord(null);
      })
      .finally(() => {
        if (active) setLoadingDomain(false);
      });
    return () => {
      active = false;
    };
  }, [open, ownerId, activeSlug, project.customDomain]);

  if (!open) return null;

  const normalizedSlug = slug.trim().toLowerCase();
  const slugValid = isValidPublishSlug(normalizedSlug);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const platformHost = typeof window !== 'undefined' ? window.location.hostname : 'app.ngeevibe.id';
  const previewUrl = `${origin}/sites/${normalizedSlug || 'nama-aplikasi'}`;
  const liveUrl = activeSlug ? `${origin}/sites/${activeSlug}` : null;

  const cleanDomainInput = normalizeCustomDomain(domainInput);
  const domainInputValid = isValidCustomDomain(cleanDomainInput);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      setDomainError('Tidak dapat menyalin otomatis. Silakan salin manual.');
    }
  };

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
      if (domainRecord) {
        await removeCustomDomain(domainRecord.domain, activeSlug).catch(() => undefined);
        setDomainRecord(null);
        setDomainInput('');
        onCustomDomainChanged?.(undefined);
      }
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

  const handleSaveDomain = async () => {
    if (!ownerId || !activeSlug) return;
    if (!domainInputValid) {
      setDomainError('Masukkan domain yang valid (contoh: app.brandkamu.com).');
      return;
    }
    setSavingDomain(true);
    setDomainError(null);
    setVerifyResult(null);
    try {
      const rec = await saveCustomDomain({
        ownerId,
        projectId: project.id,
        slug: activeSlug,
        domain: cleanDomainInput,
        previousDomain: domainRecord?.domain,
      });
      setDomainRecord(rec);
      setDomainInput(rec.domain);
      onCustomDomainChanged?.(rec.domain);
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Gagal menyimpan domain kustom.');
    } finally {
      setSavingDomain(false);
    }
  };

  const handleVerifyDomain = async () => {
    if (!domainRecord || !firebaseUser || !activeSlug) return;
    setVerifyingDomain(true);
    setDomainError(null);
    try {
      const res = await verifyCustomDomainDns(
        firebaseUser,
        domainRecord.domain,
        domainRecord.verificationToken
      );
      setVerifyResult(res);
      if (res.verified) {
        await markCustomDomainVerified(domainRecord.domain, activeSlug, project.id);
        setDomainRecord((prev) =>
          prev ? { ...prev, status: 'verified', verifiedAt: Date.now() } : prev
        );
      }
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Gagal memeriksa DNS domain.');
    } finally {
      setVerifyingDomain(false);
    }
  };

  const handleRemoveDomain = async () => {
    if (!domainRecord || !activeSlug) return;
    setRemovingDomain(true);
    setDomainError(null);
    setVerifyResult(null);
    try {
      await removeCustomDomain(domainRecord.domain, activeSlug);
      setDomainRecord(null);
      setDomainInput('');
      onCustomDomainChanged?.(undefined);
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Gagal melepas domain kustom.');
    } finally {
      setRemovingDomain(false);
    }
  };

  const targetHostForDns = verifyResult?.targetHost || platformHost;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Publikasikan aplikasi
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Terbitkan ke tautan publik atau hubungkan domain kustommu sendiri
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

        <form onSubmit={handlePublish} className="p-6 space-y-5 overflow-y-auto flex-1">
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
            {isReactTs && compilingBundle && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-blue-600 dark:text-cyan-400">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Mengompilasi bundle React + TypeScript siap tayang...</span>
              </p>
            )}
            {isReactTs && bundleError && (
              <p className="mt-2 text-[11px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg px-2.5 py-2 break-words">
                {bundleError}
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

          {/* Custom Domain Section */}
          {activeSlug && ownerId && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Domain kustom
                  </h3>
                </div>
                {domainRecord && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono font-medium ${
                      domainRecord.status === 'verified'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {domainRecord.status === 'verified' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {domainRecord.status === 'verified' ? 'Terverifikasi' : 'Menunggu DNS'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => {
                    setDomainInput(e.target.value);
                    if (domainError) setDomainError(null);
                  }}
                  placeholder="app.domainkamu.com"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f131a] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  disabled={savingDomain || loadingDomain || !cleanDomainInput}
                  onClick={() => void handleSaveDomain()}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-cyan-500 dark:text-slate-950 text-white hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {savingDomain ? 'Menyimpan...' : domainRecord ? 'Ubah' : 'Simpan'}
                </button>
              </div>

              {loadingDomain && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Memuat konfigurasi domain...
                </p>
              )}

              {domainRecord && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0f131a] border border-slate-200 dark:border-slate-800 space-y-3">
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Tambahkan 2 record DNS berikut di penyedia domainmu (Cloudflare, Niagahoster, Domainesia, Namecheap, dll):
                  </p>

                  <div className="space-y-2 text-[11px] font-mono">
                    {/* CNAME record */}
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-blue-600 dark:text-cyan-400">
                          CNAME · {domainRecord.domain}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyText('cname', targetHostForDns)}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          {copiedField === 'cname' ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedField === 'cname' ? 'Disalin' : 'Salin'}</span>
                        </button>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 break-all">
                        Target: {targetHostForDns}
                      </p>
                    </div>

                    {/* TXT record */}
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-blue-600 dark:text-cyan-400">
                          TXT · _ngeevibe.{domainRecord.domain}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText('txt', `ngeevibe-verify=${domainRecord.verificationToken}`)
                          }
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          {copiedField === 'txt' ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedField === 'txt' ? 'Disalin' : 'Salin'}</span>
                        </button>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 break-all">
                        Value: ngeevibe-verify={domainRecord.verificationToken}
                      </p>
                    </div>
                  </div>

                  {verifyResult && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                        verifyResult.verified
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <p className="font-medium">{verifyResult.message}</p>
                      <p className="font-mono text-[10px] opacity-85">
                        CNAME: {verifyResult.cnameMatched ? 'Cocok' : 'Belum'} · TXT:{' '}
                        {verifyResult.txtMatched ? 'Cocok' : 'Belum'}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={verifyingDomain || !firebaseUser}
                      onClick={() => void handleVerifyDomain()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {verifyingDomain ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>{verifyingDomain ? 'Mengecek DNS...' : 'Verifikasi DNS'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={removingDomain}
                      onClick={() => void handleRemoveDomain()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{removingDomain ? 'Melepas...' : 'Lepas domain'}</span>
                    </button>
                  </div>
                </div>
              )}

              {domainError && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{domainError}</p>
              )}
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
                disabled={
                  publishing ||
                  compilingBundle ||
                  Boolean(bundleError) ||
                  exceedsLimit ||
                  !bundledHtml ||
                  (Boolean(ownerId) && !slugValid)
                }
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
