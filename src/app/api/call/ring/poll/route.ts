import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
import { takeCallEvent } from '@/lib/call-handoff-store';

export async function GET(request: NextRequest) {
  const channel = (request.nextUrl.searchParams.get('channel') || 'local-rn').trim() || 'local-rn';
  const event = await takeCallEvent(channel);

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store, max-age=0',
  };

  if (!event) {
    return NextResponse.json({ pending: false, channel }, { headers });
  }

  return NextResponse.json({
    pending: true,
    channel,
    event,
  }, { headers });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
