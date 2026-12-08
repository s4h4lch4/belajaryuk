import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from './api';

export interface SiteConfig {
  announcement_enabled: string;
  announcement_text: string;
  announcement_link: string;
  hero_title: string;
  hero_subtitle: string;
  hero_cta_primary: string;
  hero_cta_secondary: string;
  landing_pillars_title: string;
  landing_pillars_subtitle: string;
  landing_bottom_cta_title: string;
  landing_bottom_cta_subtitle: string;
  hub_title: string;
  hub_subtitle: string;
  hub_active_heading: string;
  hub_upcoming_heading: string;
  pricing_title: string;
  pricing_subtitle: string;
  footer_brand: string;
  support_telegram: string;
  support_whatsapp: string;
  support_email: string;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  announcement_enabled: 'false',
  announcement_text: '',
  announcement_link: '/pricing',
  hero_title: 'Latihan CPNS SKD 2026 yang tenang, terukur, dan fokus lolos Passing Grade.',
  hero_subtitle:
    'BelajarYuk menggabungkan simulasi Tryout CAT 110 soal berdurasi 100 menit, ringkasan materi terstruktur, flashcard Spaced Repetition, dan evaluasi sub-topik terlemah dalam satu tempat.',
  hero_cta_primary: 'Mulai Tryout Gratis',
  hero_cta_secondary: 'Lihat Paket Tryout & Langganan',
  landing_pillars_title: 'Empat ruang kerja yang saling terhubung',
  landing_pillars_subtitle:
    'Setiap selesai tryout, sistem membaca sub-topik terlemahmu dan langsung mengarahkanmu ke modul materi, deck flashcard, dan bank soal salah yang relevan.',
  landing_bottom_cta_title: 'Siap ukur kemampuan SKD hari ini?',
  landing_bottom_cta_subtitle:
    'Buat akun gratis untuk mengakses paket tryout pengantar, materi dasar, dan daftar tunggu program CPNS SKB, PPPK, BUMN, Kedinasan, serta UTBK.',
  hub_title: 'BelajarYuk Hub',
  hub_subtitle:
    'Pilih program persiapan ujian yang ingin kamu kerjakan. Program lain dapat diikuti daftar tunggunya dengan satu klik.',
  hub_active_heading: 'Program Aktif Saat Ini',
  hub_upcoming_heading: 'Program Berikutnya (Segera Hadir)',
  pricing_title: 'Paket Tryout & Langganan Belajar',
  pricing_subtitle:
    'Pilih beli paket tryout satuan/bundling, langganan materi + flashcard SRS, atau All-in-One Bundle. Pembayaran via QRIS Dinamis dengan kode unik 3 digit tanpa biaya admin tambahan.',
  footer_brand: 'BelajarYuk (CPNS SKD 2026)',
  support_telegram: '@sahalcha123',
  support_whatsapp: '',
  support_email: 'adminbelajaryuk@gmail.com',
};

interface SiteConfigContextValue {
  config: SiteConfig;
  refreshSiteConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: DEFAULT_SITE_CONFIG,
  refreshSiteConfig: async () => {},
});

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);

  const refreshSiteConfig = useCallback(async () => {
    try {
      const res = await apiFetch<{ config: SiteConfig }>('/api/site-config');
      if (res?.config) {
        setConfig({ ...DEFAULT_SITE_CONFIG, ...res.config });
      }
    } catch {
      // Keep defaults on transient network error
    }
  }, []);

  useEffect(() => {
    refreshSiteConfig();
  }, [refreshSiteConfig]);

  return (
    <SiteConfigContext.Provider value={{ config, refreshSiteConfig }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
