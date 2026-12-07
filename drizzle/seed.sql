-- BelajarYuk Starter Seed Data (Multi-Program, Products, Default Settings, Sample Coupon)

INSERT OR IGNORE INTO programs (id, slug, title, subtitle, description, status, order_index, created_at) VALUES
('prog-cpns-skd', 'cpns-skd-2026', 'CPNS SKD 2026', 'TWK, TIU, dan TKP Standar BKN', 'Simulasi CAT 110 soal berdurasi 100 menit, materi terstruktur per sub-topik kisi-kisi resmi, flashcard Spaced Repetition, dan analisis kelemahan otomatis.', 'active', 1, 1765120000000),
('prog-cpns-skb', 'cpns-skb', 'CPNS SKB', 'Seleksi Kompetensi Bidang', 'Latihan soal dan rangkuman materi khusus formasi kementerian, pemda, kesehatan, dan pendidikan.', 'coming_soon', 2, 1765120000000),
('prog-pppk', 'pppk', 'PPPK 2026', 'Kompetensi Teknis, Manajerial, Sosio-Kultural', 'Tryout CAT dan materi persiapan seleksi PPPK Guru, Nakes, dan Tenaga Teknis.', 'coming_soon', 3, 1765120000000),
('prog-bumn', 'bumn-tkd', 'Rekrutmen Bersama BUMN', 'TKD dan AKHLAK', 'Latihan Tes Kemampuan Dasar, Core Values AKHLAK, serta Tes Bahasa Inggris BUMN.', 'coming_soon', 4, 1765120000000),
('prog-kedinasan', 'kedinasan', 'Sekolah Kedinasan', 'STAN, STIS, IPDN, STIN', 'Persiapan SKD Kedinasan dan tes lanjutan akademik sesuai standar masing-masing sekolah.', 'coming_soon', 5, 1765120000000),
('prog-utbk', 'utbk-snbt', 'UTBK / SNBT', 'TPS dan Literasi', 'Simulasi UTBK berbasis waktu per sub-tes, materi penalaran, dan bank soal latihan.', 'coming_soon', 6, 1765120000000);

INSERT OR IGNORE INTO products (id, slug, name, description, type, price, original_price, package_quota, duration_days, features_json, is_active, is_highlighted, order_index, created_at) VALUES
('prod-to-1', 'tryout-1-paket', '1 Paket Tryout SKD', 'Buka 1 paket tryout CAT BKN pilihanmu (110 soal + pembahasan lengkap + ranking).', 'tryout_pack', 15000, NULL, 1, 0, '["1 Paket Tryout CAT 110 soal","Cek otomatis Passing Grade BKN","Pembahasan detail TWK, TIU Figural SVG, dan skor TKP 1-5","Ranking dan persentil nasional"]', 1, 0, 1, 1765120000000),
('prod-to-5', 'tryout-5-paket', 'Bundle 5 Paket Tryout', 'Hemat Rp26.000 untuk latihan rutin 5 paket tryout SKD pilihanmu.', 'tryout_bundle', 49000, 75000, 5, 0, '["5 Paket Tryout CAT BKN","Akses selamanya untuk paket yang dibuka","Analisis kelemahan per sub-topik","Pembahasan lengkap dan ranking"]', 1, 0, 2, 1765120000000),
('prod-to-35', 'tryout-35-paket', 'Full 35 Paket Tryout SKD', 'Akses seluruh 35 paket (3.850 soal) dari tier Fondasi, Standar BKN, hingga HOTS.', 'tryout_bundle', 149000, 525000, 35, 0, '["Akses semua 35 Paket Tryout SKD (3.850 soal)","Progresi Fondasi, Standar BKN, dan HOTS","Pembahasan lengkap + Mistake Bank","Ranking dan grafik perkembangan skor"]', 1, 0, 3, 1765120000000),
('prod-mem-3m', 'membership-3-bulan', 'Langganan Belajar 3 Bulan', 'Akses penuh seluruh modul Belajar Materi, Flashcard SRS, Track Progress, dan Mistake Bank.', 'membership', 79000, 117000, 0, 90, '["Semua modul Belajar Materi TWK, TIU, TKP","Semua deck Flashcard Spaced Repetition (SM-2)","Smart Recommendation 3 sub-topik terlemah","Mistake Bank tanpa batas selama 90 hari"]', 1, 0, 4, 1765120000000),
('prod-all-in-one', 'all-in-one-cpns-2026', 'All-in-One CPNS SKD 2026', 'Paket lengkap: seluruh 35 Paket Tryout + Langganan Belajar Materi & Flashcard SRS 6 Bulan.', 'all_in_one', 199000, 699000, 35, 180, '["Akses semua 35 Paket Tryout SKD (3.850 soal)","Akses penuh Belajar Materi & Flashcard SRS 6 bulan","Smart Recommendation & Mistake Bank lengkap","Hemat paling banyak untuk persiapan sampai hari ujian"]', 1, 1, 5, 1765120000000);

INSERT OR IGNORE INTO coupons (id, code, discount_type, discount_value, max_uses, used_count, expires_at, is_active, created_at) VALUES
('coup-launch', 'BELAJARYUK10', 'percent', 10, 500, 0, NULL, 1, 1765120000000);

INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
('qris_merchant_name', 'ESHA DIGITAL SOLUTION (GoPay Merchant)', 1765120000000),
('qris_static_string', '00020101021126610014COM.GO-JEK.WWW01189360091438278177970210G8278177970303UMI51440014ID.CO.QRIS.WWW0215ID10264811785190303UMI5204899953033605802ID5921EsHa Digital Solution6010BANDA ACEH61052312862070703A0163049470', 1765120000000),
('qris_webhook_secret', 'by_qris_wh_9f8a7c6b5e4d3a21', 1765120000000),
('affiliate_auto_approve', 'false', 1765120000000),
('affiliate_default_commission_rate', '15', 1765120000000),
('affiliate_default_buyer_discount_type', 'percent', 1765120000000),
('affiliate_default_buyer_discount_value', '5', 1765120000000),
('affiliate_min_withdrawal', '50000', 1765120000000);
