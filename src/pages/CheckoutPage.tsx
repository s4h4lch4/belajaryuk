import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { apiFetch } from '../lib/api';
import { useSiteConfig } from '../lib/site-config';
import { formatDateTimeId, formatRupiah } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';

interface OrderDetail {
  id: string;
  orderCode: string;
  productName: string;
  productType?: string;
  productDescription?: string;
  basePrice: number;
  discountAmount: number;
  uniqueCode: number;
  finalAmount: number;
  couponCode: string | null;
  referralCode: string | null;
  proofKey: string | null;
  status: 'pending_payment' | 'pending_verification' | 'paid' | 'rejected';
  rejectReason: string | null;
  createdAt: number;
}

const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  pending_payment: { label: 'Menunggu Pembayaran', cls: 'bg-[#fdf0e4] text-[#9a3412]' },
  pending_verification: { label: 'Menunggu Verifikasi Admin', cls: 'bg-[#eff6ff] text-[#0f66ae]' },
  paid: { label: 'Lunas / Aktif', cls: 'bg-[#ebf5f0] text-[#0f766e]' },
  rejected: { label: 'Ditolak', cls: 'bg-[#fef2f2] text-[#b91c1c]' },
};

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const maxWidth = 900;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Browser tidak mendukung kompresi gambar.'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getPurchasedDestination(productType?: string): { path: string; label: string } {
  switch (productType) {
    case 'tryout_pack':
    case 'tryout_bundle':
      return { path: '/cpns/tryout', label: 'Halaman Tryout CAT BKN' };
    case 'membership':
      return { path: '/cpns/materi', label: 'Halaman Belajar Materi' };
    case 'all_in_one':
      return { path: '/cpns', label: 'Dashboard CPNS SKD 2026' };
    default:
      return { path: '/cpns', label: 'Ruang Belajar CPNS' };
  }
}

