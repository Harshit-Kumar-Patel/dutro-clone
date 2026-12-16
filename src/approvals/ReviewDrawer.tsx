import { useState } from 'react';
import { ArrowUpRight, Check, MessageSquare, Undo2, X } from 'lucide-react';
import { Banner, Button, Drawer, Pill, Textarea } from '../components/ui';
import { useAuth } from '../auth/useAuth';
import { ROLE_LABELS, type Role } from '../auth/permissions';
import { userById } from '../mock/users';
import { fmtDate, relTime } from '../lib/util';
import { toast } from '../toast/toast';
import { actorLabel, approverName } from './run';
import { SubmissionDetails } from './SubmissionDetails';
import { canComment, canDecide, commentsOf, currentApprover, useApprovals, useReviewUi, type ApprovalRequest, type ApprovalStatus } from './store';

const statusTone: Record<ApprovalStatus, 'amber' | 'green' | 'red' | 'grey'> = { Pending: 'amber', Approved: 'green', Rejected: 'red', Withdrawn: 'grey' };

export function StatusPill({ r }: { r: ApprovalRequest }) {
  if (r.status !== 'Pending') return <Pill tone={statusTone[r.status]}>{r.status}</Pill>;
  return (
    <Pill tone="amber">
      {r.level === 2 ? 'Escalated · ' : 'Level 1 · '}
      {ROLE_LABELS[currentApprover(r)]}
    </Pill>
  );
}

export const submitterName = (r: ApprovalRequest) => r.submitterName ?? userById(r.submittedBy)?.name ?? 'Unknown user';
const personName = (id: string, name?: string) => name ?? userById(id)?.name ?? 'Unknown user';

export function RouteText({ l1, l2 }: { l1: Role; l2: Role | null }) {
  return (
    <span className="text-xs">
      {ROLE_LABELS[l1]}
      {l2 && <span className="text-muted"> → {ROLE_LABELS[l2]}</span>}
    </span>
  );
}

