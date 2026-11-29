import { NextResponse } from 'next/server';
import { uatnTrackerService } from '@/lib/interop/uatn-generator';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const uatn = searchParams.get('uatn') || 'UATN-2026-88421';
  const record = uatnTrackerService.getRecord(uatn);

  if (!record) {
    return NextResponse.json({ success: false, error: 'Tracking record not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, record });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { citizenName, applicationType } = body;
    const record = uatnTrackerService.generateUATN(
      citizenName || 'Sunita Devi',
      applicationType || 'Interoperable Multi-Agency Service Request'
    );
    return NextResponse.json({ success: true, record });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
