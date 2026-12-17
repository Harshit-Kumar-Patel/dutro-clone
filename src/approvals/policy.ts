import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ROLES, type Role } from '../auth/roles';
import { MATRIX, ROLE_LABELS, ROLE_RANK, type Capability } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { DEMO_USERS, roleForUser } from '../mock/users';
import { FEATURES } from '../lib/features';
import { uid } from '../lib/util';
import { APPROVAL_RULES } from './rules.generated';
import { ACTIONS, actionById, setDiscoveredSource, type ActionDef } from './actions';

export type ApprovalStyle = 'any-level-can-finish' | 'every-level-must-approve';
export type ActionKind = 'data' | 'agent' | 'export' | 'send' | 'view';

export const SCREEN_FOR_ROUTE: Record<string, string> = {
  '/companies': 'Companies',
  '/admin': 'Admin Panel',
  '/admin/projects': 'Projects',
  '/admin/users': 'Users',
  '/admin/prompts': 'Prompts',
  '/admin/case-laws': 'Pending case laws',
  '/admin/approvals': 'Approval Mechanisms',
  '/c/:companyId/profile': 'Company Profile',
  '/c/:companyId/framework': 'Global Framework',
  '/c/:companyId/dashboard': 'Dashboard',
  '/c/:companyId/lineage': 'Data Lineage',
  '/c/:companyId/workspace': 'Workspace',
  '/c/:companyId/discovery/:deptId': 'Discovery',
  '/c/:companyId/discovery/:deptId/process/:processId': 'Discovery',
  '/c/:companyId/discovery/:deptId/process/:processId/control-mapping': 'Discovery',
  '/c/:companyId/discovery/:deptId/process/:processId/gap-analysis': 'Discovery',
  '/c/:companyId/discovery/:deptId/process/:processId/pia': 'Discovery',
  '/c/:companyId/vendors': 'Vendors',
  '/c/:companyId/evidence': 'Evidence Bank',
  '/c/:companyId/org-assessment': 'Org-Wide Gap Assessment',
  '/c/:companyId/gaps': 'Gap Analysis',
  '/c/:companyId/risks': 'Risk Register',
  '/c/:companyId/reports': 'Reports',
  '/c/:companyId/compliance-log': 'Compliance Log',
  '/c/:companyId/policies': 'Policy Centre',
  '/c/:companyId/regulatory': 'Regulatory Intelligence',
  '/c/:companyId/consent': 'Dashboard',
  '/c/:companyId/consent/dashboard': 'Dashboard',
  '/c/:companyId/consent/purposes': 'Purpose Library',
  '/c/:companyId/consent/collection-points': 'Collection Point Library',
  '/c/:companyId/consent/journeys': 'Consent Journeys',
  '/c/:companyId/consent/journeys/new': 'Consent Journeys',
  '/c/:companyId/consent/journeys/:journeyId': 'Consent Journeys',
  '/c/:companyId/consent/journeys/:journeyId/setup': 'Consent Journeys',
  '/c/:companyId/consent/legacy': 'Legacy Consent',
  '/c/:companyId/consent/ledger': 'Consent Ledger',
  '/c/:companyId/consent/portal': 'Consent Portal',
  '/c/:companyId/consent/integrations': 'Integrations',
  '/c/:companyId/consent/releases': 'Releases',
  '/c/:companyId/consent/activity': 'Activity Log',
  '/c/:companyId/settings': 'Settings',
  '/c/:companyId/approvals': 'Approvals',
  '/c/:companyId/cookie/dashboard': 'Dashboard',
  '/c/:companyId/cookie/scans': 'Scans',
  '/c/:companyId/cookie/inventory': 'Inventory',
  '/c/:companyId/cookie/testing': 'Consent testing',
  '/c/:companyId/cookie/banner': 'Banner Design',
  '/c/:companyId/cookie/policy': 'Cookie Policy',
  '/c/:companyId/cookie/ledger': 'Consent Ledger',
  '/c/:companyId/cookie/integrations': 'Integrations',
  '/c/:companyId/cookie/releases': 'Releases',
  '/c/:companyId/cookie/domains': 'Domain Settings',
};

