import { useEffect, useState } from 'react';
import { History, Plus } from 'lucide-react';
import {
  Button,
  Card,
  Drawer,
  EmptyRow,
  Field,
  FilterSelect,
  IconButton,
  Input,
  KpiCards,
  PageBody,
  Pill,
  SearchInput,
  Segmented,
  Select,
  Table,
  Textarea,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import {
  latestVersion,
  liveVersion,
  slugifyKey,
  useConsent,
  type ChannelType,
  type CollectionPoint,
  type CollectionPointSnapshot,
  type IntegrationMethod,
} from '../../store/consent';
import { toast } from '../../toast/toast';
import { HistoryDrawer, JourneyHeaderBar, runConsentMutation, VersionStatusPill } from './shared';

const CHANNELS: ChannelType[] = ['WEB', 'MOBILE', 'API', 'IFRAME', 'EMAIL', 'SMS'];
const METHODS: IntegrationMethod[] = ['Inline or modal SDK', 'Customer-owned iframe', 'Headless REST API'];

export function CollectionPointsPage() {
  usePage('Collection Point Library', 'Platforms and collection points');
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const platforms = useConsent((s) => s.platforms);
  const notices = useConsent((s) => s.notices);

  const [viewMode, setViewMode] = useState<'platform' | 'all'>('platform');
  const [q, setQ] = useState('');
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');

  const [createPresetPlatform, setCreatePresetPlatform] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [amending, setAmending] = useState<CollectionPoint | null>(null);
  const [historyOf, setHistoryOf] = useState<CollectionPoint | null>(null);

  const publishedCount = collectionPoints.filter((c) => Boolean(liveVersion(c.versions))).length;
  const draftCount = collectionPoints.filter((c) => c.versions.some((v) => v.status === 'Draft')).length;
  const inReviewCount = collectionPoints.filter((c) => c.versions.some((v) => v.status === 'In review')).length;

  const platformName = (id: string) => platforms.find((p) => p.id === id)?.name ?? '—';
  const noticeLabel = (id: string) => notices.find((n) => n.id === id)?.internalName ?? '—';

  const filtered = collectionPoints.filter((c) => {
    const needle = q.trim().toLowerCase();
    if (needle && !`${c.name} ${c.key} ${platformName(c.platformId)}`.toLowerCase().includes(needle)) return false;
    if (channel && c.channel !== channel) return false;
    if (status) {
      const latest = latestVersion(c.versions);
      if (latest.status !== status && !c.versions.some((v) => v.status === status)) return false;
    }
    return true;
  });

  const renderTable = (rows: CollectionPoint[]) => (
    <Table head={['Collection point', 'Where', 'Method', 'Notice', 'Status', '']}>
      {rows.map((c) => {
        const live = liveVersion(c.versions);
        const latest = latestVersion(c.versions);
        return (
          <tr key={c.id}>
            <td>
              <div className="font-medium text-head">{c.name}</div>
              <div className="font-mono text-[11px] text-muted">{c.key}</div>
            </td>
            <td>{platformName(c.platformId)}</td>
            <td>{c.method}</td>
            <td>
              <button
                type="button"
                data-action="consent.collectionPoints.noticeLink"
                onClick={() => {}}
                className="text-primary hover:underline"
              >
                {noticeLabel(c.noticeId)}
              </button>
            </td>
            <td>
              {live ? <VersionStatusPill status="Published" /> : <VersionStatusPill status={latest.status} />}
            </td>
            <td className="text-right">
              <div className="inline-flex items-center gap-1">
                <IconButton
                  aria-label={`Version history for ${c.name}`}
                  data-action="consent.collectionPoints.item.history"
                  onClick={() => setHistoryOf(c)}
                >
                  <History size={14} />
                </IconButton>
                <Button
                  size="sm"
                  variant="outline"
                  data-action="consent.collectionPoints.item.amend"
                  onClick={() => setAmending(c)}
                >
                  Amend
                </Button>
              </div>
            </td>
          </tr>
        );
      })}
      {rows.length === 0 && <EmptyRow cols={6}>No collection points match.</EmptyRow>}
    </Table>
  );

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Collection Point Library</h2>
          <p className="text-xs text-muted">
            Each platform holds the collection points on it. Consent journeys pick collection points from here.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JourneyHeaderBar actionPrefix="consent.collectionPoints" />
          <Button
            data-action="consent.collectionPoints.item.create"
            onClick={() => {
              setCreatePresetPlatform(null);
              setCreateOpen(true);
            }}
          >
            <Plus size={13} /> New collection point
          </Button>
        </div>
      </div>

      <KpiCards
        items={[
          { label: 'Collection points', value: collectionPoints.length, sub: 'In the library' },
          { label: 'Platforms', value: platforms.length, sub: 'Websites, apps and senders' },
          { label: 'Published', value: publishedCount, sub: 'Live versions', tone: 'ok' },
          { label: 'Drafts', value: draftCount, sub: 'Not yet submitted' },
          { label: 'In review', value: inReviewCount, sub: 'Awaiting approval', tone: 'warn' },
        ]}
      />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmented
          actionId="consent.collectionPoints.viewMode"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { key: 'platform', label: 'By platform' },
            { key: 'all', label: 'All collection points' },
          ]}
        />
        <SearchInput
          data-action="consent.collectionPoints.search"
          placeholder="Search name, key or platform"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-64"
        />
        <FilterSelect
          data-action="consent.collectionPoints.filterChannel"
          label="All channels"
          options={CHANNELS}
          value={channel}
          onChange={setChannel}
        />
        <FilterSelect
          data-action="consent.collectionPoints.filterStatus"
          label="All statuses"
          options={['Published', 'Draft', 'In review', 'Approved']}
          value={status}
          onChange={setStatus}
        />
      </div>

      <div className="mt-4 space-y-5">
        {viewMode === 'platform'
          ? platforms.map((plat) => {
              const rows = filtered.filter((c) => c.platformId === plat.id);
              return (
                <div key={plat.id} className="space-y-2">
                  <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-head">{plat.name}</span>
                        <Pill tone="grey">{rows.length} collection points</Pill>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {plat.type} · {plat.url}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      data-action="consent.collectionPoints.item.create"
                      onClick={() => {
                        setCreatePresetPlatform(plat.id);
                        setCreateOpen(true);
                      }}
                    >
                      <Plus size={12} /> Add collection point
                    </Button>
                  </Card>
                  {renderTable(rows)}
                </div>
              );
            })
          : renderTable(filtered)}
      </div>

      <CreateCollectionPointDrawer
        open={createOpen}
        presetPlatformId={createPresetPlatform ?? undefined}
        onClose={() => setCreateOpen(false)}
      />

      {amending && (
        <AmendCollectionPointDrawer cp={amending} onClose={() => setAmending(null)} />
      )}

      <HistoryDrawer
        open={Boolean(historyOf)}
        title={historyOf ? `${historyOf.name} history` : ''}
        versions={historyOf?.versions ?? []}
        onClose={() => setHistoryOf(null)}
      />
    </PageBody>
  );
}

