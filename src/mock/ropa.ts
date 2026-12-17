/**
 * Business process (ROPA) record details and the three Business Process agents:
 * Control Mapping, ROPA Gap Analysis and Privacy Impact Assessment.
 * The agents are simulated: each "run" derives its results from the record, deterministically.
 */
import type { BusinessProcess } from './records';
import { CONTROLS, FRAMEWORKS, type Control } from './controls';
import { deptById } from './companies';
import { rng } from '../lib/util';

/* ---------------- Option lists ---------------- */
export const LAWS = FRAMEWORKS as readonly string[];
export const SUBJECT_COUNTS = ['0-9', '10-49', '50-99', '100-499', '500-999', '1,000-9,999', '10,000-99,999', '100,000+'];
export const YNU = ['Yes', 'No', 'Unknown'] as const;
export const ENTITY_ROLES = ['Data Fiduciary', 'Controller', 'Joint Controller', 'Processor', 'Sub-processor', 'Significant Data Fiduciary'];
export const ROLE_JUSTIFICATIONS = ['Decides the purpose', 'Decides the means', 'Acts on instructions', 'Owns the system', 'Contractual obligation'];
export const SUBJECT_CATEGORIES = ['Employees', 'Job applicants', 'Contractors', 'Customers', 'Prospects', 'Website visitors', 'Vendors', 'Dependants', 'Children'];
export const DATA_CATEGORIES = ['Identity', 'Contact', 'Financial', 'Employment', 'Education', 'Health', 'Biometric', 'Government ID', 'Online identifiers', 'Behavioural'];
export const ELEMENTS: [string, string][] = [
  ['Full Name', 'Identity'],
  ['Email Address', 'Contact'],
  ['Phone Number', 'Contact'],
  ['Home Address', 'Contact'],
  ['Date of Birth', 'Identity'],
  ['Government ID Number', 'Government ID'],
  ['Photograph', 'Biometric'],
  ['Bank Account Details', 'Financial'],
  ['Salary', 'Financial'],
  ['Tax Identifier', 'Government ID'],
  ['CV / Resume', 'Employment'],
  ['Employment History', 'Employment'],
  ['Education History', 'Education'],
  ['Background Check Result', 'Employment'],
  ['Emergency Contact', 'Contact'],
  ['Health Information', 'Health'],
  ['IP Address', 'Online identifiers'],
  ['Device ID', 'Online identifiers'],
  ['Cookie ID', 'Online identifiers'],
  ['Purchase History', 'Behavioural'],
  ['Support Tickets', 'Behavioural'],
];
export const categoryOf = (el: string) => ELEMENTS.find(([e]) => e === el)?.[1] ?? 'Other';
export const SOURCES = ['Directly from the data subject', 'Recruitment agency', 'Previous employer', 'Public sources', 'Another department', 'Vendor', 'Website forms'];
export const MODES = ['Online form', 'Email', 'Paper form', 'Phone call', 'Mobile app', 'API integration', 'In person'];
export const LEGAL_BASES = ['Consent', 'Contract', 'Legal obligation', 'Legitimate interests', 'Legitimate use (DPDPA s.7)', 'Vital interests', 'Public task', 'Not determined'];
export const STORAGE_MECHANISMS = ['Manual deletion', 'Automated deletion', 'Anonymisation', 'Archival then deletion', 'Not defined'];
export const AUTOMATION = ['Fully automated', 'Partly automated', 'Manual', 'Not defined'];
export const PERIOD_UNITS = ['Days', 'Months', 'Years'];
export const TRANSFER_MECHANISMS = ['Shared drive', 'Email', 'API', 'SFTP', 'Internal system access', 'Paper'];
export const FREQUENCIES = ['One-time', 'Continuous', 'Daily', 'Weekly', 'Monthly', 'Yearly', 'Other'];
export const COUNTRIES = ['India', 'United States', 'United Kingdom', 'Germany', 'Ireland', 'Singapore', 'Mexico', 'Netherlands'];
export const SAFEGUARDS = ['Standard Contractual Clauses', 'Binding Corporate Rules', 'Adequacy decision', 'Consent', 'Intra-group agreement', 'None'];
export const VENDOR_ROLES = ['Processor', 'Sub-processor', 'Controller', 'Joint Controller'];
export const ENCRYPTION = ['Yes', 'Partial', 'No', 'Unknown'];
export const PROTOCOLS = ['AES-256', 'TLS 1.2', 'TLS 1.3', 'Field-level encryption', 'Disk encryption'];
export const TRAINING = ['Annual privacy training', 'Induction training', 'Role-based training', 'Phishing simulations'];
export const POLICIES = ['Information Security Policy', 'Data Retention Policy', 'Acceptable Use Policy', 'Access Control Policy', 'Incident Response Plan'];
export const ACCESS_GOVERNANCE = ['Role-based access with periodic review', 'Role-based access, no review', 'Shared accounts', 'Not defined'];