export interface RuleConfirm {
  enabled: boolean;
  title?: string;
  body?: string;
  confirmLabel?: string;
}

export interface RuleTexts {
  directLabel?: string;
  submitLabel?: string;
  submittedMessage?: string;
  pendingBadge?: string;
  approveLabel?: string;
  escalateLabel?: string;
  rejectLabel?: string;
  confirm?: RuleConfirm;
}

export interface Rule {
  approval: boolean;
  whoCanUse: Role[];
  submitters: Role[];
  chain: Role[];
  style: ApprovalStyle;
  note?: string;
  texts?: RuleTexts;
}

export interface SavedRule extends Rule {
  actionId: string;
  updatedAt: string;
  updatedBy: string;
}

export interface RuleChange {
  id: string;
  actionId: string;
  at: string;
  by: string;
  byRole: Role;
  before: Rule | null;
  after: Rule | null;
}

export interface OneTimePass {
  id: string;
  actionId: string;
  userId: string;
  target?: string;
  requestId: string;
  grantedAt: string;
  usedAt?: string;
}

interface PolicyState {
  saved: Record<string, SavedRule>;
  discovered: ActionDef[];
  log: RuleChange[];
  passes: OneTimePass[];
  setRule: (actionId: string, rule: Rule) => void;
  resetRule: (actionId: string) => void;
  resetAll: () => void;
  registerDiscovered: (def: ActionDef) => void;
  updateDiscoveredKind: (actionId: string, kind: ActionKind) => void;
  removeDiscovered: (actionId: string) => void;
  grantPass: (p: Omit<OneTimePass, 'id' | 'grantedAt'>) => void;
  usePass: (actionId: string, userId: string, target?: string) => boolean;
}

function actorInfo(): { by: string; byRole: Role } {
  const { userId, role } = useAuth.getState();
  const person = DEMO_USERS.find((u) => u.id === userId);
  return {
    by: person?.name ?? 'Unknown user',
    byRole: role ?? 'enterprise_admin',
  };
}

