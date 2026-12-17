import { useAuth } from './useAuth';
import { actionBySeedTask } from '../approvals/actions';
import { modeFor } from '../approvals/policy';

import { ROLES, type Role } from './roles';

export { ROLES, type Role };

export const ROLE_LABELS: Record<Role, string> = {
  enterprise_admin: 'Enterprise Admin',
  dpo: 'DPO',
  program_owner: 'Program Owner',
  consultant: 'Consultant',
  dept_owner: 'Dept Owner',
  dept_poc: 'Dept POC',
};

/** Approval ladder (proposed in the DUTRO Mechanism Sheet). Higher can act without approval. */
export const ROLE_RANK: Record<Role, number> = {
  dept_poc: 2, dept_owner: 3, consultant: 4.5, program_owner: 5, dpo: 6, enterprise_admin: 7,
};

/** Every gated capability. Anything not listed here is allowed for every role. */
export const CAPABILITIES = [
  'company.edit',
  'department.add',
  'department.edit',
  'legalEntity.view',
  'legalEntity.add',
  'legalEntity.edit',
  'legalEntity.delete',
  'department.delete',
  'control.add',
  'control.importMaster',
  'gap.add',
  'gap.edit',
  'nav.riskRegister',
  'nav.policyCentre',
  'nav.admin',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** Human-readable names, used by the access-request form and approvals table. */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  'company.edit': 'Edit company details',
  'department.add': 'Add department',
  'department.edit': 'Edit department',
  'legalEntity.view': 'View legal entities',
  'legalEntity.add': 'Add legal entity',
  'legalEntity.edit': 'Edit legal entity',
  'legalEntity.delete': 'Delete legal entity',
  'department.delete': 'Delete department',
  'control.add': 'Add control',
  'control.importMaster': 'Import from master DB',
  'gap.add': 'Add gap',
  'gap.edit': 'Edit gap',
  'nav.riskRegister': 'Open Risk Register',
  'nav.policyCentre': 'Open Policy Centre',
  'nav.admin': 'Open Administration',
};

/** Sidebar landscapes and the screens in each. Used by the access-request form. */
export const LANDSCAPES: Record<string, string[]> = {
  'Company Landscape': ['Company Profile', 'Global Framework', 'Dashboard', 'Data Lineage', 'Workspace'],
  'Department Landscape': ['Discovery', 'Vendors', 'Evidence Bank'],
  'Risk Landscape': ['Gap Analysis', 'Risk Register', 'Reports'],
  'Trust Landscape': ['Compliance Log', 'Policy Centre', 'Regulatory Intelligence'],
  'Consent Landscape': [
    // Cookie Consent sidebar
    'Cookie Consent › Dashboard',
    'Cookie Consent › Scans',
    'Cookie Consent › Inventory',
    'Cookie Consent › Consent testing',
    'Cookie Consent › Banner Design',
    'Cookie Consent › Cookie Policy',
    'Cookie Consent › Consent Ledger',
    'Cookie Consent › Integrations',
    'Cookie Consent › Releases',
    'Cookie Consent › Domain Settings',
    // Universal Consent tabs
    'Universal Consent › Purposes & data',
    'Universal Consent › Privacy notices',
    'Universal Consent › Collection points',
    'Universal Consent › Consent ledger',
  ],
  Administration: ['Admin Panel', 'Projects', 'Users', 'Prompts', 'Pending case laws'],
};

export interface CapabilityContext {
  /** Title-case action shown in the access-request form, e.g. "Edit Company Details". */
  action: string;
  landscape: string;
  screen: string;
}

