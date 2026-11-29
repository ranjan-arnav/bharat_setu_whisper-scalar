import { NextRequest, NextResponse } from 'next/server';
import { geminiConfig, getGeminiApiKey } from '@/lib/gemini-config';
import { openAICompatibleFetch } from '@/lib/openai-provider';
import { freeTranslateBatch } from '@/lib/free-translate';

type Crop = { crop_name: string; yield: string; water: string; conditions: string; market: string; duration: string; investment: string };

// Agronomy reference table (ICAR season/soil guidance) used when AI is unavailable.
const CROPS: Record<string, Crop> = {
  rice: { crop_name: 'Rice (Paddy)', yield: '20–25 quintal/acre', water: 'High — standing water', conditions: 'Clay or alluvial soil, 20–35°C', market: 'MSP procurement; steady demand', duration: '120–150 days', investment: '₹25,000–30,000/acre' },
  cotton: { crop_name: 'Cotton', yield: '8–12 quintal/acre', water: 'Moderate', conditions: 'Black soil, warm climate', market: 'Good demand from mills; MSP available', duration: '150–180 days', investment: '₹25,000–35,000/acre' },
  soybean: { crop_name: 'Soybean', yield: '8–10 quintal/acre', water: 'Moderate — rain-fed works', conditions: 'Black or loamy, well drained', market: 'Oil mills; MSP available', duration: '90–110 days', investment: '₹15,000–20,000/acre' },
  maize: { crop_name: 'Maize', yield: '20–30 quintal/acre', water: 'Moderate', conditions: 'Loamy or alluvial, well drained', market: 'Feed and starch industry', duration: '90–120 days', investment: '₹15,000–20,000/acre' },
  groundnut: { crop_name: 'Groundnut', yield: '8–12 quintal/acre', water: 'Low to moderate', conditions: 'Sandy or red loam', market: 'Oil mills, export', duration: '100–130 days', investment: '₹18,000–25,000/acre' },
  bajra: { crop_name: 'Pearl Millet (Bajra)', yield: '8–12 quintal/acre', water: 'Low — drought tolerant', conditions: 'Sandy, dry areas', market: 'MSP; millet demand rising', duration: '75–90 days', investment: '₹8,000–12,000/acre' },
  wheat: { crop_name: 'Wheat', yield: '18–22 quintal/acre', water: 'Moderate — 4–6 irrigations', conditions: 'Loamy or alluvial, cool winter', market: 'MSP procurement', duration: '120–140 days', investment: '₹20,000–25,000/acre' },
  mustard: { crop_name: 'Mustard', yield: '6–8 quintal/acre', water: 'Low', conditions: 'Loamy or sandy loam, cool dry', market: 'Oil mills; MSP available', duration: '110–140 days', investment: '₹10,000–15,000/acre' },
  gram: { crop_name: 'Chickpea (Gram)', yield: '6–8 quintal/acre', water: 'Low — residual moisture', conditions: 'Black or clay loam', market: 'Pulses demand; MSP available', duration: '95–110 days', investment: '₹12,000–16,000/acre' },
  moong: { crop_name: 'Green Gram (Moong)', yield: '4–5 quintal/acre', water: 'Low', conditions: 'Loamy or sandy loam, warm', market: 'Pulses; MSP available', duration: '60–70 days', investment: '₹8,000–10,000/acre' },
  watermelon: { crop_name: 'Watermelon', yield: '80–120 quintal/acre', water: 'Moderate — drip ideal', conditions: 'Sandy loam, hot dry', market: 'Summer demand in cities', duration: '80–100 days', investment: '₹30,000–40,000/acre' },
  vegetables: { crop_name: 'Vegetables (Okra, Cucumber)', yield: '40–60 quintal/acre', water: 'Moderate', conditions: 'Loamy, near markets', market: 'Daily cash income', duration: '50–70 days', investment: '₹20,000–30,000/acre' },
};
const BY_SEASON: Record<string, string[]> = {
  kharif: ['rice', 'soybean', 'cotton', 'maize', 'groundnut', 'bajra'],
  rabi: ['wheat', 'gram', 'mustard'],
  zaid: ['moong', 'watermelon', 'vegetables'],
};
const SOIL_FIT: Record<string, string[]> = {
  black: ['cotton', 'soybean', 'gram'], clay: ['rice', 'gram', 'wheat'], sandy: ['bajra', 'groundnut', 'watermelon'],
  loam: ['wheat', 'maize', 'vegetables', 'mustard'], alluvial: ['rice', 'wheat', 'maize'], red: ['groundnut', 'bajra', 'moong'],
  silt: ['wheat', 'rice', 'vegetables'],
};

async function localRecommendations(soil: string, season: string, lang: string): Promise<Crop[]> {
  const seasonKey = Object.keys(BY_SEASON).find((k) => season.toLowerCase().includes(k)) || 'kharif';
  const soilKey = Object.keys(SOIL_FIT).find((k) => soil.toLowerCase().includes(k)) || 'loam';
  const limitedWater = /limited|rain/i.test(season);
  const pool = BY_SEASON[seasonKey];
  const ranked = [...pool].sort((a, b) => {
    const score = (c: string) => (SOIL_FIT[soilKey].includes(c) ? 2 : 0) + (limitedWater && /Low/.test(CROPS[c].water) ? 1 : 0);
    return score(b) - score(a);
  }).slice(0, 3).map((c) => CROPS[c]);
  const short = (lang || 'en').split('-')[0];
  if (short === 'en') return ranked;
  const fields: (keyof Crop)[] = ['crop_name', 'yield', 'water', 'conditions', 'market', 'duration', 'investment'];
  const flat = ranked.flatMap((c) => fields.map((f) => c[f]));
  const translated = await freeTranslateBatch(flat, short, 'en');
  return ranked.map((_, i) => Object.fromEntries(fields.map((f, j) => [f, translated[i * fields.length + j]])) as Crop);
}

export async function POST(request: NextRequest) {
  try {
    const { soil, location, season, lang } = await request.json();

    const prompt = `You are an expert agricultural AI in India. Provide crop recommendations for the following parameters:
- Soil: ${soil}
- Location: ${location}
- Season & Water: ${season}
Language: ${lang}

Return ONLY a JSON array of objects with the following schema:
[
  {
    "crop_name": "string",
    "yield": "string",
    "water": "string",
    "conditions": "string",
    "market": "string",
    "duration": "string",
    "investment": "string"
  }
]`;

    const fallback = async () => NextResponse.json({
      result: JSON.stringify(await localRecommendations(String(soil || ''), String(season || ''), String(lang || 'en'))),
      source: 'local',
    });
    const apiKey = getGeminiApiKey();
    if (!apiKey) return fallback();

    const modelName = geminiConfig.model || 'gemini-2.5-flash';
    const response = await openAICompatibleFetch(`openai:${modelName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('AI recommendation error, using local table:', errText.slice(0, 200));
      return fallback();
    }

    const result = await response.json();
    const resultText = result.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    
    return NextResponse.json({ result: resultText });
  } catch (error) {
    console.error('Recommend error:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
