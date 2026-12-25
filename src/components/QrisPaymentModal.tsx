import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import type { PaymentOrder, UserProfile } from '../types';
import { formatRupiah } from '../types';
import {
  adminFulfillPaymentOrder,
  markPaymentOrderExpired,
  safeIdToken,
} from '../services/saasStore';

interface QrisPaymentModalProps {
  open: boolean;
  order: PaymentOrder | null;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onOrderUpdated: (order: PaymentOrder) => void;
  onFulfilled?: () => void;
}

export function QrisPaymentModal({
  open,
  order,
  firebaseUser,
  userProfile,
  onClose,
  onOrderUpdated,
  onFulfilled,
}: QrisPaymentModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);

  // Render crisp scannable QRIS code from qrString using qrcode library
  useEffect(() => {
    if (!open || !order) {
      setQrDataUrl('');
      return;
    }
    if (order.qrString) {
      QRCode.toDataURL(order.qrString, {
        width: 300,
        margin: 2,
        color: { dark: '#111110', light: '#ffffff' },
      })
        .then((url) => setQrDataUrl(url))
        .catch(() => setQrDataUrl(''));
    } else if (order.qrImageUrl) {
      setQrDataUrl(order.qrImageUrl);
    } else {
      setQrDataUrl('');
    }
  }, [open, order]);

  // Live countdown timer
  useEffect(() => {
    if (!open || !order || order.status !== 'pending') {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.floor((order.expiresAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0 && order.status === 'pending') {
        void markPaymentOrderExpired(order.id);
        onOrderUpdated({ ...order, status: 'expired' });
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open, order, onOrderUpdated]);

  const checkStatus = useCallback(
    async (silent = false) => {
      if (!order || !firebaseUser || order.status === 'paid' || order.status === 'expired') return;
      if (!silent) setChecking(true);
      try {
        const token = await safeIdToken(firebaseUser);
        if (!token) return;
        const qs = order.providerTxId
          ? `?providerTxId=${encodeURIComponent(order.providerTxId)}`
          : '';
        const res = await fetch(`/api/payments/status/${encodeURIComponent(order.id)}${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          status: 'pending' | 'paid' | 'expired' | 'failed';
          paidAt?: number;
          message?: string;
        };
        if (data.message) setStatusMessage(data.message);

        if (data.status === 'paid') {
          let nextOrder: PaymentOrder = {
            ...order,
            status: 'paid',
            paidAt: data.paidAt ?? Date.now(),
          };
          // If the signed-in user is an admin testing their own order, atomically fulfill in Firestore immediately
          if (
            userProfile &&
            (userProfile.role === 'super_admin' || userProfile.role === 'admin') &&
            !order.fulfilled
          ) {
            await adminFulfillPaymentOrder(userProfile, nextOrder);
            nextOrder = { ...nextOrder, fulfilled: true };
            onFulfilled?.();
          }
          onOrderUpdated(nextOrder);
        } else if (data.status === 'expired' || data.status === 'failed') {
          onOrderUpdated({ ...order, status: data.status });
        }
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [firebaseUser, onFulfilled, onOrderUpdated, order, userProfile]
  );

  // Gentle auto-poll every 6s while modal is open and pending
  useEffect(() => {
    if (!open || !order || order.status !== 'pending') return;
    const timer = window.setInterval(() => {
      void checkStatus(true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [open, order, checkStatus]);

  if (!open || !order) return null;

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const formattedCountdown = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const copyOrderId = async () => {
    try {
      await navigator.clipboard.writeText(order.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-white dark:bg-[#141619] border border-[#111110]/15 dark:border-white/15 rounded-2xl shadow-2xl overflow-hidden text-[#111110] dark:text-[#f4f3ee]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#111110]/10 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#2f4bff] dark:text-[#c6ff3d]" />
            <div>
              <h2 className="text-sm font-bold">Pembayaran QRIS</h2>
              <p className="text-[11px] text-[#111110]/55 dark:text-[#f4f3ee]/55">
                {order.targetName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#f6f5f0] dark:hover:bg-white/10 cursor-pointer"
            aria-label="Tutup modal QRIS"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {order.status === 'paid' ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <h3 className="text-lg font-bold">Pembayaran QRIS berhasil</h3>
              <p className="text-xs text-[#111110]/65 dark:text-[#f4f3ee]/65 max-w-xs mx-auto leading-relaxed">
                {order.fulfilled
                  ? order.orderType === 'subscription'
                    ? `Paket ${order.targetName} sudah aktif dan ${order.creditsToGrant.toLocaleString('id-ID')} kredit bonus telah ditambahkan.`
                    : `${order.creditsToGrant.toLocaleString('id-ID')} kredit top-up sudah langsung masuk ke saldo akunmu.`
                  : 'Pembayaranmu sudah terverifikasi oleh NeetPay! Pesanan segera diaktifkan oleh sistem admin.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#c6ff3d] text-[#111110] cursor-pointer"
              >
                Selesai
              </button>
            </div>
          ) : order.status === 'expired' || order.status === 'failed' ? (
            <div className="py-6 text-center space-y-3">
              <XCircle className="w-12 h-12 text-red-500 mx-auto" />
              <h3 className="text-lg font-bold">
                {order.status === 'expired' ? 'Tagihan QRIS kedaluwarsa' : 'Pembayaran gagal'}
              </h3>
              <p className="text-xs text-[#111110]/65 dark:text-[#f4f3ee]/65 max-w-xs mx-auto">
                Silakan tutup jendela ini dan buat transaksi QRIS baru untuk melanjutkan pembelian.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#111110] text-white dark:bg-white dark:text-[#111110] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-3 bg-[#f6f5f0] dark:bg-[#0c0d0e] rounded-xl px-4 py-3 border border-[#111110]/10 dark:border-white/10">
                <div>
                  <p className="text-[11px] text-[#111110]/55 dark:text-[#f4f3ee]/55">Total bayar pas</p>
                  <p className="text-xl font-extrabold tabular-nums">
                    {formatRupiah(order.amountIdr)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#111110]/55 dark:text-[#f4f3ee]/55">Berlaku</p>
                  <p className="text-sm font-mono font-bold tabular-nums text-[#2f4bff] dark:text-[#c6ff3d]">
                    {formattedCountdown}
                  </p>
                </div>
              </div>

              {/* QR Display */}
              <div className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-[#111110]/15">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Kode QRIS ${order.id}`}
                    className="w-56 h-56 object-contain"
                  />
                ) : (
                  <div className="w-56 h-56 flex flex-col items-center justify-center text-center p-4 text-slate-600 gap-2">
                    <QrCode className="w-10 h-10 opacity-40" />
                    <p className="text-xs">
                      QR code tersedia di halaman checkout NeetPay.
                    </p>
                  </div>
                )}
                <p className="mt-2 text-[11px] text-slate-600 font-medium text-center">
                  Pindai pakai BCA, Livin, BRImo, GoPay, OVO, DANA, ShopeePay, atau aplikasi QRIS lainnya.
                </p>
              </div>

              {/* Order Meta */}
              <div className="flex items-center justify-between gap-2 text-xs text-[#111110]/65 dark:text-[#f4f3ee]/65">
                <span className="truncate font-mono">ID: {order.id}</span>
                <button
                  type="button"
                  onClick={() => void copyOrderId()}
                  className="inline-flex items-center gap-1 hover:text-[#2f4bff] dark:hover:text-[#c6ff3d] cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>

              {statusMessage && (
                <p className="text-xs text-center text-[#111110]/70 dark:text-[#f4f3ee]/70">
                  {statusMessage}
                </p>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void checkStatus(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#2f4bff] hover:bg-[#233ee0] text-white cursor-pointer disabled:opacity-60"
                >
                  {checking ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>{checking ? 'Mengecek NeetPay...' : 'Cek Status Pembayaran'}</span>
                </button>

                {order.checkoutUrl && (
                  <a
                    href={order.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-[#111110]/15 dark:border-white/15 hover:bg-[#f6f5f0] dark:hover:bg-white/10"
                  >
                    <span>Buka halaman checkout NeetPay</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
