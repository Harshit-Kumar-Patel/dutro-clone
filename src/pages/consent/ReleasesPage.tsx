import { useState } from 'react';
import {
  Button,
  Card,
  EmptyRow,
  Field,
  Modal,
  PageBody,
  Table,
  Tabs,
  Textarea,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import {
  liveVersion,
  publishBlocker,
  useConsent,
  type VersionStatus,
} from '../../store/consent';
import { toast } from '../../toast/toast';
import { JourneyHeaderBar, runConsentMutation, VersionStatusPill } from './shared';

interface QueueRow {
  itemType: 'Purpose' | 'Notice' | 'Collection point';
  itemId: string;
  itemName: string;
  version: number;
  status: 'Draft' | 'In review' | 'Approved';
  by: string;
  changeNote: string;
}

export function ConsentReleasesPage() {
  usePage('Releases', 'Review, approve and publish versions');
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const purposes = useConsent((s) => s.purposes);
  const notices = useConsent((s) => s.notices);
  const collectionPoints = useConsent((s) => s.collectionPoints);

  const [chip, setChip] = useState<'ALL' | 'Draft' | 'In review' | 'Approved'>('ALL');
  const [rejecting, setRejecting] = useState<QueueRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const journeyCps = collectionPoints.filter((c) => c.journeyId === selectedJourneyId);
  const jNoticeIds = new Set(journeyCps.map((c) => c.noticeId));
  const jPurposeIds = new Set(journeyCps.flatMap((c) => c.purposeIds));

  const queue: QueueRow[] = [];
  for (const p of purposes) {
    if (jPurposeIds.size === 0 || jPurposeIds.has(p.id) || p.versions.some((v) => v.status !== 'Published' && v.status !== 'Retired')) {
      for (const v of p.versions) {
        if (v.status === 'Draft' || v.status === 'In review' || v.status === 'Approved') {
          queue.push({
            itemType: 'Purpose',
            itemId: p.id,
            itemName: p.label,
            version: v.number,
            status: v.status,
            by: v.by,
            changeNote: v.changeNote,
          });
        }
      }
    }
  }
  for (const n of notices) {
    if (jNoticeIds.size === 0 || jNoticeIds.has(n.id)) {
      for (const v of n.versions) {
        if (v.status === 'Draft' || v.status === 'In review' || v.status === 'Approved') {
          queue.push({
            itemType: 'Notice',
            itemId: n.id,
            itemName: n.internalName,
            version: v.number,
            status: v.status,
            by: v.by,
            changeNote: v.changeNote,
          });
        }
      }
    }
  }
  for (const c of journeyCps) {
    for (const v of c.versions) {
      if (v.status === 'Draft' || v.status === 'In review' || v.status === 'Approved') {
        queue.push({
          itemType: 'Collection point',
          itemId: c.id,
          itemName: c.name,
          version: v.number,
          status: v.status,
          by: v.by,
          changeNote: v.changeNote,
        });
      }
    }
  }

  const draftsCount = queue.filter((q) => q.status === 'Draft').length;
  const inReviewCount = queue.filter((q) => q.status === 'In review').length;
  const approvedCount = queue.filter((q) => q.status === 'Approved').length;
  const publishedAllCount =
    purposes.filter((p) => Boolean(liveVersion(p.versions))).length +
    notices.filter((n) => Boolean(liveVersion(n.versions))).length +
    collectionPoints.filter((c) => Boolean(liveVersion(c.versions))).length;

  const shown = chip === 'ALL' ? queue : queue.filter((q) => q.status === chip);

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Releases</h2>
          <p className="text-xs text-muted">
            One queue for every draft and review. Publish purposes first, then the notice that lists them, then the collection points that show it.
          </p>
        </div>
        <JourneyHeaderBar actionPrefix="consent.releases" />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-head">{draftsCount}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Drafts</div>
          <div className="mt-0.5 text-[11px] text-muted">Not yet submitted</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-warn">{inReviewCount}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">In review</div>
          <div className="mt-0.5 text-[11px] text-muted">Awaiting approval</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-primary">{approvedCount}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Approved</div>
          <div className="mt-0.5 text-[11px] text-muted">Ready to publish</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-ok">{publishedAllCount}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Published versions</div>
          <div className="mt-0.5 text-[11px] text-muted">All items</div>
        </Card>
      </div>

      <Tabs
        className="mt-5"
        actionId="consent.releases.tab"
        value="queue"
        onChange={() => {}}
        tabs={[{ key: 'queue', label: `Review queue (${queue.length})` }]}
      />

      <div className="mt-4 mb-3 flex flex-wrap gap-1.5">
        {(
          [
            ['ALL', 'All'],
            ['Draft', 'Drafts'],
            ['In review', 'In review'],
            ['Approved', 'Approved'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            data-action="consent.releases.chip"
            onClick={() => setChip(k)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              chip === k
                ? 'border-primary bg-primary text-white'
                : 'border-hair bg-card text-head hover:bg-soft'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <Table head={['Item', 'Type', 'Version', 'Status', 'Changed by', 'Change note', '']}>
        {shown.map((row) => {
          const blocker =
            row.status === 'Approved'
              ? publishBlocker({ purposes, notices, collectionPoints }, row.itemType, row.itemId, row.version)
              : null;
          return (
            <tr key={`${row.itemType}-${row.itemId}-${row.version}`}>
              <td className="font-medium text-head">{row.itemName}</td>
              <td>{row.itemType}</td>
              <td className="font-mono text-[11px]">v{row.version}</td>
              <td>
                <VersionStatusPill status={row.status as VersionStatus} />
              </td>
              <td>{row.by}</td>
              <td className="max-w-xs truncate text-muted">{row.changeNote || '—'}</td>
              <td className="text-right">
                <div className="inline-flex items-center gap-1.5">
                  {row.status === 'Draft' && (
                    <Button
                      size="sm"
                      variant="outline"
                      data-action="consent.releases.submit"
                      onClick={() =>
                        runConsentMutation(
                          {
                            actionId: 'consent.releases.submit',
                            target: `consent-rel:${row.itemId}:v${row.version}`,
                            title: `Submit ${row.itemName} v${row.version} for review`,
                            fn: 'submitVersion',
                            args: [row.itemType, row.itemId, row.version],
                            verb: 'submit release',
                          },
                          () => toast.success('Submitted for review', `${row.itemName} v${row.version}`),
                        )
                      }
                    >
                      Submit
                    </Button>
                  )}
                  {row.status === 'In review' && (
                    <>
                      <Button
                        size="sm"
                        data-action="consent.releases.approve"
                        onClick={() =>
                          runConsentMutation(
                            {
                              actionId: 'consent.releases.approve',
                              target: `consent-rel:${row.itemId}:v${row.version}`,
                              title: `Approve ${row.itemName} v${row.version}`,
                              fn: 'approveVersion',
                              args: [row.itemType, row.itemId, row.version],
                              verb: 'approve release',
                            },
                            () => toast.success('Approved', `${row.itemName} v${row.version}`),
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-danger"
                        data-action="consent.releases.reject"
                        onClick={() => {
                          setRejectReason('');
                          setRejecting(row);
                        }}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {row.status === 'Approved' && (
                    <Button
                      size="sm"
                      data-action="consent.releases.publish"
                      disabled={Boolean(blocker)}
                      title={blocker ?? undefined}
                      onClick={() =>
                        runConsentMutation(
                          {
                            actionId: 'consent.releases.publish',
                            target: `consent-rel:${row.itemId}:v${row.version}`,
                            title: `Publish ${row.itemName} v${row.version}`,
                            fn: 'publishVersion',
                            args: [row.itemType, row.itemId, row.version],
                            verb: 'publish release',
                          },
                          () => toast.success('Published', `${row.itemName} v${row.version} is now live.`),
                        )
                      }
                    >
                      Publish
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
        {shown.length === 0 && (
          <EmptyRow cols={7}>
            Nothing waiting. Every purpose, notice and collection point in this journey is published.
          </EmptyRow>
        )}
      </Table>

      <Modal
        open={Boolean(rejecting)}
        title={rejecting ? `Reject ${rejecting.itemName} v${rejecting.version}` : 'Reject version'}
        onClose={() => setRejecting(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-action="consent.releases.reject"
              disabled={!rejectReason.trim()}
              onClick={() => {
                if (!rejecting) return;
                const row = rejecting;
                const reason = rejectReason.trim();
                setRejecting(null);
                runConsentMutation(
                  {
                    actionId: 'consent.releases.reject',
                    target: `consent-rel:${row.itemId}:v${row.version}`,
                    title: `Reject ${row.itemName} v${row.version}`,
                    fn: 'rejectVersion',
                    args: [row.itemType, row.itemId, row.version, reason],
                    changes: [{ label: 'Reason', to: reason }],
                    verb: 'reject release',
                  },
                  () => toast.info('Returned to Draft', `${row.itemName} v${row.version}`),
                );
              }}
            >
              Reject
            </Button>
          </>
        }
      >
        <Field label="Reason *">
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Explain why this version is returned to Draft"
          />
        </Field>
      </Modal>
    </PageBody>
  );
}
