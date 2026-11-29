import 'server-only';
import { coolKey, getAiProvider, getGeminiKey, getProviderChain, keysInOrder, type AiProvider } from '@/lib/ai-env';

// Model names are resolved per provider; these markers mean "use the default".
export const OPENAI_MODEL = '__default__';
export const OPENAI_COMPLEX_MODEL = '__vision__';
const BRIDGE_ENABLED = getAiProvider().kind === 'chatgpt-bridge';
const BRIDGE_BASE_URL = (process.env.CHATGPT_BRIDGE_URL || 'http://127.0.0.1:8765/v1').replace(/\/$/, '');
// Keep one browser conversation for the app's bridge-backed requests. The
// bridge returns this ID after the first completion and accepts it on later
// requests, so every feature can continue the same ChatGPT tab conversation.
let bridgeConversationId: string | null = null;

function bridgeKey(): string {
  return process.env.CHATGPT_BRIDGE_API_KEY?.trim() || 'sk-local-demo';
}

export function hasOpenAIKey(): boolean {
  return getAiProvider().kind !== 'none';
}

function resolveModel(provider: AiProvider, requested?: string): string {
  if (!requested || requested === OPENAI_MODEL) return provider.model;
  if (requested === OPENAI_COMPLEX_MODEL) return provider.visionModel;
  return provider.kind === 'openai' ? requested : provider.model;
}

// Model names on free tiers change often, so pick from the provider's live
// model list (once per server start). AI_MODEL / AI_VISION_MODEL /
// AI_TRANSCRIPTION_MODEL always win when set.
const PREFERRED: Record<'groq' | 'gemini', { chat: RegExp[]; vision: RegExp[]; stt: RegExp[] }> = {
  groq: {
    chat: [/^openai\/gpt-oss-20b$/, /^llama-3\.1-8b-instant$/, /gpt-oss/, /llama/, /qwen/],
    vision: [/llama-4-scout/, /llama-4-maverick/, /qwen/, /vision/],
    stt: [/^whisper-large-v3-turbo$/, /whisper/],
  },
  gemini: {
    chat: [/^gemini-[\d.]+-flash-lite$/, /^gemini-[\d.]+-flash$/],
    vision: [/^gemini-[\d.]+-flash-lite$/, /^gemini-[\d.]+-flash$/],
    stt: [],
  },
};
const resolvedModels = new Map<string, Promise<{ chat: string; vision: string; stt: string }>>();

function resolveModels(provider: AiProvider) {
  const cacheKey = `${provider.kind}:${provider.key.slice(-6)}`;
  let pending = resolvedModels.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const fallback = { chat: provider.model, vision: provider.visionModel, stt: provider.transcriptionModel };
      if (provider.kind !== 'groq' && provider.kind !== 'gemini') return fallback;
      try {
        const res = await fetch(`${provider.baseUrl}/models`, {
          headers: { Authorization: `Bearer ${provider.key}` },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return fallback;
        const data = await res.json() as { data?: Array<{ id?: string; active?: boolean }> };
        const ids = (data.data || []).filter((m) => m.id && m.active !== false).map((m) => String(m.id).replace(/^models\//, ''));
        // Newest stable version first; skip preview / tts / image / audio variants.
        const version = (id: string) => Number(id.match(/(\d+(?:\.\d+)?)/)?.[1] || 0);
        const usable = ids.filter((id) => !/preview|tts|image|audio|live|guard|embedding/.test(id));
        const pick = (patterns: RegExp[], current: string) => {
          // Gemini lists retired models that new keys cannot use, so always prefer the newest.
          if (provider.kind === 'groq' && usable.includes(current)) return current;
          for (const re of patterns) {
            const hits = usable.filter((id) => re.test(id)).sort((a, b) => version(b) - version(a));
            if (hits.length) return provider.kind === 'gemini' ? hits[0] : (hits.find((h) => h === current) || hits[0]);
          }
          return current;
        };
        const prefs = PREFERRED[provider.kind];
        return {
          chat: process.env.AI_MODEL?.trim() || pick(prefs.chat, provider.model),
          vision: process.env.AI_VISION_MODEL?.trim() || pick(prefs.vision, provider.visionModel),
          stt: process.env.AI_TRANSCRIPTION_MODEL?.trim() || (prefs.stt.length ? pick(prefs.stt, provider.transcriptionModel) : provider.transcriptionModel),
        };
      } catch {
        return fallback;
      }
    })();
    resolvedModels.set(cacheKey, pending);
  }
  return pending;
}

/**
 * After a failed call, rest the key: for the provider's Retry-After time on a
 * rate limit (default 60 s), 30 min if the key itself was rejected.
 */
function restKey(provider: AiProvider, response: Response) {
  console.warn(`[AI] ${provider.kind} key …${provider.key.slice(-4)} failed (${response.status}); trying the next key`);
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('retry-after'));
    coolKey(provider.kind, provider.key, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 60_000);
  } else if (response.status === 401 || response.status === 403) {
    coolKey(provider.kind, provider.key, 30 * 60_000);
  }
}

