import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatDateId, getCategoryTint } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';

interface ProgressOverview {
  streakCount: number;
  lastActiveDate: string | null;
  access: {
    hasMembership: boolean;
    hasAllTryouts: boolean;
    remainingTryoutQuota: number;
    membershipExpiresAt: number | null;
  };
  passingGrade: { TWK: number; TIU: number; TKP: number };
  stats: {
    completedTryouts: number;
    passedTryouts: number;
    completedMaterials: number;
    totalMaterials: number;
    reviewedFlashcards: number;
    totalMistakes: number;
  };
  scoreTrend: Array<{
    attemptId: string;
    packageTitle: string;
    finishedAt: number;
    twk: number;
    tiu: number;
    tkp: number;
    total: number;
    passedAll: boolean;
  }>;
  subTopicAnalysis: Array<{
    category: string;
    subTopic: string;
    earned: number;
    max: number;
    mistakes: number;
    accuracyPct: number;
  }>;
  recommendations: Array<{
    category: string;
    subTopic: string;
    accuracyPct: number;
    mistakes: number;
    material: { slug: string; title: string } | null;
    flashcardDeck: { slug: string; title: string } | null;
  }>;
}

export function CpnsOverviewPage({ me }: { me: MePayload | null }) {
  const [data, setData] = useState<ProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    if (!me?.user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ProgressOverview>('/api/progress/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat progres belajar.');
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
        title="Masuk untuk melihat Track Progress CPNS SKD"
        description="Grafik skor tryout, analisis kelemahan per sub-topik, Daily Streak, dan Smart Recommendation tersimpan otomatis pada akunmu."
        action={
          <Link to="/auth" className="btn-primary">
            Masuk atau Daftar Akun
          </Link>
        }
      />
    );
  }

  if (loading) return <LoadingState label="Menyiapkan ringkasan progres CPNS SKD..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-8">
      {/* Header + Daily Streak Card */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">
            Ruang Belajar CPNS SKD 2026
          </h1>
          <p className="mt-1 text-sm text-[#4a4743]">
            Pantau perkembangan skor CAT terhadap Passing Grade dan fokus perbaiki sub-topik terlemah.
          </p>
        </div>

        <div className="card-surface px-5 py-3.5 bg-[#fff6f0] border-[#f2d0be] flex items-center gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.05em] text-[#9a3412]">Daily Streak</p>
            <p className="font-mono-num text-2xl font-bold text-[#d63826]">{data.streakCount} hari</p>
          </div>
          <div className="h-9 w-px bg-[#f2d0be]" />
          <div className="text-xs text-[#7c2d12]">
            <p>Tryout selesai: <strong className="font-mono-num">{data.stats.completedTryouts}</strong></p>
            <p>Lulus PG: <strong className="font-mono-num">{data.stats.passedTryouts}</strong></p>
          </div>
        </div>
      </div>

      {/* Quick Navigation Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/cpns/tryout" className="card-surface p-5 bg-white hover:border-[#c9c7c5] transition-colors">
          <p className="text-xs font-semibold text-[#d63826]">TRYOUT CAT</p>
          <p className="mt-1 font-semibold text-[#25221e]">Mulai Simulasi 110 Soal</p>
          <p className="mt-1 text-xs text-[#625f5c]">
            {data.access.hasAllTryouts
              ? 'Semua 35 paket terbuka'
              : `Kuota paket: ${data.access.remainingTryoutQuota}`}
          </p>
        </Link>

        <Link to="/cpns/materi" className="card-surface p-5 bg-white hover:border-[#c9c7c5] transition-colors">
          <p className="text-xs font-semibold text-[#0f766e]">BELAJAR MATERI</p>
          <p className="mt-1 font-semibold text-[#25221e]">Baca Modul Kisi-Kisi</p>
          <p className="mt-1 text-xs text-[#625f5c] font-mono-num">
            {data.stats.completedMaterials} / {data.stats.totalMaterials} modul selesai
          </p>
        </Link>

        <Link to="/cpns/flashcard" className="card-surface p-5 bg-white hover:border-[#c9c7c5] transition-colors">
          <p className="text-xs font-semibold text-[#3f6639]">FLASHCARD SRS</p>
          <p className="mt-1 font-semibold text-[#25221e]">Latihan Hafalan Cepat</p>
          <p className="mt-1 text-xs text-[#625f5c] font-mono-num">
            {data.stats.reviewedFlashcards} kartu pernah diulang
          </p>
        </Link>

        <Link to="/cpns/mistakes" className="card-surface p-5 bg-white hover:border-[#c9c7c5] transition-colors">
          <p className="text-xs font-semibold text-[#b91c1c]">MISTAKE BANK</p>
          <p className="mt-1 font-semibold text-[#25221e]">Ulangi Soal Salahku</p>
          <p className="mt-1 text-xs text-[#625f5c] font-mono-num">
            {data.stats.totalMistakes} soal perlu perbaikan
          </p>
        </Link>
      </div>

      {/* Smart Recommendation: 3 Weakest Sub-Topics */}
      <section className="card-surface p-6 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#e4e4e4]">
          <div>
            <h2 className="text-lg font-semibold text-[#25221e]">
              Smart Recommendation: 3 Sub-Topik Terlemah
            </h2>
            <p className="text-sm text-[#625f5c]">
              Dihitung otomatis dari riwayat jawaban tryout terakhirmu.
            </p>
          </div>
          <Link to="/cpns/mistakes" className="text-sm font-semibold text-[#0f66ae] hover:underline">
            Buka Mistake Bank
          </Link>
        </div>

        {data.recommendations.length === 0 ? (
          <div className="py-6 text-sm text-[#4a4743]">
            Belum ada data tryout selesai. Kerjakan minimal 1 paket tryout agar sistem dapat mendeteksi 3 sub-topik terlemahmu.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.recommendations.map((rec) => {
              const tint = getCategoryTint(rec.category);
              return (
                <div key={rec.subTopic} className="rounded-xl border border-[#e4e4e4] p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{ backgroundColor: tint.bg, color: tint.ink }}
                      >
                        {rec.category}
                      </span>
                      <span className="font-mono-num text-sm font-bold text-[#b91c1c]">
                        {rec.accuracyPct}%
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-[15px] font-semibold text-[#25221e]">{rec.subTopic}</h3>
                    <p className="mt-1 text-xs text-[#625f5c]">
                      {rec.mistakes} soal salah atau TKP ≤ 3
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      to={rec.material ? `/cpns/materi?slug=${rec.material.slug}` : '/cpns/materi'}
                      className="btn-secondary text-xs px-3 py-1.5 min-h-[36px] flex-1"
                    >
                      Baca Materi
                    </Link>
                    <Link
                      to={rec.flashcardDeck ? `/cpns/flashcard?deck=${rec.flashcardDeck.slug}` : '/cpns/flashcard'}
                      className="btn-secondary text-xs px-3 py-1.5 min-h-[36px] flex-1"
                    >
                      Flashcard
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Score Trend vs Passing Grade */}
      <section className="card-surface p-6 bg-white">
        <h2 className="text-lg font-semibold text-[#25221e]">
          Perkembangan Skor Tryout vs Passing Grade (TWK 65, TIU 80, TKP 166)
        </h2>

        {data.scoreTrend.length === 0 ? (
          <div className="mt-4 py-6 text-sm text-[#4a4743]">
            Belum ada riwayat skor. Mulai dari Paket 1 (Gratis) untuk melihat grafik perkembanganmu.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                  <th className="py-2.5 pr-4 font-semibold">Paket</th>
                  <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                  <th className="py-2.5 px-3 font-semibold text-right">TWK (≥65)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">TIU (≥80)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">TKP (≥166)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                  <th className="py-2.5 pl-3 font-semibold">Status PG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0efef]">
                {data.scoreTrend.map((row) => (
                  <tr key={row.attemptId}>
                    <td className="py-3 pr-4 font-medium text-[#25221e]">
                      <Link to={`/cpns/tryout/result/${row.attemptId}`} className="hover:text-[#0f66ae] hover:underline">
                        {row.packageTitle}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#625f5c]">{formatDateId(row.finishedAt)}</td>
                    <td className={`py-3 px-3 text-right font-mono-num font-semibold ${row.twk >= 65 ? 'text-[#0f766e]' : 'text-[#b91c1c]'}`}>
                      {row.twk}
                    </td>
                    <td className={`py-3 px-3 text-right font-mono-num font-semibold ${row.tiu >= 80 ? 'text-[#0f766e]' : 'text-[#b91c1c]'}`}>
                      {row.tiu}
                    </td>
                    <td className={`py-3 px-3 text-right font-mono-num font-semibold ${row.tkp >= 166 ? 'text-[#0f766e]' : 'text-[#b91c1c]'}`}>
                      {row.tkp}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-bold text-[#25221e]">{row.total}</td>
                    <td className="py-3 pl-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.passedAll ? 'bg-[#ebf5f0] text-[#0f766e]' : 'bg-[#fef2f2] text-[#b91c1c]'
                        }`}
                      >
                        {row.passedAll ? 'Lulus PG' : 'Belum Lulus'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