export function CheckoutPage({ me, onRefreshMe }: { me: MePayload | null; onRefreshMe: () => Promise<void> }) {
  const { orderId } = useParams<{ orderId?: string }>();
  const navigate = useNavigate();
  const { config } = useSiteConfig();
  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [qris, setQris] = useState<{ merchantName: string; dynamicPayload: string | null } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedConfirm, setCopiedConfirm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!me?.user) {
      setLoading(false);
      return;
    }
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      if (orderId) {
        const res = await apiFetch<{
          order: OrderDetail;
          qris: { merchantName: string; dynamicPayload: string | null };
        }>(`/api/commerce/orders/${orderId}`);
        setOrder(res.order);
        setQris(res.qris);
        if (res.qris.dynamicPayload) {
          const url = await QRCode.toDataURL(res.qris.dynamicPayload, {
            width: 280,
            margin: 2,
            color: { dark: '#1e293b', light: '#ffffff' },
          });
          setQrDataUrl(url);
        } else {
          setQrDataUrl(null);
        }
        if (res.order.status === 'paid') {
          onRefreshMe();
        }
      } else {
        const res = await apiFetch<{ orders: OrderDetail[] }>('/api/commerce/orders');
        setOrders(res.orders);
      }
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : 'Gagal memuat data pesanan.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [orderId, me?.user, onRefreshMe]);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-poll every 5 seconds while waiting for MacroDroid auto-verification
  useEffect(() => {
    if (!orderId || !order || (order.status !== 'pending_payment' && order.status !== 'pending_verification')) {
      return;
    }
    const timer = window.setInterval(() => {
      load(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [orderId, order?.status, load]);

  // Auto-redirect to purchased destination once payment is verified
  useEffect(() => {
    if (!orderId || order?.status !== 'paid') {
      setRedirectCountdown(null);
      return;
    }
    const dest = getPurchasedDestination(order.productType);
    setRedirectCountdown(3);
    const interval = window.setInterval(() => {
      setRedirectCountdown((prev) => {
        if (prev === null || prev <= 1) {
          window.clearInterval(interval);
          navigate(dest.path, { replace: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [orderId, order?.status, order?.productType, navigate]);

  if (!me?.user) {
    return (
      <EmptyState
        title="Masuk untuk melihat halaman Checkout"
        description="Riwayat pesanan QRIS dan status verifikasi tersimpan pada akunmu."
        action={<Link to="/auth" className="btn-primary">Masuk Akun</Link>}
      />
    );
  }

  if (loading) return <LoadingState label="Menyiapkan QRIS Dinamis..." />;
  if (error) return <ErrorState message={error} onRetry={() => load()} />;

  // Order History List View (/checkout)
  if (!orderId) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#25221e]">Riwayat Pesanan Saya</h1>
            <p className="mt-1 text-sm text-[#4a4743]">Pantau status pembayaran QRIS dan verifikasi paketmu.</p>
          </div>
          <Link to="/pricing" className="btn-primary text-sm">
            Beli Paket Baru
          </Link>
        </div>

        {orders.length === 0 ? (
          <EmptyState
            title="Belum ada pesanan"
            description="Pilih paket tryout atau langganan belajar untuk mulai bertransaksi dengan QRIS Dinamis."
            action={<Link to="/pricing" className="btn-primary">Lihat Paket & Harga</Link>}
          />
        ) : (
          <div className="space-y-3">
            {orders.map((o) => {
              const st = STATUS_LABELS[o.status] || STATUS_LABELS.pending_payment;
              return (
                <Link
                  key={o.id}
                  to={`/checkout/${o.id}`}
                  className="card-surface p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#c9c7c5] transition-colors"
                >
                  <div>
                    <p className="font-mono-num text-xs text-[#625f5c]">
                      {o.orderCode} · {formatDateTimeId(o.createdAt)}
                    </p>
                    <h2 className="mt-1 font-semibold text-[#25221e]">{o.productName}</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-bold text-[#25221e]">{formatRupiah(o.finalAmount)}</span>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (!order) return null;
  const st = STATUS_LABELS[order.status] || STATUS_LABELS.pending_payment;

  const handleCopyNominal = () => {
    navigator.clipboard.writeText(String(order.finalAmount));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadMsg('');
    try {
      const proofDataUrl = await compressImageToDataUrl(file);
      await apiFetch(`/api/commerce/orders/${order.id}/proof`, {
        method: 'POST',
        body: JSON.stringify({ proofDataUrl }),
      });
      setUploadMsg('Bukti transfer berhasil dikirim. Menunggu verifikasi Admin.');
      await load();
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : 'Gagal mengirim bukti transfer.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono-num text-xs font-semibold text-[#625f5c]">ORDER {order.orderCode}</p>
          <h1 className="text-2xl font-bold text-[#25221e] mt-0.5">Pembayaran QRIS Dinamis</h1>
        </div>
        <span className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
      </div>

      {order.status === 'paid' && (() => {
        const dest = getPurchasedDestination(order.productType);
        return (
          <div className="rounded-xl border border-[#cde7dc] bg-[#ebf5f0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#0f766e]">Pembayaran Terverifikasi dan Akses Aktif</h2>
              <p className="mt-1 text-sm text-[#0f766e]">
                Paket <strong>{order.productName}</strong> sudah aktif di akunmu.
                {redirectCountdown !== null && redirectCountdown > 0 && (
                  <> Mengalihkan otomatis ke <strong>{dest.label}</strong> dalam {redirectCountdown} detik...</>
                )}
              </p>
            </div>
            <Link to={dest.path} className="btn-primary text-sm shrink-0">
              Buka {dest.label}
            </Link>
          </div>
        );
      })()}

      {order.status === 'rejected' && (
        <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-5" role="alert">
          <h2 className="text-base font-bold text-[#b91c1c]">Verifikasi Ditolak</h2>
          <p className="mt-1 text-sm text-[#7f1d1d]">
            Alasan Admin: {order.rejectReason || 'Bukti transfer tidak sesuai.'} Kamu dapat mengirim ulang bukti transfer di bawah ini.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left: Dynamic QRIS with Auto-Filled Amount */}
        <div className="md:col-span-6 card-surface p-6 bg-white text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#0f766e]">
            QRIS Otomatis (Nominal Terisi)
          </p>
          <p className="mt-1 text-sm font-semibold text-[#25221e]">{qris?.merchantName}</p>

          <div className="mt-4 flex justify-center">
            {qrDataUrl ? (
              <div className="p-3 rounded-xl border border-[#e4e4e4] bg-white inline-block">
                <img
                  src={qrDataUrl}
                  alt={`QRIS Dinamis ${formatRupiah(order.finalAmount)}`}
                  width={260}
                  height={260}
                  className="w-[240px] h-[240px]"
                />
              </div>
            ) : (
              <div className="w-[240px] h-[240px] rounded-xl border border-dashed border-[#c9c7c5] bg-[#f9f7f6] flex flex-col items-center justify-center p-4 text-xs text-[#625f5c]">
                <p className="font-semibold text-[#25221e]">QRIS belum dikonfigurasi</p>
                <p className="mt-1">Admin perlu menyimpan string QRIS di Admin Console &gt; Pengaturan.</p>
              </div>
            )}
          </div>

          <p className="mt-4 text-xs text-[#4a4743] leading-relaxed">
            Scan menggunakan GoPay, DANA, OVO, ShopeePay, atau Mobile Banking. Nominal{' '}
            <strong className="font-mono-num text-[#25221e]">{formatRupiah(order.finalAmount)}</strong> akan terisi otomatis dan status berubah lunas dalam beberapa detik setelah pembayaran berhasil.
          </p>
        </div>

        {/* Right: Exact Amount + Auto Check + Fallback Proof Upload */}
        <div className="md:col-span-6 space-y-4">
          <div className="card-surface p-5 bg-white space-y-3">
            <h2 className="text-base font-semibold text-[#25221e]">{order.productName}</h2>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#4a4743]">
                <span>Harga Paket</span>
                <span className="font-mono-num">{formatRupiah(order.basePrice)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-[#0f766e]">
                  <span>Diskon ({order.couponCode || order.referralCode})</span>
                  <span className="font-mono-num">-{formatRupiah(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4a4743]">
                <span>Kode Unik (Auto-Verify)</span>
                <span className="font-mono-num font-semibold">+{order.uniqueCode}</span>
              </div>
              <div className="pt-2.5 mt-2 border-t border-[#e4e4e4] flex items-center justify-between">
                <span className="font-semibold text-[#25221e]">Total Bayar</span>
                <span className="font-mono-num text-xl font-bold text-[#d63826]">
                  {formatRupiah(order.finalAmount)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={handleCopyNominal} className="btn-secondary flex-1 text-xs">
                {copied ? 'Nominal Disalin' : `Salin (${order.finalAmount})`}
              </button>
              <button type="button" onClick={() => load()} className="btn-primary flex-1 text-xs">
                Cek Status Bayar
              </button>
            </div>

            {order.status === 'pending_payment' && (
              <p className="text-[11px] text-[#625f5c] text-center">
                Halaman ini memeriksa status pembayaran otomatis setiap 5 detik.
              </p>
            )}
          </div>

          {/* Contact Admin for Manual Verification */}
          {order.status !== 'paid' && (() => {
            const tgClean = (config.support_telegram || '').trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//i, '');
            const waClean = (config.support_whatsapp || '').replace(/[^0-9]/g, '');
            const confirmText = `Halo Admin BelajarYuk, saya sudah melakukan pembayaran QRIS.\nKode Order: ${order.orderCode}\nPaket: ${order.productName}\nNominal: ${formatRupiah(order.finalAmount)}\nEmail Akun: ${me.user?.email || '-'}\nMohon bantuannya untuk verifikasi ya.`;

            const handleCopyConfirm = () => {
              navigator.clipboard.writeText(confirmText);
              setCopiedConfirm(true);
              setTimeout(() => setCopiedConfirm(false), 2500);
            };

            return (
              <div className="card-surface p-5 bg-[#fff6f0]/65 border-[#f2d0be] space-y-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#9a3412]">
                    Konfirmasi Pembayaran ke Admin
                  </p>
                  <p className="mt-1 text-xs text-[#4a4743] leading-relaxed">
                    Sudah transfer QRIS? Kirim bukti transfer dan kode order{' '}
                    <strong className="font-mono-num text-[#25221e]">{order.orderCode}</strong> ke Admin agar paketmu segera diaktifkan secara manual.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  {tgClean && (
                    <a
                      href={`https://t.me/${tgClean}?text=${encodeURIComponent(confirmText)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary flex-1 text-xs min-h-[42px]"
                    >
                      Chat Telegram (@{tgClean})
                    </a>
                  )}
                  {waClean && (
                    <a
                      href={`https://wa.me/${waClean}?text=${encodeURIComponent(confirmText)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-dark flex-1 text-xs min-h-[42px]"
                    >
                      Chat WhatsApp Admin
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCopyConfirm}
                  className="btn-secondary w-full text-xs min-h-[38px] cursor-pointer"
                >
                  {copiedConfirm ? 'Pesan Konfirmasi Disalin' : 'Salin Format Pesan Konfirmasi'}
                </button>
              </div>
            );
          })()}

          {order.status !== 'paid' && (
            <div className="card-surface p-5 bg-white space-y-3">
              <button
                type="button"
                onClick={() => setShowManualFallback((v) => !v)}
                className="text-xs font-semibold text-[#0f66ae] hover:underline text-left"
              >
                {showManualFallback
                  ? 'Sembunyikan form upload bukti manual'
                  : 'Sudah bayar lebih dari 2 menit tapi belum otomatis aktif? Upload bukti transfer'}
              </button>

              {(showManualFallback || order.status === 'rejected' || order.status === 'pending_verification') && (
                <div className="space-y-2.5 pt-2 border-t border-[#e4e4e4]">
                  <label htmlFor="proof-upload" className="block text-xs font-semibold text-[#25221e]">
                    Upload Bukti Transfer Cadangan (JPG / PNG)
                  </label>
                  <input
                    id="proof-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    onChange={handleUploadProof}
                    className="block w-full text-xs text-[#4a4743] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
                  />
                  {uploading && <p className="text-xs text-[#625f5c]">Mengompresi dan mengirim bukti...</p>}
                  {uploadMsg && <p className="text-xs font-medium text-[#0f766e]">{uploadMsg}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
