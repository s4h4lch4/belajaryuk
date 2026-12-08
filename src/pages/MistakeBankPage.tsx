import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { getCategoryTint } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';
import { MarkdownView } from '../components/MarkdownView';

interface MistakeItem {
  questionId: string;
  packageTitle: string;
  number: number;
  category: 'TWK' | 'TIU' | 'TKP';
  subTopic: string;
  question: string;
  imageSvg: string | null;
  imageUrl: string | null;
  options: Array<{ key: string; text: string; imageSvg: string | null; imageUrl: string | null; score: number }>;
  explanation: string;
  lastSelectedKey: string | null;
  lastScore: number;
}

export function MistakeBankPage({ me }: { me: MePayload | null }) {
  const [items, setItems] = useState<MistakeItem[]>([]);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [hasFullAccess, setHasFullAccess] = useState(false);
  const [category, setCategory] = useState('ALL');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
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
      const res = await apiFetch<{
        hasFullAccess: boolean;
        totalMistakes: number;
        items: MistakeItem[];
      }>(`/api/tryout/mistakes?category=${category}`);
      setItems(res.items);
      setTotalMistakes(res.totalMistakes);
      setHasFullAccess(res.hasFullAccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat Mistake Bank.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [me?.user?.id, category]);

  if (!me?.user) {
    return (
      <EmptyState
        title="Masuk untuk membuka Mistake Bank"
        description="Soal yang pernah salah dijawab (atau TKP ≤ 3) dikumpulkan otomatis agar kamu bisa fokus memperbaiki kelemahanmu."
        action={<Link to="/auth" className="btn-primary">Masuk Akun</Link>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">Mistake Bank (Bank Soal Salahku)</h1>
          <p className="mt-1 text-sm text-[#4a4743]">
            Kumpulan otomatis soal TWK/TIU yang salah dan soal TKP dengan skor ≤ 3 dari seluruh riwayat tryoutmu.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {['ALL', 'TWK', 'TIU', 'TKP'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border ${
                category === cat
                  ? 'bg-[#25221e] text-white border-[#25221e]'
                  : 'bg-white text-[#4a4743] border-[#e4e4e4]'
              }`}
            >
              {cat === 'ALL' ? 'Semua' : cat}
            </button>
          ))}
        </div>
      </div>

      {!hasFullAccess && totalMistakes > 10 && (
        <div className="rounded-xl border border-[#f2d0be] bg-[#fff6f0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#7c2d12]">
            Menampilkan 10 dari <strong className="font-mono-num">{totalMistakes}</strong> soal salah. Aktifkan Langganan Belajar untuk membuka seluruh Mistake Bank.
          </p>
          <Link to="/pricing" className="btn-primary text-xs shrink-0">
            Upgrade Langganan
          </Link>
        </div>
      )}

      {loading && <LoadingState label="Mengumpulkan daftar soal salahmu..." />}
      {error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          title="Mistake Bank masih kosong"
          description="Selesaikan minimal 1 paket Tryout CAT agar soal yang perlu diperbaiki otomatis tersimpan di sini."
          action={<Link to="/cpns/tryout" className="btn-primary">Mulai Tryout CAT</Link>}
        />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="space-y-4">
          {items.map((item) => {
            const tint = getCategoryTint(item.category);
            const isOpen = Boolean(revealed[item.questionId]);
            return (
              <article key={item.questionId} className="card-surface p-5 sm:p-6 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e4e4e4]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{ backgroundColor: tint.bg, color: tint.ink }}
                    >
                      {item.subTopic}
                    </span>
                    <span className="text-xs text-[#625f5c]">
                      {item.packageTitle} · No. {item.number}
                    </span>
                  </div>
                  <span className="rounded-full bg-[#fef2f2] px-2.5 py-0.5 text-xs font-semibold text-[#b91c1c] font-mono-num">
                    Terakhir: {item.lastSelectedKey || 'Kosong'} (Skor {item.lastScore})
                  </span>
                </div>

                <div className="mt-4 text-[15.5px] leading-[1.7] text-[#25221e] max-w-[72ch]">
                  <MarkdownView content={item.question} compact />
                </div>

                {(item.imageSvg || item.imageUrl) && (
                  <div className="mt-3">
                    <SvgFrame svg={item.imageSvg} imageUrl={item.imageUrl} alt="Gambar soal mistake bank" />
                  </div>
                )}

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setRevealed((prev) => ({ ...prev, [item.questionId]: !prev[item.questionId] }))}
                    className="btn-secondary text-xs min-h-[38px]"
                  >
                    {isOpen ? 'Sembunyikan Kunci & Pembahasan' : 'Tampilkan Kunci & Pembahasan'}
                  </button>
                </div>

                {isOpen && (
                  <div className="mt-4 space-y-3">
                    <div className="space-y-1.5">
                      {item.options.map((opt) => (
                        <div
                          key={opt.key}
                          className={`rounded-lg border px-3 py-2 text-sm flex items-start justify-between gap-3 ${
                            opt.score === 5 ? 'bg-[#ebf5f0]/80 border-[#00b48a]' : 'bg-[#fefdfc] border-[#e4e4e4]'
                          }`}
                        >
                          <span>
                            <strong className="font-mono-num mr-1.5">{opt.key}.</strong>
                            {opt.text}
                          </span>
                          <span className="font-mono-num text-xs font-semibold shrink-0">Skor {opt.score}</span>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl bg-[#f9f7f6] border border-[#e4e4e4] p-4 text-sm leading-[1.7] text-[#3a3733]">
                      <MarkdownView content={item.explanation} compact />
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
