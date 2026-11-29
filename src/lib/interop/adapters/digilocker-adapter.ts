import { BaseAdapter, AdapterSyncResult, BeneficiaryRecord } from './base-adapter';

export interface VerifiedDocument {
  docType: 'AADHAAR' | 'INCOME_CERTIFICATE' | 'CASTE_CERTIFICATE' | 'LAND_RECORD_8A' | 'RATION_CARD';
  issuer: string;
  uri: string;
  issueDate: string;
  extractedFields: Record<string, string>;
}

export class DigiLockerAdapter extends BaseAdapter {
  systemId = 'DIGILOCKER';
  systemName = 'DigiLocker National Document Vault API';
  protocol = 'REST' as const;

  async fetchUserDocuments(consentToken: string): Promise<VerifiedDocument[]> {
    return [
      {
        docType: 'AADHAAR',
        issuer: 'UIDAI',
        uri: 'in.gov.uidai-adhar-8842194',
        issueDate: '2021-04-12',
        extractedFields: {
          name: 'Sunita Devi',
          dob: '1985-08-15',
          gender: 'F',
          address: 'Village Kheri, Tehsil Sadar, District Gorakhpur, UP 273001'
        }
      },
      {
        docType: 'INCOME_CERTIFICATE',
        issuer: 'Department of Revenue, Govt of UP',
        uri: 'in.gov.up.edistrict-inc-2025-99421',
        issueDate: '2025-06-20',
        extractedFields: {
          certificateNo: 'INC/2025/99421',
          annualIncome: '₹ 72,000',
          category: 'EWS / BPL Eligible'
        }
      },
      {
        docType: 'LAND_RECORD_8A',
        issuer: 'Bhulekh UP Registry',
        uri: 'in.gov.up.bhulekh-8a-4421',
        issueDate: '2024-11-05',
        extractedFields: {
          khataNo: '142/A',
          landArea: '1.4 Hectares',
          cropZone: 'Rabi Wheat / Paddy'
        }
      }
    ];
  }

  async syncRecord(citizenId: string, payload: Record<string, any>): Promise<AdapterSyncResult> {
    return {
      success: true,
      systemId: this.systemId,
      externalRefId: `DL-DOC-${Date.now()}`,
      syncedAt: new Date().toISOString(),
      message: 'Verified credentials successfully linked via DigiLocker consent API.'
    };
  }

  async fetchBeneficiaryStatus(identifier: string): Promise<BeneficiaryRecord | null> {
    return {
      citizenId: identifier,
      name: 'Sunita Devi',
      aadhaarHash: 'b4e2f1***9921',
      digipin: '273-001-K12',
      department: 'Ministry of Electronics and IT (MeitY)',
      schemeOrGrievanceId: `DL-VAULT-${identifier}`,
      status: 'APPROVED',
      issuedDocuments: ['Aadhaar_Card.pdf', 'Income_Certificate_2025.pdf', 'UP_Bhulekh_Land_8A.pdf'],
      lastUpdated: new Date().toISOString()
    };
  }
}
