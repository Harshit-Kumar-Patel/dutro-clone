import { create } from 'zustand';
import { logActivity } from './activity';
import { persist } from 'zustand/middleware';
import { ROLE_LABELS, ROLE_RANK, type Role } from '../auth/permissions';
import { DEMO_USERS, roleForUser } from '../mock/users';
import { useAuth } from '../auth/useAuth';
import { useApp, type ListKey } from '../store/app';
import { FEATURES } from '../lib/features';
import { useConsent } from '../store/consent';
import type { Company } from '../mock/companies';
import type { BusinessProcess } from '../mock/records';
import { uid } from '../lib/util';
import { APPROVAL_RULES } from './rules.generated';
import { actionById, actionBySeedTask } from './actions';
import { ruleFor, usePolicy, type ActionKind, type ApprovalStyle } from './policy';

/**
 * What happens to the data once a request is finally approved. Plain data, so it survives a reload.
 * The list.* actions work on any list in useApp().records (every item has an `id`).
 */
export type ApplyAction =
  | { kind: 'company.edit'; companyId: string; patch: Partial<Company['details']> }
  | { kind: 'list.add'; list: ListKey; item: { id: string } & Record<string, unknown>; prepend?: boolean }
  | { kind: 'list.addMany'; list: ListKey; items: ({ id: string } & Record<string, unknown>)[] }
  | { kind: 'list.update'; list: ListKey; id: string; patch: Record<string, unknown> }
  | { kind: 'list.remove'; list: ListKey; id: string }
  | { kind: 'list.set'; list: ListKey; items: ({ id: string } & Record<string, unknown>)[] }
  | { kind: 'process.update'; id: string; patch: Partial<BusinessProcess> }
  | { kind: 'process.delete'; id: string }
  | { kind: 'batch'; actions: ApplyAction[] }
  | { kind: 'consent.apply'; fn: string; args: unknown[] }
  | { kind: 'pass.grant' };

export interface Change {
  label: string;
  from?: string;
  to: string;
}

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected' | 'Withdrawn';

/** "user" is a new sign-up who has no role yet. */
export type Actor = Role | 'user';

export interface HistoryEntry {
  at: string;
  userId: string;
  role: Actor;
  /** Display name, for people who are not in the user list (sign-ups). */
  name?: string;
  action: 'Submitted' | 'Approved' | 'Rejected' | 'Escalated' | 'Withdrawn' | 'Commented';
  comment?: string;
}

export interface ApprovalRequest {
  id: string;
  taskId: string;
  /** Copied from the rule when submitted, so later rule edits do not move requests already in flight. */
  task: string;
  screen: string;
  l1: Role;
  l2: Role | null;
  actionId?: string;
  actionKind?: ActionKind;
  chain?: Role[];
  style?: ApprovalStyle;
  companyId: string;
  /** What the request is about, e.g. "gap:GAP-002"; used to show "Pending approval" on that record. */
  target: string;
  title: string;
  changes: Change[];
  action: ApplyAction;
  /** Undoes what submitting showed straight away (e.g. a status of "Under Review"), on reject or withdraw. */
  revert?: ApplyAction;
  submittedBy: string;
  submitterRole: Actor;
  submitterName?: string;
  submitterNote?: string;
  routePath?: string;
  level: number;
  status: ApprovalStatus;
  createdAt: string;
  history: HistoryEntry[];
}

export interface SubmitInput {
  actionId?: string;
  kind?: ActionKind;
  taskId?: string;
  target: string;
  title: string;
  changes: Change[];
  action: ApplyAction;
  revert?: ApplyAction;
  submitterNote?: string;
  routePath?: string;
}

/** The role that has to act on a pending request right now. */
export const currentApprover = (r: ApprovalRequest): Role => {
  if (r.chain?.length) return r.chain[r.level - 1] ?? r.l1;
  return r.level === 2 && r.l2 ? r.l2 : r.l1;
};

export function canDecide(r: ApprovalRequest, role: Role | null): boolean {
  return r.status === 'Pending' && role === currentApprover(r);
}

/**
 * Who may comment on a request without deciding it: the approvers on its route (Level 1..N),
 * anyone ranked at or above Level 1 (e.g. DPO, Program Owner, Enterprise Admin), and the submitter, to reply.
 */
export function canComment(r: ApprovalRequest, role: Role | null, userId: string | null): boolean {
  if (r.submittedBy === userId) return true;
  if (!role) return false;
  if (r.chain?.length) return r.chain.includes(role) || ROLE_RANK[role] >= ROLE_RANK[r.chain[0]!];
  return role === r.l1 || role === r.l2 || ROLE_RANK[role] >= ROLE_RANK[r.l1];
}