/** Where each guarded action lives, so a request raised from a Forbidden toast is pre-filled. */
export const CAPABILITY_CONTEXT: Record<Capability, CapabilityContext> = {
  'company.edit': { action: 'Edit Company Details', landscape: 'Company Landscape', screen: 'Company Profile' },
  'department.add': { action: 'Add Department', landscape: 'Company Landscape', screen: 'Company Profile › Departments' },
  'department.edit': { action: 'Edit Department', landscape: 'Company Landscape', screen: 'Company Profile › Departments' },
  'legalEntity.view': { action: 'View Legal Entities', landscape: 'Company Landscape', screen: 'Company Profile › Legal Entities' },
  'legalEntity.add': { action: 'Add Legal Entity', landscape: 'Company Landscape', screen: 'Company Profile › Legal Entities' },
  'legalEntity.edit': { action: 'Edit Legal Entity', landscape: 'Company Landscape', screen: 'Company Profile › Legal Entities' },
  'legalEntity.delete': { action: 'Delete Legal Entity', landscape: 'Company Landscape', screen: 'Company Profile › Legal Entities' },
  'department.delete': { action: 'Delete Department', landscape: 'Company Landscape', screen: 'Company Profile › Departments' },
  'control.add': { action: 'Add Control', landscape: 'Company Landscape', screen: 'Global Framework' },
  'control.importMaster': { action: 'Import from Master DB', landscape: 'Company Landscape', screen: 'Global Framework' },
  'gap.add': { action: 'Add Gap', landscape: 'Risk Landscape', screen: 'Gap Analysis' },
  'gap.edit': { action: 'Edit Gap', landscape: 'Risk Landscape', screen: 'Gap Analysis' },
  'nav.riskRegister': { action: 'Open Risk Register', landscape: 'Risk Landscape', screen: 'Risk Register' },
  'nav.policyCentre': { action: 'Open Policy Centre', landscape: 'Trust Landscape', screen: 'Policy Centre' },
  'nav.admin': { action: 'Open Administration', landscape: 'Administration', screen: 'Admin Panel' },
};

const every = (value: boolean) => Object.fromEntries(CAPABILITIES.map((c) => [c, value])) as Record<Capability, boolean>;

const only = (...caps: Capability[]) => ({ ...every(false), ...Object.fromEntries(caps.map((c) => [c, true])) }) as Record<Capability, boolean>;

/**
 * Direct permissions per role. DPO mirrors the live product (every gated action refused).
 * The other roles follow the UI Guide for actions that are not covered by an approval rule.
 */
export const MATRIX: Record<Role, Record<Capability, boolean>> = {
  enterprise_admin: every(true),
  dpo: every(false),
  program_owner: only('legalEntity.view', 'legalEntity.add', 'department.add', 'nav.riskRegister', 'nav.policyCentre'),
  consultant: only('legalEntity.view', 'legalEntity.add', 'department.add', 'nav.riskRegister', 'nav.policyCentre'),
  dept_owner: only('nav.riskRegister'),
  dept_poc: only('nav.riskRegister'),
};

/** Gated buttons whose change goes through an approval task (ids from rules.generated.ts). */
export const CAPABILITY_APPROVAL: Partial<Record<Capability, string>> = {
  'company.edit': 'edit-company-details',
  'department.edit': 'edit-a-department',
  'legalEntity.edit': 'edit-a-legal-entity',
  'control.add': 'add-or-delete-a-single-control',
  'control.importMaster': 'import-framework-controls-spreadsheet-or-master-db',
  'gap.add': 'add-or-edit-a-gap',
  'gap.edit': 'add-or-edit-a-gap',
  // Approvers of policies and risks need the page to review them in place.
  'nav.policyCentre': 'send-a-policy-for-review-approve-and-publish-it',
  'nav.riskRegister': 'add-or-edit-a-risk',
};

/**
 * How a role may carry out an approval task:
 * - 'submit': its change is held until approved (role is listed under Submitted by),
 * - 'direct': no approval needed (Level 1, Level 2 or higher on the ladder),
 * - 'denied': the role takes no part in the task.
 */
export function approvalMode(role: Role | null, taskId: string): 'submit' | 'direct' | 'denied' {
  const action = actionBySeedTask(taskId);
  if (!role || !action) return 'denied';
  return modeFor(role, action.id);
}

/**
 * True when the role has the capability, or when it has been granted at runtime
 * (approved access request). `overrides` defaults to the live useAuth store.
 */
export function can(role: Role | null, cap: Capability, overrides: readonly Capability[] = useAuth.getState().grantedOverrides): boolean {
  if (!role) return false;
  if (MATRIX[role][cap] || overrides.includes(cap)) return true;
  const task = CAPABILITY_APPROVAL[cap];
  return !!task && approvalMode(role, task) !== 'denied';
}
