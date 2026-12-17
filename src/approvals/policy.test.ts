import { beforeEach, describe, expect, it } from 'vitest';
import { ROLES, ROLE_RANK, approvalMode, type Role } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { useApp } from '../store/app';
import { useToastStore } from '../toast/toast';
import { ACTIONS, actionById } from './actions';
import { APPROVAL_RULES } from './rules.generated';
import { defaultRule, formatRuleText, migratePolicyState, modeFor, ruleFor, usePolicy } from './policy';
import { resolveActionLabel, submitLabel, withApproval } from './run';
import { currentApprover, useApprovals } from './store';
import { studioPartialize, useStudio } from './studio';

const as = (role: Role, userId = `u-${role}`) => useAuth.setState({ userId, role, grantedOverrides: [] });

function oldApprovalMode(role: Role, taskId: string): 'submit' | 'direct' | 'denied' {
  const rule = APPROVAL_RULES.find((r) => r.id === taskId);
  if (!rule) return 'denied';
  if (rule.submittedBy.includes(role)) return 'submit';
  if (role === rule.l1 || role === rule.l2 || ROLE_RANK[role] >= ROLE_RANK[rule.l1]) return 'direct';
  return 'denied';
}

describe('Approval Studio policy', () => {
  beforeEach(() => {
    useApp.getState().resetDemo();
    useApprovals.getState().reset();
    usePolicy.setState({ saved: {}, log: [], passes: [] });
    useToastStore.setState({ toasts: [] });
  });

  it('1. matches old approvalMode for all 37 seeded rules and all 6 roles by default', () => {
    for (const seed of APPROVAL_RULES) {
      const action = ACTIONS.find((a) => a.seedTask === seed.id);
      expect(action, `Missing action for seedTask ${seed.id}`).toBeDefined();
      for (const role of ROLES) {
        expect(modeFor(role, action!.id)).toBe(oldApprovalMode(role, seed.id));
        expect(approvalMode(role, seed.id)).toBe(oldApprovalMode(role, seed.id));
      }
    }
  });

  it('2. turns on approval for acceptControl: Consultant submits, DPO approves, DPO acts directly', () => {
    usePolicy.getState().setRule('dept.bp.controlMapping.acceptControl', {
      approval: true,
      whoCanUse: ['consultant', 'dpo', 'enterprise_admin'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'any-level-can-finish',
    });
    let accepted = false;
    as('consultant');
    const ran = withApproval(
      {
        actionId: 'dept.bp.controlMapping.acceptControl',
        target: 'control-map:bp-1:c-1',
        title: 'Accept control C-1',
        changes: [],
        action: { kind: 'list.update', list: 'controls', id: '1.1.1', patch: { status: 'Compliant' } },
      },
      () => {
        accepted = true;
      },
      'accept control',
    );
    expect(ran).toBe(false);
    expect(accepted).toBe(false);
    const req = useApprovals.getState().requests[0]!;
    expect(req.status).toBe('Pending');
    expect(currentApprover(req)).toBe('dpo');

    as('dpo');
    useApprovals.getState().approve(req.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(useApp.getState().records.controls.find((c) => c.id === '1.1.1')?.status).toBe('Compliant');

    const directRan = withApproval(
      {
        actionId: 'dept.bp.controlMapping.acceptControl',
        target: 'control-map:bp-1:c-2',
        title: 'Accept control C-2',
        changes: [],
        action: { kind: 'pass.grant' },
      },
      () => {
        accepted = true;
      },
      'accept control',
    );
    expect(directRan).toBe(true);
    expect(accepted).toBe(true);
  });

  it('3. three-level chain (any-level-can-finish): escalate L1->L2 or finish at L1', () => {
    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: true,
      whoCanUse: ['consultant', 'dept_owner', 'dpo', 'enterprise_admin'],
      submitters: ['consultant'],
      chain: ['dept_owner', 'dpo', 'enterprise_admin'],
      style: 'any-level-can-finish',
    });

    as('consultant');
    withApproval(
      {
        actionId: 'company.lineage.view.save',
        target: 'lineage:view-1',
        title: 'Save view 1',
        changes: [],
        action: { kind: 'list.update', list: 'controls', id: '1.1.1', patch: { status: 'Compliant' } },
      },
      () => { },
      'save view',
    );
    const r1 = useApprovals.getState().requests[0]!;
    expect(currentApprover(r1)).toBe('dept_owner');

    as('dept_owner');
    useApprovals.getState().escalate(r1.id, 'DPO check');
    expect(currentApprover(useApprovals.getState().requests[0]!)).toBe('dpo');

    as('dpo');
    useApprovals.getState().approve(r1.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(useApp.getState().records.controls.find((c) => c.id === '1.1.1')?.status).toBe('Compliant');

    // Separate run: Dept Owner approves straight away
    useApp.getState().resetDemo();
    as('consultant');
    withApproval(
      {
        actionId: 'company.lineage.view.save',
        target: 'lineage:view-2',
        title: 'Save view 2',
        changes: [],
        action: { kind: 'list.update', list: 'controls', id: '1.1.1', patch: { status: 'Partially Compliant' } },
      },
      () => { },
      'save view',
    );
    const r2 = useApprovals.getState().requests[0]!;
    as('dept_owner');
    useApprovals.getState().approve(r2.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(useApp.getState().records.controls.find((c) => c.id === '1.1.1')?.status).toBe('Partially Compliant');
  });

  it('4. every-level-must-approve: applies only after last level approves', () => {
    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: true,
      whoCanUse: ['consultant', 'dept_owner', 'dpo', 'enterprise_admin'],
      submitters: ['consultant'],
      chain: ['dept_owner', 'dpo', 'enterprise_admin'],
      style: 'every-level-must-approve',
    });

    as('consultant');
    withApproval(
      {
        actionId: 'company.lineage.view.save',
        target: 'lineage:view-every',
        title: 'Save view every',
        changes: [],
        action: { kind: 'list.update', list: 'controls', id: '1.1.1', patch: { status: 'Compliant' } },
      },
      () => { },
      'save view',
    );
    const id = useApprovals.getState().requests[0]!.id;

    as('dept_owner');
    useApprovals.getState().approve(id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
    expect(currentApprover(useApprovals.getState().requests[0]!)).toBe('dpo');

    as('dpo');
    useApprovals.getState().approve(id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
    expect(currentApprover(useApprovals.getState().requests[0]!)).toBe('enterprise_admin');

    as('enterprise_admin');
    useApprovals.getState().approve(id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(useApp.getState().records.controls.find((c) => c.id === '1.1.1')?.status).toBe('Compliant');
  });

  it('5. rejection at level 2 ends request and reverts temporary state', () => {
    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: true,
      whoCanUse: ['consultant', 'dept_owner', 'dpo', 'enterprise_admin'],
      submitters: ['consultant'],
      chain: ['dept_owner', 'dpo', 'enterprise_admin'],
      style: 'every-level-must-approve',
    });

    // Put control 1.1.1 into a temporary state on submit
    useApp.getState().setRecords({
      controls: useApp.getState().records.controls.map((c) => (c.id === '1.1.1' ? { ...c, status: 'Non-Compliant' } : c)),
    });
    as('consultant');
    withApproval(
      {
        actionId: 'company.lineage.view.save',
        target: 'lineage:view-rej',
        title: 'Save view reject',
        changes: [],
        action: { kind: 'list.update', list: 'controls', id: '1.1.1', patch: { status: 'Compliant' } },
        revert: { kind: 'list.update', list: 'controls', id: '1.1.1', patch: { status: 'Not Started' } },
      },
      () => { },
      'save view',
    );
    const id = useApprovals.getState().requests[0]!.id;

    as('dept_owner');
    useApprovals.getState().approve(id);
    as('dpo');
    useApprovals.getState().reject(id, 'Missing details');

    expect(useApprovals.getState().requests[0]!.status).toBe('Rejected');
    expect(useApp.getState().records.controls.find((c) => c.id === '1.1.1')?.status).toBe('Not Started');
  });

  it('6. rule change while pending keeps existing request on old chain and routes new clicks to new chain', () => {
    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: true,
      whoCanUse: ['consultant', 'dpo', 'program_owner'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'any-level-can-finish',
    });

    as('consultant');
    withApproval(
      { actionId: 'company.lineage.view.save', target: 'lineage:old', title: 'Old rule click', changes: [], action: { kind: 'pass.grant' } },
      () => { },
      'save view',
    );

    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: true,
      whoCanUse: ['consultant', 'dpo', 'program_owner'],
      submitters: ['consultant'],
      chain: ['program_owner'],
      style: 'any-level-can-finish',
    });

    withApproval(
      { actionId: 'company.lineage.view.save', target: 'lineage:new', title: 'New rule click', changes: [], action: { kind: 'pass.grant' } },
      () => { },
      'save view',
    );

    const [newer, older] = useApprovals.getState().requests;
    expect(currentApprover(older!)).toBe('dpo');
    expect(currentApprover(newer!)).toBe('program_owner');
  });

  it('7. approval off makes Consultant click direct', () => {
    usePolicy.getState().setRule('company.profile.details.edit', {
      ...defaultRule('company.profile.details.edit'),
      approval: false,
    });
    as('consultant');
    let ran = false;
    const ok = withApproval(
      { actionId: 'company.profile.details.edit', target: 'company:test-corp', title: 'Edit details', changes: [], action: { kind: 'pass.grant' } },
      () => {
        ran = true;
      },
      'edit',
    );
    expect(ok).toBe(true);
    expect(ran).toBe(true);
  });

  it('8. role removed from whoCanUse gets denied', () => {
    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: false,
      whoCanUse: ['dpo', 'enterprise_admin'],
      submitters: [],
      chain: ['dpo'],
      style: 'any-level-can-finish',
    });
    expect(modeFor('consultant', 'company.lineage.view.save')).toBe('denied');
  });

  it('9. one-time pass: approved export runs once, second click creates a new request', () => {
    usePolicy.getState().setRule('company.framework.controls.exportCsv', {
      approval: true,
      whoCanUse: ['consultant', 'dpo'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'any-level-can-finish',
    });

    let exported = 0;
    as('consultant', 'u-consultant');
    const first = withApproval(
      { actionId: 'company.framework.controls.exportCsv', kind: 'export', target: 'framework:export', title: 'Export CSV', changes: [], action: { kind: 'pass.grant' } },
      () => {
        exported += 1;
      },
      'export',
    );
    expect(first).toBe(false);
    expect(exported).toBe(0);

    const reqId = useApprovals.getState().requests[0]!.id;
    as('dpo', 'u-dpo');
    useApprovals.getState().approve(reqId);
    expect(usePolicy.getState().passes.length).toBe(1);

    as('consultant', 'u-consultant');
    const second = withApproval(
      { actionId: 'company.framework.controls.exportCsv', kind: 'export', target: 'framework:export', title: 'Export CSV', changes: [], action: { kind: 'pass.grant' } },
      () => {
        exported += 1;
      },
      'export',
    );
    expect(second).toBe(true);
    expect(exported).toBe(1);

    const third = withApproval(
      { actionId: 'company.framework.controls.exportCsv', kind: 'export', target: 'framework:export', title: 'Export CSV', changes: [], action: { kind: 'pass.grant' } },
      () => {
        exported += 1;
      },
      'export',
    );
    expect(third).toBe(false);
    expect(exported).toBe(1);
    expect(useApprovals.getState().requests.length).toBe(2);
  });

  it('10. persistence: saved rules, log and passes survive rehydrate from persisted JSON', () => {
    as('dpo', 'u-dpo');
    usePolicy.getState().setRule('company.lineage.view.save', {
      approval: true,
      whoCanUse: ['consultant', 'dpo'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'every-level-must-approve',
      note: 'Persist test',
    });
    usePolicy.getState().grantPass({
      actionId: 'company.framework.controls.exportCsv',
      userId: 'u-consultant',
      target: 'framework:export',
      requestId: 'apr-1',
    });

    const snapshot = JSON.stringify({
      saved: usePolicy.getState().saved,
      log: usePolicy.getState().log,
      passes: usePolicy.getState().passes,
    });
    usePolicy.setState({ saved: {}, log: [], passes: [] });
    expect(ruleFor('company.lineage.view.save').approval).toBe(false);

    const restored = JSON.parse(snapshot) as {
      saved: ReturnType<typeof usePolicy.getState>['saved'];
      log: ReturnType<typeof usePolicy.getState>['log'];
      passes: ReturnType<typeof usePolicy.getState>['passes'];
    };
    usePolicy.setState(restored);
    expect(ruleFor('company.lineage.view.save')).toMatchObject({
      approval: true,
      style: 'every-level-must-approve',
      note: 'Persist test',
    });
    expect(usePolicy.getState().log.length).toBe(1);
    expect(usePolicy.getState().passes.length).toBe(1);
  });

  it('11. discovered action with approval on: submit creates pass.grant request, approve grants pass, second click needs new request', () => {
    const autoId = 'auto:/c/:companyId/dashboard:Reviews:Some Button';
    usePolicy.getState().registerDiscovered({
      id: autoId,
      label: 'Some Button',
      kind: 'data',
      landscape: 'Company Landscape',
      screen: 'Governance Overview',
      where: 'Governance Overview › Reviews › Some Button',
      discovered: true,
    });
    expect(actionById(autoId)?.discovered).toBe(true);

    usePolicy.getState().setRule(autoId, {
      approval: true,
      whoCanUse: ['consultant', 'dpo'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'any-level-can-finish',
    });

    as('consultant', 'u-consultant');
    const first = withApproval(
      { actionId: autoId, kind: 'data', target: `auto:/c/test-corp/dashboard:${autoId}`, title: 'Some Button', changes: [], action: { kind: 'pass.grant' }, routePath: '/c/test-corp/dashboard' },
      () => { },
      'Some Button',
    );
    expect(first).toBe(false);
    const req = useApprovals.getState().requests[0]!;
    expect(req.action.kind).toBe('pass.grant');
    expect(req.routePath).toBe('/c/test-corp/dashboard');

    as('dpo', 'u-dpo');
    useApprovals.getState().approve(req.id);
    expect(usePolicy.getState().passes.length).toBe(1);

    as('consultant', 'u-consultant');
    const second = withApproval(
      { actionId: autoId, kind: 'data', target: `auto:/c/test-corp/dashboard:${autoId}`, title: 'Some Button', changes: [], action: { kind: 'pass.grant' } },
      () => { },
      'Some Button',
    );
    expect(second).toBe(true);

    const third = withApproval(
      { actionId: autoId, kind: 'data', target: `auto:/c/test-corp/dashboard:${autoId}`, title: 'Some Button', changes: [], action: { kind: 'pass.grant' } },
      () => { },
      'Some Button',
    );
    expect(third).toBe(false);
    expect(useApprovals.getState().requests.length).toBe(2);
  });

  it('12. resolveActionLabel / submitLabel returns submitLabel for submitters and directLabel for direct users, with defaults when unset', () => {
    const id = 'company.profile.details.edit';
    as('consultant');
    expect(resolveActionLabel('consultant', id, 'Save Changes')).toBe('Save Changes (review)');
    expect(submitLabel('consultant', 'edit-company-details', 'Save Changes')).toBe('Save Changes (review)');
    as('dpo');
    expect(resolveActionLabel('dpo', id, 'Save Changes')).toBe('Save Changes');

    usePolicy.getState().setRule(id, {
      ...defaultRule(id),
      texts: {
        submitLabel: 'Submit to {approverRole}',
        directLabel: 'Save directly ({action})',
      },
    });
    as('consultant');
    expect(resolveActionLabel('consultant', id, 'Save Changes')).toBe('Submit to DPO');
    expect(submitLabel('consultant', 'edit-company-details', 'Save Changes')).toBe('Submit to DPO');
    as('dpo');
    expect(resolveActionLabel('dpo', id, 'Save Changes')).toBe('Save directly (Edit company details)');
  });

  it('13. formatRuleText fills {approver}, {approverRole}, {next}, {submitter}, {action}', () => {
    const out = formatRuleText(
      '{submitter} sent {action} to {approver} ({approverRole}); next is {next}',
      'fallback',
      {
        actionId: 'company.profile.details.edit',
        chain: ['dpo', 'enterprise_admin'],
        level: 1,
        submitterName: 'Chris Bauer',
      },
    );
    expect(out).toBe('Chris Bauer sent Edit company details to DPO (Dana Okafor) (DPO); next is Enterprise Admin (Alex Morgan)');
  });

  it('14. rules saved before Addendum 1 (without texts or discovered) still load and behave identically', () => {
    const legacySaved = {
      'company.lineage.view.save': {
        actionId: 'company.lineage.view.save',
        approval: true,
        whoCanUse: ['consultant', 'dpo'],
        submitters: ['consultant'],
        chain: ['dpo'],
        style: 'any-level-can-finish',
        updatedAt: '2026-12-01T00:00:00.000Z',
        updatedBy: 'Dana Okafor',
      },
    };
    usePolicy.setState({ saved: legacySaved as never });
    expect(modeFor('consultant', 'company.lineage.view.save')).toBe('submit');
    expect(modeFor('dpo', 'company.lineage.view.save')).toBe('direct');
    expect(resolveActionLabel('consultant', 'company.lineage.view.save', 'Save my view')).toBe('Save my view (review)');
    expect(ruleFor('company.lineage.view.save').texts).toBeUndefined();
  });

  it('15. every actionId passed to withApproval in src/pages and src/components appears as data-action (or FormModal/Menu actionId)', () => {
    const modules = import.meta.glob<string>(['/src/pages/**/*.{ts,tsx}', '/src/components/**/*.{ts,tsx}'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const sources = Object.values(modules).join('\n');

    const withApprovalIds = new Set<string>();
    const callRe = /withApproval\(\s*\{[\s\S]*?\bactionId:\s*(['"])([^'"]+)\1/g;
    for (const m of sources.matchAll(callRe)) {
      withApprovalIds.add(m[2]!);
    }
    expect(withApprovalIds.size).toBeGreaterThan(0);

    const wiredIds = new Set<string>();
    for (const m of sources.matchAll(/data-action=(?:['"]([^'"]+)['"]|\{([^}]*)\})/g)) {
      if (m[1]) wiredIds.add(m[1]);
      if (m[2]) {
        for (const s of m[2].matchAll(/['"]([a-zA-Z0-9_.]+)['"]/g)) wiredIds.add(s[1]!);
      }
    }
    for (const m of sources.matchAll(/\bactionId=(?:['"]([^'"]+)['"]|\{[^}]*\})/g)) {
      for (const g of m[0].matchAll(/['"]([a-zA-Z0-9_.]+)['"]/g)) wiredIds.add(g[1]!);
    }
    // Menu items: { label: '...', actionId: '...' }
    for (const m of sources.matchAll(/\bactionId:\s*(['"])([^'"]+)\1/g)) {
      const before = sources.slice(Math.max(0, (m.index ?? 0) - 160), m.index ?? 0);
      if (/label:/.test(before)) wiredIds.add(m[2]!);
    }

    const missing = [...withApprovalIds].filter((id) => !wiredIds.has(id));
    expect(missing).toEqual([]);
  });

  it('16. Editing view: clicking a button calls inspect(actionId) without blocking its handler', () => {
    // Verify StudioInterceptor does not block clicks in Editing view and calls inspect(actionId)
    const interceptorSrc = import.meta.glob<string>('/src/approvals/StudioInterceptor.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    })['/src/approvals/StudioInterceptor.tsx']!;
    expect(interceptorSrc).toContain('st.inspect(actionId, unreg)');
    // Verify the Editing-view block does not call preventDefault or stopPropagation before letting registered clicks run
    const editBlock = interceptorSrc.slice(
      interceptorSrc.indexOf("if (view === 'edit'"),
      interceptorSrc.indexOf('// Registered buttons wired to withApproval'),
    );
    expect(editBlock).not.toContain('preventDefault');
    expect(editBlock).not.toContain('stopPropagation');

    useStudio.getState().setView('edit');
    useStudio.getState().inspect('company.profile.details.edit');
    expect(useStudio.getState().inspecting).toBe('company.profile.details.edit');
  });

  it('17. Editing view: a submitter role clicking a ruled button creates a request (same as End-user view)', () => {
    useStudio.getState().setView('edit');
    as('consultant', 'u-consultant');
    const ran = withApproval(
      {
        actionId: 'company.profile.details.edit',
        taskId: 'edit-company-details',
        target: 'company:test-corp',
        title: 'Edit company details',
        changes: [{ label: 'Parent Entity', from: 'A', to: 'B' }],
        action: { kind: 'company.edit', companyId: 'test-corp', patch: { parentEntity: 'B' } },
      },
      () => { },
      'edit company details',
    );
    expect(ran).toBe(false);
    expect(useApprovals.getState().requests.length).toBe(1);
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
  });

  it('18. useStudio persists view and paneCollapsed, and does NOT persist inspecting', () => {
    useStudio.getState().setView('edit');
    useStudio.getState().setPaneCollapsed(true);
    useStudio.getState().inspect('company.profile.details.edit');
    const persisted = studioPartialize(useStudio.getState());
    expect(persisted).toEqual({ view: 'edit', paneCollapsed: true });
    expect('inspecting' in persisted).toBe(false);
  });

  it('19. every data-action in src/pages and src/components is in ACTIONS, and every ACTIONS id is used', () => {
    const sources = import.meta.glob<string>(
      ['/src/pages/**/*.{ts,tsx}', '/src/components/**/*.{ts,tsx}'],
      { query: '?raw', import: 'default', eager: true },
    );
    const usedIds = new Set<string>();
    const r1 = /(?:data-action|actionId)\s*[:=]\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
    const r2 = /(?:data-action|actionId)=\{[^}]*['"]([a-zA-Z0-9_.-]+)['"][^}]*['"]([a-zA-Z0-9_.-]+)['"]/g;
    const rPref = /actionPrefix=['"]([a-zA-Z0-9_.-]+)['"]/g;
    for (const src of Object.values(sources)) {
      let m: RegExpExecArray | null;
      while ((m = r1.exec(src))) usedIds.add(m[1]!);
      while ((m = r2.exec(src))) {
        usedIds.add(m[1]!);
        usedIds.add(m[2]!);
      }
      while ((m = rPref.exec(src))) {
        usedIds.add(`${m[1]}.selectJourney`);
        usedIds.add(`${m[1]}.refresh`);
      }
    }
    const actionIds = new Set(ACTIONS.map((a) => a.id));
    const missingInActions = [...usedIds].filter((id) => !actionIds.has(id));
    const unusedInActions = [...actionIds].filter((id) => !usedIds.has(id));
    expect(missingInActions).toEqual([]);
    expect(unusedInActions).toEqual([]);
  });

  it('20. policy v2 migration drops unruled discovered, moves matching rules to ACTIONS, and fixes screens', () => {
    const matchTarget = ACTIONS.find((a) => a.screen === 'Global Framework' && a.label === 'Toggle Controls')!;
    expect(matchTarget).toBeDefined();

    const migrated = migratePolicyState(
      {
        discovered: [
          {
            id: 'auto:/c/:companyId/framework:Actions:Unused',
            label: 'Unused',
            kind: 'data',
            landscape: 'Company Landscape',
            screen: 'Framework Library',
            where: 'Framework Library › Actions › Unused',
            discovered: true,
          },
          {
            id: 'auto:/c/:companyId/framework:Actions:Toggle Controls',
            label: 'Toggle Controls',
            kind: 'data',
            landscape: 'Company Landscape',
            screen: 'Framework Library',
            where: 'Framework Library › Actions › Toggle Controls',
            discovered: true,
          },
          {
            id: 'auto:/c/:companyId/framework:Actions:Custom Unmatched',
            label: 'Custom Unmatched',
            kind: 'data',
            landscape: 'Company Landscape',
            screen: 'Framework Library',
            where: 'Framework Library › Actions › Custom Unmatched',
            discovered: true,
          },
        ],
        saved: {
          'auto:/c/:companyId/framework:Actions:Toggle Controls': {
            actionId: 'auto:/c/:companyId/framework:Actions:Toggle Controls',
            approval: true,
            whoCanUse: ['consultant', 'dpo'],
            submitters: ['consultant'],
            chain: ['dpo'],
            style: 'any-level-can-finish',
            updatedAt: '2026-01-01T00:00:00.000Z',
            updatedBy: 'Admin',
          },
          'auto:/c/:companyId/framework:Actions:Custom Unmatched': {
            actionId: 'auto:/c/:companyId/framework:Actions:Custom Unmatched',
            approval: true,
            whoCanUse: ['consultant', 'dpo'],
            submitters: ['consultant'],
            chain: ['dpo'],
            style: 'any-level-can-finish',
            updatedAt: '2026-01-01T00:00:00.000Z',
            updatedBy: 'Admin',
          },
        },
      },
      1,
    );

    expect(migrated.saved?.[matchTarget.id]?.approval).toBe(true);
    expect(migrated.saved?.['auto:/c/:companyId/framework:Actions:Toggle Controls']).toBeUndefined();
    expect(migrated.discovered?.map((d) => d.id)).toEqual(['auto:/c/:companyId/framework:Actions:Custom Unmatched']);
    expect(migrated.discovered?.[0]?.screen).toBe('Global Framework');
  });

  it('21. resolveActionLabel uses "<label> (review)" fallback for submitters', () => {
    usePolicy.getState().setRule('company.framework.controls.toggle', {
      approval: true,
      whoCanUse: ['consultant', 'dpo'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'any-level-can-finish',
    });
    expect(resolveActionLabel('consultant', 'company.framework.controls.toggle', 'Toggle Controls')).toBe(
      'Toggle Controls (review)',
    );
    expect(resolveActionLabel('dpo', 'company.framework.controls.toggle', 'Toggle Controls')).toBe('Toggle Controls');
  });

  it('22. every <Button, <IconButton and <button in src/pages has data-action/actionId (excluding dismiss, auth, and allowlist)', () => {
    const pages = import.meta.glob<string>('/src/pages/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });

    const ALLOWLIST: { file: string; snippet: string; reason: string }[] = [
      {
        file: '/src/pages/cookie/CookiePages.tsx',
        snippet: '{d.accept}',
        reason: 'Cookie banner live preview Accept button, not a real action',
      },
      {
        file: '/src/pages/cookie/CookiePages.tsx',
        snippet: '{d.reject}',
        reason: 'Cookie banner live preview Reject button, not a real action',
      },
      {
        file: '/src/pages/cookie/CookiePages.tsx',
        snippet: '{d.prefs}',
        reason: 'Cookie banner live preview Preferences button, not a real action',
      },
    ];

    const DISMISS_RE = /^(cancel|close|done|back|later|dismiss|‹\s*back|back to \w+)$/i;

    function scanOpeningTags(src: string): { tag: string; attrs: string; body: string; line: number }[] {
      const results: { tag: string; attrs: string; body: string; line: number }[] = [];
      const tagStart = /<(Button|IconButton|button)(?=[\s>])/g;
      let m: RegExpExecArray | null;
      while ((m = tagStart.exec(src))) {
        const tag = m[1]!;
        let i = m.index + m[0].length;
        let braceDepth = 0;
        let quote: string | null = null;
        while (i < src.length) {
          const ch = src[i]!;
          if (quote) {
            if (ch === '\\') {
              i += 2;
              continue;
            }
            if (ch === quote) quote = null;
          } else {
            if (ch === '"' || ch === "'" || ch === '`') quote = ch;
            else if (ch === '{') braceDepth += 1;
            else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
            else if (ch === '>' && braceDepth === 0) break;
          }
          i += 1;
        }
        const attrs = src.slice(m.index + m[0].length, i);
        const body = src.slice(i + 1, i + 160).split(new RegExp(`</${tag}>`))[0] ?? '';
        const line = src.slice(0, m.index).split('\n').length;
        results.push({ tag, attrs, body, line });
      }
      return results;
    }

    const missing: string[] = [];
    for (const [file, src] of Object.entries(pages)) {
      if (file.startsWith('/src/pages/auth/')) continue;
      for (const el of scanOpeningTags(src)) {
        if (/data-action|actionId/.test(el.attrs)) continue;
        const text = el.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const aria = el.attrs.match(/aria-label=["']([^"']+)["']/)?.[1] ?? '';
        if (DISMISS_RE.test(text) || DISMISS_RE.test(aria)) continue;
        if (/Close evidence/i.test(aria)) continue;
        if (text.includes("'Cancel'") && text.includes("'Back'")) continue;
        if (ALLOWLIST.some((a) => a.file === file && el.body.includes(a.snippet))) continue;
        missing.push(`${file}:${el.line} <${el.tag}> (${text.slice(0, 40) || aria})`);
      }
    }

    expect(missing).toEqual([]);
  });
});
