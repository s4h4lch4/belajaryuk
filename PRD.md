# PRD — BelajarYuk (Platform Belajar & Tryout Multi-Program)

> **Status Dokumen:** Draft Final untuk Eksekusi
> **Nama Brand:** BelajarYuk
> **Target Awal (MVP):** Program **CPNS SKD 2026** (TWK, TIU, TKP — 35 Paket / 3.850 Soal) dengan arsitektur siap ekspansi ke CPNS SKB, PPPK, BUMN, Kedinasan, dan UTBK.
> **Gaya Desain:** Mix **Todoist × Mintlify** (lihat `DESIGN.md`).

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**BelajarYuk** adalah platform belajar dan persiapan ujian berbayar berbasis web yang menggabungkan **Simulasi Tryout CAT**, **Belajar Materi**, **Flashcard (Spaced Repetition)**, dan **Track Progress** dalam satu ekosistem terintegrasi.

Platform dirancang dengan **biaya infrastruktur Rp0 pada tahap awal** (memanfaatkan *free tier* **Cloudflare Workers, D1, R2**, autentikasi **Better Auth**, dan pembayaran **QRIS GoPay Merchant** dengan kode unik), serta dilengkapi **mesin pertumbuhan organik berbasis Affiliate** yang terbuka untuk semua pengguna.

---

## 2. Daftar Lengkap Fitur yang Akan Dibuat

### A. Dashboard Awal Multi-Program (BelajarYuk Hub)
1. **Katalog Program Belajar:**
   - **CPNS SKD 2026** → Status `Aktif` (langsung masuk ke workspace belajar CPNS).
   - **CPNS SKB, PPPK, BUMN (TKD & AKHLAK), Kedinasan, UTBK/SNBT** → Status `Coming Soon` dengan badge *"Segera Hadir"*.
2. **Fitur Waitlist ("Ingatkan Saya"):** User bisa mendaftar minat pada program *Coming Soon* (1 klik saat login) agar Admin bisa memantau permintaan terbanyak sebelum memproduksi konten.

### B. Ruang Belajar CPNS SKD (4 Pilar Inti + Fitur Pendukung)
1. **Tryout CAT BKN (Target 35 Paket / 3.850 Soal):**
   - Format resmi SKD: **110 soal, 100 menit** (`30 TWK`, `35 TIU` termasuk 8 soal **Figural inline SVG**, `45 TKP`).
   - Penilaian otomatis sesuai standar BKN: TWK & TIU (`Benar = 5, Salah = 0`), TKP (`Bobot 1–5`, tidak ada 0).
   - Cek otomatis **Passing Grade**: TWK ≥ 65, TIU ≥ 80, TKP ≥ 166.
   - UX Simulasi CAT: Grid navigasi nomor 1–110, status warna (terjawab / ragu-ragu / belum dijawab), timer mundur, auto-submit saat waktu habis.
   - **Auto-Save & Resume:** Progres jawaban dan sisa waktu tersimpan otomatis (localStorage + sinkronisasi berkala ke D1) sehingga tidak hilang jika browser tertutup atau sinyal terputus.
   - **Halaman Hasil & Pembahasan:** Skor per kategori, status Lulus/Tidak Lulus Passing Grade, **Ranking & Persentil** dibanding peserta lain pada paket yang sama, serta pembahasan detail per soal (termasuk bedah skor TKP 5-4-3-2-1).
2. **Belajar Materi (Layout 3 Kolom ala Mintlify):**
   - Sidebar kiri: daftar kategori & modul per sub-topik kisi-kisi resmi.
   - Konten tengah: teks ringkas terstruktur (Markdown), rumus cepat TIU, rangkuman pasal UUD 1945 TWK, dan studi kasus TKP.
   - Panel kanan: daftar isi (*Table of Contents*), tombol **Tandai Selesai**, dan **Bookmark**.
