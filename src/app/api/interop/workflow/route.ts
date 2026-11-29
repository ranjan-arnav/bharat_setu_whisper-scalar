import { NextResponse } from 'next/server';
import { workflowOrchestrator } from '@/lib/interop/workflow-orchestrator';

export async function GET() {
  const rules = workflowOrchestrator.getRules();
  return NextResponse.json({ success: true, rules });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = workflowOrchestrator.evaluateWorkflow(body.payload || {});
    return NextResponse.json({ success: true, evaluation: result });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
