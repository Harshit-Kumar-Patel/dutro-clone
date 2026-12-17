import type { StoredFile } from '../lib/files';
import { DEPARTMENTS } from './companies';
import { daysAgo, pick, rng } from '../lib/util';

/* ---------- Vendors ---------- */
export interface Vendor {
  id: string;
  name: string;
  department: string;
  website?: string;
  notes?: string;
  documents: string[];
  risk: 'Not Assessed' | 'Low' | 'Medium' | 'High';
  updatedAt: string;
  /** Field values of the vendor detail sections, keyed "Section › Field". */
  details?: Record<string, string>;
  /** Stored files for uploaded legal documents, keyed by document type. */
  files?: Record<string, StoredFile>;
  /** Evidence items linked to this vendor (names). */
  evidence?: string[];
}

export const VENDORS: Vendor[] = [
  { id: 'v1', name: 'Ledgerline Accounting', department: 'Finance', documents: [], risk: 'Not Assessed', updatedAt: '2026-07-10', details: { 'Service Provided': 'Payroll processing', Industry: 'Financial Services', Geography: 'India, Mumbai', 'Country of Incorporation': 'India', 'Employee Count': '201 - 1000', 'Vendor Role': 'Processor', 'Vendor Description': 'Outsourced accounting and payroll bureau.', 'Has DPO?': 'No', 'Data Subjects': 'Employees', 'Data Categories': 'Identity, Employment', 'Data Elements': 'Full Name, Employee ID, Salary', 'Purpose of Processing': 'Monthly payroll and statutory filings', 'Volume of Data Subjects': '1,000-10,000', 'Frequency of Data Sharing': 'Monthly', 'Data Sharing Mechanism': 'SFTP', 'Certifications Obtained': 'ISO/IEC 27001', 'Incident Response Plan': 'Yes', 'Data Breach in last 12 months': 'No', 'Data Processing Agreement (DPA)': 'In negotiation' } },
  { id: 'v2', name: 'Cloudnest Hosting', department: '', documents: [], risk: 'Not Assessed', updatedAt: '2026-11-25' },
  { id: 'v3', name: 'Verifirst Screening', department: '', documents: [], risk: 'Not Assessed', updatedAt: '2026-11-25' },
];

/* ---------- Evidence ---------- */
export interface EvidenceFolder {
  id: string;
  name: string;
  owner: string;
  updatedAt: string;
  items: number;
}

export const EVIDENCE_FOLDERS: EvidenceFolder[] = DEPARTMENTS.map((d, i) => ({
  id: `ef-${d.id}`,
  name: d.name,
  owner: d.owner,
  updatedAt: daysAgo(i * 3 + 1),
  items: 0,
}));

export const EVIDENCE_KPIS = { total: 19, verified: 11, pending: 5, expiringSoon: 2, expired: 1 };

/* ---------- Gaps ---------- */
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export interface Gap {
  id: string;
  title: string;
  source: 'Business Process' | 'VPA' | 'Discovery' | 'Website';
  department: string;
  severity: Severity;
  status: 'Open' | 'In Progress' | 'Closed' | 'Accepted' | 'Partially Closed';
  owner: string;
  actions?: ActionItem[];
  description?: string;
  /** Missing, Compliance, Process or Documentation. */
  gapType?: string;
  /** The business process, website or VPA the gap was found in. */
  sourceDetail?: string;
  ownerSubtitle?: string;
  dueDate?: string;
  /** Risk left after remediation. */
  residualRisk?: string;
  /** Applicable law / article, comma-separated. */
  law?: string;
  controls?: string;
  evidence?: string[];
  createdAt?: string;
}

export const GAP_TYPES = ['Missing', 'Compliance', 'Process', 'Documentation'] as const;
export const GAP_LAWS = ['Mexico LFPDPPP 2025', 'California CCPA 2018', 'Indian DPDP Rules 2025', 'Indian DPDPA 2023', 'California CPRA 2023'] as const;

