import { useState } from 'react';
import {
  Banner,
  Button,
  Drawer,
  EmptyRow,
  Input,
  PageBody,
  Pill,
  Select,
  Table,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import {
  useConsent,
  type ConsentEvent,
  type LedgerChannel,
  type LedgerEventType,
} from '../../store/consent';
import { fmtDate } from '../../lib/util';
import { EventBadge, JourneyHeaderBar } from './shared';

const ALL_EVENTS: LedgerEventType[] = [
  'PENDING',
  'CONFIRMED',
  'REJECTED',
  'CHANGED',
  'WITHDRAWN',
  'EXPIRED',
  'RENEWED',
  'SUPERSEDED',
];

const ALL_CHANNELS: LedgerChannel[] = [
  'WEB',
  'MOBILE',
  'API',
  'IFRAME',
  'EMAIL',
  'SMS',
  'CALL CENTRE',
  'PAPER',
  'IMPORT',
];

export function ConsentLedgerPage() {
  usePage('Consent Ledger', 'Append-only consent evidence by journey and collection point');
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Consent Ledger</h2>
          <p className="text-xs text-muted">
            One ledger per journey. Every decision is a new record; earlier records stay as history.
          </p>
        </div>
        <JourneyHeaderBar actionPrefix="consent.ledger" />
      </div>
      <ConsentLedgerView journeyId={selectedJourneyId} />
    </PageBody>
  );
}

