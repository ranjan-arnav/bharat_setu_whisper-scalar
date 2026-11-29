import { NextRequest, NextResponse } from 'next/server';
import { geminiConfig, getGeminiApiKey } from '@/lib/gemini-config';
import { openAICompatibleFetch } from '@/lib/openai-provider';
import { freeTranslateBatch } from '@/lib/free-translate';

/** Without a vision model we cannot read the photo, so give safe general
 *  leaf-spot guidance and say clearly that it is not a photo diagnosis. */
async function generalGuidance(lang: string) {
  const english = {
    crop_name: 'Your crop',
    disease_name: 'General check-up (photo not analysed — AI key not set)',
    symptoms: ['Look for spots, yellowing, curling or holes on leaves', 'Check the underside of leaves for insects or eggs'],
    organic: ['Spray neem oil (5 ml per litre of water) every 7 days', 'Remove and burn badly affected leaves'],
    chemical: ['Ask your local Krishi Vigyan Kendra before using any pesticide', 'Use only the dose printed on the label'],
    cultural: ['Avoid over-watering; water at the base of the plant', 'Keep space between plants for air flow'],
    prevention: ['Use certified seeds and rotate crops each season', 'Call Kisan Call Centre 1800-180-1551 (free) for expert advice'],
  };
  const flat = [english.crop_name, english.disease_name, ...english.symptoms, ...english.organic, ...english.chemical, ...english.cultural, ...english.prevention];
  const short = String(lang || 'en').split('-')[0].toLowerCase();
  const out = short === 'en' ? flat : await freeTranslateBatch(flat, short, 'en');
  let i = 2;
  const take = (n: number) => out.slice(i, (i += n));
  return {
    crop_name: out[0],
    health_status: 'Diseased',
    disease_name: out[1],
    symptoms: take(2),
    treatment: { organic: take(2), chemical: take(2), cultural: take(2) },
    prevention: take(2),
    urgency: 'Low',
  };
}

export async function POST(request: NextRequest) {
  try {
    const { imageBase64, prompt, lang, location } = await request.json();

    const aiPrompt = `${prompt}
    
Location: ${location}

Analyze the provided image and symptoms, and generate the required diagnosis JSON in ${lang} language.`;

    const languageCode = /^[a-z]{2,3}$/i.test(String(lang)) ? String(lang) : 'en';
    const fallback = async () => NextResponse.json({ result: JSON.stringify(await generalGuidance(languageCode)), source: 'general-guidance' });
    const apiKey = getGeminiApiKey();
    if (!apiKey) return fallback();

    const modelName = geminiConfig.model || 'gemini-2.5-flash';
    const response = await openAICompatibleFetch(`openai:${modelName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: imageBase64,
              }
            },
            {
              text: aiPrompt,
            }
          ]
        }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('AI diagnosis error, using general guidance:', errText.slice(0, 200));
      return fallback();
    }

    const result = await response.json();
    const resultText = result.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    
    return NextResponse.json({ result: resultText });
  } catch (error) {
    console.error('Diagnosis error:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
