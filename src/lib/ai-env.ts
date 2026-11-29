// Resolves which AI provider (if any) is configured. Server-side only.
//
// Supported, in this order when AI_PROVIDER is not set:
//   1. OpenAI          OPENAI_API_KEY
//   2. Groq (free)     GROQ_API_KEY          chat + Whisper speech-to-text
//   3. Gemini (free)   GEMINI_API_KEY        chat + images
// AI_PROVIDER=openai | groq | gemini | chatgpt-bridge forces one.
// With none set the app still runs; AI features use offline fallbacks.

export type AiProviderKind = 'openai' | 'groq' | 'gemini' | 'chatgpt-bridge' | 'none';

export type AiProvider = {
  kind: AiProviderKind;
  key: string;
  /** Base URL of an OpenAI-compatible Chat Completions API (groq / gemini). */
  baseUrl: string;
  model: string;
  visionModel: string;
  transcriptionModel: string;
};

function env(name: string): string {
  return (process.env[name] || '').trim();
}

function firstEnv(...names: string[]): string {
  for (const name of names) {
    const value = env(name);
    if (value && !value.startsWith('your-')) return value;
  }
  return '';
}

export function getAiProvider(forceKind?: AiProviderKind): AiProvider {
  const forced = forceKind || env('AI_PROVIDER').toLowerCase();
  const openaiKey = firstEnv('OPENAI_API_KEY');
  const groqKey = firstEnv('GROQ_API_KEY', 'GROQ_API_KEY_2');
  const geminiKey = firstEnv('GEMINI_API_KEY', 'GEMINI_API_KEY_1', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3');

  const pick = (kind: AiProviderKind): AiProvider | null => {
    if (kind === 'chatgpt-bridge') {
      return { kind, key: env('CHATGPT_BRIDGE_API_KEY') || 'sk-local-demo', baseUrl: '', model: 'chatgpt-web', visionModel: 'chatgpt-web', transcriptionModel: '' };
    }
    if (kind === 'openai' && openaiKey) {
      const model = env('OPENAI_MODEL') || 'gpt-6-luna';
      return {
        kind, key: openaiKey, baseUrl: 'https://api.openai.com/v1', model,
        visionModel: env('OPENAI_COMPLEX_MODEL') || model,
        transcriptionModel: env('OPENAI_TRANSCRIPTION_MODEL') || 'gpt-transcribe',
      };
    }
    if (kind === 'groq' && groqKey) {
      return {
        kind, key: groqKey, baseUrl: 'https://api.groq.com/openai/v1',
        model: env('AI_MODEL') || 'openai/gpt-oss-20b',
        visionModel: env('AI_VISION_MODEL') || 'qwen/qwen3.8-27b',
        transcriptionModel: env('AI_TRANSCRIPTION_MODEL') || 'whisper-large-v3-turbo',
      };
    }
    if (kind === 'gemini' && geminiKey) {
      const model = env('AI_MODEL') || 'gemini-2.5-flash-lite';
      return {
        kind, key: geminiKey, baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model, visionModel: env('AI_VISION_MODEL') || model, transcriptionModel: '',
      };
    }
    return null;
  };

  if (forced && forced !== 'auto') {
    const chosen = pick(forced as AiProviderKind);
    if (chosen) return chosen;
  }
  return pick('openai') || pick('groq') || pick('gemini')
    || { kind: 'none', key: '', baseUrl: '', model: '', visionModel: '', transcriptionModel: '' };
}

/** Other configured free providers to fail over to (rate limits, outages). */
export function getFallbackProviders(primary: AiProviderKind): AiProvider[] {
  return (['groq', 'gemini'] as const)
    .filter((kind) => kind !== primary)
    .map((kind) => getAiProvider(kind))
    .filter((p) => p.kind !== primary && p.kind !== 'none' && (p.kind === 'groq' || p.kind === 'gemini'));
}

/** A Gemini key if one is configured (used as a speech-to-text fallback). */
export function getGeminiKey(): string {
  return firstEnv('GEMINI_API_KEY', 'GEMINI_API_KEY_1', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3');
}

/** True when any AI provider is usable. */
export function hasAiKey(): boolean {
  return getAiProvider().kind !== 'none';
}

/** The active provider's key, or '' — drop-in for old `process.env.OPENAI_API_KEY` checks. */
export function aiKey(): string {
  return getAiProvider().key;
}
