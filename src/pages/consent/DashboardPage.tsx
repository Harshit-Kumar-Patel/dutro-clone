import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, Card, PageBody, Pill, Table } from '../../components/ui';
import { usePage } from '../../store/ui';
import { liveVersion, useConsent, type LedgerEventType } from '../../store/consent';
import { fmtDate } from '../../lib/util';
import { EventBadge, JourneyHeaderBar, JourneyStatusPill, VersionStatusPill } from './shared';

export function ConsentDashboardPage() {
  usePage('Dashboard', 'Consent overview across journeys');
  const { companyId = '' } = useParams();
  const nav = useNavigate();
  const base = `/c/${companyId}/consent`;

  const journeys = useConsent((s) => s.journeys);
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const setSelectedJourneyId = useConsent((s) => s.setSelectedJourneyId);
  const purposes = useConsent((s) => s.purposes);
  const notices = useConsent((s) => s.notices);
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const events = useConsent((s) => s.events);

  const selected = journeys.find((j) => j.id === selectedJourneyId) ?? journeys[0];
  const journeyCps = collectionPoints.filter((c) => c.journeyId === selected?.id);
  const journeyNoticeIds = new Set(journeyCps.map((c) => c.noticeId));
  const journeyPurposeIds = new Set(journeyCps.flatMap((c) => c.purposeIds));
  const journeyEvents = events
    .filter((e) => e.journeyId === selected?.id)
    .sort((a, b) => new Date(b.interactionAt).getTime() - new Date(a.interactionAt).getTime());

  // Dashboard counts 4 setup steps: collection points, purposes, banners, notice
  const setup4Count = selected
    ? [
        journeyCps.length > 0,
        journeyPurposeIds.size > 0,
        journeyCps.some((c) => Boolean(c.noticeId)),
        Array.from(journeyNoticeIds).some((nid) => notices.some((n) => n.id === nid)),
      ].filter(Boolean).length
    : 0;

  // Pending versions for selected journey (plus all Draft/In review/Approved items if global)
  const pendingVersions: { item: string; type: string; status: 'Draft' | 'In review' | 'Approved' }[] = [];
  for (const p of purposes) {
    if (journeyPurposeIds.size === 0 || journeyPurposeIds.has(p.id)) {
      for (const v of p.versions) {
        if (v.status === 'Draft' || v.status === 'In review' || v.status === 'Approved') {
          pendingVersions.push({ item: `${p.label} v${v.number}`, type: 'Purpose', status: v.status });
        }
      }
    }
  }
  for (const n of notices) {
    if (journeyNoticeIds.size === 0 || journeyNoticeIds.has(n.id)) {
      for (const v of n.versions) {
        if (v.status === 'Draft' || v.status === 'In review' || v.status === 'Approved') {
          pendingVersions.push({ item: `${n.key} v${v.number}`, type: 'Notice', status: v.status });
        }
      }
    }
  }
  for (const c of journeyCps) {
    for (const v of c.versions) {
      if (v.status === 'Draft' || v.status === 'In review' || v.status === 'Approved') {
        pendingVersions.push({ item: `${c.key} v${v.number}`, type: 'Collection point', status: v.status });
      }
    }
  }

  const publishedPurposes = purposes.filter((p) => Boolean(liveVersion(p.versions))).length;
  const publishedCps = collectionPoints.filter((c) => Boolean(liveVersion(c.versions))).length;
  const activeJourneys = journeys.filter((j) => j.status === 'Active').length;
  const draftCount = pendingVersions.filter((v) => v.status === 'Draft').length;

  const eventCounts = (['CONFIRMED', 'REJECTED', 'CHANGED', 'WITHDRAWN', 'PENDING', 'EXPIRED', 'RENEWED', 'SUPERSEDED'] as LedgerEventType[])
    .map((type) => ({ type, count: journeyEvents.filter((e) => e.event === type).length }))
    .filter((x) => x.count > 0);
  const maxEvt = Math.max(1, ...eventCounts.map((e) => e.count));

  const cpName = (id: string) => collectionPoints.find((c) => c.id === id)?.name ?? '—';

  return (
    <PageBody wide>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Dashboard</h2>
          <p className="text-xs text-muted">{selected?.name ?? '—'} · consent overview for the selected journey</p>
        </div>
        <JourneyHeaderBar actionPrefix="consent.dashboard" />
      </div>

      {/* Five stat tiles, each clickable */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <button
          type="button"
          data-action="consent.dashboard.tileJourneys"
          onClick={() => nav(`${base}/journeys`)}
          className="rounded-sm border border-hair bg-card px-4 py-3 text-left transition-colors hover:border-primary"
        >
          <div className="text-xl font-semibold text-head">{journeys.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Journeys</div>
          <div className="mt-0.5 text-[11px] text-muted">{activeJourneys} active</div>
        </button>
        <button
          type="button"
          data-action="consent.dashboard.tilePurposes"
          onClick={() => nav(`${base}/purposes`)}
          className="rounded-sm border border-hair bg-card px-4 py-3 text-left transition-colors hover:border-primary"
        >
          <div className="text-xl font-semibold text-head">{purposes.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Purposes</div>
          <div className="mt-0.5 text-[11px] text-muted">{publishedPurposes} published</div>
        </button>
        <button
          type="button"
          data-action="consent.dashboard.tileCollectionPoints"
          onClick={() => nav(`${base}/collection-points`)}
          className="rounded-sm border border-hair bg-card px-4 py-3 text-left transition-colors hover:border-primary"
        >
          <div className="text-xl font-semibold text-head">{collectionPoints.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Collection points</div>
          <div className="mt-0.5 text-[11px] text-muted">{publishedCps} published</div>
        </button>
        <button
          type="button"
          data-action="consent.dashboard.tileLedger"
          onClick={() => nav(`${base}/ledger`)}
          className="rounded-sm border border-hair bg-card px-4 py-3 text-left transition-colors hover:border-primary"
        >
          <div className="text-xl font-semibold text-head">{journeyEvents.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Evidence events</div>
          <div className="mt-0.5 text-[11px] text-muted">This journey</div>
        </button>
        <button
          type="button"
          data-action="consent.dashboard.tileReleases"
          onClick={() => nav(`${base}/releases`)}
          className="rounded-sm border border-hair bg-card px-4 py-3 text-left transition-colors hover:border-primary"
        >
          <div className="text-xl font-semibold text-head">{pendingVersions.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Awaiting review</div>
          <div className="mt-0.5 text-[11px] text-muted">{draftCount} drafts</div>
        </button>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {/* Journeys card */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-head">Journeys</h3>
            <Link data-action="consent.dashboard.allJourneys" to={`${base}/journeys`} className="text-xs font-medium text-primary hover:underline">
              All journeys
            </Link>
          </div>
          <div className="divide-y divide-hair">
            {journeys.map((j) => {
              const isSel = j.id === selected?.id;
              const jCps = collectionPoints.filter((c) => c.journeyId === j.id).length;
              const jEvts = events.filter((e) => e.journeyId === j.id).length;
              return (
                <button
                  key={j.id}
                  type="button"
                  data-action="consent.dashboard.openJourney"
                  onClick={() => {
                    setSelectedJourneyId(j.id);
                    nav(`${base}/journeys/${j.id}`);
                  }}
                  className="block w-full py-2.5 text-left hover:bg-soft/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-head">{j.name}</span>
                    <JourneyStatusPill status={j.status} />
                  </div>
                  {isSel ? (
                    <div className="mt-2 space-y-1">
                      <Bar value={(setup4Count / 4) * 100} />
                      <div className="text-[11px] text-muted">
                        {setup4Count} of 4 setup steps · {jCps} collection points · {jEvts} events
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] text-muted">{j.audience} · select to see setup progress</div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Drafts and reviews card */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-head">Drafts and reviews</h3>
            <Link data-action="consent.dashboard.openReleases" to={`${base}/releases`} className="text-xs font-medium text-primary hover:underline">
              Open releases
            </Link>
          </div>
          {pendingVersions.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">Nothing waiting. Every item in this journey is published.</p>
          ) : (
            <div className="divide-y divide-hair">
              {pendingVersions.map((pv, i) => (
                <div key={`${pv.item}-${i}`} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-head">{pv.item}</div>
                    <div className="text-[11px] text-muted">{pv.type}</div>
                  </div>
                  <VersionStatusPill status={pv.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Recent ledger activity */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-head">Recent ledger activity</h3>
            <Link data-action="consent.dashboard.viewLedger" to={`${base}/ledger`} className="text-xs font-medium text-primary hover:underline">
              View ledger
            </Link>
          </div>
          <Table head={['Event', 'User ID', 'Collection point', 'Interaction time']}>
            {journeyEvents.slice(0, 5).map((ev) => (
              <tr key={ev.id}>
                <td>
                  <EventBadge event={ev.event} />
                </td>
                <td className="font-mono text-[11px] text-head">{ev.userId}</td>
                <td>{cpName(ev.collectionPointId)}</td>
                <td className="text-muted">{fmtDate(ev.interactionAt)}</td>
              </tr>
            ))}
          </Table>
        </Card>

        {/* Events by type */}
        <Card className="p-4">
          <div className="mb-3">
            <h3 className="text-[13px] font-semibold text-head">Events by type</h3>
            <p className="text-[11px] text-muted">Last {journeyEvents.length} events</p>
          </div>
          <div className="space-y-2.5">
            {eventCounts.map((ec) => (
              <div key={ec.type} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <Pill tone="grey">{ec.type}</Pill>
                  <span className="font-medium text-head tabular-nums">{ec.count}</span>
                </div>
                <Bar value={(ec.count / maxEvt) * 100} />
              </div>
            ))}
            {eventCounts.length === 0 && <p className="py-6 text-center text-xs text-muted">No events recorded yet.</p>}
          </div>
        </Card>
      </div>
    </PageBody>
  );
}
