export const STANDARD_SUB_TOPICS = new Set<string>([
  'TWK - Nasionalisme',
  'TWK - Integritas',
  'TWK - Bela Negara',
  'TWK - Pilar Negara',
  'TWK - Bahasa Negara',
  'TIU - Analogi',
  'TIU - Silogisme',
  'TIU - Analitis',
  'TIU - Berhitung',
  'TIU - Deret Angka',
  'TIU - Perbandingan Kuantitatif',
  'TIU - Soal Cerita',
  'TIU - Figural Analogi',
  'TIU - Figural Ketidaksamaan',
  'TIU - Figural Serial',
  'TKP - Pelayanan Publik',
  'TKP - Jejaring Kerja',
  'TKP - Sosial Budaya',
  'TKP - TIK',
  'TKP - Profesionalisme',
  'TKP - Anti Radikalisme',
]);

const SUB_TOPIC_ALIASES: Record<string, string> = {
  'Figural - Analogi': 'TIU - Figural Analogi',
  'Figural - Analogi Gambar': 'TIU - Figural Analogi',
  'Figural - Ketidaksamaan': 'TIU - Figural Ketidaksamaan',
  'Figural - Ketidaksamaan Gambar': 'TIU - Figural Ketidaksamaan',
  'Figural - Serial': 'TIU - Figural Serial',
  'Figural - Serial Gambar': 'TIU - Figural Serial',
  'TKP - Teknologi Informasi dan Komunikasi': 'TKP - TIK',
  'TKP - Anti-Radikalisme': 'TKP - Anti Radikalisme',
};

export function normalizeSubTopic(raw: string): string {
  const trimmed = (raw || '').trim();
  return SUB_TOPIC_ALIASES[trimmed] || trimmed;
}

