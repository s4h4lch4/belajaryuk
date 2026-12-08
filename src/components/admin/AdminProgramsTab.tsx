import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { ErrorState, LoadingState } from '../States';

interface AdminProgramItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  status: 'active' | 'coming_soon';
  orderIndex: number;
  waitlistCount: number;
}

export function AdminProgramsTab({
  onToast,
}: {
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [items, setItems] = useState<AdminProgramItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, AdminProgramItem>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create new program form
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newStatus, setNewStatus] = useState<'coming_soon' | 'active'>('coming_soon');
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ programs: AdminProgramItem[] }>('/api/admin/programs');
      setItems(res.programs);
      const map: Record<string, AdminProgramItem> = {};
      for (const p of res.programs) map[p.id] = { ...p };
      setDrafts(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar program.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await apiFetch('/api/admin/programs', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          subtitle: newSubtitle.trim(),
          description: newDesc.trim(),
          status: newStatus,
        }),
      });
      setNewTitle('');
      setNewSubtitle('');
      setNewDesc('');
      setNewStatus('coming_soon');
      onToast('success', 'Program baru berhasil ditambahkan ke BelajarYuk Hub.');
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menambahkan program.');
    } finally {
      setCreating(false);
    }
  };

  const handleSave = async (id: string) => {
    const d = drafts[id];
    if (!d) return;
    setBusyId(id);
    try {
      await apiFetch(`/api/admin/programs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: d.title,
          subtitle: d.subtitle,
          description: d.description,
          status: d.status,
          orderIndex: Number(d.orderIndex) || 1,
        }),
      });
      onToast('success', `Program "${d.title}" berhasil diperbarui.`);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan perubahan program.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: AdminProgramItem) => {
    const ok = window.confirm(
      `Hapus program "${item.title}" dari BelajarYuk Hub? Data daftar tunggu (${item.waitlistCount} peminat) juga akan terhapus.`
    );
    if (!ok) return;
    setBusyId(item.id);
    try {
      await apiFetch(`/api/admin/programs/${item.id}`, { method: 'DELETE' });
      onToast('success', `Program "${item.title}" berhasil dihapus.`);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus program.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingState label="Memuat katalog Program Hub..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      {/* Add New Program */}
      <div className="card-surface p-5 bg-white space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#25221e]">Tambah Program Baru di Hub</h2>
          <p className="text-xs text-[#625f5c] mt-0.5">
            Program yang ditambahkan akan langsung muncul pada halaman BelajarYuk Hub (Program Aktif atau Program Berikutnya / Segera Hadir).
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="new-prog-title" className="block text-xs font-medium text-[#25221e] mb-1">
                Judul Program
              </label>
              <input
                id="new-prog-title"
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: CPNS SKB"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prog-sub" className="block text-xs font-medium text-[#25221e] mb-1">
                Subjudul Singkat
              </label>
              <input
                id="new-prog-sub"
                type="text"
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Contoh: Seleksi Kompetensi Bidang"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prog-status" className="block text-xs font-medium text-[#25221e] mb-1">
                Status Tampil
              </label>
              <select
                id="new-prog-status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as 'coming_soon' | 'active')}
                className="input-field text-sm"
              >
                <option value="coming_soon">Segera Hadir (Waitlist)</option>
                <option value="active">Aktif</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-prog-desc" className="block text-xs font-medium text-[#25221e] mb-1">
              Deskripsi Kartu
            </label>
            <textarea
              id="new-prog-desc"
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Penjelasan singkat materi dan simulasi yang tersedia pada program ini."
              className="input-field text-sm"
            />
          </div>

          <button type="submit" disabled={creating} className="btn-primary text-xs min-h-[40px] cursor-pointer">
            {creating ? 'Menambahkan...' : 'Tambah Program'}
          </button>
        </form>
      </div>

      {/* Edit Existing Programs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => {
          const d = drafts[item.id] || item;
          const isBusy = busyId === item.id;
          return (
            <div key={item.id} className="card-surface p-5 bg-white space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      d.status === 'active'
                        ? 'bg-[#ebf5f0] text-[#0f766e]'
                        : 'bg-[#f3f4f6] text-[#4b5563]'
                    }`}
                  >
                    {d.status === 'active' ? 'Aktif' : 'Segera Hadir'}
                  </span>
                  <span className="text-xs font-mono-num text-[#625f5c]">
                    {item.waitlistCount} peminat waitlist
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDelete(item)}
                  className="text-xs font-semibold text-[#b91c1c] hover:underline cursor-pointer"
                >
                  Hapus
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label htmlFor={`p-title-${item.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Judul Program
                  </label>
                  <input
                    id={`p-title-${item.id}`}
                    type="text"
                    value={d.title}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [item.id]: { ...d, title: e.target.value } }))
                    }
                    className="input-field text-sm"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor={`p-order-${item.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Urutan
                  </label>
                  <input
                    id={`p-order-${item.id}`}
                    type="number"
                    min={1}
                    value={d.orderIndex}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.id]: { ...d, orderIndex: Number(e.target.value) || 1 },
                      }))
                    }
                    className="input-field text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`p-sub-${item.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Subjudul
                  </label>
                  <input
                    id={`p-sub-${item.id}`}
                    type="text"
                    value={d.subtitle}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [item.id]: { ...d, subtitle: e.target.value } }))
                    }
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`p-st-${item.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                    Status
                  </label>
                  <select
                    id={`p-st-${item.id}`}
                    value={d.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.id]: { ...d, status: e.target.value as 'active' | 'coming_soon' },
                      }))
                    }
                    className="input-field text-sm"
                  >
                    <option value="coming_soon">Segera Hadir</option>
                    <option value="active">Aktif</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor={`p-desc-${item.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                  Deskripsi
                </label>
                <textarea
                  id={`p-desc-${item.id}`}
                  rows={2}
                  value={d.description}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [item.id]: { ...d, description: e.target.value } }))
                  }
                  className="input-field text-sm"
                />
              </div>

              <div className="pt-2 border-t border-[#f0efef] flex justify-end">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSave(item.id)}
                  className="btn-primary text-xs min-h-[38px] px-4 cursor-pointer"
                >
                  {isBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
