import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch, getSavedReferralCode } from '../lib/api';
import { useSiteConfig } from '../lib/site-config';
import { formatRupiah } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { ErrorState, LoadingState } from '../components/States';
import { IconCheck } from '../components/Icons';

interface ProductItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  type: 'tryout_pack' | 'tryout_bundle' | 'membership' | 'all_in_one';
  price: number;
  originalPrice: number | null;
  packageQuota: number;
  durationDays: number;
  features: string[];
  isHighlighted: boolean;
}

export function PricingPage({ me }: { me: MePayload | null }) {
  const { config } = useSiteConfig();
  const [searchParams] = useSearchParams();
  const targetPackageId = searchParams.get('pkg') || undefined;
  const navigate = useNavigate();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [referralCode, setReferralCode] = useState(getSavedReferralCode());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ products: ProductItem[] }>('/api/commerce/products');
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar paket.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCheckout = async (productId: string) => {
    if (!me?.user) {
      navigate('/auth?mode=register');
      return;
    }
    setBusyId(productId);
    setCheckoutError('');
    try {
      const res = await apiFetch<{ orderId: string }>('/api/commerce/orders', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          targetPackageId: targetPackageId || undefined,
          couponCode: couponCode.trim() || undefined,
          referralCode: referralCode.trim() || undefined,
        }),
      });
      navigate(`/checkout/${res.orderId}`);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">{config.pricing_title}</h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#4a4743]">{config.pricing_subtitle}</p>
        </div>

        {me?.user && (
          <Link to="/checkout" className="btn-secondary text-sm shrink-0">
            Riwayat Pesanan Saya
          </Link>
        )}
      </div>

      {/* Coupon & Referral Bar */}
      <div className="card-surface p-5 bg-white">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="coupon-input" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#625f5c] mb-1.5">
              Kode Kupon Promo (Opsional)
            </label>
            <input
              id="coupon-input"
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Contoh: BELAJARYUK10"
              className="input-field font-mono-num uppercase"
            />
          </div>
          <div>
            <label htmlFor="ref-input" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#625f5c] mb-1.5">
              Kode Referral Affiliate (Opsional)
            </label>
            <input
              id="ref-input"
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="Otomatis terisi dari link ?ref=KODE"
              className="input-field font-mono-num uppercase"
            />
          </div>
        </div>
        {checkoutError && (
          <p className="mt-3 text-sm font-medium text-[#b91c1c]" role="alert">
            {checkoutError}
          </p>
        )}
      </div>

      {loading && <LoadingState label="Memuat pilihan paket..." />}
      {error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {products.map((prod) => (
            <div
              key={prod.id}
              className={`card-surface p-6 flex flex-col justify-between ${
                prod.isHighlighted
                  ? 'bg-[#fff6f0]/75 border-[#e8a388] md:col-span-2'
                  : 'bg-white'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c]">
                    {prod.type === 'tryout_pack'
                      ? 'Pay-per-pack Tryout'
                      : prod.type === 'tryout_bundle'
                      ? 'Bundling Tryout'
                      : prod.type === 'membership'
                      ? 'Langganan Belajar'
                      : 'Paket Lengkap'}
                  </span>
                  {prod.isHighlighted && (
                    <span className="rounded-full bg-[#ebf5f0] px-3 py-0.5 text-xs font-semibold text-[#0f766e]">
                      Paling Hemat (Tryout + Materi + Flashcard)
                    </span>
                  )}
                </div>

                <h2 className="mt-2 text-xl font-bold text-[#25221e]">{prod.name}</h2>
                <p className="mt-1.5 text-sm text-[#4a4743]">{prod.description}</p>

                <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono-num text-2xl sm:text-3xl font-bold text-[#25221e]">
                    {formatRupiah(prod.price)}
                  </span>
                  {prod.originalPrice && prod.originalPrice > prod.price && (
                    <>
                      <span className="font-mono-num text-sm text-[#625f5c] line-through">
                        {formatRupiah(prod.originalPrice)}
                      </span>
                      <span className="rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-xs font-semibold text-[#0f766e] font-mono-num">
                        Hemat {formatRupiah(prod.originalPrice - prod.price)}
                      </span>
                    </>
                  )}
                </div>

                <ul className="mt-4 space-y-2 text-sm text-[#3a3733]">
                  {prod.features.map((f, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <IconCheck className="w-4 h-4 text-[#00b48a] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-[#e4e4e4]">
                <button
                  type="button"
                  disabled={busyId === prod.id}
                  onClick={() => handleCheckout(prod.id)}
                  className={prod.isHighlighted ? 'btn-primary w-full sm:w-auto px-6' : 'btn-dark w-full'}
                >
                  {busyId === prod.id ? 'Membuat tagihan QRIS...' : `Checkout ${prod.name}`}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
