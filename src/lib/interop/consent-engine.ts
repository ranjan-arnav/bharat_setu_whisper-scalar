export interface CitizenConsentToken {
  tokenId: string;
  citizenAadhaarHash: string;
  sourceDepartment: 'E_DISTRICT' | 'DIGILOCKER' | 'REVENUE';
  targetDepartment: 'AGRICULTURE' | 'SANCTUARY_HEALTH' | 'PANCHAYAT' | 'CPGRAMS';
  dataScope: string[];
  purpose: string;
  grantedAt: string;
  expiresAt: string;
  status: 'GRANTED' | 'REVOKED' | 'EXPIRED';
}

class ConsentEngine {
  private activeTokens: Map<string, CitizenConsentToken> = new Map();

  constructor() {
    // Seed mock consent tokens for demonstration
    this.createConsentToken(
      'b4e2f1***9921',
      'DIGILOCKER',
      'AGRICULTURE',
      ['INCOME_CERTIFICATE', 'LAND_RECORD_8A'],
      'Verification for PM-KISAN Subsidy & Fertilizer Assistance'
    );
  }

  createConsentToken(
    citizenAadhaarHash: string,
    sourceDepartment: CitizenConsentToken['sourceDepartment'],
    targetDepartment: CitizenConsentToken['targetDepartment'],
    dataScope: string[],
    purpose: string,
    durationHours: number = 72
  ): CitizenConsentToken {
    const tokenId = `CONSENT-${Date.now()}-${Math.floor(Math.random() * 899 + 100)}`;
    const grantedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + durationHours * 3600 * 1000).toISOString();

    const token: CitizenConsentToken = {
      tokenId,
      citizenAadhaarHash,
      sourceDepartment,
      targetDepartment,
      dataScope,
      purpose,
      grantedAt,
      expiresAt,
      status: 'GRANTED'
    };

    this.activeTokens.set(tokenId, token);
    return token;
  }

  verifyConsent(tokenId: string, targetDepartment: string): { valid: boolean; token?: CitizenConsentToken; reason?: string } {
    const token = this.activeTokens.get(tokenId);
    if (!token) return { valid: false, reason: 'Consent token not found.' };
    if (token.status !== 'GRANTED') return { valid: false, reason: `Token is ${token.status.toLowerCase()}.` };
    if (new Date(token.expiresAt) < new Date()) {
      token.status = 'EXPIRED';
      return { valid: false, reason: 'Consent token expired.' };
    }
    if (token.targetDepartment !== targetDepartment) {
      return { valid: false, reason: `Token authorized for ${token.targetDepartment}, not ${targetDepartment}.` };
    }

    return { valid: true, token };
  }

  revokeConsent(tokenId: string): boolean {
    const token = this.activeTokens.get(tokenId);
    if (!token) return false;
    token.status = 'REVOKED';
    return true;
  }

  getTokensForCitizen(citizenAadhaarHash: string): CitizenConsentToken[] {
    return Array.from(this.activeTokens.values()).filter(t => t.citizenAadhaarHash === citizenAadhaarHash);
  }

  getAllTokens(): CitizenConsentToken[] {
    return Array.from(this.activeTokens.values());
  }
}

export const consentEngine = new ConsentEngine();
