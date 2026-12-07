import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import jsQR from 'jsqr';
import { apiFetch } from '../lib/api';
import { formatDateTimeId, formatRupiah } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';

type AdminTab = 'overview' | 'orders' | 'packages' | 'content' | 'affiliates' | 'settings';

interface QcPreview {
  valid: boolean;
  issues: Array<{ rule: string; severity: 'error' | 'warning'; message: string }>;
  summary: {
    packageNumber: number;
    title: string;
    tier: string;
    totalQuestions: number;
    counts: { TWK: number; TIU: number; TKP: number };
    figuralCount: number;
    svgPreviews: Array<{ number: number; subTopic: string; questionSvg: string | null; optionSvgs: Array<{ key: string; svg: string }> }>;
  } | null;
}

export function AdminPage({ me }: { me: MePayload | null }) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Overview
  const [overview, setOverview] = useState<{
    metrics: Record<string, number>;
    waitlistByProgram: Array<{ programId: string; title: string; count: number }>;
  } | null>(null);

  // Orders
  const [orders, setOrders] = useState<Array<Record<string, any>>>([]);
  // Packages
  const [packages, setPackages] = useState<Array<Record<string, any>>>([]);
  const [pkgPayload, setPkgPayload] = useState<unknown>(null);
  const [pkgQc, setPkgQc] = useState<QcPreview | null>(null);
  const [pkgImportMsg, setPkgImportMsg] = useState('');
  const [pkgBusy, setPkgBusy] = useState(false);

  // Content (Materials & Flashcards)
  const [materials, setMaterials] = useState<Array<Record<string, any>>>([]);
  const [decks, setDecks] = useState<Array<Record<string, any>>>([]);
  const [contentMsg, setContentMsg] = useState('');

  // Affiliates & Withdrawals
  const [affiliates, setAffiliates] = useState<Array<Record<string, any>>>([]);
  const [withdrawals, setWithdrawals] = useState<Array<Record<string, any>>>([]);

  // Settings, Products, Coupons, Users
  const [settingsData, setSettingsData] = useState<{
    settings: Record<string, string>;
    products: Array<Record<string, any>>;
    coupons: Array<Record<string, any>>;
    users: Array<Record<string, any>>;
  } | null>(null);

  const [qrisMerchantName, setQrisMerchantName] = useState('');
  const [qrisStaticString, setQrisStaticString] = useState('');
  const [qrisWebhookSecret, setQrisWebhookSecret] = useState('');
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'fixed'>('percent');
  const [newCouponVal, setNewCouponVal] = useState('10');
  const [settingsMsg, setSettingsMsg] = useState('');

  const loadTab = async (targetTab: AdminTab) => {
    if (!me?.user || me.user.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (targetTab === 'overview') {
        const res = await apiFetch<typeof overview>('/api/admin/overview');
        setOverview(res);
      } else if (targetTab === 'orders') {
        const res = await apiFetch<{ orders: Array<Record<string, any>> }>('/api/admin/orders');
        setOrders(res.orders);
      } else if (targetTab === 'packages') {
        const res = await apiFetch<{ packages: Array<Record<string, any>> }>('/api/admin/packages');
        setPackages(res.packages);
      } else if (targetTab === 'content') {
        const [mRes, fRes] = await Promise.all([
          apiFetch<{ materials: Array<Record<string, any>> }>('/api/admin/materials'),
          apiFetch<{ decks: Array<Record<string, any>> }>('/api/admin/flashcards'),
        ]);
        setMaterials(mRes.materials);
        setDecks(fRes.decks);
      } else if (targetTab === 'affiliates') {
        const res = await apiFetch<{ affiliates: Array<Record<string, any>>; withdrawals: Array<Record<string, any>> }>('/api/admin/affiliates');
        setAffiliates(res.affiliates);
        setWithdrawals(res.withdrawals);
      } else if (targetTab === 'settings') {
        const res = await apiFetch<NonNullable<typeof settingsData>>('/api/admin/settings');
        setSettingsData(res);
        setQrisMerchantName(res.settings.qris_merchant_name || '');
        setQrisStaticString(res.settings.qris_static_string || '');
        setQrisWebhookSecret(res.settings.qris_webhook_secret || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data Admin Console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab, me?.user?.id]);

  if (!me?.user || me.user.role !== 'admin') {
    return (
      <EmptyState
        title="Halaman Khusus Admin BelajarYuk"
        description="Masuk menggunakan akun dengan role admin (sesuai ADMIN_EMAIL di konfigurasi server) untuk mengelola verifikasi QRIS, upload JSON bank soal/materi/flashcard, dan affiliate."
        action={<Link to="/hub" className="btn-secondary">Kembali ke Hub</Link>}
      />
    );
  }

  // Package JSON Upload + Auto-QC
  const handlePackageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPkgImportMsg('');
    setPkgQc(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      setPkgPayload(parsed);
      const qc = await apiFetch<QcPreview>('/api/admin/packages/validate', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      setPkgQc(qc);
    } catch (err) {
      setPkgImportMsg(err instanceof Error ? `File JSON tidak valid: ${err.message}` : 'Gagal membaca file JSON.');
    }
  };

  const handleImportPackage = async () => {
    if (!pkgPayload) return;
    setPkgBusy(true);
    setPkgImportMsg('');
    try {
      const res = await apiFetch<{ importedQuestions: number }>('/api/admin/packages/import', {
        method: 'POST',
        body: JSON.stringify({ payload: pkgPayload, status: 'published' }),
      });
      setPkgImportMsg(`Berhasil mengimpor ${res.importedQuestions} soal ke Cloudflare D1.`);
      setPkgPayload(null);
      setPkgQc(null);
      await loadTab('packages');
    } catch (err) {
      setPkgImportMsg(err instanceof Error ? err.message : 'Gagal mengimpor paket.');
    } finally {
      setPkgBusy(false);
    }
  };

  // Materials / Flashcards JSON Upload
  const handleContentJsonUpload = async (kind: 'materials' | 'flashcards', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setContentMsg('');
    try {
      const parsed = JSON.parse(await file.text());
      const res = await apiFetch<{ importedCount?: number; importedDecks?: number; importedCards?: number }>(
        `/api/admin/${kind}/import`,
        {
          method: 'POST',
          body: JSON.stringify(parsed),
        }
      );
      if (kind === 'materials') {
        setContentMsg(`Berhasil mengimpor ${res.importedCount} modul Belajar Materi ke D1.`);
      } else {
        setContentMsg(`Berhasil mengimpor ${res.importedDecks} deck (${res.importedCards} kartu Flashcard) ke D1.`);
      }
      await loadTab('content');
    } catch (err) {
      setContentMsg(err instanceof Error ? err.message : 'Gagal mengimpor JSON.');
    }
  };

  const handleDecodeQrisImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSettingsMsg('');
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
        throw new Error('QR Code tidak terbaca dari gambar. Pastikan gambar QRIS jelas dan tidak terpotong.');
      }
      setQrisStaticString(decoded.data);
      setSettingsMsg('QRIS berhasil di-decode! Klik "Simpan Konfigurasi QRIS" untuk menerapkan.');
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Gagal membaca QRIS.');
    }
  };

  const handleSaveQrisConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg('');
    try {
      await apiFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          qris_merchant_name: qrisMerchantName.trim(),
          qris_static_string: qrisStaticString.trim(),
          qris_webhook_secret: qrisWebhookSecret.trim(),
        }),
      });
      setSettingsMsg('Konfigurasi QRIS Dinamis dan Webhook Secret berhasil disimpan.');
      await loadTab('settings');
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan QRIS.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">Admin Console</h1>
        <p className="mt-1 text-sm text-[#4a4743]">
          Verifikasi pembayaran QRIS 1-klik, upload JSON Bank Soal / Materi / Flashcard, kelola affiliate, dan pengaturan sistem.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#e4e4e4] pb-3" role="tablist" aria-label="Menu Admin Console">
        {(
          [
            ['overview', 'Overview'],
            ['orders', 'Verifikasi QRIS'],
            ['packages', 'Bank Soal JSON'],
            ['content', 'Materi & Flashcard JSON'],
            ['affiliates', 'Affiliate & Withdraw'],
            ['settings', 'QRIS, Harga, Kupon & User'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`min-h-[40px] px-4 rounded-[10px] text-sm font-semibold border transition-colors ${
              tab === key
                ? 'bg-[#25221e] text-white border-[#25221e]'
                : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <LoadingState label="Memuat data Admin Console..." />}
      {error && <ErrorState message={error} onRetry={() => loadTab(tab)} />}

      {/* TAB 1: OVERVIEW */}
      {!loading && !error && tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card-surface p-4 bg-white">
              <p className="text-xs text-[#625f5c]">Total Omzet Lunas</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#0f766e]">
                {formatRupiah(overview.metrics.totalRevenue || 0)}
              </p>
            </div>
            <div className="card-surface p-4 bg-[#fff6f0] border-[#f2d0be]">
              <p className="text-xs text-[#9a3412]">Order Menunggu ACC</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#d63826]">
                {overview.metrics.pendingVerificationCount || 0}
              </p>
            </div>
            <div className="card-surface p-4 bg-white">
              <p className="text-xs text-[#625f5c]">Total User Terdaftar</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#25221e]">
                {overview.metrics.totalUsers || 0}
              </p>
            </div>
            <div className="card-surface p-4 bg-white">
              <p className="text-xs text-[#625f5c]">Komisi Affiliate Terutang</p>
              <p className="mt-1 font-mono-num text-xl font-bold text-[#25221e]">
                {formatRupiah(overview.metrics.affiliateOwed || 0)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-surface p-5 bg-white">
              <h2 className="text-base font-semibold text-[#25221e]">Inventaris Konten D1</h2>
              <ul className="mt-3 space-y-2 text-sm text-[#4a4743]">
                <li className="flex justify-between">
                  <span>Paket Tryout SKD</span>
                  <strong className="font-mono-num text-[#25221e]">{overview.metrics.packagesCount} / 35 paket</strong>
                </li>
                <li className="flex justify-between">
                  <span>Modul Belajar Materi</span>
                  <strong className="font-mono-num text-[#25221e]">{overview.metrics.materialsCount} modul</strong>
                </li>
                <li className="flex justify-between">
                  <span>Deck Flashcard SRS</span>
                  <strong className="font-mono-num text-[#25221e]">{overview.metrics.decksCount} deck</strong>
                </li>
                <li className="flex justify-between">
                  <span>Withdraw Menunggu Proses</span>
                  <strong className="font-mono-num text-[#d63826]">{overview.metrics.pendingWithdrawalsCount}</strong>
                </li>
              </ul>
            </div>

            <div className="card-surface p-5 bg-white">
              <h2 className="text-base font-semibold text-[#25221e]">Permintaan Waitlist Program Coming Soon</h2>
              <ul className="mt-3 space-y-2 text-sm text-[#4a4743]">
                {overview.waitlistByProgram.map((w) => (
                  <li key={w.programId} className="flex justify-between">
                    <span>{w.title}</span>
                    <strong className="font-mono-num text-[#25221e]">{w.count} peminat</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS VERIFICATION */}
      {!loading && !error && tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <EmptyState title="Belum ada order masuk" description="Pesanan QRIS dari pengguna akan muncul di sini untuk verifikasi 1-klik." />
          ) : (
            orders.map((o) => (
              <div key={o.id} className="card-surface p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#25221e]">{o.orderCode}</span>
                    <span className="text-xs text-[#625f5c]">{formatDateTimeId(o.createdAt)}</span>
                    <span className="rounded-full bg-[#f9f7f6] border border-[#e4e4e4] px-2.5 py-0.5 text-xs font-semibold">
                      {o.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#25221e]">
                    {o.productName} · <span className="font-mono-num text-[#d63826]">{formatRupiah(o.finalAmount)}</span> (kode unik +{o.uniqueCode})
                  </p>
                  <p className="text-xs text-[#4a4743]">
                    Pembeli: {o.userName} ({o.userEmail}) {o.referralCode ? `· Ref: ${o.referralCode}` : ''}
                  </p>
                  {o.proofUrl && (
                    <a href={o.proofUrl} target="_blank" rel="noreferrer" className="inline-block text-xs font-semibold text-[#0f66ae] hover:underline">
                      Lihat Bukti Transfer (R2)
                    </a>
                  )}
                </div>

                {o.status !== 'paid' && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/orders/${o.id}/approve`, { method: 'POST' });
                        loadTab('orders');
                      }}
                      className="btn-primary text-xs min-h-[40px]"
                    >
                      Approve 1-Klik
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const reason = window.prompt('Alasan penolakan:', 'Nominal transfer tidak cocok dengan kode unik.') || '';
                        if (!reason) return;
                        await apiFetch(`/api/admin/orders/${o.id}/reject`, {
                          method: 'POST',
                          body: JSON.stringify({ reason }),
                        });
                        loadTab('orders');
                      }}
                      className="btn-secondary text-xs min-h-[40px]"
                    >
                      Tolak
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: BANK SOAL JSON UPLOADER + AUTO-QC */}
      {!loading && !error && tab === 'packages' && (
        <div className="space-y-6">
          <div className="card-surface p-6 bg-white space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#25221e]">Upload Bank Soal Tryout JSON + Auto-QC</h2>
              <p className="text-sm text-[#4a4743] mt-1">
                Pilih file <code className="font-mono-num">paket-01.json</code> s.d. <code className="font-mono-num">paket-35.json</code>. Sistem akan memvalidasi 110 soal, skor TWK/TIU/TKP, sebaran kunci, dan preview SVG Figural sebelum menyimpan ke D1.
              </p>
            </div>

            <input
              type="file"
              accept="application/json,.json"
              onChange={handlePackageFile}
              aria-label="Pilih file JSON paket tryout"
              className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
            />

            {pkgImportMsg && <p className="text-sm font-semibold text-[#0f766e]">{pkgImportMsg}</p>}

            {pkgQc && pkgQc.summary && (
              <div className="rounded-xl border border-[#e4e4e4] bg-[#fefdfc] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#25221e]">
                      Paket #{pkgQc.summary.packageNumber}: {pkgQc.summary.title} ({pkgQc.summary.tier})
                    </p>
                    <p className="text-xs text-[#625f5c] font-mono-num">
                      Total {pkgQc.summary.totalQuestions} soal (TWK {pkgQc.summary.counts.TWK}, TIU {pkgQc.summary.counts.TIU}, TKP {pkgQc.summary.counts.TKP}) · Figural SVG: {pkgQc.summary.figuralCount}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      pkgQc.valid ? 'bg-[#ebf5f0] text-[#0f766e]' : 'bg-[#fef2f2] text-[#b91c1c]'
                    }`}
                  >
                    {pkgQc.valid ? 'Auto-QC PASS' : 'Auto-QC FAIL'}
                  </span>
                </div>

                {pkgQc.issues.length > 0 && (
                  <ul className="space-y-1 text-xs max-h-40 overflow-y-auto">
                    {pkgQc.issues.map((iss, idx) => (
                      <li key={idx} className={iss.severity === 'error' ? 'text-[#b91c1c]' : 'text-[#9a3412]'}>
                        [{iss.rule}] {iss.message}
                      </li>
                    ))}
                  </ul>
                )}

                {pkgQc.summary.svgPreviews.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-[#625f5c] mb-2">
                      Preview Visual TIU Figural SVG (2 sampel pertama):
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {pkgQc.summary.svgPreviews.slice(0, 2).map((sp) => (
                        <div key={sp.number} className="space-y-1">
                          <p className="text-[11px] font-mono-num text-[#625f5c]">Soal #{sp.number}</p>
                          <SvgFrame svg={sp.questionSvg || sp.optionSvgs[0]?.svg || null} compact />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!pkgQc.valid || pkgBusy}
                  onClick={handleImportPackage}
                  className="btn-primary text-sm"
                >
                  {pkgBusy ? 'Mengimpor ke D1...' : 'Simpan & Terbitkan Paket ke D1'}
                </button>
              </div>
            )}
          </div>

          {/* Existing Packages Table */}
          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h3 className="text-base font-semibold text-[#25221e] mb-3">Daftar Paket di Database ({packages.length})</h3>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                  <th className="py-2 pr-3">No</th>
                  <th className="py-2 px-2">Judul</th>
                  <th className="py-2 px-2">Tier</th>
                  <th className="py-2 px-2">Akses</th>
                  <th className="py-2 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0efef]">
                {packages.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono-num font-bold">#{p.packageNumber}</td>
                    <td className="py-2.5 px-2 font-medium">{p.title}</td>
                    <td className="py-2.5 px-2 text-xs">{p.difficultyTier}</td>
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/packages/${p.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isFree: !p.isFree }),
                          });
                          loadTab('packages');
                        }}
                        className="text-xs font-semibold text-[#0f66ae] hover:underline"
                      >
                        {p.isFree ? 'Gratis (ubah ke Berbayar)' : 'Berbayar (ubah ke Gratis)'}
                      </button>
                    </td>
                    <td className="py-2.5 pl-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/packages/${p.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: p.status === 'published' ? 'draft' : 'published' }),
                          });
                          loadTab('packages');
                        }}
                        className="text-xs font-semibold text-[#0f766e] hover:underline"
                      >
                        {p.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MATERIALS & FLASHCARDS JSON UPLOADER */}
      {!loading && !error && tab === 'content' && (
        <div className="space-y-6">
          {contentMsg && (
            <div className="rounded-xl border border-[#cde7dc] bg-[#ebf5f0] p-4 text-sm font-semibold text-[#0f766e]">
              {contentMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-surface p-6 bg-white space-y-3">
              <h2 className="text-base font-bold text-[#25221e]">Upload JSON Belajar Materi</h2>
              <p className="text-xs text-[#4a4743] leading-relaxed">
                Unggah file <code className="font-mono-num">materi-twk.json</code>, <code className="font-mono-num">materi-tiu.json</code>, atau <code className="font-mono-num">materi-tkp.json</code> sesuai skema di QC_RULES.md. Upload ulang dengan slug sama otomatis memperbarui konten.
              </p>
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Upload JSON Belajar Materi"
                onChange={(e) => handleContentJsonUpload('materials', e)}
                className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
              />
            </div>

            <div className="card-surface p-6 bg-white space-y-3">
              <h2 className="text-base font-bold text-[#25221e]">Upload JSON Flashcard SRS</h2>
              <p className="text-xs text-[#4a4743] leading-relaxed">
                Unggah file <code className="font-mono-num">flashcard-twk.json</code>, <code className="font-mono-num">flashcard-tiu.json</code>, atau <code className="font-mono-num">flashcard-tkp.json</code>. Progres review SM-2 user tetap terjaga saat upsert.
              </p>
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Upload JSON Flashcard"
                onChange={(e) => handleContentJsonUpload('flashcards', e)}
                className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5 bg-white">
              <h3 className="text-base font-semibold text-[#25221e] mb-3">Modul Materi ({materials.length})</h3>
              <ul className="divide-y divide-[#f0efef] text-sm">
                {materials.map((m) => (
                  <li key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#25221e] truncate">{m.title}</p>
                      <p className="text-xs text-[#625f5c]">{m.subTopic}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/materials/${m.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isFree: !m.isFree }),
                        });
                        loadTab('content');
                      }}
                      className="text-xs font-semibold text-[#0f66ae] shrink-0"
                    >
                      {m.isFree ? 'Gratis' : 'Member'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card-surface p-5 bg-white">
              <h3 className="text-base font-semibold text-[#25221e] mb-3">Deck Flashcard ({decks.length})</h3>
              <ul className="divide-y divide-[#f0efef] text-sm">
                {decks.map((d) => (
                  <li key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#25221e] truncate">{d.title}</p>
                      <p className="text-xs text-[#625f5c]">
                        {d.subTopic} · <span className="font-mono-num">{d.cardCount} kartu</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/flashcards/${d.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isFree: !d.isFree }),
                        });
                        loadTab('content');
                      }}
                      className="text-xs font-semibold text-[#0f66ae] shrink-0"
                    >
                      {d.isFree ? 'Gratis' : 'Member'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: AFFILIATES & WITHDRAWALS */}
      {!loading && !error && tab === 'affiliates' && (
        <div className="space-y-6">
          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h2 className="text-base font-semibold text-[#25221e] mb-3">
              Daftar Affiliate (Atur % Komisi & Diskon Pembeli per Kode)
            </h2>
            {affiliates.length === 0 ? (
              <p className="text-sm text-[#625f5c]">Belum ada pendaftar affiliate.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                    <th className="py-2 pr-3">Kode</th>
                    <th className="py-2 px-2">User</th>
                    <th className="py-2 px-2">Komisi</th>
                    <th className="py-2 px-2">Diskon Pembeli</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 pl-2">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0efef]">
                  {affiliates.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono-num font-bold">{a.code}</td>
                      <td className="py-2.5 px-2 text-xs">
                        <p className="font-medium text-[#25221e]">{a.userName}</p>
                        <p className="text-[#625f5c]">{a.userEmail}</p>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num">{a.commissionRate}%</td>
                      <td className="py-2.5 px-2 font-mono-num">
                        {a.buyerDiscountType === 'fixed' ? formatRupiah(a.buyerDiscountValue) : `${a.buyerDiscountValue}%`}
                      </td>
                      <td className="py-2.5 px-2 text-xs font-semibold">{a.status}</td>
                      <td className="py-2.5 pl-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/affiliates/${a.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: a.status === 'active' ? 'suspended' : 'active' }),
                            });
                            loadTab('affiliates');
                          }}
                          className="text-xs font-semibold text-[#0f766e] hover:underline"
                        >
                          {a.status === 'active' ? 'Nonaktifkan' : 'ACC / Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const rate = Number(window.prompt(`Persentase komisi baru untuk ${a.code}:`, String(a.commissionRate)));
                            const discVal = Number(window.prompt(`Nilai diskon pembeli untuk ${a.code} (${a.buyerDiscountType}):`, String(a.buyerDiscountValue)));
                            if (Number.isNaN(rate) || Number.isNaN(discVal)) return;
                            await apiFetch(`/api/admin/affiliates/${a.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ commissionRate: rate, buyerDiscountValue: discVal }),
                            });
                            loadTab('affiliates');
                          }}
                          className="text-xs font-semibold text-[#0f66ae] hover:underline"
                        >
                          Atur Tarif
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h2 className="text-base font-semibold text-[#25221e] mb-3">Pengajuan Pencairan (Withdraw)</h2>
            {withdrawals.length === 0 ? (
              <p className="text-sm text-[#625f5c]">Belum ada pengajuan pencairan.</p>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((w) => (
                  <div key={w.id} className="rounded-xl border border-[#e4e4e4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-sm">
                      <p className="font-mono-num font-bold text-[#25221e]">
                        {formatRupiah(w.amount)} · Kode {w.affiliateCode}
                      </p>
                      <p className="text-xs text-[#4a4743]">
                        {w.bankName} {w.accountNumber} a.n. {w.accountHolder} · Status: <strong>{w.status}</strong>
                      </p>
                    </div>
                    {w.status === 'pending' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ref = window.prompt('Nomor referensi transfer (opsional):') || 'TRF-MANUAL';
                          await apiFetch(`/api/admin/withdrawals/${w.id}/process`, {
                            method: 'POST',
                            body: JSON.stringify({ status: 'paid', transferRef: ref }),
                          });
                          loadTab('affiliates');
                        }}
                        className="btn-primary text-xs min-h-[38px]"
                      >
                        Tandai Lunas
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: SETTINGS, QRIS, PRODUCTS, COUPONS & USERS */}
      {!loading && !error && tab === 'settings' && settingsData && (
        <div className="space-y-6">
          {settingsMsg && (
            <div className="rounded-xl border border-[#cde7dc] bg-[#ebf5f0] p-4 text-sm font-semibold text-[#0f766e]">
              {settingsMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Dynamic QRIS + MacroDroid Auto-Verify Config */}
            <div className="card-surface p-5 bg-white space-y-4">
              <h2 className="text-base font-semibold text-[#25221e]">QRIS Dinamis & Webhook MacroDroid</h2>
              <form onSubmit={handleSaveQrisConfig} className="space-y-3">
                <div>
                  <label htmlFor="qris-merchant" className="block text-xs font-medium text-[#25221e] mb-1">
                    Nama Merchant QRIS
                  </label>
                  <input
                    id="qris-merchant"
                    type="text"
                    value={qrisMerchantName}
                    onChange={(e) => setQrisMerchantName(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="qris-scan-file" className="block text-xs font-medium text-[#25221e] mb-1">
                    Scan / Decode dari Gambar QRIS Baru (Opsional)
                  </label>
                  <input
                    id="qris-scan-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleDecodeQrisImage}
                    className="block w-full text-xs text-[#4a4743] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
                  />
                </div>

                <div>
                  <label htmlFor="qris-raw" className="block text-xs font-medium text-[#25221e] mb-1">
                    String EMVCo QRIS Statis
                  </label>
                  <textarea
                    id="qris-raw"
                    rows={3}
                    value={qrisStaticString}
                    onChange={(e) => setQrisStaticString(e.target.value)}
                    className="input-field text-xs font-mono-num py-2"
                  />
                </div>

                <div>
                  <label htmlFor="qris-secret" className="block text-xs font-medium text-[#25221e] mb-1">
                    Webhook Secret (Header X-Webhook-Secret untuk MacroDroid)
                  </label>
                  <input
                    id="qris-secret"
                    type="text"
                    value={qrisWebhookSecret}
                    onChange={(e) => setQrisWebhookSecret(e.target.value)}
                    className="input-field text-xs font-mono-num"
                  />
                </div>

                <button type="submit" className="btn-primary w-full text-xs min-h-[40px]">
                  Simpan Konfigurasi QRIS
                </button>
              </form>

              <div className="rounded-lg bg-[#f9f7f6] border border-[#e4e4e4] p-3 text-[11px] space-y-1 text-[#4a4743]">
                <p className="font-semibold text-[#25221e]">Endpoint Webhook MacroDroid:</p>
                <p className="font-mono-num break-all">
                  POST {window.location.origin}/api/commerce/webhook/qris-notify
                </p>
                <p>Header: <code className="font-mono-num">X-Webhook-Secret: {qrisWebhookSecret || '(isi secret)'}</code></p>
                <p>Body JSON: <code className="font-mono-num">{`{"title":"[not_title]","text":"[notification]"}`}</code></p>
              </div>
            </div>

            {/* Coupons */}
            <div className="card-surface p-5 bg-white space-y-3">
              <h2 className="text-base font-semibold text-[#25221e]">Kupon Promo</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/coupons', {
                    method: 'POST',
                    body: JSON.stringify({
                      code: newCouponCode,
                      discountType: newCouponType,
                      discountValue: Number(newCouponVal),
                    }),
                  });
                  setNewCouponCode('');
                  loadTab('settings');
                }}
                className="grid grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="KODEPROMO"
                  className="input-field text-xs font-mono-num"
                />
                <select
                  value={newCouponType}
                  onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'fixed')}
                  className="input-field text-xs"
                >
                  <option value="percent">Persen (%)</option>
                  <option value="fixed">Rupiah</option>
                </select>
                <input
                  type="number"
                  required
                  value={newCouponVal}
                  onChange={(e) => setNewCouponVal(e.target.value)}
                  className="input-field text-xs font-mono-num"
                />
                <button type="submit" className="btn-primary text-xs col-span-3 min-h-[40px]">
                  Tambah Kupon
                </button>
              </form>

              <ul className="divide-y divide-[#f0efef] text-xs pt-2">
                {settingsData.coupons.map((cp) => (
                  <li key={cp.id} className="py-2 flex items-center justify-between">
                    <span className="font-mono-num font-bold">
                      {cp.code} ({cp.discountType === 'percent' ? `${cp.discountValue}%` : formatRupiah(cp.discountValue)})
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/coupons/${cp.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isActive: !cp.isActive }),
                        });
                        loadTab('settings');
                      }}
                      className="font-semibold text-[#0f66ae]"
                    >
                      {cp.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Users Manual Grant */}
          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h2 className="text-base font-semibold text-[#25221e] mb-3">Pengguna Terdaftar ({settingsData.users.length})</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                  <th className="py-2 pr-3">Nama</th>
                  <th className="py-2 px-2">Email</th>
                  <th className="py-2 px-2">Role</th>
                  <th className="py-2 pl-2">Grant Akses Manual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0efef]">
                {settingsData.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3 font-medium">{u.name}</td>
                    <td className="py-2.5 px-2 text-xs text-[#4a4743]">{u.email}</td>
                    <td className="py-2.5 px-2 text-xs font-mono-num">{u.role}</td>
                    <td className="py-2.5 pl-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/users/${u.id}/grant`, {
                            method: 'POST',
                            body: JSON.stringify({ type: 'membership', days: 90 }),
                          });
                          setSettingsMsg(`Akses Membership 90 hari diberikan ke ${u.email}.`);
                        }}
                        className="text-xs font-semibold text-[#0f766e] hover:underline"
                      >
                        +Member 90h
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/users/${u.id}/grant`, {
                            method: 'POST',
                            body: JSON.stringify({ type: 'all_tryouts' }),
                          });
                          setSettingsMsg(`Akses 35 Paket Tryout diberikan ke ${u.email}.`);
                        }}
                        className="text-xs font-semibold text-[#0f66ae] hover:underline"
                      >
                        +All Tryout
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
