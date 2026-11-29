import { NextRequest, NextResponse } from 'next/server';
import { generateOpenAI, hasOpenAIKey } from '@/lib/openai-provider';

export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json();
    if (typeof prompt !== 'string' ||
        !prompt.startsWith('Generate 6 realistic agricultural input shops/fertilizer dealers for ') ||
        prompt.length > 4000) {
      return NextResponse.json({ error: 'Invalid prompt' }, { status: 400 });
    }
    // No AI key: empty content makes the client use its built-in sample shops.
    if (!hasOpenAIKey()) return NextResponse.json({ content: '', source: 'no-key' });
    const content = await generateOpenAI(prompt, {
      instructions: 'Generate plausible example shop data. Return only a JSON array. Never claim a shop is verified unless the source data proves it.',
      maxOutputTokens: 2200,
    });
    return NextResponse.json({ content });
  } catch (error) {
    console.error('Input shop generation failed, client will use sample shops:', error);
    return NextResponse.json({ content: '', source: 'fallback' });
  }
}
