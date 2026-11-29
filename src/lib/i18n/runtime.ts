'use client';

// Bundled UI translations. public/i18n/<lang>.json is generated ahead of time
// by scripts/i18n-generate.mjs ({ "English text": "translation" }) and served
// by the app itself, so switching language never waits on an external API.
// Hand-written strings in translations.ts always win over generated ones.

import { translations, type LangCode, type UIStrings } from './translations';

type Phrasebook = Map<string, string>;

const books = new Map<string, Phrasebook>();
const loading = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

export const normalizePhrase = (s: string) => s.replace(/\s+/g, ' ').trim();

function notify() {
  version += 1;
  listeners.forEach((fn) => fn());
}

export function subscribeI18n(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getI18nVersion(): number {
  return version;
}

/** Curated (hand-written) English → target pairs from translations.ts. */
function curatedPairs(lang: LangCode): Array<[string, string]> {
  const en = translations.en as unknown as Record<string, string>;
  const target = translations[lang] as unknown as Record<string, string>;
  const pairs: Array<[string, string]> = [];
  if (!target || lang === 'en') return pairs;
  for (const key of Object.keys(en)) {
    const source = en[key];
    const value = target[key];
    if (typeof source === 'string' && typeof value === 'string' && value && value !== source && key !== 'dir') {
      pairs.push([normalizePhrase(source), value]);
    }
  }
  return pairs;
}

export function loadPhrasebook(lang: LangCode): Promise<void> {
  if (lang === 'en' || books.has(lang)) return Promise.resolve();
  const pending = loading.get(lang);
  if (pending) return pending;
  const promise = fetch(`/i18n/${lang}.json`)
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => ({}))
    .then((data: Record<string, string>) => {
      const book: Phrasebook = new Map();
      for (const [en, value] of Object.entries(data || {})) book.set(normalizePhrase(en), value);
      for (const [en, value] of curatedPairs(lang)) book.set(en, value);
      for (const [en, value] of Object.entries(readDynamicCache(lang))) if (!book.has(en)) book.set(en, value);
      books.set(lang, book);
      notify();
    });
  loading.set(lang, promise);
  return promise;
}

// ── Dynamic text (server data) — translated once, cached per language ─────
const DYN_PREFIX = 'bs-i18n-dyn-';
const DYN_LIMIT = 4000;
const requested = new Map<string, Set<string>>();
const queue = new Map<string, Set<string>>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function readDynamicCache(lang: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(DYN_PREFIX + lang) || '{}');
  } catch {
    return {};
  }
}

function writeDynamicCache(lang: string, additions: Record<string, string>) {
  try {
    const merged = { ...readDynamicCache(lang), ...additions };
    const keys = Object.keys(merged);
    const trimmed = keys.length > DYN_LIMIT ? Object.fromEntries(keys.slice(-DYN_LIMIT).map((k) => [k, merged[k]])) : merged;
    localStorage.setItem(DYN_PREFIX + lang, JSON.stringify(trimmed));
  } catch { /* storage full or unavailable */ }
}

/** Should this unknown text be sent for runtime translation? */
export function isTranslatableDynamic(text: string): boolean {
  const t = normalizePhrase(text);
  if (t.length < 3 || t.length > 500) return false;
  const letters = (t.match(/[A-Za-z]/g) || []).length;
  if (letters < 3 || letters < t.replace(/\s/g, '').length * 0.45) return false; // mostly digits / symbols / other script
  if (/^[A-Z0-9_-]+$/.test(t) || /^[a-z0-9]+([-_.][a-z0-9]+)+$/i.test(t)) return false; // codes, ids, slugs
  if (/@|https?:|www\.|\d{1,2}:\d{2}/.test(t)) return false; // emails, links, clock times
  return true;
}

/** Queue unknown English text for translation into `lang`. */
export function requestDynamic(lang: LangCode, text: string) {
  if (lang === 'en' || typeof window === 'undefined') return;
  const key = normalizePhrase(text);
  let seen = requested.get(lang);
  if (!seen) { seen = new Set(); requested.set(lang, seen); }
  if (seen.has(key) || seen.size > DYN_LIMIT) return;
  seen.add(key);
  let q = queue.get(lang);
  if (!q) { q = new Set(); queue.set(lang, q); }
  q.add(key);
  if (!flushTimer) flushTimer = setTimeout(flushDynamic, 350);
}

async function flushDynamic() {
  flushTimer = null;
  for (const [lang, set] of Array.from(queue.entries())) {
    queue.delete(lang);
    const texts = Array.from(set);
    for (let i = 0; i < texts.length; i += 100) {
      const batch = texts.slice(i, i + 100);
      try {
        const res = await fetch('/api/translate-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ texts: batch, targetLang: lang }),
        });
        const data = await res.json() as { translations?: string[] };
        const additions: Record<string, string> = {};
        const book = books.get(lang);
        batch.forEach((src, j) => {
          const out = data.translations?.[j];
          if (out && out !== src) {
            additions[src] = out;
            book?.set(src, out);
          }
        });
        if (Object.keys(additions).length) {
          writeDynamicCache(lang, additions);
          notify();
        }
      } catch { /* offline: leave English */ }
    }
  }
}

/** Translation of an English phrase, or undefined if unknown / not loaded. */
export function lookupPhrase(lang: LangCode, english: string): string | undefined {
  if (lang === 'en') return undefined;
  return books.get(lang)?.get(normalizePhrase(english));
}

/** Translate an English UI string outside React components (falls back to English). */
export function translateUi(lang: string, english: string): string {
  const code = (lang || 'en').split(/[-_]/)[0] as LangCode;
  if (code === 'en') return english;
  return lookupPhrase(code, english) ?? english;
}

export function isPhrasebookLoaded(lang: LangCode): boolean {
  return lang === 'en' || books.has(lang);
}

/** English text for a translation key (used when the key has no curated value). */
export function englishFor(key: string, fallback?: string): string {
  const en = translations.en as unknown as Record<string, string>;
  const value = en[key];
  if (typeof value === 'string' && value) return value;
  return fallback ?? key;
}

export type { UIStrings };
