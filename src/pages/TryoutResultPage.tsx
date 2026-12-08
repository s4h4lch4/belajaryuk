import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { getCategoryTint } from '../lib/format';
import { ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';
import { MarkdownView } from '../components/MarkdownView';

interface ResultPayload {
  attempt: {
    id: string;
    twkScore: number;
    tiuScore: number;
    tkpScore: number;
    totalScore: number;
    passedTwk: boolean;
    passedTiu: boolean;
    passedTkp: boolean;
    passedAll: boolean;
  };
  package: {
    id: string;
    title: string;
    difficultyTier: string;
  };
  passingGrade: { TWK: number; TIU: number; TKP: number };
  ranking: {
    rank: number;
    totalParticipants: number;
    percentile: number;
  };
  subTopicBreakdown: Array<{
    category: string;
    subTopic: string;
    earned: number;
    max: number;
    accuracyPct: number;
  }>;
  questions: Array<{
    id: string;
    number: number;
    category: 'TWK' | 'TIU' | 'TKP';
    subTopic: string;
    question: string;
    imageSvg: string | null;
    imageUrl: string | null;
    options: Array<{
      key: string;
      text: string;
      imageSvg: string | null;
      imageUrl: string | null;
      score: number;
    }>;
    explanation: string;
    selectedKey: string | null;
    earnedScore: number;
    isMistake: boolean;
  }>;
}

export function TryoutResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [data, setData] = useState<ResultPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterCat, setFilterCat] = useState<'ALL' | 'TWK' | 'TIU' | 'TKP' | 'MISTAKE'>('ALL');

  const load = async () => {
    if (!attemptId) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ResultPayload>(`/api/tryout/attempts/${attemptId}/result`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat hasil tryout.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [attemptId]);

  if (loading) return <LoadingState label="Memuat hasil dan pembahasan lengkap..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const { attempt, ranking, passingGrade } = data;
  const visibleQuestions = data.questions.filter((q) => {
    if (filterCat === 'MISTAKE') return q.isMistake;
    if (filterCat === 'ALL') return true;
    return q.category === filterCat;
  });

  return (
    <div className="space-y-8">
      {/* Result Hero */}
      <div className="card-surface p-6 sm:p-7 bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#e4e4e4]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c]">
              Hasil Tryout CAT BKN · {data.package.difficultyTier}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#25221e]">{data.package.title}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                attempt.passedAll ? 'bg-[#ebf5f0] text-[#0f766e]' : 'bg-[#fef2f2] text-[#b91c1c]'
              }`}
            >
              {attempt.passedAll ? 'Lulus Passing Grade' : 'Belum Lulus Passing Grade'}
            </span>
            <Link to="/cpns/tryout" className="btn-secondary text-sm">
              Kembali ke Daftar Paket
            </Link>
          </div>
        </div>

        {/* Scores + Ranking */}
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-xl border border-[#e4e4e4] p-4 bg-[#fff6f0]/60">
            <p className="text-xs font-medium text-[#625f5c]">Total Skor</p>
            <p className="mt-1 font-mono-num text-2xl font-bold text-[#25221e]">{attempt.totalScore}</p>
            <p className="text-xs text-[#625f5c] mt-0.5">Maksimal 550</p>
          </div>

          <div className="rounded-xl border border-[#e4e4e4] p-4">
            <p className="text-xs font-medium text-[#625f5c]">TWK (PG ≥ {passingGrade.TWK})</p>
            <p className={`mt-1 font-mono-num text-2xl font-bold ${attempt.passedTwk ? 'text-[#0f766e]' : 'text-[#b91c1c]'}`}>
              {attempt.twkScore}
            </p>
            <p className="text-xs text-[#625f5c] mt-0.5">{attempt.passedTwk ? 'Memenuhi PG' : 'Di bawah PG'}</p>
          </div>

          <div className="rounded-xl border border-[#e4e4e4] p-4">
            <p className="text-xs font-medium text-[#625f5c]">TIU (PG ≥ {passingGrade.TIU})</p>
            <p className={`mt-1 font-mono-num text-2xl font-bold ${attempt.passedTiu ? 'text-[#0f766e]' : 'text-[#b91c1c]'}`}>
              {attempt.tiuScore}
            </p>
            <p className="text-xs text-[#625f5c] mt-0.5">{attempt.passedTiu ? 'Memenuhi PG' : 'Di bawah PG'}</p>
          </div>

          <div className="rounded-xl border border-[#e4e4e4] p-4">
            <p className="text-xs font-medium text-[#625f5c]">TKP (PG ≥ {passingGrade.TKP})</p>
            <p className={`mt-1 font-mono-num text-2xl font-bold ${attempt.passedTkp ? 'text-[#0f766e]' : 'text-[#b91c1c]'}`}>
              {attempt.tkpScore}
            </p>
            <p className="text-xs text-[#625f5c] mt-0.5">{attempt.passedTkp ? 'Memenuhi PG' : 'Di bawah PG'}</p>
          </div>

          <div className="rounded-xl border border-[#e4e4e4] p-4 col-span-2 lg:col-span-1 bg-[#ebf5f0]/50">
            <p className="text-xs font-medium text-[#0f766e]">Ranking Paket</p>
            {ranking.totalParticipants < 10 ? (
              <>
                <p className="mt-1 text-base font-bold text-[#0f766e]">Menunggu Peserta</p>
                <p className="text-xs text-[#4a4743] mt-0.5">
                  Butuh min. 10 peserta ({ranking.totalParticipants}/10)
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 font-mono-num text-2xl font-bold text-[#0f766e]">
                  #{ranking.rank}
                  <span className="text-sm font-normal text-[#4a4743]"> / {ranking.totalParticipants}</span>
                </p>
                <p className="text-xs text-[#0f766e] mt-0.5 font-mono-num">Persentil {ranking.percentile}%</p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Sub-topic Accuracy */}
      <section className="card-surface p-6 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-lg font-semibold text-[#25221e]">Analisis Akurasi per Sub-Topik</h2>
          <Link to="/cpns" className="text-sm font-semibold text-[#0f66ae] hover:underline">
            Lihat Smart Recommendation
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.subTopicBreakdown.map((st) => (
            <div key={st.subTopic} className="rounded-xl border border-[#e4e4e4] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#25221e] truncate">{st.subTopic}</span>
                <span className="font-mono-num font-bold text-[#25221e]">{st.accuracyPct}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#f0efef] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${st.accuracyPct}%`,
                    backgroundColor: st.accuracyPct >= 70 ? '#00b48a' : st.accuracyPct >= 50 ? '#e87600' : '#d63826',
                  }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#625f5c] font-mono-num">
                Skor {st.earned} / {st.max}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Pembahasan Detail */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#25221e]">Pembahasan Detail per Soal</h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['ALL', 'Semua (110)'],
                ['MISTAKE', 'Salah / TKP ≤ 3'],
                ['TWK', 'TWK'],
                ['TIU', 'TIU'],
                ['TKP', 'TKP'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterCat(key)}
                className={`min-h-[38px] px-3 rounded-full text-xs font-semibold border ${
                  filterCat === key
                    ? 'bg-[#25221e] text-white border-[#25221e]'
                    : 'bg-white text-[#4a4743] border-[#e4e4e4]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {visibleQuestions.map((q) => {
            const tint = getCategoryTint(q.category);
            return (
              <article key={q.id} className="card-surface p-5 sm:p-6 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e4e4e4]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-sm font-bold text-[#25221e]">#{q.number}</span>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{ backgroundColor: tint.bg, color: tint.ink }}
                    >
                      {q.category}
                    </span>
                    <span className="text-xs text-[#625f5c]">{q.subTopic}</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold font-mono-num ${
                      q.earnedScore === 5
                        ? 'bg-[#ebf5f0] text-[#0f766e]'
                        : q.earnedScore >= 4
                        ? 'bg-[#fff5db] text-[#3f6639]'
                        : 'bg-[#fef2f2] text-[#b91c1c]'
                    }`}
                  >
                    Jawabanmu: {q.selectedKey || 'Kosong'} (+{q.earnedScore})
                  </span>
                </div>

                <div className="mt-4 text-[15.5px] leading-[1.7] text-[#25221e] max-w-[72ch]">
                  <MarkdownView content={q.question} compact />
                </div>

                {(q.imageSvg || q.imageUrl) && (
                  <div className="mt-3">
                    <SvgFrame svg={q.imageSvg} imageUrl={q.imageUrl} alt={`Gambar soal #${q.number}`} />
                  </div>
                )}

                <div className="mt-4 space-y-2">
                  {q.options.map((opt) => {
                    const isBest = opt.score === 5;
                    const isSelected = q.selectedKey === opt.key;
                    return (
                      <div
                        key={opt.key}
                        className={`rounded-lg border px-3.5 py-2.5 flex items-start justify-between gap-3 text-sm ${
                          isBest
                            ? 'bg-[#ebf5f0]/75 border-[#00b48a]'
                            : isSelected
                            ? 'bg-[#fef2f2] border-[#fca5a5]'
                            : 'bg-[#fefdfc] border-[#e4e4e4]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="font-mono-num font-bold text-[#25221e]">{opt.key}.</span>
                          <div className="min-w-0">
                            {opt.text && <p className="text-[#25221e]">{opt.text}</p>}
                            {(opt.imageSvg || opt.imageUrl) && (
                              <div className="mt-1.5">
                                <SvgFrame svg={opt.imageSvg} imageUrl={opt.imageUrl} alt={`Opsi ${opt.key}`} compact />
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="font-mono-num shrink-0 text-xs font-semibold text-[#4a4743]">
                          Skor {opt.score}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 rounded-xl bg-[#f9f7f6] border border-[#e4e4e4] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.05em] text-[#625f5c]">Pembahasan</p>
                  <div className="mt-1.5 text-sm leading-[1.7] text-[#3a3733]">
                    <MarkdownView content={q.explanation} compact />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
