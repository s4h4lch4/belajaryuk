# QC_RULES.md — Standar Quality Control & Skema JSON Bank Soal SKD CPNS

Dokumen ini menjadi acuan baku untuk:
1. Validasi otomatis script CLI (`scripts/validate-packages.mjs`) sebelum import ke Cloudflare D1.
2. Validasi otomatis di **Admin Panel (JSON Uploader + Auto-QC)**.
3. Standar produksi 35 Paket Bank Soal SKD (total 3.850 soal).

---

## 1. Skema JSON Baku (`paket-01.json` s.d. `paket-35.json`)

```json
{
  "package_number": 1,
  "package_title": "Tryout SKD CPNS Paket 1",
  "category": "SKD",
  "difficulty_tier": "Fondasi",
  "questions": [
    {
      "number": 1,
      "category": "TWK",
      "sub_topic": "TWK - Nasionalisme",
      "difficulty": "medium",
      "question": "Teks soal lengkap...",
      "image_svg": null,
      "image_url": null,
      "options": [
        { "key": "A", "text": "...", "image_svg": null, "image_url": null, "score": 0 },
        { "key": "B", "text": "...", "image_svg": null, "image_url": null, "score": 5 },
        { "key": "C", "text": "...", "image_svg": null, "image_url": null, "score": 0 },
        { "key": "D", "text": "...", "image_svg": null, "image_url": null, "score": 0 },
        { "key": "E", "text": "...", "image_svg": null, "image_url": null, "score": 0 }
      ],
      "explanation": "Pembahasan lengkap..."
    }
  ]
}
```

### Daftar `sub_topic` Baku
- **TWK:** `"TWK - Nasionalisme"`, `"TWK - Integritas"`, `"TWK - Bela Negara"`, `"TWK - Pilar Negara"`, `"TWK - Bahasa Negara"`
- **TIU:** `"TIU - Analogi"`, `"TIU - Silogisme"`, `"TIU - Analitis"`, `"TIU - Berhitung"`, `"TIU - Deret Angka"`, `"TIU - Perbandingan Kuantitatif"`, `"TIU - Soal Cerita"`, `"TIU - Figural Analogi"`, `"TIU - Figural Ketidaksamaan"`, `"TIU - Figural Serial"`
- **TKP:** `"TKP - Pelayanan Publik"`, `"TKP - Jejaring Kerja"`, `"TKP - Sosial Budaya"`, `"TKP - TIK"`, `"TKP - Profesionalisme"`, `"TKP - Anti Radikalisme"`

*(Catatan: Script importer tetap harus mendukung normalisasi otomatis bila menemukan variasi lama seperti `"Figural - ..."` atau `"TKP - Teknologi Informasi dan Komunikasi"`).*

---

## 2. 17 Aturan Quality Control Ketat

### Validitas JSON & Struktur
1. **Valid JSON 100%:** Bisa di-parse tanpa error sintaks; tidak ada kutip ganda tidak ter-escape di dalam SVG.
2. **Root Fields Wajib:** `package_number` (1–35), `package_title`, `category: "SKD"`, `difficulty_tier`, `questions` (array).
3. **Field Wajib per Soal:** `number`, `category`, `sub_topic`, `difficulty` (`easy` | `medium` | `hard`), `question`, `image_svg`, `image_url`, `options` (tepat 5 opsi: `A, B, C, D, E`), `explanation`.
4. **Konsistensi `sub_topic`:** Wajib mengikuti daftar `sub_topic` baku di atas.

### Komposisi Jumlah & Skoring
5. **Tepat 110 Soal Berurutan (`1..110`):**
   - `#1–#30` = TWK (30 soal: 6 Nasionalisme, 6 Integritas, 6 Bela Negara, 8 Pilar Negara, 4 Bahasa Negara)
   - `#31–#65` = TIU (35 soal: 12 Verbal, 15 Numerik, 8 Figural SVG)
   - `#66–#110` = TKP (45 soal: 8 Pelayanan Publik, 8 Jejaring Kerja, 7 Sosial Budaya, 7 TIK, 8 Profesionalisme, 7 Anti Radikalisme)
6. **Skor TWK & TIU:** Tepat 1 opsi bernilai `score: 5`, 4 opsi lainnya bernilai `score: 0`.
7. **Skor TKP:** Kelima opsi A–E wajib memiliki himpunan skor tepat `[1, 2, 3, 4, 5]` (masing-masing 1 kali, tidak boleh ada `0` atau duplikat).

