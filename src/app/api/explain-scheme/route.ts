import { NextRequest, NextResponse } from 'next/server';
import { getGeminiApiKey, geminiConfig } from '@/lib/gemini-config';
import { openAICompatibleFetch } from '@/lib/openai-provider';
import { freeTranslate } from '@/lib/free-translate';

/** Spoken summary built from the scheme data, used when AI is unavailable. */
async function templateNarration(schemeName: string, description: string, benefits: string, docs: string[], lang: string) {
  const firstSentence = String(description || '').split(/(?<=[.!?।])\s/)[0] || '';
  const mainBenefit = String(benefits || '').split('|')[0].trim();
  const english = [
    `${schemeName}: ${firstSentence}`.trim(),
    mainBenefit ? `Main benefit: ${mainBenefit}.` : '',
    docs.length ? `Documents needed: ${docs.slice(0, 4).join(', ')}.` : '',
    'Yojana Saathi can help you apply using the button below.',
  ].filter(Boolean).join(' ');
  return lang === 'en' ? english : freeTranslate(english, lang, 'en');
}

const LANGUAGE_NAMES: Record<string, string> = {
  'hi': 'Hindi (हिंदी)', 'en': 'English', 'bn': 'Bengali (বাংলা)', 
  'te': 'Telugu (తెలుగు)', 'mr': 'Marathi (मराठी)', 'ta': 'Tamil (தமிழ்)',
  'gu': 'Gujarati (ગુજરાતી)', 'kn': 'Kannada (ಕನ್ನಡ)', 'ml': 'Malayalam (മലയാളം)', 
  'pa': 'Punjabi (ਪੰਜਾਬੀ)', 'or': 'Odia (ଓଡ଼ିଆ)', 'ur': 'Urdu',
  'as': 'Assamese', 'ne': 'Nepali', 'mai': 'Maithili', 'kok': 'Konkani',
  'mni': 'Manipuri', 'doi': 'Dogri', 'sat': 'Santali', 'brx': 'Bodo',
  'ks': 'Kashmiri', 'sd': 'Sindhi'
};

const narrationCache = new Map<string, string>();

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { schemeName, description, benefits, docsNeeded = [], lang } = body;
    
    const shortLang = (lang || 'hi').split('-')[0];
    const langName = LANGUAGE_NAMES[shortLang] || LANGUAGE_NAMES['hi'];
    const cacheKey = JSON.stringify([shortLang, schemeName, description, benefits, docsNeeded]);
    const cachedScript = narrationCache.get(cacheKey);
    if (cachedScript) return NextResponse.json({ script: cachedScript });

    const fallback = async () => {
      const script = await templateNarration(schemeName, description, benefits, docsNeeded, shortLang);
      narrationCache.set(cacheKey, script);
      return NextResponse.json({ script, source: 'template' });
    };

    const apiKey = getGeminiApiKey();
    if (!apiKey) return fallback();

    const prompt = `You are "Yojana Saathi", a very helpful government scheme assistant for rural Indian citizens.
You are speaking out loud to a citizen to explain a government scheme to them.

Here is the data about the scheme:
- Name: ${schemeName}
- Description: ${description}
- Benefits: ${benefits}
- Required Documents: ${docsNeeded.join(', ')}

Task:
Write a very short, friendly spoken summary of this scheme.
Use exactly 3 short sentences and no more than 55 words total:
1. Say what the scheme does and its main benefit.
2. Say which documents are needed.
3. Say that Yojana Saathi can help them apply using the button below.

Rules:
- You MUST write the final output in the language: ${langName}.
- Do NOT use English unless you are translating a specific scheme name that cannot be translated.
- Do NOT use complex legal jargon. Explain it like you are talking to a friend or elder.
- Keep it brief. Never read the full description or repeat information.
- Output ONLY the text to be spoken. No markdown, no bullet points, no asterisks, no "Yojana Saathi: " prefixes. Just plain spoken words.`;

    const modelName = geminiConfig.model || 'gemini-2.5-flash';
    const response = await openAICompatibleFetch(`openai:${modelName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.5,
        }
      })
    });

    if (!response.ok) return fallback();

    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text?.trim()) return fallback();

    const script = text.trim();
    narrationCache.set(cacheKey, script);

    return NextResponse.json({ script });

  } catch (error: unknown) {
    console.error('Explain Scheme Error:', error);
    return NextResponse.json({ error: 'Internal server error processing scheme explanation' }, { status: 500 });
  }
}