/** Groq / Gemini: OpenAI-compatible Chat Completions. */
async function generateChatCompatible(provider: AiProvider, input: string | InputMessage[], options: {
  instructions?: string; model?: string; maxOutputTokens?: number; json?: boolean; timeoutMs?: number;
}, lastResort = true): Promise<string> {
  const source = typeof input === 'string' ? [{ role: 'user' as const, content: input }] : input;
  let hasImage = false;
  const messages: Array<{ role: string; content: any }> = [];
  if (options.instructions) messages.push({ role: 'system', content: options.instructions });
  for (const message of source) {
    if (!Array.isArray(message.content)) { messages.push({ role: message.role, content: message.content }); continue; }
    const parts = message.content.map((part) => {
      if (part.type === 'input_text') return { type: 'text', text: part.text };
      if (part.type === 'input_image') { hasImage = true; return { type: 'image_url', image_url: { url: part.image_url } }; }
      // PDFs: Gemini accepts them as inline data URLs; other providers get a note.
      if (provider.kind === 'gemini') { hasImage = true; return { type: 'image_url', image_url: { url: part.file_data } }; }
      return { type: 'text', text: `[Attached file ${part.filename} could not be read by this AI provider]` };
    });
    messages.push({ role: message.role, content: parts });
  }
  const models = await resolveModels(provider);
  const model = hasImage || options.model === OPENAI_COMPLEX_MODEL ? models.vision : models.chat;
  const body = JSON.stringify({
    model,
    messages,
    max_tokens: Math.max(options.maxOutputTokens || 1200, /gpt-oss/.test(model) ? 600 : 0),
    temperature: 0.4,
    // Basic, fast answers: reasoning models run at their lowest effort.
    ...(/gpt-oss/.test(model) || provider.kind === 'gemini' ? { reasoning_effort: 'low' } : {}),
    ...(options.json ? { response_format: { type: 'json_object' } } : {}),
  });
  let response: Response | null = null;
  // With more keys to try, a rate-limited key is rested and the next key takes
  // over at once; the last key in the chain waits and retries instead.
  const attempts = lastResort ? 3 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(options.timeoutMs || 45000),
    });
    if (response.ok || (response.status !== 429 && response.status !== 503)) break;
    if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 900));
  }
  if (response && !response.ok) restKey(provider, response);
  if (!response || !response.ok) {
    const raw = await response?.json().catch(() => ({}));
    const failure = Array.isArray(raw) ? raw[0] : raw;
    throw new Error(`${provider.kind} request failed (${response?.status}${failure?.error?.message ? `, ${String(failure.error.message).slice(0, 160)}` : ''})`);
  }
  const result = await response.json();
  // Some open models prepend their reasoning in <think> tags; drop it.
  const text = String(result?.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!text) throw new Error(`${provider.kind} returned no text`);
  return text;
}

export function isChatGPTBridgeEnabled(): boolean {
  return BRIDGE_ENABLED;
}

type InputPart =
  | { type: 'input_text'; text: string }
  | { type: 'input_image'; image_url: string }
  | { type: 'input_file'; file_data: string; filename: string };
type InputMessage = { role: 'user' | 'assistant'; content: string | InputPart[] };