/* ---------------- Record sections ---------------- */
export interface StorageRow {
  id: string;
  name: string;
  elements: string[];
  retentionDefined: string;
  period: string;
  unit: string;
  reason: string;
  deleteAfter: string;
  mechanism: string;
  automation: string;
}
export interface VendorTransferRow {
  id: string;
  vendor: string;
  role: string;
  purpose: string;
  elements: string[];
  mechanism: string;
  frequency: string;
}
export interface InventoryEntry {
  edited?: boolean;
  status?: 'Yes' | 'No' | 'Partial';
  subjects?: string[];
  purpose?: string;
  legalBasis?: string;
  source?: string;
  storage?: string;
  retention?: string;
  encRest?: string;
  encTransit?: string;
}
export interface RopaRecord {
  /** The business process id. */
  id: string;
  description: string;
  subjectCount: string;
  aiUsage: string;
  laws: string[];
  entities: { name: string; type: string; role: string; justification: string[]; note: string }[];
  subjectCategories: string[];
  dataCategories: string[];
  elements: string[];
  purpose: string;
  sources: string[];
  modes: string[];
  /** Legal basis per law. */
  legalBasis: Record<string, string>;
  storage: StorageRow[];
  receivedFrom: string;
  interDept: { enabled: string; departments: string[]; purpose: string; elements: string[]; mechanism: string; frequency: string };
  crossBorder: { enabled: string; countries: string[]; region: string; purpose: string; elements: string[]; mechanism: string; safeguards: string; frequency: string };
  vendorTransfer: { enabled: string; vendors: VendorTransferRow[]; crossBorder: string };
  security: { encRest: string; encTransit: string; encryptedElements: string[]; protocols: string[]; training: string[]; trainingOther: string; policies: string[]; accessGovernance: string; vendorManagement: string };
  inventory: Record<string, InventoryEntry>;
}

export const emptyRopa = (id: string): RopaRecord => ({
  id,
  description: '',
  subjectCount: '',
  aiUsage: 'Unknown',
  laws: [],
  entities: [],
  subjectCategories: [],
  dataCategories: [],
  elements: [],
  purpose: '',
  sources: [],
  modes: [],
  legalBasis: {},
  storage: [],
  receivedFrom: '',
  interDept: { enabled: 'No', departments: [], purpose: '', elements: [], mechanism: '', frequency: '' },
  crossBorder: { enabled: 'No', countries: [], region: '', purpose: '', elements: [], mechanism: '', safeguards: '', frequency: '' },
  vendorTransfer: { enabled: 'No', vendors: [], crossBorder: 'No' },
  security: { encRest: '', encTransit: '', encryptedElements: [], protocols: [], training: [], trainingOther: '', policies: [], accessGovernance: '', vendorManagement: '' },
  inventory: {},
});

