export interface Company {
  id: string;
  name: string;
  projectId: string;
  details: {
    parentEntity: string;
    employeeCount: string;
    businessModel: string;
    specialCategoryData: string;
    industry: string;
    jurisdiction: string;
    website: string;
  };
  dpoIds: string[];
  programOwner: string;
}

export interface Project {
  id: string;
  name: string;
  status: 'Active' | 'Draft' | 'Final Review' | 'Disabled' | 'Archived';
  createdBy: string;
  updatedAt: string;
}

const PROJECT_NAMES = ['Northwind Privacy Programme', 'Harbor Health Rollout', 'Aster Retail EU', 'Cobalt Fintech', 'Juniper Logistics', 'Meridian Insurance', 'Orchid Edtech', 'Pinecrest Manufacturing', 'Quartz Media', 'Redwood SaaS', 'Summit Telecom', 'Tidewater Energy', 'Vantage Pharma'];

export const PROJECTS: Project[] = PROJECT_NAMES.map((name, i) => ({
  id: `p-${String(i + 1).padStart(2, '0')}`,
  name,
  status: i === 11 ? 'Archived' : 'Active',
  createdBy: i % 2 ? 'Alex Morgan' : 'Maya Fischer',
  updatedAt: new Date(Date.UTC(2026, 10, 28 - i)).toISOString(),
}));

const COMPANY_NAMES = ['Demo Finance Ltd', 'Bluebird Clinics', 'Copperline Retail', 'Delta Freight GmbH', 'Evergreen Schools', 'Foxglove Insurance', 'Granite Labs', 'Helios Energy', 'Ironwood Telecom', 'Juno Media', 'Kestrel Pharma', 'Lumen Software', 'Marigold Foods', 'Nimbus Travel', 'Opal Bank'];

export const COMPANIES: Company[] = [
  {
    id: 'test-corp',
    name: 'Test Corp',
    projectId: 'p-01',
    details: {
      parentEntity: 'Test Corp',
      employeeCount: '1000+',
      businessModel: 'B2C (Business to Consumer)',
      specialCategoryData: "Children's & Minors' Data Privacy, Employment & HR Data, Other Sector-Specific",
      industry: 'Healthcare',
      jurisdiction: 'India',
      website: 'https://www.testcorp.example',
    },
    dpoIds: ['u-dpo', 'u-08'],
    programOwner: 'Maya Fischer',
  },
  ...COMPANY_NAMES.map((name, i) => ({
    id: `c-${i + 2}`,
    name,
    projectId: PROJECTS[(i + 1) % PROJECTS.length]!.id,
    details: {
      parentEntity: name,
      employeeCount: ['101-200', '501-1000', '1000+'][i % 3]!,
      businessModel: ['B2B (Business to Business)', 'B2C (Business to Consumer)', 'B2B2C (Business to Business to Consumer)'][i % 3]!,
      specialCategoryData: '—',
      industry: ['Financial Services & Banking', 'Healthcare', 'Retail & E-commerce', 'Telecommunications', 'Education'][i % 5]!,
      jurisdiction: ['European Union', 'United Kingdom', 'United States', 'India'][i % 4]!,
      website: `https://www.${name.toLowerCase().split(' ')[0]}.example`,
    },
    dpoIds: [],
    programOwner: '—',
  })),
];

export const companyById = (id: string) => COMPANIES.find((c) => c.id === id);

export interface Department {
  id: string;
  name: string;
  type: string;
  structure: 'Centralised' | 'Decentralised';
  owner: string;
  priority: 'High' | 'Medium' | 'Low';
  unread: number;
}

export const DEPARTMENTS: Department[] = [
  { id: 'admin', name: 'Admin', type: 'Other', structure: 'Centralised', owner: '—', priority: 'High', unread: 0 },
  { id: 'finance', name: 'Finance', type: 'Finance', structure: 'Centralised', owner: 'Ines Novak', priority: 'High', unread: 3 },
  { id: 'hr', name: 'HR', type: 'HR', structure: 'Centralised', owner: 'Lena Lind', priority: 'High', unread: 2 },
  { id: 'marketing', name: 'Marketing', type: 'Marketing', structure: 'Decentralised', owner: '—', priority: 'Medium', unread: 0 },
  { id: 'operations', name: 'Operations', type: 'Operations', structure: 'Centralised', owner: 'Nadia Mensah', priority: 'Medium', unread: 0 },
];

/** Legal entities a department belongs to, where not all of them. */
export const DEPT_ENTITIES: Record<string, string> = { marketing: 'Test Corp US' };

/** Where the current departments live (the app store registers itself here, so added and renamed departments are found). */
let deptSource: () => Department[] = () => DEPARTMENTS;
export const setDepartmentSource = (fn: () => Department[]) => {
  deptSource = fn;
};
/** The company's current departments, as saved. Use `useApp((s) => s.records.departments)` in components so they re-render. */
export const currentDepartments = () => deptSource();
export const deptById = (id: string) => deptSource().find((d) => d.id === id) ?? DEPARTMENTS.find((d) => d.id === id);

