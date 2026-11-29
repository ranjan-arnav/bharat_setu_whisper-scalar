import { NextRequest, NextResponse } from 'next/server';
import { transcribeOpenAI, hasTranscription } from '@/lib/openai-provider';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!hasTranscription()) {
    // Browsers with built-in speech recognition (Chrome, Edge) never reach
    // this route, so voice input still works without a key.
    return NextResponse.json({
      error: 'Server transcription key not set. Use Chrome or Edge for built-in voice input, or add a free GEMINI_API_KEY or GROQ_API_KEY.',
      keyNotSet: true,
    }, { status: 503 });
  }
  try {
    const formData = await request.formData();
    const audio = formData.get('audio');
    const language = (formData.get('language') || 'en').toString();

    if (!audio || typeof audio === 'string') {
      return NextResponse.json({ error: 'Missing audio file in form field "audio".' }, { status: 400 });
    }

    const file = audio as File;
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = Buffer.from(arrayBuffer);

    if (!audioBuffer.length) {
      return NextResponse.json({ error: 'Uploaded audio file is empty.' }, { status: 400 });
    }

    const text = await transcribeOpenAI(file, file.name || 'audio.wav', `The recording is primarily in ${language}.`);
    
    return NextResponse.json({ 
      text: text.trim(),
      language,
      recognitionStatus: 'Success'
    });

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unexpected STT server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
