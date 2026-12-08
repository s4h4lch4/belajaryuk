import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { getCategoryTint } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { MarkdownView, extractTocHeadings } from '../components/MarkdownView';
import { SvgFrame } from '../components/SvgFrame';
import { IconBookmark, IconCheck, IconLock } from '../components/Icons';

interface MaterialSummary {
  id: string;
  slug: string;
  category: 'TWK' | 'TIU' | 'TKP';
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

export function MaterialsPage({ me }: { me: MePayload | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<MaterialSummary[]>([]);
  const [activeDetail, setActiveDetail] = useState<MaterialDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');

  const selectedSlug = searchParams.get('slug') || items[0]?.slug || '';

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
    loadList();
  }, [me?.user?.id]);

  useEffect(() => {
    if (!selectedSlug) {
      setActiveDetail(null);
      return;
    }
    let alive = true;
    setLoadingDetail(true);
    apiFetch<{ material: MaterialDetail }>(`/api/materials/${selectedSlug}`)
      .then((res) => {
        if (alive) setActiveDetail(res.material);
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

  const toggleProgress = async (field: 'isCompleted' | 'isBookmarked') => {
    if (!activeDetail || !me?.user) return;
    const nextVal = !activeDetail[field];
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

  if (loadingList) return <LoadingState label="Memuat modul Belajar Materi..." />;
  if (error) return <ErrorState message={error} onRetry={loadList} />;
  if (items.length === 0) {
    return (
      <EmptyState
        title="Belum ada modul materi yang diterbitkan"
        description="Admin dapat mengunggah JSON Belajar Materi melalui Admin Console (tab Materi JSON) atau menjalankan npm run import:content."
        action={me?.user?.role === 'admin' || me?.user?.role === 'super_admin' ? <Link to="/admin" className="btn-primary">Upload Materi JSON</Link> : undefined}
      />
    );
  }

  const categories: Array<'TWK' | 'TIU' | 'TKP'> = ['TWK', 'TIU', 'TKP'];
  const toc = activeDetail?.unlocked ? extractTocHeadings(activeDetail.contentMd) : [];
  const currentIndex = items.findIndex((i) => i.slug === selectedSlug);
  const prevItem = currentIndex > 0 ? items[currentIndex - 1] : null;
  const nextItem = currentIndex >= 0 && currentIndex < items.length - 1 ? items[currentIndex + 1] : null;
  const completedCount = items.filter((i) => i.isCompleted).length;

  return (
    <div className="space-y-4">
      {/* Mintlify 3-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Modules List */}
        <aside className="lg:col-span-3 card-surface p-4 bg-white lg:sticky lg:top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
          <div className="pb-3 mb-3 border-b border-[#e4e4e4] flex items-center justify-between">
            <h1 className="text-base font-bold text-[#25221e]">Belajar Materi</h1>
            <span className="font-mono-num text-xs font-semibold text-[#0f766e]">
              {completedCount}/{items.length}
            </span>
          </div>

          <div className="space-y-4">
            {categories.map((cat) => {
              const catItems = items.filter((i) => i.category === cat);
              if (catItems.length === 0) return null;
              return (
                <div key={cat}>
                  <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#625f5c]">
                    {cat}
                  </p>
                  <ul className="space-y-1">
                    {catItems.map((m) => {
                      const active = m.slug === selectedSlug;
                      return (
                        <li key={m.id}>
                          <button
                            type="button"
                            onClick={() => setSearchParams({ slug: m.slug })}
                            className={`w-full text-left min-h-[42px] px-2.5 py-2 rounded-lg text-[13.5px] flex items-start justify-between gap-2 transition-colors ${
                              active
                                ? 'bg-[#ebf5f0] text-[#0f766e] font-semibold'
                                : 'text-[#4a4743] hover:bg-[#f9f7f6]'
                            }`}
                          >
                            <span className="leading-snug">{m.title}</span>
                            <span className="shrink-0 mt-0.5">
                              {m.isCompleted ? (
                                <IconCheck className="w-4 h-4 text-[#00b48a]" />
                              ) : !m.unlocked ? (
                                <IconLock className="w-3.5 h-3.5 text-[#625f5c]" />
                              ) : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Column: Clean Markdown Reader */}
        <article className="lg:col-span-6 card-surface p-6 sm:p-8 bg-white min-w-0">
          {loadingDetail && <LoadingState label="Membuka modul materi..." />}

          {!loadingDetail && activeDetail && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: getCategoryTint(activeDetail.category).bg,
                    color: getCategoryTint(activeDetail.category).ink,
                  }}
                >
                  {activeDetail.subTopic}
                </span>
                <span className="text-xs text-[#625f5c] font-mono-num">
                  ~{activeDetail.estimatedMinutes} menit baca
                </span>
                {activeDetail.isFree && (
                  <span className="rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
                    Gratis
                  </span>
                )}
              </div>

              <h2 className="mt-3 text-2xl sm:text-[28px] font-bold leading-[1.22] text-[#25221e]">
                {activeDetail.title}
              </h2>
              <p className="mt-2 text-[15px] text-[#4a4743] leading-relaxed">{activeDetail.summary}</p>

              {!activeDetail.unlocked ? (
                <div className="mt-6 rounded-xl border border-[#f2d0be] bg-[#fff6f0] p-6">
                  <h3 className="text-base font-semibold text-[#25221e]">
                    Modul ini tersedia untuk Member Belajar
                  </h3>
                  <p className="mt-1.5 text-sm text-[#4a4743]">
                    Aktifkan Langganan Belajar atau All-in-One Bundle untuk membuka seluruh modul materi, Flashcard SRS, dan Mistake Bank.
                  </p>
                  <Link to="/pricing" className="btn-primary mt-4 text-sm">
                    Lihat Paket Langganan
                  </Link>
                </div>
              ) : (
                <>
                  {activeDetail.keyPoints.length > 0 && (
                    <div className="mt-6 rounded-xl border border-[#cde7dc] bg-[#ebf5f0]/60 p-4 sm:p-5">
                      <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#0f766e]">
                        Ringkasan Cepat
                      </p>
                      <ul className="mt-2.5 space-y-1.5 text-sm text-[#25221e] list-disc pl-5">
                        {activeDetail.keyPoints.map((kp, i) => (
                          <li key={i}>{kp}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(activeDetail.imageSvg || activeDetail.imageUrl) && (
                    <div className="mt-6">
                      <SvgFrame svg={activeDetail.imageSvg} imageUrl={activeDetail.imageUrl} alt={activeDetail.title} />
                    </div>
                  )}

                  <div className="mt-6">
                    <MarkdownView content={activeDetail.contentMd} />
                  </div>

                  {/* Next / Previous Module */}
                  <div className="mt-10 pt-5 border-t border-[#e4e4e4] flex flex-wrap items-center justify-between gap-3">
                    {prevItem ? (
                      <button
                        type="button"
                        onClick={() => setSearchParams({ slug: prevItem.slug })}
                        className="btn-secondary text-sm"
                      >
                        Sebelumnya: {prevItem.title.slice(0, 26)}...
                      </button>
                    ) : (
                      <span />
                    )}
                    {nextItem && (
                      <button
                        type="button"
                        onClick={() => setSearchParams({ slug: nextItem.slug })}
                        className="btn-primary text-sm"
                      >
                        Lanjut: {nextItem.title.slice(0, 26)}...
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </article>

        {/* Right Panel: TOC + Mark Complete + Bookmark */}
        <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-20">
          {activeDetail && activeDetail.unlocked && (
            <div className="card-surface p-4 bg-white space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c]">Aksi Modul</p>
              {me?.user ? (
                <>
                  <button
                    type="button"
                    onClick={() => toggleProgress('isCompleted')}
                    className={`w-full min-h-[44px] rounded-[10px] px-3.5 text-sm font-semibold border flex items-center justify-center gap-2 transition-colors ${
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
                    className={`w-full min-h-[44px] rounded-[10px] px-3.5 text-sm font-medium border flex items-center justify-center gap-2 transition-colors ${
                      activeDetail.isBookmarked
                        ? 'bg-[#fff5db] border-[#e87600] text-[#9a3412]'
                        : 'bg-white border-[#d8d7d6] text-[#25221e] hover:bg-[#f9f7f6]'
                    }`}
                  >
                    <IconBookmark filled={activeDetail.isBookmarked} className="w-4 h-4" />
                    <span>{activeDetail.isBookmarked ? 'Tersimpan di Bookmark' : 'Simpan Bookmark'}</span>
                  </button>
                </>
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
                Daftar Isi
              </p>
              <ul className="space-y-1.5 text-[13px]">
                {toc.map((h) => (
                  <li key={h.id} className={h.level === 3 ? 'pl-3' : ''}>
                    <a
                      href={`#${h.id}`}
                      className="block py-0.5 text-[#4a4743] hover:text-[#0f766e] transition-colors"
                    >
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
