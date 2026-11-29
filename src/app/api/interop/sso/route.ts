import { NextResponse } from 'next/server';
import { ssoProviderService } from '@/lib/interop/sso-provider';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { provider, authCode } = body;
    const session = ssoProviderService.authenticateFederatedIdentity(provider || 'MERI_PEHCHAN', authCode || 'AUTH-CODE-DEMO');
    return NextResponse.json({ success: true, session });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
