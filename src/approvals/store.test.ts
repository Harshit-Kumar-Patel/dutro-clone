import { beforeEach, describe, expect, it } from 'vitest';
import { useAuth } from '../auth/useAuth';
import type { Role } from '../auth/permissions';
import { useApp } from '../store/app';
import { useToastStore } from '../toast/toast';
import { syncEvidenceDecisions, useApprovals } from './store';
import { withApproval } from './run';

const as = (role: Role, userId = `u-${role}`) => useAuth.setState({ userId, role, grantedOverrides: [] });
const gap = (id: string) => useApp.getState().records.gaps.find((g) => g.id === id)!;
const firstGap = () => useApp.getState().records.gaps[0]!;

function submitGapEdit(title: string) {
  const g = firstGap();
  let ran = false;
  withApproval(
    { taskId: 'add-or-edit-a-gap', target: `gap:${g.id}`, title: `Edit ${g.id}`, changes: [{ label: 'Title', from: g.title, to: title }], action: { kind: 'list.update', list: 'gaps', id: g.id, patch: { title } } },
    () => (ran = true),
    'edit gap',
  );
  return { id: g.id, ran };
}

describe('approval flow', () => {
  beforeEach(() => {
    useApp.getState().resetDemo();
    useApprovals.getState().reset();
    useToastStore.setState({ toasts: [] });
  });

  it('a submitter change waits for Level 1 and changes nothing yet', () => {
    as('dept_owner');
    const before = firstGap().title;
    const { id, ran } = submitGapEdit('New title');
    expect(ran).toBe(false);
    expect(gap(id).title).toBe(before);
    const [r] = useApprovals.getState().requests;
    expect(r).toMatchObject({ status: 'Pending', level: 1, l1: 'program_owner', l2: 'dpo', submitterRole: 'dept_owner' });
    expect(useToastStore.getState().toasts[0]?.title).toBe('Submitted for review');
  });

  it('Level 1 approval applies the change and tells the submitter', () => {
    as('dept_owner', 'u-dept-owner');
    const { id } = submitGapEdit('Approved title');
    const r = useApprovals.getState().requests[0]!;
    as('dpo'); // not the Level 1 role: cannot decide yet
    useApprovals.getState().approve(r.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
    as('program_owner');
    useApprovals.getState().approve(r.id, 'Looks right');
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(gap(id).title).toBe('Approved title');
    expect(useApp.getState().inbox.some((n) => n.userId === 'u-dept-owner' && n.title === 'Request approved')).toBe(true);
  });

  it('approvers and higher roles can comment without deciding; others cannot', () => {
    as('dept_owner', 'u-dept-owner');
    const { id } = submitGapEdit('Commented title');
    const r = useApprovals.getState().requests[0]!;
    as('dpo', 'u-dpo'); // Level 2, ranked above Level 1
    useApprovals.getState().comment(r.id, 'Which evidence supports this?');
    as('program_owner', 'u-po'); // Level 1
    useApprovals.getState().comment(r.id, 'Checking with the team');
    as('dept_poc', 'u-poc'); // below Level 1 and not the submitter
    useApprovals.getState().comment(r.id, 'Should not appear');
    as('program_owner', 'u-po');
    useApprovals.getState().comment(r.id, '   '); // blank comments are ignored
    const after = useApprovals.getState().requests[0]!;
    expect(after.status).toBe('Pending');
    expect(after.level).toBe(1);
    expect(gap(id).title).not.toBe('Commented title');
    expect(after.history.filter((h) => h.action === 'Commented').map((h) => h.comment)).toEqual(['Which evidence supports this?', 'Checking with the team']);
    expect(useApp.getState().inbox.filter((n) => n.userId === 'u-dept-owner' && n.title.startsWith('New comment')).length).toBe(2);
  });

  it('the submitter can reply to comments', () => {
    as('dept_owner', 'u-dept-owner');
    submitGapEdit('Reply title');
    const r = useApprovals.getState().requests[0]!;
    as('program_owner', 'u-po');
    useApprovals.getState().comment(r.id, 'Please attach the DPA');
    as('dept_owner', 'u-dept-owner');
    useApprovals.getState().comment(r.id, 'Attached in Evidence Bank');
    const c = useApprovals.getState().requests[0]!.history.filter((h) => h.action === 'Commented');
    expect(c.map((h) => h.role)).toEqual(['program_owner', 'dept_owner']);
  });

  it('rejecting an evidence upload marks it Changes requested and keeps the comment on the file', () => {
    as('dept_owner', 'u-dept-owner');
    const item = { id: 'ev-t1', name: 'Signed DPA', folderId: 'ef-hr', kind: 'File', linkedTo: '', description: '', status: 'Pending verification', uploadedBy: 'Dept Owner', updatedAt: '2026-12-11', file: { id: 'f1', name: 'dpa.pdf', size: 10, type: 'application/pdf' } };
    withApproval({ taskId: 'upload-evidence-file-or-link', target: 'evidence:ev-t1', title: 'Evidence "Signed DPA"', changes: [], action: { kind: 'list.add', list: 'evidenceItems', item } }, () => {}, 'upload');
    const r = useApprovals.getState().requests[0]!;
    as('program_owner', 'u-po');
    useApprovals.getState().reject(r.id, 'Unsigned copy, upload the signed one');
    expect(useApprovals.getState().requests[0]!.status).toBe('Rejected');
    const ev = useApp.getState().records.evidenceItems.find((e) => e.id === 'ev-t1')!;
    expect(ev.status).toBe('Changes requested');
    expect(ev.review).toMatchObject({ decision: 'Changes requested', comment: 'Unsigned copy, upload the signed one', file: 'dpa.pdf' });
  });

  it('approving an evidence upload marks it Verified', () => {
    as('dept_owner', 'u-dept-owner');
    const item = { id: 'ev-t2', name: 'ISO cert', folderId: 'ef-hr', kind: 'File', linkedTo: '', description: '', status: 'Pending verification', uploadedBy: 'Dept Owner', updatedAt: '2026-12-11' };
    withApproval({ taskId: 'upload-evidence-file-or-link', target: 'evidence:ev-t2', title: 'Evidence "ISO cert"', changes: [], action: { kind: 'list.add', list: 'evidenceItems', item } }, () => {}, 'upload');
    as('program_owner', 'u-po');
    useApprovals.getState().approve(useApprovals.getState().requests[0]!.id, 'Valid until 2027');
    const ev = useApp.getState().records.evidenceItems.find((e) => e.id === 'ev-t2')!;
    expect(ev.status).toBe('Verified');
    expect(ev.review?.comment).toBe('Valid until 2027');
  });

  it('older decisions are applied to evidence that still shows Pending verification', () => {
    as('dept_owner', 'u-dept-owner');
    const item = { id: 'ev-t3', name: 'Old upload', folderId: 'ef-hr', kind: 'File', linkedTo: '', description: '', status: 'Pending verification', uploadedBy: 'Dept Owner', updatedAt: '2026-12-11' };
    withApproval({ taskId: 'upload-evidence-file-or-link', target: 'evidence:ev-t3', title: 'Evidence "Old upload"', changes: [], action: { kind: 'list.add', list: 'evidenceItems', item } }, () => {}, 'upload');
    as('program_owner', 'u-po');
    useApprovals.getState().approve(useApprovals.getState().requests[0]!.id);
    // Simulate data saved before approvals updated the file: status still pending, no review.
    const ev = () => useApp.getState().records.evidenceItems.find((e) => e.id === 'ev-t3')!;
    useApp.getState().setRecords({ evidenceItems: useApp.getState().records.evidenceItems.map((e) => (e.id === 'ev-t3' ? { ...e, status: 'Pending verification', review: undefined } : e)) });
    expect(ev().status).toBe('Pending verification');
    syncEvidenceDecisions();
    expect(ev().status).toBe('Verified');
    syncEvidenceDecisions(); // running again changes nothing
    expect(ev().status).toBe('Verified');
  });

  it('Level 1 can escalate to Level 2, who then decides', () => {
    as('dept_owner');
    submitGapEdit('Escalated title');
    const r = useApprovals.getState().requests[0]!;
    as('program_owner');
    useApprovals.getState().escalate(r.id, 'Not sure about severity');
    expect(useApprovals.getState().requests[0]).toMatchObject({ level: 2, status: 'Pending' });
    useApprovals.getState().approve(r.id); // Program Owner no longer holds it
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
    as('dpo');
    useApprovals.getState().approve(r.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Approved');
    expect(useApprovals.getState().requests[0]!.history.map((h) => h.action)).toEqual(['Submitted', 'Escalated', 'Approved']);
  });

  it('rejecting needs a comment and leaves the data unchanged', () => {
    as('dept_owner');
    const before = firstGap().title;
    const { id } = submitGapEdit('Rejected title');
    const r = useApprovals.getState().requests[0]!;
    as('program_owner');
    useApprovals.getState().reject(r.id, '  ');
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
    useApprovals.getState().reject(r.id, 'Wrong department');
    expect(useApprovals.getState().requests[0]!.status).toBe('Rejected');
    expect(gap(id).title).toBe(before);
  });

  it('approvers act directly and a second submit for the same record is refused', () => {
    as('program_owner');
    const { id, ran } = submitGapEdit('Direct');
    expect(ran).toBe(true);
    expect(useApprovals.getState().requests).toHaveLength(0);
    as('dept_owner');
    submitGapEdit('One');
    submitGapEdit('Two');
    expect(useApprovals.getState().requests).toHaveLength(1);
    expect(gap(id)).toBeTruthy();
  });

  it('only the submitter can withdraw', () => {
    as('dept_owner', 'u-a');
    submitGapEdit('Withdraw me');
    const r = useApprovals.getState().requests[0]!;
    as('dept_owner', 'u-b');
    useApprovals.getState().withdraw(r.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Pending');
    as('dept_owner', 'u-a');
    useApprovals.getState().withdraw(r.id);
    expect(useApprovals.getState().requests[0]!.status).toBe('Withdrawn');
  });

  it('a vendor add is held, then added on approval; the label says Submit for review', async () => {
    const { submitLabel } = await import('./run');
    expect(submitLabel('dept_poc', 'add-a-vendor', 'Add Vendor')).toBe('Add Vendor (review)');
    expect(submitLabel('program_owner', 'add-a-vendor', 'Add Vendor')).toBe('Add Vendor');
    as('dept_poc');
    const before = useApp.getState().records.vendors.length;
    withApproval({ taskId: 'add-a-vendor', target: 'vendor:v-x', title: 'New vendor X', changes: [], action: { kind: 'list.add', list: 'vendors', item: { id: 'v-x', name: 'X', department: 'HR', documents: [], risk: 'Not Assessed', updatedAt: '2026-12-10' } } }, () => {}, 'add vendor');
    expect(useApp.getState().records.vendors.length).toBe(before);
    const [r] = useApprovals.getState().requests;
    as('program_owner');
    useApprovals.getState().approve(r!.id);
    expect(useApp.getState().records.vendors.some((v) => v.id === 'v-x')).toBe(true);
  });

  it('rejecting a release puts it back to Draft', () => {
    as('consultant');
    const set = (status: string) => useApp.getState().setRecords({ releases: useApp.getState().records.releases.map((x) => (x.id === 'v3' ? { ...x, status } : x)) });
    withApproval(
      { taskId: 'release-a-cookie-banner-version-submit-approve-publish', target: 'release:v3', title: 'Publish v3', changes: [], action: { kind: 'list.update', list: 'releases', id: 'v3', patch: { status: 'Published' } }, revert: { kind: 'list.update', list: 'releases', id: 'v3', patch: { status: 'Draft' } } },
      () => {},
      'release',
      () => set('In Review'),
    );
    const rel = () => useApp.getState().records.releases.find((x) => x.id === 'v3')!.status;
    expect(rel()).toBe('In Review');
    const [r] = useApprovals.getState().requests;
    as('program_owner');
    useApprovals.getState().reject(r!.id, 'Fix the banner text');
    expect(rel()).toBe('Draft');
  });

  it('a guest sign-up waits for the Enterprise Admin', () => {
    useAuth.setState({ userId: null, role: null });
    const r = useApprovals.getState().submitAsGuest({ name: 'Sam New', email: 'sam@example.com', taskId: 'approve-or-reject-a-new-user-sign-up-or-sso-onboarding', target: 'signup:sam@example.com', title: 'Sign-up', changes: [], action: { kind: 'list.add', list: 'signups', item: { id: 'su1', name: 'Sam New', email: 'sam@example.com', status: 'Approved', at: '' } } });
    expect(r).toMatchObject({ submitterRole: 'user', l1: 'enterprise_admin', submitterName: 'Sam New' });
    as('dpo');
    useApprovals.getState().approve(r!.id);
    expect(useApp.getState().records.signups).toHaveLength(0);
    as('enterprise_admin');
    useApprovals.getState().approve(r!.id);
    expect(useApp.getState().records.signups).toHaveLength(1);
  });
});
