import { toSpeechText } from '@/lib/speech-text';

// Keyless text-to-speech using Google Translate's public TTS endpoint.
// Shared by /api/call/tts, /api/voice and /api/kisan/tts so every voice
// feature works without an Azure or OpenAI key.

export async function synthesizeSpeech(text: string, lang: string): Promise<Buffer | null> {
    // Plain sentences: no markdown, bullets, links or stray full stops that
    // some voices read aloud as "dot".
    const baseLang = lang.split(/[-_]/)[0].toLowerCase();
    const cleanText = toSpeechText(text, baseLang, 1500)
      .replace(/₹\s?/g, baseLang === 'en' ? 'rupees ' : baseLang === 'hi' ? 'रुपये ' : '₹')
      .replace(/[@$%&;"']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return null;

    // Split into sentence chunks to stay under Google TTS length limits (200 chars)
    const chunks = cleanText.split(/(?<=[।.!?])\s+/).filter(c => c.trim().length > 0);
    if (chunks.length === 0) chunks.push(cleanText);

    // Map app language codes → Google TTS language tags
    const langMap: Record<string, string> = {
      'hi': 'hi',       // Hindi
      'en': 'en-IN',    // English (India)
      'mr': 'mr',       // Marathi
      'gu': 'gu',       // Gujarati
      'ta': 'ta',       // Tamil
      'te': 'te',       // Telugu
      'kn': 'kn',       // Kannada
      'ml': 'ml',       // Malayalam
      'pa': 'pa',       // Punjabi
      'bn': 'bn',       // Bengali
      'or': 'or',       // Odia
      'as': 'as',       // Assamese
      'ur': 'ur',       // Urdu
      'ne': 'ne',       // Nepali
      'mai': 'hi',      // Maithili → use Hindi (no Google TTS support)
      'kok': 'kok',     // Konkani
      'mni': 'mni',     // Manipuri
      'doi': 'hi',      // Dogri → use Hindi fallback
      'sat': 'hi',      // Santali → use Hindi fallback
      'brx': 'hi',      // Bodo → use Hindi fallback
      'ks': 'ur',       // Kashmiri → use Urdu (similar script)
      'sd': 'ur',       // Sindhi → use Urdu fallback
    };

    // Normalize: strip region suffix (e.g. 'mr-IN' → 'mr'), lowercase
    const langKey = lang.split(/[-_]/)[0].toLowerCase();
    const ttsLang = langMap[langKey] || 'hi';
    const buffers: Buffer[] = [];

    // Fetch all chunks sequentially to maintain order and avoid rate limits
    for (const chunk of chunks) {
      // If a single sentence is still over 150 chars, chunk it by space
      const subChunks = chunk.length > 150 ? chunk.match(/.{1,150}(\s|$)/g) || [chunk] : [chunk];
      
      for (const subChunk of subChunks) {
        if (!subChunk.trim()) continue;
        const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
          subChunk.trim()
        )}&tl=${ttsLang}&client=tw-ob`;

        const audioRes = await fetch(googleTtsUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://translate.google.com/',
          },
        });

        if (audioRes.ok) {
          buffers.push(Buffer.from(await audioRes.arrayBuffer()));
        }
      }
    }

    if (buffers.length === 0) {
      return null;
    }

    return Buffer.concat(buffers);
}
