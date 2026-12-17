import { ROLE_LABELS, approvalMode, type Role } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { showForbidden, toast, useToastStore } from '../toast/toast';
import { FEATURES } from '../lib/features';
import { useApp } from '../store/app';
import { DEMO_USERS, roleForUser } from '../mock/users';
import { useApprovals, type Actor, type SubmitInput } from './store';
import { actionBySeedTask } from './actions';
import { defaultRule, formatRuleText, modeFor, ruleFor, usePolicy } from './policy';
import { logActivity } from './activity';
import { useSubmissionPrompt } from './SubmissionModal';

/** "DPO (Dana Okafor)": the role and, in the demo, the person who holds it. */
export function approverName(role: Role): string {
  const person = DEMO_USERS.find((u) => roleForUser(u) === role);
  return person ? `${ROLE_LABELS[role]} (${person.name})` : ROLE_LABELS[role];
}

export const actorLabel = (r: Actor) => (r === 'user' ? 'New user' : ROLE_LABELS[r]);

function currentPersonName(): string {
  const { userId } = useAuth.getState();
  return DEMO_USERS.find((u) => u.id === userId)?.name ?? '';
}

function finalizeSubmission(
  input: SubmitInput,
  actionId: string | undefined,
  activityKey: string,
  submitterNote: string,
  onSubmitted?: () => void,
) {
  const req = useApprovals.getState().submit({
    ...input,
    actionId: actionId ?? input.actionId,
    submitterNote: submitterNote || input.submitterNote,
  });
  if (req) {
    logActivity(activityKey, (n) => `${n} submitted “${input.title}” for review`, 'Pending');
    onSubmitted?.();
    const chain = req.chain?.length ? req.chain : req.l2 ? [req.l1, req.l2] : [req.l1];
    const nextRole = chain[1];
    const escalatable = nextRole && req.style !== 'every-level-must-approve';
    const defaultBody = `Sent to ${approverName(req.l1)} for approval${escalatable ? `; they can escalate to ${ROLE_LABELS[nextRole]}` : ''}. Nothing changes until it is approved.`;
    const customMsg = actionId ? ruleFor(actionId).texts?.submittedMessage : undefined;
    const body = formatRuleText(customMsg, defaultBody, {
      actionId: req.actionId,
      actionLabel: req.task,
      chain,
      level: 1,
      submitterName: currentPersonName(),
    });
    useToastStore.getState().show({
      variant: 'success',
      title: 'Submitted for review',
      body,
      link: { label: 'Track in Approvals', to: `/c/${useApp.getState().lastCompanyId}/approvals?tab=mine` },
    });
  }
}

/**
 * Carries out an action under its approval rule:
 * - 'direct': applies straight away (run) and logs activity,
 * - 'denied': shows the Forbidden toast,
 * - 'submit': if an unused one-time pass exists for this user/action/target, consumes it and runs;
 *   otherwise (when the UI SubmissionModal host is mounted) asks for optional note / confirmation,
 *   then creates a request carrying a snapshot of chain and style, starting at level 1.
 */
export function withApproval(input: SubmitInput, run: () => void, deniedLabel: string, onSubmitted?: () => void): boolean {
  const { role, userId } = useAuth.getState();
  const actionId = input.actionId ?? (input.taskId ? actionBySeedTask(input.taskId)?.id : undefined);
  const activityKey = input.taskId ?? actionId ?? '';

  if (!FEATURES.approvals) {
    if (!role) {
      showForbidden(deniedLabel);
      return false;
    }
    const allowed = actionId
      ? defaultRule(actionId).whoCanUse.includes(role)
      : input.taskId
        ? approvalMode(role, input.taskId) !== 'denied'
        : true;
    if (!allowed) {
      showForbidden(deniedLabel);
      return false;
    }
    run();
    logActivity(activityKey, (n) => `${n}: ${input.title}`);
    return true;
  }

  const mode = actionId ? modeFor(role, actionId) : input.taskId ? approvalMode(role, input.taskId) : 'denied';

  if (mode === 'direct') {
    run();
    logActivity(activityKey, (n) => `${n}: ${input.title}`);
    return true;
  }
  if (mode === 'denied') {
    showForbidden(deniedLabel);
    return false;
  }
  if (actionId && userId && usePolicy.getState().usePass(actionId, userId, input.target)) {
    run();
    logActivity(activityKey, (n) => `${n}: ${input.title}`);
    toast.success('Approved pass used', `${input.title} ran once.`);
    return true;
  }
  const { requests } = useApprovals.getState();
  if (requests.some((r) => r.target === input.target && r.status === 'Pending')) {
    toast.info('Already submitted for review', 'Withdraw the pending request under Approvals to send a new one.');
    return false;
  }

  const prompt = useSubmissionPrompt.getState();
  if (prompt.mounted) {
    const confirm = actionId ? ruleFor(actionId).texts?.confirm : undefined;
    prompt.ask({
      title: input.title,
      confirm,
      onConfirm: (note) => finalizeSubmission(input, actionId, activityKey, note, onSubmitted),
    });
    return false;
  }

  finalizeSubmission(input, actionId, activityKey, input.submitterNote ?? '', onSubmitted);
  return false;
}

export function resolveActionLabel(role: Role | null, actionId: string | undefined, label: string): string {
  if (!FEATURES.approvals) return label;
  if (!role || !actionId) return label;
  const mode = modeFor(role, actionId);
  const rule = ruleFor(actionId);
  const ctx = {
    actionId,
    chain: rule.chain,
    level: 1,
    submitterName: currentPersonName(),
  };
  if (mode === 'submit') {
    return formatRuleText(rule.texts?.submitLabel, `${label} (review)`, ctx);
  }
  if (mode === 'direct' && rule.texts?.directLabel?.trim()) {
    return formatRuleText(rule.texts.directLabel, label, ctx);
  }
  return label;
}

/** The label for a save/submit button: respects texts.submitLabel / texts.directLabel via seedTask. */
export function submitLabel(role: Role | null, taskId: string, label: string): string {
  const actionId = actionBySeedTask(taskId)?.id;
  return resolveActionLabel(role, actionId, label);
}

/** Reactive version of submitLabel for components. */
export function useSubmitLabel(taskId: string, label: string): string {
  const role = useAuth((s) => s.role);
  usePolicy((s) => s.saved);
  return submitLabel(role, taskId, label);
}

/** Reactive label for action buttons keyed by actionId: respects texts.submitLabel / texts.directLabel. */
export function useActionButtonLabel(actionId: string, label: string): string {
  const role = useAuth((s) => s.role);
  usePolicy((s) => s.saved);
  return resolveActionLabel(role, actionId, label);
}

/** Reactive mode ('direct' | 'submit' | 'denied') for an actionId. */
export function useActionMode(actionId: string): 'direct' | 'submit' | 'denied' {
  const role = useAuth((s) => s.role);
  usePolicy((s) => s.saved);
  return modeFor(role, actionId);
}

/** Field-by-field differences for the approval card. */
export function diff<T extends object>(before: T, after: Partial<T>, labels: Partial<Record<keyof T, string>>): { label: string; from?: string; to: string }[] {
  return (Object.keys(labels) as (keyof T)[])
    .filter((k) => k in after && String(after[k] ?? '') !== String(before[k] ?? ''))
    .map((k) => ({ label: labels[k]!, from: String(before[k] ?? '') || '—', to: String(after[k] ?? '') || '—' }));
}