export function ConsentLedgerView({ journeyId }: { journeyId: string }) {
  const events = useConsent((s) => s.events);
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const notices = useConsent((s) => s.notices);
  const purposes = useConsent((s) => s.purposes);

  const [userInput, setUserInput] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [chip, setChip] = useState<string>('ALL');
  const [eventFilter, setEventFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [cpFilter, setCpFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [rangePreset, setRangePreset] = useState('');
  const [page, setPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<ConsentEvent | null>(null);

  const journeyCps = collectionPoints.filter((c) => c.journeyId === journeyId);

  const applyRangePreset = (preset: string) => {
    setRangePreset(preset);
    setPage(1);
    if (!preset) {
      setFromDate('');
      setToDate('');
      return;
    }
    const days = preset === 'Today' ? 0 : preset === 'Last 7 days' ? 7 : preset === 'Last 30 days' ? 30 : 90;
    const now = new Date();
    const from = new Date();
    from.setDate(now.getDate() - days);
    setFromDate(from.toISOString().slice(0, 10));
    setToDate(now.toISOString().slice(0, 10));
  };

  const filtered = events
    .filter((e) => e.journeyId === journeyId)
    .filter((e) => {
      if (userQuery && e.userId !== userQuery) return false;
      if (chip !== 'ALL' && e.event !== chip) return false;
      if (eventFilter && e.event !== eventFilter) return false;
      if (channelFilter && e.channel !== channelFilter) return false;
      if (cpFilter && e.collectionPointId !== cpFilter) return false;
      const d = e.interactionAt.slice(0, 10);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    })
    .sort((a, b) => new Date(b.interactionAt).getTime() - new Date(a.interactionAt).getTime());

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeFilters = [
    userQuery,
    chip !== 'ALL' ? chip : '',
    eventFilter,
    channelFilter,
    cpFilter,
    fromDate,
    toDate,
  ].filter(Boolean).length;

  const cpName = (id: string) => collectionPoints.find((c) => c.id === id)?.name ?? 'Legacy import';
  const noticeName = (id: string) => notices.find((n) => n.id === id)?.internalName ?? '—';

  return (
    <div className="space-y-4">
      <div className="rounded-sm border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-900 dark:border-green-900 dark:bg-green-950/60 dark:text-green-200">
        User references are pseudonymous with chained proof hashes, so search needs the exact user ID.
      </div>

      {/* Exact user ID search */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Enter the exact client user ID"
          value={userInput}
          onChange={(e) => setUserInput(e.target.value)}
          className="w-64"
        />
        <Button
          size="sm"
          data-action="consent.ledger.search"
          onClick={() => {
            setUserQuery(userInput.trim());
            setPage(1);
          }}
        >
          Search
        </Button>
        <Button
          size="sm"
          variant="outline"
          data-action="consent.ledger.clear"
          onClick={() => {
            setUserInput('');
            setUserQuery('');
            setChip('ALL');
            setEventFilter('');
            setChannelFilter('');
            setCpFilter('');
            setFromDate('');
            setToDate('');
            setRangePreset('');
            setPage(1);
          }}
        >
          Clear
        </Button>
        <span className="ml-auto text-xs text-muted">{activeFilters} active filters</span>
      </div>

      {/* Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ['ALL', 'All events'],
            ['CONFIRMED', 'Confirmed'],
            ['REJECTED', 'Rejected'],
            ['WITHDRAWN', 'Withdrawn'],
            ['EXPIRED', 'Expired'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            data-action="consent.ledger.chip"
            onClick={() => {
              setChip(k);
              setPage(1);
            }}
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

      {/* Selects & dates */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Event"
          value={eventFilter}
          onChange={(e) => {
            setEventFilter(e.target.value);
            setPage(1);
          }}
          className="w-40"
        >
          <option value="">All events</option>
          {ALL_EVENTS.map((ev) => (
            <option key={ev}>{ev}</option>
          ))}
        </Select>
        <Select
          aria-label="Channel"
          value={channelFilter}
          onChange={(e) => {
            setChannelFilter(e.target.value);
            setPage(1);
          }}
          className="w-40"
        >
          <option value="">All channels</option>
          {ALL_CHANNELS.map((ch) => (
            <option key={ch}>{ch}</option>
          ))}
        </Select>
        <Select
          aria-label="Collection point"
          value={cpFilter}
          onChange={(e) => {
            setCpFilter(e.target.value);
            setPage(1);
          }}
          className="w-48"
        >
          <option value="">All collection points</option>
          {journeyCps.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="w-36"
        />
        <Input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="w-36"
        />
        <Select
          aria-label="Date range"
          value={rangePreset}
          onChange={(e) => applyRangePreset(e.target.value)}
          className="w-36"
        >
          <option value="">Date range</option>
          <option>Today</option>
          <option>Last 7 days</option>
          <option>Last 30 days</option>
          <option>Last 90 days</option>
        </Select>
      </div>

      <Table head={['User ID', 'Event', 'Collection point', 'Channel', 'Notice', 'Interaction', 'Recorded', 'Proof']}>
        {slice.map((ev) => (
          <tr
            key={ev.id}
            onClick={() => setSelectedEvent(ev)}
            className="cursor-pointer hover:bg-soft/60"
          >
            <td className="font-mono text-[11px] text-head">
              {ev.userId}
              {ev.legacy && (
                <Pill tone="amber" className="ml-1.5">
                  Legacy
                </Pill>
              )}
            </td>
            <td>
              <EventBadge event={ev.event} />
            </td>
            <td>{cpName(ev.collectionPointId)}</td>
            <td>{ev.channel}</td>
            <td>{noticeName(ev.noticeId)}</td>
            <td className="text-muted">{fmtDate(ev.interactionAt)}</td>
            <td className="text-muted">{fmtDate(ev.recordedAt)}</td>
            <td className="font-mono text-[11px] text-muted">{ev.proofHash.slice(0, 12)}…</td>
          </tr>
        ))}
        {slice.length === 0 && <EmptyRow cols={8}>No consent events match.</EmptyRow>}
      </Table>

      <div className="flex items-center justify-between text-xs text-muted">
        <span>
          Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
          {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} events
        </span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            data-action="consent.ledger.paginate"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-action="consent.ledger.paginate"
            disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      <Drawer
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent ? selectedEvent.event : ''}
        subtitle={selectedEvent ? `User ${selectedEvent.userId}` : ''}
        footer={
          <Button variant="outline" onClick={() => setSelectedEvent(null)}>
            Close
          </Button>
        }
      >
        {selectedEvent && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-2 gap-3 rounded-sm border border-hair p-3">
              <div>
                <dt className="text-[10.5px] text-muted uppercase">User reference</dt>
                <dd className="mt-0.5 font-mono text-head">{selectedEvent.userRef}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Record ID</dt>
                <dd className="mt-0.5 font-mono text-head">{selectedEvent.id}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Event ID</dt>
                <dd className="mt-0.5 font-mono text-head">{selectedEvent.id}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Sequence</dt>
                <dd className="mt-0.5 text-head">#{selectedEvent.sequence}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Collection point</dt>
                <dd className="mt-0.5 text-head">
                  {cpName(selectedEvent.collectionPointId)} · v{selectedEvent.collectionPointVersion}
                </dd>
              </div>
              <div>
                <dt className="text-[10.5px] text-muted uppercase">Notice</dt>
                <dd className="mt-0.5 text-head">
                  {noticeName(selectedEvent.noticeId)} · v{selectedEvent.noticeVersion}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[10.5px] text-muted uppercase">Interaction time</dt>
                <dd className="mt-0.5 text-head">{fmtDate(selectedEvent.interactionAt)}</dd>
              </div>
            </dl>

            <div>
              <div className="mb-2 text-[11px] font-semibold text-head uppercase">Purpose states</div>
              <div className="divide-y divide-hair rounded-sm border border-hair">
                {selectedEvent.purposeStates.map((ps) => {
                  const p = purposes.find((x) => x.id === ps.purposeId);
                  return (
                    <div key={ps.purposeId} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <div className="font-medium text-head">{p?.label ?? ps.purposeId}</div>
                        <div className="font-mono text-[10.5px] text-muted">{p?.key ?? ps.purposeId}</div>
                      </div>
                      <Pill tone={ps.state === 'on' ? 'green' : 'red'}>{ps.state}</Pill>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] font-semibold text-head uppercase">Proof hash</div>
              <div className="rounded-sm border border-hair bg-soft p-2.5 font-mono text-[11px] break-all text-head">
                {selectedEvent.proofHash}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
