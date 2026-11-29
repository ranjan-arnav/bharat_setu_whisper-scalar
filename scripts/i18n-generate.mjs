// Builds the bundled UI translations: public/i18n/<lang>.json, each a map of
// { "English text": "translated text" }. The app loads only the user's language
// from its own server, so no translation API is called at runtime for UI text.
//
//   node scripts/i18n-generate.mjs            translate new phrases only
//   node scripts/i18n-generate.mjs --langs ta,te
//   node scripts/i18n-generate.mjs --dry      list phrases, no network
//
// Re-run after adding UI text. Existing translations are kept.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'i18n');
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const langArg = args[args.indexOf('--langs') + 1];

export const LANGS = ['hi', 'bn', 'te', 'mr', 'ta', 'gu', 'kn', 'ml', 'pa', 'or', 'as', 'ur', 'ne',
  'mai', 'kok', 'mni', 'doi', 'sat', 'brx', 'ks', 'sd'];
const GOOGLE_LANG = { kok: 'gom', mni: 'mni-Mtei', brx: 'hi', ks: 'ur' };
const langs = langArg && !langArg.startsWith('--') ? langArg.split(',') : LANGS;

// ── 1. Collect English phrases ─────────────────────────────────────────────
const walk = (dir, exts, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['api', 'i18n', 'interop'].includes(e.name) && p.includes(`${path.sep}src${path.sep}`)) {
        if (e.name !== 'interop' || p.includes(`${path.sep}app${path.sep}api`)) continue;
      }
      walk(p, exts, out);
    } else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
};

