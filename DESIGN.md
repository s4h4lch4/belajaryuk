# DESIGN.md — BelajarYuk (Todoist × Mintlify Hybrid System)

Sistem desain ini menggabungkan kehangatan, fokus produktivitas harian, dan aksen merah-putih taktil dari **Todoist** dengan struktur baca 3 kolom yang super bersih, indikator hijau *passing grade*, dan tipografi presisi dari **Mintlify**.

---

## 1. Visual Theme & Atmosphere
- **Nuansa Utama:** Hangat, bersih, tenang, fokus tinggi, dan terpercaya untuk transaksi berbayar.
- **Filosofi Membaca 100 Menit:** Hindari background putih silau murni atau dark mode pekat yang melelahkan mata saat simulasi CAT 100 menit; gunakan kanvas putih hangat (`#fefdfc`) dengan tinta arang lembut (`#25221e`) dan garis hairline halus (`#e4e4e4`).
- **Dual Energy:**
  - **Todoist Energy:** Digunakan untuk Landing Page, Dashboard Hub, Daily Streak, Kartu Paket Tryout, CTA utama, dan kartu kategori pastel.
  - **Mintlify Energy:** Digunakan untuk halaman **Belajar Materi** (3-column docs layout: sidebar modul — konten Markdown — Table of Contents), indikator **Lulus Passing Grade** (hijau emerald), dan tampilan **Admin Console** yang rapi.

---

## 2. Color Palette & Roles

```css
:root {
  /* Primary Brand Action (Todoist Tactile Red) */
  --color-primary: #e34432;
  --color-primary-hover: #c93626;
  --color-primary-lip: #ffb399;
  --color-on-primary: #ffffff;

  /* Passing Grade / Active / Docs Accent (Mintlify Emerald) */
  --color-emerald: #00b48a;
  --color-emerald-bright: #00d4a4;
  --color-emerald-soft: #ebf5f0;
  --color-emerald-ink: #0f766e;

  /* Secondary / Link / Status */
  --color-link: #0f66ae;
  --color-warning: #e87600;
  --color-warning-soft: #fdf0e4;
  --color-error: #d45656;
  --color-error-soft: #fef2f2;

  /* Surfaces & Canvas (Warm Todoist Paper + Crisp Mintlify Cards) */
  --color-canvas: #fefdfc;
  --color-canvas-warm: #fff6f0;
  --color-surface: #ffffff;
  --color-surface-subtle: #f9f7f6;
  --color-surface-muted: #f0efef;

  /* Hairlines & Borders */
  --color-border: #e4e4e4;
  --color-border-strong: #d8d7d6;

  /* Typography Ink */
  --color-ink: #25221e;
  --color-ink-secondary: #4a4743;
  --color-ink-muted: #6f6c69;

  /* Category Pastel Tiles (SKD Sub-tes & Flashcard Decks) */
  --tint-twk-bg: #ffefe5;
  --tint-twk-ink: #b54708;
  --tint-tiu-bg: #ebf5f0;
  --tint-tiu-ink: #0f66ae;
  --tint-tkp-bg: #fff5db;
  --tint-tkp-ink: #4c7a45;
  --tint-coming-soon-bg: #f3f4f6;
  --tint-coming-soon-ink: #6b7280;
}
```

---

## 3. Typography Rules
- **Font Family:**
  - **Display & Headings:** `'Plus Jakarta Sans', 'Inter', system-ui, sans-serif` (Semibold `600` / Bold `700`, tracking rapat `-0.02em`).
  - **Body & Soal CAT:** `'Inter', system-ui, sans-serif` (`15px–16px`, `line-height: 1.65` untuk kenyamanan baca soal studi kasus panjang).
  - **Timer, Skor, Kode Unik QRIS, & Nomor Soal:** `'JetBrains Mono', 'Geist Mono', monospace` dengan `font-variant-numeric: tabular-nums`.
