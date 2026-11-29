// Extracts every translatable UI string: t('key', 'fallback') calls in src/
// and data-i18n attributes in public/screens/*.html.
// Writes scripts/.i18n-catalog.json  { key: englishText }.
// Run: node scripts/i18n-extract.mjs   (then node scripts/i18n-generate.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = {};
const walk = (dir, exts, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
};

const unq = (s) => s.replace(/\\n/g, '\n').replace(/\\(['"`\\])/g, '$1');
const entryRe = /(?:^|[,{])\s*([A-Za-z0-9_]+)\s*:\s*(['"`])((?:\\.|(?!\2).)*)\2/gm;

// English base dictionary from translations.ts (the `en` block)
const trSrc = fs.readFileSync(path.join(root, 'src/lib/i18n/translations.ts'), 'utf8');
const block = (name, next) => trSrc.slice(trSrc.indexOf(`const ${name}: UIStrings = {`), trSrc.indexOf(`const ${next}: UIStrings = {`));
const en = {};
for (const m of block('en', 'bn').matchAll(entryRe)) en[m[1]] = unq(m[3]);
// en spreads hi for some keys; hi values are the source of truth for those
const hi = {};
for (const m of block('hi', 'en').matchAll(entryRe)) hi[m[1]] = unq(m[3]);

const tRe = /\bt\(\s*(['"`])((?:\\.|(?!\1).)+?)\1\s*(?:,\s*(['"`])((?:\\.|(?!\3).)*?)\3)?\s*[,)]/g;
let calls = 0;
const isTextLike = (s) => /[\s.?!:…—]/.test(s) || /^[A-Z]/.test(s);
for (const file of walk(path.join(root, 'src'), ['.ts', '.tsx'])) {
  if (file.includes(`${path.sep}i18n${path.sep}`)) continue;
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(tRe)) {
    calls++;
    const key = unq(m[2]);
    if (key.includes('${')) continue;
    const fallback = m[4] !== undefined ? unq(m[4]) : undefined;
    const english = en[key]
      ?? (fallback && !fallback.includes('${') ? fallback : undefined)
      ?? (isTextLike(key) ? key : undefined);
    if (english && !catalog[key]) catalog[key] = english;
  }
}

// data-i18n attributes in the static citizen screens
for (const file of walk(path.join(root, 'public/screens'), ['.html'])) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) {
    const text = m[2].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    if (!catalog[m[1]] && (en[m[1]] || text)) catalog[m[1]] = en[m[1]] || text;
  }
  for (const m of src.matchAll(/data-i18n-placeholder="([^"]+)"[^>]*placeholder="([^"]*)"/g)) {
    if (!catalog[m[1]]) catalog[m[1]] = en[m[1]] || m[2];
  }
}

for (const [k, v] of Object.entries(en)) if (!catalog[k] && typeof v === 'string') catalog[k] = v;
delete catalog.dir;

// Drop entries whose "English" is actually Devanagari etc. but keep mixed strings
for (const [k, v] of Object.entries(catalog)) {
  if (!/[A-Za-z]/.test(v)) delete catalog[k];
}

fs.writeFileSync(path.join(root, 'scripts/.i18n-catalog.json'), JSON.stringify(catalog, null, 1));
const missingHi = Object.keys(catalog).filter((k) => !(k in hi));
console.log(`t() calls: ${calls}; catalog keys: ${Object.keys(catalog).length}; en dict keys: ${Object.keys(en).length}; keys missing from hi dict: ${missingHi.length}`);