export interface QcIssue {
  rule: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface TryoutPackageJson {
  package_number: number;
  package_title: string;
  category: string;
  difficulty_tier: string;
  questions: Array<{
    number: number;
    category: 'TWK' | 'TIU' | 'TKP';
    sub_topic: string;
    difficulty: 'easy' | 'medium' | 'hard';
    question: string;
    image_svg: string | null;
    image_url: string | null;
    options: Array<{
      key: 'A' | 'B' | 'C' | 'D' | 'E';
      text: string;
      image_svg: string | null;
      image_url: string | null;
      score: number;
    }>;
    explanation: string;
  }>;
}

export interface MaterialUploadJson {
  program_slug?: string;
  category?: string;
  materials: Array<{
    slug: string;
    category: 'TWK' | 'TIU' | 'TKP';
    sub_topic: string;
    order_index?: number;
    title: string;
    summary: string;
    estimated_minutes?: number;
    is_free?: boolean;
    key_points?: string[];
    content_md: string;
    image_svg?: string | null;
    image_url?: string | null;
    status?: 'draft' | 'published';
  }>;
}

export interface FlashcardUploadJson {
  program_slug?: string;
  category?: string;
  decks: Array<{
    slug: string;
    category: 'TWK' | 'TIU' | 'TKP';
    sub_topic: string;
    order_index?: number;
    title: string;
    description: string;
    is_free?: boolean;
    status?: 'draft' | 'published';
    cards: Array<{
      number: number;
      difficulty?: 'easy' | 'medium' | 'hard';
      front: string;
      back: string;
      hint?: string | null;
      image_svg?: string | null;
      image_url?: string | null;
    }>;
  }>;
}

export function validateTryoutPackageJson(payload: unknown): {
  valid: boolean;
  issues: QcIssue[];
  summary: {
    packageNumber: number;
    title: string;
    tier: string;
    totalQuestions: number;
    counts: { TWK: number; TIU: number; TKP: number };
    figuralCount: number;
    keyDistribution: Record<string, Record<string, number>>;
    svgPreviews: Array<{ number: number; subTopic: string; questionSvg: string | null; optionSvgs: Array<{ key: string; svg: string }> }>;
  } | null;
  normalized: TryoutPackageJson | null;
} {
  const issues: QcIssue[] = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, issues: [{ rule: 'QC-01', severity: 'error', message: 'Root JSON harus berupa objek.' }], summary: null, normalized: null };
  }

  const data = payload as TryoutPackageJson;
  if (typeof data.package_number !== 'number' || data.package_number < 1 || data.package_number > 100) {
    issues.push({ rule: 'QC-02', severity: 'error', message: 'package_number wajib berupa angka (1-35).' });
  }
  if (!data.package_title || typeof data.package_title !== 'string') {
    issues.push({ rule: 'QC-02', severity: 'error', message: 'package_title wajib diisi.' });
  }
  if (data.category !== 'SKD') {
    issues.push({ rule: 'QC-02', severity: 'error', message: 'category root wajib bernilai "SKD".' });
  }
  if (!data.difficulty_tier || typeof data.difficulty_tier !== 'string') {
    issues.push({ rule: 'QC-02', severity: 'error', message: 'difficulty_tier wajib diisi.' });
  }
  if (!Array.isArray(data.questions)) {
    issues.push({ rule: 'QC-02', severity: 'error', message: 'questions wajib berupa array.' });
    return { valid: false, issues, summary: null, normalized: null };
  }

  if (data.questions.length !== 110) {
    issues.push({ rule: 'QC-05', severity: 'error', message: `Jumlah soal harus tepat 110, ditemukan ${data.questions.length}.` });
  }

  const counts = { TWK: 0, TIU: 0, TKP: 0 };
  const keyDist: Record<string, Record<string, number>> = {
    TWK: { A: 0, B: 0, C: 0, D: 0, E: 0 },
    TIU: { A: 0, B: 0, C: 0, D: 0, E: 0 },
    TKP: { A: 0, B: 0, C: 0, D: 0, E: 0 },
  };
  let figuralCount = 0;
  const svgPreviews: Array<{ number: number; subTopic: string; questionSvg: string | null; optionSvgs: Array<{ key: string; svg: string }> }> = [];

  const normalizedQuestions = data.questions.map((q, idx) => {
    const expectedNum = idx + 1;
    if (q.number !== expectedNum) {
      issues.push({ rule: 'QC-05', severity: 'error', message: `Soal index ${idx} memiliki number=${q.number}, seharusnya ${expectedNum}.` });
    }

    const normSub = normalizeSubTopic(q.sub_topic);
    if (!STANDARD_SUB_TOPICS.has(normSub)) {
      issues.push({ rule: 'QC-04', severity: 'error', message: `Soal #${q.number}: sub_topic "${q.sub_topic}" tidak ada di daftar baku.` });
    }

    if (q.category === 'TWK' || q.category === 'TIU' || q.category === 'TKP') {
      counts[q.category]++;
    } else {
      issues.push({ rule: 'QC-03', severity: 'error', message: `Soal #${q.number}: category tidak valid (${q.category}).` });
    }

    if (!['easy', 'medium', 'hard'].includes(q.difficulty)) {
      issues.push({ rule: 'QC-03', severity: 'error', message: `Soal #${q.number}: difficulty wajib easy/medium/hard.` });
    }

    if (!q.question || typeof q.question !== 'string') {
      issues.push({ rule: 'QC-03', severity: 'error', message: `Soal #${q.number}: teks question kosong.` });
    }

    if (!q.explanation || typeof q.explanation !== 'string') {
      issues.push({ rule: 'QC-10', severity: 'error', message: `Soal #${q.number}: explanation kosong.` });
    }

    if (!Array.isArray(q.options) || q.options.length !== 5) {
      issues.push({ rule: 'QC-03', severity: 'error', message: `Soal #${q.number}: wajib memiliki tepat 5 opsi (A-E).` });
    } else {
      const keys = q.options.map((o) => o.key).join('');
      if (keys !== 'ABCDE') {
        issues.push({ rule: 'QC-03', severity: 'error', message: `Soal #${q.number}: urutan key opsi harus A,B,C,D,E.` });
      }

      const scores = q.options.map((o) => o.score);
      const maxOpt = q.options.find((o) => o.score === 5);

      if (q.category === 'TWK' || q.category === 'TIU') {
        const fives = scores.filter((s) => s === 5).length;
        const zeros = scores.filter((s) => s === 0).length;
        if (fives !== 1 || zeros !== 4) {
          issues.push({ rule: 'QC-06', severity: 'error', message: `Soal #${q.number} (${q.category}): harus tepat satu skor 5 dan empat skor 0.` });
        }
      } else if (q.category === 'TKP') {
        const sorted = [...scores].sort((a, b) => a - b).join(',');
        if (sorted !== '1,2,3,4,5') {
          issues.push({ rule: 'QC-07', severity: 'error', message: `Soal #${q.number} (TKP): skor harus himpunan [1,2,3,4,5], ditemukan [${scores.join(',')}].` });
        }
      }

      if (maxOpt && keyDist[q.category]) {
        keyDist[q.category][maxOpt.key] = (keyDist[q.category][maxOpt.key] || 0) + 1;
      }

      const optionSvgs: Array<{ key: string; svg: string }> = [];
      for (const opt of q.options) {
        if (opt.image_svg) {
          if (opt.image_svg.includes('"')) {
            issues.push({ rule: 'QC-14', severity: 'warning', message: `Soal #${q.number} opsi ${opt.key}: SVG mengandung kutip ganda ("), disarankan kutip tunggal (').` });
          }
          optionSvgs.push({ key: opt.key, svg: opt.image_svg });
        }
      }

      if (normSub.startsWith('TIU - Figural')) {
        figuralCount++;
        if (q.image_svg && q.image_svg.includes('"')) {
          issues.push({ rule: 'QC-14', severity: 'warning', message: `Soal #${q.number}: SVG soal mengandung kutip ganda (").` });
        }
        svgPreviews.push({
          number: q.number,
          subTopic: normSub,
          questionSvg: q.image_svg || null,
          optionSvgs,
        });
      }
    }

    return { ...q, sub_topic: normSub };
  });

  if (counts.TWK !== 30 || counts.TIU !== 35 || counts.TKP !== 45) {
    issues.push({
      rule: 'QC-05',
      severity: 'error',
      message: `Komposisi kategori harus 30 TWK, 35 TIU, 45 TKP. Ditemukan TWK=${counts.TWK}, TIU=${counts.TIU}, TKP=${counts.TKP}.`,
    });
  }

  for (const cat of ['TWK', 'TIU', 'TKP'] as const) {
    const total = counts[cat];
    if (total > 0) {
      for (const k of ['A', 'B', 'C', 'D', 'E']) {
        const pct = (keyDist[cat][k] / total) * 100;
        if (pct < 10 || pct > 32) {
          issues.push({
            rule: 'QC-08',
            severity: 'warning',
            message: `Sebaran kunci ${cat} huruf ${k} sebesar ${pct.toFixed(1)}% (target ideal 12%-28%).`,
          });
        }
      }
    }
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  return {
    valid: !hasErrors,
    issues,
    summary: {
      packageNumber: data.package_number,
      title: data.package_title,
      tier: data.difficulty_tier,
      totalQuestions: normalizedQuestions.length,
      counts,
      figuralCount,
      keyDistribution: keyDist,
      svgPreviews,
    },
    normalized: {
      ...data,
      questions: normalizedQuestions,
    },
  };
}

