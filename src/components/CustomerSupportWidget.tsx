import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Headphones,
  MessageCircle,
  Settings,
  X,
} from 'lucide-react';
import { buildWhatsappUrl, formatWhatsappDisplay } from '../types';

interface CustomerSupportWidgetProps {
  whatsappNumber: string;
  supportHours?: string;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

export function CustomerSupportWidget({
  whatsappNumber,
  supportHours,
  isAdmin,
  onOpenAdmin,
}: CustomerSupportWidgetProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const formattedNumber = formatWhatsappDisplay(whatsappNumber);
  const waUrl = buildWhatsappUrl(
    whatsappNumber,
    'Halo CS NgeeVibe, saya ingin bertanya seputar platform NgeeVibe.'
  );

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const handleCopy = async () => {
    if (!formattedNumber) return;
    try {
      await navigator.clipboard.writeText(formattedNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  return (
    <div ref={containerRef} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Customer Service NgeeVibe"
          className="w-[310px] sm:w-[330px] rounded-2xl border border-slate-900/12 dark:border-[#38bdf8]/22 bg-white/95 dark:bg-[#0c111a]/95 backdrop-blur-xl shadow-2xl shadow-slate-950/20 dark:shadow-black/60 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#0f172a] via-[#10203a] to-[#0b2a36] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                <Headphones className="w-4 h-4 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">Customer Service</p>
                <p className="text-[11px] font-mono text-cyan-200/80 flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${waUrl ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  />
                  <span>{waUrl ? 'WhatsApp Resmi' : 'Menunggu Nomor WA'}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel CS"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3.5 text-xs">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Ada kendala saat build, top-up kredit QRIS, atau domain kustom? Tim CS kami siap bantu lewat WhatsApp.
            </p>

            {waUrl ? (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070a10] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Nomor WhatsApp CS
                    </p>
                    <p className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                      {formattedNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111622] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 transition-colors cursor-pointer shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>

                {supportHours && (
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-[#3178c6] dark:text-[#00e5ff] shrink-0" />
                    <span>{supportHours}</span>
                  </div>
                )}

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Chat di WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              </>
            ) : (
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2.5">
                <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                  Nomor WhatsApp CS belum diatur. Masukkan nomor WA CS melalui{' '}
                  <strong className="font-semibold">Panel Admin → Pengaturan</strong> agar tombol chat aktif.
                </p>
                {isAdmin && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenAdmin();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-[#00e5ff] text-white dark:text-[#07090d] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Atur Nomor WA di Admin</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Tutup Customer Service' : 'Hubungi Customer Service via WhatsApp'}
        className="group inline-flex items-center gap-2.5 h-12 px-4 rounded-2xl border border-slate-900/12 dark:border-emerald-400/35 bg-[#0f172a] dark:bg-[#0c111a]/95 text-white shadow-xl shadow-slate-950/25 dark:shadow-black/60 hover:border-emerald-400/60 hover:-translate-y-0.5 transition-all cursor-pointer backdrop-blur-md"
      >
        <span className="relative flex items-center justify-center">
          <MessageCircle className="w-5 h-5 text-emerald-400" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#0f172a] dark:ring-[#0c111a]" />
        </span>
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
          {open ? 'Tutup CS' : 'CS WhatsApp'}
        </span>
      </button>
    </div>
  );
}
