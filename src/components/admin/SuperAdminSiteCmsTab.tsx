import React, { useEffect, useState } from 'react';
import jsQR from 'jsqr';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { DEFAULT_SITE_CONFIG, useSiteConfig, type SiteConfig } from '../../lib/site-config';
import { ErrorState, LoadingState } from '../States';

type CmsSection = 'banner' | 'landing' | 'pages' | 'coupons' | 'qris';

interface CouponItem {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  usedCount: number;
  maxUses: number | null;
  isActive: boolean;
}

export function SuperAdminSiteCmsTab({
  onToast,
  initialSection = 'banner',
}: {
  onToast: (kind: 'success' | 'error', text: string) => void;
  initialSection?: CmsSection;
}) {
  const { refreshSiteConfig } = useSiteConfig();
  const [section, setSection] = useState<CmsSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'fixed'>('percent');
  const [newCouponVal, setNewCouponVal] = useState('10');

  const [qrisMerchantName, setQrisMerchantName] = useState('');
  const [qrisStaticString, setQrisStaticString] = useState('');
  const [qrisWebhookSecret, setQrisWebhookSecret] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        config: SiteConfig;
        qris: { merchantName: string; staticString: string; webhookSecret: string };
        coupons: CouponItem[];
      }>('/api/admin/site-config');
      setForm({ ...DEFAULT_SITE_CONFIG, ...res.config });
      setQrisMerchantName(res.qris.merchantName || '');
      setQrisStaticString(res.qris.staticString || '');
      setQrisWebhookSecret(res.qris.webhookSecret || '');
      setCoupons(res.coupons || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat konfigurasi situs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/site-config', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await refreshSiteConfig();
      onToast('success', 'Perubahan tampilan website berhasil disimpan dan langsung aktif.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan situs.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: newCouponCode.trim(),
          discountType: newCouponType,
          discountValue: Number(newCouponVal) || 0,
        }),
      });
      setNewCouponCode('');
      onToast('success', 'Kupon promo baru berhasil dibuat.');
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membuat kupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleDecodeQrisImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error('Gagal membaca gambar QRIS.'));
        r.onload = () => resolve(String(r.result));
        r.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onerror = () => reject(new Error('Format gambar tidak valid.'));
        i.onload = () => resolve(i);
        i.src = dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia.');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        throw new Error('QR Code tidak terbaca dari gambar. Pastikan gambar jelas dan tidak terpotong.');
      }
      setQrisStaticString(decoded.data);
      onToast('success', 'QRIS berhasil di-decode! Klik "Simpan Pengaturan QRIS" untuk menerapkan.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membaca QRIS.');
    }
  };

  const handleSaveQris = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          qris_merchant_name: qrisMerchantName.trim(),
          qris_static_string: qrisStaticString.trim(),
          qris_webhook_secret: qrisWebhookSecret.trim(),
        }),
      });
      onToast('success', 'Konfigurasi QRIS Dinamis & Webhook berhasil disimpan.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan QRIS.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Memuat Kontrol Situs Super Admin..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const sections: Array<[CmsSection, string]> = [
    ['banner', 'Banner & Kontak'],
    ['landing', 'Teks Beranda (Landing)'],
    ['pages', 'Header Hub & Harga'],
    ['coupons', 'Kupon Promo'],
    ['qris', 'QRIS & Webhook'],
  ];

  return (
    <div className="space-y-5">
      <div className="card-surface p-5 bg-white">
        <h2 className="text-base font-bold text-[#25221e]">Kontrol Penuh Website (Khusus Super Admin)</h2>
        <p className="mt-1 text-xs text-[#625f5c]">
          Ubah teks halaman depan, pengumuman global, kontak WhatsApp CS, kupon promo, hingga konfigurasi QRIS tanpa perlu edit kode.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {sections.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                section === key
                  ? 'bg-[#d63826] text-white border-[#d63826]'
                  : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: BANNER & KONTAK */}
      {section === 'banner' && (
        <form onSubmit={handleSaveSiteConfig} className="card-surface p-6 bg-white space-y-5">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#25221e]">Banner Pengumuman Global (Top Bar)</h3>
            <label className="inline-flex items-center gap-2.5 text-sm text-[#25221e] cursor-pointer">
              <input
                type="checkbox"
                checked={form.announcement_enabled === 'true'}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, announcement_enabled: e.target.checked ? 'true' : 'false' }))
                }
                className="h-4 w-4 accent-[#d63826]"
              />
              <span>Tampilkan banner pengumuman di bagian atas website</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label htmlFor="cms-ann-text" className="block text-xs font-medium text-[#25221e] mb-1">
                  Teks Pengumuman
                </label>
                <input
                  id="cms-ann-text"
                  type="text"
                  value={form.announcement_text}
                  onChange={(e) => setForm((prev) => ({ ...prev, announcement_text: e.target.value }))}
                  placeholder="Contoh: Promo Paket All-in-One CPNS SKD 2026 berlaku minggu ini!"
                  className="input-field text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="cms-ann-link" className="block text-xs font-medium text-[#25221e] mb-1">
                  Tautan Tujuan (Opsional)
                </label>
                <input
                  id="cms-ann-link"
                  type="text"
                  value={form.announcement_link}
                  onChange={(e) => setForm((prev) => ({ ...prev, announcement_link: e.target.value }))}
                  placeholder="/pricing"
                  className="input-field text-sm"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#e4e4e4] space-y-3">
            <h3 className="text-sm font-bold text-[#25221e]">Footer & Kontak Bantuan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cms-footer-brand" className="block text-xs font-medium text-[#25221e] mb-1">
                  Teks Brand Footer
                </label>
                <input
                  id="cms-footer-brand"
                  type="text"
                  value={form.footer_brand}
                  onChange={(e) => setForm((prev) => ({ ...prev, footer_brand: e.target.value }))}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label htmlFor="cms-tg" className="block text-xs font-medium text-[#25221e] mb-1">
                  Username Telegram Admin (Checkout)
                </label>
                <input
                  id="cms-tg"
                  type="text"
                  value={form.support_telegram}
                  onChange={(e) => setForm((prev) => ({ ...prev, support_telegram: e.target.value }))}
                  placeholder="@sahalcha123"
                  className="input-field text-sm font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="cms-wa" className="block text-xs font-medium text-[#25221e] mb-1">
                  Nomor WhatsApp CS (format 628...)
                </label>
                <input
                  id="cms-wa"
                  type="text"
                  value={form.support_whatsapp}
                  onChange={(e) => setForm((prev) => ({ ...prev, support_whatsapp: e.target.value }))}
                  placeholder="6281234567890"
                  className="input-field text-sm font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="cms-email" className="block text-xs font-medium text-[#25221e] mb-1">
                  Email Bantuan
                </label>
                <input
                  id="cms-email"
                  type="email"
                  value={form.support_email}
                  onChange={(e) => setForm((prev) => ({ ...prev, support_email: e.target.value }))}
                  className="input-field text-sm"
                />
              </div>
            </div>
          </div>

          <button type="submit" disabled={saving} className="btn-primary text-sm cursor-pointer">
            {saving ? 'Menyimpan...' : 'Simpan Banner & Kontak'}
          </button>
        </form>
      )}

      {/* SECTION 2: LANDING PAGE COPY */}
      {section === 'landing' && (
        <form onSubmit={handleSaveSiteConfig} className="card-surface p-6 bg-white space-y-4">
          <h3 className="text-sm font-bold text-[#25221e]">Teks Halaman Depan (Landing Page)</h3>

          <div>
            <label htmlFor="cms-hero-title" className="block text-xs font-medium text-[#25221e] mb-1">
              Judul Utama (Hero Headline)
            </label>
            <input
              id="cms-hero-title"
              type="text"
              value={form.hero_title}
              onChange={(e) => setForm((prev) => ({ ...prev, hero_title: e.target.value }))}
              className="input-field text-sm"
            />
          </div>

          <div>
            <label htmlFor="cms-hero-sub" className="block text-xs font-medium text-[#25221e] mb-1">
              Deskripsi Hero
            </label>
            <textarea
              id="cms-hero-sub"
              rows={2}
              value={form.hero_subtitle}
              onChange={(e) => setForm((prev) => ({ ...prev, hero_subtitle: e.target.value }))}
              className="input-field text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cms-cta-1" className="block text-xs font-medium text-[#25221e] mb-1">
                Tombol CTA Utama
              </label>
              <input
                id="cms-cta-1"
                type="text"
                value={form.hero_cta_primary}
                onChange={(e) => setForm((prev) => ({ ...prev, hero_cta_primary: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="cms-cta-2" className="block text-xs font-medium text-[#25221e] mb-1">
                Tombol CTA Sekunder
              </label>
              <input
                id="cms-cta-2"
                type="text"
                value={form.hero_cta_secondary}
                onChange={(e) => setForm((prev) => ({ ...prev, hero_cta_secondary: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#f0efef] space-y-3">
            <div>
              <label htmlFor="cms-pillars-title" className="block text-xs font-medium text-[#25221e] mb-1">
                Judul Bagian Fitur Utama
              </label>
              <input
                id="cms-pillars-title"
                type="text"
                value={form.landing_pillars_title}
                onChange={(e) => setForm((prev) => ({ ...prev, landing_pillars_title: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="cms-pillars-sub" className="block text-xs font-medium text-[#25221e] mb-1">
                Subjudul Bagian Fitur Utama
              </label>
              <textarea
                id="cms-pillars-sub"
                rows={2}
                value={form.landing_pillars_subtitle}
                onChange={(e) => setForm((prev) => ({ ...prev, landing_pillars_subtitle: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#f0efef] space-y-3">
            <div>
              <label htmlFor="cms-bcta-title" className="block text-xs font-medium text-[#25221e] mb-1">
                Judul Ajakan Bawah (Bottom CTA)
              </label>
              <input
                id="cms-bcta-title"
                type="text"
                value={form.landing_bottom_cta_title}
                onChange={(e) => setForm((prev) => ({ ...prev, landing_bottom_cta_title: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="cms-bcta-sub" className="block text-xs font-medium text-[#25221e] mb-1">
                Deskripsi Ajakan Bawah
              </label>
              <textarea
                id="cms-bcta-sub"
                rows={2}
                value={form.landing_bottom_cta_subtitle}
                onChange={(e) => setForm((prev) => ({ ...prev, landing_bottom_cta_subtitle: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
          </div>

          <button type="submit" disabled={saving} className="btn-primary text-sm cursor-pointer">
            {saving ? 'Menyimpan...' : 'Simpan Teks Beranda'}
          </button>
        </form>
      )}

      {/* SECTION 3: HUB & PRICING HEADERS */}
      {section === 'pages' && (
        <form onSubmit={handleSaveSiteConfig} className="card-surface p-6 bg-white space-y-4">
          <h3 className="text-sm font-bold text-[#25221e]">Teks Header Halaman Hub & Paket Harga</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cms-hub-title" className="block text-xs font-medium text-[#25221e] mb-1">
                Judul Halaman Hub
              </label>
              <input
                id="cms-hub-title"
                type="text"
                value={form.hub_title}
                onChange={(e) => setForm((prev) => ({ ...prev, hub_title: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="cms-hub-active" className="block text-xs font-medium text-[#25221e] mb-1">
                Label Bagian Program Aktif
              </label>
              <input
                id="cms-hub-active"
                type="text"
                value={form.hub_active_heading}
                onChange={(e) => setForm((prev) => ({ ...prev, hub_active_heading: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cms-hub-sub" className="block text-xs font-medium text-[#25221e] mb-1">
              Deskripsi Halaman Hub
            </label>
            <input
              id="cms-hub-sub"
              type="text"
              value={form.hub_subtitle}
              onChange={(e) => setForm((prev) => ({ ...prev, hub_subtitle: e.target.value }))}
              className="input-field text-sm"
            />
          </div>

          <div>
            <label htmlFor="cms-hub-up" className="block text-xs font-medium text-[#25221e] mb-1">
              Label Bagian Program Berikutnya
            </label>
            <input
              id="cms-hub-up"
              type="text"
              value={form.hub_upcoming_heading}
              onChange={(e) => setForm((prev) => ({ ...prev, hub_upcoming_heading: e.target.value }))}
              className="input-field text-sm"
            />
          </div>

          <div className="pt-3 border-t border-[#f0efef] space-y-3">
            <div>
              <label htmlFor="cms-pr-title" className="block text-xs font-medium text-[#25221e] mb-1">
                Judul Halaman Paket & Harga
              </label>
              <input
                id="cms-pr-title"
                type="text"
                value={form.pricing_title}
                onChange={(e) => setForm((prev) => ({ ...prev, pricing_title: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="cms-pr-sub" className="block text-xs font-medium text-[#25221e] mb-1">
                Deskripsi Halaman Paket & Harga
              </label>
              <textarea
                id="cms-pr-sub"
                rows={2}
                value={form.pricing_subtitle}
                onChange={(e) => setForm((prev) => ({ ...prev, pricing_subtitle: e.target.value }))}
                className="input-field text-sm"
              />
            </div>
          </div>

          <button type="submit" disabled={saving} className="btn-primary text-sm cursor-pointer">
            {saving ? 'Menyimpan...' : 'Simpan Teks Halaman'}
          </button>
        </form>
      )}

      {/* SECTION 4: COUPONS */}
      {section === 'coupons' && (
        <div className="card-surface p-6 bg-white space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#25221e]">Kelola Kupon Promo</h3>
            <p className="text-xs text-[#625f5c] mt-0.5">
              Buat kode kupon potongan persen atau nominal tetap untuk dipakai peserta saat checkout.
            </p>
          </div>

          <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="cms-cp-code" className="block text-xs font-medium text-[#25221e] mb-1">
                Kode Kupon
              </label>
              <input
                id="cms-cp-code"
                type="text"
                required
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                placeholder="CPNS2026"
                className="input-field text-sm font-mono-num uppercase"
              />
            </div>
            <div>
              <label htmlFor="cms-cp-type" className="block text-xs font-medium text-[#25221e] mb-1">
                Tipe Potongan
              </label>
              <select
                id="cms-cp-type"
                value={newCouponType}
                onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'fixed')}
                className="input-field text-sm"
              >
                <option value="percent">Persen (%)</option>
                <option value="fixed">Nominal (Rp)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cms-cp-val" className="block text-xs font-medium text-[#25221e] mb-1">
                Nilai Diskon
              </label>
              <input
                id="cms-cp-val"
                type="number"
                min={1}
                required
                value={newCouponVal}
                onChange={(e) => setNewCouponVal(e.target.value)}
                className="input-field text-sm font-mono-num"
              />
            </div>
            <button type="submit" disabled={saving} className="btn-primary text-xs min-h-[44px] cursor-pointer">
              Buat Kupon
            </button>
          </form>

          {coupons.length === 0 ? (
            <p className="text-sm text-[#625f5c]">Belum ada kupon promo.</p>
          ) : (
            <div className="divide-y divide-[#f0efef]">
              {coupons.map((cp) => (
                <div key={cp.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono-num text-sm font-bold text-[#25221e]">
                      {cp.code} ·{' '}
                      <span className="text-[#0f766e]">
                        {cp.discountType === 'fixed' ? formatRupiah(cp.discountValue) : `${cp.discountValue}%`}
                      </span>
                    </p>
                    <p className="text-xs text-[#625f5c]">Dipakai {cp.usedCount} kali</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/coupons/${cp.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isActive: !cp.isActive }),
                        });
                        load();
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                        cp.isActive
                          ? 'bg-[#ebf5f0] text-[#0f766e] border-[#cde7dc]'
                          : 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                      }`}
                    >
                      {cp.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Hapus kupon ${cp.code}?`)) return;
                        await apiFetch(`/api/admin/coupons/${cp.id}`, { method: 'DELETE' });
                        onToast('success', `Kupon ${cp.code} dihapus.`);
                        load();
                      }}
                      className="text-xs font-semibold text-[#b91c1c] hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: QRIS & MACRODROID WEBHOOK */}
      {section === 'qris' && (
        <form onSubmit={handleSaveQris} className="card-surface p-6 bg-white space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#25221e]">Konfigurasi QRIS Dinamis & Webhook MacroDroid</h3>
            <p className="text-xs text-[#625f5c] mt-0.5">
              Mengatur merchant QRIS otomatis pada halaman checkout dan secret verifikasi otomatis dari MacroDroid.
            </p>
          </div>

          <div>
            <label htmlFor="cms-qris-merchant" className="block text-xs font-medium text-[#25221e] mb-1">
              Nama Merchant QRIS
            </label>
            <input
              id="cms-qris-merchant"
              type="text"
              value={qrisMerchantName}
              onChange={(e) => setQrisMerchantName(e.target.value)}
              className="input-field text-sm"
            />
          </div>

          <div>
            <label htmlFor="cms-qris-scan" className="block text-xs font-medium text-[#25221e] mb-1">
              Scan / Decode dari Gambar QRIS Baru (Opsional)
            </label>
            <input
              id="cms-qris-scan"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleDecodeQrisImage}
              className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
            />
          </div>

          <div>
            <label htmlFor="cms-qris-str" className="block text-xs font-medium text-[#25221e] mb-1">
              String QRIS Statis (EMVCo)
            </label>
            <textarea
              id="cms-qris-str"
              rows={3}
              value={qrisStaticString}
              onChange={(e) => setQrisStaticString(e.target.value)}
              className="input-field text-xs font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="cms-qris-secret" className="block text-xs font-medium text-[#25221e] mb-1">
              Webhook Secret MacroDroid (Header X-Webhook-Secret)
            </label>
            <input
              id="cms-qris-secret"
              type="text"
              value={qrisWebhookSecret}
              onChange={(e) => setQrisWebhookSecret(e.target.value)}
              className="input-field text-sm font-mono-num"
            />
          </div>

          <button type="submit" disabled={saving} className="btn-primary text-sm cursor-pointer">
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan QRIS'}
          </button>
        </form>
      )}
    </div>
  );
}