export function validateMaterialsJson(payload: unknown): {
  valid: boolean;
  issues: QcIssue[];
  normalized: MaterialUploadJson | null;
} {
  const issues: QcIssue[] = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, issues: [{ rule: 'MAT-01', severity: 'error', message: 'Root JSON materi harus berupa objek.' }], normalized: null };
  }

  const data = payload as MaterialUploadJson;
  if (!Array.isArray(data.materials) || data.materials.length === 0) {
    return { valid: false, issues: [{ rule: 'MAT-01', severity: 'error', message: 'Array materials tidak boleh kosong.' }], normalized: null };
  }

  const seenSlugs = new Set<string>();
  const normalizedMaterials = data.materials.map((m, idx) => {
    const label = m.slug || `#${idx + 1}`;
    if (!m.slug || typeof m.slug !== 'string') {
      issues.push({ rule: 'MAT-02', severity: 'error', message: `Materi ${label}: slug wajib diisi.` });
    } else if (seenSlugs.has(m.slug)) {
      issues.push({ rule: 'MAT-02', severity: 'error', message: `Materi ${label}: slug duplikat dalam file.` });
    } else {
      seenSlugs.add(m.slug);
    }

    if (!['TWK', 'TIU', 'TKP'].includes(m.category)) {
      issues.push({ rule: 'MAT-02', severity: 'error', message: `Materi ${label}: category wajib TWK/TIU/TKP.` });
    }

    const normSub = normalizeSubTopic(m.sub_topic);
    if (!STANDARD_SUB_TOPICS.has(normSub)) {
      issues.push({ rule: 'MAT-03', severity: 'error', message: `Materi ${label}: sub_topic "${m.sub_topic}" tidak ada di daftar baku.` });
    }

    if (!m.title || !m.content_md) {
      issues.push({ rule: 'MAT-02', severity: 'error', message: `Materi ${label}: title dan content_md wajib diisi.` });
    }

    return {
      ...m,
      sub_topic: normSub,
      summary: m.summary || m.title,
      order_index: typeof m.order_index === 'number' ? m.order_index : idx + 1,
      estimated_minutes: typeof m.estimated_minutes === 'number' ? m.estimated_minutes : 8,
      is_free: Boolean(m.is_free),
      key_points: Array.isArray(m.key_points) ? m.key_points : [],
      image_svg: m.image_svg ?? null,
      image_url: m.image_url ?? null,
      status: m.status === 'draft' ? ('draft' as const) : ('published' as const),
    };
  });

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
    normalized: {
      program_slug: data.program_slug || 'cpns-skd-2026',
      category: data.category,
      materials: normalizedMaterials,
    },
  };
}

