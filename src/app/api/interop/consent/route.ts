import { NextResponse } from 'next/server';
import { consentEngine } from '@/lib/interop/consent-engine';
import { auditLogger } from '@/lib/interop/audit-logger';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const citizenHash = searchParams.get('citizenHash') || 'b4e2f1***9921';
  const tokens = consentEngine.getTokensForCitizen(citizenHash);
  return NextResponse.json({ success: true, citizenHash, tokens });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { action, citizenHash, sourceDept, targetDept, dataScope, purpose, tokenId } = body;

    if (action === 'REVOKE') {
      const success = consentEngine.revokeConsent(tokenId);
      auditLogger.log({
        sourceSystem: 'CITIZEN_PORTAL',
        targetSystem: sourceDept || 'INTEROP_BUS',
        action: 'CONSENT_VERIFY',
        payloadSummary: `Citizen revoked consent token ${tokenId}`,
        officerRole: 'Citizen Sovereign',
        status: 'SUCCESS',
        latencyMs: 12
      });
      return NextResponse.json({ success, message: 'Consent revoked successfully.' });
    }

    const token = consentEngine.createConsentToken(
      citizenHash || 'b4e2f1***9921',
      sourceDept || 'DIGILOCKER',
      targetDept || 'AGRICULTURE',
      dataScope || ['INCOME_CERTIFICATE'],
      purpose || 'Government scheme verification'
    );

    auditLogger.log({
      sourceSystem: 'CITIZEN_PORTAL',
      targetSystem: targetDept || 'INTEROP_BUS',
      action: 'CONSENT_VERIFY',
      payloadSummary: `Created consent token ${token.tokenId} for ${purpose}`,
      officerRole: 'Citizen Sovereign',
      status: 'SUCCESS',
      latencyMs: 18
    });

    return NextResponse.json({ success: true, token });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