function outputText(data: any): string {
  return (data.output || [])
    .filter((item: any) => item.type === 'message')
    .flatMap((item: any) => item.content || [])
    .filter((part: any) => part.type === 'output_text')
    .map((part: any) => part.text || '')
    .join('\n')
    .trim();
}

export async function generateOpenAI(input: string | InputMessage[], options: {
  instructions?: string;
  model?: string;
  maxOutputTokens?: number;
  json?: boolean;
  timeoutMs?: number;
} = {}): Promise<string> {
  const provider = getAiProvider();
  // Some routes send only instructions; providers need a user turn.
  if ((Array.isArray(input) && input.length === 0) || (typeof input === 'string' && !input.trim())) {
    input = options.instructions || 'Respond.';
    options = { ...options, instructions: undefined };
  }
  if (provider.kind === 'groq' || provider.kind === 'gemini') {
    // Free tiers rate-limit per key: go through every configured key, primary
    // provider first, each pool in round-robin order (see getProviderChain).
    const chain = getProviderChain(provider.kind);
    let firstError: unknown = null;
    let timedOut: AiProvider['kind'] | null = null;
    for (let i = 0; i < chain.length; i += 1) {
      // A timeout means the provider is slow, not the key: skip its other keys.
      if (chain[i].kind === timedOut) continue;
      try {
        return await generateChatCompatible(chain[i], input, options, i === chain.length - 1);
      } catch (error) {
        if (!firstError) firstError = error;
        if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) timedOut = chain[i].kind;
      }
    }
    throw firstError || new Error('AI key not set');
  }
  if (BRIDGE_ENABLED) {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [];
    if (options.instructions) messages.push({ role: 'system', content: options.instructions });
    const source = typeof input === 'string' ? [{ role: 'user' as const, content: input }] : input;
    let instructionAttached = false;
    for (const message of source) {
      let content = Array.isArray(message.content)
        ? message.content.map((part) => part.type === 'input_text'
          ? { type: 'text', text: part.text }
          : part.type === 'input_file'
            ? { type: 'file', file: { file_data: part.file_data, filename: part.filename } }
            : { type: 'image_url', image_url: { url: part.image_url } })
        : message.content;
      // The browser bridge can ignore API-style system roles and forward only
      // visible user turns. Repeat the current app instructions in the first
      // user turn so a reused ChatGPT conversation cannot apply stale rules.
      if (!instructionAttached && options.instructions && message.role === 'user') {
        const directive = `[CURRENT APPLICATION INSTRUCTIONS — FOLLOW THESE FOR THIS REQUEST]\n${options.instructions}\n[END CURRENT APPLICATION INSTRUCTIONS]\n\n`;
        content = Array.isArray(content)
          ? [{ type: 'text', text: directive }, ...content]
          : `${directive}${content}`;
        instructionAttached = true;
      }
      messages.push({ role: message.role, content });
    }
    const response = await fetch(`${BRIDGE_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bridgeKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'chatgpt-web',
        messages,
        ...(bridgeConversationId ? { conversation_id: bridgeConversationId } : {}),
        max_tokens: options.maxOutputTokens || 1200,
        ...(options.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(options.timeoutMs || 180000),
    });
    if (!response.ok) throw new Error(`ChatGPT bridge failed (${response.status})`);
    const result = await response.json();
    if (typeof result?.conversation_id === 'string' && result.conversation_id) {
      bridgeConversationId = result.conversation_id;
    }
    const text = String(result?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('ChatGPT bridge returned no text');
    return text;
  }
  if (provider.kind !== 'openai') throw new Error('AI key not set (OPENAI_API_KEY, GROQ_API_KEY or GEMINI_API_KEY)');
  const key = provider.key;
  const openaiModel = resolveModel(provider, options.model);

  const body = JSON.stringify({
    model: openaiModel,
    ...(openaiModel === 'gpt-6-luna' ? { reasoning: { effort: 'none' } } : {}),
    input,
    ...(options.instructions ? { instructions: options.instructions } : {}),
    ...(options.maxOutputTokens ? { max_output_tokens: options.maxOutputTokens } : {}),
    ...(options.json ? { text: { format: { type: 'json_object' } } } : {}),
    store: false,
  });
  let response: Response;
  for (let attempt = 0; ; attempt += 1) {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(options.timeoutMs || 60000),
    });
    if (response.ok) break;
    const failure = await response.json().catch(() => ({}));
    const code = failure?.error?.code || failure?.error?.type;
    const retryable = (response.status === 429 || response.status === 503) &&
      code !== 'insufficient_quota' && code !== 'billing_hard_limit_reached';
    if (!retryable || attempt >= 2) throw new Error(`OpenAI response failed (${response.status}${code ? `, ${code}` : ''})`);
    const retryAfter = response.headers.get('retry-after');
    const serverDelay = retryAfter && /^\d+(?:\.\d+)?$/.test(retryAfter)
      ? Number(retryAfter) * 1000
      : retryAfter ? Date.parse(retryAfter) - Date.now() : NaN;
    const delay = Number.isFinite(serverDelay) && serverDelay >= 0
      ? serverDelay + Math.random() * 250
      : (attempt + 1) * 800 + Math.random() * 300;
    if (delay > 5000) throw new Error(`OpenAI response failed (${response.status}, retry later)`);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  const result = await response.json();
  const text = outputText(result);
  if (!text) throw new Error(`OpenAI returned no text (${result.status || 'unknown'})`);
  return text;
}

/** Gemini can transcribe audio through generateContent (used when no Whisper is available). */
async function transcribeWithGemini(file: Blob, prompt?: string): Promise<string> {
  const keys = keysInOrder('gemini');
  if (!keys.length) throw new Error('Gemini key not set');
  const bytes = Buffer.from(await file.arrayBuffer()).toString('base64');
  const mime = (file.type || 'audio/webm').split(';')[0];
  let lastStatus = 0;
  for (const key of keys) {
    const base: AiProvider = { kind: 'gemini', key, baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash-lite', visionModel: 'gemini-2.5-flash-lite', transcriptionModel: '' };
    const models = await resolveModels(base);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${models.chat}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [
          { inline_data: { mime_type: mime, data: bytes } },
          { text: `Transcribe this speech exactly, in its original language and script. Output only the transcript.${prompt ? ` ${prompt}` : ''}` },
        ] }],
        generationConfig: { temperature: 0 },
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (response.ok) {
      const data = await response.json();
      return String(data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '').trim();
    }
    lastStatus = response.status;
    restKey(base, response);
    // Only a key problem (rate limit / rejected key) is worth trying the next key for.
    if (![401, 403, 429].includes(response.status)) break;
  }
  throw new Error(`Gemini transcription failed (${lastStatus})`);
}

/** True when any server speech-to-text route is configured. */
export function hasTranscription(): boolean {
  return Boolean(getAiProvider().transcriptionModel || getGeminiKey());
}

export async function transcribeOpenAI(file: Blob, name = 'audio.m4a', prompt?: string): Promise<string> {
  const provider = getAiProvider();
  let whisperError: unknown = null;
  if (provider.transcriptionModel && provider.key) {
    // Groq: every Whisper key in round-robin order; OpenAI: its one key.
    const keys = provider.kind === 'groq' ? keysInOrder('groq') : [provider.key];
    for (const key of keys) {
      const current = { ...provider, key };
      try {
        const form = new FormData();
        form.append('model', (await resolveModels(current)).stt || provider.transcriptionModel);
        form.append('file', file, name);
        if (prompt) form.append('prompt', prompt.slice(0, 800));
        const response = await fetch(`${provider.baseUrl}/audio/transcriptions`, {
          method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form,
          signal: AbortSignal.timeout(60000),
        });
        if (!response.ok) {
          restKey(current, response);
          const failure = await response.json().catch(() => ({}));
          const code = failure?.error?.code || failure?.error?.type || 'unknown';
          whisperError = new Error(`${provider.kind} transcription failed (${response.status}, ${code})`);
          if (![401, 403, 429].includes(response.status)) break;
          continue;
        }
        const result = await response.json();
        return String(result.text || '').trim();
      } catch (error) {
        whisperError = error;
        break;
      }
    }
  }
  if (getGeminiKey()) return transcribeWithGemini(file, prompt);
  throw whisperError || new Error('Speech-to-text key not set (GROQ_API_KEY, GEMINI_API_KEY or OPENAI_API_KEY)');
}

// Converts the older Gemini request shape used by feature routes to OpenAI Responses.
// The returned Response preserves their existing candidates[0].content.parts[0].text contract.
export async function openAICompatibleFetch(_url: string, init?: RequestInit): Promise<Response> {
  try {
    const body = JSON.parse(String(init?.body || '{}'));
    const input: InputMessage[] = [];
    for (const content of body.contents || []) {
      const parts: InputPart[] = [];
      for (const part of content.parts || []) {
        if (part.text) parts.push({ type: 'input_text', text: String(part.text) });
        if (part.inlineData?.data) {
          const mime = String(part.inlineData.mimeType || 'image/jpeg');
          if (mime.startsWith('audio/')) {
            const extension = mime.includes('wav') ? 'wav' : mime.includes('webm') ? 'webm' : 'm4a';
            const bytes = Buffer.from(part.inlineData.data, 'base64');
            const transcript = await transcribeOpenAI(new Blob([bytes], { type: mime }), `speech.${extension}`);
            parts.push({ type: 'input_text', text: `Audio transcript: ${transcript}` });
          } else if (mime === 'application/pdf') {
            parts.push({
              type: 'input_file',
              file_data: `data:${mime};base64,${part.inlineData.data}`,
              filename: String(part.inlineData.filename || 'document.pdf'),
            });
          } else {
            parts.push({ type: 'input_image', image_url: `data:${mime};base64,${part.inlineData.data}` });
          }
        }
      }
      input.push({ role: content.role === 'model' ? 'assistant' : 'user', content: parts });
    }
    const promptText = input.flatMap(message =>
      Array.isArray(message.content)
        ? message.content.filter((part): part is { type: 'input_text'; text: string } => part.type === 'input_text').map(part => part.text)
        : [message.content]
    ).join('\n');
    const wantsArray = /json array|array of objects/i.test(promptText);
    const hasImage = input.some(message => Array.isArray(message.content) &&
      message.content.some(part => part.type === 'input_image' || part.type === 'input_file'));
    let result = await generateOpenAI(input, {
      instructions: body.systemInstruction || body.config?.systemInstruction,
      model: hasImage ? OPENAI_COMPLEX_MODEL : OPENAI_MODEL,
      json: body.generationConfig?.responseMimeType === 'application/json' && !wantsArray,
      maxOutputTokens: body.generationConfig?.maxOutputTokens,
    });
    if (wantsArray) {
      const jsonText = result.match(/\[[\s\S]*\]/)?.[0] || result;
      const parsed = JSON.parse(jsonText);
      const array = Array.isArray(parsed)
        ? parsed
        : Object.values(parsed).find(value => Array.isArray(value));
      if (!Array.isArray(array)) throw new Error('OpenAI did not return a JSON array');
      result = JSON.stringify(array);
    }
    return Response.json({ candidates: [{ content: { parts: [{ text: result }] } }] });
  } catch (error) {
    return Response.json({ error: { message: error instanceof Error ? error.message : 'OpenAI request failed' } }, { status: 502 });
  }
}

export async function openAIChatCompatibleFetch(_url: string, init?: RequestInit): Promise<Response> {
  try {
    const body = JSON.parse(String(init?.body || '{}'));
    const instructions = (body.messages || [])
      .filter((message: any) => message.role === 'system')
      .map((message: any) => String(message.content))
      .join('\n');
    const input = (body.messages || [])
      .filter((message: any) => message.role !== 'system')
      .map((message: any) => ({
        role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
        content: String(message.content),
      }));
    const content = await generateOpenAI(input, {
      instructions,
      maxOutputTokens: body.max_tokens || 500,
      json: body.response_format?.type === 'json_object',
    });
    return Response.json({ choices: [{ message: { content } }] });
  } catch (error) {
    return Response.json({ error: { message: error instanceof Error ? error.message : 'OpenAI request failed' } }, { status: 502 });
  }
}