/** A remediation step on a gap or risk. */
export interface ActionItem {
  id: string;
  title: string;
  owner: string;
  done: boolean;
}

/** The register starts with the gaps accepted from Talent Acquisition's gap analysis (see ropaSeed). */
export const GAPS: Gap[] = [];

export const severityColor: Record<Severity, string> = {
  Critical: 'text-danger',
  High: 'text-warn',
  Medium: 'text-primary',
  Low: 'text-muted',
};

export const gapStatusColor: Record<Gap['status'], string> = {
  Open: 'text-warn',
  'In Progress': 'text-primary',
  Closed: 'text-ok',
  Accepted: 'text-muted',
  'Partially Closed': 'text-ok',
};

/* ---------- Risks (empty for Test Corp, as in the live app) ---------- */
export interface Risk {
  id: string;
  title: string;
  category: string;
  severity: Severity;
  remediation: string;
  status: 'Open' | 'In Remediation' | 'Closed';
  owner: string;
  actions?: ActionItem[];
}
export const RISKS: Risk[] = [];
export const RISK_CATEGORIES = ['Legal', 'Operational', 'Security', 'Vendor', 'Reputational'];

/* ---------- Business processes ---------- */
export interface BusinessProcess {
  id: string;
  name: string;
  department: string;
  owner: string;
  status: 'Active' | 'Draft' | 'Under Review' | 'Archived' | 'Rejected';
  risk: 'Low' | 'Medium' | 'High' | 'Very High' | 'Not Assessed' | 'Incomplete';
  revalidation: string;
  purpose?: string;
  legalBasis?: string;
  dataSubjects?: string;
  dataCategories?: string;
  retention?: string;
  /** Privacy impact assessment answers, saved from the record page. */
  pia?: { necessity: string; risks: string; mitigations: string; outcome: string };
  /** True once the record has been approved at least once (later submits are edits). */
  approvedOnce?: boolean;
}

export const BUSINESS_PROCESSES: BusinessProcess[] = [
  { id: 'bp1', name: 'Employee Benefits Administration', department: 'hr', owner: 'Rohan Mehta', status: 'Active', risk: 'Not Assessed', revalidation: '', approvedOnce: true },
  { id: 'bp2', name: 'Talent Acquisition', department: 'hr', owner: 'Lena Lind', status: 'Active', risk: 'Not Assessed', revalidation: '', approvedOnce: true },
  { id: 'bp3', name: 'Payroll Processing', department: 'finance', owner: 'Lena Lind', status: 'Draft', risk: 'Not Assessed', revalidation: '' },
  { id: 'bp4', name: 'Client Billing', department: 'finance', owner: 'Lena Lind', status: 'Draft', risk: 'Not Assessed', revalidation: '' },
  { id: 'bp5', name: 'Workplace and Operational Administration', department: 'admin', owner: 'Lena Lind', status: 'Draft', risk: 'Not Assessed', revalidation: '' },
  { id: 'bp6', name: 'Facility Access Management', department: 'operations', owner: '', status: 'Draft', risk: 'Not Assessed', revalidation: '' },
];

/* ---------- Discovery questionnaire ---------- */
export const QUESTION_BANK: Record<string, string[]> = {
  Collection: ['Do you collect data from children under 18?', 'Is any data collected offline (paper forms, phone calls)?', 'Do you buy or receive personal data from third parties?'],
  Retention: ['Who approves deleting records before the end of their retention period?', 'Are backups covered by the retention schedule?', 'How is deletion confirmed and logged?'],
  'Data subject rights': ['What is the average time to complete an access request?', 'How do you verify the identity of a requester?', 'Can people withdraw consent as easily as they gave it?'],
  Security: ['Is personal data encrypted at rest and in transit?', 'How often are user access rights reviewed?', 'Is there multi-factor authentication on systems holding personal data?'],
  Transfers: ['Which transfer mechanism covers each international transfer?', 'Has a transfer impact assessment been completed?'],
  'AI & automation': ['Is personal data used to train or fine-tune models?', 'Can a person request human review of an automated decision?'],
};

