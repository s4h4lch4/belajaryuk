import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { getCategoryTint } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { MarkdownView, extractTocHeadings } from '../components/MarkdownView';
import { SvgFrame } from '../components/SvgFrame';
import { IconBookmark, IconCheck, IconLock } from '../components/Icons';

type CategoryKey = 'TWK' | 'TIU' | 'TKP';

interface MaterialSummary {
  id: string;
  slug: string;
  category: CategoryKey;
  subTopic: string;
  orderIndex: number;
  title: string;
  summary: string;
  estimatedMinutes: number;
  isFree: boolean;
  unlocked: boolean;
  isCompleted: boolean;
  isBookmarked: boolean;
}

interface MaterialDetail extends MaterialSummary {
  keyPoints: string[];
  contentMd: string;
  imageSvg: string | null;
  imageUrl: string | null;
}

const CATEGORY_META: Record<
  CategoryKey,
  {
    name: string;
    shortDesc: string;
    passingGrade: number;
    questionCount: number;
    accentBg: string;
    accentBorder: string;
    accentInk: string;
    barColor: string;
  }
> = {
  TWK: {
    name: 'Tes Wawasan Kebangsaan',
    shortDesc: 'Nasionalisme, Integritas, Bela Negara, Pilar Negara (Pancasila, UUD 1945, Bhinneka Tunggal Ika), dan Bahasa Negara.',
    passingGrade: 65,
    questionCount: 30,
    accentBg: '#ffefe5',
    accentBorder: '#f5d5c6',
    accentInk: '#9a3412',
    barColor: '#d63826',
  },
  TIU: {
    name: 'Tes Intelegensia Umum',
    shortDesc: 'Kemampuan Verbal (Analogi, Silogisme, Analitis), Numerik (Berhitung, Deret, Soal Cerita), dan Figural.',
    passingGrade: 80,
    questionCount: 35,
    accentBg: '#ebf5f0',
    accentBorder: '#cde7dc',
    accentInk: '#0f5288',
    barColor: '#0f766e',
  },
  TKP: {
    name: 'Tes Karakteristik Pribadi',
    shortDesc: 'Pelayanan Publik, Jejaring Kerja, Sosial Budaya, TIK, Profesionalisme, dan Anti Radikalisme (strategi skor 5).',
    passingGrade: 166,
    questionCount: 45,
    accentBg: '#fff5db',
    accentBorder: '#eedca8',
    accentInk: '#3f6639',
    barColor: '#3f6639',
  },
};

