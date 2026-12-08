import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { ErrorState, LoadingState } from '../States';

type ProductType = 'tryout_pack' | 'tryout_bundle' | 'membership' | 'all_in_one';

interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  type: ProductType;
  price: number;
  originalPrice: number | null;
  packageQuota: number;
  durationDays: number;
  featuresJson: string;
  isActive: boolean;
  isHighlighted: boolean;
  orderIndex: number;
}

interface ProductDraft {
  name: string;
  description: string;
  type: ProductType;
  price: string;
  originalPrice: string;
  packageQuota: string;
  durationDays: string;
  featuresText: string;
  isHighlighted: boolean;
  orderIndex: string;
}

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  tryout_pack: 'Tryout Satuan',
  tryout_bundle: 'Bundle Tryout',
  membership: 'Akses Materi & Flashcard SRS',
  all_in_one: 'Kombinasi Tryout + Materi & Flashcard',
};

function parseFeaturesText(featuresJson: string): string {
  try {
    const arr = JSON.parse(featuresJson || '[]');
    if (Array.isArray(arr)) return arr.join('\n');
  } catch {
    // ignore
  }
  return '';
}

function summarizeAccess(type: ProductType, quota: number, days: number): string[] {
  const badges: string[] = [];
  if (type === 'tryout_pack' || type === 'tryout_bundle' || type === 'all_in_one') {
    if (quota >= 35 || (type === 'all_in_one' && quota === 0)) {
      badges.push('Semua 35 Paket Tryout');
    } else {
      badges.push(`Kuota ${quota || 1} Paket Tryout`);
    }
  }
  if (type === 'membership' || type === 'all_in_one') {
    badges.push(`Materi & Flashcard ${days || 30} hari`);
  }
  return badges;
}

const EMPTY_NEW_DRAFT: ProductDraft = {
  name: '',
  description: '',
  type: 'all_in_one',
  price: '49000',
  originalPrice: '',
  packageQuota: '10',
  durationDays: '90',
  featuresText: 'Akses 10 paket Tryout CAT BKN\nAkses penuh Belajar Materi & Flashcard SRS 90 hari\nPembahasan lengkap & Mistake Bank',
  isHighlighted: false,
  orderIndex: '10',
};