export const QUESTIONS = [
  'Describe the main activities this department performs that involve personal data.',
  'List every touchpoint where personal data is collected (forms, calls, uploads, integrations).',
  'Which categories of data subjects does the department deal with?',
  'How are data subject requests (access, deletion, correction) received and handled?',
  'What is the retention schedule for each data set, and how is deletion carried out?',
  'Describe the process for reporting and escalating a suspected personal data breach.',
  'Is any personal data transferred outside the country? To where and under which safeguard?',
  'Which vendors or tools receive personal data from this department?',
  'Is AI or automated decision-making used on personal data? Describe the use.',
  'Who has access to the data and how is that access reviewed?',
];

/* ---------- Compliance feed ---------- */
export type Stream = 'ACCESS' | 'RISK' | 'ASSESSMENT' | 'VENDOR' | 'EVIDENCE' | 'POLICY';
export type Significance = 'High' | 'Medium' | 'Low';
export interface FeedEntry {
  id: string;
  actor: string;
  actorRole: string;
  stream: Stream;
  significance: Significance;
  outcome: 'Success' | 'Rejected' | 'Pending';
  text: string;
  at: string;
}

const ACTORS: [string, string][] = [
  ['Maya Fischer', 'program owner'],
  ['Jonas Silva', 'dept owner'],
  ['Lena Lind', 'dept POC'],
  ['Sofia Moreau', 'consultant'],
  ['Ravi Tanaka', 'customer'],
  ['Dana Okafor', 'dpo'],
  ['Alex Morgan', 'super admin'],
];

const TEMPLATES: [Stream, Significance, (a: string) => string][] = [
  ['ACCESS', 'Medium', (a) => `${a} changed a teammate's role to consultant`],
  ['RISK', 'High', (a) => `${a} recorded a medium-severity compliance gap: "Retention schedule missing"`],
  ['ASSESSMENT', 'Low', (a) => `${a} answered 3 questions in the HR privacy questionnaire`],
  ['VENDOR', 'Medium', (a) => `${a} uploaded a DPA for Cloudnest Hosting`],
  ['EVIDENCE', 'Low', (a) => `${a} verified evidence "Access review Q3" in Operations`],
  ['POLICY', 'Medium', (a) => `${a} moved "Data Storage Policy" to In Review`],
  ['ACCESS', 'Low', (a) => `${a} was assigned to Test Corp`],
  ['RISK', 'High', (a) => `${a} raised the severity of GAP-002 to High`],
];

const r = rng(99);
export const FEED: FeedEntry[] = Array.from({ length: 116 }, (_, i) => {
  const [stream, significance, fn] = pick(r, TEMPLATES);
  const [actor, actorRole] = pick(r, ACTORS);
  return {
    id: `f-${i}`,
    actor,
    actorRole,
    stream,
    significance,
    outcome: r() < 0.85 ? 'Success' : r() < 0.5 ? 'Rejected' : 'Pending',
    text: fn(actor),
    at: daysAgo(Math.floor(i / 6), (i * 5) % 23),
  };
});

export const significanceBorder: Record<Significance, string> = {
  High: 'border-l-danger',
  Medium: 'border-l-warn',
  Low: 'border-l-line',
};

/* ---------- Policies ---------- */
export interface Policy {
  id: string;
  name: string;
  type: string;
  status: 'Draft' | 'In Review' | 'Pending Approval' | 'Published' | 'Archived';
  version: string;
  audience: 'Internal' | 'External';
  owner: string | null;
  overdueDays?: number;
  scope?: string;
  /** Applicable regulations, e.g. ['GDPR', 'DPDPA']. */
  regulations?: string[];
  nextReview?: string;
  effective?: string;
  approver?: string;
  versions?: { version: string; summary: string; author: string; date: string }[];
  /** The policy text (written by hand or drafted from a template). */
  content?: string;
}

