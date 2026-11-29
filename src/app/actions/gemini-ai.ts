'use server';
import { generateOpenAI, hasOpenAIKey } from '@/lib/openai-provider';
import { freeTranslate } from '@/lib/free-translate';


export async function translateText(text: string, toLang: string) {
  // Keyless translation first (fast, free); AI only if it could not translate.
  const quick = await freeTranslate(text, toLang, 'auto');
  if (quick !== text || !hasOpenAIKey()) return quick;
  const prompt = `Translate the following text to ${toLang}. Output ONLY the translated text, with no extra explanation or quotes.\n\nText: ${text}`;
  
  try {
    return await generateOpenAI(prompt);
  } catch (err) {
    console.error("OpenAI Translation Error:", err);
    return text;
  }
}



export async function generateAudioSummary(text: string, langName: string): Promise<string> {
  const prompt = `You are a helpful assistant. 
Summarize the following document explanation into about 50 words in ${langName}. 
The summary should be concise, clear, and easy to understand when spoken.
Explanation:
${text}`;

  try {
    return await generateOpenAI(prompt);
  } catch (err) {
    console.error('Audio summarization failed:', err);
    const short = text.split(/(?<=[.!?।])\s/).slice(0, 3).join(' ').slice(0, 400);
    return short;
  }
}
