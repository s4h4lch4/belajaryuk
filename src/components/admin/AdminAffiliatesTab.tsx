import React, { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { ErrorState, LoadingState } from '../States';

interface AdminAffiliateItem {
  id: string;
  userId: string;
  code: string;
  status: string;
  commissionRate: number;
  buyerDiscountType: 'percent' | 'fixed';
  buyerDiscountValue: number;
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
  userName: string;
  userEmail: string;
  clicksCount: number;
  referredUsersCount: number;
  paidOrdersCount: number;
  totalEarned: number;
  totalWithdrawn: number;
  availableBalance: number;
}

interface AdminWithdrawalItem {
  id: string;
  affiliateId: string;
  affiliateCode: string;
  userEmail: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  status: string;
  transferRef: string | null;
}

interface EditDraft {
  code: string;
  status: string;
  commissionRate: string;
  buyerDiscountType: 'percent' | 'fixed';
  buyerDiscountValue: string;
}

export function AdminAffiliatesTab({
  onToast,
}: {
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [affiliates, setAffiliates] = useState<AdminAffiliateItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        affiliates: AdminAffiliateItem[];
        withdrawals: AdminWithdrawalItem[];
      }>('/api/admin/affiliates');
      setAffiliates(res.affiliates);
      setWithdrawals(res.withdrawals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data affiliate.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openEdit = (a: AdminAffiliateItem) => {
    if (editingId === a.id) {
      setEditingId(null);
      setEditDraft(null);
      return;
    }
    setEditingId(a.id);
    setEditDraft({
      code: a.code,
      status: a.status,
      commissionRate: String(a.commissionRate),
      buyerDiscountType: a.buyerDiscountType === 'fixed' ? 'fixed' : 'percent',
      buyerDiscountValue: String(a.buyerDiscountValue),
    });
  };

  const handleSaveEdit = async (a: AdminAffiliateItem) => {
    if (!editDraft) return;
    const rate = Number(editDraft.commissionRate);
    const disc = Number(editDraft.buyerDiscountValue);
    if (Number.isNaN(rate) || rate < 0 || rate > 80) {
      onToast('error', 'Persentase komisi harus antara 0 sampai 80%.');
      return;
    }
    if (Number.isNaN(disc) || disc < 0) {
      onToast('error', 'Nilai diskon pembeli harus berupa angka yang valid.');
      return;
    }

    setBusyId(a.id);
    try {
      await apiFetch(`/api/admin/affiliates/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          code: editDraft.code.trim().toUpperCase(),
          status: editDraft.status,
          commissionRate: rate,
          buyerDiscountType: editDraft.buyerDiscountType,
          buyerDiscountValue: disc,
        }),
      });
      onToast('success', `Data affiliate ${a.userName} berhasil diperbarui.`);
      setEditingId(null);
      setEditDraft(null);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memperbarui data affiliate.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (a: AdminAffiliateItem) => {
    setBusyId(a.id);
    try {
      const nextStatus = a.status === 'active' ? 'suspended' : 'active';
      await apiFetch(`/api/admin/affiliates/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onToast('success', `Status affiliate ${a.code} diubah menjadi ${nextStatus}.`);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengubah status affiliate.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingState label="Memuat data Affiliate & Withdraw..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const totalInvited = affiliates.reduce((s, a) => s + a.referredUsersCount, 0);
  const totalCommission = affiliates.reduce((s, a) => s + a.totalEarned, 0);
  const pendingWithdraws = withdrawals.filter((w) => w.status === 'pending').length;

  const filtered = affiliates.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.code.toLowerCase().includes(q) ||
      a.userName.toLowerCase().includes(q) ||
      a.userEmail.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Total Affiliate</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#25221e]">{affiliates.length}</p>
        </div>
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Total Orang Diundang</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#0f66ae]">{totalInvited} user</p>
        </div>
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Total Pendapatan Affiliate</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#0f766e]">{formatRupiah(totalCommission)}</p>
        </div>
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Withdraw Menunggu</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#d63826]">{pendingWithdraws}</p>
        </div>
      </div>

      {/* Affiliates List & Editor */}
      <div className="card-surface p-5 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#25221e]">Kelola Affiliate, Kode, Undangan & Pendapatan</h2>
            <p className="text-xs text-[#625f5c] mt-0.5">
              Pantau jumlah orang yang diundang dan total pendapatan tiap affiliate, serta ubah kode atau tarif jika ada yang keliru.
            </p>
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama, atau email..."
            aria-label="Cari affiliate"
            className="input-field text-sm sm:w-[240px]"
          />
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-[#625f5c] py-4">Belum ada data affiliate yang cocok.</p>
        ) : (
          <div className="space-y-3">
            {filtered.map((a) => {
              const isEditing = editingId === a.id && editDraft !== null;
              const isBusy = busyId === a.id;
              return (
                <div key={a.id} className="rounded-xl border border-[#e4e4e4] p-4 bg-[#fefdfc] space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Identity & Code */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-[#25221e] rounded-md bg-white border border-[#d8d7d6] px-2.5 py-0.5">
                          {a.code}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            a.status === 'active'
                              ? 'bg-[#ebf5f0] text-[#0f766e] border-[#cde7dc]'
                              : a.status === 'pending'
                                ? 'bg-[#fff5db] text-[#9a3412] border-[#eedca8]'
                                : 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                          }`}
                        >
                          {a.status === 'active' ? 'Aktif' : a.status === 'pending' ? 'Menunggu ACC' : 'Nonaktif'}
                        </span>
                        <span className="text-xs font-mono-num text-[#625f5c]">
                          Komisi {a.commissionRate}% · Diskon{' '}
                          {a.buyerDiscountType === 'fixed'
                            ? formatRupiah(a.buyerDiscountValue)
                            : `${a.buyerDiscountValue}%`}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-[#25221e]">
                        {a.userName} <span className="font-normal text-xs text-[#625f5c]">({a.userEmail})</span>
                      </p>
                    </div>

                    {/* Invited & Earnings Metrics */}
                    <div className="grid grid-cols-3 gap-2.5 sm:min-w-[330px]">
                      <div className="rounded-lg bg-white border border-[#e4e4e4] px-3 py-2">
                        <p className="text-[11px] text-[#625f5c]">Diundang</p>
                        <p className="font-mono-num text-sm font-bold text-[#0f66ae]">{a.referredUsersCount} orang</p>
                        <p className="text-[10px] font-mono-num text-[#625f5c]">{a.clicksCount} klik</p>
                      </div>
                      <div className="rounded-lg bg-white border border-[#e4e4e4] px-3 py-2">
                        <p className="text-[11px] text-[#625f5c]">Pendapatan</p>
                        <p className="font-mono-num text-sm font-bold text-[#0f766e]">{formatRupiah(a.totalEarned)}</p>
                        <p className="text-[10px] font-mono-num text-[#625f5c]">{a.paidOrdersCount} transaksi</p>
                      </div>
                      <div className="rounded-lg bg-white border border-[#e4e4e4] px-3 py-2">
                        <p className="text-[11px] text-[#625f5c]">Sisa Saldo</p>
                        <p className="font-mono-num text-sm font-bold text-[#25221e]">
                          {formatRupiah(a.availableBalance)}
                        </p>
                        <p className="text-[10px] font-mono-num text-[#625f5c]">
                          Cair: {formatRupiah(a.totalWithdrawn)}
                        </p>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEdit(a)}
                        className="btn-secondary text-xs min-h-[38px] px-3 cursor-pointer"
                      >
                        {isEditing ? 'Tutup Edit' : 'Ubah Kode & Tarif'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleStatus(a)}
                        className={`text-xs min-h-[38px] px-3 rounded-[10px] font-semibold border cursor-pointer ${
                          a.status === 'active'
                            ? 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]'
                            : 'border-[#cde7dc] bg-[#ebf5f0] text-[#0f766e] hover:bg-[#d8eee4]'
                        }`}
                      >
                        {a.status === 'active' ? 'Nonaktifkan' : 'ACC / Aktifkan'}
                      </button>
                    </div>
                  </div>

                  {/* Inline Edit Form */}
                  {isEditing && editDraft && (
                    <div className="pt-3 mt-2 border-t border-[#e4e4e4] bg-white rounded-lg p-3.5 space-y-3">
                      <p className="text-xs font-bold text-[#25221e]">
                        Edit Kode Affiliate & Tarif ({a.userName})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                        <div>
                          <label htmlFor={`aff-code-${a.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                            Kode Affiliate
                          </label>
                          <input
                            id={`aff-code-${a.id}`}
                            type="text"
                            value={editDraft.code}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev ? { ...prev, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') } : prev
                              )
                            }
                            placeholder="HURUFANGKA"
                            className="input-field text-sm font-mono-num uppercase"
                          />
                        </div>
                        <div>
                          <label htmlFor={`aff-comm-${a.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                            Komisi (%)
                          </label>
                          <input
                            id={`aff-comm-${a.id}`}
                            type="number"
                            min={0}
                            max={80}
                            value={editDraft.commissionRate}
                            onChange={(e) =>
                              setEditDraft((prev) => (prev ? { ...prev, commissionRate: e.target.value } : prev))
                            }
                            className="input-field text-sm font-mono-num"
                          />
                        </div>
                        <div>
                          <label htmlFor={`aff-dtype-${a.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                            Tipe Diskon Pembeli
                          </label>
                          <select
                            id={`aff-dtype-${a.id}`}
                            value={editDraft.buyerDiscountType}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev ? { ...prev, buyerDiscountType: e.target.value as 'percent' | 'fixed' } : prev
                              )
                            }
                            className="input-field text-sm"
                          >
                            <option value="percent">Persen (%)</option>
                            <option value="fixed">Nominal (Rp)</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor={`aff-dval-${a.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                            Nilai Diskon
                          </label>
                          <input
                            id={`aff-dval-${a.id}`}
                            type="number"
                            min={0}
                            value={editDraft.buyerDiscountValue}
                            onChange={(e) =>
                              setEditDraft((prev) => (prev ? { ...prev, buyerDiscountValue: e.target.value } : prev))
                            }
                            className="input-field text-sm font-mono-num"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveEdit(a)}
                          className="btn-primary text-xs min-h-[44px] cursor-pointer"
                        >
                          {isBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
                        </button>
                      </div>
                      <p className="text-[11px] text-[#625f5c]">
                        Mengubah kode affiliate otomatis memperbarui tautan rujukan pengguna yang sebelumnya menggunakan kode lama.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Withdrawals Section */}
      <div className="card-surface p-5 bg-white space-y-3">
        <h2 className="text-base font-bold text-[#25221e]">Pengajuan Pencairan (Withdraw)</h2>
        {withdrawals.length === 0 ? (
          <p className="text-sm text-[#625f5c]">Belum ada pengajuan pencairan.</p>
        ) : (
          <div className="space-y-3">
            {withdrawals.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-[#e4e4e4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-sm">
                  <p className="font-mono-num font-bold text-[#25221e]">
                    {formatRupiah(w.amount)} · Kode {w.affiliateCode}
                  </p>
                  <p className="text-xs text-[#4a4743]">
                    {w.bankName} {w.accountNumber} a.n. {w.accountHolder} · Status: <strong>{w.status}</strong>
                    {w.transferRef ? ` · Ref: ${w.transferRef}` : ''}
                  </p>
                </div>
                {w.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const ref = window.prompt('Nomor referensi transfer (opsional):') || 'TRF-MANUAL';
                        await apiFetch(`/api/admin/withdrawals/${w.id}/process`, {
                          method: 'POST',
                          body: JSON.stringify({ status: 'paid', transferRef: ref }),
                        });
                        onToast('success', 'Pencairan ditandai lunas.');
                        load();
                      }}
                      className="btn-primary text-xs min-h-[38px] cursor-pointer"
                    >
                      Tandai Lunas
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const note = window.prompt('Alasan penolakan withdraw:') || 'Data rekening tidak sesuai.';
                        await apiFetch(`/api/admin/withdrawals/${w.id}/process`, {
                          method: 'POST',
                          body: JSON.stringify({ status: 'rejected', adminNote: note }),
                        });
                        onToast('success', 'Pengajuan pencairan ditolak.');
                        load();
                      }}
                      className="btn-secondary text-xs min-h-[38px] cursor-pointer"
                    >
                      Tolak
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
