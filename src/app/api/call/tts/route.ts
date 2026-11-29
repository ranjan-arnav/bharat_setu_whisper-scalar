import { synthesizeSpeech } from '@/lib/google-tts';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const text = searchParams.get('text') || 'नमस्ते, मैं भारत सेतु से बोल रहा हूँ।';
    const lang = searchParams.get('lang') || 'hi';

    const synthesized = await synthesizeSpeech(text, lang);
    if (!synthesized) {
      return NextResponse.json({ error: 'TTS upstream failed' }, { status: 502 });
    }

    // MP3 frames can be safely concatenated by appending bytes
    const finalBuffer = synthesized;

    return new NextResponse(new Uint8Array(finalBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': finalBuffer.length.toString(),
        // IMPORTANT: AVPlayer requires Accept-Ranges for streaming
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (error) {
    console.error('Call TTS Route error:', error);
    return NextResponse.json({ error: 'Internal TTS error' }, { status: 500 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
