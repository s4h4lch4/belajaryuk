import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatDateId, formatRupiah } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';

interface AffiliateResponse {
  registered: boolean;
  minWithdrawal: number;
  defaultCommissionRate?: number;
  defaultBuyerDiscountType?: string;
  defaultBuyerDiscountValue?: number;
  affiliate?: {
    id: string;
    code: string;
    status: 'pending' | 'active' | 'suspended';
    commissionRate: number;
    buyerDiscountType: 'percent' | 'fixed';
    buyerDiscountValue: number;
    bankName: string | null;
    accountNumber: string | null;
    accountHolder: string | null;
  };
  metrics?: {
    totalClicks: number;
    totalSignups: number;
    totalPaidOrders: number;
    totalEarned: number;
    availableBalance: number;
    pendingWithdrawal: number;
    totalWithdrawn: number;
  };
  commissions?: Array<{
    id: string;
    buyerEmailMasked: string;
    orderAmount: number;
    commissionRateSnapshot: number;
    commissionAmount: number;
    createdAt: number;
  }>;
  withdrawals?: Array<{
    id: string;
    amount: number;
    bankName: string;
    accountNumber: string;
    status: 'pending' | 'paid' | 'rejected';
    transferRef: string | null;
    createdAt: number;
  }>;
}

export function AffiliatePage({ me }: { me: MePayload | null }) {
  const [data, setData] = useState<AffiliateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Registration form
  const [desiredCode, setDesiredCode] = useState('');
  const [bankName, setBankName] = useState('BCA');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState('');

  // Withdraw form
  const [wdAmount, setWdAmount] = useState('');
  const [wdBank, setWdBank] = useState('BCA');
  const [wdAccNum, setWdAccNum] = useState('');
  const [wdAccHolder, setWdAccHolder] = useState('');
  const [wdBusy, setWdBusy] = useState(false);
  const [wdMsg, setWdMsg] = useState('');
  const [copiedText, setCopiedText] = useState('');

  const load = async () => {
    if (!me?.user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<AffiliateResponse>('/api/affiliate/me');
      setData(res);
      if (res.affiliate) {
        setWdBank(res.affiliate.bankName || 'BCA');
        setWdAccNum(res.affiliate.accountNumber || '');
        setWdAccHolder(res.affiliate.accountHolder || me.user.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data affiliate.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [me?.user?.id]);

  if (!me?.user) {
    return (
      <EmptyState
        title="Program Affiliate BelajarYuk Terbuka untuk Semua User"
        description="Bagikan link referral unikmu. Pembeli mendapat diskon langsung saat checkout, dan kamu mendapat komisi setiap transaksi yang terverifikasi."
        action={<Link to="/auth?mode=register" className="btn-primary">Daftar Akun untuk Gabung Affiliate</Link>}
      />
    );
  }

  if (loading) return <LoadingState label="Memuat dashboard affiliate..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormMsg('');
    try {
      await apiFetch('/api/affiliate/register', {
        method: 'POST',
        body: JSON.stringify({ desiredCode, bankName, accountNumber, accountHolder }),
      });
      await load();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : 'Gagal mendaftar affiliate.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWdBusy(true);
    setWdMsg('');
    try {
      await apiFetch('/api/affiliate/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(wdAmount),
          bankName: wdBank,
          accountNumber: wdAccNum,
          accountHolder: wdAccHolder,
        }),
      });
      setWdAmount('');
      setWdMsg('Pengajuan pencairan berhasil dikirim dan menunggu proses Admin.');
      await load();
    } catch (err) {
      setWdMsg(err instanceof Error ? err.message : 'Gagal mengajukan pencairan.');
    } finally {
      setWdBusy(false);
    }
  };

  // Not yet registered
  if (!data.registered) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#25221e]">Daftar Program Affiliate</h1>
          <p className="mt-1.5 text-sm text-[#4a4743]">
            Terbuka untuk semua pengguna BelajarYuk. Komisi awal{' '}
            <strong className="font-mono-num">{data.defaultCommissionRate}%</strong> per transaksi lunas, dan pembeli yang memakai kodemu mendapat diskon{' '}
            <strong className="font-mono-num">
              {data.defaultBuyerDiscountType === 'fixed'
                ? formatRupiah(data.defaultBuyerDiscountValue || 0)
                : `${data.defaultBuyerDiscountValue}%`}
            </strong>.
          </p>
        </div>

        <form onSubmit={handleRegister} className="card-surface p-6 bg-white space-y-4">
          <div>
            <label htmlFor="aff-code" className="block text-sm font-medium text-[#25221e] mb-1.5">
              Pilih Kode Referral Unikmu
            </label>
            <input
              id="aff-code"
              type="text"
              required
              minLength={4}
              maxLength={16}
              value={desiredCode}
              onChange={(e) => setDesiredCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="Contoh: CPNS2026BUDI"
              className="input-field font-mono-num uppercase"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="aff-bank" className="block text-sm font-medium text-[#25221e] mb-1.5">
                Bank / E-Wallet Pencairan
              </label>
              <select
                id="aff-bank"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="input-field"
              >
                {['BCA', 'BRI', 'BNI', 'Mandiri', 'GoPay', 'DANA', 'OVO', 'ShopeePay'].map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="aff-acc" className="block text-sm font-medium text-[#25221e] mb-1.5">
                Nomor Rekening / HP
              </label>
              <input
                id="aff-acc"
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Nomor rekening atau e-wallet"
                className="input-field font-mono-num"
              />
            </div>
          </div>

          <div>
            <label htmlFor="aff-holder" className="block text-sm font-medium text-[#25221e] mb-1.5">
              Nama Pemilik Rekening
            </label>
            <input
              id="aff-holder"
              type="text"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Sesuai buku tabungan / akun e-wallet"
              className="input-field"
            />
          </div>

          {formMsg && <p className="text-sm text-[#b91c1c]">{formMsg}</p>}

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Mendaftarkan...' : 'Ajukan Pendaftaran Affiliate'}
          </button>
        </form>
      </div>
    );
  }

  const aff = data.affiliate!;
  const metrics = data.metrics!;
  const refLink = `${window.location.origin}/?ref=${aff.code}`;
  const discountDisplay =
    aff.buyerDiscountType === 'fixed'
      ? formatRupiah(aff.buyerDiscountValue)
      : `${aff.buyerDiscountValue}%`;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(''), 2000);
  };

  const waUrl = `https://wa.me/?text=${encodeURIComponent(
    `Latihan CPNS SKD 2026 di BelajarYuk (Tryout CAT 110 soal + Materi + Flashcard SRS). Pakai kode referral ${aff.code} biar dapat diskon ${discountDisplay}: ${refLink}`
  )}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#25221e]">Dashboard Affiliate</h1>
          <p className="mt-1 text-sm text-[#4a4743]">
            Komisi kamu: <strong className="font-mono-num text-[#0f766e]">{aff.commissionRate}%</strong> per transaksi · Diskon untuk pembelimu:{' '}
            <strong className="font-mono-num text-[#d63826]">{discountDisplay}</strong>
          </p>
        </div>
        <span
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            aff.status === 'active'
              ? 'bg-[#ebf5f0] text-[#0f766e]'
              : aff.status === 'pending'
              ? 'bg-[#fdf0e4] text-[#9a3412]'
              : 'bg-[#fef2f2] text-[#b91c1c]'
          }`}
        >
          Status: {aff.status === 'active' ? 'Aktif' : aff.status === 'pending' ? 'Menunggu ACC Admin' : 'Nonaktif'}
        </span>
      </div>

      {/* Share Box */}
      <div className="card-surface p-6 bg-[#fff6f0]/65 border-[#f2d0be] space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-[#9a3412]">Link Referral (Cookie 30 Hari)</p>
            <p className="mt-1 font-mono-num text-sm bg-white border border-[#e4e4e4] rounded-lg px-3 py-2.5 truncate">
              {refLink}
            </p>
          </div>
          <div className="md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-[#9a3412]">Kode</p>
            <p className="mt-1 font-mono-num text-sm font-bold bg-white border border-[#e4e4e4] rounded-lg px-3 py-2.5 text-center">
              {aff.code}
            </p>
          </div>
          <div className="md:col-span-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyToClipboard(refLink, 'link')}
              className="btn-primary text-xs flex-1"
            >
              {copiedText === 'link' ? 'Link Disalin' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => copyToClipboard(aff.code, 'code')}
              className="btn-secondary text-xs flex-1"
            >
              {copiedText === 'code' ? 'Kode Disalin' : 'Copy Kode'}
            </button>
            <a href={waUrl} target="_blank" rel="noreferrer" className="btn-dark text-xs flex-1">
              Share WA
            </a>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Saldo Tersedia</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#0f766e]">{formatRupiah(metrics.availableBalance)}</p>
        </div>
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Pending Pencairan</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#25221e]">{formatRupiah(metrics.pendingWithdrawal)}</p>
        </div>
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Total Dicairkan</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#25221e]">{formatRupiah(metrics.totalWithdrawn)}</p>
        </div>
        <div className="card-surface p-4 bg-white">
          <p className="text-xs text-[#625f5c]">Klik / Daftar / Lunas</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[#25221e]">
            {metrics.totalClicks} / {metrics.totalSignups} / {metrics.totalPaidOrders}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Commissions History */}
        <section className="lg:col-span-7 card-surface p-6 bg-white">
          <h2 className="text-lg font-semibold text-[#25221e]">Riwayat Transaksi Referral</h2>
          {(!data.commissions || data.commissions.length === 0) ? (
            <p className="mt-4 text-sm text-[#625f5c]">
              Belum ada transaksi lunas dari kode referralmu. Bagikan link di atas untuk mulai menghasilkan komisi.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 px-2">Pembeli</th>
                    <th className="py-2 px-2 text-right">Order</th>
                    <th className="py-2 pl-2 text-right">Komisi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0efef]">
                  {data.commissions.map((cm) => (
                    <tr key={cm.id}>
                      <td className="py-2.5 pr-3 text-xs text-[#625f5c]">{formatDateId(cm.createdAt)}</td>
                      <td className="py-2.5 px-2 font-mono-num text-xs">{cm.buyerEmailMasked}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-xs">{formatRupiah(cm.orderAmount)}</td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-semibold text-[#0f766e]">
                        +{formatRupiah(cm.commissionAmount)} ({cm.commissionRateSnapshot}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Withdraw Form */}
        <section className="lg:col-span-5 card-surface p-6 bg-white space-y-4">
          <h2 className="text-lg font-semibold text-[#25221e]">Ajukan Pencairan (Withdraw)</h2>
          <p className="text-xs text-[#625f5c]">
            Minimum pencairan <strong className="font-mono-num">{formatRupiah(data.minWithdrawal)}</strong> ke Bank atau E-Wallet.
          </p>

          <form onSubmit={handleWithdraw} className="space-y-3">
            <div>
              <label htmlFor="wd-amount" className="block text-xs font-medium text-[#25221e] mb-1">
                Nominal Pencairan (Rp)
              </label>
              <input
                id="wd-amount"
                type="number"
                min={data.minWithdrawal}
                max={metrics.availableBalance}
                required
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                placeholder={String(data.minWithdrawal)}
                className="input-field font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="wd-bank" className="block text-xs font-medium text-[#25221e] mb-1">
                Bank / E-Wallet
              </label>
              <select id="wd-bank" value={wdBank} onChange={(e) => setWdBank(e.target.value)} className="input-field">
                {['BCA', 'BRI', 'BNI', 'Mandiri', 'GoPay', 'DANA', 'OVO', 'ShopeePay'].map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="wd-acc" className="block text-xs font-medium text-[#25221e] mb-1">
                Nomor Rekening / E-Wallet
              </label>
              <input
                id="wd-acc"
                type="text"
                required
                value={wdAccNum}
                onChange={(e) => setWdAccNum(e.target.value)}
                className="input-field font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="wd-holder" className="block text-xs font-medium text-[#25221e] mb-1">
                Atas Nama
              </label>
              <input
                id="wd-holder"
                type="text"
                required
                value={wdAccHolder}
                onChange={(e) => setWdAccHolder(e.target.value)}
                className="input-field"
              />
            </div>

            {wdMsg && <p className="text-xs font-medium text-[#0f766e]">{wdMsg}</p>}

            <button
              type="submit"
              disabled={wdBusy || aff.status !== 'active' || metrics.availableBalance < data.minWithdrawal}
              className="btn-primary w-full text-sm"
            >
              {wdBusy ? 'Mengirim...' : 'Ajukan Pencairan'}
            </button>
          </form>

          {data.withdrawals && data.withdrawals.length > 0 && (
            <div className="pt-4 border-t border-[#e4e4e4] space-y-2">
              <p className="text-xs font-semibold text-[#625f5c]">Riwayat Pencairan</p>
              {data.withdrawals.map((w) => (
                <div key={w.id} className="text-xs flex items-center justify-between py-1.5 border-b border-[#f0efef]">
                  <div>
                    <p className="font-mono-num font-semibold text-[#25221e]">{formatRupiah(w.amount)}</p>
                    <p className="text-[#625f5c]">{w.bankName} · {w.accountNumber}</p>
                  </div>
                  <span className="font-semibold capitalize text-[#4a4743]">{w.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
