import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useAuth } from '../auth/useAuth';
import { DEMO_USERS } from '../mock/users';

/* ---------------- Types (Section 2) ---------------- */

export type Audience = 'Customers' | 'Employees' | 'Applicants' | 'Prospects' | 'Members';
export type JourneyStatus = 'Draft' | 'Active' | 'Paused';
export type PlatformType = 'Website' | 'Mobile app' | 'Email sender' | 'SMS sender';
export type ChannelType = 'WEB' | 'MOBILE' | 'API' | 'IFRAME' | 'EMAIL' | 'SMS';
export type IntegrationMethod = 'Inline or modal SDK' | 'Customer-owned iframe' | 'Headless REST API';
export type ConsentType = 'Standard consent' | 'Explicit consent' | 'Parental consent';
export type DataCategory =
  | 'Identification'
  | 'Contact'
  | 'Financial'
  | 'Health (Sensitive Personal Data)'
  | 'Employment'
  | 'Behavioural'
  | 'Technical Data';
export type VersionStatus = 'Draft' | 'In review' | 'Approved' | 'Published' | 'Retired';
export type LedgerEventType =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CHANGED'
  | 'WITHDRAWN'
  | 'EXPIRED'
  | 'RENEWED'
  | 'SUPERSEDED';
export type LedgerChannel = ChannelType | 'CALL CENTRE' | 'PAPER' | 'IMPORT';
export type ActivityAction =
  | 'Created'
  | 'Amended'
  | 'Submitted for review'
  | 'Approved'
  | 'Rejected'
  | 'Published'
  | 'Activated'
  | 'Paused'
  | 'Imported'
  | 'Retired';
export type ActivityItemType = 'Consent journey' | 'Purpose' | 'Notice' | 'Collection point' | 'Legacy import';

export interface Version<T> {
  number: number;
  status: VersionStatus;
  changeNote: string;
  by: string;
  at: string;
  hash: string;
  snapshot: T;
}

export interface Journey {
  id: string;
  name: string;
  key: string;
  audience: Audience;
  defaultLanguage: string;
  publicKey: string;
  privacyPolicyUrl: string;
  status: JourneyStatus;
  collectionPointIds: string[];
  setupStep: number; // 1-8
  reviewDone: boolean;
  createdAt: string;
}

export interface Platform {
  id: string;
  name: string;
  type: PlatformType;
  url: string;
}

export interface CollectionPointSnapshot {
  name: string;
  platformId: string;
  journeyId: string;
  channel: ChannelType;
  method: IntegrationMethod;
  noticeId: string;
  validityDays: number;
  allowedOrigins: string;
  purposeIds: string[];
}

export interface CollectionPoint extends CollectionPointSnapshot {
  id: string;
  key: string;
  publicKey: string;
  versions: Version<CollectionPointSnapshot>[];
}

export interface NoticeAppearance {
  accent: string;
  surface: string;
  text: string;
  radius: 'Square' | 'Subtle' | 'Soft';
  spacing: 'Comfortable' | 'Compact';
  buttons: 'Solid primary' | 'Outline';
  typeface: 'System sans' | 'Serif' | 'Monospace';
  logoUrl: string;
}

export interface NoticeSnapshot {
  internalName: string;
  title: string;
  shortNotice: string;
  layeredDetails: string;
  policySource: 'Policy Centre' | 'External URL';
  policyUrl: string;
  labels: { accept: string; reject: string; save: string };
  layout: 'Modal' | 'Banner' | 'Inline' | 'Full page';
  appearance: NoticeAppearance;
  purposeIds: string[];
}

export interface Notice extends NoticeSnapshot {
  id: string;
  key: string;
  versions: Version<NoticeSnapshot>[];
}

export interface PurposeSnapshot {
  label: string;
  description: string;
  legalBasis: string;
  consentType: ConsentType;
  processingRetentionDays?: number;
  evidenceRetentionDays: number;
  sensitive: boolean;
  dataElementIds: string[];
  recipientIds: string[];
  whatPersonReceives: string;
  afterWithdrawal: string;
}

export interface Purpose extends PurposeSnapshot {
  id: string;
  key: string;
  source: 'Manual' | 'ROPA';
  ropaActivity?: string;
  versions: Version<PurposeSnapshot>[];
}

export interface DataElement {
  id: string;
  name: string;
  category: DataCategory;
  description: string;
  sensitive: boolean;
  source: 'Global' | 'Company';
}

export interface Recipient {
  id: string;
  name: string;
  country: string;
  privacyUrl: string;
  description: string;
}

export interface ConsentEvent {
  id: string;
  journeyId: string;
  userId: string;
  userRef: string;
  sequence: number;
  event: LedgerEventType;
  collectionPointId: string;
  collectionPointVersion: number;
  noticeId: string;
  noticeVersion: number;
  channel: LedgerChannel;
  interactionAt: string;
  recordedAt: string;
  purposeStates: { purposeId: string; state: 'on' | 'off' }[];
  proofHash: string;
  legacy?: boolean;
}

export interface LegacyRecord {
  id: string;
  journeyId: string;
  importId: string;
  identifier: string;
  email: string;
  phone: string;
  purposeKey: string;
  consentDate: string;
  source: string;
  validation: string; // 'Valid' or reason
}

export interface LegacyImport {
  id: string;
  journeyId: string;
  fileName: string;
  importedAt: string;
  rows: number;
  issues: number;
}

export interface LegacyNotice {
  id: string;
  journeyId: string;
  channels: string[];
  sentThrough: string;
  recipients: number;
  sendDate: string;
  status: 'Scheduled' | 'Sent';
}

export interface ActivityEntry {
  id: string;
  at: string;
  user: string;
  action: ActivityAction;
  type: ActivityItemType;
  itemName: string;
}

/* ---------------- Helpers ---------------- */

function randomId(prefix: string): string {
  const raw = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${raw}`;
}

function fakeHex(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
  }
  const part = (n: number) => n.toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}${part(h1 ^ 0xa5a5a5a5)}${part(h2 ^ 0x5a5a5a5a)}${part(h1 ^ h2)}${part((h1 + h2) >>> 0)}${part(h1 >>> 1)}${part(h2 >>> 1)}`.slice(0, 64);
}

function randomPublicKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = 'pk_live_';
  for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function slugifyKey(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function maskKey(key: string): string {
  if (key.length <= 12) return key;
  return `${key.slice(0, 8)}••••${key.slice(-4)}`;
}

function actorName(): string {
  const uid = useAuth.getState().userId;
  return DEMO_USERS.find((u) => u.id === uid)?.name ?? 'Alex Morgan';
}

export function liveVersion<T>(versions: Version<T>[]): Version<T> | undefined {
  return [...versions].reverse().find((v) => v.status === 'Published');
}

export function latestVersion<T>(versions: Version<T>[]): Version<T> {
  return versions[versions.length - 1]!;
}

export function parseLegacyCsv(
  text: string,
  validPurposeKeys: Set<string>,
): {
  rows: Omit<LegacyRecord, 'id' | 'journeyId' | 'importId'>[];
  validCount: number;
  issueCount: number;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { rows: [], validCount: 0, issueCount: 0 };

  const header = lines[0]!.toLowerCase();
  const startIdx = header.includes('identifier') && header.includes('purpose_key') ? 1 : 0;
  const parsed: Omit<LegacyRecord, 'id' | 'journeyId' | 'importId'>[] = [];
  let validCount = 0;
  let issueCount = 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i]!.split(',').map((c) => c.trim());
    const [identifier = '', email = '', phone = '', purposeKey = '', consentDate = '', source = ''] = cols;
    const reasons: string[] = [];
    if (!identifier) reasons.push('Missing identifier');
    if (!email && !phone) reasons.push('Missing email and phone');
    if (!purposeKey || !validPurposeKeys.has(purposeKey)) reasons.push(`Unknown purpose key "${purposeKey}"`);
    if (!/^\d{2}-\d{2}-\d{4}$/.test(consentDate)) {
      reasons.push('Date must be DD-MM-YYYY');
    } else {
      const [dd, mm, yyyy] = consentDate.split('-').map(Number);
      const dt = new Date(yyyy!, mm! - 1, dd!);
      if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm! - 1 || dt.getDate() !== dd) {
        reasons.push('Invalid calendar date');
      }
    }
    const validation = reasons.length ? reasons.join('; ') : 'Valid';
    if (validation === 'Valid') validCount += 1;
    else issueCount += 1;
    parsed.push({ identifier, email, phone, purposeKey, consentDate, source: source || 'CRM', validation });
  }

  return { rows: parsed, validCount, issueCount };
}

/* ---------------- Seed Data (Section 3) ---------------- */

const daysAgo = (d: number, hour = 10) => {
  const dt = new Date();
  dt.setDate(dt.getDate() - d);
  dt.setHours(hour, 15, 0, 0);
  return dt.toISOString();
};

const GLOBAL_CATALOGUE: [string, DataCategory, string][] = [
  ['Full name', 'Identification', 'First and last name'],
  ['First name', 'Identification', 'Given name'],
  ['Last name', 'Identification', 'Family name'],
  ['Date of birth', 'Identification', 'Calendar date of birth'],
  ['National ID number', 'Identification', 'Government-issued ID'],
  ['Passport number', 'Identification', 'Travel document number'],
  ['Customer ID', 'Identification', 'Internal customer identifier'],
  ['Email address', 'Contact', 'Primary email address'],
  ['Phone number', 'Contact', 'Mobile or landline number'],
  ['Postal address', 'Contact', 'Street, city, postcode and country'],
  ['Billing address', 'Contact', 'Invoice street address'],
  ['Emergency contact', 'Contact', 'Nominated emergency contact'],
  ['Bank account number', 'Financial', 'IBAN or account number'],
  ['Card last 4 digits', 'Financial', 'Masked payment card suffix'],
  ['Billing history', 'Financial', 'Past invoices and payments'],
  ['Tax identifier', 'Financial', 'VAT or tax reference'],
  ['Salary band', 'Financial', 'Compensation tier'],
  ['Medical condition', 'Health (Sensitive Personal Data)', 'Declared medical condition'],
  ['Dietary requirements', 'Health (Sensitive Personal Data)', 'Allergies or dietary needs'],
  ['Accessibility needs', 'Health (Sensitive Personal Data)', 'Workplace or event adjustments'],
  ['Vaccination status', 'Health (Sensitive Personal Data)', 'Health screening record'],
  ['Employee ID', 'Employment', 'Staff identifier'],
  ['Job title', 'Employment', 'Role title'],
  ['Department', 'Employment', 'Organisational unit'],
  ['Manager name', 'Employment', 'Direct line manager'],
  ['Employment start date', 'Employment', 'Date of hire'],
  ['Work location', 'Employment', 'Office or remote region'],
  ['Purchase history', 'Behavioural', 'Completed orders and items'],
  ['Browsing behaviour', 'Behavioural', 'Pages viewed and clicks'],
  ['Marketing preferences', 'Behavioural', 'Channel and topic opt-ins'],
  ['Search queries', 'Behavioural', 'On-site search terms'],
  ['Email engagement', 'Behavioural', 'Opens and link clicks'],
  ['Survey responses', 'Behavioural', 'Feedback answers'],
  ['IP address', 'Technical Data', 'Network IP address'],
  ['Device ID', 'Technical Data', 'Mobile or hardware identifier'],
  ['Cookie ID', 'Technical Data', 'Browser cookie token'],
  ['Browser user agent', 'Technical Data', 'Browser and OS string'],
  ['Session token', 'Technical Data', 'Temporary auth session ID'],
  ['App version', 'Technical Data', 'Installed mobile app build'],
  ['Crash logs', 'Technical Data', 'Diagnostic stack traces'],
];

const SEED_DATA_ELEMENTS: DataElement[] = [
  ...GLOBAL_CATALOGUE.map(([name, category, description], i) => ({
    id: `de-g-${i + 1}`,
    name,
    category,
    description,
    sensitive: false, // Rule: every Global catalogue entry shows Sensitive "No"
    source: 'Global' as const,
  })),
  {
    id: 'de-c-1',
    name: 'Loyalty membership number',
    category: 'Identification',
    description: 'Customer rewards programme number',
    sensitive: false,
    source: 'Company',
  },
  {
    id: 'de-c-2',
    name: 'Store preference',
    category: 'Behavioural',
    description: 'Preferred retail branch for collections',
    sensitive: false,
    source: 'Company',
  },
];