/* ---------------- Create Collection Point Drawer ---------------- */

export function CreateCollectionPointDrawer({
  open,
  presetPlatformId,
  presetJourneyId,
  onClose,
}: {
  open: boolean;
  presetPlatformId?: string;
  presetJourneyId?: string;
  onClose: () => void;
}) {
  const platforms = useConsent((s) => s.platforms);
  const journeys = useConsent((s) => s.journeys);
  const notices = useConsent((s) => s.notices);
  const purposes = useConsent((s) => s.purposes);
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);

  const publishedPurposes = purposes.filter((p) => Boolean(liveVersion(p.versions)));

  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [platformId, setPlatformId] = useState('');
  const [journeyId, setJourneyId] = useState('');
  const [noticeId, setNoticeId] = useState('');
  const [channel, setChannel] = useState<ChannelType>('WEB');
  const [method, setMethod] = useState<IntegrationMethod>('Inline or modal SDK');
  const [validityDays, setValidityDays] = useState('365');
  const [allowedOrigins, setAllowedOrigins] = useState('https://www.testcorp.example');
  const [purposeIds, setPurposeIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setName('');
    setKey('');
    setKeyTouched(false);
    setPlatformId(presetPlatformId ?? platforms[0]?.id ?? '');
    setJourneyId(presetJourneyId ?? selectedJourneyId ?? journeys[0]?.id ?? '');
    setNoticeId(notices[0]?.id ?? '');
    setChannel('WEB');
    setMethod('Inline or modal SDK');
    setValidityDays('365');
    setAllowedOrigins('https://www.testcorp.example');
    setPurposeIds(publishedPurposes.map((p) => p.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetPlatformId, presetJourneyId]);

  const canCreate = Boolean(name.trim() && key.trim() && platformId && journeyId);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="New collection point"
      width={520}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-action="consent.collectionPoints.item.create"
            disabled={!canCreate}
            onClick={() => {
              const payload = {
                key: key.trim(),
                name: name.trim(),
                platformId,
                journeyId,
                noticeId,
                channel,
                method,
                validityDays: Number(validityDays) || 365,
                allowedOrigins: allowedOrigins.trim(),
                purposeIds,
              };
              onClose();
              runConsentMutation(
                {
                  actionId: 'consent.collectionPoints.item.create',
                  target: `consent-cp:${payload.key}`,
                  title: `Create collection point "${payload.name}"`,
                  fn: 'createCollectionPoint',
                  args: [payload],
                  verb: 'create collection point',
                },
                () => toast.success('Collection point created as draft', payload.name),
              );
            }}
          >
            Create collection point
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <p className="text-muted">
          A collection point is the exact channel where the notice is shown and a decision is captured.
        </p>
        <Field label="Name *">
          <Input
            value={name}
            onChange={(e) => {
              const next = e.target.value;
              setName(next);
              if (!keyTouched) setKey(slugifyKey(next));
            }}
          />
        </Field>
        <Field label="Stable key *" hint="Internal identifier. The public integration key also stays unchanged.">
          <Input
            value={key}
            onChange={(e) => {
              setKeyTouched(true);
              setKey(e.target.value);
            }}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Platform">
            <Select value={platformId} onChange={(e) => setPlatformId(e.target.value)}>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Journey">
            <Select value={journeyId} onChange={(e) => setJourneyId(e.target.value)}>
              {journeys.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Notice" hint="Notice and purposes must be published before go-live">
          <Select value={noticeId} onChange={(e) => setNoticeId(e.target.value)}>
            {notices.map((n) => (
              <option key={n.id} value={n.id}>
                {n.internalName}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Channel">
            <Select value={channel} onChange={(e) => setChannel(e.target.value as ChannelType)}>
              {CHANNELS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Integration">
            <Select value={method} onChange={(e) => setMethod(e.target.value as IntegrationMethod)}>
              {METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Consent validity, days" hint="After this period, the choice must be renewed.">
          <Input type="number" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
        </Field>
        <Field label="Allowed origins" hint="One HTTPS origin per line. Others are rejected.">
          <Textarea value={allowedOrigins} onChange={(e) => setAllowedOrigins(e.target.value)} />
        </Field>
        <div className="space-y-2 rounded-sm border border-hair p-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-head">Purposes collected here</span>
            <span className="text-[11px] text-muted">{purposeIds.length} selected</span>
          </div>
          {publishedPurposes.map((p) => {
            const checked = purposeIds.includes(p.id);
            return (
              <label key={p.id} className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setPurposeIds(checked ? purposeIds.filter((x) => x !== p.id) : [...purposeIds, p.id])
                  }
                  className="accent-primary"
                />
                <span className="text-head">{p.label}</span>
                <Pill tone="green" className="ml-auto">
                  PUBLISHED
                </Pill>
              </label>
            );
          })}
        </div>
      </div>
    </Drawer>
  );
}

/* ---------------- Amend Collection Point Drawer ---------------- */

export function AmendCollectionPointDrawer({ cp, onClose }: { cp: CollectionPoint; onClose: () => void }) {
  const platforms = useConsent((s) => s.platforms);
  const journeys = useConsent((s) => s.journeys);
  const notices = useConsent((s) => s.notices);
  const purposes = useConsent((s) => s.purposes);
  const publishedPurposes = purposes.filter((p) => Boolean(liveVersion(p.versions)));

  const latest = latestVersion(cp.versions);
  const [draft, setDraft] = useState<CollectionPointSnapshot>(() => ({ ...latest.snapshot }));
  const [changeNote, setChangeNote] = useState('');

  const canSubmit = changeNote.trim().length > 0;

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Amend ${cp.name}`}
      width={520}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-action="consent.collectionPoints.item.amend"
            disabled={!canSubmit}
            onClick={() => {
              onClose();
              runConsentMutation(
                {
                  actionId: 'consent.collectionPoints.item.amend',
                  target: `consent-cp-amend:${cp.id}`,
                  title: `Amend collection point "${cp.name}" (v${latest.number + 1})`,
                  fn: 'amendCollectionPoint',
                  args: [cp.id, draft, changeNote.trim()],
                  changes: [{ label: 'What changed', to: changeNote.trim() }],
                  verb: 'amend collection point',
                },
                () => toast.success('Amendment created', `${cp.name} v${latest.number + 1}`),
              );
            }}
          >
            Create amendment
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <p className="rounded-sm border border-hair bg-soft/60 px-3 py-2 text-[11px] text-head">
          A material change makes affected integrations request consent again after the new version is published.
        </p>
        <Field label="Name">
          <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field label="Stable key">
          <Input value={cp.key} disabled className="bg-soft text-muted" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Platform">
            <Select value={draft.platformId} onChange={(e) => setDraft({ ...draft, platformId: e.target.value })}>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Journey">
            <Select value={draft.journeyId} onChange={(e) => setDraft({ ...draft, journeyId: e.target.value })}>
              {journeys.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Notice">
          <Select value={draft.noticeId} onChange={(e) => setDraft({ ...draft, noticeId: e.target.value })}>
            {notices.map((n) => (
              <option key={n.id} value={n.id}>
                {n.internalName}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Channel">
            <Select value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value as ChannelType })}>
              {CHANNELS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Integration">
            <Select value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value as IntegrationMethod })}>
              {METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Consent validity, days">
          <Input
            type="number"
            value={draft.validityDays}
            onChange={(e) => setDraft({ ...draft, validityDays: Number(e.target.value) || 365 })}
          />
        </Field>
        <Field label="Allowed origins">
          <Textarea value={draft.allowedOrigins} onChange={(e) => setDraft({ ...draft, allowedOrigins: e.target.value })} />
        </Field>
        <div className="space-y-2 rounded-sm border border-hair p-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-head">Purposes collected here</span>
            <span className="text-[11px] text-muted">{draft.purposeIds.length} selected</span>
          </div>
          {publishedPurposes.map((p) => {
            const checked = draft.purposeIds.includes(p.id);
            return (
              <label key={p.id} className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setDraft({
                      ...draft,
                      purposeIds: checked
                        ? draft.purposeIds.filter((x) => x !== p.id)
                        : [...draft.purposeIds, p.id],
                    })
                  }
                  className="accent-primary"
                />
                <span className="text-head">{p.label}</span>
                <Pill tone="green" className="ml-auto">
                  PUBLISHED
                </Pill>
              </label>
            );
          })}
        </div>
        <Field label="What changed *">
          <Textarea
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="Describe what changed in this amendment"
          />
        </Field>
      </div>
    </Drawer>
  );
}