export function AdminPricingTab({
  onToast,
}: {
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ProductDraft>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newDraft, setNewDraft] = useState<ProductDraft>(EMPTY_NEW_DRAFT);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ products: AdminProduct[] }>('/api/admin/settings');
      setProducts(res.products);
      const map: Record<string, ProductDraft> = {};
      for (const p of res.products) {
        map[p.id] = {
          name: p.name,
          description: p.description || '',
          type: p.type,
          price: String(p.price),
          originalPrice: p.originalPrice ? String(p.originalPrice) : '',
          packageQuota: String(p.packageQuota || 0),
          durationDays: String(p.durationDays || 0),
          featuresText: parseFeaturesText(p.featuresJson),
          isHighlighted: Boolean(p.isHighlighted),
          orderIndex: String(p.orderIndex || 1),
        };
      }
      setDrafts(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar paket.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(newDraft.price);
    const originalPrice = newDraft.originalPrice.trim() ? Number(newDraft.originalPrice) : null;
    if (Number.isNaN(price) || price < 0) {
      onToast('error', 'Harga jual harus berupa angka yang valid.');
      return;
    }
    setCreating(true);
    try {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: newDraft.name.trim(),
          description: newDraft.description.trim(),
          type: newDraft.type,
          price,
          originalPrice,
          packageQuota: Number(newDraft.packageQuota) || 0,
          durationDays: Number(newDraft.durationDays) || 0,
          features: newDraft.featuresText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          isHighlighted: newDraft.isHighlighted,
          orderIndex: Number(newDraft.orderIndex) || products.length + 1,
        }),
      });
      setNewDraft({ ...EMPTY_NEW_DRAFT, orderIndex: String(products.length + 2) });
      setShowCreate(false);
      onToast('success', 'Paket baru berhasil dibuat dan langsung tampil di halaman Paket & Harga.');
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membuat paket baru.');
    } finally {
      setCreating(false);
    }
  };

  const handleSave = async (p: AdminProduct) => {
    const d = drafts[p.id];
    if (!d) return;
    const price = Number(d.price);
    const originalPrice = d.originalPrice.trim() ? Number(d.originalPrice) : null;
    if (Number.isNaN(price) || price < 0) {
      onToast('error', 'Harga jual harus berupa angka yang valid.');
      return;
    }
    setBusyId(p.id);
    try {
      await apiFetch(`/api/admin/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: d.name.trim() || p.name,
          description: d.description.trim(),
          type: d.type,
          price,
          originalPrice,
          packageQuota: Number(d.packageQuota) || 0,
          durationDays: Number(d.durationDays) || 0,
          features: d.featuresText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          isHighlighted: d.isHighlighted,
          orderIndex: Number(d.orderIndex) || 1,
        }),
      });
      onToast('success', `Paket "${d.name.trim() || p.name}" berhasil diperbarui.`);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan paket.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (p: AdminProduct) => {
    setBusyId(p.id);
    try {
      await apiFetch(`/api/admin/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      onToast('success', `Status paket "${p.name}" diubah menjadi ${!p.isActive ? 'Aktif' : 'Nonaktif'}.`);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengubah status paket.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (p: AdminProduct) => {
    const ok = window.confirm(`Hapus paket "${p.name}" secara permanen?`);
    if (!ok) return;
    setBusyId(p.id);
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      onToast('success', `Paket "${p.name}" berhasil dihapus.`);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus paket.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingState label="Memuat daftar paket & harga..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      {/* Header + Create Button */}
      <div className="card-surface p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#25221e]">Kelola Harga Paket, Langganan & Hak Akses</h2>
          <p className="mt-1 text-xs text-[#625f5c]">
            Buat paket baru atau ubah paket lama beserta hak aksesnya (kuota Tryout CAT, durasi Belajar Materi & Flashcard SRS, dan daftar fitur di kartu harga).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="btn-primary text-xs min-h-[40px] px-4 shrink-0 cursor-pointer"
        >
          {showCreate ? 'Tutup Form Buat Paket' : '+ Buat Paket Baru'}
        </button>
      </div>

      {/* Create New Product Form */}
      {showCreate && (
        <form onSubmit={handleCreate} className="card-surface p-6 bg-[#fff6f0]/40 border-[#f2d0be] space-y-4">
          <h3 className="text-base font-bold text-[#25221e]">Buat Paket Baru</h3>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label htmlFor="new-prod-name" className="block text-xs font-medium text-[#25221e] mb-1">
                Nama Paket
              </label>
              <input
                id="new-prod-name"
                type="text"
                required
                value={newDraft.name}
                onChange={(e) => setNewDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Contoh: Paket Intensif 10 Tryout + Materi"
                className="input-field text-sm"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="new-prod-type" className="block text-xs font-medium text-[#25221e] mb-1">
                Jenis Hak Akses User
              </label>
              <select
                id="new-prod-type"
                value={newDraft.type}
                onChange={(e) => setNewDraft((prev) => ({ ...prev, type: e.target.value as ProductType }))}
                className="input-field text-sm"
              >
                {(Object.entries(PRODUCT_TYPE_LABELS) as Array<[ProductType, string]>).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="new-prod-order" className="block text-xs font-medium text-[#25221e] mb-1">
                Urutan
              </label>
              <input
                id="new-prod-order"
                type="number"
                min={1}
                value={newDraft.orderIndex}
                onChange={(e) => setNewDraft((prev) => ({ ...prev, orderIndex: e.target.value }))}
                className="input-field text-sm font-mono-num"
              />
            </div>
          </div>

          <div>
            <label htmlFor="new-prod-desc" className="block text-xs font-medium text-[#25221e] mb-1">
              Deskripsi Singkat
            </label>
            <input
              id="new-prod-desc"
              type="text"
              value={newDraft.description}
              onChange={(e) => setNewDraft((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Ringkasan singkat paket yang tampil di bawah nama paket."
              className="input-field text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="new-prod-price" className="block text-xs font-medium text-[#25221e] mb-1">
                Harga Jual (Rp)
              </label>
              <input
                id="new-prod-price"
                type="number"
                min={0}
                step={1000}
                required
                value={newDraft.price}
                onChange={(e) => setNewDraft((prev) => ({ ...prev, price: e.target.value }))}
                className="input-field text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="new-prod-orig" className="block text-xs font-medium text-[#25221e] mb-1">
                Harga Coret (Opsional)
              </label>
              <input
                id="new-prod-orig"
                type="number"
                min={0}
                step={1000}
                placeholder="Kosongkan jika tidak ada"
                value={newDraft.originalPrice}
                onChange={(e) => setNewDraft((prev) => ({ ...prev, originalPrice: e.target.value }))}
                className="input-field text-sm font-mono-num"
              />
            </div>
            {(newDraft.type === 'tryout_pack' || newDraft.type === 'tryout_bundle' || newDraft.type === 'all_in_one') && (
              <div>
                <label htmlFor="new-prod-quota" className="block text-xs font-medium text-[#25221e] mb-1">
                  Kuota Tryout (35 = Semua)
                </label>
                <input
                  id="new-prod-quota"
                  type="number"
                  min={1}
                  max={100}
                  value={newDraft.packageQuota}
                  onChange={(e) => setNewDraft((prev) => ({ ...prev, packageQuota: e.target.value }))}
                  className="input-field text-sm font-mono-num"
                />
              </div>
            )}
            {(newDraft.type === 'membership' || newDraft.type === 'all_in_one') && (
              <div>
                <label htmlFor="new-prod-days" className="block text-xs font-medium text-[#25221e] mb-1">
                  Durasi Materi & Flashcard (Hari)
                </label>
                <input
                  id="new-prod-days"
                  type="number"
                  min={1}
                  value={newDraft.durationDays}
                  onChange={(e) => setNewDraft((prev) => ({ ...prev, durationDays: e.target.value }))}
                  className="input-field text-sm font-mono-num"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="new-prod-features" className="block text-xs font-medium text-[#25221e] mb-1">
              Daftar Poin Fitur di Kartu Harga (1 baris = 1 poin centang)
            </label>
            <textarea
              id="new-prod-features"
              rows={3}
              value={newDraft.featuresText}
              onChange={(e) => setNewDraft((prev) => ({ ...prev, featuresText: e.target.value }))}
              className="input-field text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#25221e] cursor-pointer">
              <input
                type="checkbox"
                checked={newDraft.isHighlighted}
                onChange={(e) => setNewDraft((prev) => ({ ...prev, isHighlighted: e.target.checked }))}
                className="h-4 w-4 accent-[#d63826]"
              />
              <span>Tampilkan badge "Paling Populer" pada kartu paket ini</span>
            </label>
            <button type="submit" disabled={creating} className="btn-primary text-xs min-h-[40px] px-5 cursor-pointer">
              {creating ? 'Membuat Paket...' : 'Simpan & Terbitkan Paket Baru'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Products Full Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {products.map((p) => {
          const d = drafts[p.id];
          if (!d) return null;
          const isBusy = busyId === p.id;
          const accessBadges = summarizeAccess(d.type, Number(d.packageQuota) || 0, Number(d.durationDays) || 0);

          return (
            <div key={p.id} className={`card-surface p-5 bg-white space-y-4 ${!p.isActive ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {accessBadges.map((b) => (
                    <span
                      key={b}
                      className="rounded-full bg-[#fff6f0] border border-[#f2d0be] px-2.5 py-0.5 text-[11px] font-semibold text-[#9a3412]"
                    >
                      {b}
                    </span>
                  ))}
                  {d.isHighlighted && (
                    <span className="rounded-full bg-[#25221e] text-white px-2.5 py-0.5 text-[11px] font-semibold">
                      Populer
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleActive(p)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                      p.isActive
                        ? 'bg-[#ebf5f0] text-[#0f766e] border-[#cde7dc]'
                        : 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                    }`}
                  >
                    {p.isActive ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(p)}
                    className="text-xs font-semibold text-[#b91c1c] hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-9">
                  <label htmlFor={`ep-name-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Nama Paket
                  </label>
                  <input
                    id={`ep-name-${p.id}`}
                    type="text"
                    value={d.name}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...d, name: e.target.value } }))}
                    className="input-field text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor={`ep-ord-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Urutan
                  </label>
                  <input
                    id={`ep-ord-${p.id}`}
                    type="number"
                    min={1}
                    value={d.orderIndex}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...d, orderIndex: e.target.value } }))}
                    className="input-field text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`ep-desc-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  id={`ep-desc-${p.id}`}
                  type="text"
                  value={d.description}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...d, description: e.target.value } }))}
                  className="input-field text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`ep-price-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Harga Jual (Rp)
                  </label>
                  <input
                    id={`ep-price-${p.id}`}
                    type="number"
                    min={0}
                    step={1000}
                    value={d.price}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...d, price: e.target.value } }))}
                    className="input-field text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor={`ep-orig-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Harga Coret (Opsional)
                  </label>
                  <input
                    id={`ep-orig-${p.id}`}
                    type="number"
                    min={0}
                    step={1000}
                    placeholder="Kosongkan jika tidak ada"
                    value={d.originalPrice}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [p.id]: { ...d, originalPrice: e.target.value } }))
                    }
                    className="input-field text-sm font-mono-num"
                  />
                </div>
              </div>

              {/* Access Controls */}
              <div className="rounded-xl bg-[#f9f7f6] border border-[#e4e4e4] p-3.5 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#625f5c]">
                  Hak Akses User Setelah Membeli Paket Ini
                </p>
                <div>
                  <label htmlFor={`ep-type-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Tipe Akses
                  </label>
                  <select
                    id={`ep-type-${p.id}`}
                    value={d.type}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [p.id]: { ...d, type: e.target.value as ProductType } }))
                    }
                    className="input-field text-sm bg-white"
                  >
                    {(Object.entries(PRODUCT_TYPE_LABELS) as Array<[ProductType, string]>).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(d.type === 'tryout_pack' || d.type === 'tryout_bundle' || d.type === 'all_in_one') && (
                    <div>
                      <label htmlFor={`ep-quota-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                        Kuota Tryout (35 = Semua)
                      </label>
                      <input
                        id={`ep-quota-${p.id}`}
                        type="number"
                        min={0}
                        max={100}
                        value={d.packageQuota}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [p.id]: { ...d, packageQuota: e.target.value } }))
                        }
                        className="input-field text-sm font-mono-num bg-white"
                      />
                    </div>
                  )}
                  {(d.type === 'membership' || d.type === 'all_in_one') && (
                    <div>
                      <label htmlFor={`ep-days-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                        Durasi Materi & Flashcard (Hari)
                      </label>
                      <input
                        id={`ep-days-${p.id}`}
                        type="number"
                        min={1}
                        value={d.durationDays}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [p.id]: { ...d, durationDays: e.target.value } }))
                        }
                        className="input-field text-sm font-mono-num bg-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor={`ep-feat-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                  Daftar Poin Fitur (1 baris = 1 poin centang)
                </label>
                <textarea
                  id={`ep-feat-${p.id}`}
                  rows={3}
                  value={d.featuresText}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [p.id]: { ...d, featuresText: e.target.value } }))}
                  className="input-field text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#f0efef]">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4a4743] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.isHighlighted}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [p.id]: { ...d, isHighlighted: e.target.checked } }))
                    }
                    className="h-4 w-4 accent-[#d63826]"
                  />
                  <span>Badge Populer</span>
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono-num text-[#625f5c]">{formatRupiah(p.price)}</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSave(p)}
                    className="btn-primary text-xs min-h-[38px] px-4 cursor-pointer"
                  >
                    {isBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
