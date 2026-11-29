// Keyless translation via Google Translate's public web endpoint (the same
// service family the app already uses for text-to-speech). Used for dynamic
// text (agent replies, nudges, news) when no AI key is set, and as a fast path
// before AI translation. Static UI text is pre-translated and bundled — see
// src/lib/i18n/generated/.

const GOOGLE_LANG: Record<string, string> = {
  kok: 'gom', // Konkani
  mni: 'mni-Mtei', // Manipuri (Meitei script)
  brx: 'hi', // Bodo is not supported; Devanagari Hindi is the closest
  ks: 'ur', // Kashmiri is not supported; Urdu script is the closest
};

const ENDPOINT = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex';

/** Translates many strings in one request. Unreachable service → originals. */
export async function freeTranslateBatch(texts: string[], targetLang: string, sourceLang = 'en'): Promise<string[]> {
  const tl = toGoogleLang(targetLang);
  const sl = sourceLang === 'auto' ? 'auto' : toGoogleLang(sourceLang);
  if (!texts.length || sl === tl) return texts;
  try {
    const body = new URLSearchParams();
    texts.forEach((text) => body.append('q', text));
    const res = await fetch(`${ENDPOINT}&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return texts;
    const data = await res.json();
    if (!Array.isArray(data)) return texts;
    return texts.map((original, i) => {
      const item = data[i];
      const value = Array.isArray(item) ? item[0] : item;
      return typeof value === 'string' && value.trim() ? value : original;
    });
  } catch {
    return texts;
  }
}

export function toGoogleLang(lang: string): string {
  const base = (lang || 'en').split(/[-_]/)[0].toLowerCase();
  return GOOGLE_LANG[base] || base;
}

const cache = new Map<string, string>();

/** Translates text. Returns the original text if the service is unreachable. */
export async function freeTranslate(text: string, targetLang: string, sourceLang = 'auto'): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return text;
  const tl = toGoogleLang(targetLang);
  const sl = sourceLang === 'auto' ? 'auto' : toGoogleLang(sourceLang);
  if (sl === tl) return text;
  const cacheKey = `${sl}|${tl}|${trimmed}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  // Split long text on paragraph boundaries to stay under URL limits.
  const chunks: string[] = [];
  let current = '';
  for (const para of trimmed.split(/(\n+)/)) {
    if ((current + para).length > 1500 && current) { chunks.push(current); current = ''; }
    current += para;
  }
  if (current) chunks.push(current);

  const translated = (await freeTranslateBatch(chunks, targetLang, sourceLang)).join('');
  if (translated.trim() && translated !== trimmed) {
    if (cache.size > 2000) cache.clear();
    cache.set(cacheKey, translated);
    return translated;
  }
  return text;
}