- **Hierarchy:**
  - Hero Display: `44px–52px` (`600`, `lh 1.12`)
  - Page Title (H1): `28px–32px` (`600`, `lh 1.2`)
  - Section Title (H2): `20px–22px` (`600`, `lh 1.3`)
  - Card Title (H3): `16px–18px` (`600`, `lh 1.35`)
  - Question Text: `16px` (`400`, `lh 1.7`, max-width `72ch`)
  - Caption / Badge: `12px–13px` (`500`)

---

## 4. Component Stylings
- **Primary Button (CTA):** Background `#e34432`, teks putih `#ffffff`, radius `10px`, subtle bottom border/shadow taktil (`0 1px 2px rgba(227,68,50,0.25)`), hover `#c93626`.
- **Secondary / Docs Button:** Background `#ffffff` dengan border `1px solid #d8d7d6`, teks `#25221e`, hover `#f9f7f6`. (Tombol aksi gelap `#1c1c1e` dipakai terbatas pada *hero/pricing highlight* ala Mintlify).
- **Cards:** Background `#ffffff`, border `1px solid #e4e4e4`, radius `12px`–`16px`, padding `20px–24px`, shadow minimal (`0 1px 3px rgba(37,34,30,0.04)`).
- **Badges & Pills:** Radius penuh (`9999px`), padding `4px 10px`, font `12px` semibold.
  - Status *Lulus Passing Grade*: bg `#ebf5f0`, teks `#0f766e`.
  - Status *Belum Lulus*: bg `#fef2f2`, teks `#b91c1c`.
  - Status *Coming Soon*: bg `#f3f4f6`, teks `#6b7280`.
- **CAT Navigation Grid (1–110):**
  - Belum dijawab: `#ffffff` border `#d8d7d6`
  - Terjawab: `#00b48a` teks `#ffffff`
  - Ragu-ragu: `#f59e0b` teks `#ffffff`
  - Soal aktif: ring `2px solid #e34432`
- **TIU Figural SVG Container:** Background `#ffffff`, border `1px solid #e4e4e4`, radius `10px`, padding `12px`, responsif `max-w-full` agar SVG `viewBox='0 0 320 80'` dan `80 80` selalu tajam di mobile & desktop.

---

## 5. Layout Principles
- **App Shell (Dashboard & Ruang Belajar):** Top navbar ringan + sidebar kiri collapsible (`240px`) + area konten utama maks `1200px`.
- **Belajar Materi (Mintlify 3-Column):**
  - Kolom kiri (`260px`): Navigasi bab & sub-topik + indikator centang hijau selesai.
  - Kolom tengah (`max-w-3xl`): Konten baca Markdown bersih, callout rumus cepat, dan tombol lanjut/sebelumnya.
  - Kolom kanan (`220px`, desktop): Daftar isi (TOC), tombol Bookmark, & progress bar bab.
- **Mode Ujian CAT:** Full-focus layout tanpa sidebar menu utama — hanya sticky top bar (Judul Paket, Timer `tabular-nums`, tombol Selesai) + area soal kiri (`~70%`) + panel grid 110 nomor kanan (`~30%`, drawer/sheet di mobile).

---

## 6. Do's and Don'ts
- **DO:**
  - Gunakan ruang kosong (*whitespace*) lega agar halaman belajar terasa tenang dan tidak sesak.
  - Gunakan warna pastel (`#ffefe5`, `#ebf5f0`, `#fff5db`) hanya sebagai aksen kartu/badge lembut.
  - Pastikan semua angka penting (timer, skor, nominal QRIS kode unik, persentase komisi) pakai `tabular-nums`.
  - Pastikan tap target minimal `44×44px` di mobile (terutama opsi A–E dan tombol navigasi CAT).
- **DON'T:**
  - Jangan gunakan gradasi neon/ungu AI-slop atau drop shadow tebal berlebihan.
  - Jangan campurkan lebih dari 2 warna aksen kuat dalam satu layar.
  - Jangan gunakan latar gelap penuh pada layar membaca soal CAT atau materi panjang.
