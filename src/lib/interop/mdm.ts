export interface Citizen360Profile {
  citizenId: string;
  name: string;
  aadhaarHash: string;
  digipin: string;
  mobile: string;
  primaryLanguage: string;
  connectedPortals: string[];
  beneficiarySchemes: Array<{
    schemeName: string;
    department: string;
    status: 'ACTIVE' | 'PENDING' | 'DISBURSED';
    lastBenefitDate?: string;
  }>;
  activeApplications: Array<{
    uatn: string;
    title: string;
    currentDepartment: string;
    status: string;
    submittedAt: string;
  }>;
  verifiedDocuments: Array<{
    docType: string;
    issuer: string;
    verifiedAt: string;
  }>;
  deduplicationScore: number;
}

class MDMService {
  private profiles: Map<string, Citizen360Profile> = new Map();

  constructor() {
    // Seed Ramesh Kumar Verma (aadhaar-8921)
    const rameshProfile: Citizen360Profile = {
      citizenId: 'aadhaar-8921',
      name: 'Ramesh Kumar Verma',
      aadhaarHash: 'XXXX-XXXX-8921',
      digipin: '88-H2K-99L1',
      mobile: '+91 98765 XX210',
      primaryLanguage: 'Hindi',
      connectedPortals: ['DIGILOCKER', 'PM_KISAN', 'JAL_JEEVAN_MISSION', 'CPGRAMS', 'UPPCL_DISCOM'],
      beneficiarySchemes: [
        {
          schemeName: 'PM-KISAN Samman Nidhi',
          department: 'Ministry of Agriculture & Farmers Welfare',
          status: 'ACTIVE',
          lastBenefitDate: '2026-01-15'
        },
        {
          schemeName: 'Jal Jeevan Mission Har Ghar Jal',
          department: 'Department of Drinking Water & Sanitation',
          status: 'ACTIVE',
          lastBenefitDate: '2025-11-20'
        },
        {
          schemeName: 'Ayushman Bharat PM-JAY',
          department: 'National Health Authority',
          status: 'ACTIVE',
          lastBenefitDate: '2025-08-10'
        }
      ],
      activeApplications: [
        {
          uatn: 'UATN-2026-88421',
          title: 'Major water pipeline burst on Ring Road (PHE ➔ Municipal)',
          currentDepartment: 'PHE Department',
          status: 'IN_PROGRESS',
          submittedAt: '2026-03-01'
        },
        {
          uatn: 'UATN-2026-1182',
          title: 'Streetlight repair on Ward 12 Main Road',
          currentDepartment: 'Electricity Board',
          status: 'IN_REVIEW',
          submittedAt: '2026-02-28'
        }
      ],
      verifiedDocuments: [
        { docType: 'Aadhaar Card', issuer: 'UIDAI', verifiedAt: '2025-04-12' },
        { docType: 'Land Holding Khatauni (8A)', issuer: 'Bhulekh UP', verifiedAt: '2025-06-20' },
        { docType: 'Kisan Credit Card Verification', issuer: 'SBI Kheri Branch', verifiedAt: '2025-09-14' }
      ],
      deduplicationScore: 99.4
    };

    this.profiles.set('aadhaar-8921', rameshProfile);
    this.profiles.set('CASE-2026-001', rameshProfile);
    this.profiles.set('CASE-2026-002', rameshProfile);
    this.profiles.set('CASE-2026-003', rameshProfile);
    this.profiles.set('CITIZEN-9921', rameshProfile);
  }

  get360Profile(identifier: string): Citizen360Profile | null {
    if (this.profiles.has(identifier)) {
      return this.profiles.get(identifier)!;
    }
    return this.profiles.get('aadhaar-8921') || null;
  }

  mergeDepartmentRecords(citizenId: string, portal: string, record: any): Citizen360Profile {
    let profile = this.get360Profile(citizenId);
    if (!profile) {
      profile = {
        citizenId,
        name: record.name || 'Citizen User',
        aadhaarHash: record.aadhaarHash || 'XXXX-XXXX-1234',
        digipin: record.digipin || '110-001-A01',
        mobile: record.mobile || '+91 90000 00000',
        primaryLanguage: 'Hindi',
        connectedPortals: [],
        beneficiarySchemes: [],
        activeApplications: [],
        verifiedDocuments: [],
        deduplicationScore: 95.0
      };
      this.profiles.set(citizenId, profile);
    }

    if (!profile.connectedPortals.includes(portal)) {
      profile.connectedPortals.push(portal);
    }
    return profile;
  }
}

export const mdmService = new MDMService();
