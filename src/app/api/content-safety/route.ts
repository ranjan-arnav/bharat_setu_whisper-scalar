import { getAiProvider } from '@/lib/ai-env';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { text } = await request.json();
    if (!text) return NextResponse.json({ safe: true, source: 'no-content' });
    // Moderation uses OpenAI's endpoint, so it only runs with an OpenAI key.
    const provider = getAiProvider();
    if (provider.kind !== 'openai') return NextResponse.json({ safe: true, source: 'bypass' });
    const key = provider.key;
    const response = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'omni-moderation-latest', input: String(text) }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`OpenAI moderation failed (${response.status})`);
    const result = (await response.json()).results?.[0];
    if (!result) throw new Error('OpenAI moderation returned no result');
    const categories = Object.entries(result.categories || {}).map(([category, flagged]) => ({
      category, severity: flagged ? 4 : 0,
    }));
    return NextResponse.json({ safe: !result.flagged, categories, source: 'openai' });
  } catch (error) {
    console.error('Content safety error:', error);
    return NextResponse.json({ safe: true, source: 'error-bypass' });
  }
}
