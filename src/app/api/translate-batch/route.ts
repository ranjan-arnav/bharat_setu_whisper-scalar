import { NextRequest, NextResponse } from 'next/server';
import { freeTranslateBatch } from '@/lib/free-translate';

// Translates dynamic UI text (server data, case titles, analytics notes) that
// is not in the bundled phrasebooks. The browser caches results per language.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { texts?: unknown; targetLang?: unknown };
    const target = String(body.targetLang || '').split(/[-_]/)[0].toLowerCase();
    const texts = Array.isArray(body.texts)
      ? body.texts.filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 600).slice(0, 120)
      : [];
    if (!target || target === 'en' || !texts.length) {
      return NextResponse.json({ translations: texts });
    }
    const translations: string[] = [];
    for (let i = 0; i < texts.length; i += 60) {
      translations.push(...await freeTranslateBatch(texts.slice(i, i + 60), target, 'en'));
    }
    return NextResponse.json({ translations });
  } catch {
    return NextResponse.json({ translations: [] });
  }
}
