import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { getCategoryTint } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';
import { MarkdownView } from '../components/MarkdownView';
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

interface QuizQuestion {
  card: FlashcardItem;
  options: Array<{ key: string; text: string; isCorrect: boolean }>;
}

interface QuizAnswerRecord {
  card: FlashcardItem;
  selectedKey: string;
  selectedText: string;
  correctText: string;
  isCorrect: boolean;
}

type RatingKey = 'again' | 'hard' | 'good' | 'easy';
type DeckMode = 'study' | 'exam';

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuizQuestions(sourceCards: FlashcardItem[], allPool: FlashcardItem[]): QuizQuestion[] {
  const keys = ['A', 'B', 'C', 'D'];
  return shuffleArray(sourceCards).map((card) => {
    const distractors = shuffleArray(
      allPool.filter((c) => c.id !== card.id && c.back.trim() !== card.back.trim())
    ).slice(0, 3);

    const rawOptions = shuffleArray([
      { text: card.back, isCorrect: true },
      ...distractors.map((d) => ({ text: d.back, isCorrect: false })),
    ]);

    return {
      card,
      options: rawOptions.map((opt, idx) => ({
        key: keys[idx] || String(idx + 1),
        text: opt.text,
        isCorrect: opt.isCorrect,
      })),
    };
  });
}

