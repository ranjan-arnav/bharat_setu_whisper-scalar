// Resolves which AI provider (if any) is configured. Server-side only.
//
// Supported, in this order when AI_PROVIDER is not set:
//   1. OpenAI          OPENAI_API_KEY
//   2. Groq (free)     GROQ_API_KEY          chat + Whisper speech-to-text
//   3. Gemini (free)   GEMINI_API_KEY        chat + images
// Several keys per provider (GROQ_API_KEY_2, GEMINI_API_KEY_1 … _9, or
// comma-separated) are used in round robin to spread free-tier limits.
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

/**
 * Every key configured for a provider: NAME, NAME_1 … NAME_9, and
 * comma-separated values in any of them. Placeholders and duplicates are skipped.
 */
function allEnv(base: string): string[] {
  const names = [base, ...Array.from({ length: 9 }, (_, i) => `${base}_${i + 1}`)];
  const keys: string[] = [];
  for (const name of names) {
    for (const part of env(name).split(',')) {
      const value = part.trim();
      if (value && !value.startsWith('your-') && !keys.includes(value)) keys.push(value);
    }
  }
  return keys;
}

const groqKeys = () => allEnv('GROQ_API_KEY');
const geminiKeys = () => allEnv('GEMINI_API_KEY');

// ── Key pools ─────────────────────────────────────────────────────────────
// Free tiers limit requests per key per minute/day. With several keys, each
// request starts at the next key (round robin), and a key that hits a rate
// limit cools off and goes to the back of the line until its cooldown ends.
type PoolKind = 'groq' | 'gemini';
const pools: Record<PoolKind, { next: number; coolUntil: Map<string, number> }> = {
  groq: { next: 0, coolUntil: new Map() },
  gemini: { next: 0, coolUntil: new Map() },
};

/** The provider's keys in the order to try them for one request. */
export function keysInOrder(kind: PoolKind): string[] {
  const keys = kind === 'groq' ? groqKeys() : geminiKeys();
  if (keys.length <= 1) return keys;
  const pool = pools[kind];
  const start = pool.next % keys.length;
  pool.next = (start + 1) % keys.length;
  const rotated = [...keys.slice(start), ...keys.slice(0, start)];
  const now = Date.now();
  const until = (key: string) => pool.coolUntil.get(key) || 0;
  const ready = rotated.filter((key) => until(key) <= now);
  const cooling = rotated.filter((key) => until(key) > now).sort((a, b) => until(a) - until(b));
  return [...ready, ...cooling];
}

/** Rest a key after a rate limit (or a rejected key) so others are tried first. */
export function coolKey(kind: AiProviderKind, key: string, ms: number): void {
  if (kind !== 'groq' && kind !== 'gemini') return;
  pools[kind].coolUntil.set(key, Date.now() + Math.max(1000, ms));
}

export function getAiProvider(forceKind?: AiProviderKind): AiProvider {
  const forced = forceKind || env('AI_PROVIDER').toLowerCase();
  const openaiKey = firstEnv('OPENAI_API_KEY');
  const groqKey = groqKeys()[0] || '';
  const geminiKey = geminiKeys()[0] || '';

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

/**
 * Every Groq / Gemini key to try for one request, primary provider first:
 * e.g. Groq key 2, Groq key 1, then Gemini key 3, 1, 2 (each pool rotates).
 */
export function getProviderChain(primary: AiProviderKind): AiProvider[] {
  const kinds: PoolKind[] = primary === 'gemini' ? ['gemini', 'groq'] : ['groq', 'gemini'];
  const chain: AiProvider[] = [];
  for (const kind of kinds) {
    const base = getAiProvider(kind);
    if (base.kind !== kind) continue;
    for (const key of keysInOrder(kind)) chain.push({ ...base, key });
  }
  return chain;
}

/** A Gemini key if one is configured (used as a speech-to-text fallback). */
export function getGeminiKey(): string {
  return geminiKeys()[0] || '';
}

/** True when any AI provider is usable. */
export function hasAiKey(): boolean {
  return getAiProvider().kind !== 'none';
}

/** The active provider's key, or '' — drop-in for old `process.env.OPENAI_API_KEY` checks. */
export function aiKey(): string {
  return getAiProvider().key;
}
