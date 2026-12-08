import React, { useEffect, useState } from 'react';
import jsQR from 'jsqr';
import { apiFetch } from '../../lib/api';
import { useSiteConfig } from '../../lib/site-config';
import { ErrorState, LoadingState } from '../States';

export function AdminQrisTab({
  onToast,
}: {
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const { refreshSiteConfig } = useSiteConfig();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [merchantName, setMerchantName] = useState('');
  const [staticString, setStaticString] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [supportTelegram, setSupportTelegram] = useState('@sahalcha123');
  const [supportWhatsapp, setSupportWhatsapp] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ settings: Record<string, string> }>('/api/admin/settings');
      setMerchantName(res.settings.qris_merchant_name || '');
      setStaticString(res.settings.qris_static_string || '');
      setWebhookSecret(res.settings.qris_webhook_secret || '');
      setSupportTelegram(
        res.settings.site_support_telegram !== undefined ? res.settings.site_support_telegram : '@sahalcha123'
      );
      setSupportWhatsapp(res.settings.site_support_whatsapp || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat konfigurasi QRIS.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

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
      setStaticString(decoded.data);
      onToast('success', 'QRIS berhasil di-decode! Klik "Simpan Konfigurasi QRIS" untuk menerapkan.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membaca QRIS.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          qris_merchant_name: merchantName.trim(),
          qris_static_string: staticString.trim(),
          qris_webhook_secret: webhookSecret.trim(),
          site_support_telegram: supportTelegram.trim(),
          site_support_whatsapp: supportWhatsapp.trim(),
        }),
      });
      await refreshSiteConfig();
      onToast('success', 'Konfigurasi QRIS Dinamis & Kontak Admin berhasil disimpan.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi QRIS.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Memuat konfigurasi QRIS Dinamis..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <form onSubmit={handleSave} className="card-surface p-6 bg-white space-y-5 max-w-3xl">
      <div>
        <h2 className="text-base font-bold text-[#25221e]">Pengaturan QRIS Dinamis & Webhook MacroDroid</h2>
        <p className="mt-1 text-xs text-[#625f5c]">
          Atur merchant QRIS yang muncul di halaman checkout peserta. Upload gambar QRIS baru untuk otomatis membaca string EMVCo, lalu simpan.
        </p>
      </div>

      <div>
        <label htmlFor="qris-tab-merchant" className="block text-xs font-medium text-[#25221e] mb-1">
          Nama Merchant QRIS
        </label>
        <input
          id="qris-tab-merchant"
          type="text"
          value={merchantName}
          onChange={(e) => setMerchantName(e.target.value)}
          placeholder="Contoh: ESHA DIGITAL SOLUTION"
          className="input-field text-sm"
        />
      </div>

      <div>
        <label htmlFor="qris-tab-scan" className="block text-xs font-medium text-[#25221e] mb-1">
          Upload / Scan Gambar QRIS Baru (Otomatis Decode)
        </label>
        <input
          id="qris-tab-scan"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleDecodeQrisImage}
          className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
        />
      </div>

      <div>
        <label htmlFor="qris-tab-string" className="block text-xs font-medium text-[#25221e] mb-1">
          String QRIS Statis (EMVCo)
        </label>
        <textarea
          id="qris-tab-string"
          rows={3}
          value={staticString}
          onChange={(e) => setStaticString(e.target.value)}
          placeholder="00020101021126..."
          className="input-field text-xs font-mono-num"
        />
      </div>

      <div>
        <label htmlFor="qris-tab-secret" className="block text-xs font-medium text-[#25221e] mb-1">
          Webhook Secret MacroDroid (Header X-Webhook-Secret)
        </label>
        <input
          id="qris-tab-secret"
          type="text"
          value={webhookSecret}
          onChange={(e) => setWebhookSecret(e.target.value)}
          placeholder="by_qris_wh_..."
          className="input-field text-sm font-mono-num"
        />
        <p className="mt-1.5 text-[11px] text-[#625f5c]">
          Endpoint Webhook: <code className="font-mono-num text-[#25221e]">{window.location.origin}/api/commerce/webhook/qris-notify</code>
        </p>
      </div>

      <div className="pt-4 border-t border-[#e4e4e4] space-y-3">
        <div>
          <h3 className="text-sm font-bold text-[#25221e]">Kontak Admin di Halaman Checkout</h3>
          <p className="text-xs text-[#625f5c] mt-0.5">
            Tampil pada halaman pembayaran QRIS agar peserta bisa langsung menghubungi Admin untuk konfirmasi verifikasi manual.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="qris-tab-tg" className="block text-xs font-medium text-[#25221e] mb-1">
              Username Telegram Admin
            </label>
            <input
              id="qris-tab-tg"
              type="text"
              value={supportTelegram}
              onChange={(e) => setSupportTelegram(e.target.value)}
              placeholder="@sahalcha123"
              className="input-field text-sm font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="qris-tab-wa" className="block text-xs font-medium text-[#25221e] mb-1">
              Nomor WhatsApp Admin (Opsional, format 628...)
            </label>
            <input
              id="qris-tab-wa"
              type="text"
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              placeholder="6281234567890"
              className="input-field text-sm font-mono-num"
            />
          </div>
        </div>
      </div>

      <button type="submit" disabled={saving} className="btn-primary text-sm min-h-[42px] px-5 cursor-pointer">
        {saving ? 'Menyimpan...' : 'Simpan Konfigurasi QRIS & Kontak'}
      </button>
    </form>
  );
}