/** Comments posted on a request (decision notes are part of history too, but these are the discussion). */
export const commentsOf = (r: ApprovalRequest) => r.history.filter((h) => h.action === 'Commented');

type Evidence = { id: string; status?: string; file?: { name: string }; versions?: { file: string }[] } & Record<string, unknown>;

/** Evidence files a request uploads or replaces (new uploads and new versions; not metadata edits or deletes). */
function evidenceFiles(a: ApplyAction): { add?: Evidence; id: string; file?: string }[] {
  if (a.kind === 'batch') return a.actions.flatMap(evidenceFiles);
  if (!('list' in a) || a.list !== 'evidenceItems') return [];
  if (a.kind === 'list.add') return [{ add: a.item as Evidence, id: a.item.id, file: (a.item as Evidence).file?.name }];
  if (a.kind === 'list.addMany') return a.items.map((i) => ({ add: i as Evidence, id: i.id, file: (i as Evidence).file?.name }));
  if (a.kind === 'list.update' && ('file' in a.patch || 'versions' in a.patch)) return [{ id: a.id, file: (a.patch.file as { name: string } | undefined)?.name }];
  return [];
}

/**
 * The approval decision is the evidence verification: approving marks the file Verified; rejecting marks it
 * "Changes requested" with the reviewer's comment. A rejected upload is still added (so the submitter sees
 * why and can upload a new version); a rejected new version keeps the previous file.
 */
function recordEvidenceDecision(r: ApprovalRequest, decision: 'Verified' | 'Changes requested', h: HistoryEntry, onlyIfNewer = false) {
  const files = evidenceFiles(r.action);
  if (!files.length) return;
  const by = DEMO_USERS.find((u) => u.id === h.userId)?.name ?? 'Reviewer';
  const at = h.at;
  const review = (file?: string) => ({ decision, by, role: ROLE_LABELS[h.role as Role] ?? String(h.role), comment: h.comment, at, file });
  const patch = (file?: string) => ({
    status: decision,
    review: review(file),
    ...(decision === 'Verified' ? { verifiedBy: `${by} · ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` } : {}),
  });
  const list = useApp.getState().records.evidenceItems as unknown as Evidence[];
  let next = [...list];
  for (const f of files) {
    const cur = next.find((x) => x.id === f.id);
    if (cur) {
      // When catching up on old decisions, never overwrite a newer review.
      const seen = (cur.review as { at?: string } | undefined)?.at;
      if (onlyIfNewer && seen && seen >= at) continue;
      next = next.map((x) => (x.id === f.id ? { ...x, ...patch(f.file) } : x));
    } else if (f.add && decision === 'Changes requested') next = [...next, { ...f.add, ...patch(f.file) }];
  }
  if (next.some((x, i) => x !== list[i]) || next.length !== list.length) useApp.getState().setRecords({ evidenceItems: next as never });
}

/**
 * Brings evidence files in line with every decision already made (oldest first). Decisions taken before
 * approvals updated the file's status, or in another tab, are applied here. Safe to run any number of times.
 */
export function syncEvidenceDecisions() {
  const decided = [...useApprovals.getState().requests].reverse().filter((r) => r.status === 'Approved' || r.status === 'Rejected');
  for (const r of decided) {
    const h = [...r.history].reverse().find((x) => x.action === r.status);
    if (h) recordEvidenceDecision(r, r.status === 'Approved' ? 'Verified' : 'Changes requested', h, true);
  }
}

/** Applies an approved change to the prototype's data. */
export function applyAction(a: ApplyAction): void {
  const app = useApp.getState();
  const list = (k: ListKey) => app.records[k] as unknown as ({ id: string } & Record<string, unknown>)[];
  const put = (k: ListKey, items: unknown[]) => useApp.getState().setRecords({ [k]: items } as never);
  switch (a.kind) {
    case 'company.edit':
      return app.editCompany(a.companyId, a.patch);
    case 'list.add':
      return put(a.list, a.prepend ? [a.item, ...list(a.list)] : [...list(a.list), a.item]);
    case 'list.addMany':
      return put(a.list, [...list(a.list), ...a.items]);
    case 'list.update':
      return put(a.list, list(a.list).map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)));
    case 'list.remove':
      return put(a.list, list(a.list).filter((x) => x.id !== a.id));
    case 'list.set':
      return put(a.list, a.items);
    case 'process.update':
      return app.updateProcess(a.id, a.patch);
    case 'process.delete':
      useApp.setState({ processes: app.processes.filter((p) => p.id !== a.id) });
      return;
    case 'batch':
      a.actions.forEach(applyAction);
      return;
    case 'consent.apply':
      useConsent.getState().applyConsentAction(a.fn, a.args);
      return;
    case 'pass.grant':
      return;
  }
}

