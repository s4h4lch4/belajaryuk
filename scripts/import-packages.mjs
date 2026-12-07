#!/usr/bin/env node
/**
 * BelajarYuk CLI Importer for Tryout Packages -> Cloudflare D1
 * Usage: node scripts/import-packages.mjs [--remote] [dir=data/packages]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const isRemote = args.includes('--remote');
const targetDir = path.resolve(args.find((a) => !a.startsWith('--')) || 'data/packages');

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

const esc = (val) => {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
};

if (!fs.existsSync(targetDir)) {
  console.error(`Folder tidak ditemukan: ${targetDir}`);
  process.exit(1);
}

const files = fs.readdirSync(targetDir).filter((f) => f.endsWith('.json')).sort();
if (files.length === 0) {
  console.log(`Tidak ada file .json di ${targetDir}.`);
  process.exit(0);
}

const now = Date.now();
const tmpSql = path.resolve('.wrangler-import-packages.sql');

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(path.join(targetDir, file), 'utf8'));
  const pkgId = `pkg-skd-${String(data.package_number).padStart(2, '0')}`;
  const isFree = data.package_number === 1 ? 1 : 0;

  const lines = [
    `INSERT INTO tryout_packages (id, program_slug, package_number, title, category, difficulty_tier, duration_minutes, question_count, is_free, price, status, created_at, updated_at) VALUES (${esc(pkgId)}, 'cpns-skd-2026', ${data.package_number}, ${esc(data.package_title)}, ${esc(data.category || 'SKD')}, ${esc(data.difficulty_tier || 'Fondasi')}, 100, ${data.questions.length}, ${isFree}, 15000, 'published', ${now}, ${now}) ON CONFLICT(package_number) DO UPDATE SET title=excluded.title, difficulty_tier=excluded.difficulty_tier, question_count=excluded.question_count, updated_at=excluded.updated_at;`,
  ];

  for (const q of data.questions) {
    const sub = ALIASES[q.sub_topic] || q.sub_topic;
    const qId = `${pkgId}-q${String(q.number).padStart(3, '0')}`;
    lines.push(
      `INSERT INTO questions (id, package_id, number, category, sub_topic, difficulty, question, image_svg, image_url, options_json, explanation) VALUES (${esc(qId)}, ${esc(pkgId)}, ${q.number}, ${esc(q.category)}, ${esc(sub)}, ${esc(q.difficulty || 'medium')}, ${esc(q.question)}, ${esc(q.image_svg ?? null)}, ${esc(q.image_url ?? null)}, ${esc(JSON.stringify(q.options))}, ${esc(q.explanation)}) ON CONFLICT(package_id, number) DO UPDATE SET category=excluded.category, sub_topic=excluded.sub_topic, difficulty=excluded.difficulty, question=excluded.question, image_svg=excluded.image_svg, image_url=excluded.image_url, options_json=excluded.options_json, explanation=excluded.explanation;`
    );
  }

  fs.writeFileSync(tmpSql, lines.join('\n'), 'utf8');
  const flag = isRemote ? '--remote' : '--local';
  console.log(`Mengimpor ${file} (${data.questions.length} soal) ke D1 ${flag}...`);
  execSync(`npx wrangler d1 execute belajaryuk-db ${flag} --file="${tmpSql}"`, { stdio: 'inherit' });
}

if (fs.existsSync(tmpSql)) fs.unlinkSync(tmpSql);
console.log('Selesai mengimpor semua paket tryout.');
