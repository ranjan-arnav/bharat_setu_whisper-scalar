export interface InteropAuditEntry {
  id: string;
  timestamp: string;
  sourceSystem: string;
  targetSystem: string;
  action: 'DATA_FETCH' | 'RECORD_SYNC' | 'CONSENT_VERIFY' | 'STATUS_QUERY';
  payloadSummary: string;
  officerRole: string;
  status: 'SUCCESS' | 'DENIED' | 'FAILED';
  latencyMs: number;
}

class AuditLogger {
  private logs: InteropAuditEntry[] = [];

  constructor() {
    // Seed historical audit logs
    this.log({
      sourceSystem: 'DIGILOCKER',
      targetSystem: 'BHARAT_SETU_AGRI',
      action: 'DATA_FETCH',
      payloadSummary: 'Fetched Income Certificate & Land Record 8A via Consent Token CONSENT-8842',
      officerRole: 'District Agri Officer',
      status: 'SUCCESS',
      latencyMs: 142
    });
    this.log({
      sourceSystem: 'BHARAT_SETU_CIVIC',
      targetSystem: 'CPGRAMS',
      action: 'RECORD_SYNC',
      payloadSummary: 'Synchronized civic grievance CPG-2026-9912 to Central Portal',
      officerRole: 'Tehsildar Sadar',
      status: 'SUCCESS',
      latencyMs: 210
    });
  }

  log(entry: Omit<InteropAuditEntry, 'id' | 'timestamp'>): InteropAuditEntry {
    const fullEntry: InteropAuditEntry = {
      ...entry,
      id: `AUDIT-${Date.now()}-${Math.floor(Math.random() * 899 + 100)}`,
      timestamp: new Date().toISOString()
    };
    this.logs.unshift(fullEntry);
    if (this.logs.length > 200) this.logs.pop();
    return fullEntry;
  }

  getRecentLogs(limit: number = 20): InteropAuditEntry[] {
    return this.logs.slice(0, limit);
  }
}

export const auditLogger = new AuditLogger();
