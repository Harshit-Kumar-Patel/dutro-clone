/**
 * Company Landscape approval rules, role by role: the Consultant's change is held until the DPO
 * approves it, the DPO acts directly, and roles outside the rule are refused.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useAuth } from '../auth/useAuth';
import { approvalMode, can, type Role } from '../auth/permissions';
import { useApp } from '../store/app';
import { useToastStore } from '../toast/toast';
import { useApprovals, type ApplyAction } from './store';
import { withApproval } from './run';

const as = (role: Role) => useAuth.setState({ userId: `u-${role}`, role, grantedOverrides: [] });
const rec = () => useApp.getState().records;

interface Case {
  task: string;
  /** Builds the change, as the screen sends it. */
  action: () => ApplyAction;
  /** True once the change is in the data. */
  applied: () => boolean;
}

const CASES: Case[] = [
  {
    task: 'edit-company-details',
    action: () => ({ kind: 'company.edit', companyId: 'test-corp', patch: { employeeCount: '501-1000' } }),
    applied: () => useApp.getState().companyEdits['test-corp']?.employeeCount === '501-1000',
  },
  {
    task: 'edit-a-legal-entity',
    action: () => ({ kind: 'list.update', list: 'legalEntities', id: 'le-3', patch: { owner: 'Approved Owner' } }),
    applied: () => rec().legalEntities.find((e) => e.id === 'le-3')?.owner === 'Approved Owner',
  },
  {
    task: 'edit-a-department',
    action: () => ({ kind: 'list.update', list: 'departments', id: 'marketing', patch: { priority: 'Low' } }),
    applied: () => rec().departments.find((d) => d.id === 'marketing')?.priority === 'Low',
  },
  {
    task: 'set-a-control-s-compliance-status-and-owner-departments',
    action: () => ({ kind: 'list.update', list: 'controls', id: '2.1.1', patch: { status: 'Compliant', departments: ['hr'] } }),
    applied: () => rec().controls.find((c) => c.id === '2.1.1')?.status === 'Compliant',
  },
  {
    task: 'add-or-delete-a-single-control',
    action: () => ({ kind: 'list.add', list: 'controls', item: { ...rec().controls[0]!, id: '99.1.1', title: 'Test control' } as unknown as { id: string } }),
    applied: () => rec().controls.some((c) => c.id === '99.1.1'),
  },
  {
    task: 'mark-a-control-in-scope-or-out-of-scope',
    action: () => ({ kind: 'list.update', list: 'controls', id: '1.1.1', patch: { inScope: false } }),
    applied: () => rec().controls.find((c) => c.id === '1.1.1')?.inScope === false,
  },
  {
    task: 'import-framework-controls-spreadsheet-or-master-db',
    action: () => ({ kind: 'list.addMany', list: 'controls', items: [{ ...rec().controls[0]!, id: '98.1.1' }] as unknown as { id: string }[] }),
    applied: () => rec().controls.some((c) => c.id === '98.1.1'),
  },
  {
    task: 'wipe-the-whole-framework',
    action: () => ({ kind: 'list.set', list: 'controls', items: [] }),
    applied: () => rec().controls.length === 0,
  },
  {
    task: 'attach-an-evidence-file-in-a-chat-message',
    action: () => ({ kind: 'list.add', list: 'messages', item: { id: 'm-test', channelId: 'general', author: 'X', handle: 'x', at: new Date().toISOString(), text: 'See file', attachment: { name: 'a.pdf', size: '1 KB', type: 'pdf' } } as unknown as { id: string } }),
    applied: () => rec().messages.some((m) => m.id === 'm-test'),
  },
  {
    task: 'delete-evidence',
    action: () => ({ kind: 'list.remove', list: 'evidenceItems', id: 'ev-1' }),
    applied: () => !rec().evidenceItems.some((e) => e.id === 'ev-1'),
  },
];

const submit = (c: Case) => {
  let ran = false;
  withApproval({ taskId: c.task, target: `test:${c.task}`, title: c.task, changes: [], action: c.action() }, () => (ran = true), c.task);
  return ran;
};

describe('Company Landscape approval rules', () => {
  beforeEach(() => {
    useApp.getState().resetDemo();
    useApprovals.getState().reset();
    useToastStore.setState({ toasts: [] });
  });

  it.each(CASES.map((c) => [c.task, c] as const))('%s: Consultant submits, DPO approves, then it applies', (_t, c) => {
    as('consultant');
    expect(approvalMode('consultant', c.task)).toBe('submit');
    expect(submit(c)).toBe(false);
    expect(c.applied()).toBe(false);
    const r = useApprovals.getState().requests[0]!;
    expect(r).toMatchObject({ status: 'Pending', level: 1, taskId: c.task });
    as(r.l1);
    useApprovals.getState().approve(r.id, 'Approved in test');
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(c.applied()).toBe(true);
  });

  it.each(CASES.map((c) => [c.task, c] as const))('%s: a rejected change leaves the data alone', (_t, c) => {
    as('consultant');
    submit(c);
    const r = useApprovals.getState().requests[0]!;
    as(r.l1);
    useApprovals.getState().reject(r.id, 'Not now');
    expect(useApprovals.getState().requests[0]!.status).toBe('Rejected');
    expect(c.applied()).toBe(false);
  });

  it.each(CASES.map((c) => [c.task, c] as const))('%s: the DPO and Enterprise Admin act directly', (_t, c) => {
    for (const role of ['dpo', 'enterprise_admin'] as const) {
      expect(approvalMode(role, c.task)).toBe('direct');
    }
    as('dpo');
    expect(submit(c)).toBe(true);
    expect(useApprovals.getState().requests).toHaveLength(0);
  });

  it('department roles cannot touch company settings or the framework', () => {
    const companyOnly = CASES.filter((c) => c.task !== 'attach-an-evidence-file-in-a-chat-message');
    for (const role of ['dept_owner', 'dept_poc'] as const) {
      for (const c of companyOnly) expect(approvalMode(role, c.task)).toBe('denied');
      as(role);
      expect(submit(companyOnly[0]!)).toBe(false);
      expect(useApprovals.getState().requests).toHaveLength(0);
      expect(useToastStore.getState().toasts.at(-1)?.title).toBe('Forbidden');
    }
  });

  it('department roles can share evidence in chat, held for the Program Owner', () => {
    as('dept_owner');
    const chat = CASES.find((c) => c.task === 'attach-an-evidence-file-in-a-chat-message')!;
    expect(submit(chat)).toBe(false);
    expect(useApprovals.getState().requests[0]).toMatchObject({ l1: 'program_owner', l2: 'dpo' });
  });

  it('only the Enterprise Admin may delete legal entities and departments', () => {
    for (const role of ['dpo', 'program_owner', 'consultant', 'dept_owner', 'dept_poc'] as const) {
      expect(can(role, 'legalEntity.delete', [])).toBe(false);
      expect(can(role, 'department.delete', [])).toBe(false);
    }
    expect(can('enterprise_admin', 'legalEntity.delete', [])).toBe(true);
    expect(can('enterprise_admin', 'department.delete', [])).toBe(true);
  });

  it('a Consultant can open the legal entity and department edit forms (to submit), a Dept Owner cannot', () => {
    expect(can('consultant', 'legalEntity.edit', [])).toBe(true);
    expect(can('consultant', 'department.edit', [])).toBe(true);
    expect(can('consultant', 'company.edit', [])).toBe(true);
    expect(can('dept_owner', 'legalEntity.edit', [])).toBe(false);
    expect(can('dept_owner', 'company.edit', [])).toBe(false);
  });
});
