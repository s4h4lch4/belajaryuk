import React from 'react';
import { Link } from 'react-router-dom';
import type { MePayload } from '../components/AppShell';
import { useSiteConfig } from '../lib/site-config';
import { IconBook, IconCards, IconChart, IconTimer } from '../components/Icons';

export function LandingPage({ me }: { me: MePayload | null }) {
  const { config } = useSiteConfig();
  const waNumber = config.support_whatsapp.replace(/[^0-9]/g, '');

  return (
    <div className="min-h-dvh bg-[#fefdfc] text-[#25221e]">
      {config.announcement_enabled === 'true' && config.announcement_text.trim() && (
        <div className="bg-[#25221e] text-white text-xs sm:text-sm py-2.5 px-4 text-center">
          <span className="font-medium">{config.announcement_text}</span>
          {config.announcement_link.trim() && (
            <Link to={config.announcement_link.trim()} className="ml-2 underline font-semibold text-[#ffd4c2]">
              Selengkapnya
            </Link>
          )}
        </div>
      )}
      <header className="sticky top-0 z-20 border-b border-[#e4e4e4] bg-[#fefdfc]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1160px] h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center">
            <img
              src="/logo.png"
              alt="BelajarYuk"
              width={151}
              height={36}
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </Link>

          <nav aria-label="Navigasi beranda" className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4a4743]">
            <a href="#ruang-belajar" className="hover:text-[#25221e]">
              Ruang Belajar
            </a>
            <Link to="/pricing" className="hover:text-[#25221e]">
              Paket & Harga
            </Link>
            <Link to="/affiliate" className="hover:text-[#25221e]">
              Affiliate
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {me?.user ? (
              <Link to="/hub" className="btn-primary text-sm">
                Buka Dashboard
              </Link>
            ) : (
              <>
                <Link to="/auth" className="btn-secondary text-sm">
                  Masuk
                </Link>
                <Link to="/auth?mode=register" className="btn-primary text-sm">
                  Daftar Gratis
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section: asymmetric two-column layout */}
        <section className="mx-auto max-w-[1160px] px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-7">
              <h1 className="text-[36px] sm:text-[46px] font-bold leading-[1.12] tracking-[-0.025em] text-[#25221e]">
                {config.hero_title}
              </h1>
              <p className="mt-5 text-[16px] sm:text-[17px] leading-[1.68] text-[#4a4743] max-w-[58ch]">
                {config.hero_subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to={me?.user ? '/cpns/tryout' : '/auth?mode=register'} className="btn-primary">
                  {config.hero_cta_primary}
                </Link>
                <Link to="/pricing" className="btn-secondary">
                  {config.hero_cta_secondary}
                </Link>
              </div>

              <div className="mt-8 pt-6 border-t border-[#e4e4e4] grid grid-cols-3 gap-4 max-w-lg">
                <div>
                  <p className="font-mono-num text-xl font-bold text-[#25221e]">110</p>
                  <p className="text-xs text-[#625f5c] mt-0.5">Soal standar CAT BKN</p>
                </div>
                <div>
                  <p className="font-mono-num text-xl font-bold text-[#25221e]">100 mnt</p>
                  <p className="text-xs text-[#625f5c] mt-0.5">Timer + auto-save</p>
                </div>
                <div>
                  <p className="font-mono-num text-xl font-bold text-[#0f766e]">65 / 80 / 166</p>
                  <p className="text-xs text-[#625f5c] mt-0.5">Cek Passing Grade</p>
                </div>
              </div>
            </div>

            {/* Interactive Product Spec Card (real rules from BKN SKD) */}
            <div className="lg:col-span-5">
              <div className="card-surface p-6 bg-white">
                <div className="flex items-center justify-between border-b border-[#e4e4e4] pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#625f5c]">
                      Format Resmi SKD 2026
                    </p>
                    <h2 className="text-lg font-semibold text-[#25221e] mt-0.5">
                      Komposisi & Ambang Batas
                    </h2>
                  </div>
                  <span className="rounded-full bg-[#ebf5f0] px-3 py-1 text-xs font-semibold text-[#0f766e]">
                    Program Aktif
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="rounded-xl p-3.5 bg-[#ffefe5] flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#9a3412]">TWK (30 Soal)</p>
                      <p className="text-xs text-[#7c2d12]">Nasionalisme, Integritas, Bela Negara, Pilar, Bahasa</p>
                    </div>
                    <div className="text-right font-mono-num shrink-0 whitespace-nowrap">
                      <p className="text-xs text-[#9a3412] whitespace-nowrap">PG Min</p>
                      <p className="text-base font-bold text-[#9a3412]">65</p>
                    </div>
                  </div>

                  <div className="rounded-xl p-3.5 bg-[#ebf5f0] flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#0f5288]">TIU (35 Soal)</p>
                      <p className="text-xs text-[#0f5288]/85">Verbal, Numerik, dan 8 Soal Figural SVG</p>
                    </div>
                    <div className="text-right font-mono-num shrink-0 whitespace-nowrap">
                      <p className="text-xs text-[#0f5288] whitespace-nowrap">PG Min</p>
                      <p className="text-base font-bold text-[#0f5288]">80</p>
                    </div>
                  </div>

                  <div className="rounded-xl p-3.5 bg-[#fff5db] flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#3f6639]">TKP (45 Soal)</p>
                      <p className="text-xs text-[#3f6639]/90">Pelayanan Publik, Jejaring, Sosbud, TIK, Anti Radikalisme</p>
                    </div>
                    <div className="text-right font-mono-num shrink-0 whitespace-nowrap">
                      <p className="text-xs text-[#3f6639] whitespace-nowrap">PG Min</p>
                      <p className="text-base font-bold text-[#3f6639]">166</p>
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-xs text-[#625f5c] leading-relaxed">
                  Gratis 1 paket tryout lengkap, modul materi dasar, dan deck flashcard pengantar setelah mendaftar.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Four Core Pillars: varied 2-column editorial layout (not uniform 3-card template) */}
        <section id="ruang-belajar" className="border-t border-[#e4e4e4] bg-[#fff6f0]/55 py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#25221e]">
                {config.landing_pillars_title}
              </h2>
              <p className="mt-2.5 text-[15.5px] text-[#4a4743] leading-relaxed">
                {config.landing_pillars_subtitle}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="card-surface p-6 bg-white">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#fff6f0] text-[#d63826] border border-[#f5d5c6]">
                  <IconTimer />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#25221e]">Simulasi Tryout CAT BKN</h3>
                <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">
                  Grid navigasi 1 sampai 110 dengan tanda terjawab dan ragu-ragu, timer mundur 100 menit, auto-save ke server, serta pembahasan lengkap termasuk bedah skor TKP 5 sampai 1.
                </p>
              </div>

              <div className="card-surface p-6 bg-white">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#ebf5f0] text-[#0f766e] border border-[#cde7dc]">
                  <IconBook />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#25221e]">Belajar Materi 3 Kolom</h3>
                <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">
                  Sidebar daftar bab di kiri, konten ringkas berformat Markdown di tengah, dan Table of Contents otomatis plus tombol Tandai Selesai dan Bookmark di kanan.
                </p>
              </div>

              <div className="card-surface p-6 bg-white">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#fff5db] text-[#3f6639] border border-[#eedca8]">
                  <IconCards />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#25221e]">Flashcard Spaced Repetition</h3>
                <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">
                  Kartu bolak-balik untuk pasal UUD 1945, rumus cepat TIU, dan kata kunci TKP. Penjadwalan otomatis SM-2 memastikan kartu yang sulit muncul lebih sering.
                </p>
              </div>

              <div className="card-surface p-6 bg-white">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#f9f7f6] text-[#25221e] border border-[#e4e4e4]">
                  <IconChart />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#25221e]">Track Progress & Mistake Bank</h3>
                <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">
                  Pantau grafik perkembangan skor terhadap garis Passing Grade, kumpulkan soal yang pernah salah di Mistake Bank, dan jaga konsistensi lewat Daily Streak.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-[1160px] px-4 sm:px-6 py-16">
          <div className="card-surface p-8 sm:p-10 bg-white flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold text-[#25221e]">{config.landing_bottom_cta_title}</h2>
              <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">
                {config.landing_bottom_cta_subtitle}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={me?.user ? '/hub' : '/auth?mode=register'} className="btn-primary">
                Buat Akun Gratis
              </Link>
              <Link to="/hub" className="btn-secondary">
                Lihat Katalog Program
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e4e4e4] py-8">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#625f5c]">
          <p className="font-medium text-[#25221e]">{config.footer_brand}</p>
          <div className="flex flex-wrap gap-5">
            <Link to="/hub" className="hover:text-[#25221e]">Program Belajar</Link>
            <Link to="/pricing" className="hover:text-[#25221e]">Paket & Harga</Link>
            <Link to="/affiliate" className="hover:text-[#25221e]">Program Affiliate</Link>
            {waNumber && (
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#0f766e] hover:underline"
              >
                Bantuan WhatsApp
              </a>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