export function validateFlashcardsJson(payload: unknown): {
  valid: boolean;
  issues: QcIssue[];
  normalized: FlashcardUploadJson | null;
} {
  const issues: QcIssue[] = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, issues: [{ rule: 'FC-01', severity: 'error', message: 'Root JSON flashcard harus berupa objek.' }], normalized: null };
  }

  const data = payload as FlashcardUploadJson;
  if (!Array.isArray(data.decks) || data.decks.length === 0) {
    return { valid: false, issues: [{ rule: 'FC-01', severity: 'error', message: 'Array decks tidak boleh kosong.' }], normalized: null };
  }

  const seenSlugs = new Set<string>();
  const normalizedDecks = data.decks.map((d, idx) => {
    const label = d.slug || `#${idx + 1}`;
    if (!d.slug || typeof d.slug !== 'string') {
      issues.push({ rule: 'FC-02', severity: 'error', message: `Deck ${label}: slug wajib diisi.` });
    } else if (seenSlugs.has(d.slug)) {
      issues.push({ rule: 'FC-02', severity: 'error', message: `Deck ${label}: slug duplikat dalam file.` });
    } else {
      seenSlugs.add(d.slug);
    }

    if (!['TWK', 'TIU', 'TKP'].includes(d.category)) {
      issues.push({ rule: 'FC-02', severity: 'error', message: `Deck ${label}: category wajib TWK/TIU/TKP.` });
    }

    const normSub = normalizeSubTopic(d.sub_topic);
    if (!STANDARD_SUB_TOPICS.has(normSub)) {
      issues.push({ rule: 'FC-03', severity: 'error', message: `Deck ${label}: sub_topic "${d.sub_topic}" tidak ada di daftar baku.` });
    }

    if (!d.title) {
      issues.push({ rule: 'FC-02', severity: 'error', message: `Deck ${label}: title wajib diisi.` });
    }

    if (!Array.isArray(d.cards) || d.cards.length === 0) {
      issues.push({ rule: 'FC-02', severity: 'error', message: `Deck ${label}: minimal memiliki 1 kartu.` });
    }

    const normalizedCards = (d.cards || []).map((c, cIdx) => {
      if (!c.front || !c.back) {
        issues.push({ rule: 'FC-04', severity: 'error', message: `Deck ${label} kartu #${cIdx + 1}: front dan back wajib diisi.` });
      }
      return {
        number: typeof c.number === 'number' ? c.number : cIdx + 1,
        difficulty: (['easy', 'medium', 'hard'].includes(c.difficulty || '') ? c.difficulty : 'medium') as 'easy' | 'medium' | 'hard',
        front: c.front || '',
        back: c.back || '',
        hint: c.hint ?? null,
        image_svg: c.image_svg ?? null,
        image_url: c.image_url ?? null,
      };
    });

    return {
      ...d,
      sub_topic: normSub,
      description: d.description || d.title,
      order_index: typeof d.order_index === 'number' ? d.order_index : idx + 1,
      is_free: Boolean(d.is_free),
      status: d.status === 'draft' ? ('draft' as const) : ('published' as const),
      cards: normalizedCards,
    };
  });

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
    normalized: {
      program_slug: data.program_slug || 'cpns-skd-2026',
      category: data.category,
      decks: normalizedDecks,
    },
  };
}