export const POLICIES: Policy[] = [
  { id: 'pol1', name: 'Data Storage Policy', type: 'Privacy Notice', status: 'Published', version: 'v0.1', audience: 'Internal', owner: null, overdueDays: 145 },
  { id: 'pol2', name: 'Privacy Notice', type: 'Privacy Notice', status: 'Draft', version: 'v0.1', audience: 'External', owner: null },
  { id: 'pol3', name: 'Employee Privacy Notice', type: 'Privacy Notice', status: 'Draft', version: 'v0.1', audience: 'Internal', owner: null, overdueDays: 12 },
  { id: 'pol4', name: 'Cookies Storing Policy', type: 'Cookie Policy', status: 'Draft', version: 'v0.1', audience: 'External', owner: null },
];

/* ---------- Minutes of meeting ---------- */
export const MINUTES: { id: string; title: string; date: string; attendees: number }[] = [];

/* ---------------- Approval-related records ---------------- */

/** One evidence file or link inside an Evidence Bank folder. */
export interface EvidenceItem {
  id: string;
  name: string;
  folderId: string;
  kind: 'File' | 'Link';
  /** Record it backs, e.g. "Control 1.2.1" or "Business process: Payroll". Empty when unlinked. */
  linkedTo: string;
  description: string;
  status: 'Pending verification' | 'In review' | 'Verified' | 'Changes requested' | 'Unverified';
  /** Verification steps, oldest first. */
  history?: { action: string; by: string; role: string; at: string; comment?: string }[];
  /** Other records this evidence was linked to with Choose Existing. */
  alsoLinked?: string[];
  /** Who was asked to verify it (Request Verification). */
  reviewer?: string;
  uploadedBy: string;
  updatedAt: string;
  /** Evidence type: Certificate, Policy, Assessment, Report, Log, Contract or Spreadsheet. */
  type?: string;
  /** ISO date the evidence stops being valid. */
  expiry?: string;
  /** Who verified it, e.g. "test-consultant · Nov 17, 2026". */
  verifiedBy?: string;
  /** Uploaded file versions, newest last. `ref` points at the stored bytes (uploads made in this browser). */
  versions?: { file: string; at: string; ref?: StoredFile }[];
  /** The current file's stored bytes, for uploads made in this browser. */
  file?: StoredFile;
  /** The latest review decision on this evidence (set when an approver approves or rejects it). */
  review?: { decision: 'Verified' | 'Changes requested'; by: string; role: string; comment?: string; at: string; file?: string };
}

/** True when the evidence backs this record (directly or through Choose Existing). */
export const isLinked = (e: { linkedTo: string; alsoLinked?: string[] }, linkTo: string) => e.linkedTo === linkTo || !!e.alsoLinked?.includes(linkTo);

export const EVIDENCE_TYPES = ['Certificate', 'Policy', 'Assessment', 'Report', 'Log', 'Contract', 'Spreadsheet'] as const;
export const EVIDENCE_STATUSES = ['Verified', 'Pending', 'In Review', 'Changes Requested', 'Awaiting My Review', 'Expiring Soon', 'Expired', 'Unverified'] as const;

