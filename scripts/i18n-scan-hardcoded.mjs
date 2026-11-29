// Reports user-visible English text in .tsx files that is not wrapped in t().
// Run: node scripts/i18n-scan-hardcoded.mjs [--list]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.tsx')) out.push(p);
  }
  return out;
};
const list = process.argv.includes('--list');
const results = [];
for (const file of walk(path.join(root, 'src'))) {
  const src = fs.readFileSync(file, 'utf8');
  const hits = [];
  // JSX text between > and < containing a word of 2+ letters
  for (const m of src.matchAll(/>([^<>{}]*[A-Za-z]{2,}[^<>{}]*)</g)) {
    const text = m[1].trim();
    if (!text || /^[\w.-]+$/.test(text) && !/[A-Z]/.test(text[0])) continue; // icon ligatures like "arrow_back"
    if (/^[a-z_]+$/.test(text)) continue;
    hits.push(text);
  }
  // string attributes shown to users
  for (const m of src.matchAll(/\b(placeholder|title|aria-label|alt)="([^"]*[A-Za-z]{2,}[^"]*)"/g)) hits.push(`${m[1]}=${m[2]}`);
  if (hits.length) results.push({ file: path.relative(root, file), count: hits.length, hits });
}
results.sort((a, b) => b.count - a.count);
let total = 0;
for (const r of results) {
  total += r.count;
  console.log(`${String(r.count).padStart(4)}  ${r.file}`);
  if (list) for (const h of r.hits) console.log(`        ${h.slice(0, 100)}`);
}
console.log(`total: ${total}`);
