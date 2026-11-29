'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import CaseDetails from '@/components/GovCaseDetails';
import { speak } from '@/lib/speak';
import { announceReply, announceReplyDone, describeFilter, localize, matchesFilter, onCaseCommand, spokenAge, takeCaseCommand, type GovCommand } from '@/lib/gov-voice';

type GovStatus = 'pending' | 'in_progress' | 'resolved' | 'escalated';
type GovPriority = 'critical' | 'high' | 'medium' | 'low';

export type BackendCase = {
  id: string;
  userId: string;
  title?: string;
  description?: string;
  category?: string;
  status?: string;
  createdAt?: number;
  updatedAt?: number;
  metadata?: {
    citizenName?: string;
    ward?: string;
    department?: string;
    inquiryMessage?: string;
    [key: string]: unknown;
  };
};

export type GovCaseCard = {
  id: string;
  title: string;
  citizen: string;
  ward: string;
  priority: GovPriority;
  status: GovStatus;
  age: string;
  category: string;
  dept: string;
  slaHours: number;
  source: BackendCase;
};

const PRIORITY_META = {
  critical: { color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/20', label: 'CRITICAL' },
  high: { color: 'text-orange-500', bg: 'bg-orange-500/10', border: 'border-orange-500/20', label: 'HIGH' },
  medium: { color: 'text-amber-500', bg: 'bg-amber-500/10', border: 'border-amber-500/20', label: 'MEDIUM' },
  low: { color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20', label: 'LOW' },
};

const STATUS_META: Record<GovStatus, { label: string; color: string; bg: string }> = {
  pending: { label: 'Pending', color: 'text-amber-500', bg: 'bg-amber-500/10' },
  in_progress: { label: 'In Progress', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  resolved: { label: 'Resolved', color: 'text-green-500', bg: 'bg-green-500/10' },
  escalated: { label: 'Escalated', color: 'text-red-500', bg: 'bg-red-500/10' },
};

// ── Hardcoded 360° MDM Profiles for Demo Cases ──
const CASE_MDM_PROFILES: Record<string, any> = {
  'CASE-2026-001': {
    name: 'Ramesh Kumar Verma',
    aadhaarMasked: 'XXXX-XXXX-8921',
    digipin: '88-H2K-99L1',
    mobile: '+91 98765 XX210',
    caseId: 'CASE-2026-001',
    grievanceTitle: 'Non-functional streetlights in Ward 12 main road',
    department: 'Electricity Board & Panchayat',
    deduplicationScore: 99.4,
    connectedPortals: ['DIGILOCKER', 'UPPCL_DISCOM', 'CPGRAMS', 'E_DISTRICT'],
    beneficiarySchemes: [
      { schemeName: 'PM Surya Ghar Muft Bijli Yojana', status: 'ACTIVE', department: 'Ministry of Power' },
      { schemeName: 'PM-KISAN Samman Nidhi', status: 'ACTIVE', department: 'Agriculture & Farmers Welfare' },
      { schemeName: 'Ayushman Bharat PM-JAY', status: 'ACTIVE', department: 'National Health Authority' }
    ],
    crossDeptWorkflow: {
      uatn: 'UATN-2026-1182',
      stage: 'Grid Transformer Check ➔ UPPCL Phase Rectification',
      slaRemaining: '18 hours'
    }
  },
  'CASE-2026-002': {
    name: 'Ramesh Kumar Verma',
    aadhaarMasked: 'XXXX-XXXX-8921',
    digipin: '88-H2K-99L1',
    mobile: '+91 98765 XX210',
    caseId: 'CASE-2026-002',
    grievanceTitle: 'Major water pipeline burst on Ring Road',
    department: 'PHE Department & Jal Sansthan',
    deduplicationScore: 98.9,
    connectedPortals: ['DIGILOCKER', 'JAL_JEEVAN_MISSION', 'PM_KISAN', 'CPGRAMS', 'E_DISTRICT'],
    beneficiarySchemes: [
      { schemeName: 'Jal Jeevan Mission Har Ghar Jal', status: 'ACTIVE', department: 'Drinking Water & Sanitation' },
      { schemeName: 'PM Krishi Sinchayee Yojana', status: 'ACTIVE', department: 'Agriculture & Farmers Welfare' },
      { schemeName: 'PM-KISAN Samman Nidhi', status: 'ACTIVE', department: 'Direct Benefit Transfer' }
    ],
    crossDeptWorkflow: {
      uatn: 'UATN-2026-88421',
      stage: 'PHE Sluice Gate Replacement ➔ Municipal Road Patching',
      slaRemaining: '8 hours'
    }
  },
  'CASE-2026-003': {
    name: 'Ramesh Kumar Verma',
    aadhaarMasked: 'XXXX-XXXX-8921',
    digipin: '88-H2K-99L1',
    mobile: '+91 98765 XX210',
    caseId: 'CASE-2026-003',
    grievanceTitle: 'UPI Phishing and QR code fraud',
    department: 'Cyber Crime Police & Banking Ombudsman',
    deduplicationScore: 99.8,
    connectedPortals: ['DIGILOCKER', 'CYBER_CRIME_1930', 'NPCI_UPI_GATEWAY', 'JAN_DHAN'],
    beneficiarySchemes: [
      { schemeName: 'Pradhan Mantri Jan Dhan Yojana', status: 'ACTIVE', department: 'Financial Services' },
      { schemeName: 'PM Suraksha Bima Yojana', status: 'ACTIVE', department: 'Financial Inclusion' },
      { schemeName: 'NALSA Free Legal Aid Assistance', status: 'ACTIVE', department: 'Ministry of Law & Justice' }
    ],
    crossDeptWorkflow: {
      uatn: 'UATN-2026-9042',
      stage: '1930 Cyber Notice ➔ SBI Beneficiary Account Lien ➔ NPCI Recall',
      slaRemaining: '36 hours'
    }
  }
};

// ── Hardcoded Cross-Department Workflow Records (UATN Tracker) ──
const CASE_TRACKING_RECORDS: Record<string, any> = {
  'CASE-2026-001': {
    uatn: 'UATN-2026-0019',
    caseId: 'CASE-2026-001',
    citizenName: 'Ramesh Kumar Verma',
    applicationType: 'Inter-Agency Public Lighting & Grid Safety Resolution',
    submittedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
    currentStepIndex: 1,
    overallStatus: 'IN_PROGRESS',
    steps: [
      {
        stepId: 'ST-01',
        department: 'Bharat Setu Ingestion Gateway',
        actionRequired: 'Automated AI Triage & Geo-Verification',
        status: 'COMPLETED',
        assignedOfficer: 'Auto-Routing Triage Engine',
        slaDeadline: 'Immediate',
        completedAt: '4h ago',
        notes: 'Aadhaar verified via UIDAI vault, geo-tagged at Ward 12 Main Road.'
      },
      {
        stepId: 'ST-02',
        department: 'UPPCL Electricity Board',
        actionRequired: 'Field Electrical Inspection & Transformer Diagnosis',
        status: 'IN_PROGRESS',
        assignedOfficer: 'Junior Engineer Arvind Pandey',
        slaDeadline: 'Today, 6:00 PM',
        notes: 'Phase burnout identified on step-down transformer. Line clearance requested.'
      },
      {
        stepId: 'ST-03',
        department: 'Municipal Corporation (Electrical Division)',
        actionRequired: 'LED Luminaire Replacement & Streetlight Fixture Installation',
        status: 'PENDING',
        assignedOfficer: 'Executive Officer M. Sharma',
        slaDeadline: 'Tomorrow, 2:00 PM',
        notes: 'Replacement units dispatched from central store inventory.'
      },
      {
        stepId: 'ST-04',
        department: 'District Administration & Citizen Verification',
        actionRequired: 'Night Illumination Quality Audit & Citizen Sign-Off',
        status: 'PENDING',
        assignedOfficer: 'Ward 12 Sub-Inspector',
        slaDeadline: 'In 48 hours'
      }
    ]
  },
  'CASE-2026-002': {
    uatn: 'UATN-2026-88421',
    caseId: 'CASE-2026-002',
    citizenName: 'Ramesh Kumar Verma',
    applicationType: 'Inter-Agency Water Pipeline Burst Emergency Repair',
    submittedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    currentStepIndex: 1,
    overallStatus: 'CRITICAL_IN_PROGRESS',
    steps: [
      {
        stepId: 'ST-01',
        department: 'Jal Sansthan SCADA Control Room',
        actionRequired: 'Telemetry Alert & Automated Sluice Valve Isolation',
        status: 'COMPLETED',
        assignedOfficer: 'Control Room Operator K. Singh',
        completedAt: '1.5h ago',
        slaDeadline: 'Immediate',
        notes: 'Pressure drop detected. Valve #14 shutoff isolated to prevent residential flooding.'
      },
      {
        stepId: 'ST-02',
        department: 'PHE Department (Public Health Engineering)',
        actionRequired: 'Emergency Trench Excavation & 400mm Pipe Welding',
        status: 'IN_PROGRESS',
        assignedOfficer: 'Superintending Engineer Verma',
        slaDeadline: 'Today, 8:00 PM',
        notes: 'Excavation crew and suction tanker deployed on Ring Road.'
      },
      {
        stepId: 'ST-03',
        department: 'Public Works Department (PWD)',
        actionRequired: 'Bitumen Road Restoration & Traffic Clearance',
        status: 'PENDING',
        assignedOfficer: 'Assistant Engineer Saxena',
        slaDeadline: 'Tomorrow, 10:00 AM',
        notes: 'Road resurfacing scheduled immediately post-weld hydraulic test.'
      },
      {
        stepId: 'ST-04',
        department: 'Jal Jeevan Mission Lab',
        actionRequired: 'Post-Repair Water Purity & Household Pressure Testing',
        status: 'PENDING',
        assignedOfficer: 'District Water Quality Officer',
        slaDeadline: 'Tomorrow, 4:00 PM'
      }
    ]
  },
  'CASE-2026-003': {
    uatn: 'UATN-2026-9042',
    caseId: 'CASE-2026-003',
    citizenName: 'Ramesh Kumar Verma',
    applicationType: 'Inter-Banking & National Cyber Fraud Fast-Track Redressal',
    submittedAt: new Date(Date.now() - 1 * 3600000).toISOString(),
    currentStepIndex: 1,
    overallStatus: 'LIEN_PLACED',
    steps: [
      {
        stepId: 'ST-01',
        department: '1930 National Cyber Crime Portal',
        actionRequired: 'Automated Fraud Transaction UTR Logging',
        status: 'COMPLETED',
        assignedOfficer: 'Cyber Helpdesk Officer Priya Roy',
        completedAt: '45m ago',
        slaDeadline: 'Immediate',
        notes: 'UTR #50921829 logged. Fraudulent merchant VPA tagged across payment network.'
      },
      {
        stepId: 'ST-02',
        department: 'NPCI & State Bank of India (Beneficiary Bank)',
        actionRequired: 'Inter-Bank Account Lien & Wallet Freeze',
        status: 'IN_PROGRESS',
        assignedOfficer: 'Nodal Fraud Officer SBI Central',
        slaDeadline: 'Today, 11:00 PM',
        notes: '₹15,000 provisional lien placed on suspect wallet account.'
      },
      {
        stepId: 'ST-03',
        department: 'Cyber Crime Police Cell',
        actionRequired: 'Zero FIR Registration & Telecom CDR Packaging',
        status: 'PENDING',
        assignedOfficer: 'Cyber Cell Inspector Deshmukh',
        slaDeadline: 'In 48 hours',
        notes: 'Call records and IP telemetry retrieved from telecom provider.'
      },
      {
        stepId: 'ST-04',
        department: 'RBI Ombudsman & Citizen Bank',
        actionRequired: 'Fund Reversal & Credit into Citizen Jan Dhan Account',
        status: 'PENDING',
        assignedOfficer: 'Banking Ombudsman Officer J. Nair',
        slaDeadline: 'In 5 working days'
      }
    ]
  }
};

function formatAge(timestamp?: number): string {


  if (!timestamp) return 'now';
  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function normalizeStatus(statusRaw?: string): GovStatus {
  const value = (statusRaw || '').toLowerCase();
  if (value.includes('resolved')) return 'resolved';
  if (value.includes('escalated')) return 'escalated';
  if (value.includes('progress')) return 'in_progress';
  if (value === 'open' || value.includes('pending') || value.includes('review')) return 'pending';
  return 'pending';
}

function inferDepartment(categoryRaw?: string, titleRaw?: string): string {
  const category = (categoryRaw || '').toLowerCase();
  const title = (titleRaw || '').toLowerCase();

  if (category.includes('health') || title.includes('hospital') || title.includes('ayushman')) return 'Health';
  if (category.includes('scheme') || category.includes('pds') || title.includes('ration')) return 'Supply';
  if (category.includes('water')) return 'Jal Board';
  if (category.includes('infra') || title.includes('pothole') || title.includes('road')) return 'PWD';
  return 'Municipal';
}

function inferPriority(status: GovStatus, titleRaw?: string, categoryRaw?: string): GovPriority {
  if (status === 'escalated') return 'critical';

  const title = (titleRaw || '').toLowerCase();
  const category = (categoryRaw || '').toLowerCase();

  if (title.includes('sos') || title.includes('emergency') || category.includes('emergency')) return 'critical';
  if (title.includes('drain') || title.includes('water') || title.includes('hospital')) return 'high';
  if (title.includes('streetlight') || title.includes('card') || category.includes('scheme')) return 'medium';
  return 'low';
}

function inferWard(metadataWard?: string, titleRaw?: string): string {
  if (metadataWard?.trim()) return metadataWard.trim();
  const match = (titleRaw || '').match(/ward\s*\d+/i);
  return match ? match[0].replace(/^./, (char) => char.toUpperCase()) : 'Ward Unspecified';
}

export function toCard(rawCase: BackendCase): GovCaseCard {
  const status = normalizeStatus(rawCase.status);
  const dept = rawCase.metadata?.department || inferDepartment(rawCase.category, rawCase.title);
  
  const inferred = inferPriority(status, rawCase.title, rawCase.category);
  const priority = (rawCase.metadata?.aiPriority as GovPriority) || inferred;
  
  const slaHours = priority === 'critical' ? 6 : priority === 'high' ? 24 : priority === 'medium' ? 48 : 72;

  let title = rawCase.title || 'Citizen request';
  if (rawCase.metadata?.aiReasoning && rawCase.metadata?.aiPriority) {
    title = `[AI Tuned] ${title}`;
  }

  return {
    id: rawCase.id,
    title,
    citizen: rawCase.metadata?.citizenName || rawCase.userId || 'Citizen',
    ward: inferWard(rawCase.metadata?.ward, rawCase.title),
    priority,
    status,
    age: formatAge(rawCase.createdAt),
    category: rawCase.category || 'General',
    dept,
    slaHours,
    source: rawCase,
  };
}

export default function GovCaseManagement() {
  const { t, lang } = useTranslation();
  const [cases, setCases] = useState<GovCaseCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filterPriority, setFilterPriority] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterDept, setFilterDept] = useState('All');
  const [filterWard, setFilterWard] = useState('All Wards');
  const [sortBy, setSortBy] = useState<'priority' | 'age' | 'sla'>('priority');

  const [selectedCases, setSelectedCases] = useState<Set<string>>(new Set());
  const [expandedCase, setExpandedCase] = useState<string | null>(null);
  const [inquiryStatuses, setInquiryStatuses] = useState<Set<string>>(new Set());
  const [inquiryFormOpen, setInquiryFormOpen] = useState<string | null>(null);
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [updatingCases, setUpdatingCases] = useState<Set<string>>(new Set());
  const [isTriaging, setIsTriaging] = useState(false);
  const [bulkWarning, setBulkWarning] = useState(false);

  
  // ── Smart ML State ──
  const [marlResult, setMarlResult] = useState<Record<string, any>>({});
  const [isMarlLoading, setIsMarlLoading] = useState<Record<string, boolean>>({});
  const [resolvingCase, setResolvingCase] = useState<string | null>(null);
  const [resolutionPlan, setResolutionPlan] = useState<any>(null);
  const [mdmModalProfile, setMdmModalProfile] = useState<any>(null);
  const [trackingModalRecord, setTrackingModalRecord] = useState<any>(null);



  const loadCases = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/backend/cases?scope=government&limit=200');
      if (!response.ok) {
        throw new Error('Unable to load citizen cases');
      }

      const data = (await response.json()) as { cases?: BackendCase[] };
      const records = Array.isArray(data.cases) ? data.cases : [];
      setCases(records.map(toCard));
    } catch {
      setError(t('unableToLoadCitizenCases', 'Unable to load citizen cases right now.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCases();
  }, []);

  const departments = useMemo(() => {
    const dynamic = Array.from(new Set(cases.map((caseItem) => caseItem.dept))).sort();
    return ['All', ...dynamic];
  }, [cases]);

  const wards = useMemo(() => {
    const dynamic = Array.from(new Set(cases.map((caseItem) => caseItem.ward))).sort();
    return ['All Wards', ...dynamic];
  }, [cases]);

  // Same order for the list on screen and for voice read-outs.
  const compareCases = (caseA: GovCaseCard, caseB: GovCaseCard) => {
    const priorityOrder: Record<GovPriority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    if (sortBy === 'priority') return priorityOrder[caseA.priority] - priorityOrder[caseB.priority];
    if (sortBy === 'sla') return caseA.slaHours - caseB.slaHours;
    return (caseB.source.updatedAt || 0) - (caseA.source.updatedAt || 0);
  };

  const filtered = useMemo(() => {
    return cases
      .filter((caseItem) => filterPriority === 'all' || caseItem.priority === filterPriority)
      .filter((caseItem) => filterStatus === 'all' || caseItem.status === filterStatus)
      .filter((caseItem) => filterDept === 'All' || caseItem.dept === filterDept)
      .filter((caseItem) => filterWard === 'All Wards' || caseItem.ward === filterWard)
      .sort(compareCases);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cases, filterDept, filterPriority, filterStatus, filterWard, sortBy]);

  const persistCaseStatus = async (
    caseItem: GovCaseCard,
    status: GovStatus,
    extras?: { inquiryMessage?: string, aiPriority?: string, aiReasoning?: string, note?: string, citizenMessage?: string },
  ) => {
    const sourceCase = caseItem.source;
    const metadata = {
      ...(sourceCase.metadata || {}),
      department: caseItem.dept,
      ward: caseItem.ward,
      inquiryMessage: extras?.inquiryMessage || sourceCase.metadata?.inquiryMessage,
      aiPriority: extras?.aiPriority || sourceCase.metadata?.aiPriority,
      aiReasoning: extras?.aiReasoning || sourceCase.metadata?.aiReasoning,
      // Audit trail the citizen-side Track and officers both rely on
      statusHistory: [
        ...((Array.isArray(sourceCase.metadata?.statusHistory) ? sourceCase.metadata?.statusHistory : []) as Array<Record<string, unknown>>),
        ...(!extras?.note && String(status) !== String(sourceCase.status) ? [{ status, at: new Date().toISOString(), by: 'Officer' }] : []),
      ],
      // Message for the citizen (shown and read aloud in their Track screen).
      ...(extras?.citizenMessage ? { citizenMessage: extras.citizenMessage, citizenMessageAt: new Date().toISOString() } : {}),
      officerNotes: extras?.note
        ? [...((Array.isArray(sourceCase.metadata?.officerNotes) ? sourceCase.metadata?.officerNotes : []) as Array<Record<string, unknown>>), { text: extras.note, at: new Date().toISOString() }]
        : sourceCase.metadata?.officerNotes,
    };

    setUpdatingCases((previous) => new Set(previous).add(caseItem.id));

    try {
      const response = await fetch('/api/backend/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: sourceCase.userId,
          caseId: sourceCase.id,
          category: sourceCase.category || caseItem.category,
          status,
          title: sourceCase.title || caseItem.title,
          description: sourceCase.description || caseItem.title,
          metadata,
          createdAt: sourceCase.createdAt,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update case status');
      }

      setCases((previousCases) =>
        previousCases.map((existingCase) =>
          existingCase.id === caseItem.id
            ? {
                ...existingCase,
                status,
                source: {
                  ...existingCase.source,
                  status,
                  metadata,
                  updatedAt: Date.now(),
                },
              }
            : existingCase,
        ),
      );
    } catch {
      setError(t('unableToUpdateCaseStatus', 'Unable to update case status right now.'));
    } finally {
      setUpdatingCases((previous) => {
        const next = new Set(previous);
        next.delete(caseItem.id);
        return next;
      });
    }
  };


  // ── Voice commands from the officer voice console (GovVoiceBar) ──────────
  const [voiceTick, setVoiceTick] = useState(0);
  const readFromStartRef = useRef(false);
  useEffect(() => onCaseCommand(() => setVoiceTick((n) => n + 1)), []);

  useEffect(() => {
    if (loading) return;
    const cmd = takeCaseCommand();
    if (cmd) void runVoiceCommand(cmd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceTick, loading]);

  const sayAloud = async (english: string) => {
    const text = await localize(english, lang);
    announceReply(text);
    await speak(text, lang);
    announceReplyDone();
  };

  const focusCase = (caseItem: GovCaseCard) => {
    setExpandedCase(caseItem.id);
    setTimeout(() => document.getElementById(`gov-case-${caseItem.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };

  // Short, speakable case name (some titles hold a whole pasted form).
  const shortTitle = (caseItem: GovCaseCard) => {
    const raw = caseItem.title.replace('[AI Tuned] ', '').replace(/\s+/g, ' ').trim();
    const described = raw.match(/(?:विवरण|description|details?)\s*[:：]\s*([^:：]{4,90}?)(?:\s+\S+\s*[:：]|$)/i);
    const text = described ? described[1].trim() : raw;
    if (text.length <= 70) return text;
    const cut = text.slice(0, 70);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 40))}…`;
  };

  const describeCase = (caseItem: GovCaseCard, index: number, total: number) =>
    `Case ${index + 1} of ${total}: ${shortTitle(caseItem)}. ${caseItem.dept}, ${caseItem.ward}. `
    + `Priority ${caseItem.priority}, status ${caseItem.status.replace('_', ' ')}, filed ${spokenAge(caseItem.age)}. `
    + 'Say "mark it in progress", "mark it resolved", or "add note".';

  const runVoiceCommand = async (cmd: GovCommand) => {
    if (cmd.kind === 'filter') {
      const ward = cmd.ward ? wards.find((w) => w.toLowerCase() === cmd.ward!.toLowerCase()) : undefined;
      const next = {
        priority: cmd.priority ?? 'all',
        status: cmd.status ?? 'all',
        dept: cmd.dept && departments.includes(cmd.dept) ? cmd.dept : 'All',
        ward,
      };
      setFilterPriority(next.priority);
      setFilterStatus(next.status);
      setFilterDept(next.dept);
      setFilterWard(ward || 'All Wards');
      const found = cases.filter((c) => matchesFilter(c, next)).sort(compareCases);
      // "Read the next case" after a filter starts with the first match.
      if (found[0]) { focusCase(found[0]); readFromStartRef.current = true; }
      const missing = [
        cmd.dept && cmd.dept !== 'All' && next.dept === 'All' ? `There are no ${cmd.dept} cases right now.` : '',
        cmd.ward && !ward ? `There are no cases in ${cmd.ward}.` : '',
      ].filter(Boolean).join(' ');
      await sayAloud(`${missing ? `${missing} ` : ''}${found.length
        ? `Showing ${found.length} ${describeFilter(next, found.length)}. Say "read the next case" to hear them one by one.`
        : `There are no ${describeFilter(next, 2)} right now.`}`);
      return;
    }

    // Nothing matches the current filters: show every case so what is read
    // out is also on screen.
    if (!filtered.length && cases.length) {
      setFilterPriority('all'); setFilterStatus('all'); setFilterDept('All'); setFilterWard('All Wards');
    }
    const list = filtered.length ? filtered : cases;
    const currentIndex = list.findIndex((c) => c.id === expandedCase);

    if (cmd.kind === 'read_next' || cmd.kind === 'read_current') {
      if (!list.length) { await sayAloud('There are no cases in this list.'); return; }
      const fromStart = readFromStartRef.current;
      readFromStartRef.current = false;
      const index = cmd.kind === 'read_next' && !fromStart
        ? (currentIndex + 1) % list.length
        : Math.max(currentIndex, 0);
      focusCase(list[index]);
      await sayAloud(describeCase(list[index], index, list.length));
      return;
    }

    if (cmd.kind === 'set_status' || cmd.kind === 'note' || cmd.kind === 'reply') {
      const target = list[Math.max(currentIndex, 0)];
      if (!target) { await sayAloud('There is no case open. Say "read the next case" first.'); return; }
      focusCase(target);
      const name = shortTitle(target);
      if (cmd.kind === 'set_status') {
        await persistCaseStatus(target, cmd.status);
        await sayAloud(`Done. "${name}" is now ${cmd.status.replace('_', ' ')}. The citizen will see this update in Track.`);
      } else if (cmd.kind === 'reply') {
        await persistCaseStatus(target, target.status, { citizenMessage: cmd.text });
        await sayAloud(`Message sent to the citizen for "${name}". They will hear it when they open Track.`);
      } else {
        await persistCaseStatus(target, target.status, { note: cmd.text });
        await sayAloud(`Note added to "${name}".`);
      }
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedCases((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const bulkAction = async (action: 'resolve' | 'escalate') => {
    const targetStatus: GovStatus = action === 'resolve' ? 'resolved' : 'escalated';
    const targets = filtered.filter((caseItem) => selectedCases.has(caseItem.id));

    for (const caseItem of targets) {
      await persistCaseStatus(caseItem, targetStatus);
    }

    setSelectedCases(new Set());
  };

  const handleAiTriage = async () => {
    const targets = filtered.filter((caseItem) => selectedCases.has(caseItem.id));
    if (!targets.length) return;
    
    setIsTriaging(true);
    try {
      const payload = targets.map((c) => ({
        id: c.source.id,
        title: c.source.title || c.title,
        description: c.source.description || c.title,
        category: c.source.category || c.category
      }));
      
      const res = await fetch('/api/ml/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cases: payload })
      });
      
      if (!res.ok) throw new Error("Triage failed");
      const data = await res.json();
      
      if (data.updates) {
        for (const update of data.updates) {
           const caseItem = cases.find((c) => c.id === update.id);
           if (caseItem) {
             await persistCaseStatus(caseItem, caseItem.status, { 
               aiPriority: update.priority, 
               aiReasoning: update.reasoning 
             });
           }
        }
      }
    } catch (e) {
      console.error(e);
      setError(t('unableToLoadCitizenCases', 'AI Triage failed.'));
    } finally {
      setIsTriaging(false);
      setSelectedCases(new Set());
    }
  };

  const handleSmartAssign = async (caseItem: GovCaseCard) => {
    setIsMarlLoading(prev => ({ ...prev, [caseItem.id]: true }));
    try {
      const res = await fetch('/api/ml/marl-optimizer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          caseId: caseItem.id,
          priority: caseItem.priority,
          category: caseItem.category
        })
      });
      if (res.ok) {
        const data = await res.json();
        setMarlResult(prev => ({ ...prev, [caseItem.id]: data.optimalAssignment }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsMarlLoading(prev => ({ ...prev, [caseItem.id]: false }));
    }
  };

  const handleGeneratePlan = async (caseItem: GovCaseCard) => {
    setResolvingCase(caseItem.id);
    setResolutionPlan(null);
    try {
      const res = await fetch('/api/ml/auto-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          caseId: caseItem.id,
          title: caseItem.title,
          category: caseItem.category
        })
      });
      if (res.ok) {
        const data = await res.json();
        setResolutionPlan(data.plan);
      }
    } catch (e) {
      console.error(e);
    } finally {
      // Keep resolvingCase set so we show the plan modal or section
    }
  };

  const handleAssign = async (caseItem: GovCaseCard) => {
    await persistCaseStatus(caseItem, 'in_progress');
  };

  const handleInquire = (caseId: string) => {
    setInquiryFormOpen(caseId);
    setInquiryMessage('');
  };

  const submitInquiry = async (caseItem: GovCaseCard) => {
    if (!inquiryMessage.trim()) return;

    await persistCaseStatus(caseItem, 'escalated', { inquiryMessage: inquiryMessage.trim() });

    setInquiryStatuses((previous) => new Set(previous).add(caseItem.id));
    setInquiryFormOpen(null);
    setInquiryMessage('');
  };

  const deptCounts = departments
    .filter((department) => department !== 'All')
    .map((department) => ({
      dept: department,
      count: cases.filter((caseItem) => caseItem.dept === department).length,
      color:
        department === 'PWD'
          ? '#3B82F6'
          : department === 'Municipal'
            ? '#F59E0B'
            : department === 'Jal Board'
              ? '#06B6D4'
              : department === 'Supply'
                ? '#8B5CF6'
                : '#EF4444',
    }));

  return (
    <div className="flex flex-col h-full text-slate-900 dark:text-white overflow-y-auto pb-6 no-scrollbar">
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider">{t('caseManagement', 'Case Management')}</h3>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-red-500 bg-red-500/10 px-2 py-0.5 rounded-full">
              {cases.filter((caseItem) => caseItem.priority === 'critical').length} {t('critical', 'Critical')}
            </span>
            <span className="text-[10px] font-bold text-slate-500 dark:text-gray-400 bg-black/5 dark:bg-white/5 px-2 py-0.5 rounded-full">
              {cases.length} {t('total', 'Total')}
            </span>
          </div>
        </div>

        {error && <p className="text-[10px] text-red-500">{error}</p>}

        <div className="bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/5 rounded-2xl p-3 shadow-sm dark:shadow-none">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <select value={filterPriority} onChange={(event) => setFilterPriority(event.target.value)} className="bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-700 dark:text-gray-300 focus:outline-none focus:border-[#138808]/50">
              <option value="all">{t('allPriority', 'All Priority')}</option>
              <option value="critical">🔴 {t('critical', 'Critical')}</option>
              <option value="high">🟠 {t('high', 'High')}</option>
              <option value="medium">🟡 {t('medium', 'Medium')}</option>
              <option value="low">🔵 {t('low', 'Low')}</option>
            </select>
            <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} className="bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-700 dark:text-gray-300 focus:outline-none focus:border-[#138808]/50">
              <option value="all">{t('allStatus', 'All Status')}</option>
              <option value="pending">{t('pending', 'Pending')}</option>
              <option value="in_progress">{t('inProgress', 'In Progress')}</option>
              <option value="escalated">{t('escalated', 'Escalated')}</option>
              <option value="resolved">{t('resolved', 'Resolved')}</option>
            </select>
            <select value={filterDept} onChange={(event) => setFilterDept(event.target.value)} className="bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-700 dark:text-gray-300 focus:outline-none focus:border-[#138808]/50">
              {departments.map((department) => (
                <option key={department} value={department}>{department}</option>
              ))}
            </select>
            <select value={filterWard} onChange={(event) => setFilterWard(event.target.value)} className="bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-700 dark:text-gray-300 focus:outline-none focus:border-[#138808]/50">
              {wards.map((ward) => (
                <option key={ward} value={ward}>{ward}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex gap-1">
              {(['priority', 'sla', 'age'] as const).map((sortKey) => (
                <button key={sortKey} onClick={() => setSortBy(sortKey)} className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider transition-all ${sortBy === sortKey ? 'bg-[#138808] text-white' : 'bg-black/5 dark:bg-white/5 text-slate-500 dark:text-gray-400'}`}>
                  {sortKey === 'sla' ? t('slaSort', 'SLA ⏱️') : sortKey === 'priority' ? t('prioritySort', 'Priority ⚡') : t('recentSort', 'Recent 📅')}
                </button>
              ))}
            </div>
            <span className="text-[9px] text-slate-400 dark:text-gray-500">{filtered.length} {t('results', 'results')}</span>
          </div>
        </div>

          <div className="flex items-center gap-2 p-3 bg-[#138808]/10 border border-[#138808]/20 rounded-xl" style={{ animation: 'fadeIn 0.2s ease-out' }}>
            {isTriaging ? (
               <span className="text-[10px] font-bold text-[#138808] flex-1 flex items-center gap-2">
                 <span className="w-3 h-3 border-2 border-[#138808]/40 border-t-[#138808] rounded-full animate-spin" />
                 Running AI Analysis...
               </span>
            ) : bulkWarning ? (
               <span className="text-[10px] font-bold text-amber-600 flex-1 flex items-center gap-1.5">
                 <span className="material-symbols-outlined text-[13px]">info</span>
                 Select cases using checkboxes first
               </span>
            ) : (
               <span className="text-[10px] font-bold text-[#138808] flex-1">{selectedCases.size} {t('selected', 'selected')}</span>
            )}
            <button
              onClick={() => {
                const allIds = new Set(filtered.map(c => c.id));
                setSelectedCases(prev => prev.size === filtered.length ? new Set() : allIds);
              }}
              disabled={isTriaging}
              className="px-2 py-1 rounded-lg bg-[#138808]/20 text-[#138808] text-[9px] font-bold hover:bg-[#138808]/30 transition-colors disabled:opacity-50"
            >
              {selectedCases.size === filtered.length && filtered.length > 0 ? '✗ None' : '✓ All'}
            </button>
            <button onClick={() => {
              if (selectedCases.size === 0) { setBulkWarning(true); setTimeout(() => setBulkWarning(false), 2000); return; }
              void bulkAction('resolve');
            }} disabled={isTriaging} className="px-3 py-1 rounded-lg bg-green-500 text-white text-[9px] font-bold hover:bg-green-600 transition-colors disabled:opacity-50">✓ {t('resolveAll', 'Resolve All')}</button>
            <button onClick={() => {
              if (selectedCases.size === 0) { setBulkWarning(true); setTimeout(() => setBulkWarning(false), 2000); return; }
              void bulkAction('escalate');
            }} disabled={isTriaging} className="px-3 py-1 rounded-lg bg-red-500 text-white text-[9px] font-bold hover:bg-red-600 transition-colors disabled:opacity-50">↑ {t('escalate', 'Escalate')}</button>
            <button onClick={() => {
              if (selectedCases.size === 0) { setBulkWarning(true); setTimeout(() => setBulkWarning(false), 2000); return; }
              void handleAiTriage();
            }} disabled={isTriaging} className="px-3 py-1 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[9px] font-bold hover:from-blue-700 hover:to-indigo-700 transition-colors flex items-center gap-1 shadow-md shadow-blue-500/20 disabled:opacity-50">
               <span className="material-symbols-outlined text-[10px]">smart_toy</span> AI Triage
            </button>
            <button onClick={() => setSelectedCases(new Set())} disabled={isTriaging} className="px-2 py-1 rounded-lg bg-black/5 dark:bg-white/5 text-[9px] font-bold text-slate-500 dark:text-gray-400 disabled:opacity-50">{t('cancel', 'Cancel')}</button>
          </div>



        <div className="bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/5 rounded-2xl p-3 shadow-sm dark:shadow-none">
          <h4 className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2">{t('departmentLoad', 'Department Load')}</h4>
          <div className="flex gap-1.5">
            {deptCounts.length === 0 ? (
              <p className="text-[10px] text-slate-400 dark:text-gray-500">{t('noCitizenCaseData', 'No citizen case data yet.')}</p>
            ) : deptCounts.map((department) => (
              <div key={department.dept} className="flex-1 text-center">
                <div className="h-12 bg-black/5 dark:bg-white/5 rounded-lg mb-1 relative overflow-hidden flex items-end">
                  <div className="w-full rounded-lg transition-all" style={{ height: `${(department.count / Math.max(...deptCounts.map((item) => item.count), 1)) * 100}%`, backgroundColor: `${department.color}40` }} />
                </div>
                <span className="text-[8px] font-bold text-slate-500 dark:text-gray-400 block truncate">{department.dept}</span>
                <span className="text-[10px] font-black text-slate-900 dark:text-white">{department.count}</span>
              </div>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/5 rounded-2xl p-4 text-[10px] text-slate-500 dark:text-gray-400">
            {t('loadingCitizenCases', 'Loading citizen cases...')}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((caseItem) => {
              const priorityMeta = PRIORITY_META[caseItem.priority];
              const statusMeta = STATUS_META[caseItem.status];
              const isExpanded = expandedCase === caseItem.id;
              const isSelected = selectedCases.has(caseItem.id);
              const inquiryOpen = inquiryFormOpen === caseItem.id;
              const isUpdating = updatingCases.has(caseItem.id);

              return (
                <div key={caseItem.id} id={`gov-case-${caseItem.id}`} className={`bg-white dark:bg-white/[0.03] border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-all ${isSelected ? 'border-[#138808] ring-1 ring-[#138808]/30' : priorityMeta.border}`}>
                  <div className="p-3.5">
                    <div className="flex items-start gap-2.5">
                      <button onClick={() => toggleSelect(caseItem.id)} className={`mt-0.5 w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-all ${isSelected ? 'bg-[#138808] border-[#138808]' : 'border-slate-300 dark:border-gray-600'}`}>
                        {isSelected && <span className="text-white text-[10px]">✓</span>}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span className={`text-[8px] font-black ${priorityMeta.color} ${priorityMeta.bg} px-1.5 py-0.5 rounded tracking-wider`}>{priorityMeta.label}</span>
                          <span className={`text-[8px] font-bold ${statusMeta.color} ${statusMeta.bg} px-1.5 py-0.5 rounded`}>{statusMeta.label}</span>
                          <span className="text-[8px] font-bold text-slate-400 dark:text-gray-500 bg-black/5 dark:bg-white/5 px-1.5 py-0.5 rounded">{caseItem.dept}</span>
                          {caseItem.slaHours <= 12 && caseItem.status === 'pending' && (
                            <span className="text-[8px] font-black text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded animate-pulse">SLA ⏱️ {caseItem.slaHours}h</span>
                          )}
                        </div>
                        <h5 className="text-[12px] font-bold text-slate-900 dark:text-white leading-tight">{caseItem.title}</h5>
                        <p className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5">{caseItem.citizen} · {caseItem.ward} · {caseItem.age} ago</p>
                      </div>
                      <button onClick={() => setExpandedCase(isExpanded ? null : caseItem.id)} className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors shrink-0">
                        <span className="material-symbols-outlined text-slate-400 dark:text-gray-500 text-base">{isExpanded ? 'expand_less' : 'expand_more'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                      <select value={caseItem.status} onChange={(event) => { void persistCaseStatus(caseItem, event.target.value as GovStatus); }} disabled={isUpdating} className="flex-1 min-w-[100px] bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#138808]/50 disabled:opacity-60">
                        <option value="pending">{t('pending', 'Pending')}</option>
                        <option value="in_progress">{t('inProgress', 'In Progress')}</option>
                        <option value="escalated">{t('escalated', 'Escalated')}</option>
                        <option value="resolved">{t('resolved', 'Resolved')}</option>
                      </select>
                      {caseItem.status === 'pending' && (
                        <button onClick={() => { void handleAssign(caseItem); }} disabled={isUpdating} className="px-2.5 py-1.5 rounded-lg bg-[#138808]/10 border border-[#138808]/30 text-[10px] font-bold text-[#138808] hover:bg-[#138808]/20 transition-colors disabled:opacity-60">
                          <span className="material-symbols-outlined text-[11px] align-middle mr-0.5">send</span>
                          {t('assign', 'Assign')}
                        </button>
                      )}
                      {caseItem.status !== 'resolved' && !inquiryOpen && (
                        <button
                          onClick={() => handleInquire(caseItem.id)}
                          disabled={inquiryStatuses.has(caseItem.id) || isUpdating}
                          className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold transition-colors ${inquiryStatuses.has(caseItem.id) ? 'bg-orange-500/5 border-orange-500/10 text-orange-400 opacity-80 cursor-not-allowed' : 'bg-orange-500/10 border-orange-500/30 text-orange-600 hover:bg-orange-500/20'} ${isUpdating ? 'opacity-60' : ''}`}
                        >
                          <span className="material-symbols-outlined text-[11px] align-middle mr-0.5">{inquiryStatuses.has(caseItem.id) ? 'check_circle' : 'help'}</span>
                          {inquiryStatuses.has(caseItem.id) ? t('inquirySent', 'Inquiry Sent') : t('inquire', 'Inquire')}
                        </button>
                      )}
                    </div>

                    {inquiryOpen && (
                      <div className="mt-3 bg-orange-500/5 border border-orange-500/20 rounded-xl p-3" style={{ animation: 'fadeIn 0.2s ease-out' }}>
                        <p className="text-[10px] font-bold text-orange-600 mb-1">{t('messageTo', 'Message to')} {caseItem.dept}</p>
                        <textarea
                          value={inquiryMessage}
                          onChange={(event) => setInquiryMessage(event.target.value)}
                          placeholder={t('typeInquiry', 'Type your question or reason for escalation...')}
                          className="w-full bg-white dark:bg-[#050d1a] border border-black/10 dark:border-white/10 rounded-lg p-2 text-[10px] text-slate-900 dark:text-white focus:outline-none focus:border-orange-500/50 resize-none h-16"
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-2 mt-2">
                          <button onClick={() => setInquiryFormOpen(null)} className="px-3 py-1.5 rounded-lg bg-black/5 dark:bg-white/5 text-[9px] font-bold text-slate-500 dark:text-gray-400 hover:bg-black/10 transition-colors">
                            {t('cancel', 'Cancel')}
                          </button>
                          <button onClick={() => { void submitInquiry(caseItem); }} disabled={!inquiryMessage.trim()} className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-[9px] font-bold hover:bg-orange-600 transition-colors disabled:opacity-50">
                            {t('sendInquiry', 'Send Inquiry')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="border-t border-black/5 dark:border-white/5 bg-slate-50 dark:bg-white/[0.01] p-3.5 space-y-2" style={{ animation: 'fadeIn 0.2s ease-out' }}>
                      <CaseDetails
                        caseItem={caseItem}
                        onAddNote={(note) => { void persistCaseStatus(caseItem, caseItem.status, { note }); }}
                      />
                      {/* ═══ AI SMART ACTIONS ═══ */}
                      <div className="flex gap-2 mt-2">
                        <button 
                          onClick={() => {
                            const trackRecord = CASE_TRACKING_RECORDS[caseItem.id] || {
                              uatn: `UATN-2026-${caseItem.id.slice(-4)}`,
                              caseId: caseItem.id,
                              citizenName: caseItem.citizen || 'Ramesh Kumar Verma',
                              applicationType: caseItem.title,
                              submittedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
                              currentStepIndex: 1,
                              overallStatus: caseItem.status.toUpperCase(),
                              steps: [
                                {
                                  stepId: 'ST-01',
                                  department: 'Bharat Setu Ingestion Gateway',
                                  actionRequired: 'Automated AI Triage & Interoperability Validation',
                                  status: 'COMPLETED',
                                  assignedOfficer: 'Auto-Routing Triage Engine',
                                  slaDeadline: 'Immediate',
                                  completedAt: '2h ago',
                                  notes: `Aadhaar verified via UIDAI, geo-tagged to ${caseItem.ward}.`
                                },
                                {
                                  stepId: 'ST-02',
                                  department: caseItem.dept,
                                  actionRequired: 'Field Inspection & Inter-Agency Execution',
                                  status: 'IN_PROGRESS',
                                  assignedOfficer: (caseItem.source.metadata?.assignee as string) || 'Field Officer',
                                  slaDeadline: `SLA: ${caseItem.slaHours} hours remaining`,


                                  notes: 'Interoperable workflow dispatched to nodal department.'
                                },
                                {
                                  stepId: 'ST-03',
                                  department: 'Municipal / District Oversight',
                                  actionRequired: 'Joint Department Sign-off',
                                  status: 'PENDING',
                                  assignedOfficer: 'District Magistrate Office',
                                  slaDeadline: 'Next working day'
                                }
                              ]
                            };
                            setTrackingModalRecord(trackRecord);
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-[9px] font-bold text-indigo-600 dark:text-indigo-400 flex items-center justify-center gap-1 hover:bg-indigo-500/20 transition-all cursor-pointer active:scale-95"
                        >
                          <span className="material-symbols-outlined text-[13px]">timeline</span>
                          Track Progress (UATN)
                        </button>

                        <button 
                          onClick={() => handleGeneratePlan(caseItem)}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1 hover:bg-emerald-500/20 transition-all"
                        >
                          <span className="material-symbols-outlined text-[13px]">playlist_add_check</span>
                          AI Resolution Plan
                        </button>
                        <button 
                          onClick={() => {
                            const profile = CASE_MDM_PROFILES[caseItem.id] || {
                              name: caseItem.citizen || 'Ramesh Kumar Verma',
                              aadhaarMasked: 'XXXX-XXXX-8921',
                              digipin: '88-H2K-99L1',
                              mobile: '+91 98765 XX210',
                              caseId: caseItem.id,
                              grievanceTitle: caseItem.title,
                              department: caseItem.dept,
                              deduplicationScore: 99.1,
                              connectedPortals: ['DIGILOCKER', 'CPGRAMS', 'E_DISTRICT'],
                              beneficiarySchemes: [
                                { schemeName: 'PM-KISAN Samman Nidhi', status: 'ACTIVE', department: 'Agriculture' },
                                { schemeName: 'Ayushman Bharat PM-JAY', status: 'ACTIVE', department: 'Health' }
                              ],
                              crossDeptWorkflow: {
                                uatn: `UATN-2026-${caseItem.id.slice(-4)}`,
                                stage: `${caseItem.dept} ➔ Municipal Commissioner`,
                                slaRemaining: `${caseItem.slaHours} hours`
                              }
                            };
                            setMdmModalProfile(profile);
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-[9px] font-bold text-blue-600 dark:text-blue-400 flex items-center justify-center gap-1 hover:bg-blue-500/20 transition-all cursor-pointer active:scale-95"
                        >
                          <span className="material-symbols-outlined text-[13px]">badge</span>
                          360° MDM Profile
                        </button>
                      </div>




                      {/* MARL Recommendation Display */}
                      {marlResult[caseItem.id] && (
                        <div className="p-2.5 rounded-xl bg-indigo-500/5 border border-indigo-500/20 animate-in fade-in zoom-in-95 duration-200">
                          <p className="text-[9px] font-black text-indigo-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[12px]">recommend</span>
                            Optimal Officer Recommendation
                          </p>
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center text-[10px] font-black text-indigo-600">
                              {marlResult[caseItem.id].officer?.split(' ').map((n:any) => n[0]).join('')}
                            </div>
                            <div className="flex-1">
                              <p className="text-[10px] font-bold text-slate-900 dark:text-white">{marlResult[caseItem.id].officer}</p>
                              <p className="text-[8px] text-slate-500 dark:text-gray-400">Match Score: {Math.round(marlResult[caseItem.id].utilityScore * 100)}% · Reason: {marlResult[caseItem.id].reason}</p>
                            </div>
                            <button 
                              onClick={() => handleAssign(caseItem)}
                              className="px-2 py-1 rounded bg-indigo-500 text-white text-[9px] font-bold shadow-sm"
                            >
                              Appoint
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Auto-Resolve Plan Display */}
                      {resolvingCase === caseItem.id && (
                        <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 animate-in fade-in zoom-in-95 duration-200">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px]">auto_fix_high</span>
                              AI-Generated Resolution Strategy
                            </p>
                            <button onClick={() => setResolvingCase(null)} className="text-slate-400 hover:text-slate-600"><span className="material-symbols-outlined text-[14px]">close</span></button>
                          </div>
                          
                          {!resolutionPlan ? (
                            <div className="flex items-center justify-center py-4 gap-2">
                              <span className="w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                              <span className="text-[9px] text-emerald-600">Simulating workflows...</span>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="space-y-1.5">
                                {resolutionPlan.steps.map((step: any, sidx: number) => (
                                  <div key={sidx} className="flex gap-2">
                                    <span className="text-[9px] font-black text-emerald-500 mt-0.5">{sidx + 1}.</span>
                                    <div className="flex-1">
                                      <p className="text-[10px] font-bold text-slate-700 dark:text-gray-300 leading-tight">{step.action}</p>
                                      <p className="text-[8px] text-slate-400 uppercase font-black tracking-tighter">{step.dept} · {step.hours}h est.</p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                              <div className="pt-2 border-t border-emerald-500/10 grid grid-cols-2 gap-2">
                                <div className="p-1.5 rounded bg-black/5 dark:bg-white/5">
                                  <p className="text-[7px] font-black text-slate-400 uppercase">Est. Completion</p>
                                  <p className="text-[10px] font-black text-emerald-600">{resolutionPlan.estimatedTotal}</p>
                                </div>
                                <div className="p-1.5 rounded bg-black/5 dark:bg-white/5">
                                  <p className="text-[7px] font-black text-slate-400 uppercase">Critical Needs</p>
                                  <p className="text-[10px] font-black text-indigo-600">{resolutionPlan.coordinationNeeds?.join(', ')}</p>
                                </div>
                              </div>
                              <button onClick={() => setResolvingCase(null)} className="w-full py-1.5 rounded-lg bg-emerald-600 text-white text-[9px] font-bold shadow-md shadow-emerald-500/20 mt-1">
                                Deploy Plan to Departments
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div><span className="text-slate-400 dark:text-gray-500">{t('caseId', 'Case ID')}:</span> <span className="font-bold text-slate-900 dark:text-white">{caseItem.id}</span></div>
                        <div><span className="text-slate-400 dark:text-gray-500">{t('category', 'Category')}:</span> <span className="font-bold text-slate-900 dark:text-white">{t(caseItem.category, caseItem.category)}</span></div>
                        <div><span className="text-slate-400 dark:text-gray-500">{t('department', 'Department')}:</span> <span className="font-bold text-slate-900 dark:text-white">{t(caseItem.dept, caseItem.dept)}</span></div>
                        <div><span className="text-slate-400 dark:text-gray-500">{t('sla', 'SLA')}:</span> <span className="font-bold text-slate-900 dark:text-white">{caseItem.slaHours}h {t('deadline', 'deadline')}</span></div>
                        {!!caseItem.source.metadata?.aiReasoning && (
                          <div className="col-span-2 mt-1 p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-lg">
                            <span className="material-symbols-outlined text-[10px] text-indigo-500 align-middle mr-1">smart_toy</span>
                            <span className="text-slate-400 dark:text-gray-500">AI Priority Reasoning:</span>
                            <p className="font-bold text-indigo-700 dark:text-indigo-400 block mt-0.5">{String(caseItem.source.metadata.aiReasoning)}</p>
                          </div>
                        )}
                      </div>
                      <div className="text-[9px] text-slate-400 dark:text-gray-500">
                        <p className="font-bold mb-1">{t('timeline', 'Timeline')}:</p>
                        <div className="space-y-1 ml-2 border-l-2 border-[#138808]/20 pl-2">
                          <p>📩 {t('filedBy', 'Filed by')} {t(caseItem.citizen, caseItem.citizen)} — {caseItem.age} {t('ago', 'ago')}</p>
                          <p>🔄 {t('autoRoutedTo', 'Auto-routed to')} {t(caseItem.dept, caseItem.dept)}</p>
                          {caseItem.status === 'in_progress' && <p>👤 {t('assignedToSubInspector', 'Assigned to field officer')}</p>}
                          {caseItem.status === 'escalated' && <p>⚠️ {t('escalatedToDistrictLevel', 'Escalated to District level')}</p>}
                          {caseItem.status === 'resolved' && <p>✅ {t('resolvedCitizenNotified', 'Resolved & citizen notified')}</p>}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {filtered.length === 0 && (
              <div className="bg-white dark:bg-white/[0.03] border border-black/5 dark:border-white/5 rounded-2xl p-4 text-[10px] text-slate-500 dark:text-gray-400">
                {t('noCasesMatchFilters', 'No citizen cases match current filters.')}
              </div>
            )}
          </div>
        )}

        {/* ═══ 360° INTEROPERABLE MDM CITIZEN PROFILE MODAL ═══ */}
        {mdmModalProfile && (
          <div className="fixed inset-0 z-[400] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 pb-20 sm:pb-4">
            <div className="bg-white dark:bg-slate-900 border border-black/10 dark:border-white/10 rounded-2xl max-w-sm w-full p-5 text-slate-900 dark:text-white shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">

              <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center font-bold">
                    <span className="material-symbols-outlined text-lg">badge</span>
                  </div>
                  <div>
                    <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      {mdmModalProfile.name}
                      <span className="text-[10px] text-slate-400 font-mono font-normal">({mdmModalProfile.aadhaarMasked || 'XXXX-XXXX-8921'})</span>
                    </h3>
                    <p className="text-[10px] text-slate-500 font-mono">ISRO DIGIPIN: {mdmModalProfile.digipin}</p>
                  </div>
                </div>
                <button onClick={() => setMdmModalProfile(null)} className="p-1 rounded-lg hover:bg-black/5 text-slate-400">
                  <span className="material-symbols-outlined text-base">close</span>
                </button>
              </div>

              <div className="space-y-2.5 text-xs mb-4">
                <div className="flex items-center justify-between bg-[#138808]/10 text-[#138808] p-2.5 rounded-xl border border-[#138808]/20 text-[10px]">
                  <span className="font-bold flex items-center gap-1">
                    <span className="material-symbols-outlined text-xs">verified</span> MDM Deduplication Match
                  </span>
                  <span className="font-black text-xs">{mdmModalProfile.deduplicationScore}% Match</span>
                </div>

                {/* Case Link */}
                {mdmModalProfile.grievanceTitle && (
                  <div className="bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 p-2 rounded-lg text-[10px]">
                    <span className="text-slate-400 block font-bold text-[9px] uppercase">Active Case ({mdmModalProfile.caseId}):</span>
                    <span className="font-bold text-slate-800 dark:text-gray-200 block mt-0.5">{mdmModalProfile.grievanceTitle}</span>
                  </div>
                )}

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                    Connected Government Portals:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {mdmModalProfile.connectedPortals.map((portal: string) => (
                      <span key={portal} className="bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 px-2 py-0.5 rounded text-[10px] font-mono font-bold text-slate-700 dark:text-gray-300">
                        {portal}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                    Verified Active Welfare Schemes:
                  </span>
                  <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                    {mdmModalProfile.beneficiarySchemes.map((s: any, idx: number) => (
                      <div key={idx} className="bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 p-2 rounded-lg text-[10px] flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-800 dark:text-gray-200 block">{s.schemeName}</span>
                          <span className="text-[9px] text-slate-400">{s.department}</span>
                        </div>
                        <span className="bg-green-500/10 text-green-600 font-bold px-1.5 py-0.2 rounded text-[9px]">{s.status}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cross Department Workflow */}
                {mdmModalProfile.crossDeptWorkflow && (
                  <div className="bg-blue-500/5 border border-blue-500/20 p-2 rounded-lg text-[10px]">
                    <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 font-bold mb-0.5">
                      <span className="flex items-center gap-1 text-[9px]">
                        <span className="material-symbols-outlined text-xs">hub</span>
                        {mdmModalProfile.crossDeptWorkflow.uatn}
                      </span>
                      <span className="text-[9px] bg-blue-500/10 px-1 rounded">SLA: {mdmModalProfile.crossDeptWorkflow.slaRemaining}</span>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-gray-300 leading-snug">
                      {mdmModalProfile.crossDeptWorkflow.stage}
                    </p>
                  </div>
                )}
              </div>

              <button
                onClick={() => setMdmModalProfile(null)}
                className="w-full py-2.5 bg-[#138808] hover:bg-[#0f6c06] text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                Close 360° Record
              </button>
            </div>
          </div>
        )}

        {/* ═══ CROSS-DEPARTMENT WORKFLOW TRACKING MODAL (UATN) ═══ */}
        {trackingModalRecord && (
          <div className="fixed inset-0 z-[400] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4">
            <div className="bg-white dark:bg-slate-900 border border-black/10 dark:border-white/10 rounded-2xl max-w-lg w-full p-4 sm:p-5 text-slate-900 dark:text-white shadow-2xl relative animate-in fade-in zoom-in-95 duration-200 max-h-[80vh] flex flex-col">
              
              {/* Header */}
              <div className="flex items-start justify-between border-b border-black/10 dark:border-white/10 pb-3 mb-2.5 shrink-0 gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-bold shrink-0">
                    <span className="material-symbols-outlined text-xl">hub</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-[#138808] bg-[#138808]/10 border border-[#138808]/20 px-2 py-0.2 rounded font-bold">
                        {trackingModalRecord.uatn}
                      </span>
                      <span className="text-[10px] bg-slate-100 dark:bg-white/10 px-1.5 py-0.2 rounded font-bold text-slate-500">
                        {trackingModalRecord.caseId}
                      </span>
                    </div>
                    <h3 className="font-black text-xs text-slate-900 dark:text-white mt-1 leading-snug">{trackingModalRecord.applicationType}</h3>
                    <p className="text-[10px] text-slate-400">Complainant: <strong className="text-slate-700 dark:text-gray-200">{trackingModalRecord.citizenName}</strong></p>
                  </div>
                </div>
                <button onClick={() => setTrackingModalRecord(null)} className="p-1 rounded-lg hover:bg-black/5 text-slate-400 shrink-0">
                  <span className="material-symbols-outlined text-base">close</span>
                </button>
              </div>

              {/* Status Header */}
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1 mb-2 shrink-0">
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-xs text-[#138808]">timeline</span>
                  Inter-Agency Resolution Pipeline
                </span>
                <span className="text-[#138808] font-black">{trackingModalRecord.overallStatus.replace('_', ' ')}</span>
              </div>

              {/* Stepper Pipeline with proper left padding to prevent circle clipping */}
              <div className="flex-1 overflow-y-auto pl-5 pr-2 space-y-3 mb-2">
                <div className="space-y-3 pt-1">
                  {trackingModalRecord.steps.map((step: any, idx: number) => {
                    const isCompleted = step.status === 'COMPLETED';
                    const isInProgress = step.status === 'IN_PROGRESS';

                    return (
                      <div
                        key={step.stepId}
                        className={`relative pl-6 pb-2.5 border-l-2 ${
                          idx === trackingModalRecord.steps.length - 1
                            ? 'border-transparent'
                            : isCompleted
                              ? 'border-[#138808]'
                              : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {/* Dot (centered on border with no clipping) */}
                        <div className={`absolute -left-[13px] top-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shadow-sm ${
                          isCompleted
                            ? 'bg-[#138808] text-white'
                            : isInProgress
                              ? 'bg-blue-600 text-white animate-pulse'
                              : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                        }`}>
                          {isCompleted ? (
                            <span className="material-symbols-outlined text-sm">check</span>
                          ) : (
                            <span>{idx + 1}</span>
                          )}
                        </div>

                        <div className="bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 rounded-xl p-3">
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">{step.department}</h4>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              isCompleted
                                ? 'bg-green-500/10 text-green-600'
                                : isInProgress
                                  ? 'bg-blue-500/10 text-blue-600'
                                  : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                            }`}>
                              {step.status}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-600 dark:text-gray-300 mb-2 leading-relaxed">{step.actionRequired}</p>

                          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 pt-2 border-t border-black/5 dark:border-white/5">
                            <div>Officer: <strong className="text-slate-800 dark:text-gray-200">{step.assignedOfficer}</strong></div>
                            <div className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-xs text-amber-500">schedule</span>
                              SLA: {step.slaDeadline}
                            </div>
                          </div>

                          {step.notes && (
                            <p className="text-[10px] text-[#138808] bg-[#138808]/10 p-2 rounded-lg border border-[#138808]/20 mt-2 italic">
                              "{step.notes}"
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                <a
                  href="/track"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 rounded-xl text-xs font-bold text-slate-700 dark:text-gray-300 flex items-center gap-1 transition"
                >
                  <span className="material-symbols-outlined text-sm text-[#138808]">open_in_new</span>
                  Open /track Portal
                </a>
                <button
                  onClick={() => setTrackingModalRecord(null)}
                  className="flex-1 py-2 bg-[#138808] hover:bg-[#0f6c06] text-white rounded-xl text-xs font-bold transition shadow-sm"
                >
                  Close Progress View
                </button>
              </div>

            </div>
          </div>
        )}


      </div>
    </div>
  );
}


