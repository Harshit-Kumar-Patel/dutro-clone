import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CAPABILITY_CONTEXT, type Capability, type Role } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { COMPANIES, PROJECTS, type Company, type Project, DEPT_ENTITIES } from '../mock/companies';
import type { StoredFile } from '../lib/files';

export interface ProjectCompany { id: string; name: string; people: number; updatedAt: string; letterhead?: StoredFile }
import { LAW_UNLOCKS, SSO_ORGS, type LawUnlock } from '../mock/admin';

export type SsoOrg = (typeof SSO_ORGS)[number];
import { DEMO_USERS, USERS, roleForUser, type User } from '../mock/users';
import { uid } from '../lib/util';
import { useApprovals } from '../approvals/store';
import { useGuide } from '../selfserve/store';
import { type FeedEntry,
  AI_MAPPINGS, BUSINESS_PROCESSES, EVIDENCE_FOLDERS, EVIDENCE_ITEMS, FINDINGS, GAPS, POLICIES, RISKS, VENDORS, seedActions,
  type AiMapping, type BusinessProcess, type Dfd, type EvidenceFolder, type EvidenceItem, type Finding, type Gap, type Policy,
  type Risk, type Signup, type Vendor,
} from '../mock/records';
import { DEPARTMENTS, LEGAL_ENTITIES, setDepartmentSource, type Department, type LegalEntity } from '../mock/companies';
import { CONTROLS, type Control } from '../mock/controls';
import { PURPOSES, RELEASES } from '../mock/consent';
import { MESSAGES, type Message } from '../mock/workspace';
import type { BpControl, BpFinding, Pia, RopaRecord } from '../mock/ropa';
import { SEED_BP_CONTROLS, SEED_BP_FINDINGS, SEED_PIAS, SEED_REGISTER_GAPS, SEED_ROPA } from '../mock/ropaSeed';

export type Release = { id: string; version: string; status: string; author: string; at: string };
export type Purpose = (typeof PURPOSES)[number] & { status: string; version: number; history?: { version: number; name: string; data: string[]; at: string; reason?: string }[] };

export type DeptRow = Department & { legalEntities: string };

/** Register records that approvals can change after a decision, so they live in the store. */
export interface Records {
  vendors: Vendor[];
  gaps: Gap[];
  risks: Risk[];
  evidenceFolders: EvidenceFolder[];
  departments: DeptRow[];
  evidenceItems: EvidenceItem[];
  controls: Control[];
  legalEntities: LegalEntity[];
  policies: Policy[];
  releases: Release[];
  purposes: Purpose[];
  findings: Finding[];
  aiMappings: AiMapping[];
  dfds: Dfd[];
  signups: Signup[];
  messages: Message[];
  /** What people did (changes, submissions, decisions), newest first. Feeds the Dashboard's Compliance Feed. */
  activity: FeedEntry[];
  /** Business process record details (Discovery › Business Process), one per process. */
  ropa: RopaRecord[];
  /** Control Mapping agent results. */
  bpControls: BpControl[];
  /** ROPA Gap Analysis agent findings. */
  bpFindings: BpFinding[];
  /** Privacy impact assessments, one per process. */
  pias: Pia[];
}

export type ListKey = keyof Records;

export interface AccessRequest {
  id: string;
  userId: string;
  /** Set when raised from a Forbidden toast; null for a free-form request from Settings. */
  capability: Capability | null;
  action: string;
  landscape: string;
  screen: string;
  reason: string;
  approverRole: string;
  status: 'Pending' | 'Approved' | 'Declined';
  createdAt: string;
  decidedBy: string | null;
}

export interface AccessRequestInput {
  capability: Capability | null;
  action: string;
  landscape: string;
  screen: string;
  reason: string;
  approverRole: string;
}

/** Fills in action/landscape/screen for requests saved before those fields existed. */
export function requestDetails(r: AccessRequest): { action: string; landscape: string; screen: string } {
  const ctx = r.capability ? CAPABILITY_CONTEXT[r.capability] : null;
  return { action: r.action ?? ctx?.action ?? '—', landscape: r.landscape ?? ctx?.landscape ?? '—', screen: r.screen ?? ctx?.screen ?? '—' };
}

export interface InboxNote {
  id: string;
  userId: string;
  variant: 'success' | 'info' | 'error';
  title: string;
  body: string;
}

