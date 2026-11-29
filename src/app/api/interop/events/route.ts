import { NextResponse } from 'next/server';
import { interopEventBus } from '@/lib/interop/event-bus';

export async function GET() {
  const events = interopEventBus.getEvents(20);
  return NextResponse.json({ success: true, events });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const event = interopEventBus.publish({
      eventType: body.eventType || 'APPLICATION_STATUS_UPDATED',
      sourceDepartment: body.sourceDepartment || 'Inter-Agency Bus',
      targetDepartments: body.targetDepartments || ['District Administration'],
      payload: body.payload || {},
      dispatchStatus: 'DELIVERED'
    });
    return NextResponse.json({ success: true, event });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