const SEED_RECIPIENTS: Recipient[] = [
  {
    id: 'rec-1',
    name: 'Email delivery provider',
    country: 'Ireland',
    privacyUrl: 'https://mail-provider.example/privacy',
    description: 'Transactional and marketing email dispatch.',
  },
  {
    id: 'rec-2',
    name: 'Analytics vendor',
    country: 'United States',
    privacyUrl: 'https://analytics-vendor.example/privacy',
    description: 'Aggregated product usage measurement.',
  },
];

const SEED_PLATFORMS: Platform[] = [
  { id: 'plat-1', name: 'Test Corp website', type: 'Website', url: 'https://www.testcorp.example' },
  { id: 'plat-2', name: 'Test Corp mobile app', type: 'Mobile app', url: 'https://app.testcorp.example' },
];

const mkSnap = (
  label: string,
  description: string,
  dataElementIds: string[],
  recipientIds: string[],
  whatPersonReceives: string,
): PurposeSnapshot => ({
  label,
  description,
  legalBasis: 'Consent',
  consentType: 'Standard consent',
  processingRetentionDays: 365,
  evidenceRetentionDays: 2555,
  sensitive: false,
  dataElementIds,
  recipientIds,
  whatPersonReceives,
  afterWithdrawal: 'We stop processing for this purpose immediately and keep only the withdrawal receipt.',
});

const SEED_PURPOSES: Purpose[] = [
  (() => {
    const snap = mkSnap(
      'Marketing emails',
      'Send product news, seasonal promotions and event invitations by email.',
      ['de-g-1', 'de-g-8', 'de-g-30'],
      ['rec-1'],
      'Monthly product updates and promotional offers.',
    );
    return {
      id: 'pur-1',
      key: 'marketing-emails',
      source: 'Manual',
      ...snap,
      versions: [
        {
          number: 1,
          status: 'Published',
          changeNote: 'Initial published version',
          by: 'Alex Morgan',
          at: daysAgo(28),
          hash: fakeHex('pur-1-v1'),
          snapshot: snap,
        },
      ],
    };
  })(),
  (() => {
    const snap = mkSnap(
      'Product analytics',
      'Measure feature usage and page performance to improve the service.',
      ['de-g-29', 'de-g-34', 'de-g-36'],
      ['rec-2'],
      'Improved usability and faster pages.',
    );
    return {
      id: 'pur-2',
      key: 'product-analytics',
      source: 'Manual',
      ...snap,
      versions: [
        {
          number: 1,
          status: 'Published',
          changeNote: 'Initial published version',
          by: 'Priya Nair',
          at: daysAgo(26),
          hash: fakeHex('pur-2-v1'),
          snapshot: snap,
        },
      ],
    };
  })(),
  (() => {
    const snapV1 = mkSnap(
      'Partner offers',
      'Share curated partner discounts relevant to your account.',
      ['de-g-1', 'de-g-8', 'de-c-1'],
      ['rec-1'],
      'Selected offers from vetted retail partners.',
    );
    const snapV2: PurposeSnapshot = {
      ...snapV1,
      description: 'Share curated partner discounts and loyalty rewards relevant to your account.',
      processingRetentionDays: 540,
    };
    return {
      id: 'pur-3',
      key: 'partner-offers',
      source: 'Manual',
      ...snapV1,
      versions: [
        {
          number: 1,
          status: 'Published',
          changeNote: 'Initial published version',
          by: 'Alex Morgan',
          at: daysAgo(24),
          hash: fakeHex('pur-3-v1'),
          snapshot: snapV1,
        },
        {
          number: 2,
          status: 'Draft',
          changeNote: 'Clarified loyalty rewards wording and extended retention to 540 days',
          by: 'Priya Nair',
          at: daysAgo(3),
          hash: fakeHex('pur-3-v2'),
          snapshot: snapV2,
        },
      ],
    };
  })(),
];

const SEED_NOTICES: Notice[] = [
  (() => {
    const snap: NoticeSnapshot = {
      internalName: 'Customer privacy notice',
      title: 'Manage your privacy choices',
      shortNotice: 'Choose how Test Corp may use your personal information. You can update or withdraw your choices at any time.',
      layeredDetails: 'We only activate optional purposes when you give consent. Withdrawals take effect immediately across linked channels.',
      policySource: 'Policy Centre',
      policyUrl: 'https://www.testcorp.example/privacy',
      labels: { accept: 'Accept all', reject: 'Reject all', save: 'Save preferences' },
      layout: 'Modal',
      appearance: {
        accent: '#232323',
        surface: '#ffffff',
        text: '#1f2937',
        radius: 'Subtle',
        spacing: 'Comfortable',
        buttons: 'Solid primary',
        typeface: 'System sans',
        logoUrl: '',
      },
      purposeIds: ['pur-1', 'pur-2', 'pur-3'],
    };
    return {
      id: 'not-1',
      key: 'customer-privacy-notice',
      ...snap,
      versions: [
        {
          number: 1,
          status: 'Published',
          changeNote: 'Initial notice release',
          by: 'Priya Nair',
          at: daysAgo(22),
          hash: fakeHex('not-1-v1'),
          snapshot: snap,
        },
      ],
    };
  })(),
];

const SEED_COLLECTION_POINTS: CollectionPoint[] = [
  (() => {
    const snap: CollectionPointSnapshot = {
      name: 'Account sign-up form',
      platformId: 'plat-1',
      journeyId: 'jrn-1',
      channel: 'WEB',
      method: 'Inline or modal SDK',
      noticeId: 'not-1',
      validityDays: 365,
      allowedOrigins: 'https://www.testcorp.example',
      purposeIds: ['pur-1', 'pur-2', 'pur-3'],
    };
    return {
      id: 'cp-1',
      key: 'account-signup',
      publicKey: 'pk_live_tc_account_signup_7f2a9c11d4e8b03a',
      ...snap,
      versions: [
        {
          number: 1,
          status: 'Published',
          changeNote: 'Published for Customer preferences',
          by: 'Alex Morgan',
          at: daysAgo(21),
          hash: fakeHex('cp-1-v1'),
          snapshot: snap,
        },
      ],
    };
  })(),
  (() => {
    const snap: CollectionPointSnapshot = {
      name: 'Preference centre',
      platformId: 'plat-1',
      journeyId: 'jrn-1',
      channel: 'IFRAME',
      method: 'Customer-owned iframe',
      noticeId: 'not-1',
      validityDays: 365,
      allowedOrigins: 'https://www.testcorp.example',
      purposeIds: ['pur-1', 'pur-2', 'pur-3'],
    };
    return {
      id: 'cp-2',
      key: 'preference-centre',
      publicKey: 'pk_live_tc_pref_centre_91bc4e82a0f3127d',
      ...snap,
      versions: [
        {
          number: 1,
          status: 'Published',
          changeNote: 'Published iframe preference centre',
          by: 'Alex Morgan',
          at: daysAgo(20),
          hash: fakeHex('cp-2-v1'),
          snapshot: snap,
        },
      ],
    };
  })(),
];