function formatDurationSec(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FlashcardsPage({ me }: { me: MePayload | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'TWK' | 'TIU' | 'TKP'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Active Deck state
  const [activeDeck, setActiveDeck] = useState<DeckSummary | null>(null);
  const [allCards, setAllCards] = useState<FlashcardItem[]>([]);
  const [studyCards, setStudyCards] = useState<FlashcardItem[]>([]);
  const [deckMode, setDeckMode] = useState<DeckMode>('study');

  // Study mode state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [sessionRatings, setSessionRatings] = useState<Record<RatingKey, number>>({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });

  // Exam mode state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOptKey, setSelectedOptKey] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswerRecord[]>([]);
  const [quizDone, setQuizDone] = useState(false);
  const [quizCombo, setQuizCombo] = useState(0);
  const [quizMaxCombo, setQuizMaxCombo] = useState(0);
  const [quizElapsedSec, setQuizElapsedSec] = useState(0);

  const selectedDeckSlug = searchParams.get('deck') || '';
  const initialModeParam = searchParams.get('mode') === 'exam' ? 'exam' : 'study';

  const loadDecks = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    if (me === null) return;
    loadDecks();
  }, [me?.user?.id, me === null, loadDecks]);

  const startExamSession = useCallback((sourceCards: FlashcardItem[], pool: FlashcardItem[]) => {
    const built = buildQuizQuestions(sourceCards, pool);
    setQuizQuestions(built);
    setQuizIdx(0);
    setSelectedOptKey(null);
    setQuizAnswers([]);
    setQuizDone(false);
    setQuizCombo(0);
    setQuizMaxCombo(0);
    setQuizElapsedSec(0);
    setDeckMode('exam');
  }, []);

  const resetStudySession = useCallback((sourceCards: FlashcardItem[], shuffle = false) => {
    setStudyCards(shuffle ? shuffleArray(sourceCards) : sourceCards);
    setCardIdx(0);
    setFlipped(false);
    setShowHint(false);
    setSessionDone(false);
    setSessionRatings({ again: 0, hard: 0, good: 0, easy: 0 });
    setDeckMode('study');
  }, []);

  useEffect(() => {
    if (!selectedDeckSlug) {
      setActiveDeck(null);
      setAllCards([]);
      setStudyCards([]);
      return;
    }
    const found = decks.find((d) => d.slug === selectedDeckSlug);
    if (!found || !found.unlocked) return;

    apiFetch<{ deck: DeckSummary; cards: FlashcardItem[] }>(`/api/flashcards/decks/${selectedDeckSlug}/cards`)
      .then((res) => {
        setActiveDeck(found);
        setAllCards(res.cards);
        if (initialModeParam === 'exam' && res.cards.length > 0) {
          startExamSession(res.cards, res.cards);
        } else {
          resetStudySession(res.cards, false);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Gagal membuka deck.');
      });
  }, [selectedDeckSlug, initialModeParam, decks, startExamSession, resetStudySession]);

  // Live timer in Exam Mode
  useEffect(() => {
    if (!activeDeck || deckMode !== 'exam' || quizDone || quizQuestions.length === 0) return;
    const timer = window.setInterval(() => {
      setQuizElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeDeck, deckMode, quizDone, quizQuestions.length]);

  const handleRate = useCallback(
    async (rating: RatingKey) => {
      const currentCard = studyCards[cardIdx];
      if (!currentCard || ratingBusy) return;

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

      setSessionRatings((prev) => ({ ...prev, [rating]: prev[rating] + 1 }));
      setFlipped(false);
      setShowHint(false);
      if (cardIdx < studyCards.length - 1) {
        setCardIdx((i) => i + 1);
      } else {
        setSessionDone(true);
        loadDecks();
      }
    },
    [studyCards, cardIdx, ratingBusy, me?.user, loadDecks]
  );

  const handleSelectQuizOption = useCallback(
    (optKey: string) => {
      if (selectedOptKey !== null) return;
      const q = quizQuestions[quizIdx];
      if (!q) return;
      const picked = q.options.find((o) => o.key === optKey);
      const correct = q.options.find((o) => o.isCorrect);
      if (!picked || !correct) return;

      setSelectedOptKey(optKey);
      const isCorrect = picked.isCorrect;

      if (isCorrect) {
        setQuizCombo((prev) => {
          const next = prev + 1;
          setQuizMaxCombo((max) => Math.max(max, next));
          return next;
        });
      } else {
        setQuizCombo(0);
      }

      setQuizAnswers((prev) => [
        ...prev,
        {
          card: q.card,
          selectedKey: optKey,
          selectedText: picked.text,
          correctText: correct.text,
          isCorrect,
        },
      ]);

      // Sync SM-2 review silently for logged-in users based on exam result
      if (me?.user) {
        apiFetch(`/api/flashcards/cards/${q.card.id}/review`, {
          method: 'POST',
          body: JSON.stringify({ rating: isCorrect ? 'good' : 'again' }),
        }).catch(() => {});
      }
    },
    [selectedOptKey, quizQuestions, quizIdx, me?.user]
  );

  const handleNextQuizQuestion = useCallback(() => {
    if (quizIdx < quizQuestions.length - 1) {
      setQuizIdx((i) => i + 1);
      setSelectedOptKey(null);
    } else {
      setQuizDone(true);
      loadDecks();
    }
  }, [quizIdx, quizQuestions.length, loadDecks]);

  // Keyboard shortcuts for snappy tactile interaction
  useEffect(() => {
    if (!activeDeck) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (deckMode === 'study' && !sessionDone) {
        if (e.code === 'Space') {
          e.preventDefault();
          setFlipped((f) => !f);
        } else if (flipped && !ratingBusy) {
          if (e.key === '1') handleRate('again');
          if (e.key === '2') handleRate('hard');
          if (e.key === '3') handleRate('good');
          if (e.key === '4') handleRate('easy');
        }
      } else if (deckMode === 'exam' && !quizDone) {
        if (selectedOptKey === null) {
          const map: Record<string, string> = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', a: 'A', b: 'B', c: 'C', d: 'D' };
          const key = map[e.key.toLowerCase()];
          if (key) {
            e.preventDefault();
            handleSelectQuizOption(key);
          }
        } else if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleNextQuizQuestion();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDeck,
    deckMode,
    sessionDone,
    flipped,
    ratingBusy,
    handleRate,
    quizDone,
    selectedOptKey,
    handleSelectQuizOption,
    handleNextQuizQuestion,
  ]);

  const filteredDecks = useMemo(
    () => (categoryFilter === 'ALL' ? decks : decks.filter((d) => d.category === categoryFilter)),
    [decks, categoryFilter]
  );

  if (loading) return <LoadingState label="Memuat deck Flashcard SRS..." />;
  if (error) return <ErrorState message={error} onRetry={loadDecks} />;

  // ==========================================
  // ACTIVE DECK VIEW (STUDY MODE + EXAM MODE)
  // ==========================================
  if (activeDeck && allCards.length > 0) {
    const tint = getCategoryTint(activeDeck.category);

    // 1. EXAM MODE
    if (deckMode === 'exam') {
      const currentQ = quizQuestions[quizIdx];
      const correctCount = quizAnswers.filter((a) => a.isCorrect).length;
      const wrongRecords = quizAnswers.filter((a) => !a.isCorrect);
      const scorePct = quizQuestions.length > 0 ? Math.round((correctCount / quizQuestions.length) * 100) : 0;

      return (
        <div className="max-w-2xl mx-auto space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: tint.bg, color: tint.ink }}
                >
                  Mode Ujian Flashcard
                </span>
                <span className="text-xs text-[#625f5c]">{activeDeck.subTopic}</span>
              </div>
              <h1 className="text-xl font-bold text-[#25221e] mt-1">{activeDeck.title}</h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => resetStudySession(allCards, false)}
                className="btn-secondary text-xs min-h-[38px] px-3 cursor-pointer"
              >
                Mode Kartu
              </button>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="btn-secondary text-xs min-h-[38px] px-3 cursor-pointer"
              >
                Semua Deck
              </button>
            </div>
          </div>

          {quizDone ? (
            <div className="space-y-5">
              {/* Exam Score Summary */}
              <div className="card-surface p-6 sm:p-8 bg-white text-center space-y-5">
                <div>
                  <span
                    className={`inline-flex rounded-full px-3.5 py-1 text-xs font-semibold ${
                      scorePct >= 80
                        ? 'bg-[#ebf5f0] text-[#0f766e]'
                        : scorePct >= 60
                          ? 'bg-[#fff5db] text-[#9a3412]'
                          : 'bg-[#fef2f2] text-[#b91c1c]'
                    }`}
                  >
                    {scorePct >= 80 ? 'Sangat Menguasai' : scorePct >= 60 ? 'Cukup Baik' : 'Perlu Latihan Lagi'}
                  </span>
                  <h2 className="mt-3 text-2xl font-bold text-[#25221e]">Hasil Ujian Flashcard</h2>
                  <p className="mt-1 text-sm text-[#4a4743]">
                    Semua hasil ujian otomatis tersinkronisasi dengan jadwal review SM-2 di akunmu.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                  <div className="rounded-xl border border-[#e4e4e4] bg-[#fefdfc] p-3.5">
                    <p className="text-[11px] text-[#625f5c]">Skor Akhir</p>
                    <p className="mt-1 font-mono-num text-2xl font-bold text-[#0f766e]">{scorePct}</p>
                    <p className="text-[11px] font-mono-num text-[#625f5c]">
                      {correctCount}/{quizQuestions.length} benar
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e4e4e4] bg-[#fefdfc] p-3.5">
                    <p className="text-[11px] text-[#625f5c]">Durasi</p>
                    <p className="mt-1 font-mono-num text-2xl font-bold text-[#25221e]">
                      {formatDurationSec(quizElapsedSec)}
                    </p>
                    <p className="text-[11px] text-[#625f5c]">menit:detik</p>
                  </div>
                  <div className="rounded-xl border border-[#e4e4e4] bg-[#fefdfc] p-3.5">
                    <p className="text-[11px] text-[#625f5c]">Combo Terbaik</p>
                    <p className="mt-1 font-mono-num text-2xl font-bold text-[#d63826]">{quizMaxCombo}x</p>
                    <p className="text-[11px] text-[#625f5c]">beruntun</p>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  {wrongRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        startExamSession(
                          wrongRecords.map((w) => w.card),
                          allCards
                        )
                      }
                      className="btn-primary text-sm cursor-pointer"
                    >
                      Uji Ulang {wrongRecords.length} Kartu yang Salah
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startExamSession(allCards, allCards)}
                    className={wrongRecords.length > 0 ? 'btn-secondary text-sm cursor-pointer' : 'btn-primary text-sm cursor-pointer'}
                  >
                    Ulangi Ujian Semua Kartu
                  </button>
                  <button
                    type="button"
                    onClick={() => resetStudySession(allCards, false)}
                    className="btn-secondary text-sm cursor-pointer"
                  >
                    Kembali ke Latihan Kartu
                  </button>
                </div>
              </div>

              {/* Wrong Answers Review */}
              {wrongRecords.length > 0 && (
                <div className="card-surface p-5 bg-white space-y-3">
                  <h3 className="text-base font-bold text-[#25221e]">
                    Evaluasi Kartu yang Perlu Diingat ({wrongRecords.length})
                  </h3>
                  <div className="divide-y divide-[#f0efef]">
                    {wrongRecords.map((w, i) => (
                      <div key={`${w.card.id}-${i}`} className="py-3.5 space-y-1.5 text-sm">
                        <p className="font-semibold text-[#25221e]">{w.card.front}</p>
                        <p className="text-xs text-[#b91c1c]">Jawabanmu: {w.selectedText}</p>
                        <p className="text-xs font-semibold text-[#0f766e]">Jawaban Benar: {w.correctText}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : currentQ ? (
            <div className="space-y-4">
              {/* Exam Progress & Live Stats */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#625f5c]">
                  <span className="font-mono-num font-semibold text-[#25221e]">
                    Soal {quizIdx + 1} / {quizQuestions.length}
                  </span>
                  <div className="flex items-center gap-3 font-mono-num">
                    {quizCombo >= 2 && (
                      <span className="rounded-full bg-[#fff6f0] border border-[#f2d0be] px-2.5 py-0.5 text-[11px] font-bold text-[#d63826]">
                        Combo {quizCombo}x
                      </span>
                    )}
                    <span>Benar: {correctCount}</span>
                    <span>{formatDurationSec(quizElapsedSec)}</span>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[#f0efef] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0f766e] transition-all duration-300"
                    style={{ width: `${Math.round(((quizIdx + (selectedOptKey ? 1 : 0)) / quizQuestions.length) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Question Card */}
              <div className="card-surface p-6 bg-white space-y-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#625f5c]">
                    Pilih jawaban yang paling tepat
                  </p>
                  <div className="mt-2 text-lg sm:text-[19px] font-semibold leading-relaxed text-[#25221e]">
                    <MarkdownView content={currentQ.card.front} compact />
                  </div>
                  {(currentQ.card.imageSvg || currentQ.card.imageUrl) && (
                    <div className="mt-4">
                      <SvgFrame svg={currentQ.card.imageSvg} imageUrl={currentQ.card.imageUrl} alt="Ilustrasi soal flashcard" />
                    </div>
                  )}
                </div>

                {/* Options A-D */}
                <div className="space-y-2.5">
                  {currentQ.options.map((opt) => {
                    const isPicked = selectedOptKey === opt.key;
                    const answered = selectedOptKey !== null;
                    let cls =
                      'border-[#e4e4e4] bg-white text-[#25221e] hover:border-[#25221e] hover:bg-[#f9f7f6]';
                    if (answered) {
                      if (opt.isCorrect) {
                        cls = 'border-[#0f766e] bg-[#ebf5f0] text-[#0f766e] font-semibold';
                      } else if (isPicked) {
                        cls = 'border-[#b91c1c] bg-[#fef2f2] text-[#b91c1c]';
                      } else {
                        cls = 'border-[#e4e4e4] bg-[#f9f7f6] text-[#625f5c] opacity-65';
                      }
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={answered}
                        onClick={() => handleSelectQuizOption(opt.key)}
                        className={`w-full min-h-[52px] rounded-xl border p-3.5 text-left text-sm leading-relaxed flex items-start gap-3 transition-colors ${cls} ${
                          !answered ? 'cursor-pointer' : ''
                        }`}
                      >
                        <span className="shrink-0 inline-flex h-6 w-6 items-center justify-center rounded-md border border-current text-xs font-mono-num font-bold mt-0.5">
                          {opt.key}
                        </span>
                        <span className="whitespace-pre-line">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Instant Feedback + Next Button */}
                {selectedOptKey !== null && (
                  <div className="pt-4 border-t border-[#e4e4e4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs">
                      {currentQ.options.find((o) => o.key === selectedOptKey)?.isCorrect ? (
                        <p className="font-bold text-[#0f766e]">Jawaban benar! Pertahankan ritmemu.</p>
                      ) : (
                        <p className="font-bold text-[#b91c1c]">
                          Belum tepat. Perhatikan jawaban hijau di atas sebelum lanjut.
                        </p>
                      )}
                      {currentQ.card.hint && (
                        <p className="mt-1 text-[#625f5c]">Catatan: {currentQ.card.hint}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleNextQuizQuestion}
                      className="btn-primary text-sm shrink-0 cursor-pointer"
                    >
                      {quizIdx < quizQuestions.length - 1 ? 'Soal Berikutnya' : 'Lihat Hasil Ujian'}
                    </button>
                  </div>
                )}
              </div>

              <p className="text-center text-[11px] text-[#625f5c]">
                Pintasan keyboard: tekan A/B/C/D atau 1-4 untuk menjawab, Enter untuk lanjut.
              </p>
            </div>
          ) : null}
        </div>
      );
    }

    // 2. INTERACTIVE 3D FLIP STUDY MODE
    const card = studyCards[cardIdx];
    const progressPct = studyCards.length > 0 ? Math.round(((cardIdx + (sessionDone ? 1 : 0)) / studyCards.length) * 100) : 0;

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: tint.bg, color: tint.ink }}
              >
                {activeDeck.subTopic}
              </span>
              <span className="text-xs text-[#625f5c]">Mode Latihan Kartu</span>
            </div>
            <h1 className="text-xl font-bold text-[#25221e] mt-1">{activeDeck.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!sessionDone && (
              <button
                type="button"
                onClick={() => resetStudySession(allCards, true)}
                className="btn-secondary text-xs min-h-[38px] px-3 cursor-pointer"
              >
                Acak Kartu
              </button>
            )}
            <button
              type="button"
              onClick={() => startExamSession(allCards, allCards)}
              className="btn-dark text-xs min-h-[38px] px-3.5 cursor-pointer"
            >
              Mode Ujian
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="btn-secondary text-xs min-h-[38px] px-3 cursor-pointer"
            >
              Semua Deck
            </button>
          </div>
        </div>

        {sessionDone ? (
          <div className="card-surface p-6 sm:p-8 bg-white text-center space-y-6">
            <div>
              <span className="inline-flex rounded-full bg-[#ebf5f0] px-3.5 py-1 text-xs font-semibold text-[#0f766e]">
                Sesi Latihan Selesai
              </span>
              <h2 className="mt-3 text-2xl font-bold text-[#25221e]">Siap Uji Hafalanmu Sekarang?</h2>
              <p className="mt-1.5 text-sm text-[#4a4743] max-w-md mx-auto">
                Semua {studyCards.length} kartu pada deck ini telah kamu pelajari. Lanjut ke Mode Ujian Flashcard pilihan ganda untuk memastikan materi benar-benar menempel.
              </p>
            </div>

            {/* Session Rating Breakdown */}
            <div className="grid grid-cols-4 gap-2.5 max-w-md mx-auto">
              <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-2.5">
                <p className="text-[11px] text-[#b91c1c]">Ulangi</p>
                <p className="font-mono-num text-lg font-bold text-[#b91c1c]">{sessionRatings.again}</p>
              </div>
              <div className="rounded-xl bg-[#fff6f0] border border-[#f2d0be] p-2.5">
                <p className="text-[11px] text-[#9a3412]">Sulit</p>
                <p className="font-mono-num text-lg font-bold text-[#9a3412]">{sessionRatings.hard}</p>
              </div>
              <div className="rounded-xl bg-[#ebf5f0] border border-[#cde7dc] p-2.5">
                <p className="text-[11px] text-[#0f766e]">Lumayan</p>
                <p className="font-mono-num text-lg font-bold text-[#0f766e]">{sessionRatings.good}</p>
              </div>
              <div className="rounded-xl bg-[#00b48a]/15 border border-[#00b48a]/40 p-2.5">
                <p className="text-[11px] text-[#0f766e]">Mudah</p>
                <p className="font-mono-num text-lg font-bold text-[#0f766e]">{sessionRatings.easy}</p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => startExamSession(allCards, allCards)}
                className="btn-primary text-sm px-6 cursor-pointer"
              >
                Mulai Ujian Flashcard ({allCards.length} Soal)
              </button>
              <button
                type="button"
                onClick={() => resetStudySession(allCards, true)}
                className="btn-secondary text-sm cursor-pointer"
              >
                Ulangi Kartu (Acak)
              </button>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="btn-secondary text-sm cursor-pointer"
              >
                Pilih Deck Lain
              </button>
            </div>
          </div>
        ) : card ? (
          <div className="space-y-4">
            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#625f5c]">
                <span className="font-mono-num font-semibold text-[#25221e]">
                  Kartu {cardIdx + 1} / {studyCards.length}
                </span>
                <span className="capitalize">Level: {card.difficulty}</span>
              </div>
              <div className="h-2 rounded-full bg-[#f0efef] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#d63826] transition-all duration-300"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
            </div>

            {/* Interactive 3D Flippable Card */}
            <div className="flashcard-scene">
              <div
                role="button"
                tabIndex={0}
                aria-label={flipped ? 'Sisi jawaban, klik untuk kembali ke pertanyaan' : 'Sisi pertanyaan, klik untuk membalik kartu'}
                onClick={() => setFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setFlipped((f) => !f);
                  }
                }}
                className={`flashcard-inner cursor-pointer select-none ${flipped ? 'is-flipped' : ''}`}
              >
                {/* FRONT FACE */}
                <div className="flashcard-face card-surface p-6 sm:p-8 bg-white min-h-[290px] flex flex-col justify-between hover:border-[#c9c7c5] transition-colors">
                  <div className="flex items-center justify-between text-xs text-[#625f5c]">
                    <span className="font-semibold uppercase tracking-[0.06em] text-[#d63826]">Pertanyaan</span>
                    <span className="text-[11px] rounded-full bg-[#f9f7f6] border border-[#e4e4e4] px-2.5 py-0.5">
                      Klik kartu / Spasi untuk balik
                    </span>
                  </div>

                  <div className="py-6 flex-1 flex flex-col justify-center">
                    <div className="text-[19px] sm:text-[22px] font-semibold leading-[1.55] text-[#25221e]">
                      <MarkdownView content={card.front} compact />
                    </div>
                    {(card.imageSvg || card.imageUrl) && (
                      <div className="mt-4">
                        <SvgFrame svg={card.imageSvg} imageUrl={card.imageUrl} alt="Ilustrasi flashcard" />
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#f0efef] flex items-center justify-between">
                    {card.hint ? (
                      showHint ? (
                        <p className="rounded-lg bg-[#fff5db] px-3 py-1.5 text-xs text-[#7c2d12]">
                          Petunjuk: {card.hint}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowHint(true);
                          }}
                          className="text-xs font-semibold text-[#0f66ae] hover:underline cursor-pointer"
                        >
                          Tampilkan Petunjuk
                        </button>
                      )
                    ) : (
                      <span className="text-xs text-[#625f5c]">Coba ingat jawabannya dulu sebelum dibalik</span>
                    )}
                    <span className="text-xs font-semibold text-[#25221e]">Balik Kartu</span>
                  </div>
                </div>

                {/* BACK FACE */}
                <div className="flashcard-face flashcard-face-back card-surface p-6 sm:p-8 bg-[#fffaf6] border-[#f2d0be] min-h-[290px] flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-[#9a3412]">
                    <span className="font-semibold uppercase tracking-[0.06em]">Jawaban</span>
                    <span className="text-[11px] rounded-full bg-white border border-[#f2d0be] px-2.5 py-0.5">
                      Klik untuk lihat pertanyaan lagi
                    </span>
                  </div>

                  <div className="py-6 flex-1 flex flex-col justify-center">
                    <div className="text-[18px] sm:text-[20px] font-medium leading-[1.65] text-[#25221e]">
                      <MarkdownView content={card.back} compact />
                    </div>
                    {card.hint && (
                      <p className="mt-4 rounded-lg bg-white border border-[#f2d0be] px-3 py-2 text-xs text-[#7c2d12]">
                        Catatan: {card.hint}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#f2d0be] text-xs text-[#9a3412] flex justify-between">
                    <span>Nilai tingkat penguasaanmu di bawah</span>
                    <span className="font-mono-num">Tombol 1-4</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Action / Rating Controls */}
            <div className="card-surface p-4 bg-white">
              {!flipped ? (
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="btn-primary w-full cursor-pointer"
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
                      className="min-h-[48px] rounded-[10px] border border-[#fecaca] bg-[#fef2f2] text-sm font-semibold text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer flex flex-col items-center justify-center"
                    >
                      <span>Ulangi</span>
                      <span className="text-[10px] font-mono-num opacity-75">Tombol 1</span>
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('hard')}
                      className="min-h-[48px] rounded-[10px] border border-[#f2d0be] bg-[#fff6f0] text-sm font-semibold text-[#9a3412] hover:bg-[#ffefe5] cursor-pointer flex flex-col items-center justify-center"
                    >
                      <span>Sulit</span>
                      <span className="text-[10px] font-mono-num opacity-75">Tombol 2</span>
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('good')}
                      className="min-h-[48px] rounded-[10px] border border-[#cde7dc] bg-[#ebf5f0] text-sm font-semibold text-[#0f766e] hover:bg-[#d8eee4] cursor-pointer flex flex-col items-center justify-center"
                    >
                      <span>Lumayan</span>
                      <span className="text-[10px] font-mono-num opacity-75">Tombol 3</span>
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => handleRate('easy')}
                      className="min-h-[48px] rounded-[10px] border border-[#00b48a] bg-[#00b48a] text-sm font-semibold text-white hover:bg-[#009975] cursor-pointer flex flex-col items-center justify-center"
                    >
                      <span>Mudah</span>
                      <span className="text-[10px] font-mono-num opacity-85">Tombol 4</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // ==========================================
  // DECK CATALOG VIEW
  // ==========================================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">Flashcard Interaktif & Ujian Hafalan</h1>
          <p className="mt-1 text-sm text-[#4a4743]">
            Balik kartu interaktif dengan jadwal SM-2, lalu langsung uji pemahamanmu lewat Mode Ujian Flashcard pilihan ganda.
          </p>
        </div>

        {/* Category Filter Pills */}
        {decks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'TWK', 'TIU', 'TKP'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#25221e] text-white border-[#25221e]'
                    : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
                }`}
              >
                {cat === 'ALL' ? 'Semua' : cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredDecks.length === 0 ? (
        <EmptyState
          title="Belum ada deck flashcard pada kategori ini"
          description="Admin dapat mengunggah JSON Flashcard melalui Admin Console (tab Materi & Flashcard)."
          action={
            me?.user?.role === 'admin' || me?.user?.role === 'super_admin' ? (
              <Link to="/admin?tab=content" className="btn-primary">
                Upload Flashcard JSON
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDecks.map((deck) => {
            const tint = getCategoryTint(deck.category);
            const masteryPct = deck.totalCards > 0 ? Math.round((deck.masteredCount / deck.totalCards) * 100) : 0;
            return (
              <div key={deck.id} className="card-surface p-5 bg-white flex flex-col justify-between hover:border-[#c9c7c5] transition-colors">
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

                  {/* Mastery Progress Bar */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#625f5c] font-mono-num">
                      <span>{deck.totalCards} kartu</span>
                      <span className="text-[#0f766e] font-semibold">Dikuasai {masteryPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#f0efef] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0f766e] transition-all"
                        style={{ width: `${masteryPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono-num text-[#d63826] font-semibold">
                      Perlu review: {deck.dueCount} kartu
                    </p>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-[#e4e4e4]">
                  {deck.unlocked ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSearchParams({ deck: deck.slug })}
                        className="btn-primary text-xs min-h-[42px] px-3 cursor-pointer"
                      >
                        Latihan Kartu
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchParams({ deck: deck.slug, mode: 'exam' })}
                        className="btn-secondary text-xs min-h-[42px] px-3 cursor-pointer"
                      >
                        Mode Ujian
                      </button>
                    </div>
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
