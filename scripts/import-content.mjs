#!/usr/bin/env node
/**
 * BelajarYuk CLI Importer for Materials & Flashcards JSON -> Cloudflare D1
 * Usage: node scripts/import-content.mjs [--remote]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const isRemote = process.argv.includes('--remote');
const flag = isRemote ? '--remote' : '--local';
const now = Date.now();
const esc = (val) => (val === null || val === undefined ? 'NULL' : `'${String(val).replace(/'/g, "''")}'`);

const sqlLines = [];

// 1. Materials
const matDir = path.resolve('data/materials');
if (fs.existsSync(matDir)) {
  for (const file of fs.readdirSync(matDir).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(matDir, file), 'utf8'));
    for (const m of data.materials || []) {
      const id = `mat-${m.slug}`;
      sqlLines.push(
        `INSERT INTO materials (id, program_slug, slug, category, sub_topic, order_index, title, summary, estimated_minutes, is_free, key_points_json, content_md, image_svg, image_url, status, created_at, updated_at) VALUES (${esc(id)}, ${esc(data.program_slug || 'cpns-skd-2026')}, ${esc(m.slug)}, ${esc(m.category)}, ${esc(m.sub_topic)}, ${m.order_index || 1}, ${esc(m.title)}, ${esc(m.summary || m.title)}, ${m.estimated_minutes || 8}, ${m.is_free ? 1 : 0}, ${esc(JSON.stringify(m.key_points || []))}, ${esc(m.content_md)}, ${esc(m.image_svg ?? null)}, ${esc(m.image_url ?? null)}, ${esc(m.status || 'published')}, ${now}, ${now}) ON CONFLICT(slug) DO UPDATE SET category=excluded.category, sub_topic=excluded.sub_topic, order_index=excluded.order_index, title=excluded.title, summary=excluded.summary, estimated_minutes=excluded.estimated_minutes, is_free=excluded.is_free, key_points_json=excluded.key_points_json, content_md=excluded.content_md, image_svg=excluded.image_svg, image_url=excluded.image_url, status=excluded.status, updated_at=excluded.updated_at;`
      );
    }
  }
}

// 2. Flashcards
const fcDir = path.resolve('data/flashcards');
if (fs.existsSync(fcDir)) {
  for (const file of fs.readdirSync(fcDir).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(fcDir, file), 'utf8'));
    for (const d of data.decks || []) {
      const deckId = `deck-${d.slug}`;
      sqlLines.push(
        `INSERT INTO flashcard_decks (id, program_slug, slug, category, sub_topic, order_index, title, description, is_free, status, created_at, updated_at) VALUES (${esc(deckId)}, ${esc(data.program_slug || 'cpns-skd-2026')}, ${esc(d.slug)}, ${esc(d.category)}, ${esc(d.sub_topic)}, ${d.order_index || 1}, ${esc(d.title)}, ${esc(d.description || d.title)}, ${d.is_free ? 1 : 0}, ${esc(d.status || 'published')}, ${now}, ${now}) ON CONFLICT(slug) DO UPDATE SET category=excluded.category, sub_topic=excluded.sub_topic, order_index=excluded.order_index, title=excluded.title, description=excluded.description, is_free=excluded.is_free, status=excluded.status, updated_at=excluded.updated_at;`
      );
      for (const c of d.cards || []) {
        const cardId = `${deckId}-c${String(c.number).padStart(3, '0')}`;
        sqlLines.push(
          `INSERT INTO flashcards (id, deck_id, number, difficulty, front, back, hint, image_svg, image_url) VALUES (${esc(cardId)}, ${esc(deckId)}, ${c.number}, ${esc(c.difficulty || 'medium')}, ${esc(c.front)}, ${esc(c.back)}, ${esc(c.hint ?? null)}, ${esc(c.image_svg ?? null)}, ${esc(c.image_url ?? null)}) ON CONFLICT(deck_id, number) DO UPDATE SET difficulty=excluded.difficulty, front=excluded.front, back=excluded.back, hint=excluded.hint, image_svg=excluded.image_svg, image_url=excluded.image_url;`
        );
      }
    }
  }
}

if (sqlLines.length === 0) {
  console.log('Tidak ada file materi atau flashcard JSON yang ditemukan.');
  process.exit(0);
}

const tmpSql = path.resolve('.wrangler-import-content.sql');
fs.writeFileSync(tmpSql, sqlLines.join('\n'), 'utf8');
console.log(`Mengimpor ${sqlLines.length} baris materi & flashcard ke D1 ${flag}...`);
execSync(`npx wrangler d1 execute belajaryuk-db ${flag} --file="${tmpSql}"`, { stdio: 'inherit' });
if (fs.existsSync(tmpSql)) fs.unlinkSync(tmpSql);
console.log('Selesai mengimpor materi dan flashcard.');