const SEED_JOURNEYS: Journey[] = [
  {
    id: 'jrn-1',
    name: 'Customer preferences',
    key: 'customer-preferences',
    audience: 'Customers',
    defaultLanguage: 'English',
    publicKey: 'pk_live_jrn_cust_pref_3f9a81bc72e40d11',
    privacyPolicyUrl: 'https://www.testcorp.example/privacy',
    status: 'Active',
    collectionPointIds: ['cp-1', 'cp-2'],
    setupStep: 8,
    reviewDone: true,
    createdAt: daysAgo(29),
  },
  {
    id: 'jrn-2',
    name: 'Employee communications',
    key: 'employee-communications',
    audience: 'Employees',
    defaultLanguage: 'English',
    publicKey: 'pk_live_jrn_emp_comm_8a12c40e55b91f20',
    privacyPolicyUrl: 'https://www.testcorp.example/staff-privacy',
    status: 'Draft',
    collectionPointIds: [],
    setupStep: 3,
    reviewDone: false,
    createdAt: daysAgo(5),
  },
];

const mkEvent = (
  idx: number,
  userId: string,
  seq: number,
  event: LedgerEventType,
  cpId: string,
  channel: LedgerChannel,
  days: number,
  states: [string, 'on' | 'off'][],
): ConsentEvent => {
  const at = daysAgo(days, 9 + (idx % 8));
  return {
    id: `ev-${idx}`,
    journeyId: 'jrn-1',
    userId,
    userRef: `sub_${fakeHex(userId).slice(0, 16)}`,
    sequence: seq,
    event,
    collectionPointId: cpId,
    collectionPointVersion: 1,
    noticeId: 'not-1',
    noticeVersion: 1,
    channel,
    interactionAt: at,
    recordedAt: at,
    purposeStates: states.map(([purposeId, state]) => ({ purposeId, state })),
    proofHash: fakeHex(`ev-${idx}-${userId}-${seq}-${event}`),
  };
};

const SEED_EVENTS: ConsentEvent[] = [
  mkEvent(1, 'user-001', 1, 'CONFIRMED', 'cp-1', 'WEB', 25, [['pur-1', 'on'], ['pur-2', 'on'], ['pur-3', 'off']]),
  mkEvent(2, 'user-002', 1, 'CONFIRMED', 'cp-1', 'WEB', 22, [['pur-1', 'on'], ['pur-2', 'on'], ['pur-3', 'on']]),
  mkEvent(3, 'user-003', 1, 'REJECTED', 'cp-1', 'WEB', 20, [['pur-1', 'off'], ['pur-2', 'off'], ['pur-3', 'off']]),
  mkEvent(4, 'user-004', 1, 'CONFIRMED', 'cp-1', 'WEB', 18, [['pur-1', 'on'], ['pur-2', 'off'], ['pur-3', 'off']]),
  mkEvent(5, 'user-002', 2, 'CHANGED', 'cp-2', 'IFRAME', 15, [['pur-1', 'on'], ['pur-2', 'on'], ['pur-3', 'off']]),
  mkEvent(6, 'user-005', 1, 'CONFIRMED', 'cp-1', 'WEB', 14, [['pur-1', 'on'], ['pur-2', 'on'], ['pur-3', 'on']]),
  mkEvent(7, 'user-001', 2, 'WITHDRAWN', 'cp-2', 'IFRAME', 11, [['pur-1', 'off'], ['pur-2', 'off'], ['pur-3', 'off']]),
  mkEvent(8, 'user-006', 1, 'CONFIRMED', 'cp-1', 'WEB', 9, [['pur-1', 'off'], ['pur-2', 'on'], ['pur-3', 'off']]),
  mkEvent(9, 'user-004', 2, 'CHANGED', 'cp-2', 'IFRAME', 7, [['pur-1', 'on'], ['pur-2', 'on'], ['pur-3', 'off']]),
  mkEvent(10, 'user-005', 2, 'WITHDRAWN', 'cp-2', 'IFRAME', 5, [['pur-1', 'off'], ['pur-2', 'off'], ['pur-3', 'off']]),
  mkEvent(11, 'user-003', 2, 'CONFIRMED', 'cp-2', 'IFRAME', 3, [['pur-1', 'on'], ['pur-2', 'off'], ['pur-3', 'off']]),
  mkEvent(12, 'user-006', 2, 'CHANGED', 'cp-2', 'IFRAME', 1, [['pur-1', 'on'], ['pur-2', 'on'], ['pur-3', 'on']]),
];

