import { NextRequest, NextResponse } from 'next/server';

type NewspaperRecord = {
  summary: { headline: string; intro: string; bullets: string[]; labels?: Record<string, string> };
  news: Array<{ id?: string; title?: string; description?: string; tag?: string }>;
  language: string;
  createdAt: number;
};

const globalStore = globalThis as typeof globalThis & { __bharatSetuNewspapers?: Map<string, NewspaperRecord> };
const newspapers = globalStore.__bharatSetuNewspapers || new Map<string, NewspaperRecord>();
globalStore.__bharatSetuNewspapers = newspapers;

function cleanExpired() {
  const cutoff = Date.now() - 30 * 60 * 1000;
  newspapers.forEach((record, id) => { if (record.createdAt < cutoff) newspapers.delete(id); });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const id = String(body.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!id || !body.summary?.headline) return NextResponse.json({ error: 'Invalid newspaper data' }, { status: 400 });
  cleanExpired();
  newspapers.set(id, {
    summary: body.summary,
    news: Array.isArray(body.news) ? body.news.slice(0, 6) : [],
    language: String(body.language || 'en-IN'),
    createdAt: Date.now(),
  });
  return NextResponse.json({ ready: true, id });
}

export async function GET(request: NextRequest) {
  cleanExpired();
  const record = newspapers.get(String(request.nextUrl.searchParams.get('id') || ''));
  return record ? NextResponse.json({ ready: true, newspaper: record }) : NextResponse.json({ ready: false });
}
