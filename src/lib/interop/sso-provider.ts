export interface SSOSession {
  sessionId: string;
  provider: 'MERI_PEHCHAN' | 'JAN_PEHCHAN' | 'DIGILOCKER_OAUTH';
  citizenId: string;
  name: string;
  aadhaarHash: string;
  digipin: string;
  authenticatedAt: string;
  jwtToken: string;
  verifiedIdentityAttributes: string[];
}

class SSOProviderService {
  private activeSessions: Map<string, SSOSession> = new Map();

  authenticateFederatedIdentity(provider: SSOSession['provider'], authorizationCode: string): SSOSession {
    const sessionId = `SSO-SESS-${Date.now()}-${Math.floor(Math.random() * 899 + 100)}`;
    const jwtToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.sso.${sessionId}.signature`;

    const session: SSOSession = {
      sessionId,
      provider,
      citizenId: 'CITIZEN-9921',
      name: 'Sunita Devi',
      aadhaarHash: 'b4e2f1***9921',
      digipin: '273-001-K12',
      authenticatedAt: new Date().toISOString(),
      jwtToken,
      verifiedIdentityAttributes: ['Aadhaar_KYC', 'DigiLocker_Verified', 'Mobile_OTP_Auth']
    };

    this.activeSessions.set(sessionId, session);
    return session;
  }

  verifySession(token: string): SSOSession | null {
    const sessions = Array.from(this.activeSessions.values());
    for (const session of sessions) {
      if (session.jwtToken === token || session.sessionId === token) {
        return session;
      }
    }

    // Fallback seed session for demo
    return {
      sessionId: 'SSO-DEMO-SESSION',
      provider: 'MERI_PEHCHAN',
      citizenId: 'CITIZEN-9921',
      name: 'Sunita Devi',
      aadhaarHash: 'b4e2f1***9921',
      digipin: '273-001-K12',
      authenticatedAt: new Date().toISOString(),
      jwtToken: token || 'DEMO-JWT',
      verifiedIdentityAttributes: ['Aadhaar_KYC', 'DigiLocker_Verified']
    };
  }
}

export const ssoProviderService = new SSOProviderService();
