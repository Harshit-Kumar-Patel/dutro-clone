import { Link, useNavigate } from 'react-router-dom';
import { ClipboardCheck, Send } from 'lucide-react';
import { Card } from '../components/ui';
import { useAuth } from '../auth/useAuth';
import { relTime } from '../lib/util';
import { actorLabel } from './run';
import { StatusPill, submitterName } from './ReviewDrawer';
import { commentsOf, useApprovals, useAwaitingMe, useReviewUi, type ApprovalRequest } from './store';
import { usePolicy } from './policy';
import { useStudio } from './studio';

function Row({ r, sub, hasPass }: { r: ApprovalRequest; sub: string; hasPass?: boolean }) {
  const open = useReviewUi((s) => s.open);
  const nav = useNavigate();
  return (
    <button onClick={() => open(r.id)} className="flex w-full items-start justify-between gap-3 border-b border-hair px-4 py-2.5 text-left text-xs last:border-0 hover:bg-soft/50">
      <span className="min-w-0">
        <span className="block truncate font-medium text-head">{r.title}</span>
        <span className="block text-[11px] text-muted">
          {sub}
          {commentsOf(r).length > 0 && ` · ${commentsOf(r).length} comment${commentsOf(r).length === 1 ? '' : 's'}`}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {hasPass && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              if (!r.routePath) return;
              e.stopPropagation();
              if (r.actionId) useStudio.getState().setPulse(r.actionId);
              nav(r.routePath);
            }}
            className="rounded-sm bg-ok/15 px-1.5 py-0.5 text-[10px] font-semibold text-ok hover:bg-ok/25"
          >
            Run now
          </span>
        )}
        <StatusPill r={r} />
      </span>
    </button>
  );
}

/**
 * "Waiting for your review" and "Your submissions" lists. Used on the Dashboard and in Settings › Profile;
 * rows open the review panel with Approve / Reject / Escalate.
 */
export function ReviewQueue({ companyId, limit = 5 }: { companyId: string; limit?: number }) {
  const awaiting = useAwaitingMe(companyId);
  const userId = useAuth((s) => s.userId);
  const requests = useApprovals((s) => s.requests);
  const passes = usePolicy((s) => s.passes);
  const mine = requests.filter((r) => r.submittedBy === userId && r.companyId === companyId);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <div className="flex items-center justify-between border-b border-hair px-4 py-3">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-head">
            <ClipboardCheck size={15} className="text-primary" /> Waiting for your review ({awaiting.length})
          </span>
          <Link to={`/c/${companyId}/approvals?tab=awaiting`} className="text-[11px] text-primary">
            View all
          </Link>
        </div>
        {awaiting.slice(0, limit).map((r) => (
          <Row key={r.id} r={r} sub={`${submitterName(r)} (${actorLabel(r.submitterRole)}) · ${relTime(r.createdAt)}`} />
        ))}
        {!awaiting.length && <p className="px-4 py-6 text-center text-xs text-muted">Nothing is waiting for you.</p>}
      </Card>
      <Card>
        <div className="flex items-center justify-between border-b border-hair px-4 py-3">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-head">
            <Send size={15} className="text-primary" /> Your submissions ({mine.length})
          </span>
          <Link to={`/c/${companyId}/approvals?tab=mine`} className="text-[11px] text-primary">
            View all
          </Link>
        </div>
        {mine.slice(0, limit).map((r) => (
          <Row
            key={r.id}
            r={r}
            sub={`${r.task} · ${relTime(r.createdAt)}`}
            hasPass={r.status === 'Approved' && r.action.kind === 'pass.grant' && passes.some((p) => p.requestId === r.id && !p.usedAt)}
          />
        ))}
        {!mine.length && <p className="px-4 py-6 text-center text-xs text-muted">You have not submitted anything for review.</p>}
      </Card>
    </div>
  );
}
