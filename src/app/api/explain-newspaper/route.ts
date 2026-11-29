import { NextResponse } from 'next/server';
import { generateOpenAI, hasOpenAIKey } from '@/lib/openai-provider';
import { freeTranslate } from '@/lib/free-translate';

type NewspaperSummary = {
  headline?: string;
  intro?: string;
  bullets?: string[];
};

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', te: 'Telugu', mr: 'Marathi',
  ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi',
  or: 'Odia', as: 'Assamese', ur: 'Urdu', ne: 'Nepali', mai: 'Maithili',
  kok: 'Konkani', mni: 'Manipuri', doi: 'Dogri', sat: 'Santali', brx: 'Bodo',
  ks: 'Kashmiri', sd: 'Sindhi',
};

const narrationCache = new Map<string, string>();

export async function POST(request: Request) {
  try {
    const { summary, lang = 'hi' } = await request.json() as {
      summary?: NewspaperSummary;
      lang?: string;
    };
    if (!summary?.headline) {
      return NextResponse.json({ error: 'Newspaper summary is required' }, { status: 400 });
    }

    const shortLang = String(lang).split('-')[0].toLowerCase();
    const languageName = LANGUAGE_NAMES[shortLang] || LANGUAGE_NAMES.hi;
    const cacheKey = JSON.stringify([shortLang, summary.headline, summary.intro, summary.bullets]);
    const cached = narrationCache.get(cacheKey);
    if (cached) return NextResponse.json({ script: cached, cached: true });

    const source = [
      summary.headline,
      summary.intro,
      ...(Array.isArray(summary.bullets) ? summary.bullets : []),
    ].filter(Boolean).join('\n');

    // The summary is already in the reader's language; without AI, read the
    // headline, intro and first two briefs aloud.
    const plainScript = [summary.headline, summary.intro, ...(summary.bullets || []).slice(0, 2)]
      .filter(Boolean).join('. ').replace(/\s+/g, ' ').slice(0, 600);
    const script = !hasOpenAIKey() ? plainScript : await generateOpenAI(
      `Create a spoken summary of this local newspaper:\n${source}`,
      {
        instructions: `Write exactly 3 short, friendly sentences in ${languageName}, with no more than 55 words total. Summarize only the most important local updates and any action the citizen should take. Do not read or repeat the newspaper verbatim. Do not use markdown, bullets, labels, or introductory text. Output only the words to be spoken.`,
        maxOutputTokens: 180,
      },
    ).catch(() => plainScript);

    if (!script.trim()) {
      return NextResponse.json({ script: await freeTranslate(plainScript || 'No news today.', shortLang, 'auto') });
    }
    narrationCache.set(cacheKey, script.trim());
    return NextResponse.json({ script: script.trim() });
  } catch (error) {
    console.error('Explain newspaper error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not prepare newspaper narration' },
      { status: 502 },
    );
  }
}
