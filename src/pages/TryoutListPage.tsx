import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatRupiah } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { IconLock } from '../components/Icons';

interface PackageItem {
  id: string;
  packageNumber: number;
  title: string;
  difficultyTier: string;
  durationMinutes: number;
  questionCount: number;
  isFree: boolean;
  price: number;
  unlocked: boolean;
  canUnlockWithQuota: boolean;
  inProgressAttemptId: string | null;
  latestCompletedAttemptId: string | null;
  bestScore: number | null;
  passedAll: boolean;
  attemptCount: number;
}

export function TryoutListPage({ me }: { me: MePayload | null }) {
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [remainingQuota, setRemainingQuota] = useState(0);
  const [tierFilter, setTierFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ packages: PackageItem[]; remainingQuota: number }>('/api/tryout/packages');
      setPackages(res.packages);
      setRemainingQuota(res.remainingQuota);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar paket tryout.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (me === null) return;
    load();
  }, [me?.user?.id, me === null]);

  const handleStart = async (pkg: PackageItem) => {
    if (!me?.user) {
      navigate('/auth');
      return;
    }
    setBusyId(pkg.id);
    try {
      const res = await apiFetch<{ attemptId: string }>(`/api/tryout/packages/${pkg.id}/start`, {
        method: 'POST',
      });
      navigate(`/cpns/tryout/exam/${res.attemptId}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal memulai tryout.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlockQuota = async (pkg: PackageItem) => {
    setBusyId(pkg.id);
    try {
      await apiFetch(`/api/tryout/packages/${pkg.id}/unlock`, { method: 'POST' });
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal membuka paket.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = packages.filter((p) => tierFilter === 'ALL' || p.difficultyTier === tierFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">Tryout CAT BKN</h1>
          <p className="mt-1 text-sm text-[#4a4743]">
            Format 110 soal (30 TWK, 35 TIU termasuk 8 Figural SVG, 45 TKP) dengan durasi 100 menit dan cek Passing Grade otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {remainingQuota > 0 && (
            <span className="rounded-full bg-[#ebf5f0] px-3 py-1.5 text-xs font-semibold text-[#0f766e]">
              Kuota Paket Tersedia: <strong className="font-mono-num">{remainingQuota}</strong>
            </span>
          )}
          <Link to="/pricing" className="btn-secondary text-sm">
            Beli Bundling Tryout
          </Link>
        </div>
      </div>

      {/* Tier Filter */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter tier kesulitan">
        {['ALL', 'Fondasi', 'Standar BKN', 'HOTS'].map((tier) => (
          <button
            key={tier}
            type="button"
            role="tab"
            aria-selected={tierFilter === tier}
            onClick={() => setTierFilter(tier)}
            className={`min-h-[40px] px-3.5 rounded-full text-sm font-medium border transition-colors ${
              tierFilter === tier
                ? 'bg-[#25221e] text-white border-[#25221e]'
                : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
            }`}
          >
            {tier === 'ALL' ? 'Semua Tier' : tier}
          </button>
        ))}
      </div>

      {loading && <LoadingState label="Memuat paket tryout SKD..." />}
      {error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          title="Belum ada paket tryout yang diterbitkan"
          description="Admin dapat mengunggah file paket-01.json sampai paket-35.json melalui Admin Console (tab Bank Soal JSON) atau menjalankan script CLI import-packages."
          action={
            me?.user?.role === 'admin' || me?.user?.role === 'super_admin' ? (
              <Link to="/admin" className="btn-primary">
                Buka Admin Console untuk Upload JSON
              </Link>
            ) : undefined
          }
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((pkg) => (
            <div key={pkg.id} className="card-surface p-5 bg-white flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-semibold text-[#625f5c]">
                    PAKET #{String(pkg.packageNumber).padStart(2, '0')}
                  </span>
                  <span className="rounded-full bg-[#f9f7f6] border border-[#e4e4e4] px-2.5 py-0.5 text-xs font-medium text-[#4a4743]">
                    {pkg.difficultyTier}
                  </span>
                </div>

                <h2 className="mt-2.5 text-lg font-semibold text-[#25221e]">{pkg.title}</h2>
                <p className="mt-1 text-xs text-[#625f5c] font-mono-num">
                  {pkg.questionCount} soal · {pkg.durationMinutes} menit
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {pkg.isFree ? (
                    <span className="rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
                      Gratis
                    </span>
                  ) : pkg.unlocked ? (
                    <span className="rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
                      Terbuka
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-xs font-semibold text-[#4b5563]">
                      <IconLock className="w-3.5 h-3.5" />
                      {formatRupiah(pkg.price)}
                    </span>
                  )}

                  {pkg.bestScore !== null && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold font-mono-num ${
                        pkg.passedAll ? 'bg-[#ebf5f0] text-[#0f766e]' : 'bg-[#fef2f2] text-[#b91c1c]'
                      }`}
                    >
                      Skor Terbaik: {pkg.bestScore}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#e4e4e4] flex flex-col gap-2">
                {pkg.unlocked ? (
                  <>
                    <button
                      type="button"
                      disabled={busyId === pkg.id}
                      onClick={() => handleStart(pkg)}
                      className="btn-primary w-full text-sm"
                    >
                      {busyId === pkg.id
                        ? 'Menyiapkan ujian...'
                        : pkg.inProgressAttemptId
                        ? 'Lanjutkan Ujian'
                        : pkg.attemptCount > 0
                        ? 'Kerjakan Ulang'
                        : 'Mulai Tryout'}
                    </button>
                    {pkg.latestCompletedAttemptId && (
                      <Link
                        to={`/cpns/tryout/result/${pkg.latestCompletedAttemptId}`}
                        className="btn-secondary w-full text-sm"
                      >
                        Lihat Hasil & Pembahasan
                      </Link>
                    )}
                  </>
                ) : pkg.canUnlockWithQuota ? (
                  <button
                    type="button"
                    disabled={busyId === pkg.id}
                    onClick={() => handleUnlockQuota(pkg)}
                    className="btn-dark w-full text-sm"
                  >
                    {busyId === pkg.id ? 'Membuka...' : 'Buka dengan 1 Kuota Paket'}
                  </button>
                ) : (
                  <Link to={`/pricing?pkg=${pkg.id}`} className="btn-secondary w-full text-sm">
                    Buka Paket Ini
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