export const usePolicy = create<PolicyState>()(
  persist(
    (set, get) => ({
      saved: {},
      discovered: [],
      log: [],
      passes: [],

      setRule: (actionId, rule) => {
        const { by, byRole } = actorInfo();
        const at = new Date().toISOString();
        const prev = get().saved[actionId];
        const before: Rule | null = prev
          ? {
              approval: prev.approval,
              whoCanUse: prev.whoCanUse,
              submitters: prev.submitters,
              chain: prev.chain,
              style: prev.style,
              ...(prev.note ? { note: prev.note } : {}),
              ...(prev.texts ? { texts: prev.texts } : {}),
            }
          : null;
        const cleanRule: Rule = {
          approval: rule.approval,
          whoCanUse: [...rule.whoCanUse],
          submitters: [...rule.submitters],
          chain: [...rule.chain],
          style: rule.style,
          ...(rule.note?.trim() ? { note: rule.note.trim() } : {}),
          ...(rule.texts ? { texts: rule.texts } : {}),
        };
        const entry: RuleChange = {
          id: uid('rc'),
          actionId,
          at,
          by,
          byRole,
          before,
          after: cleanRule,
        };
        set({
          saved: {
            ...get().saved,
            [actionId]: { ...cleanRule, actionId, updatedAt: at, updatedBy: by },
          },
          log: [entry, ...get().log].slice(0, 500),
        });
      },

      resetRule: (actionId) => {
        const prev = get().saved[actionId];
        if (!prev) return;
        const { by, byRole } = actorInfo();
        const at = new Date().toISOString();
        const before: Rule = {
          approval: prev.approval,
          whoCanUse: prev.whoCanUse,
          submitters: prev.submitters,
          chain: prev.chain,
          style: prev.style,
          ...(prev.note ? { note: prev.note } : {}),
        };
        const nextSaved = { ...get().saved };
        delete nextSaved[actionId];
        const entry: RuleChange = {
          id: uid('rc'),
          actionId,
          at,
          by,
          byRole,
          before,
          after: null,
        };
        set({
          saved: nextSaved,
          log: [entry, ...get().log].slice(0, 500),
        });
      },

      resetAll: () => {
        const { by, byRole } = actorInfo();
        const at = new Date().toISOString();
        const entries: RuleChange[] = Object.entries(get().saved).map(([actionId, prev]) => ({
          id: uid('rc'),
          actionId,
          at,
          by,
          byRole,
          before: {
            approval: prev.approval,
            whoCanUse: prev.whoCanUse,
            submitters: prev.submitters,
            chain: prev.chain,
            style: prev.style,
            ...(prev.note ? { note: prev.note } : {}),
            ...(prev.texts ? { texts: prev.texts } : {}),
          },
          after: null,
        }));
        set({
          saved: {},
          log: [...entries, ...get().log].slice(0, 500),
        });
      },

      registerDiscovered: (def) => {
        if (actionById(def.id) || get().discovered.some((d) => d.id === def.id)) return;
        set({ discovered: [...get().discovered, { ...def, discovered: true }] });
      },

      updateDiscoveredKind: (actionId, kind) => {
        set({
          discovered: get().discovered.map((d) => (d.id === actionId ? { ...d, kind } : d)),
        });
      },

      removeDiscovered: (actionId) => {
        set({
          discovered: get().discovered.filter((d) => d.id !== actionId),
        });
      },

      grantPass: (p) => {
        const pass: OneTimePass = {
          ...p,
          id: uid('otp'),
          grantedAt: new Date().toISOString(),
        };
        set({ passes: [pass, ...get().passes] });
      },

      usePass: (actionId, userId, target) => {
        const idx = get().passes.findIndex(
          (p) =>
            !p.usedAt &&
            p.actionId === actionId &&
            p.userId === userId &&
            (target === undefined || p.target === undefined || p.target === target),
        );
        if (idx === -1) return false;
        const at = new Date().toISOString();
        set({
          passes: get().passes.map((p, i) => (i === idx ? { ...p, usedAt: at } : p)),
        });
        return true;
      },
    }),
    {
      name: 'dutro-approval-policy',
      version: 3,
      migrate: (persistedState, version) => migratePolicyState(persistedState as Partial<PolicyState> | undefined, version),
    },
  ),
);

export function migratePolicyState(
  state: Partial<PolicyState> | undefined,
  version: number,
): Partial<PolicyState> {
  if (!state) return {};
  if (version >= 3) return state;

  const saved: Record<string, SavedRule> = { ...(state.saved ?? {}) };
  if (version < 3) {
    for (const id of Object.keys(saved)) {
      if (id.startsWith('consent.universal.')) {
        delete saved[id];
      }
    }
  }
  const discoveredInput = Array.isArray(state.discovered) ? state.discovered : [];
  if (version >= 2) {
    return { ...state, saved };
  }
  const nextDiscovered: ActionDef[] = [];

  for (const d of discoveredInput) {
    const existingRule = saved[d.id];
    // 1. Drop discovered entries that have no saved rule
    if (!existingRule) continue;

    // Resolve fixed screen name via SCREEN_FOR_ROUTE
    let fixedScreen = d.screen;
    if (d.id.startsWith('auto:')) {
      const rest = d.id.slice('auto:'.length);
      const colonIdx = rest.indexOf(':');
      const routePattern = colonIdx === -1 ? rest : rest.slice(0, colonIdx);
      if (SCREEN_FOR_ROUTE[routePattern]) {
        fixedScreen = SCREEN_FOR_ROUTE[routePattern];
      }
    }
    if (fixedScreen === 'Framework Library') {
      fixedScreen = 'Global Framework';
    }

    // 2. Move rules saved on discovered ids to matching registered id (same screen & label)
    const match = ACTIONS.find(
      (a) =>
        a.screen === fixedScreen &&
        a.label.trim().toLowerCase() === d.label.trim().toLowerCase(),
    );
    if (match) {
      if (!saved[match.id]) {
        saved[match.id] = { ...existingRule, actionId: match.id };
      }
      delete saved[d.id];
      continue;
    }

    // 3. Keep any that cannot be matched, with screen fixed through SCREEN_FOR_ROUTE
    nextDiscovered.push({ ...d, screen: fixedScreen, discovered: true });
  }

  return {
    ...state,
    saved,
    discovered: nextDiscovered,
  };
}

