import { NextResponse } from 'next/server';
import { dataQualityEngine } from '@/lib/interop/data-quality-engine';

export async function GET() {
  const exceptions = dataQualityEngine.getExceptions();
  return NextResponse.json({ success: true, exceptions });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const report = dataQualityEngine.validatePayload(body.systemId || 'LEGACY_PORTAL', body.payload || {});
    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
