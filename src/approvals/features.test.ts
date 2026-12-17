import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('Feature switch: approvals OFF', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_APPROVALS', '');
    vi.stubEnv('VITE_SELF_SERVE', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('1. withApproval runs directly for an allowed role without creating a request', async () => {
    const { FEATURES } = await import('../lib/features');
    expect(FEATURES.approvals).toBe(false);

    const { useAuth } = await import('../auth/useAuth');
    const { useApprovals } = await import('./store');
    const { withApproval } = await import('./run');

    useAuth.setState({ userId: 'u-consultant', role: 'consultant', grantedOverrides: [] });
    useApprovals.getState().reset();

    let ran = false;
    const ok = withApproval(
      {
        actionId: 'company.profile.details.edit',
        taskId: 'edit-company-details',
        target: 'company:test-corp',
        title: 'Edit company details',
        changes: [],
        action: { kind: 'pass.grant' },
      },
      () => {
        ran = true;
      },
      'edit company details',
    );

    expect(ok).toBe(true);
    expect(ran).toBe(true);
    expect(useApprovals.getState().requests.length).toBe(0);
  });

  it('2. a denied role is still blocked when approvals are off', async () => {
    const { useAuth } = await import('../auth/useAuth');
    const { useToastStore } = await import('../toast/toast');
    const { withApproval } = await import('./run');

    useAuth.setState({ userId: 'u-dept-poc', role: 'dept_poc', grantedOverrides: [] });
    useToastStore.setState({ toasts: [] });

    let ran = false;
    const ok = withApproval(
      {
        actionId: 'company.profile.details.edit',
        taskId: 'edit-company-details',
        target: 'company:test-corp',
        title: 'Edit company details',
        changes: [],
        action: { kind: 'pass.grant' },
      },
      () => {
        ran = true;
      },
      'edit company details',
    );

    expect(ok).toBe(false);
    expect(ran).toBe(false);
    expect(useToastStore.getState().toasts[0]?.title).toBe('Forbidden');
  });

  it('3. resolveActionLabel and submitLabel return the plain button labels', async () => {
    const { usePolicy } = await import('./policy');
    const { resolveActionLabel, submitLabel } = await import('./run');

    usePolicy.getState().setRule('company.profile.details.edit', {
      approval: true,
      whoCanUse: ['consultant', 'dpo'],
      submitters: ['consultant'],
      chain: ['dpo'],
      style: 'any-level-can-finish',
      texts: {
        submitLabel: 'Custom submit text',
        directLabel: 'Custom direct text',
      },
    });

    expect(resolveActionLabel('consultant', 'company.profile.details.edit', 'Save Changes')).toBe('Save Changes');
    expect(resolveActionLabel('dpo', 'company.profile.details.edit', 'Save Changes')).toBe('Save Changes');
    expect(submitLabel('consultant', 'edit-company-details', 'Save Changes')).toBe('Save Changes');
  });
});
