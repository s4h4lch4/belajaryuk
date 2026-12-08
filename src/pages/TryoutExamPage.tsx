import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatTimer, getCategoryTint } from '../lib/format';
import { ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';
import { MarkdownView } from '../components/MarkdownView';
import { IconClose, IconFlag, IconGrid } from '../components/Icons';

interface ExamQuestion {
  id: string;
  number: number;
  category: 'TWK' | 'TIU' | 'TKP';
  subTopic: string;
  difficulty: string;
  question: string;
  imageSvg: string | null;
  imageUrl: string | null;
  options: Array<{
    key: 'A' | 'B' | 'C' | 'D' | 'E';
    text: string;
    imageSvg: string | null;
    imageUrl: string | null;
  }>;
}

interface ExamPayload {
  attempt: {
    id: string;
    status: string;
    remainingSeconds: number;
  };
  package: {
    id: string;
    title: string;
    difficultyTier: string;
  };
  questions: ExamQuestion[];
  answers: Record<number, { selectedKey: string | null; isFlagged: boolean }>;
}

export function TryoutExamPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [exam, setExam] = useState<ExamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, { selectedKey: string | null; isFlagged: boolean }>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(6000);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mobileGridOpen, setMobileGridOpen] = useState(false);

  const dirtySetRef = useRef<Set<number>>(new Set());
  const answersRef = useRef(answers);
  const remainingRef = useRef(remainingSeconds);
  answersRef.current = answers;
  remainingRef.current = remainingSeconds;

  const storageKey = attemptId ? `belajaryuk_exam_${attemptId}` : '';

  useEffect(() => {
    if (!attemptId) return;
    let active = true;
    setLoading(true);
    apiFetch<ExamPayload>(`/api/tryout/attempts/${attemptId}`)
      .then((res) => {
        if (!active) return;
        if (res.attempt.status === 'completed') {
          navigate(`/cpns/tryout/result/${attemptId}`, { replace: true });
          return;
        }
        setExam(res);

        // Merge localStorage backup if fresher
        let mergedAnswers = { ...res.answers };
        let initialTime = res.attempt.remainingSeconds;
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              answers?: Record<number, { selectedKey: string | null; isFlagged: boolean }>;
              remainingSeconds?: number;
            };
            if (parsed.answers) mergedAnswers = { ...mergedAnswers, ...parsed.answers };
            if (typeof parsed.remainingSeconds === 'number' && parsed.remainingSeconds < initialTime) {
              initialTime = parsed.remainingSeconds;
            }
          }
        } catch {
          // ignore
        }

        setAnswers(mergedAnswers);
        setRemainingSeconds(initialTime);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat soal ujian.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attemptId, navigate, storageKey]);

  const syncToServer = useCallback(async () => {
    if (!exam || !attemptId || submitting) return;
    const dirtyNumbers = Array.from(dirtySetRef.current);
    const payloadAnswers = dirtyNumbers
      .map((num) => {
        const q = exam.questions.find((item) => item.number === num);
        if (!q) return null;
        const a = answersRef.current[num] || { selectedKey: null, isFlagged: false };
        return {
          questionId: q.id,
          questionNumber: q.number,
          selectedKey: a.selectedKey,
          isFlagged: a.isFlagged,
        };
      })
      .filter(Boolean);

    dirtySetRef.current.clear();
    setSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; remainingSeconds?: number }>(
        `/api/tryout/attempts/${attemptId}/save`,
        {
          method: 'POST',
          body: JSON.stringify({
            remainingSeconds: remainingRef.current,
            answers: payloadAnswers,
          }),
        }
      );
      setSaveFailed(false);
      if (typeof res?.remainingSeconds === 'number') {
        setRemainingSeconds(res.remainingSeconds);
      }
    } catch {
      setSaveFailed(true);
      // Re-mark dirty so next tick retries
      dirtyNumbers.forEach((n) => dirtySetRef.current.add(n));
    } finally {
      setSaving(false);
    }
  }, [exam, attemptId, submitting]);

  const handleSubmitExam = useCallback(async () => {
    if (!exam || !attemptId || submitting) return;
    setSubmitting(true);
    try {
      const allAnswers = exam.questions.map((q) => {
        const a = answersRef.current[q.number] || { selectedKey: null, isFlagged: false };
        return {
          questionId: q.id,
          questionNumber: q.number,
          selectedKey: a.selectedKey,
          isFlagged: a.isFlagged,
        };
      });

      await apiFetch(`/api/tryout/attempts/${attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          remainingSeconds: remainingRef.current,
          answers: allAnswers,
        }),
      });
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      navigate(`/cpns/tryout/result/${attemptId}`, { replace: true });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal mengirim jawaban. Coba lagi.');
      setSubmitting(false);
    }
  }, [exam, attemptId, submitting, navigate, storageKey]);

  // Countdown timer
  useEffect(() => {
    if (!exam || submitting) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [exam, submitting, handleSubmitExam]);

  // Periodic server auto-save every 20s + localStorage save
  useEffect(() => {
    if (!exam || !storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ answers, remainingSeconds }));
    } catch {
      // ignore
    }
  }, [answers, remainingSeconds, exam, storageKey]);

  useEffect(() => {
    if (!exam) return;
    const timer = window.setInterval(() => {
      syncToServer();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [exam, syncToServer]);

  // Escape closes modals/drawers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmOpen(false);
        setMobileGridOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#fefdfc] flex items-center justify-center p-4">
        <LoadingState label="Menyiapkan lembar ujian CAT BKN..." />
      </div>
    );
  }
  if (error) {
    return (
      <div className="min-h-dvh bg-[#fefdfc] flex items-center justify-center p-4">
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (!exam || exam.questions.length === 0) return null;

  const q = exam.questions[currentIdx];
  const curAns = answers[q.number] || { selectedKey: null, isFlagged: false };
  const tint = getCategoryTint(q.category);

  const answeredCount = exam.questions.filter((item) => Boolean(answers[item.number]?.selectedKey)).length;
  const flaggedCount = exam.questions.filter((item) => Boolean(answers[item.number]?.isFlagged)).length;

  const selectOption = (key: string) => {
    setAnswers((prev) => ({
      ...prev,
      [q.number]: { selectedKey: key, isFlagged: prev[q.number]?.isFlagged ?? false },
    }));
    dirtySetRef.current.add(q.number);
  };

  const toggleFlag = () => {
    setAnswers((prev) => ({
      ...prev,
      [q.number]: {
        selectedKey: prev[q.number]?.selectedKey ?? null,
        isFlagged: !(prev[q.number]?.isFlagged ?? false),
      },
    }));
    dirtySetRef.current.add(q.number);
  };

  const renderNumberGrid = () => (
    <div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-[#4a4743] mb-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-[#00b48a]" /> Terjawab ({answeredCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-[#f59e0b]" /> Ragu ({flaggedCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-[#c9c7c5] bg-white" /> Belum ({exam.questions.length - answeredCount})
        </span>
      </div>

      <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
        {exam.questions.map((item, idx) => {
          const st = answers[item.number];
          const isActive = idx === currentIdx;
          const isFlagged = Boolean(st?.isFlagged);
          const isAnswered = Boolean(st?.selectedKey);

          let cls = 'bg-white text-[#25221e] border-[#c9c7c5] hover:bg-[#f9f7f6]';
          if (isFlagged) cls = 'bg-[#f59e0b] text-white border-[#d97706]';
          else if (isAnswered) cls = 'bg-[#00b48a] text-white border-[#009975]';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCurrentIdx(idx);
                setMobileGridOpen(false);
              }}
              aria-label={`Soal nomor ${item.number}`}
              aria-current={isActive ? 'step' : undefined}
              className={`font-mono-num min-h-[44px] rounded-lg border text-xs font-semibold transition-colors ${cls} ${
                isActive ? 'ring-2 ring-[#d63826] ring-offset-1' : ''
              }`}
            >
              {item.number}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#fefdfc] flex flex-col">
      {/* Sticky Full-Focus CAT Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#e4e4e4] bg-white">
        <div className="mx-auto max-w-[1320px] h-16 px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="hidden sm:block min-w-0">
            <p className="text-xs font-semibold text-[#625f5c] truncate">{exam.package.title}</p>
            <p className="text-sm font-bold text-[#25221e] font-mono-num whitespace-nowrap">
              Soal {q.number} / {exam.questions.length}
              {saving && <span className="ml-2 text-xs font-normal text-[#625f5c]">Menyimpan...</span>}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMobileGridOpen(true)}
            aria-label={`Pilih nomor soal, aktif soal ${q.number} dari ${exam.questions.length}`}
            className="sm:hidden btn-secondary px-2.5 text-xs min-h-[40px] shrink-0 whitespace-nowrap"
          >
            <IconGrid className="w-4 h-4 shrink-0" />
            <span className="font-mono-num font-bold">
              {q.number}/{exam.questions.length}
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div
              className={`font-mono-num rounded-lg border px-2 sm:px-3 py-1.5 text-xs sm:text-base font-bold whitespace-nowrap shrink-0 ${
                remainingSeconds <= 300
                  ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
                  : 'bg-[#f9f7f6] border-[#e4e4e4] text-[#25221e]'
              }`}
              aria-label="Sisa waktu ujian"
            >
              {formatTimer(remainingSeconds)}
            </div>

            <button
              type="button"
              onClick={() => setMobileGridOpen(true)}
              className="hidden sm:inline-flex lg:hidden btn-secondary px-3 text-xs min-h-[40px] shrink-0 whitespace-nowrap"
            >
              <IconGrid className="w-4 h-4" />
              <span>Nomor</span>
            </button>

            <button
              type="button"
              onClick={() => {
                syncToServer();
                setConfirmOpen(true);
              }}
              className="btn-primary text-xs sm:text-sm px-3 sm:px-4 min-h-[40px] shrink-0 whitespace-nowrap"
            >
              Selesai
            </button>
          </div>
        </div>
        {saveFailed && (
          <div
            role="status"
            className="bg-[#fdf0e4] border-t border-[#f5d5c6] px-3 py-1.5 text-center text-xs font-medium text-[#9a3412]"
          >
            Gagal menyinkronkan ke server (jawaban aman tersimpan lokal). Mencoba menyimpan ulang otomatis...
          </div>
        )}
      </header>

      {/* Main CAT Split: ~70% Question + ~30% Number Grid */}
      <main className="flex-1 mx-auto w-full max-w-[1320px] px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 card-surface p-5 sm:p-7 bg-white">
          <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-[#e4e4e4]">
            <span
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ backgroundColor: tint.bg, color: tint.ink }}
            >
              {q.category}
            </span>
            <span className="text-xs font-medium text-[#625f5c]">{q.subTopic}</span>
          </div>

          <div className="mt-5">
            <div className="text-[16px] leading-[1.72] text-[#25221e] max-w-[72ch]">
              <MarkdownView content={q.question} compact />
            </div>
            {(q.imageSvg || q.imageUrl) && (
              <div className="mt-4">
                <SvgFrame svg={q.imageSvg} imageUrl={q.imageUrl} alt={`Gambar soal nomor ${q.number}`} />
              </div>
            )}
          </div>

          {/* Options A-E */}
          <div className="mt-6 space-y-3" role="radiogroup" aria-label={`Pilihan jawaban soal ${q.number}`}>
            {q.options.map((opt) => {
              const selected = curAns.selectedKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectOption(opt.key)}
                  className={`w-full text-left rounded-xl border p-3.5 sm:p-4 min-h-[52px] flex items-start gap-3.5 transition-colors ${
                    selected
                      ? 'bg-[#ebf5f0]/75 border-[#00b48a] ring-1 ring-[#00b48a]'
                      : 'bg-white border-[#e4e4e4] hover:bg-[#f9f7f6] hover:border-[#c9c7c5]'
                  }`}
                >
                  <span
                    className={`font-mono-num shrink-0 h-7 w-7 rounded-lg flex items-center justify-center text-xs font-bold border ${
                      selected
                        ? 'bg-[#00b48a] text-white border-[#00b48a]'
                        : 'bg-[#f9f7f6] text-[#25221e] border-[#d8d7d6]'
                    }`}
                  >
                    {opt.key}
                  </span>
                  <div className="flex-1 min-w-0">
                    {opt.text && (
                      <p className="text-[15px] leading-[1.6] text-[#25221e]">{opt.text}</p>
                    )}
                    {(opt.imageSvg || opt.imageUrl) && (
                      <div className={opt.text ? 'mt-2' : ''}>
                        <SvgFrame
                          svg={opt.imageSvg}
                          imageUrl={opt.imageUrl}
                          alt={`Opsi ${opt.key}`}
                          compact
                        />
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Bottom Question Navigation */}
          <div className="mt-8 pt-5 border-t border-[#e4e4e4] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="btn-secondary"
            >
              Sebelumnya
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={toggleFlag}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[10px] border text-sm font-semibold transition-colors ${
                  curAns.isFlagged
                    ? 'bg-[#fdf0e4] border-[#f59e0b] text-[#9a3412]'
                    : 'bg-white border-[#d8d7d6] text-[#4a4743] hover:bg-[#f9f7f6]'
                }`}
              >
                <IconFlag className="w-4 h-4" />
                <span>{curAns.isFlagged ? 'Ragu-ragu' : 'Tandai Ragu-ragu'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  syncToServer();
                  if (currentIdx < exam.questions.length - 1) {
                    setCurrentIdx((i) => i + 1);
                  } else {
                    setConfirmOpen(true);
                  }
                }}
                className="btn-primary"
              >
                {currentIdx < exam.questions.length - 1 ? 'Simpan & Lanjut' : 'Selesai Ujian'}
              </button>
            </div>
          </div>
        </section>

        {/* Desktop Number Grid Panel */}
        <aside className="hidden lg:block lg:col-span-4 card-surface p-5 bg-white sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
          <h2 className="text-sm font-semibold text-[#25221e] mb-3">Navigasi Nomor Soal</h2>
          {renderNumberGrid()}
        </aside>
      </main>

      {/* Mobile Drawer for Number Grid */}
      {mobileGridOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end" role="dialog" aria-modal="true" aria-label="Navigasi nomor soal">
          <div className="fixed inset-0 bg-black/35" onClick={() => setMobileGridOpen(false)} />
          <div className="relative z-10 w-[340px] max-w-[90vw] bg-white h-full p-5 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#e4e4e4] mb-4">
              <h2 className="font-semibold text-base text-[#25221e]">Navigasi Nomor Soal</h2>
              <button
                type="button"
                onClick={() => setMobileGridOpen(false)}
                aria-label="Tutup navigasi nomor"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[#f9f7f6]"
              >
                <IconClose />
              </button>
            </div>
            {renderNumberGrid()}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="submit-modal-title">
          <div className="fixed inset-0 bg-black/40" onClick={() => setConfirmOpen(false)} />
          <div className="relative z-10 card-surface bg-white max-w-md w-full p-6">
            <h2 id="submit-modal-title" className="text-lg font-bold text-[#25221e]">
              Kumpulkan Jawaban Tryout?
            </h2>
            <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">
              Kamu telah menjawab <strong className="font-mono-num">{answeredCount}</strong> dari{' '}
              <strong className="font-mono-num">{exam.questions.length}</strong> soal
              {flaggedCount > 0 ? ` (${flaggedCount} soal masih ditandai ragu-ragu)` : ''}. Setelah dikumpulkan, skor dan pembahasan akan langsung ditampilkan.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button type="button" onClick={() => setConfirmOpen(false)} className="btn-secondary">
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitExam}
                className="btn-primary"
              >
                {submitting ? 'Menghitung skor...' : 'Ya, Selesaikan Ujian'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
