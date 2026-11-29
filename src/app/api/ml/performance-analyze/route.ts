import { NextResponse } from 'next/server';
import { generateOpenAI } from '@/lib/openai-provider';

interface PerformanceRequest {
  target: string;
  type: 'officer' | 'dept';
  stats: {
    totalCases?: number;
    active?: number;
    resolved?: number;
    rating?: number;
    budget?: string;
    dept?: string;
  };
}

type AnalysisItem = { label: string; text: string; color: string };
type AnalysisResult = { title: string; data: AnalysisItem[] };

const VALID_COLORS = new Set([
  'text-green-500', 'text-blue-500', 'text-orange-500',
  'text-red-500', 'text-indigo-500',
]);
const analysisCache = new Map<string, { value: AnalysisResult; expiresAt: number }>();

function fallbackAnalysis(target: string, type: 'officer' | 'dept', stats: PerformanceRequest['stats']): AnalysisResult {
  if (type === 'officer') {
    const rating = Number(stats.rating || 0);
    const resolved = Number(stats.resolved || stats.totalCases || 0);
    return {
      title: `Performance Analysis: ${target}`,
      data: [
        { label: 'Citizen Rating', text: `${rating.toFixed(1)}/5 — ${rating >= 4.5 ? 'strong citizen satisfaction' : 'scope for service improvement'}.`, color: rating >= 4.5 ? 'text-green-500' : 'text-orange-500' },
        { label: 'Cases Handled', text: `${resolved} cases handled; maintain weekly closure monitoring.`, color: 'text-blue-500' },
        { label: 'Operational Area', text: `${stats.dept || 'General administration'} performance is within the current district workload.`, color: 'text-green-500' },
        { label: 'AI Recommendation', text: 'Review ageing cases first and set a weekly SLA checkpoint with the reporting officer.', color: 'text-indigo-500' },
      ],
    };
  }

  const active = Number(stats.active || 0);
  const resolved = Number(stats.resolved || 0);
  const resolutionRate = active + resolved > 0 ? Math.round((resolved / (active + resolved)) * 100) : 0;
  return {
    title: `Performance Analysis: ${target}`,
    data: [
      { label: 'Resolution Rate', text: `${resolutionRate}% of the recorded workload is resolved.`, color: resolutionRate >= 75 ? 'text-green-500' : 'text-orange-500' },
      { label: 'Active Workload', text: `${active} cases remain active and should be reviewed by age and SLA risk.`, color: active > 35 ? 'text-red-500' : 'text-blue-500' },
      { label: 'Budget Context', text: `${stats.budget || 'Budget not supplied'} allocated; link pending cases to utilization milestones.`, color: 'text-green-500' },
      { label: 'AI Recommendation', text: 'Prioritize the oldest high-impact cases and publish a weekly resolution and budget-utilization dashboard.', color: 'text-indigo-500' },
    ],
  };
}

function normalizeAnalysis(value: unknown, fallback: AnalysisResult): AnalysisResult {
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as { title?: unknown; data?: unknown };
  if (typeof raw.title !== 'string' || !Array.isArray(raw.data)) return fallback;
  const data = raw.data.slice(0, 4).map((item, index): AnalysisItem | null => {
    if (!item || typeof item !== 'object') return null;
    const entry = item as Record<string, unknown>;
    if (typeof entry.label !== 'string' || typeof entry.text !== 'string') return null;
    const color = typeof entry.color === 'string' && VALID_COLORS.has(entry.color)
      ? entry.color
      : index === 3 ? 'text-indigo-500' : 'text-blue-500';
    return { label: entry.label, text: entry.text, color };
  }).filter((item): item is AnalysisItem => Boolean(item));
  return data.length === 4 ? { title: raw.title, data } : fallback;
}

export async function POST(req: Request) {
  let requestData: PerformanceRequest | null = null;
  try {
    requestData = await req.json() as PerformanceRequest;
    const { target, type, stats = {} } = requestData;
    if (!target?.trim() || (type !== 'officer' && type !== 'dept')) {
      return NextResponse.json({ error: 'A valid analysis target and type are required' }, { status: 400 });
    }

    const cacheKey = JSON.stringify([target, type, stats]);
    const cached = analysisCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({ ...cached.value, cached: true });
    }

    const fallback = fallbackAnalysis(target, type, stats);
    const prompt = `Analyze this government ${type}'s performance.\nTarget: ${target}\nStatistics: ${JSON.stringify(stats)}\nReturn exactly four concise, evidence-based findings as JSON.`;
    const rawText = await generateOpenAI(prompt, {
      instructions: `You are a precise performance auditor for the Bharat Setu Government Portal. Return only valid JSON in this shape: {"title":"Performance Analysis: name","data":[{"label":"metric","text":"finding grounded only in the supplied statistics","color":"text-green-500"}]}. The data array must contain exactly four items. The fourth must be labelled AI Recommendation. Valid colors: text-green-500, text-blue-500, text-orange-500, text-red-500, text-indigo-500. Do not invent statistics.`,
      maxOutputTokens: 450,
      json: true,
      timeoutMs: 35000,
    });
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const result = normalizeAnalysis(JSON.parse(cleaned), fallback);
    analysisCache.set(cacheKey, { value: result, expiresAt: Date.now() + 5 * 60 * 1000 });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Performance Analysis Error:', error);
    if (requestData?.target && (requestData.type === 'officer' || requestData.type === 'dept')) {
      return NextResponse.json({
        ...fallbackAnalysis(requestData.target, requestData.type, requestData.stats || {}),
        fallbackUsed: true,
      });
    }
    return NextResponse.json({ error: 'Failed to generate performance report' }, { status: 500 });
  }
}
