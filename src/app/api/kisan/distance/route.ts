import { NextRequest, NextResponse } from 'next/server';
import { geminiConfig, getGeminiApiKey } from '@/lib/gemini-config';
import { openAICompatibleFetch } from '@/lib/openai-provider';
import { getCityDistance } from '@/lib/kisan/city-distances';
import { getCityCoordinates, calculateDistance } from '@/lib/kisan/geolocation';

/** Road distance from bundled tables, or 1.3 × straight-line distance. */
function localDistances(origin: string, cities: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  const from = getCityCoordinates(origin);
  for (const city of cities) {
    const known = getCityDistance(origin, city);
    if (known !== null) { out[city] = known; continue; }
    const to = getCityCoordinates(city);
    if (from && to) out[city] = Math.round(calculateDistance(from, to) * 1.3);
  }
  return out;
}

export async function POST(request: NextRequest) {
  try {
    const { originCity, destinationCities } = await request.json();

    if (!Array.isArray(destinationCities)) {
      return NextResponse.json({ result: '{}' });
    }
    const prompt = `Calculate approximate road distance in kilometers from ${originCity}, India to each of these Indian cities. Return ONLY a JSON object like {"City1": 100, "City2": 200}. Cities: ${destinationCities.join(', ')}`;

    const local = localDistances(String(originCity || ''), Array.isArray(destinationCities) ? destinationCities : []);
    const apiKey = getGeminiApiKey();
    if (!apiKey || Object.keys(local).length === (destinationCities || []).length) {
      return NextResponse.json({ result: JSON.stringify(local), source: 'local' });
    }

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
      return NextResponse.json({ result: JSON.stringify(local), source: 'local' });
    }

    const data = await response.json();
    const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    
    return NextResponse.json({ result: resultText });
  } catch (error) {
    console.error('Distance error:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