const SEED_ACTIVITY: ActivityEntry[] = [
  { id: 'act-1', at: daysAgo(29), user: 'Alex Morgan', action: 'Created', type: 'Consent journey', itemName: 'Customer preferences' },
  { id: 'act-2', at: daysAgo(28), user: 'Alex Morgan', action: 'Created', type: 'Purpose', itemName: 'Marketing emails' },
  { id: 'act-3', at: daysAgo(28), user: 'Priya Nair', action: 'Approved', type: 'Purpose', itemName: 'Marketing emails' },
  { id: 'act-4', at: daysAgo(28), user: 'Alex Morgan', action: 'Published', type: 'Purpose', itemName: 'Marketing emails' },
  { id: 'act-5', at: daysAgo(26), user: 'Priya Nair', action: 'Created', type: 'Purpose', itemName: 'Product analytics' },
  { id: 'act-6', at: daysAgo(26), user: 'Alex Morgan', action: 'Published', type: 'Purpose', itemName: 'Product analytics' },
  { id: 'act-7', at: daysAgo(24), user: 'Alex Morgan', action: 'Created', type: 'Purpose', itemName: 'Partner offers' },
  { id: 'act-8', at: daysAgo(24), user: 'Priya Nair', action: 'Published', type: 'Purpose', itemName: 'Partner offers' },
  { id: 'act-9', at: daysAgo(22), user: 'Priya Nair', action: 'Created', type: 'Notice', itemName: 'customer-privacy-notice' },
  { id: 'act-10', at: daysAgo(22), user: 'Alex Morgan', action: 'Published', type: 'Notice', itemName: 'customer-privacy-notice' },
  { id: 'act-11', at: daysAgo(21), user: 'Alex Morgan', action: 'Created', type: 'Collection point', itemName: 'account-signup' },
  { id: 'act-12', at: daysAgo(21), user: 'Priya Nair', action: 'Published', type: 'Collection point', itemName: 'account-signup' },
  { id: 'act-13', at: daysAgo(20), user: 'Alex Morgan', action: 'Created', type: 'Collection point', itemName: 'preference-centre' },
  { id: 'act-14', at: daysAgo(20), user: 'Alex Morgan', action: 'Activated', type: 'Consent journey', itemName: 'Customer preferences' },
  { id: 'act-15', at: daysAgo(5), user: 'Priya Nair', action: 'Created', type: 'Consent journey', itemName: 'Employee communications' },
  { id: 'act-16', at: daysAgo(3), user: 'Priya Nair', action: 'Amended', type: 'Purpose', itemName: 'Partner offers' },
];

/* ---------------- Store ---------------- */

export interface ConsentState {
  selectedJourneyId: string;
  platforms: Platform[];
  journeys: Journey[];
  purposes: Purpose[];
  dataElements: DataElement[];
  recipients: Recipient[];
  notices: Notice[];
  collectionPoints: CollectionPoint[];
  events: ConsentEvent[];
  legacyImports: LegacyImport[];
  legacyRecords: LegacyRecord[];
  legacyNotices: LegacyNotice[];
  activity: ActivityEntry[];

  setSelectedJourneyId: (id: string) => void;
  createDataElement: (input: Omit<DataElement, 'id' | 'source'>) => DataElement;
  createRecipient: (input: Omit<Recipient, 'id'>) => Recipient;
  createPlatform: (input: Omit<Platform, 'id'>) => Platform;
  createPurpose: (input: PurposeSnapshot & { key: string; source: 'Manual' | 'ROPA'; ropaActivity?: string }) => Purpose;
  amendPurpose: (purposeId: string, snapshot: PurposeSnapshot, changeNote: string) => void;
  createCollectionPoint: (input: CollectionPointSnapshot & { key: string }) => CollectionPoint;
  amendCollectionPoint: (cpId: string, snapshot: CollectionPointSnapshot, changeNote: string) => void;
  createJourney: (input: { name: string; audience: Audience }) => Journey;
  updateJourney: (journeyId: string, patch: Partial<Journey>) => void;
  setCollectionPointPurposes: (cpId: string, purposeIds: string[]) => void;
  createNotice: (input: NoticeSnapshot & { key: string }) => Notice;
  amendNotice: (noticeId: string, snapshot: NoticeSnapshot, changeNote: string) => void;
  submitJourneyForReview: (journeyId: string) => void;
  submitVersion: (itemType: 'Purpose' | 'Notice' | 'Collection point', itemId: string, versionNumber: number) => void;
  approveVersion: (itemType: 'Purpose' | 'Notice' | 'Collection point', itemId: string, versionNumber: number) => void;
  rejectVersion: (itemType: 'Purpose' | 'Notice' | 'Collection point', itemId: string, versionNumber: number, reason: string) => void;
  publishVersion: (itemType: 'Purpose' | 'Notice' | 'Collection point', itemId: string, versionNumber: number) => { ok: boolean; reason?: string };
  importLegacyCsv: (journeyId: string, fileName: string, csvText: string) => { imported: number; issues: number };
  scheduleLegacyNotice: (input: { journeyId: string; channels: string[]; sendDate: string }) => void;
  applyConsentAction: (fn: string, args: unknown[]) => void;
  resetConsentDemo: () => void;
}

function logAct(
  list: ActivityEntry[],
  action: ActivityAction,
  type: ActivityItemType,
  itemName: string,
): ActivityEntry[] {
  return [
    { id: randomId('act'), at: new Date().toISOString(), user: actorName(), action, type, itemName },
    ...list,
  ];
}

export function publishBlocker(
  state: Pick<ConsentState, 'purposes' | 'notices' | 'collectionPoints'>,
  itemType: 'Purpose' | 'Notice' | 'Collection point',
  itemId: string,
  versionNumber: number,
): string | null {
  if (itemType === 'Purpose') return null;

  if (itemType === 'Notice') {
    const notice = state.notices.find((n) => n.id === itemId);
    const ver = notice?.versions.find((v) => v.number === versionNumber);
    if (!ver) return null;
    for (const pid of ver.snapshot.purposeIds) {
      const p = state.purposes.find((x) => x.id === pid);
      if (p && !liveVersion(p.versions)) {
        return `Publish purpose "${p.label}" first.`;
      }
    }
    return null;
  }

  // Collection point: notice and its purposes must be published first
  const cp = state.collectionPoints.find((c) => c.id === itemId);
  const ver = cp?.versions.find((v) => v.number === versionNumber);
  if (!ver) return null;
  const notice = state.notices.find((n) => n.id === ver.snapshot.noticeId);
  if (!notice || !liveVersion(notice.versions)) {
    return `Publish notice "${notice?.key ?? 'linked notice'}" first.`;
  }
  for (const pid of ver.snapshot.purposeIds) {
    const p = state.purposes.find((x) => x.id === pid);
    if (p && !liveVersion(p.versions)) {
      return `Publish purpose "${p.label}" first.`;
    }
  }
  return null;
}

