#!/usr/bin/env node
/**
 * BelajarYuk CLI Validator (17-Point QC Rules for 35 SKD Packages)
 * Usage: node scripts/validate-packages.mjs [dir=data/packages]
 */
import fs from 'node:fs';
import path from 'node:path';

const targetDir = path.resolve(process.argv[2] || 'data/packages');

const STANDARD_SUB_TOPICS = new Set([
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

const ALIASES = {
  'Figural - Analogi': 'TIU - Figural Analogi',
  'Figural - Analogi Gambar': 'TIU - Figural Analogi',
  'Figural - Ketidaksamaan': 'TIU - Figural Ketidaksamaan',
  'Figural - Ketidaksamaan Gambar': 'TIU - Figural Ketidaksamaan',
  'Figural - Serial': 'TIU - Figural Serial',
  'Figural - Serial Gambar': 'TIU - Figural Serial',
  'TKP - Teknologi Informasi dan Komunikasi': 'TKP - TIK',
  'TKP - Anti-Radikalisme': 'TKP - Anti Radikalisme',
};

if (!fs.existsSync(targetDir)) {
  console.error(`Folder tidak ditemukan: ${targetDir}`);
  process.exit(1);
}

const files = fs
  .readdirSync(targetDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

if (files.length === 0) {
  console.log(`Belum ada file .json di ${targetDir}. Letakkan paket-01.json s.d. paket-35.json di sana.`);
  process.exit(0);
}

const seenQuestions = new Map();
let totalErrors = 0;
let totalWarnings = 0;

for (const file of files) {
  const fullPath = path.join(targetDir, file);
  const errors = [];
  const warnings = [];

  let data;
  try {
    data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    console.error(`[FAIL] ${file}: JSON tidak valid (${err.message})`);
    totalErrors++;
    continue;
  }

  if (typeof data.package_number !== 'number') errors.push('QC-02: package_number wajib angka');
  if (!data.package_title) errors.push('QC-02: package_title wajib diisi');
  if (data.category !== 'SKD') errors.push('QC-02: category wajib "SKD"');
  if (!data.difficulty_tier) errors.push('QC-02: difficulty_tier wajib diisi');
  if (!Array.isArray(data.questions)) {
    errors.push('QC-02: questions wajib array');
  } else {
    if (data.questions.length !== 110) {
      errors.push(`QC-05: jumlah soal harus 110, ditemukan ${data.questions.length}`);
    }

    const counts = { TWK: 0, TIU: 0, TKP: 0 };
    const keyDist = {
      TWK: { A: 0, B: 0, C: 0, D: 0, E: 0 },
      TIU: { A: 0, B: 0, C: 0, D: 0, E: 0 },
      TKP: { A: 0, B: 0, C: 0, D: 0, E: 0 },
    };

    data.questions.forEach((q, idx) => {
      if (q.number !== idx + 1) errors.push(`QC-05: soal index ${idx} number=${q.number}, seharusnya ${idx + 1}`);
      const sub = ALIASES[q.sub_topic] || q.sub_topic;
      if (!STANDARD_SUB_TOPICS.has(sub)) errors.push(`QC-04: soal #${q.number} sub_topic tidak baku (${q.sub_topic})`);
      if (counts[q.category] !== undefined) counts[q.category]++;
      else errors.push(`QC-03: soal #${q.number} category tidak valid (${q.category})`);

      if (!Array.isArray(q.options) || q.options.length !== 5) {
        errors.push(`QC-03: soal #${q.number} wajib 5 opsi`);
      } else {
        const scores = q.options.map((o) => o.score);
        if (q.category === 'TWK' || q.category === 'TIU') {
          if (scores.filter((s) => s === 5).length !== 1 || scores.filter((s) => s === 0).length !== 4) {
            errors.push(`QC-06: soal #${q.number} skor harus 1x5 dan 4x0`);
          }
        } else if (q.category === 'TKP') {
          if ([...scores].sort((a, b) => a - b).join(',') !== '1,2,3,4,5') {
            errors.push(`QC-07: soal #${q.number} TKP harus skor [1,2,3,4,5]`);
          }
        }
        const best = q.options.find((o) => o.score === 5);
        if (best && keyDist[q.category]) keyDist[q.category][best.key]++;

        if (sub.startsWith('TIU - Figural')) {
          if (q.image_svg && q.image_svg.includes('"')) warnings.push(`QC-14: soal #${q.number} SVG soal memakai kutip ganda`);
          for (const o of q.options) {
            if (o.image_svg && o.image_svg.includes('"')) warnings.push(`QC-14: soal #${q.number} opsi ${o.key} SVG memakai kutip ganda`);
          }
        }
      }

      const normText = (q.question || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (normText.length > 30) {
        if (seenQuestions.has(normText)) {
          warnings.push(`QC-16: soal #${q.number} mirip/duplikat dengan ${seenQuestions.get(normText)}`);
        } else {
          seenQuestions.set(normText, `${file}#${q.number}`);
        }
      }
    });

    if (counts.TWK !== 30 || counts.TIU !== 35 || counts.TKP !== 45) {
      errors.push(`QC-05: komposisi harus 30/35/45, ditemukan ${counts.TWK}/${counts.TIU}/${counts.TKP}`);
    }

    for (const cat of ['TWK', 'TIU', 'TKP']) {
      const total = counts[cat];
      if (!total) continue;
      for (const k of ['A', 'B', 'C', 'D', 'E']) {
        const pct = (keyDist[cat][k] / total) * 100;
        if (pct < 12 || pct > 28) {
          warnings.push(`QC-08: sebaran ${cat} kunci ${k} = ${pct.toFixed(1)}% (target 12%-28%)`);
        }
      }
    }
  }

  totalErrors += errors.length;
  totalWarnings += warnings.length;
  const status = errors.length === 0 ? 'PASS' : 'FAIL';
  console.log(`[${status}] ${file} | ${errors.length} error, ${warnings.length} warning`);
  for (const e of errors.slice(0, 10)) console.log(`  ERROR: ${e}`);
  for (const w of warnings.slice(0, 5)) console.log(`  WARN : ${w}`);
}

console.log(`\nRingkasan: ${files.length} file diperiksa, ${totalErrors} error, ${totalWarnings} warning.`);
process.exit(totalErrors > 0 ? 1 : 0);
