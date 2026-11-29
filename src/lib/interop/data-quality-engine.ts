export interface DataQualityReport {
  recordId: string;
  systemId: string;
  passedValidation: boolean;
  completenessPercentage: number;
  anomaliesDetected: string[];
  dlqStatus: 'NONE' | 'QUEUED_FOR_RETRY' | 'MANUAL_INTERVENTION_REQUIRED';
}

class DataQualityEngine {
  private exceptions: DataQualityReport[] = [];

  constructor() {
    this.exceptions.push({
      recordId: 'REC-99421',
      systemId: 'E_DISTRICT',
      passedValidation: true,
      completenessPercentage: 100,
      anomaliesDetected: [],
      dlqStatus: 'NONE'
    });
  }

  validatePayload(systemId: string, payload: Record<string, any>): DataQualityReport {
    const anomalies: string[] = [];
    if (!payload || Object.keys(payload).length === 0) {
      anomalies.push('Empty payload received');
    }

    const report: DataQualityReport = {
      recordId: `REC-${Date.now()}`,
      systemId,
      passedValidation: anomalies.length === 0,
      completenessPercentage: anomalies.length === 0 ? 100 : 50,
      anomaliesDetected: anomalies,
      dlqStatus: anomalies.length === 0 ? 'NONE' : 'QUEUED_FOR_RETRY'
    };

    this.exceptions.unshift(report);
    return report;
  }

  getExceptions(): DataQualityReport[] {
    return this.exceptions;
  }
}

export const dataQualityEngine = new DataQualityEngine();