function tryAutoActivateJourney(state: ConsentState): { journeys: Journey[]; activity: ActivityEntry[] } {
  let journeys = state.journeys;
  let activity = state.activity;
  journeys = journeys.map((j) => {
    if (j.status === 'Active' || j.setupStep < 8 || !j.reviewDone) return j;
    const cps = state.collectionPoints.filter((c) => c.journeyId === j.id);
    if (!cps.length) return j;
    const allCpsLive = cps.every((c) => Boolean(liveVersion(c.versions)));
    if (!allCpsLive) return j;
    const allNoticesLive = cps.every((c) => {
      const n = state.notices.find((x) => x.id === c.noticeId);
      return n ? Boolean(liveVersion(n.versions)) : false;
    });
    const allPurposesLive = cps.every((c) =>
      c.purposeIds.every((pid) => {
        const p = state.purposes.find((x) => x.id === pid);
        return p ? Boolean(liveVersion(p.versions)) : false;
      }),
    );
    if (allNoticesLive && allPurposesLive) {
      activity = logAct(activity, 'Activated', 'Consent journey', j.name);
      return { ...j, status: 'Active' as const };
    }
    return j;
  });
  return { journeys, activity };
}

export function latestPurposeStatesForSubject(
  events: ConsentEvent[],
  journeyId: string,
  userId: string,
): Record<string, { state: 'on' | 'off'; at: string }> {
  const map: Record<string, { state: 'on' | 'off'; at: string }> = {};
  const matching = events
    .filter((e) => e.journeyId === journeyId && e.userId === userId)
    .sort((a, b) => new Date(a.interactionAt).getTime() - new Date(b.interactionAt).getTime() || a.sequence - b.sequence);
  for (const ev of matching) {
    for (const ps of ev.purposeStates) {
      map[ps.purposeId] = { state: ps.state, at: ev.interactionAt };
    }
  }
  return map;
}

const initialSeed = () => ({
  selectedJourneyId: 'jrn-1',
  platforms: SEED_PLATFORMS,
  journeys: SEED_JOURNEYS,
  purposes: SEED_PURPOSES,
  dataElements: SEED_DATA_ELEMENTS,
  recipients: SEED_RECIPIENTS,
  notices: SEED_NOTICES,
  collectionPoints: SEED_COLLECTION_POINTS,
  events: SEED_EVENTS,
  legacyImports: [] as LegacyImport[],
  legacyRecords: [] as LegacyRecord[],
  legacyNotices: [] as LegacyNotice[],
  activity: SEED_ACTIVITY,
});

