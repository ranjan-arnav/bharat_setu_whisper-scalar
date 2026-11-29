export interface BeneficiaryRecord {
  citizenId: string;
  name: string;
  aadhaarHash: string;
  digipin: string;
  department: string;
  schemeOrGrievanceId: string;
  status: 'APPROVED' | 'PENDING' | 'UNDER_REVIEW' | 'REJECTED';
  issuedDocuments: string[];
  lastUpdated: string;
}

export interface AdapterSyncResult {
  success: boolean;
  systemId: string;
  externalRefId: string;
  syncedAt: string;
  message: string;
  payload?: Record<string, any>;
}

export interface LegacySystemAdapter {
  systemId: string;
  systemName: string;
  protocol: 'REST' | 'SOAP' | 'GRAPHQL' | 'WEBHOOK';
  healthCheck(): Promise<{ status: 'ONLINE' | 'DEGRADED' | 'OFFLINE'; latencyMs: number }>;
  syncRecord(citizenId: string, payload: Record<string, any>): Promise<AdapterSyncResult>;
  fetchBeneficiaryStatus(identifier: string): Promise<BeneficiaryRecord | null>;
}

export abstract class BaseAdapter implements LegacySystemAdapter {
  abstract systemId: string;
  abstract systemName: string;
  abstract protocol: 'REST' | 'SOAP' | 'GRAPHQL' | 'WEBHOOK';

  async healthCheck(): Promise<{ status: 'ONLINE' | 'DEGRADED' | 'OFFLINE'; latencyMs: number }> {
    const start = Date.now();
    try {
      // Simulate realistic API ping
      await new Promise((res) => setTimeout(res, Math.floor(Math.random() * 80) + 20));
      return { status: 'ONLINE', latencyMs: Date.now() - start };
    } catch {
      return { status: 'OFFLINE', latencyMs: Date.now() - start };
    }
  }

  abstract syncRecord(citizenId: string, payload: Record<string, any>): Promise<AdapterSyncResult>;
  abstract fetchBeneficiaryStatus(identifier: string): Promise<BeneficiaryRecord | null>;
}
