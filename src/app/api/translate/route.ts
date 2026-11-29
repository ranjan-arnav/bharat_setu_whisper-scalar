import { NextRequest, NextResponse } from 'next/server';
import { generateOpenAI, hasOpenAIKey } from '@/lib/openai-provider';
import { freeTranslate } from '@/lib/free-translate';
import { startRouteTelemetry } from '@/lib/telemetry';

export async function POST(request: NextRequest) {
  const telemetry = startRouteTelemetry(request, 'api.translate.post');
  try {
    const body = await request.json();
    const text = String(body.text || '');
    const sourceLang = String(body.sourceLang || 'en');
    const targetLang = String(body.targetLang || 'hi');
    telemetry.setContext({ sessionId: body.sessionId || '', userId: body.userId || '', sourceLang, targetLang });
    if (!text.trim()) {
      telemetry.complete(400, { reason: 'missing_text' });
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }
    if (sourceLang === targetLang) {
      telemetry.complete(200, { source: 'passthrough' });
      return NextResponse.json({ translated: text, sourceLang, targetLang, source: 'passthrough' });
    }
    // Fast, keyless path first; AI translation only if that fails.
    const quick = await freeTranslate(text, targetLang, sourceLang);
    if (quick !== text || !hasOpenAIKey()) {
      telemetry.complete(200, { source: 'google-free' });
      return NextResponse.json({ translated: quick, sourceLang, targetLang, source: 'google-free' });
    }
    const translated = await generateOpenAI(text, {
      instructions: `Translate from ${sourceLang} to ${targetLang}. Preserve names, numbers, and meaning. Return only the translation.`,
      maxOutputTokens: 1800,
    });
    telemetry.complete(200, { source: 'openai' });
    return NextResponse.json({ translated, sourceLang, targetLang, source: 'openai' });
  } catch (error) {
    telemetry.fail(error, 200);
    console.error('Translation failed:', error);
    return NextResponse.json({ translated: '', source: 'failed' });
  }
}