interface AppState {
  theme: 'light' | 'dark';
  /** Interface zoom in percent (Appearance › Text size). */
  uiScale: number;
  lastCompanyId: string;
  sidebarCollapsed: boolean;
  companyEdits: Record<string, Partial<Company['details']>>;
  /** Approved access requests per user; copied into useAuth.grantedOverrides at sign-in. */
  grants: Record<string, Capability[]>;
  accessRequests: AccessRequest[];
  lawUnlocks: LawUnlock[];
  inbox: InboxNote[];
  processes: BusinessProcess[];
  records: Records;
  /** SHA-256 of passwords users set themselves (Settings › Security or a reset link), by lower-case email. */
  passwords: Record<string, string>;
  /** Profile changes (name, phone) by user id. */
  profileEdits: Record<string, { name?: string; phone?: string }>;
  /** Identity providers onboarded for client sign-in, by email domain. */
  ssoOrgs: SsoOrg[];
  /** Admin changes to users (role, status, assignments) and removed user ids. */
  userEdits: Record<string, Partial<User>>;
  removedUsers: string[];
  projects: Project[];
  /** Companies per project (seeded lazily from the company list), letterheads and project activity. */
  projectCompanies: Record<string, ProjectCompany[]>;
  projectLog: Record<string, { at: string; text: string }[]>;
  updateUser: (u: User) => void;
  removeUser: (id: string) => void;

  /**
   * Sign-in. A seeded account works with any password until its user sets one; after that the
   * password must match. Returns 'wrong-password' when it does not.
   */
  login: (email: string, passwordHash?: string) => { user: User; role: Role } | null | 'wrong-password';
  setPassword: (email: string, hash: string) => void;
  editProfile: (userId: string, patch: { name?: string; phone?: string }) => void;
  logout: () => void;
  /** Demo role switch: signs in as the seeded account that has this role. */
  switchToRole: (role: Role) => User | null;
  toggleTheme: () => void;
  setCompany: (id: string) => void;
  toggleSidebar: () => void;
  editCompany: (id: string, patch: Partial<Company['details']>) => void;
  requestAccess: (input: AccessRequestInput) => void;
  decideAccess: (id: string, approve: boolean) => void;
  decideLaw: (id: string, approve: boolean) => void;
  consumeInbox: (userId: string) => InboxNote[];
  /** Creates a Draft business process in the department and returns its id. */
  createProcess: (department: string) => string;
  updateProcess: (id: string, patch: Partial<BusinessProcess>) => void;
  /** Replaces one or more record lists, e.g. setRecords({ gaps: [...] }). */
  setRecords: (patch: Partial<Records>) => void;
  resetDemo: () => void;
}