### Sebaran Kunci & Pembahasan
8. **Sebaran Kunci Merata:** Di setiap kategori (TWK, TIU, TKP), huruf opsi dengan `score: 5` (A–E) masing-masing muncul antara **12% hingga 28%**.
9. **Sinkronisasi Huruf di `explanation`:** Jika `explanation` menyebut huruf opsi (misal *"Jadi jawabannya B"* atau *"Skor 5 (D)"*), huruf tersebut **wajib 100% cocok** dengan `key` opsi yang memiliki skor tersebut.
10. **Kelengkapan Pembahasan:**
    - TWK: alasan opsi benar + alasan pengecoh salah + dasar hukum/pasal/EYD V.
    - TIU: langkah hitung/logika runtut hingga jawaban akhir.
    - TKP: bedah eksplisit untuk semua skor (`Skor 5`, `Skor 4`, `Skor 3`, `Skor 2`, `Skor 1`).

### Akurasi Konten & Bahasa
11. **Akurasi Matematika & Logika TIU:** Semua hitungan, deret, silogisme, dan analitis harus diverifikasi 100% akurat; penulisan rumus pakai simbol rapi (`×`, `÷`, `²`, `³`, `√`, `%`).
12. **Standar EYD V TWK:** Minimal 2 dari 4 soal Bahasa Negara menguji kalimat efektif / EYD V / kata baku KBBI / tanda baca / gagasan utama; awal kalimat wajib huruf kapital.
13. **Kualitas Pengecoh:** Opsi salah harus masuk akal dan realistis.

### Standar Visual TIU Figural (Inline SVG)
14. **Sintaks & Kanvas SVG:**
    - Semua atribut SVG memakai kutip tunggal (`'`).
    - Soal 4 kotak (Analogi & Serial): `viewBox='0 0 320 80'` dengan kotak ke-4 wajib berisi `<text x='280' y='50' ...>?</text>`.
    - Opsi A–E: `viewBox='0 0 80 80'` dengan bingkai kotak `70×70`, `text: ""`.
    - Palet warna hanya `#1e293b`, `#ffffff`, `#94a3b8`.
15. **Presisi Geometris & Kesulitan Figural:** Koordinat/rotasi/pencerminan di SVG harus 100% cocok dengan kunci jawaban; soal Analogi & Serial menggabungkan ≥2 perubahan pola, soal Ketidaksamaan level `hard` menyimpang pada 1 detail halus.

### Anti-Duplikat & Progresi Kesulitan
16. **Nol Duplikasi Lintas 35 Paket:** Validator mendeteksi kemiripan teks soal antar paket agar tidak ada soal ganda.
17. **Progresi Tier Kesulitan:**
    - Paket 1–10 (*Fondasi*): ~25% easy, 55% medium, 20% hard
    - Paket 11–25 (*Standar BKN*): ~10% easy, 55% medium, 35% hard
    - Paket 26–35 (*HOTS*): ~5% easy, 40% medium, 55% hard

---

## 3. Aturan Passing Grade Resmi SKD (Untuk Sistem Scoring)
- **TWK:** Minimal `65` (maksimal 150)
- **TIU:** Minimal `80` (maksimal 175)
- **TKP:** Minimal `166` (maksimal 225)
- **Durasi Ujian:** `100 menit` (6.000 detik)

---

## 4. Skema JSON Baku untuk Belajar Materi & Flashcard (Produksi Muse & Admin Uploader)

Agar **Smart Recommendation** setelah tryout bisa langsung menghubungkan 3 sub-topik terlemah ke modul materi & deck flashcard terkait, field `sub_topic` pada keduanya **wajib menggunakan daftar 21 `sub_topic` baku** di Bagian 1.

Penamaan file disarankan per kategori agar ukuran JSON efisien dan mudah di-upload:
- Materi: `data/materials/materi-twk.json`, `materi-tiu.json`, `materi-tkp.json` (atau boleh dipecah per sub-topik, skema root tetap sama).
- Flashcard: `data/flashcards/flashcard-twk.json`, `flashcard-tiu.json`, `flashcard-tkp.json` (atau per sub-topik).

### A. Skema JSON Belajar Materi (`data/materials/*.json`)

