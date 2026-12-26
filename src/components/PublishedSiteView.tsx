import { useEffect, useState } from 'react';
import { ArrowLeft, Globe, Loader2 } from 'lucide-react';
import { fetchPublishedSite } from '../services/saasStore';
import type { PublishedSite } from '../types';

interface PublishedSiteViewProps {
  slug: string;
}

export function PublishedSiteView({ slug }: PublishedSiteViewProps) {
  const [site, setSite] = useState<PublishedSite | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchPublishedSite(slug)
      .then((result) => {
        if (!active) return;
        if (!result) {
          setSite(null);
          setError('Situs ini tidak ditemukan atau sudah tidak dipublikasikan.');
        } else {
          setSite(result);
          document.title = result.title || 'Published Site';
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Gagal memuat situs yang dipublikasikan. Coba muat ulang halaman.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen w-screen flex flex-col items-center justify-center bg-[#fafafb] dark:bg-[#0b0d11] text-slate-600 dark:text-slate-300 gap-3">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
        <p className="text-sm font-medium">Memuat situs...</p>
      </div>
    );
  }

  if (error || !site) {
    return (
      <div className="min-h-screen w-screen flex items-center justify-center p-6 bg-[#fafafb] dark:bg-[#0b0d11] text-slate-900 dark:text-slate-100">
        <div className="max-w-md w-full bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
              Situs tidak tersedia
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {error || `Alamat "/sites/${slug}" tidak ditemukan.`}
            </p>
          </div>
          <a
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-blue-600 text-white hover:opacity-90 transition-opacity"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke NgeeVibe</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-white">
      <iframe
        title={site.title}
        srcDoc={site.html}
        // Omit allow-same-origin intentionally so published HTML cannot access Builder's origin or auth session
        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
        className="w-full h-full border-0 bg-white block"
      />
    </div>
  );
}