const decode = (s) => s
  .replace(/\\n/g, ' ').replace(/\\t/g, ' ').replace(/\\(['"`\\])/g, '$1')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&middot;/g, '·').replace(/&rarr;/g, '→')
  .replace(/\s+/g, ' ').trim();

const CLASSY = /^[!a-z0-9:[\]/.%#()_,'"=>&*+-]+$/;
function isPhrase(raw) {
  const s = decode(raw);
  if (s.length < 2 || s.length > 400) return null;
  if (!/[A-Za-z]{2,}/.test(s)) return null;
  if (/\$\{|\{\{|=>|\bfunction\b|\breturn\b|;\s*$/.test(s)) return null;
  if (/^[,:=]|\s\?$|===|!==|\?\.|<\/?[a-z]|\brgba?\(|\bpx\b|\b\w+\.\w+\(|[a-z]\.[a-z]+\?|\b(role|content|status):\s/.test(s)) return null;
  if (/[;{}]|\b(const|let|useState|useRef|await|typeof)\b|\|\||&&|^[&?]|=$|^[(')\]]|[('[]$|^\$|^\.|\.(ts|tsx|js|json|html|png|svg|jpg)$/.test(s)) return null;
  if (/^(https?:|\/|\.\/|@\/|#|data:|mailto:|tel:)/.test(s) || s.includes('://')) return null;
  if (/^[a-z0-9_]+$/.test(s)) return null; // identifiers, icon ligatures
  if (/^[A-Z]{1,3}$/.test(s)) return null; // initials and short codes (NM, SOS)
  if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(s)) return null; // camelCase keys
  if (/^[A-Z0-9_]+$/.test(s) && s.includes('_')) return null; // CONSTANTS
  if (/^[a-z0-9]+([-_.][a-z0-9]+)+$/i.test(s) && !/\s/.test(s)) return null; // slugs, file names
  const tokens = s.split(' ');
  const bare = tokens.map((t) => t.replace(/\[[^\]]*\]/g, '[x]'));
  if (bare.every((t) => CLASSY.test(t)) && bare.some((t) => /[-:[]/.test(t))) return null; // class lists
  if (/^You are /.test(s) || /cubic-bezier|\d(s|ms) (ease|linear)/.test(s)) return null; // prompts, css
  if (/^(application|image|audio|video|text)\//.test(s)) return null;
  if (/^(GET|POST|PUT|DELETE|PATCH)$/.test(s)) return null;
  if (/^[A-Za-z]+\([^)]*\)$/.test(s)) return null; // css funcs
  if (/^\d/.test(s) && !/[A-Za-z]{3,}/.test(s)) return null;
  return s;
}

const STATUS_WORDS = new Set(['active', 'pending', 'done', 'completed', 'resolved', 'rejected', 'approved', 'submitted',
  'escalated', 'closed', 'open', 'new', 'high', 'medium', 'low', 'critical', 'urgent', 'normal', 'verified', 'unverified',
  'processing', 'failed', 'success', 'cancelled', 'scheduled', 'assigned', 'unassigned', 'today', 'yesterday', 'tomorrow',
  'now', 'ago', 'days', 'day', 'hours', 'hrs', 'mins', 'min', 'weeks', 'months', 'year', 'years', 'rising', 'stable',
  'falling', 'up', 'down', 'healthy', 'diseased', 'online', 'offline', 'live', 'paused', 'stopped', 'started', 'yes', 'no',
  'safe', 'unsafe', 'match', 'matched', 'eligible', 'ineligible', 'unclaimed', 'claimed', 'water', 'electricity', 'road',
  'roads', 'sanitation', 'health', 'education', 'police', 'legal', 'finance', 'schemes', 'scheme', 'civic', 'general',
  'grievance', 'emergency', 'agriculture', 'housing', 'transport', 'other', 'citizen', 'officer', 'admin', 'ward', 'zone']);
const phrases = new Set();
const add = (raw) => { const p = isPhrase(raw); if (p) phrases.add(p); };

const srcFiles = walk(path.join(root, 'src'), ['.tsx', '.ts']);
for (const file of srcFiles) {
  const src = fs.readFileSync(file, 'utf8')
    // drop comments and console/logging lines
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/console\.(log|warn|error|info|debug)\([^;]*\);?/g, '');
  if (file.endsWith('.tsx')) {
    for (const m of src.matchAll(/>([^<>{}]+)</g)) add(m[1]);
    // JSX text next to {expressions}: "{n} pts from", "d left", "pending"
    for (const m of src.matchAll(/(?<=[>}])([^<>{}=;()]+)(?=[<{])/g)) {
      const seg = decode(m[1]);
      if (/^[A-Za-z][A-Za-z' :?!.,-]{1,60}$/.test(seg) && !/^(else|return|const|let|if|case|default|true|false|null|undefined|key|className|style)$/.test(seg.trim())) {
        if (/^[a-z]+$/.test(seg) && seg.length >= 3) phrases.add(seg); else add(seg);
      }
    }
  }
  for (const m of src.matchAll(/'((?:\\.|[^'\\\n])*)'/g)) {
    add(m[1]);
    // Status words shown from data ('active', 'pending', 'done'). Only
    // displayed text is ever translated, so code values are unaffected.
    if (/^[a-z]{3,14}$/.test(m[1]) && STATUS_WORDS.has(m[1])) phrases.add(m[1]);
  }
  for (const m of src.matchAll(/"((?:\\.|[^"\\\n])*)"/g)) add(m[1]);
  for (const m of src.matchAll(/`((?:\\.|[^`\\$])*)`/g)) add(m[1]);
  // template literal static parts around ${...}
  for (const m of src.matchAll(/`([^`]*\$\{[^`]*)`/g)) {
    for (const part of m[1].split(/\$\{[^}]*\}/)) add(part);
  }
}
for (const file of walk(path.join(root, 'public', 'screens'), ['.html'])) {
  const src = fs.readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  for (const m of src.matchAll(/>([^<>]+)</g)) add(m[1]);
  for (const m of src.matchAll(/\b(?:placeholder|title|aria-label|alt)="([^"]+)"/g)) add(m[1]);
}
// Every t('key', 'English') string and dictionary value is a deliberate UI
// string: include them as-is (placeholders like {target} survive translation).
execFileSync(process.execPath, [path.join(root, 'scripts', 'i18n-extract.mjs')], { stdio: 'ignore' });
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'scripts', '.i18n-catalog.json'), 'utf8'));
for (const value of Object.values(catalog)) {
  const s = String(value).trim();
  if (s.length >= 2 && s.length <= 600 && /[A-Za-z]{2,}/.test(s) && !/^[A-Z]{1,3}$/.test(s)) phrases.add(s.replace(/[ \t]+/g, ' '));
}

// Strip phrases whose words are mostly non-Latin already (mixed labels are fine)
const list = [...phrases].filter((p) => (p.match(/[A-Za-z]/g) || []).length >= p.replace(/\s/g, '').length * 0.4).sort();
console.log(`phrases: ${list.length}`);
if (dry) {
  fs.writeFileSync(path.join(root, 'scripts', '.i18n-phrases.txt'), list.join('\n'));
  process.exit(0);
}

// ── 2. Translate missing phrases per language ─────────────────────────────
const NL = String.fromCharCode(10);
const ENDPOINT = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function translateBatch(texts, tl) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const body = new URLSearchParams();
      texts.forEach((t) => body.append('q', t));
      const res = await fetch(`${ENDPOINT}&sl=en&tl=${encodeURIComponent(tl)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' },
        body,
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length === texts.length) {
          return data.map((item) => (Array.isArray(item) ? item[0] : item));
        }
      }
    } catch { /* retry */ }
    await sleep(1500 * (attempt + 1));
  }
  return null;
}

fs.mkdirSync(outDir, { recursive: true });
for (const lang of langs) {
  const file = path.join(outDir, `${lang}.json`);
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = list.filter((p) => !(p in existing));
  const tl = GOOGLE_LANG[lang] || lang;
  // Translate line by line so multi-line messages keep their layout.
  const units = [...new Set(todo.flatMap((p) => p.split(NL).map((l) => l.trim()).filter((l) => /[A-Za-z]/.test(l))))];
  const unitOut = new Map();
  for (let i = 0; i < units.length;) {
    const batch = [];
    let size = 0;
    while (i < units.length && batch.length < 80 && size + units[i].length < 6000) { size += units[i].length; batch.push(units[i++]); }
    const out = await translateBatch(batch, tl);
    if (!out) { console.warn(`  ${lang}: batch failed, will retry on next run`); continue; }
    batch.forEach((u, j) => { if (typeof out[j] === 'string' && out[j].trim()) unitOut.set(u, out[j]); });
    await sleep(250);
  }
  let done = 0;
  for (const p of todo) {
    const lines = p.split(NL);
    if (lines.every((l) => !/[A-Za-z]/.test(l.trim()) || unitOut.has(l.trim()))) {
      existing[p] = lines.map((l) => {
        const t = l.trim();
        return unitOut.has(t) ? l.replace(t, unitOut.get(t)) : l;
      }).join(NL);
      done++;
    }
  }
  // Restore {placeholders} that the translator localised, by position.
  for (const [src, out] of Object.entries(existing)) {
    const ph = src.match(/\{[A-Za-z_]+\}/g);
    if (!ph || typeof out !== 'string') continue;
    let i = 0;
    existing[src] = out.replace(/\{[^{}]{1,40}\}/g, (m) => (i < ph.length ? ph[i++] : m));
    if (i < ph.length) existing[src] = `${existing[src]} ${ph.slice(i).join(' ')}`.trim();
  }
  // keep only phrases still used, sorted for stable diffs
  const pruned = Object.fromEntries(list.filter((p) => p in existing).map((p) => [p, existing[p]]));
  fs.writeFileSync(file, JSON.stringify(pruned));
  console.log(`${lang}: ${Object.keys(pruned).length}/${list.length} (${done} new)`);
}