export interface LegalEntity {
  id: string;
  name: string;
  country: string;
  type: string;
  jurisdictions: string[];
  registration: string;
  /** Data protection regulations that apply to this entity. */
  regulations?: string[];
  /** Sector-specific data protection regulations. */
  sectoral?: string[];
  /** Standards the entity follows. */
  standards?: string[];
  /** For reference only; access is assigned in Administration › Users. */
  owner?: string;
  /** US states covered, when the jurisdictions include the United States. */
  usStates?: string[];
}

/** Option lists copied from the live product's Company Profile forms. */
export const EMPLOYEE_COUNTS = ['Not set', '0-100', '101-200', '201-300', '301-400', '401-500', '501-1000', '1000+'] as const;
export const BUSINESS_MODELS = ['B2B (Business to Business)', 'B2C (Business to Consumer)', 'B2B2C (Business to Business to Consumer)', 'B2G (Business to Government)', 'B2B2B (Business to Business to Business)', 'D2C (Direct to Consumer)', 'C2C (Consumer to Consumer)', 'C2B (Consumer to Business)', 'G2C (Government to Citizen)', 'G2B (Government to Business)', 'G2G (Government to Government)', 'Marketplace / Multi-sided Platform', 'Other / Custom…'] as const;
export const SPECIAL_CATEGORY_DATA = ["Children's & Minors' Data Privacy", 'Employment & HR Data', 'Biometric Data', 'Education & Student Data', 'Health & Medical Data', 'Data Localization & Cross-Border Transfer Rules', 'Other Sector-Specific'] as const;
export const INDUSTRIES = ['Healthcare', 'Financial Services & Banking', 'Insurance', 'Telecommunications', 'Cybersecurity', 'Artificial Intelligence', 'Digital Platforms & Online Services', 'Energy & Utilities', 'Automotive & Connected Vehicles', 'Government & Public Sector', 'Marketing, Advertising & Adtech', 'Research, Clinical Trials & Genomics', 'Education', 'Retail & E-commerce'] as const;
export const JURISDICTION_OPTIONS = ['India', 'European Union', 'United Kingdom', 'United States of America', 'Alabama (US)', 'California (US)', 'Colorado (US)', 'Virginia (US)', 'Canada', 'Mexico', 'Brazil', 'Singapore', 'Australia', 'Japan', 'United Arab Emirates', 'Saudi Arabia'] as const;
/** US states offered when an entity's jurisdictions include the United States. */
export const US_STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'] as const;

export const DATA_PROTECTION_REGULATIONS = ['Digital Personal Data Protection Act (DPDPA) 2023', 'Digital Personal Data Protection Rules 2025', 'General Data Protection Regulation (GDPR)', 'UK GDPR & Data Protection Act 2018', 'California Consumer Privacy Act (CCPA) 2018', 'California Privacy Rights Act (CPRA) 2023', 'Alabama Personal Data Protection Act', 'Mexico LFPDPPP 2025', 'PIPEDA (Canada)', 'LGPD (Brazil)', 'PDPA (Singapore)'] as const;
export const SECTORAL_REGULATIONS = ['IRDAI Information and Cyber Security Guidelines 2023', 'RBI Master Direction on IT Governance 2023', 'SEBI Cybersecurity and Cyber Resilience Framework', 'HIPAA', 'GLBA', 'FERPA', 'COPPA', 'PCI DSS'] as const;
export const STANDARDS = ['DPDPA 2023 – Employer-Employee Data Processing', 'ISO/IEC 27001:2022', 'ISO/IEC 27701:2019', 'SOC 2 Type II', 'NIST Privacy Framework', 'NIST CSF 2.0'] as const;
export const DEPARTMENT_TYPES = ['HR', 'Engineering', 'Finance', 'IT & Security', 'Legal & Compliance', 'Marketing', 'Operations', 'Customer Support', 'Business Development', 'Data Analytics', 'Product', 'Other'] as const;

export const LEGAL_ENTITIES: LegalEntity[] = [
  { id: 'le-1', name: 'Test Corp', country: 'India', type: 'Parent Entity', jurisdictions: ['India'], registration: 'REG-0001', owner: 'Maya Fischer', regulations: ['Digital Personal Data Protection Act (DPDPA) 2023', 'Digital Personal Data Protection Rules 2025'], sectoral: ['IRDAI Information and Cyber Security Guidelines 2023'], standards: ['DPDPA 2023 – Employer-Employee Data Processing'] },
  { id: 'le-2', name: 'Test Corp US', country: 'United States', type: 'Subsidiary', jurisdictions: ['Alabama (US)', 'California (US)', 'United States of America'], usStates: ['Alabama', 'California'], registration: 'REG-0002', regulations: ['California Consumer Privacy Act (CCPA) 2018', 'California Privacy Rights Act (CPRA) 2023', 'Alabama Personal Data Protection Act'], sectoral: ['HIPAA'], standards: ['SOC 2 Type II', 'ISO/IEC 27701:2019', 'NIST Privacy Framework'], owner: 'Ines Novak' },
  { id: 'le-3', name: 'Test Corp Mexico', country: 'Mexico', type: 'Subsidiary', jurisdictions: ['Mexico'], registration: 'REG-0003', regulations: ['Mexico LFPDPPP 2025'] },
];