3. **Flashcard dengan Spaced Repetition (SRS):**
   - Deck kartu bolak-balik per sub-topik (pasal UUD, sejarah, analogi/rumus TIU, kata kunci TKP).
   - Penilaian retensi per kartu (*Ulangi / Sulit / Lumayan / Mudah*) dengan penjadwalan ulang otomatis (algoritma SM-2 ringan).
4. **Track Progress, Smart Recommendation & Mistake Bank:**
   - **Grafik Perkembangan Skor Tryout** dari waktu ke waktu vs garis *Passing Grade*.
   - **Analisis Kelemahan per Sub-Topik** (akurasi & rata-rata skor per sub-topik TWK/TIU/TKP).
   - **Daily Streak:** Pelacak konsistensi belajar harian (gaya kartu hangat ala Todoist).
   - **Smart Recommendation:** Deteksi otomatis **3 sub-topik terlemah** setelah tryout dengan tombol pintas langsung ke **Belajar Materi** dan **Flashcard** terkait.
   - **Mistake Bank (Bank Soal Salahku):** Kumpulan otomatis seluruh soal yang pernah dijawab salah (atau TKP ≤ 3) agar user dapat mengulang latihan khusus kelemahannya.

### C. Model Monetisasi, Kupon & Pembayaran QRIS
1. **Model Akses Hybrid:**
   - **Freemium (Gratis):** 1 Paket Tryout full + modul materi dasar + deck flashcard pengantar.
   - **Pay-per-pack (Tryout):** Beli paket tryout satuan atau **Bundling** (misal 5, 10, atau 35 paket sekaligus dengan harga lebih hemat).
   - **Langganan / Membership (Belajar):** Akses penuh Belajar Materi + seluruh Flashcard SRS + Track Progress lengkap + Mistake Bank (paket 1 bulan / 3 bulan / 6 bulan).
   - **All-in-One Bundle:** Kombinasi seluruh paket Tryout + Langganan Belajar.
2. **Kupon Promo & Kode Referral:**
   - User dapat memasukkan kode kupon promo atau kode referral affiliate saat checkout.
   - Potongan harga dihitung otomatis sebelum kode unik ditambahkan.
3. **Alur Checkout QRIS GoPay Merchant (Rp0 Biaya Gateway):**
   - Sistem membuat order dengan **kode unik 3 digit** (contoh: harga Rp49.000 → total bayar `Rp 49.147`).
   - Halaman checkout menampilkan gambar **QRIS GoPay Merchant**, rincian nominal tepat hingga 3 digit terakhir, tombol salin nominal, dan form **Upload Bukti Transfer** (tersimpan di Cloudflare R2).
   - Status order terlihat real-time oleh user: `Menunggu Pembayaran` → `Menunggu Verifikasi Admin` → `Lunas / Aktif` (atau `Ditolak` dengan alasan).

### D. Sistem Referral & Affiliate (Terbuka untuk Semua User)
1. **Pendaftaran Terbuka:** Semua user terdaftar dapat mendaftar menjadi Affiliate lewat menu **Affiliate** (status awal `pending` menunggu ACC Admin, atau bisa diatur otomatis aktif oleh Admin).
2. **Kontrol Penuh per Kode oleh Admin:**
   - Admin dapat mengatur **persentase komisi affiliate** (misal 15%, 20%, 25%) **per masing-masing kode referral**.
   - Admin dapat mengatur **diskon untuk pembeli** (persen atau rupiah, misal diskon 5% atau Rp5.000) **per masing-masing kode referral**.
3. **Tracking & Anti-Fraud:**
   - Link referral otomatis (`belajaryuk.com/?ref=KODE`) tersimpan di browser selama **30 hari** (cookie/localStorage) dan otomatis terpasang saat checkout, atau bisa diisi manual.
   - **Blokir Self-Referral:** User tidak dapat memakai kode referral miliknya sendiri.
   - **Commission Snapshot:** Persentase dan nominal komisi dikunci saat transaksi di-ACC Admin agar perubahan tarif di masa depan tidak mengubah histori saldo lama.