const initial = {
  theme: 'light' as const,
  uiScale: 100,
  lastCompanyId: 'test-corp',
  sidebarCollapsed: false,
  companyEdits: {},
  grants: {},
  accessRequests: [] as AccessRequest[],
  lawUnlocks: LAW_UNLOCKS,
  inbox: [] as InboxNote[],
  processes: BUSINESS_PROCESSES,
  passwords: {} as Record<string, string>,
  profileEdits: {} as Record<string, { name?: string; phone?: string }>,
  ssoOrgs: SSO_ORGS as SsoOrg[],
  userEdits: {} as Record<string, Partial<User>>,
  removedUsers: [] as string[],
  projects: PROJECTS,
  projectCompanies: {} as Record<string, ProjectCompany[]>,
  projectLog: {} as Record<string, { at: string; text: string }[]>,
  records: {
    vendors: VENDORS,
    gaps: [...[...SEED_REGISTER_GAPS].reverse(), ...GAPS.map((g) => ({ ...g, actions: seedActions(g.id, g.owner) }))],
    risks: RISKS,
    evidenceFolders: EVIDENCE_FOLDERS,
    departments: DEPARTMENTS.map((d) => ({ ...d, legalEntities: DEPT_ENTITIES[d.id] ?? 'All Legal Entities' })),
    evidenceItems: EVIDENCE_ITEMS,
    controls: CONTROLS,
    legalEntities: LEGAL_ENTITIES,
    policies: POLICIES,
    releases: RELEASES.map((r) => ({ ...r, id: r.version })),
    purposes: PURPOSES as Purpose[],
    findings: FINDINGS,
    aiMappings: AI_MAPPINGS,
    dfds: DEPARTMENTS.map((d) => ({ id: d.id, status: 'Draft' as const, updatedAt: new Date().toISOString() })),
    signups: [],
    messages: MESSAGES,
    activity: [],
    ropa: SEED_ROPA,
    bpControls: SEED_BP_CONTROLS,
    bpFindings: SEED_BP_FINDINGS,
    pias: SEED_PIAS,
  } as Records,
};

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial,

      login: (email, passwordHash) => {
        const user = DEMO_USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
        if (!user) return null;
        const set_ = get().passwords[user.email.toLowerCase()];
        if (set_ && set_ !== passwordHash) return 'wrong-password';
        const role = roleForUser(user);
        useAuth.getState().signIn(user.id, role, get().grants[user.id] ?? []);
        return { user, role };
      },
      logout: () => useAuth.getState().signOut(),
      switchToRole: (role) => {
        const user = DEMO_USERS.find((u) => roleForUser(u) === role);
        if (!user) return null;
        useAuth.getState().signIn(user.id, role, get().grants[user.id] ?? []);
        return user;
      },
      updateUser: (u) => set({ userEdits: { ...get().userEdits, [u.id]: u } }),
      removeUser: (id) => set({ removedUsers: [...get().removedUsers, id] }),
      setPassword: (email, hash) => set({ passwords: { ...get().passwords, [email.toLowerCase()]: hash } }),
      editProfile: (userId, patch) => set({ profileEdits: { ...get().profileEdits, [userId]: { ...get().profileEdits[userId], ...patch } } }),
      toggleTheme: () => set({ theme: get().theme === 'light' ? 'dark' : 'light' }),
      setCompany: (id) => set({ lastCompanyId: id }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      editCompany: (id, patch) => set({ companyEdits: { ...get().companyEdits, [id]: { ...get().companyEdits[id], ...patch } } }),

      requestAccess: (input) => {
        const userId = useAuth.getState().userId;
        if (!userId) return;
        set({
          accessRequests: [
            { id: uid('ar'), userId, ...input, status: 'Pending', createdAt: new Date().toISOString(), decidedBy: null },
            ...get().accessRequests,
          ],
        });
      },

      decideAccess: (id, approve) => {
        const { accessRequests, grants, inbox } = get();
        const req = accessRequests.find((r) => r.id === id);
        if (!req) return;
        const auth = useAuth.getState();
        const { action, screen } = requestDetails(req);
        const label = `${action.toLowerCase()} on ${screen}`;
        const cap = req.capability;
        set({
          accessRequests: accessRequests.map((r) => (r.id === id ? { ...r, status: approve ? 'Approved' : 'Declined', decidedBy: auth.userId } : r)),
          grants: approve && cap ? { ...grants, [req.userId]: Array.from(new Set([...(grants[req.userId] ?? []), cap])) } : grants,
          inbox: [
            ...inbox,
            {
              id: uid('n'),
              userId: req.userId,
              variant: approve ? 'success' : 'error',
              title: approve ? 'Access approved' : 'Access request declined',
              body: approve ? (cap ? `You can now ${label}.` : `Your request to ${label} was approved. An admin will set it up.`) : `Your request to ${label} was declined.`,
            },
          ],
        });
        // If the requester is the person signed in right now, apply the grant immediately.
        if (approve && cap && req.userId === auth.userId) auth.grant(cap);
      },

      decideLaw: (id, approve) =>
        set({ lawUnlocks: get().lawUnlocks.map((l) => (l.id === id ? { ...l, status: approve ? 'Approved' : 'Declined' } : l)) }),

      consumeInbox: (userId) => {
        const mine = get().inbox.filter((n) => n.userId === userId);
        if (mine.length) set({ inbox: get().inbox.filter((n) => n.userId !== userId) });
        return mine;
      },

      createProcess: (department) => {
        const id = uid('bp');
        const owner = USERS.find((u) => u.id === useAuth.getState().userId)?.name ?? '—';
        const revalidation = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
        set({ processes: [...get().processes, { id, name: 'Untitled business process', department, owner, status: 'Draft', risk: 'Low', revalidation }] });
        return id;
      },
      updateProcess: (id, patch) => set({ processes: get().processes.map((p) => (p.id === id ? { ...p, ...patch } : p)) }),
      setRecords: (patch) => set({ records: { ...get().records, ...patch } }),

      resetDemo: () => {
        set({ ...initial, theme: get().theme, uiScale: get().uiScale });
        useApprovals.getState().reset();
        useGuide.getState().reset();
        useAuth.getState().setOverrides([]);
        if (typeof localStorage !== 'undefined') Object.keys(localStorage).filter((k) => k.startsWith('dutro:')).forEach((k) => localStorage.removeItem(k));
      },
    }),
    {
      name: 'dutro-prototype',
      // Bump when seed data changes shape: older saved demo data is dropped and the seed reloads.
      version: 4,
      migrate: (saved) => ({ theme: (saved as Partial<AppState> | undefined)?.theme }) as unknown as AppState,
      // Saved state from before records moved into the store has none: fall back to the seed data.
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<AppState>;
        return { ...current, ...s, records: { ...current.records, ...s.records } };
      },
    },
  ),
);

export function useCurrentUser(): User | null {
  const id = useAuth((s) => s.userId);
  const edits = useApp((s) => (id ? s.profileEdits[id] : undefined));
  const base = id ? (USERS.find((u) => u.id === id) ?? null) : null;
  return base && edits ? { ...base, ...edits } : base;
}

/** SHA-256 hex of a password (never stored in clear text). */
export async function hashPassword(pw: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dutro:${pw}`));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function useCompany(id: string | undefined): Company | undefined {
  const edits = useApp((s) => (id ? s.companyEdits[id] : undefined));
  const base = COMPANIES.find((c) => c.id === id);
  return base ? { ...base, details: { ...base.details, ...edits } } : undefined;
}

/** All users with admin edits applied (removed users left out). */
export function useUsers(): User[] {
  const edits = useApp((s) => s.userEdits);
  const removed = useApp((s) => s.removedUsers);
  return USERS.filter((u) => !removed.includes(u.id)).map((u) => (edits[u.id] ? { ...u, ...edits[u.id] } : u));
}

// Department lookups outside components (deptById) read the saved departments.
setDepartmentSource(() => useApp.getState().records.departments);
