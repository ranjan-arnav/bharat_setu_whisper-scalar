import { NextResponse } from 'next/server';
import { mdmService } from '@/lib/interop/mdm';
import { auditLogger } from '@/lib/interop/audit-logger';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const citizenId = searchParams.get('citizenId') || 'CITIZEN-9921';
  const profile = mdmService.get360Profile(citizenId);

  auditLogger.log({
    sourceSystem: 'ADMIN_CONSOLE',
    targetSystem: 'MDM_REGISTRY',
    action: 'DATA_FETCH',
    payloadSummary: `Fetched 360 profile for ${citizenId}`,
    officerRole: 'District Magistrate Office',
    status: 'SUCCESS',
    latencyMs: 34
  });

  return NextResponse.json({ success: true, profile });
}