```json
{
  "program_slug": "cpns-skd-2026",
  "category": "TWK",
  "materials": [
    {
      "slug": "twk-pilar-negara-uud-1945",
      "category": "TWK",
      "sub_topic": "TWK - Pilar Negara",
      "order_index": 1,
      "title": "Pasal-Pasal Kunci UUD 1945 yang Sering Keluar di SKD",
      "summary": "Rangkuman pasal krusial UUD 1945 mulai dari kedaulatan rakyat, HAM, hingga perekonomian nasional.",
      "estimated_minutes": 8,
      "is_free": true,
      "key_points": [
        "Pasal 1 ayat (2): Kedaulatan berada di tangan rakyat dan dilaksanakan menurut UUD.",
        "Pasal 1 ayat (3): Negara Indonesia adalah negara hukum.",
        "Pasal 28A–28J: Mengatur Hak Asasi Manusia (HAM)."
      ],
      "content_md": "## 1. Bentuk Negara & Kedaulatan\nPenjelasan ringkas...\n\n### Pasal 1 UUD 1945\n- **Ayat (1):** Negara kesatuan berbentuk republik.\n- **Ayat (2):** Kedaulatan di tangan rakyat.\n\n## 2. Trik Cepat Membedakan Pasal HAM\n...",
      "image_svg": null,
      "image_url": null
    }
  ]
}
```

**Aturan QC & Efisiensi Materi:**
1. **Valid JSON 100%:** Newline di dalam `content_md` memakai `\n`; atribut `image_svg` (bila ada, misal untuk materi TIU Figural) wajib kutip tunggal (`'`).
2. **Field Wajib:** `slug` (unik, kebab-case), `category` (`TWK` | `TIU` | `TKP`), `sub_topic` (dari 21 sub-topik baku), `order_index` (integer ≥ 1), `title`, `summary`, `estimated_minutes` (integer), `is_free` (boolean), `key_points` (array 3–5 string ringkas), `content_md` (Markdown non-kosong), `image_svg`, `image_url`.
3. **Auto-TOC Mintlify:** Tidak perlu field `toc` di JSON—heading `##` dan `###` di dalam `content_md` otomatis di-parse frontend menjadi Table of Contents di kolom kanan.
4. **Upsert Aman:** Upload ulang dengan `slug` sama otomatis memperbarui konten tanpa duplikasi di D1.

### B. Skema JSON Flashcard (`data/flashcards/*.json`)

```json
{
  "program_slug": "cpns-skd-2026",
  "category": "TWK",
  "decks": [
    {
      "slug": "fc-twk-pilar-negara",
      "category": "TWK",
      "sub_topic": "TWK - Pilar Negara",
      "order_index": 1,
      "title": "Hafalan Pasal UUD 1945 & Pilar Negara",
      "description": "Kartu latihan cepat pasal UUD 1945, Pancasila, Bhinneka Tunggal Ika, dan NKRI.",
      "is_free": true,
      "cards": [
        {
          "number": 1,
          "difficulty": "easy",
          "front": "Pasal berapa dalam UUD 1945 yang menyatakan bahwa Negara Indonesia adalah negara hukum?",
          "back": "Pasal 1 ayat (3) UUD 1945.",
          "hint": "Bab I tentang Bentuk dan Kedaulatan",
          "image_svg": null,
          "image_url": null
        },
        {
          "number": 2,
          "difficulty": "medium",
          "front": "Apa 6 asas pemilu menurut Pasal 22E ayat (1) UUD 1945?",
          "back": "Langsung, umum, bebas, rahasia, jujur, dan adil (Luber Jurdil).",
          "hint": "Singkatan populer: Luber Jurdil",
          "image_svg": null,
          "image_url": null
        }
      ]
    }
  ]
}
```

**Aturan QC & Efisiensi Flashcard:**
1. **Valid JSON 100%:** Atribut `image_svg` (opsional, misal kartu pola TIU Figural `viewBox='0 0 80 80'` atau `'0 0 320 80'`) wajib kutip tunggal (`'`).
2. **Field Wajib per Deck:** `slug` (unik, kebab-case, awalan `fc-`), `category` (`TWK` | `TIU` | `TKP`), `sub_topic` (dari 21 sub-topik baku), `order_index` (integer ≥ 1), `title`, `description`, `is_free` (boolean), `cards` (array minimal 1 kartu).
3. **Field Wajib per Kartu:** `number` (berurutan `1..N` dalam deck), `difficulty` (`easy` | `medium` | `hard`), `front` (pertanyaan singkat & fokus 1 konsep), `back` (jawaban padat & akurat), `hint` (string atau `null`), `image_svg`, `image_url`.
4. **Ringan untuk SRS:** Data jadwal review (SM-2) tidak disimpan di JSON melainkan otomatis dibuat per user di tabel `flashcard_reviews` D1.
5. **Upsert Aman:** Upload ulang dengan `slug` deck sama otomatis memperbarui deck dan menyinkronkan kartu berdasarkan `(deck_slug, number)`.