export function MaterialsPage({ me }: { me: MePayload | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<MaterialSummary[]>([]);
  const [activeDetail, setActiveDetail] = useState<MaterialDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');

  // Filtering & search
  const [globalSearch, setGlobalSearch] = useState('');
  const [catSearch, setCatSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'done' | 'bookmarked'>('all');
  const [subTopicFilter, setSubTopicFilter] = useState<string>('ALL');

  // Reader interactive controls
  const [fontSize, setFontSize] = useState<'normal' | 'large'>('normal');
  const [checkedPoints, setCheckedPoints] = useState<Record<number, boolean>>({});
  const [scrollProgress, setScrollProgress] = useState(0);

  const rawCat = (searchParams.get('cat') || '').toUpperCase();
  const selectedCat: CategoryKey | null =
    rawCat === 'TWK' || rawCat === 'TIU' || rawCat === 'TKP' ? rawCat : null;
  const selectedSlug = searchParams.get('slug') || '';

  const loadList = async () => {
    setLoadingList(true);
    setError('');
    try {
      const res = await apiFetch<{ materials: MaterialSummary[] }>('/api/materials');
      setItems(res.materials);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar materi.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (me === null) return;
    loadList();
  }, [me?.user?.id, me === null]);

  // Reset subTopic filter when changing category
  useEffect(() => {
    setSubTopicFilter('ALL');
    setCatSearch('');
    setStatusFilter('all');
  }, [selectedCat]);

  // Fetch detail when a slug is selected
  useEffect(() => {
    if (!selectedSlug) {
      setActiveDetail(null);
      return;
    }
    let alive = true;
    setLoadingDetail(true);
    setCheckedPoints({});
    setScrollProgress(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    apiFetch<{ material: MaterialDetail }>(`/api/materials/${selectedSlug}`)
      .then((res) => {
        if (alive) {
          setActiveDetail(res.material);
          try {
            const raw = localStorage.getItem(`by_mat_kp_${res.material.id}`);
            if (raw) setCheckedPoints(JSON.parse(raw) as Record<number, boolean>);
          } catch {
            // ignore storage error
          }
        }
      })
      .catch(() => {
        if (alive) setActiveDetail(null);
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedSlug, me?.user?.id]);

  // Live scroll progress bar in reader mode
  useEffect(() => {
    if (!selectedSlug) return;
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      if (total <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [selectedSlug]);

  const toggleProgress = async (field: 'isCompleted' | 'isBookmarked', forceVal?: boolean) => {
    if (!activeDetail || !me?.user) return;
    const nextVal = typeof forceVal === 'boolean' ? forceVal : !activeDetail[field];
    try {
      await apiFetch(`/api/materials/${activeDetail.id}/progress`, {
        method: 'POST',
        body: JSON.stringify({ [field]: nextVal }),
      });
      setActiveDetail((prev) => (prev ? { ...prev, [field]: nextVal } : prev));
      setItems((prev) => prev.map((it) => (it.id === activeDetail.id ? { ...it, [field]: nextVal } : it)));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal menyimpan progres.');
    }
  };

  const openCategory = (cat: CategoryKey) => {
    setSearchParams({ cat });
  };

  const openModule = (m: Pick<MaterialSummary, 'category' | 'slug'>) => {
    setSearchParams({ cat: m.category, slug: m.slug });
  };

  const backToHome = () => {
    setSearchParams({});
  };

  const totalCompleted = useMemo(() => items.filter((i) => i.isCompleted).length, [items]);
  const bookmarkedItems = useMemo(() => items.filter((i) => i.isBookmarked), [items]);

  const globalMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return items.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subTopic.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q)
    );
  }, [items, globalSearch]);

  if (loadingList) return <LoadingState label="Memuat modul Belajar Materi..." />;
  if (error) return <ErrorState message={error} onRetry={loadList} />;
  if (items.length === 0) {
    return (
      <EmptyState
        title="Belum ada modul materi yang diterbitkan"
        description="Admin dapat mengunggah JSON Belajar Materi melalui Admin Console (tab Materi & Flashcard)."
        action={
          me?.user?.role === 'admin' || me?.user?.role === 'super_admin' ? (
            <Link to="/admin?tab=content" className="btn-primary">
              Upload Materi JSON
            </Link>
          ) : undefined
        }
      />
    );
  }

  // =========================================================
  // LEVEL 3: INTERACTIVE MODULE READER
  // =========================================================
  if (selectedSlug) {
    const activeCat: CategoryKey = activeDetail?.category || selectedCat || 'TWK';
    const sameCatItems = items.filter((i) => i.category === activeCat);
    const currentIndex = sameCatItems.findIndex((i) => i.slug === selectedSlug);
    const prevItem = currentIndex > 0 ? sameCatItems[currentIndex - 1] : null;
    const nextItem = currentIndex >= 0 && currentIndex < sameCatItems.length - 1 ? sameCatItems[currentIndex + 1] : null;
    const toc = activeDetail?.unlocked ? extractTocHeadings(activeDetail.contentMd) : [];
    const totalKeyPoints = activeDetail?.keyPoints.length || 0;
    const checkedCount = Object.values(checkedPoints).filter(Boolean).length;

    return (
      <div className="space-y-5">
        {/* Sticky Reading Progress Bar */}
        <div className="sticky top-16 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 bg-[#fefdfc]/95 backdrop-blur-sm border-b border-[#e4e4e4]">
          <div className="max-w-[1200px] mx-auto space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[#625f5c] min-w-0">
                <button type="button" onClick={backToHome} className="hover:text-[#25221e] font-medium cursor-pointer">
                  Belajar Materi
                </button>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => openCategory(activeCat)}
                  className="hover:text-[#25221e] font-semibold text-[#25221e] cursor-pointer"
                >
                  {activeCat}
                </button>
                {activeDetail && (
                  <>
                    <span>/</span>
                    <span className="truncate max-w-[200px] sm:max-w-[360px] text-[#4a4743]">{activeDetail.title}</span>
                  </>
                )}
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-num text-[11px] text-[#625f5c] hidden sm:inline">
                  Dibaca {scrollProgress}%
                </span>
                <button
                  type="button"
                  onClick={() => setFontSize((f) => (f === 'normal' ? 'large' : 'normal'))}
                  className="rounded-lg border border-[#e4e4e4] bg-white px-2.5 py-1 text-xs font-semibold text-[#25221e] hover:bg-[#f9f7f6] cursor-pointer"
                  title="Ubah ukuran teks bacaan"
                >
                  {fontSize === 'normal' ? 'A+ Perbesar Teks' : 'A- Ukuran Normal'}
                </button>
                <button
                  type="button"
                  onClick={() => openCategory(activeCat)}
                  className="rounded-lg border border-[#e4e4e4] bg-white px-2.5 py-1 text-xs font-semibold text-[#25221e] hover:bg-[#f9f7f6] cursor-pointer"
                >
                  Daftar Modul {activeCat}
                </button>
              </div>
            </div>

            <div className="h-1 rounded-full bg-[#f0efef] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0f766e] transition-all duration-150"
                style={{ width: `${scrollProgress}%` }}
              />
            </div>
          </div>
        </div>

        {loadingDetail && <LoadingState label="Membuka modul materi..." />}

        {!loadingDetail && !activeDetail && (
          <EmptyState
            title="Modul tidak ditemukan"
            description="Pilih modul lain dari katalog Belajar Materi."
            action={
              <button type="button" onClick={backToHome} className="btn-primary">
                Kembali ke Belajar Materi
              </button>
            }
          />
        )}

        {!loadingDetail && activeDetail && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Reading Column (Spacious 8 cols) */}
            <article className="lg:col-span-8 card-surface p-6 sm:p-9 bg-white min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-3 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: getCategoryTint(activeDetail.category).bg,
                    color: getCategoryTint(activeDetail.category).ink,
                  }}
                >
                  {activeDetail.category} · {activeDetail.subTopic}
                </span>
                <span className="text-xs text-[#625f5c] font-mono-num">
                  ~{activeDetail.estimatedMinutes} menit baca
                </span>
                {activeDetail.isFree && (
                  <span className="rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
                    Gratis
                  </span>
                )}
                {activeDetail.isCompleted && (
                  <span className="rounded-full bg-[#ebf5f0] border border-[#cde7dc] px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
                    Selesai Dibaca
                  </span>
                )}
              </div>

              <h1 className="mt-3 text-2xl sm:text-[30px] font-bold leading-[1.22] text-[#25221e]">
                {activeDetail.title}
              </h1>
              <p className="mt-2.5 text-[15px] text-[#4a4743] leading-relaxed">{activeDetail.summary}</p>

              {!activeDetail.unlocked ? (
                <div className="mt-6 rounded-xl border border-[#f2d0be] bg-[#fff6f0] p-6">
                  <h2 className="text-base font-semibold text-[#25221e]">
                    Modul ini tersedia untuk Member Belajar
                  </h2>
                  <p className="mt-1.5 text-sm text-[#4a4743]">
                    Aktifkan Langganan Belajar atau Paket All-in-One untuk membuka seluruh modul materi, Flashcard SRS, dan Mistake Bank.
                  </p>
                  <Link to="/pricing" className="btn-primary mt-4 text-sm">
                    Lihat Paket & Harga
                  </Link>
                </div>
              ) : (
                <>
                  {/* Interactive Key Points Checklist */}
                  {totalKeyPoints > 0 && (
                    <div className="mt-6 rounded-xl border border-[#cde7dc] bg-[#ebf5f0]/55 p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#0f766e]">
                          Checklist Poin Kunci (Tersimpan Otomatis)
                        </p>
                        <span className="font-mono-num text-xs font-semibold text-[#0f766e]">
                          {checkedCount}/{totalKeyPoints} paham
                        </span>
                      </div>
                      <ul className="space-y-2">
                        {activeDetail.keyPoints.map((kp, i) => {
                          const isChecked = Boolean(checkedPoints[i]);
                          return (
                            <li key={i}>
                              <label className="flex items-start gap-2.5 text-sm text-[#25221e] cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    setCheckedPoints((prev) => {
                                      const next = { ...prev, [i]: !prev[i] };
                                      try {
                                        localStorage.setItem(`by_mat_kp_${activeDetail.id}`, JSON.stringify(next));
                                      } catch {
                                        // ignore storage error
                                      }
                                      return next;
                                    })
                                  }
                                  className="mt-0.5 h-4 w-4 accent-[#0f766e] shrink-0"
                                />
                                <span className={isChecked ? 'line-through text-[#625f5c]' : ''}>{kp}</span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {(activeDetail.imageSvg || activeDetail.imageUrl) && (
                    <div className="mt-6">
                      <SvgFrame svg={activeDetail.imageSvg} imageUrl={activeDetail.imageUrl} alt={activeDetail.title} />
                    </div>
                  )}

                  <div className={`mt-7 ${fontSize === 'large' ? 'text-[17px] leading-[1.8]' : ''}`}>
                    <MarkdownView content={activeDetail.contentMd} />
                  </div>

                  {/* Bottom Completion & Next/Prev Navigation */}
                  <div className="mt-10 pt-6 border-t border-[#e4e4e4] space-y-4">
                    {me?.user && !activeDetail.isCompleted && (
                      <div className="rounded-xl bg-[#f9f7f6] border border-[#e4e4e4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-sm font-medium text-[#25221e]">
                          Sudah selesai membaca modul ini? Simpan progresmu agar tercatat di Dashboard.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleProgress('isCompleted', true);
                            if (nextItem) openModule(nextItem);
                          }}
                          className="btn-primary text-xs min-h-[40px] px-4 shrink-0 cursor-pointer"
                        >
                          {nextItem ? 'Tandai Selesai & Lanjut Modul Berikutnya' : 'Tandai Selesai'}
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {prevItem ? (
                        <button
                          type="button"
                          onClick={() => openModule(prevItem)}
                          className="btn-secondary text-xs sm:text-sm cursor-pointer"
                        >
                          Sebelumnya: {prevItem.title.length > 28 ? `${prevItem.title.slice(0, 28)}...` : prevItem.title}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCategory(activeCat)}
                          className="btn-secondary text-xs sm:text-sm cursor-pointer"
                        >
                          Kembali ke Daftar {activeCat}
                        </button>
                      )}

                      {nextItem && (
                        <button
                          type="button"
                          onClick={() => openModule(nextItem)}
                          className="btn-primary text-xs sm:text-sm cursor-pointer"
                        >
                          Lanjut: {nextItem.title.length > 28 ? `${nextItem.title.slice(0, 28)}...` : nextItem.title}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </article>

            {/* Right Sidebar: Actions, TOC & Related Practice (4 cols) */}
            <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-32">
              {activeDetail.unlocked && (
                <div className="card-surface p-4 bg-white space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c]">Aksi Modul</p>
                  {me?.user ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => toggleProgress('isCompleted')}
                        className={`w-full min-h-[42px] rounded-[10px] px-3.5 text-sm font-semibold border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          activeDetail.isCompleted
                            ? 'bg-[#ebf5f0] border-[#00b48a] text-[#0f766e]'
                            : 'bg-white border-[#d8d7d6] text-[#25221e] hover:bg-[#f9f7f6]'
                        }`}
                      >
                        <IconCheck className="w-4 h-4" />
                        <span>{activeDetail.isCompleted ? 'Sudah Selesai' : 'Tandai Selesai'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleProgress('isBookmarked')}
                        className={`w-full min-h-[42px] rounded-[10px] px-3.5 text-sm font-medium border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          activeDetail.isBookmarked
                            ? 'bg-[#fff5db] border-[#e87600] text-[#9a3412]'
                            : 'bg-white border-[#d8d7d6] text-[#25221e] hover:bg-[#f9f7f6]'
                        }`}
                      >
                        <IconBookmark filled={activeDetail.isBookmarked} className="w-4 h-4" />
                        <span>{activeDetail.isBookmarked ? 'Tersimpan' : 'Simpan Bookmark'}</span>
                      </button>
                    </div>
                  ) : (
                    <Link to="/auth" className="btn-secondary w-full text-sm">
                      Masuk untuk Simpan Progres
                    </Link>
                  )}
                </div>
              )}

              {toc.length > 0 && (
                <div className="card-surface p-4 bg-white">
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c] mb-2.5">
                    Daftar Isi Sub-Bab
                  </p>
                  <ul className="space-y-1.5 text-[13px] max-h-[260px] overflow-y-auto pr-1">
                    {toc.map((h) => (
                      <li key={h.id} className={h.level === 3 ? 'pl-3' : ''}>
                        <a
                          href={`#${h.id}`}
                          className="block py-1 text-[#4a4743] hover:text-[#0f766e] transition-colors"
                        >
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Quick Practice Bridge */}
              <div className="card-surface p-4 bg-[#fff6f0]/60 border-[#f2d0be] space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#9a3412]">
                  Uji Pemahaman Setelah Baca
                </p>
                <p className="text-xs text-[#4a4743] leading-relaxed">
                  Langsung latih hafalan lewat Flashcard interaktif atau kerjakan simulasi Tryout CAT BKN.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link to="/cpns/flashcard" className="btn-secondary text-xs min-h-[38px] px-3 flex-1">
                    Latihan Flashcard
                  </Link>
                  <Link to="/cpns/tryout" className="btn-primary text-xs min-h-[38px] px-3 flex-1">
                    Tryout CAT
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // LEVEL 2: MODULE CATALOG INSIDE SELECTED CATEGORY (TWK / TIU / TKP)
  // =========================================================
  if (selectedCat) {
    const meta = CATEGORY_META[selectedCat];
    const catItems = items.filter((i) => i.category === selectedCat);
    const catCompleted = catItems.filter((i) => i.isCompleted).length;
    const catPct = catItems.length > 0 ? Math.round((catCompleted / catItems.length) * 100) : 0;
    const subTopics = Array.from(new Set(catItems.map((i) => i.subTopic)));

    const visibleModules = catItems.filter((m) => {
      if (subTopicFilter !== 'ALL' && m.subTopic !== subTopicFilter) return false;
      if (statusFilter === 'done' && !m.isCompleted) return false;
      if (statusFilter === 'todo' && m.isCompleted) return false;
      if (statusFilter === 'bookmarked' && !m.isBookmarked) return false;
      const q = catSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.subTopic.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-6">
        {/* Top Breadcrumb + Quick Category Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <button
              type="button"
              onClick={backToHome}
              className="font-medium text-[#625f5c] hover:text-[#25221e] cursor-pointer"
            >
              Belajar Materi
            </button>
            <span className="text-[#c9c7c5]">/</span>
            <span className="font-bold text-[#25221e]">{selectedCat}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {(['TWK', 'TIU', 'TKP'] as CategoryKey[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => openCategory(c)}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedCat === c
                    ? 'bg-[#25221e] text-white border-[#25221e]'
                    : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Category Hero Banner */}
        <div
          className="card-surface p-6 space-y-4"
          style={{ backgroundColor: meta.accentBg, borderColor: meta.accentBorder }}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.06em]" style={{ color: meta.accentInk }}>
                {selectedCat} · Passing Grade Min {meta.passingGrade} ({meta.questionCount} Soal)
              </p>
              <h1 className="mt-1 text-2xl sm:text-[28px] font-bold text-[#25221e]">{meta.name}</h1>
              <p className="mt-1.5 text-sm text-[#4a4743] leading-relaxed">{meta.shortDesc}</p>
            </div>

            <div className="rounded-xl bg-white/90 border border-white p-4 min-w-[200px] shrink-0">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#625f5c]">Progres {selectedCat}</span>
                <span className="font-mono-num text-[#25221e]">{catPct}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#f0efef] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${catPct}%`, backgroundColor: meta.barColor }}
                />
              </div>
              <p className="mt-1.5 text-[11px] font-mono-num text-[#625f5c]">
                {catCompleted} dari {catItems.length} modul selesai
              </p>
            </div>
          </div>
        </div>

        {/* Filter Bar (Search + Status + Sub-topics) */}
        <div className="card-surface p-4 bg-white space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="search"
              value={catSearch}
              onChange={(e) => setCatSearch(e.target.value)}
              placeholder={`Cari modul di ${selectedCat}...`}
              aria-label={`Cari modul ${selectedCat}`}
              className="input-field text-sm sm:max-w-xs"
            />

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'Semua'],
                  ['todo', 'Belum Selesai'],
                  ['done', 'Selesai'],
                  ['bookmarked', 'Disimpan'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    statusFilter === k
                      ? 'bg-[#25221e] text-white border-[#25221e]'
                      : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {subTopics.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#f0efef]">
              <span className="text-[11px] font-semibold text-[#625f5c] mr-1">Sub-topik:</span>
              <button
                type="button"
                onClick={() => setSubTopicFilter('ALL')}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                  subTopicFilter === 'ALL'
                    ? 'bg-[#fff6f0] border-[#f2d0be] text-[#9a3412] font-semibold'
                    : 'bg-white border-[#e4e4e4] text-[#4a4743] hover:bg-[#f9f7f6]'
                }`}
              >
                Semua ({catItems.length})
              </button>
              {subTopics.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubTopicFilter(st)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                    subTopicFilter === st
                      ? 'bg-[#fff6f0] border-[#f2d0be] text-[#9a3412] font-semibold'
                      : 'bg-white border-[#e4e4e4] text-[#4a4743] hover:bg-[#f9f7f6]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Module Cards Grid */}
        {visibleModules.length === 0 ? (
          <EmptyState
            title="Tidak ada modul yang cocok"
            description="Coba ubah filter sub-topik, status, atau kata kunci pencarianmu."
            action={
              <button
                type="button"
                onClick={() => {
                  setSubTopicFilter('ALL');
                  setStatusFilter('all');
                  setCatSearch('');
                }}
                className="btn-secondary text-sm"
              >
                Reset Filter
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleModules.map((m, idx) => (
              <div
                key={m.id}
                className="card-surface p-5 bg-white flex flex-col justify-between hover:border-[#c9c7c5] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-num text-xs font-bold text-[#625f5c]">
                        Bab {String(m.orderIndex || idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{ backgroundColor: meta.accentBg, color: meta.accentInk }}
                      >
                        {m.subTopic}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {m.isBookmarked && <IconBookmark filled className="w-4 h-4 text-[#e87600]" />}
                      {m.isCompleted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ebf5f0] px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                          <IconCheck className="w-3.5 h-3.5" /> Selesai
                        </span>
                      ) : m.isFree ? (
                        <span className="rounded-full bg-[#ebf5f0] px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                          Gratis
                        </span>
                      ) : !m.unlocked ? (
                        <IconLock className="w-4 h-4 text-[#625f5c]" />
                      ) : null}
                    </div>
                  </div>

                  <h2 className="mt-3 text-lg font-bold text-[#25221e] leading-snug">{m.title}</h2>
                  <p className="mt-1.5 text-sm text-[#4a4743] leading-relaxed line-clamp-3">{m.summary}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#f0efef] flex items-center justify-between gap-3">
                  <span className="font-mono-num text-xs text-[#625f5c]">~{m.estimatedMinutes} menit baca</span>
                  <button
                    type="button"
                    onClick={() => openModule(m)}
                    className={m.unlocked ? 'btn-primary text-xs min-h-[40px] px-4 cursor-pointer' : 'btn-secondary text-xs min-h-[40px] px-4 cursor-pointer'}
                  >
                    {m.unlocked ? (m.isCompleted ? 'Baca Ulang' : 'Mulai Baca') : 'Lihat Pratinjau'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // LEVEL 1: CATEGORY PICKER HOME (TWK / TIU / TKP)
  // =========================================================
  return (
    <div className="space-y-8">
      {/* Header + Overall Progress + Global Quick Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">Belajar Materi SKD 2026</h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#4a4743]">
            Pilih bidang materi yang ingin kamu pelajari terlebih dahulu. Setiap modul dilengkapi checklist poin kunci dan penanda progres otomatis.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Cari modul di semua bidang..."
            aria-label="Cari modul materi"
            className="input-field text-sm sm:w-[240px]"
          />
          <div className="rounded-xl border border-[#e4e4e4] bg-white px-4 py-2.5 flex items-center gap-3 shrink-0">
            <span className="text-xs text-[#625f5c]">Progres Total</span>
            <span className="font-mono-num text-sm font-bold text-[#0f766e]">
              {totalCompleted}/{items.length} modul
            </span>
          </div>
        </div>
      </div>

      {/* Global Search Instant Results */}
      {globalSearch.trim().length > 0 && (
        <div className="card-surface p-5 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#25221e]">
              Hasil Pencarian "{globalSearch.trim()}" ({globalMatches.length})
            </h2>
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              className="text-xs font-semibold text-[#625f5c] hover:text-[#25221e] cursor-pointer"
            >
              Tutup
            </button>
          </div>
          {globalMatches.length === 0 ? (
            <p className="text-sm text-[#625f5c]">Tidak ditemukan modul dengan kata kunci tersebut.</p>
          ) : (
            <div className="divide-y divide-[#f0efef]">
              {globalMatches.slice(0, 8).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openModule(m)}
                  className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-[#f9f7f6] px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#25221e] truncate">{m.title}</p>
                    <p className="text-xs text-[#625f5c]">
                      {m.category} · {m.subTopic} · ~{m.estimatedMinutes} mnt
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#d63826] shrink-0">Buka</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3 Category Selection Cards (TWK, TIU, TKP) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {(['TWK', 'TIU', 'TKP'] as CategoryKey[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const catItems = items.filter((i) => i.category === cat);
          const doneCount = catItems.filter((i) => i.isCompleted).length;
          const pct = catItems.length > 0 ? Math.round((doneCount / catItems.length) * 100) : 0;
          const previewSubTopics = Array.from(new Set(catItems.map((i) => i.subTopic))).slice(0, 4);

          return (
            <div
              key={cat}
              className="card-surface p-6 bg-white flex flex-col justify-between hover:border-[#25221e] transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full px-3 py-1 text-xs font-bold tracking-wide"
                    style={{ backgroundColor: meta.accentBg, color: meta.accentInk }}
                  >
                    {cat}
                  </span>
                  <span className="font-mono-num text-xs text-[#625f5c]">
                    PG Min {meta.passingGrade}
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-bold text-[#25221e]">{meta.name}</h2>
                <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">{meta.shortDesc}</p>

                {/* Preview Sub-topics */}
                {previewSubTopics.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {previewSubTopics.map((st) => (
                      <span
                        key={st}
                        className="rounded-md bg-[#f9f7f6] border border-[#e4e4e4] px-2 py-0.5 text-[11px] text-[#4a4743]"
                      >
                        {st}
                      </span>
                    ))}
                  </div>
                )}

                {/* Progress Bar */}
                <div className="mt-5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[#625f5c]">{catItems.length} modul tersedia</span>
                    <span className="font-semibold text-[#25221e]">
                      {doneCount}/{catItems.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#f0efef] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: meta.barColor }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#f0efef]">
                <button
                  type="button"
                  onClick={() => openCategory(cat)}
                  className="btn-primary w-full text-sm cursor-pointer"
                >
                  Pilih Modul {cat}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bookmarked Modules Shelf */}
      {bookmarkedItems.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-[#625f5c]">
            Modul yang Kamu Simpan ({bookmarkedItems.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {bookmarkedItems.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => openModule(m)}
                className="card-surface p-4 bg-white text-left hover:border-[#25221e] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: getCategoryTint(m.category).bg,
                      color: getCategoryTint(m.category).ink,
                    }}
                  >
                    {m.category} · {m.subTopic}
                  </span>
                  <IconBookmark filled className="w-4 h-4 text-[#e87600]" />
                </div>
                <p className="mt-2 font-semibold text-sm text-[#25221e] line-clamp-2">{m.title}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