interface ApprovalState {
  requests: ApprovalRequest[];
  submit: (input: SubmitInput) => ApprovalRequest | null;
  /** A request from someone who is not signed in (a new sign-up). */
  submitAsGuest: (input: SubmitInput & { name: string; email: string }) => ApprovalRequest | null;
  approve: (id: string, comment?: string) => void;
  reject: (id: string, comment: string) => void;
  escalate: (id: string, comment?: string) => void;
  withdraw: (id: string) => void;
  /** Adds a comment without approving, rejecting or escalating. */
  comment: (id: string, text: string) => void;
  reset: () => void;
}

const now = () => new Date().toISOString();

function me(): { userId: string; role: Role } | null {
  const { userId, role } = useAuth.getState();
  return userId && role ? { userId, role } : null;
}

function notify(userId: string, variant: 'success' | 'info' | 'error', title: string, body: string) {
  const app = useApp.getState();
  useApp.setState({ inbox: [...app.inbox, { id: uid('n'), userId, variant, title, body }] });
}

function build(input: SubmitInput, who: { userId: string; role: Actor; name?: string }): ApprovalRequest | null {
  const actionDef = input.actionId ? actionById(input.actionId) : input.taskId ? actionBySeedTask(input.taskId) : undefined;
  const seedId = input.taskId ?? actionDef?.seedTask;
  const seed = seedId ? APPROVAL_RULES.find((r) => r.id === seedId) : undefined;
  const policyRule = actionDef ? ruleFor(actionDef.id) : null;

  let chain: Role[] | undefined;
  let style: ApprovalStyle | undefined;
  let l1: Role;
  let l2: Role | null;

  if (policyRule && policyRule.approval && policyRule.chain.length > 0) {
    chain = [...policyRule.chain];
    style = policyRule.style;
    l1 = chain[0]!;
    l2 = chain[1] ?? null;
  } else if (seed) {
    chain = seed.l2 && seed.l2 !== seed.l1 ? [seed.l1, seed.l2] : [seed.l1];
    style = 'any-level-can-finish';
    l1 = seed.l1;
    l2 = seed.l2;
  } else {
    return null;
  }

  return {
    id: uid('apr'),
    taskId: seedId ?? actionDef?.id ?? '',
    task: seed?.task ?? actionDef?.label ?? input.title,
    screen: seed?.screen ?? actionDef?.screen ?? '',
    l1,
    l2,
    actionId: actionDef?.id ?? input.actionId,
    actionKind: input.kind ?? actionDef?.kind,
    chain,
    style,
    companyId: useApp.getState().lastCompanyId,
    target: input.target,
    title: input.title,
    changes: input.changes,
    action: input.action,
    revert: input.revert,
    submittedBy: who.userId,
    submitterRole: who.role,
    submitterName: who.name,
    ...(input.submitterNote?.trim() ? { submitterNote: input.submitterNote.trim() } : {}),
    ...(input.routePath ? { routePath: input.routePath } : {}),
    level: 1,
    status: 'Pending',
    createdAt: now(),
    history: [{ at: now(), userId: who.userId, role: who.role, name: who.name, action: 'Submitted' }],
  };
}

