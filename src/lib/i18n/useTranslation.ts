'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { useAppStore } from '@/lib/store';
import { translations, resolveLang, type UIStrings } from './translations';
import { englishFor, getI18nVersion, loadPhrasebook, lookupPhrase, subscribeI18n } from './runtime';

/**
 * Returns a `t` function scoped to the current user language.
 * Order: hand-written translation → bundled phrasebook → English.
 */
export function useTranslation() {
  const { userProfile } = useAppStore();
  const lang = resolveLang(userProfile?.language);
  const strings: UIStrings = translations[lang] ?? translations.en;
  const enStrings = translations.en as unknown as Record<string, string>;

  // Re-render once the language's phrasebook has loaded.
  useSyncExternalStore(subscribeI18n, getI18nVersion, getI18nVersion);
  useEffect(() => { void loadPhrasebook(lang); }, [lang]);

  function t(key: keyof UIStrings | (string & {}), fallback?: string): string {
    const english = englishFor(String(key), fallback);
    if (lang === 'en') return english;

    const curated = strings[key as keyof UIStrings] as string | undefined;
    // Some languages inherit English entries; treat those as untranslated.
    if (curated && curated !== enStrings[key as string]) return curated;

    return lookupPhrase(lang, english) ?? curated ?? english;
  }

  /** RTL direction flag (for Urdu / Sindhi / Kashmiri) */
  const isRTL = strings.dir === 'rtl';

  return { t, lang, isRTL };
}
