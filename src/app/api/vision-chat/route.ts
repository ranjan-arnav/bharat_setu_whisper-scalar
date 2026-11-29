import { NextRequest, NextResponse } from 'next/server';
import { generateOpenAI, hasOpenAIKey, OPENAI_COMPLEX_MODEL } from '@/lib/openai-provider';

export const runtime = 'nodejs';

const VISION_PROMPT = `You are an image analysis assistant for Bharat Setu, an Indian government services platform.
Describe what is visibly present, including relevant people, objects, text, civic issues, or documents.
Do not infer medical diagnoses from appearance. Be factual and concise, in two or three sentences.`;

export async function POST(request: NextRequest) {
  try {
    let base64Image = '';
    let mimeType = 'image/jpeg';
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = await request.json() as { image?: string; mimeType?: string };
      const match = body.image?.match(/^data:([^;]+);base64,(.+)$/);
      base64Image = match?.[2] || body.image || '';
      mimeType = match?.[1] || body.mimeType || mimeType;
    } else {
      const formData = await request.formData();
      const image = formData.get('image');
      if (image instanceof File) {
        base64Image = Buffer.from(await image.arrayBuffer()).toString('base64');
        mimeType = image.type || mimeType;
      }
    }
    if (!base64Image) return NextResponse.json({ error: 'No image provided' }, { status: 400 });
    if (!hasOpenAIKey()) {
      // The photo is still attached to the complaint; only the AI description is skipped.
      return NextResponse.json({ analysis: 'Photo attached to your request.', source: 'no-key' });
    }
    const analysis = await generateOpenAI([{
      role: 'user', content: [
        { type: 'input_text', text: VISION_PROMPT },
        { type: 'input_image', image_url: `data:${mimeType};base64,${base64Image}` },
      ],
    }], { model: OPENAI_COMPLEX_MODEL, maxOutputTokens: 350 });
    return NextResponse.json({ analysis, source: 'openai-vision' });
  } catch (error) {
    console.error('Vision-chat error:', error);
    return NextResponse.json({ analysis: 'Photo attached to your request.', source: 'fallback' });
  }
}
