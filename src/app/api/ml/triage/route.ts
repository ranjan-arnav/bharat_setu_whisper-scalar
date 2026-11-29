import { NextResponse } from 'next/server';
import { geminiConfig, getGeminiApiKey } from '@/lib/gemini-config';
import { openAICompatibleFetch } from '@/lib/openai-provider';

interface TriageRequest {
  cases: {
    id: string;
    title: string;
    description: string;
    category: string;
  }[];
}

const RULES: Array<{ priority: 'critical' | 'high' | 'medium' | 'low'; re: RegExp; why: string }> = [
  { priority: 'critical', re: /\b(sos|fire|flood|collapse|electrocut|live wire|accident|death|dead|violence|assault|kidnap|suicide|gas leak|outbreak)\b/i, why: 'Immediate risk to life or public safety.' },
  { priority: 'high', re: /\b(no water|water supply|pipeline|burst|power cut|no electricity|transformer|sewage|overflow|pothole|main road|dengue|malaria|cholera|hospital|ambulance|fraud|scam)\b/i, why: 'Major utility disruption or health / fraud risk.' },
  { priority: 'medium', re: /\b(streetlight|street light|garbage|scheme|ration|pension|certificate|card|kisan|ayushman|delay|pending)\b/i, why: 'Service or scheme issue affecting the citizen.' },
];

function ruleTriage(cases: Array<{ id: string; title?: string; description?: string; category?: string }>) {
  return {
    updates: cases.map((c) => {
      const text = `${c.title || ''} ${c.description || ''} ${c.category || ''}`;
      const hit = RULES.find((r) => r.re.test(text));
      return { id: c.id, priority: hit?.priority || 'low', reasoning: hit?.why || 'Information request or minor issue.' };
    }),
    source: 'rules',
  };
}

export async function POST(req: Request) {
  let fallbackCases: Array<{ id: string; title?: string; description?: string; category?: string }> = [];
  try {
    const body = (await req.json()) as TriageRequest;
    const { cases } = body;
    fallbackCases = Array.isArray(cases) ? (cases as typeof fallbackCases) : [];

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return NextResponse.json(ruleTriage(fallbackCases));
    }

    const prompt = `You are an AI Triage assistant for the Bharat Setu Government Portal.
Analyze the following batch of citizen grievances and determine their priority ('critical', 'high', 'medium', 'low').

Cases to analyze:
${JSON.stringify(cases, null, 2)}

Rules for Priority:
- critical: Immediate threat to life, major public safety hazard, SOS, severe disaster.
- high: Major utility disruption (water, power), large potholes on main roads, disease outbreaks.
- medium: Scheme issues, card issues, minor streetlight outages, general complaints.
- low: Information requests, feedback, minor aesthetic issues.

Output MUST be valid JSON strictly matching the structure:
{
  "updates": [
    {
      "id": "case_id",
      "priority": "critical | high | medium | low",
      "reasoning": "A short 1-sentence explanation"
    }
  ]
}`;

    const modelName = geminiConfig.model || 'gemini-2.5-flash';
    const response = await openAICompatibleFetch(`openai:${modelName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        }
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const result = await response.json();
    const resultText = result.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const resultObj = JSON.parse(resultText);

    return NextResponse.json(resultObj);

  } catch (error: any) {
    console.error('Triage Analysis Error, using rules:', error?.message);
    return NextResponse.json(ruleTriage(fallbackCases));
  }
}