export const EVIDENCE_ITEMS: EvidenceItem[] = [
  { id: 'ev-1', name: 'Access review Q3.pdf', folderId: 'ef-operations', kind: 'File', linkedTo: 'Control 3.16.1', description: 'Quarterly privileged access review', status: 'Verified', uploadedBy: 'Nadia Mensah', updatedAt: '2026-11-18T09:00:00.000Z', type: 'Report', verifiedBy: 'Dana Okafor · Nov 19, 2026' },
  { id: 'ev-2', name: 'Encryption standard.docx', folderId: 'ef-operations', kind: 'File', linkedTo: '', description: 'Encryption at rest standard', status: 'Verified', uploadedBy: 'Nadia Mensah', updatedAt: '2026-11-18T09:00:00.000Z', type: 'Policy', expiry: '2027-11-18', verifiedBy: 'Dana Okafor · Nov 19, 2026' },
  { id: 'ev-3', name: 'Candidate privacy notice', folderId: 'ef-hr', kind: 'Link', linkedTo: 'Business process: Talent Acquisition', description: 'https://intranet.example/hr/notice', status: 'Verified', uploadedBy: 'Lena Lind', updatedAt: '2026-11-13T09:00:00.000Z', type: 'Policy', verifiedBy: 'Dana Okafor · Nov 14, 2026' },
  { id: 'ev-4', name: 'Employee privacy policy.pdf', folderId: 'ef-hr', kind: 'File', linkedTo: '', description: 'Privacy policy shared with all employees', status: 'Pending verification', uploadedBy: 'Rohan Mehta', updatedAt: '2026-11-24T09:00:00.000Z', type: 'Policy', history: [{ action: 'Uploaded', by: 'Rohan Mehta', role: 'Dept POC', at: '2026-11-24T09:00:00.000Z' }] },
  { id: 'ev-5', name: 'Vendor DPA draft.docx', folderId: 'ef-finance', kind: 'File', linkedTo: 'Vendor: Ledgerline Accounting', description: 'Draft data processing agreement', status: 'Pending verification', uploadedBy: 'Ines Novak', updatedAt: '2026-11-25T09:00:00.000Z', type: 'Contract', history: [{ action: 'Uploaded', by: 'Ines Novak', role: 'Dept Owner', at: '2026-11-25T09:00:00.000Z' }] },
];

/** A gap finding raised while assessing a department (Discovery › Department Overview). */
export interface Finding {
  id: string;
  deptId: string;
  title: string;
  status: 'Suggested' | 'Accepted' | 'Removed';
}

export const FINDINGS: Finding[] = [
  { id: 'f-1', deptId: 'hr', title: 'Candidate CVs kept with no retention period', status: 'Suggested' },
  { id: 'f-2', deptId: 'hr', title: 'Background checks run without a documented legal basis', status: 'Accepted' },
  { id: 'f-3', deptId: 'operations', title: 'Admin accounts not reviewed every quarter', status: 'Suggested' },
  { id: 'f-4', deptId: 'finance', title: 'Client invoices kept with no retention period', status: 'Suggested' },
];

/** A control the AI suggested for a department (Discovery › Control Framework). */
export interface AiMapping {
  id: string;
  deptId: string;
  controlId: string;
  title: string;
  status: 'Suggested' | 'Accepted' | 'Removed';
}

export const AI_MAPPINGS: AiMapping[] = [
  { id: 'ai-1', deptId: 'hr', controlId: '2.1.1', title: 'Retention schedule', status: 'Suggested' },
  { id: 'ai-2', deptId: 'hr', controlId: '18.1.1', title: 'Identification of lawful basis per processing activity', status: 'Suggested' },
  { id: 'ai-3', deptId: 'operations', controlId: '3.16.1', title: 'Access control and least privilege', status: 'Suggested' },
  { id: 'ai-4', deptId: 'finance', controlId: '5.2.1', title: 'Data Processing Agreements', status: 'Suggested' },
];

/** Data flow diagram status per department (Discovery › Data Flow Diagrams). */
export interface Dfd {
  /** Department id. */
  id: string;
  status: 'Draft' | 'Under Review' | 'Approved';
  updatedAt: string;
  /** Fingerprint of each process's record when the diagram was sent for approval; a later change makes it stale. */
  snapshot?: Record<string, string>;
}

/** A self-registered account waiting for an Enterprise Admin. */
export interface Signup {
  id: string;
  name: string;
  email: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  at: string;
}

/** Remediation steps seeded on every gap so "Mark completed" can be tried. */
export function seedActions(prefix: string, owner: string): ActionItem[] {
  return [
    { id: `${prefix}-a1`, title: 'Document the fix and agree it with the owner', owner, done: false },
    { id: `${prefix}-a2`, title: 'Upload evidence that the fix is in place', owner, done: false },
  ];
}