/** Review panel for one request. Approvers decide here; the submitter can withdraw. Rendered once in the app shell. */
export function ReviewDrawer() {
  const openId = useReviewUi((s) => s.openId);
  const close = useReviewUi((s) => s.close);
  const r = useApprovals((s) => s.requests.find((x) => x.id === openId)) ?? null;
  const role = useAuth((s) => s.role);
  const userId = useAuth((s) => s.userId);
  const { approve, reject, escalate, withdraw, comment: postComment } = useApprovals();
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  if (!r) return null;
  const decide = canDecide(r, role);
  const commenter = canComment(r, role, userId);
  const comments = commentsOf(r);
  const mine = r.submittedBy === userId && r.status === 'Pending';
  // Keep the panel open after a decision, so the reviewer sees the outcome and their comment.
  const done = (msg: string, body?: string) => {
    setComment('');
    setError('');
    toast.success(msg, body);
  };
  const decision = [...r.history].reverse().find((h) => h.action === 'Approved' || h.action === 'Rejected' || h.action === 'Withdrawn');
  const outcome = r.status !== 'Pending' && decision;
  const dismiss = () => {
    setComment('');
    setError('');
    close();
  };

  return (
    <Drawer
      open
      title={r.title}
      onClose={dismiss}
      footer={
        decide ? (
          <>
            <Button
              variant="outline"
              className="text-danger!"
              onClick={() => {
                if (!comment.trim()) return setError('Add a comment so the submitter knows what to change.');
                reject(r.id, comment);
                done('Request rejected', `${submitterName(r)} was notified.`);
              }}
            >
              <X size={13} /> Reject
            </Button>
            {r.level === 1 && r.l2 && (
              <Button
                variant="outline"
                onClick={() => {
                  escalate(r.id, comment);
                  done('Escalated', `${approverName(r.l2!)} will decide.`);
                }}
              >
                <ArrowUpRight size={13} /> Escalate to {ROLE_LABELS[r.l2]}
              </Button>
            )}
            <Button
              onClick={() => {
                approve(r.id, comment);
                done('Approved', 'The change is now live.');
              }}
            >
              <Check size={13} /> Approve this
            </Button>
          </>
        ) : mine ? (
          <Button
            variant="outline"
            onClick={() => {
              withdraw(r.id);
              done('Request withdrawn');
            }}
          >
            <Undo2 size={13} /> Withdraw request
          </Button>
        ) : undefined
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusPill r={r} />
        <span className="text-[11px] text-muted">{r.task}</span>
      </div>
      {outcome && (
        <div
          className={
            r.status === 'Rejected'
              ? 'mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs dark:border-red-900 dark:bg-red-950/40'
              : r.status === 'Approved'
                ? 'mb-4 rounded-md border border-green-200 bg-green-50 p-3 text-xs dark:border-green-900 dark:bg-green-950/40'
                : 'mb-4 rounded-md border border-hair bg-soft p-3 text-xs'
          }
        >
          <div className="font-semibold text-head">
            {r.status} by {personName(outcome.userId, outcome.name)} <span className="font-normal text-muted">({actorLabel(outcome.role)}) · {relTime(outcome.at)}</span>
          </div>
          {outcome.comment ? <p className="mt-1 whitespace-pre-wrap text-head">“{outcome.comment}”</p> : <p className="mt-1 text-muted">No comment.</p>}
          {r.status === 'Rejected' && <p className="mt-1 text-[11px] text-muted">Nothing was changed. {submitterName(r)} was notified and can submit a corrected version.</p>}
        </div>
      )}
      <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-xs">
        <dt className="text-muted">Screen</dt>
        <dd className="text-head">{r.screen}</dd>
        <dt className="text-muted">Submitted by</dt>
        <dd className="text-head">
          {submitterName(r)} <span className="text-muted">({actorLabel(r.submitterRole)})</span>
        </dd>
        <dt className="text-muted">Approval route</dt>
        <dd>
          <RouteText l1={r.l1} l2={r.l2} />
        </dd>
        <dt className="text-muted">Submitted</dt>
        <dd className="text-head">{fmtDate(r.createdAt)}</dd>
      </dl>

      <div className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Summary</div>
      {r.changes.length ? (
        <table className="w-full text-xs">
          <tbody>
            {r.changes.map((c, i) => (
              <tr key={c.label + i} className="border-b border-hair last:border-0">
                <td className="w-28 py-2 pr-2 align-top text-muted">{c.label}</td>
                <td className="py-2">
                  {c.from !== undefined && <span className="mr-1 text-muted line-through">{c.from}</span>}
                  <span className="font-medium text-head">{c.to}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-xs text-muted">No field changes; the record is submitted as it is.</p>
      )}
      <SubmissionDetails r={r} />

      <div className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">History</div>
      <ol className="space-y-2.5 border-l border-hair pl-4">
        {r.history.filter((h) => h.action !== 'Commented').map((h, i) => (
          <li key={i} className="relative text-xs">
            <span className="absolute top-1 -left-[21px] h-2 w-2 rounded-full bg-primary" />
            <div className="text-head">
              <span className="font-medium">{h.action}</span> by {personName(h.userId, h.name)} <span className="text-muted">({actorLabel(h.role)})</span>
            </div>
            <div className="text-[11px] text-muted">{relTime(h.at)}</div>
            {h.comment && <div className="mt-1 rounded-sm bg-soft px-2 py-1.5 text-head">“{h.comment}”</div>}
          </li>
        ))}
      </ol>

      <div className="mt-5 mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
        <MessageSquare size={12} /> Comments ({comments.length})
      </div>
      {comments.length ? (
        <ul className="space-y-2">
          {comments.map((c, i) => {
            const own = c.userId === userId;
            return (
              <li key={i} className={own ? 'ml-6 rounded-md bg-primary/10 px-3 py-2 text-xs' : 'mr-6 rounded-md bg-soft px-3 py-2 text-xs'}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-head">
                    {personName(c.userId, c.name)} <span className="font-normal text-muted">({actorLabel(c.role)})</span>
                  </span>
                  <span className="shrink-0 text-[10.5px] text-muted">{relTime(c.at)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-head">{c.comment}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-muted">No comments yet.</p>
      )}

      {commenter && (
        <div className="mt-3">
          <label className="mb-1 block text-[11px] font-medium text-muted" htmlFor="approval-comment">
            {decide
              ? `Comment: post it on its own, or add it to your decision (required to reject${r.level === 1 && r.l2 ? ', optional to approve or escalate' : ''})`
              : r.submittedBy === userId
                ? 'Reply to the reviewers'
                : 'Add a comment (it does not approve or reject)'}
          </label>
          <Textarea id="approval-comment" rows={3} value={comment} onChange={(e) => { setComment(e.target.value); setError(''); }} placeholder={decide ? 'Add a note for the submitter' : 'Write a comment'} />
          {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
          <div className="mt-2 flex justify-end">
            <Button
              size="sm"
              variant="outline"
              disabled={!comment.trim()}
              onClick={() => {
                postComment(r.id, comment);
                setComment('');
                setError('');
                toast.success('Comment posted', r.submittedBy === userId ? 'The approver was notified.' : `${submitterName(r)} was notified.`);
              }}
            >
              <MessageSquare size={12} /> Post comment
            </Button>
          </div>
        </div>
      )}
      {!decide && r.status === 'Pending' && (
        <Banner tone="grey" className="mt-5">
          Waiting for {approverName(currentApprover(r))}. Only that role can approve, reject{r.level === 1 && r.l2 ? ' or escalate' : ''} this step{commenter ? '; you can still comment' : ''}.
        </Banner>
      )}
    </Drawer>
  );
}
