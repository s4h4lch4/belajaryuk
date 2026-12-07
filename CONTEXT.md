# CONTEXT.md — BelajarYuk Project Handoff

Dokumen ini berisi seluruh konteks keputusan dari sesi brainstorming agar sesi chat baru bisa langsung mengeksekusi pembangunan **BelajarYuk** tanpa kehilangan detail apa pun.

## File Referensi di Proyek Ini
Baca 3 file berikut sebelum mulai membangun:
1. `PRD.md` — Product Requirements Document lengkap (semua fitur, skema database D1, arsitektur, dan roadmap 4 fase).
2. `DESIGN.md` — Spesifikasi Design System **BelajarYuk** (perpaduan **Todoist × Mintlify** dari `awesome-design-md`).
3. `QC_RULES.md` — Aturan Quality Control ketat (17 poin) & skema JSON baku untuk 35 Paket Bank Soal SKD CPNS (3.850 soal, termasuk TIU Figural inline SVG).

## Ringkasan Keputusan Final
- **Nama Brand:** **BelajarYuk**
- **Arsitektur Multi-Program:** Dashboard awal menampilkan berbagai program belajar. Yang aktif saat ini hanya **CPNS SKD 2026**; program lain (**CPNS SKB, PPPK, BUMN, Kedinasan, UTBK/SNBT**) berstatus **Coming Soon** dengan tombol **Waitlist ("Ingatkan Saya")**.
- **Tech Stack (100% Cloudflare Free-Tier Friendly):**
  - Frontend: **React + TypeScript + Vite + Tailwind CSS**
  - Backend/API: **Hono** di **Cloudflare Workers (Static Assets)**
  - Database: **Cloudflare D1** (SQLite + Drizzle ORM)
  - Storage: **Cloudflare R2** (bukti bayar QRIS & aset gambar)
  - Auth: **Better Auth** (Email/Password + Google OAuth, tersimpan langsung di D1)
- **Model Monetisasi & Pembayaran:**
  - **Freemium** (gratis 1 paket tryout + materi & flashcard dasar)
  - **Pay-per-pack** untuk Tryout (satuan & bundling 5/10/35 paket)
  - **Langganan / Membership** untuk Belajar Materi + Flashcard SRS + Track Progress lengkap + Mistake Bank + opsi All-in-One Bundle
  - **Pembayaran:** **QRIS Statis GoPay Merchant** + **kode unik 3 digit** + upload bukti transfer ke R2 + **ACC 1-klik di Admin Panel** (gambar QRIS dapat di-upload & diganti dari Admin Panel)
  - **Kupon Promo** + **Diskon Pembeli via Kode Referral**
- **Sistem Affiliate (Terbuka untuk Semua User):**
  - Semua user bisa daftar jadi affiliate.
  - Admin dapat mengatur **% komisi affiliate** DAN **diskon pembeli** secara individual **per masing-masing kode referral**.
  - Tracking link `?ref=KODE` (tersimpan 30 hari), anti self-referral, commission snapshot saat order di-ACC, dashboard affiliate transparan + fitur pengajuan pencairan (Withdraw) ke Bank/E-Wallet.
- **Bank Soal, Materi & Flashcard (Siap Upload JSON):**
  - **Bank Soal (Sedang Diproduksi Terpisah oleh Muse):** Target **35 Paket SKD** (total 3.850 soal) dalam format `paket-01.json` s.d. `paket-35.json` sesuai skema di `QC_RULES.md`.
  - **Materi & Flashcard:** Admin juga bisa **upload JSON** (drag & drop + validasi otomatis) untuk modul **Belajar Materi** dan **Deck Flashcard** langsung dari Admin Panel maupun via CLI importer.
  - Siapkan folder `data/packages/`, `data/materials/`, `data/flashcards/`, script validator & importer (`scripts/validate-packages.mjs`, `scripts/import-packages.mjs`, plus importer materi & flashcard), serta fitur **JSON Uploader + Auto-QC** di Admin Panel untuk Bank Soal, Belajar Materi, dan Flashcard.

## Cara Memulai di Chat Baru
Cukup kirim pesan di chat baru:
> *"Baca `CONTEXT.md`, `PRD.md`, `DESIGN.md`, dan `QC_RULES.md`, lalu mulai kerjakan Fase 1."*