export function defaultRule(actionId: string): Rule {
  const def = actionById(actionId);
  const seed = def?.seedTask ? APPROVAL_RULES.find((r) => r.id === def.seedTask) : undefined;
  if (seed) {
    const chain: Role[] = seed.l2 && seed.l2 !== seed.l1 ? [seed.l1, seed.l2] : [seed.l1];
    const submitters = [...seed.submittedBy];
    const directRoles = ROLES.filter(
      (r) =>
        !submitters.includes(r) &&
        (r === seed.l1 || r === seed.l2 || ROLE_RANK[r] >= ROLE_RANK[seed.l1]),
    );
    const whoCanUse = ROLES.filter((r) => submitters.includes(r) || directRoles.includes(r));
    return {
      approval: true,
      whoCanUse,
      submitters,
      chain,
      style: 'any-level-can-finish',
    };
  }
  const cap = def?.capability as Capability | undefined;
  const whoCanUse = cap ? ROLES.filter((r) => MATRIX[r][cap]) : [...ROLES];
  return {
    approval: false,
    whoCanUse,
    submitters: [],
    chain: ['dpo'],
    style: 'any-level-can-finish',
  };
}

export function ruleFor(actionId: string): Rule {
  if (!FEATURES.approvals) return defaultRule(actionId);
  const saved = usePolicy.getState().saved[actionId];
  if (!saved) return defaultRule(actionId);
  return {
    approval: saved.approval,
    whoCanUse: saved.whoCanUse,
    submitters: saved.submitters,
    chain: saved.chain,
    style: saved.style,
    note: saved.note,
    texts: saved.texts,
  };
}

export function formatRuleText(
  template: string | undefined,
  fallback: string,
  ctx: {
    actionId?: string;
    actionLabel?: string;
    chain?: Role[];
    level?: number;
    submitterName?: string;
  },
): string {
  const raw = template?.trim() ? template : fallback;
  const chain = ctx.chain ?? [];
  const idx = Math.max(0, (ctx.level ?? 1) - 1);
  const approverRole = chain[idx];
  const nextRole = chain[idx + 1];
  const actionDef = ctx.actionId ? actionById(ctx.actionId) : undefined;
  const action = ctx.actionLabel ?? actionDef?.label ?? '';
  const approver = approverRole ? roleWithPerson(approverRole) : '';
  const approverRoleLabel = approverRole ? ROLE_LABELS[approverRole] : '';
  const next = nextRole ? roleWithPerson(nextRole) : '';
  const submitter = ctx.submitterName ?? '';

  return raw
    .replace(/\{approver\}/g, approver)
    .replace(/\{approverRole\}/g, approverRoleLabel)
    .replace(/\{next\}/g, next)
    .replace(/\{submitter\}/g, submitter)
    .replace(/\{action\}/g, action);
}

setDiscoveredSource(() => usePolicy.getState().discovered);

export function modeFor(role: Role | null, actionId: string): 'direct' | 'submit' | 'denied' {
  if (!role) return 'denied';
  if (!FEATURES.approvals) {
    return defaultRule(actionId).whoCanUse.includes(role) ? 'direct' : 'denied';
  }
  const rule = ruleFor(actionId);
  if (!rule.whoCanUse.includes(role)) return 'denied';
  if (!rule.approval) return 'direct';
  if (rule.chain.includes(role)) return 'direct';
  if (rule.submitters.includes(role)) return 'submit';
  return 'direct';
}