export const useApprovals = create<ApprovalState>()(
  persist(
    (set, get) => {
      const update = (id: string, fn: (r: ApprovalRequest) => ApprovalRequest) =>
        set({ requests: get().requests.map((r) => (r.id === id ? fn(r) : r)) });
      const entry = (action: HistoryEntry['action'], comment?: string): (HistoryEntry & { role: Role }) | null => {
        const who = me();
        return who ? { at: now(), ...who, action, comment: comment?.trim() || undefined } : null;
      };

      return {
        requests: [],

        submit: (input) => {
          const who = me();
          const req = who ? build(input, who) : null;
          if (req) set({ requests: [req, ...get().requests] });
          return req;
        },

        submitAsGuest: ({ name, email, ...input }) => {
          const req = build(input, { userId: `guest:${email}`, role: 'user', name });
          if (req) set({ requests: [req, ...get().requests] });
          return req;
        },

        approve: (id, comment) => {
          const r = get().requests.find((x) => x.id === id);
          const h = entry('Approved', comment);
          if (!r || !h || !canDecide(r, h.role)) return;
          const chain = r.chain?.length ? r.chain : r.l2 ? [r.l1, r.l2] : [r.l1];
          const style = r.style ?? 'any-level-can-finish';
          if (style === 'every-level-must-approve' && r.level < chain.length) {
            update(id, (x) => ({ ...x, level: x.level + 1, history: [...x.history, h] }));
            return;
          }
          if (r.action.kind === 'pass.grant') {
            if (r.actionId) {
              usePolicy.getState().grantPass({
                actionId: r.actionId,
                userId: r.submittedBy,
                target: r.target,
                requestId: r.id,
              });
            }
          } else {
            applyAction(r.action);
            recordEvidenceDecision(r, 'Verified', h);
          }
          update(id, (x) => ({ ...x, status: 'Approved', history: [...x.history, h] }));
          notify(
            r.submittedBy,
            'success',
            'Request approved',
            r.action.kind === 'pass.grant' ? `${r.title} is approved to run once.` : `${r.title} is now live.`,
          );
          logActivity(r.taskId, (n) => `${n} approved “${r.title}”`);
        },

        reject: (id, comment) => {
          const r = get().requests.find((x) => x.id === id);
          const h = entry('Rejected', comment);
          if (!r || !h || !canDecide(r, h.role) || !comment.trim()) return;
          if (r.revert) applyAction(r.revert);
          recordEvidenceDecision(r, 'Changes requested', h);
          update(id, (x) => ({ ...x, status: 'Rejected', history: [...x.history, h] }));
          notify(r.submittedBy, 'error', 'Request rejected', `${r.title}: ${comment.trim()}`);
          logActivity(r.taskId, (n) => `${n} rejected “${r.title}”`, 'Rejected');
        },

        escalate: (id, comment) => {
          const r = get().requests.find((x) => x.id === id);
          const h = entry('Escalated', comment);
          const chain = r?.chain?.length ? r.chain : r?.l2 ? [r.l1, r.l2] : r ? [r.l1] : [];
          if (!r || !h || !canDecide(r, h.role) || r.level >= chain.length || r.style === 'every-level-must-approve') return;
          update(id, (x) => ({ ...x, level: x.level + 1, history: [...x.history, h] }));
        },

        withdraw: (id) => {
          const r = get().requests.find((x) => x.id === id);
          const h = entry('Withdrawn');
          if (!r || !h || r.status !== 'Pending' || r.submittedBy !== h.userId) return;
          if (r.revert) applyAction(r.revert);
          update(id, (x) => ({ ...x, status: 'Withdrawn', history: [...x.history, h] }));
        },

        comment: (id, text) => {
          const r = get().requests.find((x) => x.id === id);
          const h = entry('Commented', text);
          if (!r || !h || !h.comment || !canComment(r, h.role, h.userId)) return;
          update(id, (x) => ({ ...x, history: [...x.history, h] }));
          const author = DEMO_USERS.find((u) => u.id === h.userId)?.name ?? 'Someone';
          // Tell the submitter about reviewer comments; tell the current approver about the submitter's replies.
          const to = h.userId === r.submittedBy ? DEMO_USERS.find((u) => roleForUser(u) === currentApprover(r))?.id : r.submittedBy;
          if (to && to !== h.userId && !to.startsWith('guest:')) notify(to, 'info', `New comment on "${r.title}"`, `${author}: ${h.comment}`);
        },

        reset: () => set({ requests: [] }),
      };
    },
    { name: 'dutro-approvals' },
  ),
);

/** The most recent request for a record, if it was rejected and nothing newer was submitted since. */
export function useLastRejection(target: string): ApprovalRequest | undefined {
  const found = useApprovals((s) => {
    const latest = s.requests.find((r) => r.target === target);
    return latest?.status === 'Rejected' ? latest : undefined;
  });
  return FEATURES.approvals ? found : undefined;
}

/** The pending request for a record, if any (e.g. "gap:GAP-002"). */
export function usePendingFor(target: string): ApprovalRequest | undefined {
  const found = useApprovals((s) => s.requests.find((r) => r.target === target && r.status === 'Pending'));
  return FEATURES.approvals ? found : undefined;
}

/** Pending requests in this company that the signed-in role has to decide. */
export function useAwaitingMe(companyId?: string): ApprovalRequest[] {
  const role = useAuth((s) => s.role);
  const requests = useApprovals((s) => s.requests);
  if (!FEATURES.approvals) return [];
  return requests.filter((r) => canDecide(r, role) && (!companyId || r.companyId === companyId || r.submitterRole === 'user'));
}

/** Which request the review drawer shows (opened from badges, the bell, the queue). */
export const useReviewUi = create<{ openId: string | null; open: (id: string) => void; close: () => void }>()((set) => ({
  openId: null,
  open: (id) => set({ openId: id }),
  close: () => set({ openId: null }),
}));