4. **Dashboard Affiliate (User):**
   - Informasi transparan: **Persentase komisi Anda** & **Diskon yang didapat pembeli Anda**.
   - Tombol 1-klik **Copy Link**, **Copy Kode**, dan **Share WhatsApp**.
   - Metrik: Total Klik, Total Pendaftar, Total Transaksi Lunas, **Saldo Tersedia**, **Saldo Pending**, dan **Total Dicairkan**.
   - Riwayat transaksi referral (identitas pembeli disamarkan, misal `an***@gmail.com`).
   - Form **Ajukan Pencairan (Withdraw)** ke Bank / E-Wallet (BCA, BRI, BNI, Mandiri, GoPay, DANA, OVO, ShopeePay) dengan batas minimum penarikan yang dapat diatur Admin.

### E. Panel Admin (`Admin Console`)
1. **Overview Dashboard:** Ringkasan omzet harian/bulanan, jumlah order menunggu ACC, total user, total komisi affiliate terutang, dan statistik waitlist program *Coming Soon*.
2. **Verifikasi Pembayaran (ACC Order QRIS):**
   - Daftar order `pending_verification` menampilkan nominal + kode unik, preview bukti bayar (R2), paket dibeli, dan kode referral.
   - **1-Klik Approve** → otomatis membuka akses paket/langganan user + mengkreditkan saldo komisi affiliate.
   - **Reject** dengan catatan alasan yang tampil di sisi user.
3. **Upload & Kelola Bank Soal (JSON Uploader + Auto-QC):**
   - Upload file `paket-XX.json` langsung via drag & drop.
   - Validasi QC otomatis sebelum masuk D1 (cek 110 soal, skoring TWK/TIU/TKP, sebaran kunci A–E, validitas & preview visual SVG Figural).
   - Atur status (`Draft` / `Published`), akses (`Gratis` / `Berbayar`), harga, dan tier kesulitan.
4. **Kelola Materi & Flashcard (CRUD + JSON Uploader):**
   - Upload file JSON langsung via drag & drop di Admin Panel untuk **Belajar Materi** (`materials`) dan **Flashcard** (`decks` + `cards`), lengkap dengan validasi otomatis (cek field wajib, kecocokan `sub_topic` baku agar sinkron dengan Smart Recommendation, preview sebelum simpan, dan mode upsert by `slug`).
   - Tetap tersedia editor CRUD manual untuk revisi cepat per modul atau per kartu, serta pengaturan akses (`Gratis` / `Berbayar`) dan status (`Draft` / `Published`).
5. **Kelola Affiliate & Pencairan (Withdraw):**
   - ACC / nonaktifkan pendaftaran akun affiliate.
   - Atur **% komisi affiliate** dan **diskon pembeli** secara global maupun khusus per kode affiliate.
   - Proses permintaan pencairan saldo affiliate (Approve / Tandai Lunas + catatan nomor referensi transfer).
6. **Kelola Produk, Harga, Kupon, Pengaturan QRIS & User:**
   - Upload/ganti gambar QRIS GoPay Merchant.
   - Edit harga paket Tryout, Bundling, dan Langganan.
   - Buat/kelola kupon promo musiman (kode, nilai diskon, masa berlaku, kuota).
   - Cari user, lihat riwayat transaksi, dan berikan akses manual bila diperlukan (giveaway/tester).

---

## 3. Arsitektur Teknis & Tech Stack (Cloudflare-Native)