function roleWithPerson(role: Role): string {
  const person = DEMO_USERS.find((u) => roleForUser(u) === role);
  return person ? `${ROLE_LABELS[role]} (${person.name})` : ROLE_LABELS[role];
}

function formatRoleList(roles: Role[]): string {
  if (!roles.length) return 'no one';
  const names = roles.map((r) => ROLE_LABELS[r]);
  if (names.length === 1) return names[0]!;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function describeRule(rule: Rule): string {
  const blocked = ROLES.filter((r) => !rule.whoCanUse.includes(r));
  if (!rule.approval) {
    const allowedText = rule.whoCanUse.length === ROLES.length ? 'everyone' : formatRoleList(rule.whoCanUse);
    const blockedText = blocked.length ? ` Blocked for: ${formatRoleList(blocked)}.` : '';
    return `No approval on this action. It runs straight away for: ${allowedText}.${blockedText}`;
  }
  const parts: string[] = [];
  if (rule.submitters.length && rule.chain.length) {
    const subText = formatRoleList(rule.submitters);
    parts.push(`${subText}'s click is sent to ${roleWithPerson(rule.chain[0]!)} for review.`);
  }
  if (rule.chain.length > 0) {
    const steps: string[] = [];
    for (let i = 0; i < rule.chain.length; i++) {
      const cur = rule.chain[i]!;
      const next = rule.chain[i + 1];
      if (rule.style === 'any-level-can-finish') {
        steps.push(
          next
            ? `${ROLE_LABELS[cur]} can approve it or escalate to ${roleWithPerson(next)}`
            : `${ROLE_LABELS[cur]} can approve or reject it`,
        );
      } else {
        steps.push(
          next
            ? `${ROLE_LABELS[cur]} approves to pass to ${roleWithPerson(next)}`
            : `${ROLE_LABELS[cur]} gives final approval`,
        );
      }
    }
    parts.push(`${steps.join('; ')}.`);
  }
  const direct = rule.whoCanUse.filter((r) => !rule.submitters.includes(r) || rule.chain.includes(r));
  if (direct.length) {
    parts.push(`${formatRoleList(direct)} ${direct.length === 1 ? 'acts' : 'act'} directly.`);
  }
  if (blocked.length) {
    parts.push(`${formatRoleList(blocked)} ${blocked.length === 1 ? 'is' : 'are'} blocked.`);
  }
  return parts.join(' ');
}

export function validateRule(rule: Rule): string[] {
  const errors: string[] = [];
  if (rule.approval) {
    if (rule.chain.length < 1) errors.push('With approval on, the chain must have at least 1 level.');
    if (new Set(rule.chain).size !== rule.chain.length) errors.push('Each role may appear only once in the chain.');
    if (rule.submitters.length < 1) errors.push('With approval on, select at least one role under Submit for review.');
    const overlap = rule.submitters.filter((r) => rule.chain.includes(r));
    if (overlap.length) errors.push(`A submitter cannot also be in the chain (${overlap.map((r) => ROLE_LABELS[r]).join(', ')}).`);
    const notAllowed = rule.chain.filter((r) => !rule.whoCanUse.includes(r));
    if (notAllowed.length) errors.push(`Every chain role must be in Who can use it (${notAllowed.map((r) => ROLE_LABELS[r]).join(', ')}).`);
  }
  return errors;
}

export function hasUnusedPass(actionId: string, userId: string | null, target?: string): boolean {
  if (!userId) return false;
  return usePolicy
    .getState()
    .passes.some(
      (p) =>
        !p.usedAt &&
        p.actionId === actionId &&
        p.userId === userId &&
        (target === undefined || p.target === undefined || p.target === target),
    );
}
