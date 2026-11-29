export interface NDSAPStandardSchema {
  header: {
    standardVersion: string;
    publisher: string;
    schemaType: 'CIVIC_GRIEVANCE' | 'BENEFICIARY_SCHEME' | 'LAND_RECORD' | 'HEALTH_RECORD';
    timestamp: string;
  };
  citizen: {
    aadhaarHash: string;
    name: string;
    digipin: string;
    stateCode: string;
    districtCode: string;
  };
  payload: Record<string, any>;
  dataQuality: {
    isValid: boolean;
    completenessScore: number;
    validationErrors: string[];
  };
}

export class DataStandardsTransformer {
  static transformToNDSAP(rawRecord: any, schemaType: NDSAPStandardSchema['header']['schemaType']): NDSAPStandardSchema {
    const errors: string[] = [];
    if (!rawRecord.name) errors.push('Missing mandatory field: citizen.name');
    if (!rawRecord.digipin) errors.push('Missing mandatory field: citizen.digipin');

    const completeness = Math.max(0, 100 - errors.length * 25);

    return {
      header: {
        standardVersion: 'NDSAP-v2.4-2026',
        publisher: 'Bharat Setu Interoperability Bus',
        schemaType,
        timestamp: new Date().toISOString()
      },
      citizen: {
        aadhaarHash: rawRecord.aadhaarHash || 'HASH-SIMULATED-SHA256',
        name: rawRecord.name || 'Anonymous Citizen',
        digipin: rawRecord.digipin || '110-001-A01',
        stateCode: rawRecord.stateCode || 'IN-UP',
        districtCode: rawRecord.districtCode || 'DL-GORAKHPUR'
      },
      payload: rawRecord.payload || rawRecord,
      dataQuality: {
        isValid: errors.length === 0,
        completenessScore: completeness,
        validationErrors: errors
      }
    };
  }
}
