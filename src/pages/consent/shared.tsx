import { Check, Copy, RefreshCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button, Drawer, Pill, Select } from '../../components/ui';
import { withApproval } from '../../approvals/run';
import {
  useConsent,
  type LedgerEventType,
  type Version,
  type VersionStatus,
  type JourneyStatus,
} from '../../store/consent';
import { fmtDate } from '../../lib/util';
import { toast } from '../../toast/toast';

export function JourneyHeaderBar({ actionPrefix }: { actionPrefix: string }) {
  const journeys = useConsent((s) => s.journeys);
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const setSelectedJourneyId = useConsent((s) => s.setSelectedJourneyId);
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted">Journey</span>
      <Select
        aria-label="Journey"
        data-action={`${actionPrefix}.selectJourney`}
        value={selectedJourneyId}
        onChange={(e) => setSelectedJourneyId(e.target.value)}
        className="w-56"
      >
        {journeys.map((j) => (
          <option key={j.id} value={j.id}>
            {j.name}
          </option>
        ))}
      </Select>
      <Button
        variant="outline"
        aria-label="Refresh"
        data-action={`${actionPrefix}.refresh`}
        onClick={() => toast.success('Refreshed')}
      >
        <RefreshCw size={13} />
      </Button>
    </div>
  );
}

export function VersionStatusPill({ status }: { status: VersionStatus }) {
  const tone =
    status === 'Published'
      ? 'green'
      : status === 'Approved'
        ? 'blue'
        : status === 'In review'
          ? 'amber'
          : 'grey';
  return <Pill tone={tone}>{status}</Pill>;
}

export function JourneyStatusPill({ status }: { status: JourneyStatus }) {
  const tone = status === 'Active' ? 'green' : status === 'Paused' ? 'amber' : 'grey';
  return <Pill tone={tone}>{status}</Pill>;
}

export function EventBadge({ event }: { event: LedgerEventType }) {
  const tone =
    event === 'CONFIRMED' || event === 'RENEWED'
      ? 'green'
      : event === 'REJECTED' || event === 'WITHDRAWN'
        ? 'red'
        : event === 'CHANGED' || event === 'PENDING'
          ? 'amber'
          : 'grey';
  return <Pill tone={tone}>{event}</Pill>;
}

export function CopyButton({ text, actionId, label = 'Copy' }: { text: string; actionId: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      data-action={actionId}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        toast.success('Copied');
        setTimeout(() => setCopied(false), 1200);
      }}
      className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] text-muted hover:bg-soft hover:text-head"
    >
      {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
    </button>
  );
}

export function HistoryDrawer<T>({
  open,
  title,
  versions,
  onClose,
  extra,
}: {
  open: boolean;
  title: string;
  versions: Version<T>[];
  onClose: () => void;
  extra?: ReactNode;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button variant="outline" onClick={onClose}>
          Done
        </Button>
      }
    >
      <p className="mb-4 text-xs text-muted">
        Every published version remains immutable and can still be matched to historical consent evidence.
      </p>
      {extra}
      <div className="space-y-2.5">
        {[...versions].reverse().map((v) => (
          <div key={v.number} className="rounded-sm border border-hair bg-card p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-head">Version {v.number}</span>
              <VersionStatusPill status={v.status} />
            </div>
            <p className="mt-1 text-head">{v.changeNote || '—'}</p>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
              <span>
                {v.by} · {fmtDate(v.at)}
              </span>
              <span className="font-mono">{v.hash.slice(0, 10)}</span>
            </div>
          </div>
        ))}
      </div>
    </Drawer>
  );
}

export function runConsentMutation(
  opts: {
    actionId: string;
    target: string;
    title: string;
    fn: string;
    args: unknown[];
    changes?: { label: string; from?: string; to: string }[];
    verb: string;
  },
  onDirect?: () => void,
): boolean {
  return withApproval(
    {
      actionId: opts.actionId,
      kind: 'data',
      target: opts.target,
      title: opts.title,
      changes: opts.changes ?? [],
      action: { kind: 'consent.apply', fn: opts.fn, args: opts.args },
    },
    () => {
      useConsent.getState().applyConsentAction(opts.fn, opts.args);
      onDirect?.();
    },
    opts.verb,
  );
}
