import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import {
  Button,
  Card,
  EmptyRow,
  Field,
  Input,
  PageBody,
  Pill,
  SearchInput,
  Select,
  Table,
  Tabs,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import {
  liveVersion,
  maskKey,
  useConsent,
  type Audience,
  type VersionStatus,
} from '../../store/consent';
import { fmtDate } from '../../lib/util';
import { toast } from '../../toast/toast';
import {
  CopyButton,
  JourneyHeaderBar,
  JourneyStatusPill,
  runConsentMutation,
  VersionStatusPill,
} from './shared';
import { ConsentLedgerView } from './LedgerPage';

const AUDIENCES: Audience[] = ['Customers', 'Employees', 'Applicants', 'Prospects', 'Members'];

export function ConsentJourneysPage() {
  usePage('Consent Journeys', 'Collection points and purposes combined for one audience');
  const { companyId = '' } = useParams();
  const nav = useNavigate();
  const base = `/c/${companyId}/consent`;

  const journeys = useConsent((s) => s.journeys);
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const setSelectedJourneyId = useConsent((s) => s.setSelectedJourneyId);
  const events = useConsent((s) => s.events);
  const [q, setQ] = useState('');

  const activeCount = journeys.filter((j) => j.status === 'Active').length;
  const draftOrPausedCount = journeys.filter((j) => j.status !== 'Active').length;
  const selectedEvents = events.filter((e) => e.journeyId === selectedJourneyId).length;

  const filtered = journeys.filter((j) =>
    `${j.name} ${j.key} ${j.audience}`.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Consent Journeys</h2>
          <p className="text-xs text-muted">
            A journey selects collection points and purposes for one audience. Each journey has its own ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JourneyHeaderBar actionPrefix="consent.journeys" />
          <Button
            data-action="consent.journeys.journey.create"
            onClick={() => nav(`${base}/journeys/new`)}
          >
            <Plus size={13} /> New consent journey
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-head">{journeys.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Journeys</div>
          <div className="mt-0.5 text-[11px] text-muted">In this company</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-ok">{activeCount}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Active</div>
          <div className="mt-0.5 text-[11px] text-muted">Serving decisions</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-head">{draftOrPausedCount}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Draft or paused</div>
          <div className="mt-0.5 text-[11px] text-muted">Not serving decisions</div>
        </Card>
        <button
          type="button"
          data-action="consent.journeys.openLedger"
          onClick={() => nav(`${base}/ledger`)}
          className="rounded-sm border border-hair bg-card px-4 py-3 text-left transition-colors hover:border-primary"
        >
          <div className="text-xl font-semibold text-primary">{selectedEvents}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Evidence events</div>
          <div className="mt-0.5 text-[11px] text-muted">Selected journey</div>
        </button>
      </div>

      <div className="mt-4 mb-3">
        <SearchInput
          data-action="consent.journeys.search"
          placeholder="Search consent journeys"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-72"
        />
      </div>

      <Table head={['Name', 'People', 'Status', 'Language', 'Public key', '']}>
        {filtered.map((j) => (
          <tr
            key={j.id}
            onClick={() => {
              setSelectedJourneyId(j.id);
              nav(`${base}/journeys/${j.id}`);
            }}
            className="cursor-pointer hover:bg-soft/60"
          >
            <td>
              <div className="font-medium text-head">{j.name}</div>
              <div className="font-mono text-[11px] text-muted">{j.key}</div>
            </td>
            <td>{j.audience}</td>
            <td>
              <JourneyStatusPill status={j.status} />
            </td>
            <td>{j.defaultLanguage}</td>
            <td onClick={(e) => e.stopPropagation()}>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted">
                {maskKey(j.publicKey)}
                <CopyButton text={j.publicKey} actionId="consent.journeys.copyKey" label="Copy public key" />
              </span>
            </td>
            <td className="text-right" onClick={(e) => e.stopPropagation()}>
              <Button
                size="sm"
                variant="outline"
                data-action="consent.journeys.editSetup"
                onClick={() => {
                  setSelectedJourneyId(j.id);
                  nav(`${base}/journeys/${j.id}/setup`);
                }}
              >
                Edit setup
              </Button>
            </td>
          </tr>
        ))}
        {filtered.length === 0 && <EmptyRow cols={6}>No consent journeys match.</EmptyRow>}
      </Table>
    </PageBody>
  );
}

/* ---------------- New Consent Journey (Step 1 only) ---------------- */

export function NewJourneyPage() {
  usePage('New Consent Journey', 'Step 1 of 8');
  const { companyId = '' } = useParams();
  const nav = useNavigate();
  const base = `/c/${companyId}/consent`;

  const [name, setName] = useState('');
  const [audience, setAudience] = useState<Audience>('Customers');

  return (
    <PageBody>
      <div className="mx-auto max-w-xl space-y-5">
        <div>
          <h2 className="text-base font-semibold text-head">New consent journey</h2>
          <p className="text-xs text-muted">Step 1 · Journey name and who it covers</p>
        </div>

        <Card className="space-y-4 p-5 text-xs">
          <Field
            label="Journey name *"
            hint="Use a name that consent owners and auditors will recognise. The name can't be changed later."
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer preferences" />
          </Field>
          <Field label="People covered">
            <Select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
              {AUDIENCES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </Select>
          </Field>
        </Card>

        <div className="flex items-center justify-between">
          <Button variant="outline" onClick={() => nav(`${base}/journeys`)}>
            Cancel
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" disabled data-action="consent.journeys.wizard.prev">
              Previous
            </Button>
            <Button
              data-action="consent.journeys.journey.create"
              disabled={!name.trim()}
              onClick={() => {
                const payload = { name: name.trim(), audience };
                runConsentMutation(
                  {
                    actionId: 'consent.journeys.journey.create',
                    target: `consent-journey:${payload.name}`,
                    title: `Create consent journey "${payload.name}"`,
                    fn: 'createJourney',
                    args: [payload],
                    verb: 'create consent journey',
                  },
                  () => {
                    const created = useConsent
                      .getState()
                      .journeys.find((j) => j.name === payload.name);
                    toast.success('Journey created as draft', payload.name);
                    if (created) nav(`${base}/journeys/${created.id}/setup`);
                    else nav(`${base}/journeys`);
                  },
                );
              }}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </PageBody>
  );
}

/* ---------------- Journey Detail ---------------- */

export function JourneyDetailPage() {
  const { companyId = '', journeyId = '' } = useParams();
  const nav = useNavigate();
  const base = `/c/${companyId}/consent`;

  const journeys = useConsent((s) => s.journeys);
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const purposes = useConsent((s) => s.purposes);
  const notices = useConsent((s) => s.notices);
  const events = useConsent((s) => s.events);

  const journey = journeys.find((j) => j.id === journeyId);
  usePage(journey ? journey.name : 'Consent Journey', 'Journey details and setup');
  const [tab, setTab] = useState<'overview' | 'ledger' | 'versions'>('overview');

  if (!journey) return <PageBody>Journey not found.</PageBody>;

  const jCps = collectionPoints.filter((c) => c.journeyId === journey.id);
  const jPurposeIds = new Set(jCps.flatMap((c) => c.purposeIds));
  const jNoticeIds = new Set(jCps.map((c) => c.noticeId));
  const jEvents = events.filter((e) => e.journeyId === journey.id);
  const withdrawals = jEvents.filter((e) => e.event === 'WITHDRAWN').length;

  const publishedCps = jCps.filter((c) => Boolean(liveVersion(c.versions))).length;
  const publishedPurposes = Array.from(jPurposeIds).filter((pid) => {
    const p = purposes.find((x) => x.id === pid);
    return p ? Boolean(liveVersion(p.versions)) : false;
  }).length;

  const setupRows: [string, boolean, number][] = [
    ['Collection points selected', jCps.length > 0, 2],
    ['Purposes assigned', jPurposeIds.size > 0, 3],
    ['Banners designed', jCps.some((c) => Boolean(c.noticeId)), 4],
    ['Notice selected', Array.from(jNoticeIds).some((nid) => notices.some((n) => n.id === nid)), 5],
    ['Legal review and publish', journey.reviewDone && publishedCps > 0, 7],
    ['Journey activated', journey.status === 'Active', 8],
  ];
  const completeCount = setupRows.filter((r) => r[1]).length;

  const versionCards: { item: string; type: 'Collection point' | 'Notice' | 'Purpose'; version: number; status: VersionStatus; at: string; changeNote: string; hash: string }[] = [];
  for (const c of jCps) {
    for (const v of c.versions) {
      versionCards.push({ item: c.name, type: 'Collection point', version: v.number, status: v.status, at: v.at, changeNote: v.changeNote, hash: v.hash });
    }
  }
  for (const nid of jNoticeIds) {
    const n = notices.find((x) => x.id === nid);
    if (!n) continue;
    for (const v of n.versions) {
      versionCards.push({ item: n.internalName, type: 'Notice', version: v.number, status: v.status, at: v.at, changeNote: v.changeNote, hash: v.hash });
    }
  }
  for (const pid of jPurposeIds) {
    const p = purposes.find((x) => x.id === pid);
    if (!p) continue;
    for (const v of p.versions) {
      versionCards.push({ item: p.label, type: 'Purpose', version: v.number, status: v.status, at: v.at, changeNote: v.changeNote, hash: v.hash });
    }
  }
  versionCards.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs text-muted">
            <Link data-action="consent.journeys.back" to={`${base}/journeys`} className="text-primary hover:underline">
              Consent Journeys
            </Link>{' '}
            / {journey.name}
          </div>
          <h2 className="mt-1 text-base font-semibold text-head">{journey.name}</h2>
          <p className="text-xs text-muted">
            {journey.audience} · {journey.status}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JourneyHeaderBar actionPrefix="consent.journeys.detail" />
          <Button
            data-action="consent.journeys.editSetup"
            onClick={() => nav(`${base}/journeys/${journey.id}/setup`)}
          >
            Amend setup
          </Button>
        </div>
      </div>

      <Tabs
        actionId="consent.journeys.detail.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'ledger', label: `Ledger (${jEvents.length})` },
          { key: 'versions', label: 'Versions' },
        ]}
      />

      {tab === 'overview' && (
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{jCps.length}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Collection points</div>
              <div className="mt-0.5 text-[11px] text-muted">{publishedCps} published</div>
            </Card>
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{publishedPurposes}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Purposes</div>
              <div className="mt-0.5 text-[11px] text-muted">Across collection points</div>
            </Card>
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{jEvents.length}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Evidence events</div>
              <div className="mt-0.5 text-[11px] text-muted">In this journey</div>
            </Card>
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{withdrawals}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Withdrawals</div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Collection points and purposes */}
            <Card className="p-4 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-head">Collection points and purposes</h3>
                <Button
                  size="sm"
                  variant="outline"
                  data-action="consent.journeys.detail.editCps"
                  onClick={() => nav(`${base}/journeys/${journey.id}/setup?step=2`)}
                >
                  Edit
                </Button>
              </div>
              <Table head={['Collection point', 'Channel', 'Purposes', 'Events']}>
                {jCps.map((cp) => {
                  const pLabels = cp.purposeIds
                    .map((pid) => purposes.find((p) => p.id === pid)?.label)
                    .filter(Boolean)
                    .join(', ');
                  const cpEvts = jEvents.filter((e) => e.collectionPointId === cp.id).length;
                  return (
                    <tr key={cp.id}>
                      <td>
                        <div className="font-medium text-head">{cp.name}</div>
                        <div className="text-[11px] text-muted">{pLabels || 'No purposes assigned'}</div>
                      </td>
                      <td>{cp.channel}</td>
                      <td>{cp.purposeIds.length}</td>
                      <td>{cpEvts}</td>
                    </tr>
                  );
                })}
                {jCps.length === 0 && <EmptyRow cols={4}>No collection points in this journey yet.</EmptyRow>}
              </Table>
            </Card>

            {/* Setup progress */}
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-head">Setup progress</h3>
                <span className="text-xs font-medium text-muted">{completeCount} of 6 complete</span>
              </div>
              <div className="divide-y divide-hair">
                {setupRows.map(([label, done, stepNum]) => (
                  <div key={label} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <span className="flex items-center gap-2 text-head">
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] ${
                          done ? 'bg-ok text-white' : 'border border-line text-transparent'
                        }`}
                      >
                        <Check size={10} />
                      </span>
                      {label}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      data-action="consent.journeys.detail.viewStep"
                      onClick={() => nav(`${base}/journeys/${journey.id}/setup?step=${stepNum}`)}
                    >
                      View
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Journey details */}
          <Card className="p-4 text-xs">
            <h3 className="mb-3 text-[13px] font-semibold text-head">Journey details</h3>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-[10.5px] text-muted uppercase">People covered</dt>
                <dd className="mt-0.5 text-head">{journey.audience}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Identity namespace</dt>
                <dd className="mt-0.5 text-head">{journey.audience}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Journey key</dt>
                <dd className="mt-0.5 flex items-center gap-1 font-mono text-head">
                  {maskKey(journey.publicKey)}
                  <CopyButton text={journey.publicKey} actionId="consent.journeys.copyKey" label="Copy journey key" />
                </dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Default language</dt>
                <dd className="mt-0.5 text-head">{journey.defaultLanguage}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Privacy policy</dt>
                <dd className="mt-0.5 truncate text-primary">{journey.privacyPolicyUrl}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Withdraw link</dt>
                <dd className="mt-0.5">
                  <Link
                    data-action="consent.journeys.detail.openPortal"
                    to={`${base}/portal`}
                    className="font-medium text-primary hover:underline"
                  >
                    Consent Portal
                  </Link>
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="mt-4">
          <ConsentLedgerView journeyId={journey.id} />
        </div>
      )}

      {tab === 'versions' && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {versionCards.map((vc, i) => (
            <Card key={`${vc.item}-${vc.version}-${i}`} className="p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-head">
                  {vc.item} · v{vc.version}
                </span>
                <div className="flex items-center gap-1.5">
                  <Pill tone="blue">{vc.type}</Pill>
                  <VersionStatusPill status={vc.status} />
                </div>
              </div>
              <p className="mt-1.5 text-head">{vc.changeNote || '—'}</p>
              <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                <span>{fmtDate(vc.at)}</span>
                <span className="font-mono">{vc.hash.slice(0, 10)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageBody>
  );
}