/** Share of the record that is filled in. "No" answers count as complete. */
export function ropaProgress(p: BusinessProcess, r: RopaRecord): number {
  const checks = [
    !!p.name && p.name !== 'Untitled business process',
    !!p.owner && p.owner !== '—',
    !!r.description,
    !!r.subjectCount,
    r.aiUsage !== 'Unknown',
    r.laws.length > 0,
    r.entities.length > 0,
    r.subjectCategories.length > 0,
    r.dataCategories.length > 0,
    r.elements.length > 0,
    !!r.purpose,
    r.sources.length > 0,
    r.modes.length > 0,
    r.laws.length > 0 && r.laws.every((l) => r.legalBasis[l] && r.legalBasis[l] !== 'Not determined'),
    r.storage.length > 0,
    !!r.interDept.enabled,
    r.vendorTransfer.enabled === 'No' || r.vendorTransfer.vendors.length > 0,
    !!r.security.encRest,
    !!r.security.encTransit,
    !!r.security.accessGovernance,
    r.elements.length > 0 && r.elements.every((e) => r.inventory[e]?.status === 'Yes' || r.inventory[e]?.status === 'No'),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

/* ---------------- Seed records ---------------- */
const store = (id: string, name: string, elements: string[], period: string, unit: string, extra: Partial<StorageRow> = {}): StorageRow => ({
  id,
  name,
  elements,
  retentionDefined: period ? 'Yes' : 'No',
  period,
  unit: period ? unit : '',
  reason: period ? 'Statutory record-keeping requirement' : '',
  deleteAfter: period ? 'Yes' : 'Unknown',
  mechanism: period ? 'Manual deletion' : 'Not defined',
  automation: period ? 'Manual' : 'Not defined',
  ...extra,
});

type Seed = Partial<RopaRecord>;
const SEEDS: Record<string, Seed> = {
  bp1: {
    description: 'Enrols employees and their dependants in health insurance, retirement and other benefit plans, and handles claims and changes during the year.',
    subjectCount: '100-499',
    aiUsage: 'No',
    laws: ['Indian DPDPA 2023', 'Mexico LFPDPPP 2025'],
    entities: [{ name: 'Client Co', type: 'Parent Entity', role: 'Data Fiduciary', justification: ['Decides the purpose', 'Decides the means'], note: 'Employer and plan sponsor.' }],
    subjectCategories: ['Employees', 'Dependants'],
    dataCategories: ['Identity', 'Contact', 'Financial', 'Health', 'Government ID'],
    elements: ['Full Name', 'Email Address', 'Phone Number', 'Home Address', 'Date of Birth', 'Government ID Number', 'Bank Account Details', 'Emergency Contact', 'Photograph'],
    purpose: 'To enrol employees and dependants in benefit plans and administer claims and contributions.',
    sources: ['Directly from the data subject'],
    modes: ['Online form', 'Email'],
    legalBasis: { 'Indian DPDPA 2023': 'Legitimate use (DPDPA s.7)', 'Mexico LFPDPPP 2025': 'Contract' },
    storage: [store('s1', 'HRMS', ['Full Name', 'Email Address', 'Phone Number', 'Home Address', 'Date of Birth', 'Emergency Contact', 'Photograph'], '7', 'Years'), store('s2', 'Benefits portal', ['Full Name', 'Bank Account Details', 'Government ID Number'], '8', 'Years', { mechanism: 'Automated deletion', automation: 'Fully automated' })],
    receivedFrom: 'Talent Acquisition',
    interDept: { enabled: 'Yes', departments: ['finance', 'admin'], purpose: 'Benefit deductions in payroll and plan administration', elements: ['Full Name', 'Email Address', 'Bank Account Details'], mechanism: 'Internal system access', frequency: 'Monthly' },
    crossBorder: { enabled: 'No', countries: [], region: '', purpose: '', elements: [], mechanism: '', safeguards: '', frequency: '' },
    vendorTransfer: { enabled: 'Yes', vendors: [{ id: 'vt1', vendor: 'Cloudnest Hosting', role: 'Processor', purpose: 'Hosting of the benefits portal', elements: ['Full Name', 'Bank Account Details', 'Government ID Number'], mechanism: 'API', frequency: 'Continuous' }], crossBorder: 'No' },
    security: { encRest: 'Yes', encTransit: 'Yes', encryptedElements: ['Bank Account Details', 'Government ID Number'], protocols: ['AES-256', 'TLS 1.3'], training: ['Annual privacy training', 'Induction training'], trainingOther: '', policies: ['Information Security Policy', 'Access Control Policy'], accessGovernance: 'Role-based access with periodic review', vendorManagement: 'Yes' },
  },
  bp2: {
    description: 'Sources, screens and interviews candidates for open roles, runs background checks on finalists and keeps a talent pool of past applicants.',
    subjectCount: '1,000-9,999',
    aiUsage: 'Yes',
    laws: ['Indian DPDPA 2023', 'California CCPA 2018', 'Mexico LFPDPPP 2025'],
    entities: [
      { name: 'Client Co', type: 'Parent Entity', role: 'Data Fiduciary', justification: ['Decides the purpose'], note: '' },
      { name: 'Client Co US', type: 'Subsidiary', role: 'Controller', justification: ['Decides the purpose', 'Owns the system'], note: 'Hires for US roles.' },
    ],
    subjectCategories: ['Job applicants'],
    dataCategories: ['Identity', 'Contact', 'Employment', 'Education'],
    elements: ['Full Name', 'Email Address', 'Phone Number', 'CV / Resume', 'Employment History', 'Education History', 'Background Check Result'],
    purpose: 'To assess candidates for open roles and contact suitable applicants about future vacancies.',
    sources: ['Directly from the data subject', 'Recruitment agency'],
    modes: ['Online form', 'Email'],
    legalBasis: { 'Indian DPDPA 2023': 'Not determined', 'California CCPA 2018': 'Not determined', 'Mexico LFPDPPP 2025': 'Not determined' },
    storage: [store('s1', 'Applicant tracking system', ['Full Name', 'Email Address', 'Phone Number', 'CV / Resume', 'Employment History', 'Education History'], '', ''), store('s2', 'Shared drive', ['Background Check Result'], '11', 'Years', { deleteAfter: 'Unknown', mechanism: 'Not defined', automation: 'Not defined' })],
    receivedFrom: '',
    interDept: { enabled: 'No', departments: [], purpose: '', elements: [], mechanism: '', frequency: '' },
    crossBorder: { enabled: 'Yes', countries: ['United States'], region: 'North America', purpose: 'Hiring managers in the US review shortlisted candidates', elements: ['Full Name', 'CV / Resume'], mechanism: 'Internal system access', safeguards: 'None', frequency: 'Weekly' },
    vendorTransfer: { enabled: 'Yes', vendors: [{ id: 'vt1', vendor: 'Verifirst Screening', role: 'Processor', purpose: 'Background verification', elements: ['Full Name', 'Employment History', 'Background Check Result'], mechanism: 'Email', frequency: 'Weekly' }], crossBorder: 'Yes' },
    security: { encRest: 'No', encTransit: 'Partial', encryptedElements: [], protocols: ['TLS 1.2'], training: ['Induction training'], trainingOther: '', policies: ['Acceptable Use Policy'], accessGovernance: 'Role-based access, no review', vendorManagement: 'Unknown' },
  },
  bp3: {
    description: 'Calculates monthly salaries, statutory deductions and reimbursements, and files payroll tax returns.',
    subjectCount: '100-499',
    aiUsage: 'No',
    laws: ['Indian DPDPA 2023'],
    entities: [{ name: 'Client Co', type: 'Parent Entity', role: 'Data Fiduciary', justification: ['Decides the purpose', 'Decides the means'], note: '' }],
    subjectCategories: ['Employees'],
    dataCategories: ['Identity', 'Financial', 'Government ID'],
    elements: ['Full Name', 'Bank Account Details', 'Salary', 'Tax Identifier'],
    purpose: 'To pay employees and meet tax and social security obligations.',
    sources: ['Another department'],
    modes: ['API integration'],
    legalBasis: { 'Indian DPDPA 2023': 'Legal obligation' },
    storage: [store('s1', 'Payroll system', ['Full Name', 'Bank Account Details', 'Salary', 'Tax Identifier'], '8', 'Years')],
    receivedFrom: 'Employee Benefits Administration',
    vendorTransfer: { enabled: 'Yes', vendors: [{ id: 'vt1', vendor: 'Ledgerline Accounting', role: 'Processor', purpose: 'Payroll tax filing', elements: ['Full Name', 'Salary', 'Tax Identifier'], mechanism: 'API', frequency: 'Monthly' }], crossBorder: 'No' },
    security: { encRest: 'Yes', encTransit: 'Yes', encryptedElements: ['Bank Account Details', 'Salary'], protocols: ['AES-256', 'TLS 1.2'], training: ['Role-based training'], trainingOther: '', policies: ['Information Security Policy', 'Data Retention Policy'], accessGovernance: 'Role-based access with periodic review', vendorManagement: 'Yes' },
  },
  bp4: {
    description: 'Raises invoices to clients, records payments and follows up on overdue accounts.',
    subjectCount: '1,000-9,999',
    aiUsage: 'No',
    laws: ['Indian DPDPA 2023', 'California CCPA 2018'],
    subjectCategories: ['Customers'],
    dataCategories: ['Identity', 'Contact', 'Financial'],
    elements: ['Full Name', 'Email Address', 'Phone Number', 'Bank Account Details', 'Purchase History'],
    purpose: 'To bill clients for services and collect payment.',
    sources: ['Directly from the data subject'],
    modes: ['Email', 'API integration'],
    legalBasis: { 'Indian DPDPA 2023': 'Legitimate use (DPDPA s.7)', 'California CCPA 2018': 'Not determined' },
    storage: [store('s1', 'Billing system', ['Full Name', 'Email Address', 'Phone Number', 'Bank Account Details', 'Purchase History'], '', '')],
    vendorTransfer: { enabled: 'Yes', vendors: [{ id: 'vt1', vendor: 'Ledgerline Accounting', role: 'Processor', purpose: 'Bookkeeping and reconciliation', elements: ['Full Name', 'Bank Account Details', 'Purchase History'], mechanism: 'API', frequency: 'Daily' }], crossBorder: 'No' },
    security: { encRest: 'Yes', encTransit: 'Yes', encryptedElements: ['Bank Account Details'], protocols: ['TLS 1.2'], training: [], trainingOther: '', policies: [], accessGovernance: 'Role-based access, no review', vendorManagement: 'Unknown' },
  },
  bp5: {
    description: 'Manages office services, visitor logs, travel bookings and company assets for staff.',
    subjectCount: '100-499',
    aiUsage: 'No',
    laws: ['Indian DPDPA 2023'],
    subjectCategories: ['Employees', 'Vendors'],
    dataCategories: ['Identity', 'Contact'],
    elements: ['Full Name', 'Email Address', 'Phone Number'],
    purpose: 'To run day-to-day office operations.',
    sources: ['Directly from the data subject'],
    modes: ['Online form'],
  },
};

/** Fills the inventory for every element from the record's other sections. */
export function deriveInventory(r: RopaRecord): Record<string, InventoryEntry> {
  const out: Record<string, InventoryEntry> = {};
  for (const el of r.elements) {
    const prev = r.inventory[el];
    if (prev?.edited) {
      out[el] = prev;
      continue;
    }
    const st = r.storage.find((s) => s.elements.includes(el));
    const enc = r.security.encryptedElements.includes(el);
    const complete = !!(r.purpose && st && st.period);
    out[el] = {
      status: complete ? 'Yes' : undefined,
      subjects: r.subjectCategories,
      purpose: r.purpose,
      legalBasis: Object.values(r.legalBasis)[0] ?? '',
      source: r.sources[0] ?? '',
      storage: st?.name ?? '',
      retention: st?.period ? `${st.period} ${st.unit.toLowerCase()}` : '',
      encRest: enc ? 'Yes' : r.security.encRest,
      encTransit: r.security.encTransit,
    };
  }
  return out;
}

export function seedRopa(processes: BusinessProcess[]): RopaRecord[] {
  return processes.map((p) => {
    const r = { ...emptyRopa(p.id), ...SEEDS[p.id] };
    return { ...r, inventory: deriveInventory(r) };
  });
}

/* ---------------- Agent 1: Control Mapping ---------------- */
export interface BpControl {
  id: string;
  processId: string;
  controlId: string;
  why: string;
  laws: string[];
  status: 'Pending' | 'Accepted' | 'Removed';
  manual?: boolean;
  by?: string;
  role?: string;
  at?: string;
  note?: string;
}

export const controlKey = (c: Pick<Control, 'id' | 'category'>) => `${c.category}::${c.id}`;
export const findControl = (controls: Control[], key: string) => controls.find((c) => controlKey(c) === key);

const WHY: Record<string, (p: BusinessProcess, r: RopaRecord) => string> = {
  Governance: (p) => `${p.name} needs a named owner and documented accountability for the personal data it handles.`,
  Retention: (p, r) => (r.storage.some((s) => !s.period) ? `Some ${p.name} data stores have no retention period, so a schedule must govern how long records are kept.` : `The retention periods recorded for ${p.name} must follow an approved schedule.`),
  Security: (p, r) => `${p.name} holds ${r.elements.slice(0, 2).join(' and ').toLowerCase() || 'personal data'}; encryption at rest is "${r.security.encRest || 'not recorded'}" and in transit "${r.security.encTransit || 'not recorded'}".`,
  Breach: (p) => `A breach involving ${p.name} data must be detected, assessed and reported on time.`,
  Vendor: (_p, r) => `Data is shared with ${r.vendorTransfer.vendors.map((v) => v.vendor).join(', ') || 'third parties'}, which requires due diligence and a processing agreement.`,
  'Data Sharing': (_p, r) => `Data is transferred to ${r.interDept.departments.map((d) => deptById(d)?.name ?? d).join(', ') || 'other parties'}; sharing must be limited to the stated purpose.`,
  'Cross-Border': (_p, r) => `Data is sent to ${r.crossBorder.countries.join(', ') || 'other countries'}, which needs a lawful transfer mechanism.`,
  DPIA: (p, r) => `${p.name} processes ${r.subjectCount || 'an unknown number of'} data subjects${r.aiUsage === 'Yes' ? ' and uses AI' : ''}, so its risk must be assessed.`,
  Special: (_p, r) => `The record includes ${r.dataCategories.filter((c) => ['Health', 'Biometric', 'Government ID', 'Financial'].includes(c)).join(', ').toLowerCase()} data, which needs extra safeguards.`,
  Children: () => 'The process may involve data of minors, which needs verifiable parental consent.',
  Policies: (p) => `Staff running ${p.name} need written procedures for handling personal data.`,
  Cookies: () => 'Online identifiers are collected through cookies or similar technologies.',
  Behavioural: () => 'Usage and behavioural data is collected, which needs transparency and an opt-out.',
  'AI/ML': () => 'The process uses AI or automated decision-making, which needs human review and transparency.',
  Surveillance: () => 'Monitoring of individuals must be proportionate and disclosed.',
  'Data Subject': (p) => `People whose data is in ${p.name} can exercise access, correction and deletion rights.`,
};
const whyFor = (cat: string, p: BusinessProcess, r: RopaRecord) => (Object.entries(WHY).find(([k]) => cat.startsWith(k))?.[1] ?? WHY.Governance!)(p, r);

/** Which control categories apply to a record. */
function relevant(cat: string, r: RopaRecord): boolean {
  if (cat.startsWith('Governance') || cat.startsWith('Retention') || cat.startsWith('Security') || cat.startsWith('Breach') || cat.startsWith('Data Subject') || cat.startsWith('Policies') || cat.startsWith('DPIA')) return true;
  if (cat.startsWith('Vendor')) return r.vendorTransfer.enabled === 'Yes';
  if (cat.startsWith('Data Sharing')) return r.interDept.enabled === 'Yes' || r.vendorTransfer.enabled === 'Yes';
  if (cat.startsWith('Cross-Border')) return r.crossBorder.enabled === 'Yes' || r.vendorTransfer.crossBorder === 'Yes';
  if (cat.startsWith('Special')) return r.dataCategories.some((c) => ['Health', 'Biometric', 'Government ID', 'Financial'].includes(c));
  if (cat.startsWith('Children')) return r.subjectCategories.includes('Children') || r.subjectCategories.includes('Dependants');
  if (cat.startsWith('Cookies') || cat.startsWith('Behavioural')) return r.dataCategories.includes('Online identifiers') || r.dataCategories.includes('Behavioural');
  if (cat.startsWith('AI/ML')) return r.aiUsage === 'Yes';
  if (cat.startsWith('Surveillance')) return r.subjectCategories.includes('Employees');
  return false;
}

export function runControlMapping(p: BusinessProcess, r: RopaRecord, controls: Control[] = CONTROLS): BpControl[] {
  const rand = rng([...p.id].reduce((a, c) => a + c.charCodeAt(0), 0));
  const laws = r.laws.length ? r.laws : [LAWS[0]!];
  return controls
    .filter((c) => c.inScope !== false && relevant(c.category, r) && rand() < 0.75)
    .map((c, i) => ({
      id: `bpc-${p.id}-${i}-${c.id}`,
      processId: p.id,
      controlId: controlKey(c),
      why: whyFor(c.category, p, r),
      laws: (() => { const hit = c.laws.filter((l) => laws.includes(l)); return hit.length ? hit : c.laws.slice(0, 1); })(),
      status: 'Pending' as const,
    }));
}

/* ---------------- Agent 2: ROPA Gap Analysis ---------------- */
export const DIMENSIONS = ['Security Controls', 'Field Completeness', 'Legal Basis Gaps', 'Retention & Deletion', 'Data Transfer Risks', 'Control Framework Coverage', 'Evidence Support', 'Custom Gap'];
export type FindingSeverity = 'High' | 'Medium' | 'Low';
export interface BpFinding {
  id: string;
  processId: string;
  title: string;
  severity: FindingSeverity;
  dimension: string;
  description: string;
  details?: string;
  remediation: string;
  controls: string[];
  regulations: string[];
  status: 'Open' | 'Accepted' | 'Removed';
  custom?: boolean;
  /** Register gap created when the finding was accepted. */
  gapId?: string;
  by?: string;
  at?: string;
  note?: string;
  /** When the analysis that produced it ran. */
  generatedAt?: string;
}

/** Statute text shown in the regulation popover (demo summaries). */
export const STATUTES: Record<string, string> = {
  'IN DPDPA s.4(1)': 'A person may process personal data only for a lawful purpose, with consent or for a legitimate use.',
  'IN DPDPA s.6(1)': 'Consent must be free, specific, informed, unconditional and unambiguous, given by a clear affirmative action.',
  'IN DPDPA s.7': 'Lists the legitimate uses for which personal data may be processed without consent.',
  'IN DPDPA s.8(2)': 'A Data Fiduciary may engage a Data Processor only under a valid contract.',
  'IN DPDPA s.8(5)': 'A Data Fiduciary must protect personal data with reasonable security safeguards to prevent a breach.',
  'IN DPDPA s.8(7)': 'Personal data must be erased once the purpose is no longer served, unless retention is required by law.',
  'IN DPDPA s.16': 'The Central Government may restrict transfers of personal data to notified countries.',
  'US CCPA 1798.100(a)(3)': 'A business must disclose how long it intends to retain each category of personal information.',
  'US CCPA 1798.100(a)': 'A business must inform consumers, at or before collection, of the categories and purposes of collection.',
  'US CCPA 1798.100(d)': 'A business that shares personal information with a third party must enter into an agreement with it.',
  'US CCPA 1798.150': 'Consumers may sue over breaches caused by a failure to keep reasonable security.',
  'MX LFPDPPP Art. 6': 'Controllers must follow the principles of lawfulness, purpose, loyalty, consent, quality, proportionality, information and accountability.',
  'MX LFPDPPP Art. 11': 'Personal data must be deleted once it is no longer needed for the purposes in the privacy notice.',
  'MX LFPDPPP Art. 19': 'Controllers must set and keep administrative, technical and physical security measures for personal data.',
  'MX LFPDPPP Art. 36': 'Transfers to third parties require the privacy notice to say so and the recipient to take on the same obligations.',
  'MX LFPDPPP Art. 15': 'Controllers must make a privacy notice available to data subjects describing what is collected and why.',
  'MX LFPDPPP Art. 14': 'The controller must ensure and be able to show that the principles are respected, including by processors.',
};
const REG = (laws: string[], map: Partial<Record<'IN' | 'US' | 'MX', string[]>>) =>
  [...(laws.some((l) => l.startsWith('Indian')) ? (map.IN ?? []) : []), ...(laws.some((l) => l.startsWith('California')) ? (map.US ?? []) : []), ...(laws.some((l) => l.startsWith('Mexico')) ? (map.MX ?? []) : [])];

const codes = (mapping: BpControl[], controls: Control[], prefix: string) =>
  mapping
    .filter((m) => m.status === 'Accepted' && m.controlId.startsWith(prefix))
    .map((m) => findControl(controls, m.controlId)?.id)
    .filter((x): x is string => !!x)
    .slice(0, 2);

export function runGapAnalysis(p: BusinessProcess, r: RopaRecord, mapping: BpControl[], controls: Control[] = CONTROLS, evidencePending = 0): BpFinding[] {
  const out: Omit<BpFinding, 'id' | 'processId' | 'status'>[] = [];
  const laws = r.laws.length ? r.laws : [LAWS[0]!];
  if (!r.laws.length || r.laws.some((l) => !r.legalBasis[l] || r.legalBasis[l] === 'Not determined'))
    out.push({
      title: 'No Lawful Basis Declared for Any Processing Activity',
      severity: 'High',
      dimension: 'Legal Basis Gaps',
      description: `The record for ${p.name} does not declare a lawful basis for one or more applicable laws, so the processing has no documented justification.`,
      details: `Laws without a basis: ${r.laws.filter((l) => !r.legalBasis[l] || r.legalBasis[l] === 'Not determined').join(', ') || 'no laws selected'}.`,
      remediation: 'Record the lawful basis for each applicable law, and capture consent where no other basis applies.',
      controls: codes(mapping, controls, 'Governance'),
      regulations: REG(laws, { IN: ['IN DPDPA s.4(1)', 'IN DPDPA s.6(1)', 'IN DPDPA s.7'], MX: ['MX LFPDPPP Art. 6'] }),
    });
  const noPeriod = r.storage.filter((s) => !s.period || s.deleteAfter !== 'Yes');
  if (!r.storage.length || noPeriod.length)
    out.push({
      title: 'Indefinite Data Retention and Missing Deletion Mechanisms',
      severity: 'High',
      dimension: 'Retention & Deletion',
      description: `${noPeriod.map((s) => s.name).join(', ') || 'No storage location is recorded, so'} ${noPeriod.length ? 'has no defined retention period or deletion step' : 'retention cannot be assessed'}.`,
      details: 'Data kept without a retention rule grows over time and raises breach impact.',
      remediation: 'Define retention schedules for each store and automate deletion when the period ends.',
      controls: codes(mapping, controls, 'Retention'),
      regulations: REG(laws, { IN: ['IN DPDPA s.8(7)'], US: ['US CCPA 1798.100(a)(3)'], MX: ['MX LFPDPPP Art. 11'] }),
    });
  if (r.security.encRest !== 'Yes' || r.security.encTransit !== 'Yes')
    out.push({
      title: 'Incomplete Encryption of Personal Data',
      severity: r.security.encRest === 'No' ? 'High' : 'Medium',
      dimension: 'Security Controls',
      description: `Encryption at rest is "${r.security.encRest || 'not recorded'}" and in transit "${r.security.encTransit || 'not recorded'}".`,
      remediation: 'Enable AES-256 encryption at rest and TLS 1.2+ in transit for every store holding this data.',
      controls: codes(mapping, controls, 'Security'),
      regulations: REG(laws, { IN: ['IN DPDPA s.8(5)'], US: ['US CCPA 1798.150'], MX: ['MX LFPDPPP Art. 19'] }),
    });
  if ((r.crossBorder.enabled === 'Yes' && (!r.crossBorder.safeguards || r.crossBorder.safeguards === 'None')) || (r.vendorTransfer.enabled === 'Yes' && r.security.vendorManagement !== 'Yes'))
    out.push({
      title: 'Unhedged Cross-Border Transfer and Incomplete Processor Governance',
      severity: 'Medium',
      dimension: 'Data Transfer Risks',
      description: `Data goes to ${[...r.crossBorder.countries, ...r.vendorTransfer.vendors.map((v) => v.vendor)].join(', ') || 'third parties'} without a recorded safeguard or vendor assurance.`,
      remediation: `Document the transfer mechanism and sign a processing agreement with ${r.vendorTransfer.vendors[0]?.vendor ?? 'each processor'}.`,
      controls: [...codes(mapping, controls, 'Cross-Border'), ...codes(mapping, controls, 'Vendor')].slice(0, 2),
      regulations: REG(laws, { IN: ['IN DPDPA s.8(2)', 'IN DPDPA s.16'], US: ['US CCPA 1798.100(d)'], MX: ['MX LFPDPPP Art. 14', 'MX LFPDPPP Art. 36'] }),
    });
  if (!p.owner || p.owner === '—' || !r.description || !r.purpose || !r.subjectCount)
    out.push({
      title: 'Missing Processing Owner or Core Record Fields',
      severity: 'Medium',
      dimension: 'Field Completeness',
      description: 'The record is missing one or more of: owner, description, purpose, number of data subjects.',
      remediation: 'Complete the Details and Data Subjects sections of the record.',
      controls: [],
      regulations: REG(laws, { MX: ['MX LFPDPPP Art. 15'], US: ['US CCPA 1798.100(a)'] }),
    });
  if (r.subjectCategories.includes('Job applicants') && r.legalBasis[laws[0]!] !== 'Consent')
    out.push({
      title: 'Mismatched Legal Basis for Prospective Candidate Processing',
      severity: 'Medium',
      dimension: 'Legal Basis Gaps',
      description: 'Past applicants are kept in a talent pool for future roles without consent for that purpose.',
      remediation: 'Capture applicant consent before keeping CVs for future vacancies.',
      controls: [],
      regulations: REG(laws, { IN: ['IN DPDPA s.6(1)', 'IN DPDPA s.7'], US: ['US CCPA 1798.100(a)'] }),
    });
  if (!mapping.some((m) => m.status === 'Accepted'))
    out.push({
      title: 'No Accepted Controls for This Process',
      severity: 'Low',
      dimension: 'Control Framework Coverage',
      description: 'No suggested control has been accepted yet, so findings cannot be checked against the framework.',
      remediation: 'Review the Control Mapping and accept the controls that apply.',
      controls: [],
      regulations: [],
    });
  if (evidencePending > 0)
    out.push({
      title: 'Contradictory and Pending Evidence Attachment',
      severity: 'Low',
      dimension: 'Evidence Support',
      description: `${evidencePending} evidence file${evidencePending === 1 ? ' is' : 's are'} attached to this record but not yet verified.`,
      remediation: 'Verify or replace the pending evidence in the Evidence Bank.',
      controls: [],
      regulations: [],
    });
  const now = new Date().toISOString();
  return out.map((f, i) => ({ ...f, id: `bpf-${p.id}-${i}-${Date.now().toString(36)}`, processId: p.id, status: 'Open' as const, generatedAt: now }));
}

export function executiveSummary(p: BusinessProcess, findings: BpFinding[]): string {
  const live = findings.filter((f) => f.status !== 'Removed');
  const high = live.filter((f) => f.severity === 'High').length;
  if (!live.length) return `No gaps were found for ${p.name}. The record, accepted controls and evidence are consistent.`;
  return `${p.name} has ${live.length} finding${live.length === 1 ? '' : 's'}${high ? `, ${high} of them high severity` : ''}. The main issues are ${live
    .slice(0, 3)
    .map((f) => f.title.toLowerCase())
    .join('; ')}. Address the high-severity items first; accepted findings are tracked in the Gap Analysis register.`;
}

/* ---------------- Agent 3: Privacy Impact Assessment ---------------- */
export const PIA_QUESTIONS = ['Process Overview', 'Controller Role', 'Processing Purpose', 'Data Collected', 'Data Subjects', 'Sources & Recipients', 'Cross-Border Transfer', 'Retention Period', 'Applicable Laws', 'High-Risk Check', 'Consultations'];
export const RISK_LEVELS = ['Low', 'Medium', 'High'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];
export interface PiaRisk {
  id: string;
  name: string;
  severity: RiskLevel | '';
  likelihood: RiskLevel | '';
  impacts: string[];
  threats: string[];
  sources: string[];
  measures: string;
}
export interface Pia {
  /** The business process id. */
  id: string;
  overallRisk: RiskLevel;
  summary: string;
  recommendations: string;
  answers: { answer: string; sources: string[]; notes: string }[];
  p2Summary: string;
  p2Plan: string;
  context: string;
  proportionality: string;
  rights: string;
  measures: string;
  risks: PiaRisk[];
  savedAt?: string;
  p2SavedAt?: string;
}
export const IMPACT_SUGGESTIONS = ['Identity theft', 'Financial loss', 'Discrimination', 'Loss of confidentiality', 'Reputational damage', 'Distress'];
export const THREAT_SUGGESTIONS = ['Unauthorised access', 'Phishing', 'Lost device', 'Misconfigured storage', 'Insider misuse', 'Vendor breach'];
export const SOURCE_SUGGESTIONS = ['External attacker', 'Employee', 'Vendor staff', 'Malware', 'Human error'];
const RISK_NAMES = ['Illegitimate access to data', 'Unwanted modification of data', 'Disappearance of data', 'Excessive collection of data', 'Unlawful sharing of data'];

export function runPia(p: BusinessProcess, r: RopaRecord, findings: BpFinding[]): Pia {
  const live = findings.filter((f) => f.status !== 'Removed');
  const high = live.some((f) => f.severity === 'High') || r.aiUsage === 'Yes' || r.dataCategories.some((c) => ['Health', 'Biometric'].includes(c));
  const dept = deptById(p.department)?.name ?? p.department;
  const ent = r.entities[0];
  const a = (answer: string, sources: string[]) => ({ answer, sources, notes: '' });
  const answers = [
    a(`${p.name} is run by the ${dept} department. ${r.description || 'No description has been recorded.'}`, ['bp.name', 'bp.description', 'bp.department']),
    a(ent ? `${ent.name} acts as ${ent.role}${r.entities.length > 1 ? `; ${r.entities.slice(1).map((e) => `${e.name} as ${e.role}`).join(', ')}` : ''}.` : 'No controller or processor entity is recorded.', ['bp.entities']),
    a(r.purpose || 'No processing purpose is recorded.', ['bp.processingPurpose']),
    a(r.elements.length ? `${r.elements.length} data elements: ${r.elements.join(', ')}.` : 'No data elements are recorded.', ['bp.dataElements', 'bp.dataCategories']),
    a(r.subjectCategories.length ? `${r.subjectCategories.join(', ')} (${r.subjectCount || 'volume not recorded'}).` : 'No data subjects are recorded.', ['bp.dataSubjects', 'bp.subjectCount']),
    a(`Sources: ${r.sources.join(', ') || 'not recorded'}. Recipients: ${[...r.interDept.departments.map((d) => deptById(d)?.name ?? d), ...r.vendorTransfer.vendors.map((v) => v.vendor)].join(', ') || 'none recorded'}.`, ['bp.sources', 'bp.interDepartmentTransfer', 'bp.vendorTransfer']),
    a(r.crossBorder.enabled === 'Yes' ? `Data is transferred to ${r.crossBorder.countries.join(', ')} under ${r.crossBorder.safeguards || 'no recorded safeguard'}.` : 'No documented cross-border transfer.', ['bp.crossBorder']),
    a(r.storage.some((s) => s.period) ? r.storage.map((s) => `${s.name}: ${s.period ? `${s.period} ${s.unit.toLowerCase()}` : 'not defined'}`).join('; ') + '.' : 'No retention period defined.', ['bp.storage']),
    a(r.laws.join(', ') || 'No applicable laws selected.', ['bp.applicableLaws']),
    a(high ? `High risk: ${[r.aiUsage === 'Yes' && 'uses AI', live.some((f) => f.severity === 'High') && 'has high-severity gaps', r.dataCategories.some((c) => ['Health', 'Biometric'].includes(c)) && 'processes sensitive data'].filter(Boolean).join(', ')}.` : 'No high-risk indicators found.', ['bp.aiUsage', 'gaps']),
    a('No consultation recorded.', ['bp.consultations']),
  ];
  return {
    id: p.id,
    overallRisk: high ? 'High' : live.length ? 'Medium' : 'Low',
    summary: `${p.name} processes personal data of ${r.subjectCategories.join(', ').toLowerCase() || 'unidentified data subjects'} for ${r.purpose ? r.purpose.charAt(0).toLowerCase() + r.purpose.slice(1).replace(/\.$/, '') : 'an undocumented purpose'}. ${live.length} open finding${live.length === 1 ? '' : 's'} affect the assessment.`,
    recommendations: live.length ? live.map((f) => `• ${f.remediation}`).join('\n') : 'No actions needed.',
    answers,
    p2Summary: '',
    p2Plan: '',
    context: '',
    proportionality: '',
    rights: '',
    measures: '',
    risks: RISK_NAMES.map((name, i) => ({ id: `R${i + 1}`, name, severity: '', likelihood: '', impacts: [], threats: [], sources: [], measures: '' })),
  };
}
