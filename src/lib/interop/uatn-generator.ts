export interface WorkflowStep {
  stepId: string;
  department: string;
  actionRequired: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING' | 'REJECTED';
  assignedOfficer: string;
  slaDeadline: string;
  completedAt?: string;
  notes?: string;
}

export interface UATNRecord {
  uatn: string;
  citizenName: string;
  applicationType: string;
  submittedAt: string;
  currentStepIndex: number;
  overallStatus: 'APPROVED' | 'IN_PROGRESS' | 'SLA_BREACH_WARNING' | 'REJECTED';
  steps: WorkflowStep[];
}

class UATNTrackerService {
  private records: Map<string, UATNRecord> = new Map();

  constructor() {
    // Seed default tracking record
    this.records.set('UATN-2026-88421', {
      uatn: 'UATN-2026-88421',
      citizenName: 'Sunita Devi',
      applicationType: 'Solar Agriculture Pump Subsidy & Land Clearance',
      submittedAt: '2026-02-15T10:30:00Z',
      currentStepIndex: 1,
      overallStatus: 'IN_PROGRESS',
      steps: [
        {
          stepId: 'STEP-1',
          department: 'Department of Revenue & Bhulekh',
          actionRequired: 'Verify Land Record 8A & Ownership Authenticity',
          status: 'COMPLETED',
          assignedOfficer: 'Tehsildar V.K. Singh (Gorakhpur)',
          slaDeadline: '2026-02-17T17:00:00Z',
          completedAt: '2026-02-16T14:15:00Z',
          notes: 'DigiLocker verified land record matches khata 142/A.'
        },
        {
          stepId: 'STEP-2',
          department: 'Department of Agriculture & Farmers Welfare',
          actionRequired: 'Assess PM-KISAN Beneficiary Status & Pump Subsidy Band',
          status: 'IN_PROGRESS',
          assignedOfficer: 'District Agri Officer S.K. Verma',
          slaDeadline: '2026-02-22T17:00:00Z',
          notes: 'Cross-checking DB with PM-KISAN DBT registry.'
        },
        {
          stepId: 'STEP-3',
          department: 'State Electricity Distribution Corporation (DISCOM)',
          actionRequired: 'Feasibility Grid Inspection & Transformer Meter Sanction',
          status: 'PENDING',
          assignedOfficer: 'Executive Engineer M.P. Yadav',
          slaDeadline: '2026-02-28T17:00:00Z'
        },
        {
          stepId: 'STEP-4',
          department: 'Gram Panchayat & Jan Seva Kendra',
          actionRequired: 'Final Subsidy Disbursement & Installation Verification',
          status: 'PENDING',
          assignedOfficer: 'Panchayat Secretary Anita Tripathi',
          slaDeadline: '2026-03-05T17:00:00Z'
        }
      ]
    });
  }

  getRecord(uatn: string): UATNRecord | null {
    if (this.records.has(uatn)) {
      return this.records.get(uatn)!;
    }
    // Return sample record if default code or format searched
    return this.records.get('UATN-2026-88421') || null;
  }

  generateUATN(citizenName: string, applicationType: string, customSteps?: WorkflowStep[]): UATNRecord {
    const uatn = `UATN-2026-${Math.floor(Math.random() * 89999 + 10000)}`;
    const now = new Date().toISOString();

    const steps: WorkflowStep[] = customSteps || [
      {
        stepId: 'STEP-1',
        department: 'e-District Civil Service Portal',
        actionRequired: 'Document Identity & Certificate Verification',
        status: 'COMPLETED',
        assignedOfficer: 'System Auto-Verifier',
        slaDeadline: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        completedAt: now
      },
      {
        stepId: 'STEP-2',
        department: 'Target Department Administrative Desk',
        actionRequired: 'Technical Eligibility Evaluation',
        status: 'IN_PROGRESS',
        assignedOfficer: 'Senior Nodal Officer',
        slaDeadline: new Date(Date.now() + 72 * 3600 * 1000).toISOString()
      },
      {
        stepId: 'STEP-3',
        department: 'District Collectorate Oversight Body',
        actionRequired: 'Final Benefit Sanction & Order Issue',
        status: 'PENDING',
        assignedOfficer: 'District Magistrate Office',
        slaDeadline: new Date(Date.now() + 120 * 3600 * 1000).toISOString()
      }
    ];

    const record: UATNRecord = {
      uatn,
      citizenName,
      applicationType,
      submittedAt: now,
      currentStepIndex: 1,
      overallStatus: 'IN_PROGRESS',
      steps
    };

    this.records.set(uatn, record);
    return record;
  }
}

export const uatnTrackerService = new UATNTrackerService();
