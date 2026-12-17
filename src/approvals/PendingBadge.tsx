import { Clock, Eye, XCircle } from 'lucide-react';
import clsx from 'clsx';
import { ROLE_LABELS } from '../auth/permissions';
import { FEATURES } from '../lib/features';
import { useAuth } from '../auth/useAuth';
import { canDecide, currentApprover, useLastRejection, useReviewUi, usePendingFor } from './store';
import { formatRuleText, ruleFor, usePolicy } from './policy';
import { submitterName } from './ReviewDrawer';

export function PassBadge({ actionId, target }: { actionId: string; target?: string }) {
  const userId = useAuth((s) => s.userId);
  const passes = usePolicy((s) => s.passes);
  if (!FEATURES.approvals) return null;
  const has = !!userId && passes.some((p) => !p.usedAt && p.actionId === actionId && p.userId === userId && (!target || !p.target || p.target === target));
  if (!has) return null;
  return (
    <span className="inline-flex items-center rounded-sm bg-ok/15 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-ok">
      Approved: run once
    </span>
  );
}

/**
 * Shown next to a record that has a change waiting.
 * The approver sees "Review · awaiting you"; everyone else "Pending approval · DPO". Click opens the review panel.
 */
export function PendingBadge({ target, className }: { target: string; className?: string }) {
  const req = usePendingFor(target);
  const rejected = useLastRejection(target);
  const role = useAuth((s) => s.role);
  const open = useReviewUi((s) => s.open);
  const saved = usePolicy((s) => s.saved);
  void saved;
  if (!FEATURES.approvals) return null;
  if (!req && rejected) {
    const note = [...rejected.history].reverse().find((h) => h.action === 'Rejected')?.comment;
    return (
      <button
        type="button"
        title={note ? `Rejected: ${note}` : 'Rejected'}
        onClick={(e) => {
          e.stopPropagation();
          open(rejected.id);
        }}
        className={clsx('inline-flex max-w-[260px] items-center gap-1 rounded-sm bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-400', className)}
      >
        <XCircle size={10} className="shrink-0" /> <span className="truncate">Rejected{note ? ` · ${note}` : ''}</span>
      </button>
    );
  }
  if (!req) return null;
  const mine = canDecide(req, role);
  const chain = req.chain?.length ? req.chain : req.l2 ? [req.l1, req.l2] : [req.l1];
  const customBadge = req.actionId ? ruleFor(req.actionId).texts?.pendingBadge : undefined;
  const pendingText = formatRuleText(customBadge, 'Pending approval · {approverRole}', {
    actionId: req.actionId,
    actionLabel: req.task,
    chain,
    level: req.level,
    submitterName: submitterName(req),
  });
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        open(req.id);
      }}
      className={clsx(
        'inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap',
        mine ? 'bg-primary text-white hover:bg-primary/90' : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-400',
        className,
      )}
    >
      {mine ? (
        <>
          <Eye size={10} /> Review · awaiting you
        </>
      ) : (
        <>
          <Clock size={10} /> {pendingText}
        </>
      )}
    </button>
  );
}