export const useConsent = create<ConsentState>()(
  persist(
    (set, get) => ({
      ...initialSeed(),

      setSelectedJourneyId: (selectedJourneyId) => set({ selectedJourneyId }),

      createDataElement: (input) => {
        const el: DataElement = { ...input, id: randomId('de-c'), source: 'Company' };
        set({ dataElements: [...get().dataElements, el] });
        return el;
      },

      createRecipient: (input) => {
        const rec: Recipient = { ...input, id: randomId('rec') };
        set({ recipients: [...get().recipients, rec] });
        return rec;
      },

      createPlatform: (input) => {
        const plat: Platform = { ...input, id: randomId('plat') };
        set({ platforms: [...get().platforms, plat] });
        return plat;
      },

      createPurpose: (input) => {
        const { key, source, ropaActivity, ...snap } = input;
        const p: Purpose = {
          id: randomId('pur'),
          key: key || slugifyKey(snap.label),
          source,
          ...(ropaActivity ? { ropaActivity } : {}),
          ...snap,
          versions: [
            {
              number: 1,
              status: 'Draft',
              changeNote: 'Initial draft',
              by: actorName(),
              at: new Date().toISOString(),
              hash: fakeHex(`${key}-v1-${Date.now()}`),
              snapshot: snap,
            },
          ],
        };
        set({
          purposes: [...get().purposes, p],
          activity: logAct(get().activity, 'Created', 'Purpose', p.label),
        });
        return p;
      },

      amendPurpose: (purposeId, snapshot, changeNote) => {
        const target = get().purposes.find((p) => p.id === purposeId);
        if (!target) return;
        const nextNum = Math.max(...target.versions.map((v) => v.number)) + 1;
        const newVer: Version<PurposeSnapshot> = {
          number: nextNum,
          status: 'Draft',
          changeNote,
          by: actorName(),
          at: new Date().toISOString(),
          hash: fakeHex(`${target.key}-v${nextNum}-${Date.now()}`),
          snapshot,
        };
        // Keep v1 (live) fields untouched on top-level until published
        set({
          purposes: get().purposes.map((p) =>
            p.id === purposeId ? { ...p, versions: [...p.versions, newVer] } : p,
          ),
          activity: logAct(get().activity, 'Amended', 'Purpose', target.label),
        });
      },

      createCollectionPoint: (input) => {
        const { key, ...snap } = input;
        const cp: CollectionPoint = {
          id: randomId('cp'),
          key: key || slugifyKey(snap.name),
          publicKey: randomPublicKey(),
          ...snap,
          versions: [
            {
              number: 1,
              status: 'Draft',
              changeNote: 'Initial draft',
              by: actorName(),
              at: new Date().toISOString(),
              hash: fakeHex(`${key}-v1-${Date.now()}`),
              snapshot: snap,
            },
          ],
        };
        const journeys = get().journeys.map((j) =>
          j.id === cp.journeyId && !j.collectionPointIds.includes(cp.id)
            ? { ...j, collectionPointIds: [...j.collectionPointIds, cp.id] }
            : j,
        );
        set({
          collectionPoints: [...get().collectionPoints, cp],
          journeys,
          activity: logAct(get().activity, 'Created', 'Collection point', cp.key),
        });
        return cp;
      },

      amendCollectionPoint: (cpId, snapshot, changeNote) => {
        const target = get().collectionPoints.find((c) => c.id === cpId);
        if (!target) return;
        const nextNum = Math.max(...target.versions.map((v) => v.number)) + 1;
        const newVer: Version<CollectionPointSnapshot> = {
          number: nextNum,
          status: 'Draft',
          changeNote,
          by: actorName(),
          at: new Date().toISOString(),
          hash: fakeHex(`${target.key}-v${nextNum}-${Date.now()}`),
          snapshot,
        };
        set({
          collectionPoints: get().collectionPoints.map((c) =>
            c.id === cpId ? { ...c, versions: [...c.versions, newVer] } : c,
          ),
          activity: logAct(get().activity, 'Amended', 'Collection point', target.key),
        });
      },

      createJourney: ({ name, audience }) => {
        const j: Journey = {
          id: randomId('jrn'),
          name: name.trim(),
          key: slugifyKey(name),
          audience,
          defaultLanguage: 'English',
          publicKey: randomPublicKey(),
          privacyPolicyUrl: 'https://www.testcorp.example/privacy',
          status: 'Draft',
          collectionPointIds: [],
          setupStep: 2,
          reviewDone: false,
          createdAt: new Date().toISOString(),
        };
        set({
          journeys: [...get().journeys, j],
          selectedJourneyId: j.id,
          activity: logAct(get().activity, 'Created', 'Consent journey', j.name),
        });
        return j;
      },

      updateJourney: (journeyId, patch) => {
        set({
          journeys: get().journeys.map((j) => (j.id === journeyId ? { ...j, ...patch } : j)),
        });
      },

      setCollectionPointPurposes: (cpId, purposeIds) => {
        set({
          collectionPoints: get().collectionPoints.map((cp) => {
            if (cp.id !== cpId) return cp;
            const latest = latestVersion(cp.versions);
            const updatedVersions =
              latest.status === 'Draft'
                ? cp.versions.map((v) =>
                    v.number === latest.number ? { ...v, snapshot: { ...v.snapshot, purposeIds } } : v,
                  )
                : cp.versions;
            return { ...cp, purposeIds, versions: updatedVersions };
          }),
        });
      },

      createNotice: (input) => {
        const { key, ...snap } = input;
        const n: Notice = {
          id: randomId('not'),
          key: key || slugifyKey(snap.internalName),
          ...snap,
          versions: [
            {
              number: 1,
              status: 'Draft',
              changeNote: 'Initial draft',
              by: actorName(),
              at: new Date().toISOString(),
              hash: fakeHex(`${key}-v1-${Date.now()}`),
              snapshot: snap,
            },
          ],
        };
        set({
          notices: [...get().notices, n],
          activity: logAct(get().activity, 'Created', 'Notice', n.key),
        });
        return n;
      },

      amendNotice: (noticeId, snapshot, changeNote) => {
        const target = get().notices.find((n) => n.id === noticeId);
        if (!target) return;
        const nextNum = Math.max(...target.versions.map((v) => v.number)) + 1;
        const newVer: Version<NoticeSnapshot> = {
          number: nextNum,
          status: 'Draft',
          changeNote,
          by: actorName(),
          at: new Date().toISOString(),
          hash: fakeHex(`${target.key}-v${nextNum}-${Date.now()}`),
          snapshot,
        };
        set({
          notices: get().notices.map((n) =>
            n.id === noticeId ? { ...n, versions: [...n.versions, newVer] } : n,
          ),
          activity: logAct(get().activity, 'Amended', 'Notice', target.key),
        });
      },

      submitJourneyForReview: (journeyId) => {
        const j = get().journeys.find((x) => x.id === journeyId);
        if (!j) return;
        const cps = get().collectionPoints.filter((c) => c.journeyId === journeyId);
        const noticeIds = new Set(cps.map((c) => c.noticeId));
        const purposeIds = new Set(cps.flatMap((c) => c.purposeIds));

        let activity = get().activity;
        const bump = <T,>(versions: Version<T>[], itemType: ActivityItemType, itemName: string) =>
          versions.map((v) => {
            if (v.status !== 'Draft') return v;
            activity = logAct(activity, 'Submitted for review', itemType, itemName);
            return { ...v, status: 'In review' as const };
          });

        const purposes = get().purposes.map((p) =>
          purposeIds.has(p.id) ? { ...p, versions: bump(p.versions, 'Purpose', p.label) } : p,
        );
        const notices = get().notices.map((n) =>
          noticeIds.has(n.id) ? { ...n, versions: bump(n.versions, 'Notice', n.key) } : n,
        );
        const collectionPoints = get().collectionPoints.map((c) =>
          c.journeyId === journeyId ? { ...c, versions: bump(c.versions, 'Collection point', c.key) } : c,
        );
        const journeys = get().journeys.map((x) =>
          x.id === journeyId ? { ...x, setupStep: 8, reviewDone: true } : x,
        );
        activity = logAct(activity, 'Submitted for review', 'Consent journey', j.name);
        set({ purposes, notices, collectionPoints, journeys, activity });
      },

      submitVersion: (itemType, itemId, versionNumber) => {
        const patchStatus = <T,>(versions: Version<T>[]) =>
          versions.map((v) => (v.number === versionNumber && v.status === 'Draft' ? { ...v, status: 'In review' as const } : v));
        if (itemType === 'Purpose') {
          const item = get().purposes.find((x) => x.id === itemId);
          if (!item) return;
          set({
            purposes: get().purposes.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Submitted for review', 'Purpose', item.label),
          });
        } else if (itemType === 'Notice') {
          const item = get().notices.find((x) => x.id === itemId);
          if (!item) return;
          set({
            notices: get().notices.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Submitted for review', 'Notice', item.key),
          });
        } else {
          const item = get().collectionPoints.find((x) => x.id === itemId);
          if (!item) return;
          set({
            collectionPoints: get().collectionPoints.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Submitted for review', 'Collection point', item.key),
          });
        }
      },

      approveVersion: (itemType, itemId, versionNumber) => {
        const patchStatus = <T,>(versions: Version<T>[]) =>
          versions.map((v) => (v.number === versionNumber && v.status === 'In review' ? { ...v, status: 'Approved' as const } : v));
        if (itemType === 'Purpose') {
          const item = get().purposes.find((x) => x.id === itemId);
          if (!item) return;
          set({
            purposes: get().purposes.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Approved', 'Purpose', item.label),
          });
        } else if (itemType === 'Notice') {
          const item = get().notices.find((x) => x.id === itemId);
          if (!item) return;
          set({
            notices: get().notices.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Approved', 'Notice', item.key),
          });
        } else {
          const item = get().collectionPoints.find((x) => x.id === itemId);
          if (!item) return;
          set({
            collectionPoints: get().collectionPoints.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Approved', 'Collection point', item.key),
          });
        }
      },

      rejectVersion: (itemType, itemId, versionNumber, reason) => {
        const patchStatus = <T,>(versions: Version<T>[]) =>
          versions.map((v) =>
            v.number === versionNumber && v.status === 'In review'
              ? { ...v, status: 'Draft' as const, changeNote: reason.trim() || v.changeNote }
              : v,
          );
        if (itemType === 'Purpose') {
          const item = get().purposes.find((x) => x.id === itemId);
          if (!item) return;
          set({
            purposes: get().purposes.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Rejected', 'Purpose', item.label),
          });
        } else if (itemType === 'Notice') {
          const item = get().notices.find((x) => x.id === itemId);
          if (!item) return;
          set({
            notices: get().notices.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Rejected', 'Notice', item.key),
          });
        } else {
          const item = get().collectionPoints.find((x) => x.id === itemId);
          if (!item) return;
          set({
            collectionPoints: get().collectionPoints.map((x) => (x.id === itemId ? { ...x, versions: patchStatus(x.versions) } : x)),
            activity: logAct(get().activity, 'Rejected', 'Collection point', item.key),
          });
        }
      },

      publishVersion: (itemType, itemId, versionNumber) => {
        const blocker = publishBlocker(get(), itemType, itemId, versionNumber);
        if (blocker) return { ok: false, reason: blocker };

        const now = new Date().toISOString();
        const publishIn = <T,>(versions: Version<T>[]) =>
          versions.map((v) => {
            if (v.number === versionNumber) return { ...v, status: 'Published' as const, at: now };
            if (v.status === 'Published') return { ...v, status: 'Retired' as const };
            return v;
          });

        if (itemType === 'Purpose') {
          const item = get().purposes.find((x) => x.id === itemId);
          const ver = item?.versions.find((v) => v.number === versionNumber);
          if (!item || !ver) return { ok: false, reason: 'Version not found' };
          set({
            purposes: get().purposes.map((x) =>
              x.id === itemId ? { ...x, ...ver.snapshot, versions: publishIn(x.versions) } : x,
            ),
            activity: logAct(get().activity, 'Published', 'Purpose', item.label),
          });
        } else if (itemType === 'Notice') {
          const item = get().notices.find((x) => x.id === itemId);
          const ver = item?.versions.find((v) => v.number === versionNumber);
          if (!item || !ver) return { ok: false, reason: 'Version not found' };
          set({
            notices: get().notices.map((x) =>
              x.id === itemId ? { ...x, ...ver.snapshot, versions: publishIn(x.versions) } : x,
            ),
            activity: logAct(get().activity, 'Published', 'Notice', item.key),
          });
        } else {
          const item = get().collectionPoints.find((x) => x.id === itemId);
          const ver = item?.versions.find((v) => v.number === versionNumber);
          if (!item || !ver) return { ok: false, reason: 'Version not found' };
          set({
            collectionPoints: get().collectionPoints.map((x) =>
              x.id === itemId ? { ...x, ...ver.snapshot, versions: publishIn(x.versions) } : x,
            ),
            activity: logAct(get().activity, 'Published', 'Collection point', item.key),
          });
        }

        const activated = tryAutoActivateJourney(get());
        set(activated);
        return { ok: true };
      },

      importLegacyCsv: (journeyId, fileName, csvText) => {
        const j = get().journeys.find((x) => x.id === journeyId);
        const cps = get().collectionPoints.filter((c) => c.journeyId === journeyId);
        const journeyPurposeIds = new Set(cps.flatMap((c) => c.purposeIds));
        const validKeys = new Set(
          get()
            .purposes.filter((p) => journeyPurposeIds.size === 0 || journeyPurposeIds.has(p.id))
            .map((p) => p.key),
        );
        const { rows, validCount, issueCount } = parseLegacyCsv(csvText, validKeys);
        const importId = randomId('imp');
        const now = new Date().toISOString();

        const newRecords: LegacyRecord[] = rows.map((r) => ({
          ...r,
          id: randomId('lrec'),
          journeyId,
          importId,
        }));

        const cp = cps[0];
        const newEvents: ConsentEvent[] = newRecords
          .filter((r) => r.validation === 'Valid')
          .map((r, i) => {
            const pur = get().purposes.find((p) => p.key === r.purposeKey);
            const [dd, mm, yyyy] = r.consentDate.split('-').map(Number);
            const interactionAt = new Date(yyyy!, mm! - 1, dd!, 12, 0, 0).toISOString();
            return {
              id: randomId('ev'),
              journeyId,
              userId: r.identifier,
              userRef: `sub_${fakeHex(r.identifier).slice(0, 16)}`,
              sequence: get().events.filter((e) => e.journeyId === journeyId && e.userId === r.identifier).length + i + 1,
              event: 'CONFIRMED',
              collectionPointId: cp?.id ?? '',
              collectionPointVersion: 1,
              noticeId: cp?.noticeId ?? 'not-1',
              noticeVersion: 1,
              channel: 'IMPORT',
              interactionAt,
              recordedAt: now,
              purposeStates: pur ? [{ purposeId: pur.id, state: 'on' }] : [],
              proofHash: fakeHex(`${importId}-${r.identifier}-${r.purposeKey}-${i}`),
              legacy: true,
            };
          });

        const imp: LegacyImport = {
          id: importId,
          journeyId,
          fileName,
          importedAt: now,
          rows: validCount,
          issues: issueCount,
        };

        set({
          legacyImports: [imp, ...get().legacyImports],
          legacyRecords: [...newRecords, ...get().legacyRecords],
          events: [...newEvents, ...get().events],
          activity: logAct(get().activity, 'Imported', 'Legacy import', `${fileName} (${j?.name ?? journeyId})`),
        });

        return { imported: validCount, issues: issueCount };
      },

      scheduleLegacyNotice: ({ journeyId, channels, sendDate }) => {
        const validIds = new Set(
          get()
            .legacyRecords.filter((r) => r.journeyId === journeyId && r.validation === 'Valid')
            .map((r) => r.identifier),
        );
        const notice: LegacyNotice = {
          id: randomId('lnot'),
          journeyId,
          channels,
          sentThrough: channels.join(' + '),
          recipients: validIds.size,
          sendDate,
          status: 'Scheduled',
        };
        set({ legacyNotices: [notice, ...get().legacyNotices] });
      },

      applyConsentAction: (fn, args) => {
        const self = get();
        const target = (self as unknown as Record<string, (...a: unknown[]) => unknown>)[fn];
        if (typeof target === 'function') {
          target(...args);
        }
      },

      resetConsentDemo: () => set(initialSeed()),
    }),
    { name: 'dutro-universal-consent', version: 1 },
  ),
);
