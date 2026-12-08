import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { getCategoryTint } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';
import { IconLock } from '../components/Icons';

interface DeckSummary {
  id: string;
  slug: string;
  category: 'TWK' | 'TIU' | 'TKP';
  subTopic: string;
  title: string;
  description: string;
  isFree: boolean;
  unlocked: boolean;
  totalCards: number;
  dueCount: number;
  masteredCount: number;
}

interface FlashcardItem {
  id: string;
  number: number;
  difficulty: string;
  front: string;
  back: string;
  hint: string | null;
  imageSvg: string | null;
  imageUrl: string | null;
  review: {
    intervalDays: number;
    repetitions: number;
    isDue: boolean;
  };
}

export function FlashcardsPage({ me }: { me: MePayload | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeDeck, setActiveDeck] = useState<DeckSummary | null>(null);
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);

  const selectedDeckSlug = searchParams.get('deck') || '';

  const loadDecks = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ decks: DeckSummary[] }>('/api/flashcards/decks');
      setDecks(res.decks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat deck flashcard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDecks();
  }, [me?.user?.id]);

  useEffect(() => {
    if (!selectedDeckSlug) {
      setActiveDeck(null);
      setCards([]);
      return;
    }
    const found = decks.find((d) => d.slug === selectedDeckSlug);
    if (!found) return;
    if (!found.unlocked) return;

    apiFetch<{ deck: DeckSummary; cards: FlashcardItem[] }>(`/api/flashcards/decks/${selectedDeckSlug}/cards`)
      .then((res) => {
        setActiveDeck(found);
        setCards(res.cards);
        setCardIdx(0);
        setFlipped(false);
        setShowHint(false);
        setSessionDone(false);
      })
      .catch((err) => {
        alert(err instanceof Error ? err.message : 'Gagal membuka deck.');
      });
  }, [selectedDeckSlug, decks]);

  const handleRate = async (rating: 'again' | 'hard' | 'good' | 'easy') => {
    const currentCard = cards[cardIdx];
    if (!currentCard) return;

    if (me?.user) {
      setRatingBusy(true);
      try {
        await apiFetch(`/api/flashcards/cards/${currentCard.id}/review`, {
          method: 'POST',
          body: JSON.stringify({ rating }),
        });
      } catch {
        // continue gracefully
      } finally {
        setRatingBusy(false);
      }
    }

    setFlipped(false);
    setShowHint(false);
    if (cardIdx < cards.length - 1) {
      setCardIdx((i) => i + 1);
    } else {
      setSessionDone(true);
      loadDecks();
    }
  };

  if (loading) return <LoadingState label="Memuat deck Flashcard SRS..." />;
  if (error) return <ErrorState message={error} onRetry={loadDecks} />;

  // Active Study Mode
  if (activeDeck && cards.length > 0) {
    const card = cards[cardIdx];
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#625f5c]">{activeDeck.subTopic}</p>
            <h1 className="text-xl font-bold text-[#25221e]">{activeDeck.title}</h1>
          </div>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="btn-secondary text-sm"
          >
            Semua Deck
          </button>
        </div>

        {sessionDone ? (
          <div className="card-surface p-8 bg-white text-center">
            <h2 className="text-xl font-bold text-[#0f766e]">Sesi Flashcard Selesai</h2>
            <p className="mt-2 text-sm text-[#4a4743]">
              Semua {cards.length} kartu pada deck ini telah diulas. Algoritma SM-2 telah menjadwalkan ulang kartu sesuai tingkat penguasaanmu.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setCardIdx(0);
                  setSessionDone(false);
                  setFlipped(false);
                }}
                className="btn-secondary"
              >
                Ulangi Deck Ini
              </button>
              <button type="button" onClick={() => setSearchParams({})} className="btn-primary">
                Pilih Deck Lain
              </button>
            </div>
          </div>
        ) : (
          <div className="card-surface p-6 sm:p-8 bg-white">
            <div className="flex items-center justify-between text-xs text-[#625f5c] pb-4 border-b border-[#e4e4e4]">
              <span className="font-mono-num font-semibold">
                Kartu {cardIdx + 1} / {cards.length}
              </span>
              <span className="capitalize">Level: {card.difficulty}</span>
            </div>

            <div className="py-8 min-h-[210px] flex flex-col justify-center">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c] mb-2">
                {flipped ? 'Jawaban' : 'Pertanyaan'}
              </p>

              <p className="text-[18px] sm:text-[20px] font-medium leading-[1.6] text-[#25221e] whitespace-pre-line">
                {flipped ? card.back : card.front}
              </p>

              {(card.imageSvg || card.imageUrl) && !flipped && (
                <div className="mt-4">
                  <SvgFrame svg={card.imageSvg} imageUrl={card.imageUrl} alt="Ilustrasi flashcard" />
                </div>
              )}

              {!flipped && card.hint && (
                <div className="mt-5">
                  {showHint ? (
                    <p className="rounded-lg bg-[#fff5db] px-3.5 py-2 text-xs text-[#7c2d12]">
                      Petunjuk: {card.hint}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowHint(true)}
                      className="text-xs font-semibold text-[#0f66ae] hover:underline"
                    >
                      Tampilkan Petunjuk
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-[#e4e4e4]">
              {!flipped ? (
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="btn-primary w-full"
                >
                  Balik Kartu untuk Lihat Jawaban
                </button>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-center text-[#625f5c]">
                    Seberapa mudah kamu mengingat jawaban ini?
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('again')}
                      className="min-h-[44px] rounded-[10px] border border-[#fecaca] bg-[#fef2f2] text-sm font-semibold text-[#b91c1c] hover:bg-[#fee2e2]"
                    >
                      Ulangi
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('hard')}
                      className="min-h-[44px] rounded-[10px] border border-[#f2d0be] bg-[#fff6f0] text-sm font-semibold text-[#9a3412] hover:bg-[#ffefe5]"
                    >
                      Sulit
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('good')}
                      className="min-h-[44px] rounded-[10px] border border-[#cde7dc] bg-[#ebf5f0] text-sm font-semibold text-[#0f766e] hover:bg-[#d8eee4]"
                    >
                      Lumayan
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('easy')}
                      className="min-h-[44px] rounded-[10px] border border-[#00b48a] bg-[#00b48a] text-sm font-semibold text-white hover:bg-[#009975]"
                    >
                      Mudah
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">Flashcard Spaced Repetition</h1>
        <p className="mt-1 text-sm text-[#4a4743]">
          Latihan hafalan cepat pasal UUD 1945, rumus TIU, dan kata kunci skor 5 TKP dengan penjadwalan SM-2.
        </p>
      </div>

      {decks.length === 0 ? (
        <EmptyState
          title="Belum ada deck flashcard"
          description="Admin dapat mengunggah JSON Flashcard melalui Admin Console (tab Flashcard JSON) atau menjalankan npm run import:content."
          action={me?.user?.role === 'admin' || me?.user?.role === 'super_admin' ? <Link to="/admin" className="btn-primary">Upload Flashcard JSON</Link> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {decks.map((deck) => {
            const tint = getCategoryTint(deck.category);
            return (
              <div key={deck.id} className="card-surface p-5 bg-white flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{ backgroundColor: tint.bg, color: tint.ink }}
                    >
                      {deck.subTopic}
                    </span>
                    {deck.isFree ? (
                      <span className="text-xs font-semibold text-[#0f766e]">Gratis</span>
                    ) : !deck.unlocked ? (
                      <IconLock className="w-4 h-4 text-[#625f5c]" />
                    ) : null}
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-[#25221e]">{deck.title}</h2>
                  <p className="mt-1.5 text-sm text-[#4a4743] leading-relaxed">{deck.description}</p>

                  <div className="mt-4 flex items-center gap-4 text-xs text-[#625f5c] font-mono-num">
                    <span>Total: {deck.totalCards} kartu</span>
                    <span className="text-[#d63826] font-semibold">Perlu review: {deck.dueCount}</span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-[#e4e4e4]">
                  {deck.unlocked ? (
                    <button
                      type="button"
                      onClick={() => setSearchParams({ deck: deck.slug })}
                      className="btn-primary w-full text-sm"
                    >
                      Mulai Latihan Kartu
                    </button>
                  ) : (
                    <Link to="/pricing" className="btn-secondary w-full text-sm">
                      Buka dengan Langganan Belajar
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