| Komponen | Teknologi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Frontend** | React + TypeScript + Vite + Tailwind CSS | Cepat, ringan, interaktif untuk simulasi CAT & Flashcard |
| **Backend / API** | Hono di Cloudflare Workers | Native Cloudflare, zero cold-start, free tier 100k req/hari |
| **Database** | Cloudflare D1 (SQLite) + Drizzle ORM | Gratis 5 GB & 5 juta row reads/hari, migrasi skema rapi |
| **Autentikasi** | Better Auth (adapter Drizzle D1) | 100% gratis, data user & session langsung di D1 sendiri |
| **Object Storage** | Cloudflare R2 | Gratis 10 GB, Rp0 biaya egress untuk bukti transfer & gambar |
| **Design System** | Mix **Todoist × Mintlify** | Hangat, fokus belajar, nyaman 100 menit CAT, kredibel untuk bayar |

---

## 4. Rancangan Skema Database (Cloudflare D1)

| Kelompok | Tabel Utama | Fungsi |
| :--- | :--- | :--- |
| **Auth** | `user`, `session`, `account`, `verification` | Dikelola Better Auth (+ kolom `role: 'user' \| 'admin'`, `streak_count`, `last_active_date`) |
| **Multi-Program** | `programs`, `program_waitlists` | Daftar program (`CPNS SKD` aktif, lainnya `coming_soon`) & data waitlist user |
| **Bank Soal & CAT** | `tryout_packages`, `questions`, `tryout_attempts`, `tryout_answers` | 35 paket soal (termasuk `image_svg`), sesi ujian auto-save, skor per sub-tes, ranking, & sumber *Mistake Bank* |
| **Materi & Flashcard** | `materials`, `material_progress`, `flashcard_decks`, `flashcards`, `flashcard_reviews` | Konten materi Markdown, checklist selesai/bookmark, kartu SRS & jadwal review per user |
| **Produk & Transaksi** | `products`, `coupons`, `orders`, `user_entitlements`, `app_settings` | Daftar produk (Tryout pack, Bundle, Langganan), kupon, order QRIS (kode unik + bukti R2), hak akses aktif user, dan pengaturan QRIS/default affiliate |
| **Affiliate** | `affiliates`, `referral_clicks`, `affiliate_commissions`, `affiliate_withdrawals` | Kode unik, `commission_rate` & `buyer_discount_type/value` per kode, tracking klik, histori saldo, dan pengajuan pencairan |

---

## 5. Rencana Tahapan Pembangunan (Roadmap Implementasi)

| Fase | Ruang Lingkup | Hasil Siap Tes |
| :--- | :--- | :--- |
| **Fase 1 — Fondasi & Auth** | Setup proyek React + Vite + Hono + Cloudflare Workers + D1 + R2 + Better Auth + Skema DB + Script Validator & Importer Paket JSON. | Login/Register, Dashboard Multi-Program (Hub), Waitlist, dan database siap diisi paket JSON. |
| **Fase 2 — Inti Belajar CPNS** | Simulasi CAT BKN (110 soal, SVG Figural, timer 100 menit, auto-save/resume, hasil + passing grade + ranking + pembahasan), Belajar Materi (3 kolom), Flashcard SRS, Track Progress + Smart Recommendation + Mistake Bank. | Seluruh pengalaman belajar CPNS berjalan penuh end-to-end. |
| **Fase 3 — Monetisasi & Affiliate** | Halaman Pricing & Bundling, Checkout QRIS GoPay Merchant + kode unik 3 digit + upload bukti ke R2, Kupon Promo, Sistem Referral & Dashboard Affiliate (link tracking 30 hari, diskon pembeli & komisi per kode, withdraw). | Alur beli paket, pemakaian kode referral/kupon, dan dashboard affiliate berfungsi penuh. |
| **Fase 4 — Panel Admin & Deploy** | Admin Console lengkap (ACC pembayaran 1-klik, JSON Bank Soal Uploader + Auto-QC, kelola materi/flashcard, kelola affiliate & withdraw, kelola harga/kupon/user/QRIS) + Deploy ke Cloudflare Production + Import 35 Paket JSON. | Website **BelajarYuk** siap live dan menerima pembayaran. |
