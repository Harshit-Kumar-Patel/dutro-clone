import { useEffect, useMemo, useState } from 'react';
import { Eye, History, Plus } from 'lucide-react';
import {
  Button,
  Drawer,
  EmptyRow,
  Field,
  FilterSelect,
  FormModal,
  IconButton,
  Input,
  KpiCards,
  PageBody,
  Pill,
  SearchInput,
  Segmented,
  Select,
  Table,
  Tabs,
  Textarea,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import { useApp } from '../../store/app';
import { emptyRopa } from '../../mock/ropa';
import { SEED_ROPA } from '../../mock/ropaSeed';
import {
  latestVersion,
  liveVersion,
  slugifyKey,
  useConsent,
  type ConsentType,
  type DataCategory,
  type Purpose,
  type PurposeSnapshot,
} from '../../store/consent';
import { toast } from '../../toast/toast';
import { HistoryDrawer, JourneyHeaderBar, runConsentMutation, VersionStatusPill } from './shared';

type LibraryTab = 'purposes' | 'elements' | 'recipients';

const CATEGORIES: DataCategory[] = [
  'Identification',
  'Contact',
  'Financial',
  'Health (Sensitive Personal Data)',
  'Employment',
  'Behavioural',
  'Technical Data',
];

const CONSENT_TYPES: ConsentType[] = ['Standard consent', 'Explicit consent', 'Parental consent'];

export function PurposeLibraryPage() {
  usePage('Purpose Library', 'Purposes, data elements and recipients');
  const purposes = useConsent((s) => s.purposes);
  const dataElements = useConsent((s) => s.dataElements);
  const recipients = useConsent((s) => s.recipients);
  const collectionPoints = useConsent((s) => s.collectionPoints);

  const [tab, setTab] = useState<LibraryTab>('purposes');
  const [q, setQ] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [elQ, setElQ] = useState('');
  const [recQ, setRecQ] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [amending, setAmending] = useState<Purpose | null>(null);
  const [historyOf, setHistoryOf] = useState<Purpose | null>(null);
  const [newElOpen, setNewElOpen] = useState(false);
  const [newRecOpen, setNewRecOpen] = useState(false);

  const primaryLabel =
    tab === 'purposes' ? 'New purpose' : tab === 'elements' ? 'New data element' : 'New recipient';
  const primaryActionId =
    tab === 'purposes'
      ? 'consent.purposes.purpose.create'
      : tab === 'elements'
        ? 'consent.purposes.element.create'
        : 'consent.purposes.recipient.create';

  const publishedCount = purposes.filter((p) => Boolean(liveVersion(p.versions))).length;
  const inReviewCount = purposes.filter((p) => p.versions.some((v) => v.status === 'In review')).length;
  const draftCount = purposes.filter((p) => p.versions.some((v) => v.status === 'Draft')).length;
  const ropaCount = purposes.filter((p) => p.source === 'ROPA').length;

  const filteredPurposes = purposes.filter((p) => {
    const needle = q.trim().toLowerCase();
    if (needle && !`${p.label} ${p.key}`.toLowerCase().includes(needle)) return false;
    if (sourceFilter && p.source !== sourceFilter) return false;
    if (statusFilter) {
      const live = liveVersion(p.versions);
      const latest = latestVersion(p.versions);
      const effectiveStatus = live && latest.status === 'Published' ? 'Published' : latest.status;
      if (effectiveStatus !== statusFilter && !p.versions.some((v) => v.status === statusFilter)) return false;
    }
    return true;
  });

  const filteredElements = dataElements.filter((d) =>
    `${d.name} ${d.category}`.toLowerCase().includes(elQ.trim().toLowerCase()),
  );

  const filteredRecipients = recipients.filter((r) =>
    `${r.name} ${r.country}`.toLowerCase().includes(recQ.trim().toLowerCase()),
  );

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Purpose Library</h2>
          <p className="text-xs text-muted">
            Every purpose the company asks consent for. Journeys pick from this library.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JourneyHeaderBar actionPrefix="consent.purposes" />
          <Button
            data-action={primaryActionId}
            onClick={() => {
              if (tab === 'purposes') setCreateOpen(true);
              else if (tab === 'elements') setNewElOpen(true);
              else setNewRecOpen(true);
            }}
          >
            <Plus size={13} /> {primaryLabel}
          </Button>
        </div>
      </div>

      <Tabs
        actionId="consent.purposes.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'purposes', label: `Purposes (${purposes.length})` },
          { key: 'elements', label: `Data elements (${dataElements.length})` },
          { key: 'recipients', label: `Recipients (${recipients.length})` },
        ]}
      />

      {tab === 'purposes' && (
        <div className="mt-4 space-y-4">
          <KpiCards
            items={[
              { label: 'Purposes', value: purposes.length, sub: 'In the library' },
              { label: 'Published', value: publishedCount, sub: 'Live versions', tone: 'ok' },
              { label: 'In review', value: inReviewCount, sub: 'Awaiting approval', tone: 'warn' },
              { label: 'Drafts', value: draftCount, sub: 'Including amendments' },
              { label: 'From ROPA', value: ropaCount, sub: 'Linked to an activity', tone: 'primary' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              data-action="consent.purposes.search"
              placeholder="Search purpose or key"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-64"
            />
            <FilterSelect
              data-action="consent.purposes.filterSource"
              label="All sources"
              options={['ROPA', 'Manual']}
              value={sourceFilter}
              onChange={setSourceFilter}
            />
            <FilterSelect
              data-action="consent.purposes.filterStatus"
              label="All statuses"
              options={['Published', 'Draft', 'In review', 'Approved']}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>

          <Table head={['Purpose', 'Source', 'Type', 'Used in', 'Status', '']}>
            {filteredPurposes.map((p) => {
              const live = liveVersion(p.versions);
              const latest = latestVersion(p.versions);
              const usedIn = collectionPoints.filter((c) => c.purposeIds.includes(p.id)).length;
              return (
                <tr key={p.id}>
                  <td>
                    <div className="font-medium text-head">{p.label}</div>
                    <div className="font-mono text-[11px] text-muted">{p.key}</div>
                  </td>
                  <td>
                    <Pill tone={p.source === 'ROPA' ? 'blue' : 'grey'}>{p.source}</Pill>
                  </td>
                  <td>{p.consentType}</td>
                  <td>{usedIn}</td>
                  <td>
                    {live ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ok">
                        <span className="h-2 w-2 rounded-full bg-ok" />
                        Published v{live.number}
                        {latest.number > live.number && (
                          <Pill tone="amber" className="ml-1">
                            v{latest.number} {latest.status}
                          </Pill>
                        )}
                      </span>
                    ) : (
                      <VersionStatusPill status={latest.status} />
                    )}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <IconButton
                        aria-label={`Version history for ${p.label}`}
                        data-action="consent.purposes.purpose.history"
                        onClick={() => setHistoryOf(p)}
                      >
                        <History size={14} />
                      </IconButton>
                      <Button
                        size="sm"
                        variant="outline"
                        data-action="consent.purposes.purpose.amend"
                        onClick={() => setAmending(p)}
                      >
                        Amend
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredPurposes.length === 0 && <EmptyRow cols={6}>No purposes match.</EmptyRow>}
          </Table>
        </div>
      )}

      {tab === 'elements' && (
        <div className="mt-4 space-y-3">
          <SearchInput
            data-action="consent.purposes.elements.search"
            placeholder="Search data element or category"
            value={elQ}
            onChange={(e) => setElQ(e.target.value)}
            className="w-72"
          />
          <Table head={['Name', 'Category', 'Source', 'Sensitive', 'Used by', '']}>
            {filteredElements.map((d) => {
              const usedBy = purposes.filter((p) => p.dataElementIds.includes(d.id)).length;
              return (
                <tr key={d.id}>
                  <td className="font-medium text-head">{d.name}</td>
                  <td>{d.category}</td>
                  <td>
                    <Pill tone={d.source === 'Global' ? 'grey' : 'blue'}>{d.source}</Pill>
                  </td>
                  <td>{d.sensitive ? 'Yes' : 'No'}</td>
                  <td>{usedBy}</td>
                  <td className="text-right">
                    <span
                      title="Global catalogue entries can't be changed"
                      className="inline-flex text-muted"
                    >
                      <Eye size={14} />
                    </span>
                  </td>
                </tr>
              );
            })}
            {filteredElements.length === 0 && <EmptyRow cols={6}>No data elements match.</EmptyRow>}
          </Table>
        </div>
      )}

      {tab === 'recipients' && (
        <div className="mt-4 space-y-3">
          <SearchInput
            data-action="consent.purposes.recipients.search"
            placeholder="Search recipient or country"
            value={recQ}
            onChange={(e) => setRecQ(e.target.value)}
            className="w-72"
          />
          <Table head={['Name', 'Country', 'Description', 'Used by']}>
            {filteredRecipients.map((r) => {
              const usedBy = purposes.filter((p) => p.recipientIds.includes(r.id)).length;
              return (
                <tr key={r.id}>
                  <td className="font-medium text-head">{r.name}</td>
                  <td>{r.country}</td>
                  <td className="text-muted">{r.description || '—'}</td>
                  <td>{usedBy}</td>
                </tr>
              );
            })}
            {filteredRecipients.length === 0 && (
              <EmptyRow cols={4}>
                No recipients yet. Add one only when personal data is disclosed to another organisation.
              </EmptyRow>
            )}
          </Table>
        </div>
      )}

      <CreatePurposeDrawer open={createOpen} onClose={() => setCreateOpen(false)} />

      {amending && (
        <AmendPurposeDrawer purpose={amending} onClose={() => setAmending(null)} />
      )}

      <HistoryDrawer
        open={Boolean(historyOf)}
        title={historyOf ? `${historyOf.label} history` : ''}
        versions={historyOf?.versions ?? []}
        onClose={() => setHistoryOf(null)}
      />

      <FormModal
        open={newElOpen}
        title="New data element"
        submitLabel="Add data element"
        actionId="consent.purposes.element.create"
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'category', label: 'Category', required: true, options: CATEGORIES },
          { key: 'description', label: 'Description', textarea: true },
          { key: 'sensitive', label: 'Sensitive personal data', options: ['No', 'Yes'] },
        ]}
        initial={{ category: CATEGORIES[0], sensitive: 'No' }}
        onClose={() => setNewElOpen(false)}
        onSubmit={(v) => {
          setNewElOpen(false);
          runConsentMutation(
            {
              actionId: 'consent.purposes.element.create',
              target: `consent-element:${v.name}`,
              title: `Create data element "${v.name}"`,
              fn: 'createDataElement',
              args: [
                {
                  name: v.name!.trim(),
                  category: v.category as DataCategory,
                  description: v.description?.trim() ?? '',
                  sensitive: v.sensitive === 'Yes',
                },
              ],
              verb: 'create data element',
            },
            () => toast.success('Data element added', v.name),
          );
        }}
      />

      <FormModal
        open={newRecOpen}
        title="New recipient"
        submitLabel="Add recipient"
        actionId="consent.purposes.recipient.create"
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'country', label: 'Country', required: true },
          { key: 'privacyUrl', label: 'Privacy notice URL', placeholder: 'https://' },
          { key: 'description', label: 'Description', textarea: true },
        ]}
        onClose={() => setNewRecOpen(false)}
        onSubmit={(v) => {
          setNewRecOpen(false);
          runConsentMutation(
            {
              actionId: 'consent.purposes.recipient.create',
              target: `consent-recipient:${v.name}`,
              title: `Create recipient "${v.name}"`,
              fn: 'createRecipient',
              args: [
                {
                  name: v.name!.trim(),
                  country: v.country!.trim(),
                  privacyUrl: v.privacyUrl?.trim() ?? '',
                  description: v.description?.trim() ?? '',
                },
              ],
              verb: 'create recipient',
            },
            () => toast.success('Recipient added', v.name),
          );
        }}
      />
    </PageBody>
  );
}

/* ---------------- Create Purpose Drawer (Manual + Use ROPA) ---------------- */

export function CreatePurposeDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dataElements = useConsent((s) => s.dataElements);
  const recipients = useConsent((s) => s.recipients);
  const processes = useApp((s) => s.processes);
  const ropas = useApp((s) => s.records.ropa);

  const [mode, setMode] = useState<'manual' | 'ropa'>('manual');
  const [label, setLabel] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [legalBasis, setLegalBasis] = useState('Consent');
  const [consentType, setConsentType] = useState<ConsentType>('Standard consent');
  const [procDays, setProcDays] = useState('');
  const [evDays, setEvDays] = useState('2555');
  const [sensitive, setSensitive] = useState(false);
  const [elIds, setElIds] = useState<string[]>([]);
  const [recIds, setRecIds] = useState<string[]>([]);
  const [whatReceives, setWhatReceives] = useState('');
  const [afterWithdraw, setAfterWithdraw] = useState('');

  // Inline sub-forms
  const [elSearch, setElSearch] = useState('');
  const [inlineElOpen, setInlineElOpen] = useState(false);
  const [inlineElName, setInlineElName] = useState('');
  const [inlineElCat, setInlineElCat] = useState<DataCategory>('Identification');
  const [inlineElDesc, setInlineElDesc] = useState('');
  const [inlineElSens, setInlineElSens] = useState(false);

  const [inlineRecOpen, setInlineRecOpen] = useState(false);
  const [inlineRecName, setInlineRecName] = useState('');
  const [inlineRecCountry, setInlineRecCountry] = useState('');
  const [inlineRecUrl, setInlineRecUrl] = useState('');
  const [inlineRecDesc, setInlineRecDesc] = useState('');

  // ROPA mode state
  const [ropaQ, setRopaQ] = useState('');
  const [pickedProcessId, setPickedProcessId] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode('manual');
    setLabel('');
    setKey('');
    setKeyTouched(false);
    setDescription('');
    setLegalBasis('Consent');
    setConsentType('Standard consent');
    setProcDays('');
    setEvDays('2555');
    setSensitive(false);
    setElIds([]);
    setRecIds([]);
    setWhatReceives('');
    setAfterWithdraw('');
    setElSearch('');
    setInlineElOpen(false);
    setInlineRecOpen(false);
    setRopaQ('');
    setPickedProcessId('');
  }, [open]);

  const ropaItems = useMemo(() => {
    return processes
      .filter((p) => `${p.name} ${p.owner}`.toLowerCase().includes(ropaQ.trim().toLowerCase()))
      .map((p) => {
        const ropa = ropas.find((r) => r.id === p.id) ?? SEED_ROPA.find((r) => r.id === p.id) ?? emptyRopa(p.id);
        return { process: p, ropa };
      });
  }, [processes, ropas, ropaQ]);

  const pickedRopa = ropaItems.find((x) => x.process.id === pickedProcessId);

  const visibleElements = dataElements.filter((d) =>
    `${d.name} ${d.category}`.toLowerCase().includes(elSearch.trim().toLowerCase()),
  );

  const handleSelectRopa = (pid: string) => {
    setPickedProcessId(pid);
    const found = ropaItems.find((x) => x.process.id === pid);
    if (!found) return;
    const lbl = found.process.name;
    setLabel(lbl);
    setKey(slugifyKey(lbl));
    setDescription(found.ropa.description || found.process.purpose || '');
    const matchedEls = dataElements
      .filter((d) => found.ropa.elements.some((el: string) => el.toLowerCase() === d.name.toLowerCase()))
      .map((d) => d.id);
    setElIds(matchedEls.length ? matchedEls : dataElements.slice(0, 2).map((d) => d.id));
  };

  const canCreate = Boolean(label.trim() && key.trim() && elIds.length > 0);

  const handleCreate = () => {
    if (!canCreate) return;
    const payload = {
      key: key.trim(),
      source: (mode === 'ropa' ? 'ROPA' : 'Manual') as 'Manual' | 'ROPA',
      ...(mode === 'ropa' && pickedRopa ? { ropaActivity: pickedRopa.process.name } : {}),
      label: label.trim(),
      description: description.trim(),
      legalBasis: legalBasis.trim() || 'Consent',
      consentType,
      ...(procDays ? { processingRetentionDays: Number(procDays) } : {}),
      evidenceRetentionDays: Number(evDays) || 2555,
      sensitive,
      dataElementIds: elIds,
      recipientIds: recIds,
      whatPersonReceives: whatReceives.trim(),
      afterWithdrawal: afterWithdraw.trim(),
    };
    onClose();
    runConsentMutation(
      {
        actionId: 'consent.purposes.purpose.create',
        target: `consent-purpose:${payload.key}`,
        title: `Create purpose "${payload.label}"`,
        fn: 'createPurpose',
        args: [payload],
        verb: 'create purpose',
      },
      () => toast.success('Purpose created as draft', payload.label),
    );
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Create consent purpose"
      width={560}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button data-action="consent.purposes.purpose.create" disabled={!canCreate} onClick={handleCreate}>
            Create purpose
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-xs">
        <Segmented
          actionId="consent.purposes.create.mode"
          value={mode}
          onChange={setMode}
          options={[
            { key: 'ropa', label: 'Use ROPA' },
            { key: 'manual', label: 'Enter manually' },
          ]}
        />

        {mode === 'ropa' && (
          <div className="space-y-3 rounded-sm border border-hair bg-soft/40 p-3">
            <div className="font-semibold text-head">1. Select a processing activity</div>
            <SearchInput
              data-action="consent.purposes.ropa.search"
              placeholder="Search ROPA activities..."
              value={ropaQ}
              onChange={(e) => setRopaQ(e.target.value)}
            />
            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {ropaItems.map(({ process: p, ropa }) => (
                <button
                  key={p.id}
                  type="button"
                  data-action="consent.purposes.ropa.select"
                  onClick={() => handleSelectRopa(p.id)}
                  className={`block w-full rounded-sm border p-2.5 text-left transition-colors ${
                    pickedProcessId === p.id ? 'border-primary bg-primary-soft/50' : 'border-hair bg-card hover:bg-soft'
                  }`}
                >
                  <div className="font-medium text-head">{p.name}</div>
                  <div className="text-[11px] text-muted">
                    {p.department} · {p.owner} · {ropa.elements.length} data items
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {mode === 'manual' && (
            <>
              <Field label="Public label *">
                <Input
                  value={label}
                  onChange={(e) => {
                    const next = e.target.value;
                    setLabel(next);
                    if (!keyTouched) setKey(slugifyKey(next));
                  }}
                />
              </Field>
              <Field label="Purpose key *" hint="Stable API identifier used by evaluate.">
                <Input
                  value={key}
                  onChange={(e) => {
                    setKeyTouched(true);
                    setKey(e.target.value);
                  }}
                />
              </Field>
              <Field label="Plain-language purpose">
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Legal basis">
                  <Input value={legalBasis} onChange={(e) => setLegalBasis(e.target.value)} />
                </Field>
                <Field label="Consent type">
                  <Select value={consentType} onChange={(e) => setConsentType(e.target.value as ConsentType)}>
                    {CONSENT_TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Processing retention, days">
                  <Input type="number" value={procDays} onChange={(e) => setProcDays(e.target.value)} />
                </Field>
                <Field label="Evidence retention, days">
                  <Input type="number" value={evDays} onChange={(e) => setEvDays(e.target.value)} />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-xs text-head">
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(e) => setSensitive(e.target.checked)}
                  className="accent-primary"
                />
                Sensitive personal data
              </label>
            </>
          )}

          {mode === 'ropa' && (
            <>
              <div className="font-semibold text-head">3. Add only consent-specific wording</div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Public label *">
                  <Input value={label} onChange={(e) => setLabel(e.target.value)} />
                </Field>
                <Field label="Purpose key *">
                  <Input value={key} onChange={(e) => setKey(e.target.value)} />
                </Field>
              </div>
              <Field label="Consent type">
                <Select value={consentType} onChange={(e) => setConsentType(e.target.value as ConsentType)}>
                  {CONSENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </Field>
            </>
          )}
        </div>

        {/* Select personal data */}
        <div className="space-y-2 rounded-sm border border-hair p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-head">
              {mode === 'ropa' ? '2. Select the personal data covered' : 'Select personal data'} ({elIds.length})
            </span>
            {mode === 'ropa' ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  data-action="consent.purposes.elements.selectVisible"
                  onClick={() => setElIds(Array.from(new Set([...elIds, ...visibleElements.map((x) => x.id)])))}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Select visible
                </button>
                <button
                  type="button"
                  data-action="consent.purposes.elements.clear"
                  onClick={() => setElIds([])}
                  className="text-[11px] font-medium text-muted hover:underline"
                >
                  Clear
                </button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="outline"
                data-action="consent.purposes.element.create"
                onClick={() => setInlineElOpen(!inlineElOpen)}
              >
                <Plus size={12} /> New data element
              </Button>
            )}
          </div>

          {inlineElOpen && (
            <div className="space-y-2 rounded-sm border border-primary/30 bg-primary-soft/30 p-2.5">
              <Input placeholder="Name" value={inlineElName} onChange={(e) => setInlineElName(e.target.value)} />
              <Select value={inlineElCat} onChange={(e) => setInlineElCat(e.target.value as DataCategory)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
              <Input placeholder="Description" value={inlineElDesc} onChange={(e) => setInlineElDesc(e.target.value)} />
              <label className="flex items-center gap-2 text-[11px] text-head">
                <input
                  type="checkbox"
                  checked={inlineElSens}
                  onChange={(e) => setInlineElSens(e.target.checked)}
                  className="accent-primary"
                />
                Sensitive
              </label>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setInlineElOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  data-action="consent.purposes.element.create"
                  disabled={!inlineElName.trim()}
                  onClick={() => {
                    const created = useConsent.getState().createDataElement({
                      name: inlineElName.trim(),
                      category: inlineElCat,
                      description: inlineElDesc.trim(),
                      sensitive: inlineElSens,
                    });
                    setElIds([...elIds, created.id]);
                    setInlineElName('');
                    setInlineElDesc('');
                    setInlineElSens(false);
                    setInlineElOpen(false);
                  }}
                >
                  Add and select
                </Button>
              </div>
            </div>
          )}

          <SearchInput
            data-action="consent.purposes.create.searchElements"
            placeholder="Filter personal data..."
            value={elSearch}
            onChange={(e) => setElSearch(e.target.value)}
          />
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {visibleElements.map((d) => {
              const checked = elIds.includes(d.id);
              return (
                <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-soft">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setElIds(checked ? elIds.filter((x) => x !== d.id) : [...elIds, d.id])}
                    className="accent-primary"
                  />
                  <span className="text-head">{d.name}</span>
                  <span className="ml-auto text-[10.5px] text-muted">{d.category}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Select recipients */}
        {mode === 'manual' && (
          <div className="space-y-2 rounded-sm border border-hair p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-head">Select recipients</div>
                <div className="text-[11px] text-muted">No recipients are required by default.</div>
              </div>
              <Button
                size="sm"
                variant="outline"
                data-action="consent.purposes.recipient.create"
                onClick={() => setInlineRecOpen(!inlineRecOpen)}
              >
                <Plus size={12} /> New recipient
              </Button>
            </div>

            {inlineRecOpen && (
              <div className="space-y-2 rounded-sm border border-primary/30 bg-primary-soft/30 p-2.5">
                <Input placeholder="Name" value={inlineRecName} onChange={(e) => setInlineRecName(e.target.value)} />
                <Input placeholder="Country" value={inlineRecCountry} onChange={(e) => setInlineRecCountry(e.target.value)} />
                <Input placeholder="Privacy notice URL" value={inlineRecUrl} onChange={(e) => setInlineRecUrl(e.target.value)} />
                <Input placeholder="Description" value={inlineRecDesc} onChange={(e) => setInlineRecDesc(e.target.value)} />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setInlineRecOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    data-action="consent.purposes.recipient.create"
                    disabled={!inlineRecName.trim() || !inlineRecCountry.trim()}
                    onClick={() => {
                      const created = useConsent.getState().createRecipient({
                        name: inlineRecName.trim(),
                        country: inlineRecCountry.trim(),
                        privacyUrl: inlineRecUrl.trim(),
                        description: inlineRecDesc.trim(),
                      });
                      setRecIds([...recIds, created.id]);
                      setInlineRecName('');
                      setInlineRecCountry('');
                      setInlineRecUrl('');
                      setInlineRecDesc('');
                      setInlineRecOpen(false);
                    }}
                  >
                    Add and select
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-1">
              {recipients.map((r) => {
                const checked = recIds.includes(r.id);
                return (
                  <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-soft">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setRecIds(checked ? recIds.filter((x) => x !== r.id) : [...recIds, r.id])}
                      className="accent-primary"
                    />
                    <span className="text-head">{r.name}</span>
                    <span className="ml-auto text-[11px] text-muted">{r.country}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <Field label="What the person receives">
          <Textarea value={whatReceives} onChange={(e) => setWhatReceives(e.target.value)} />
        </Field>
        <Field label="What happens after withdrawal">
          <Textarea value={afterWithdraw} onChange={(e) => setAfterWithdraw(e.target.value)} />
        </Field>
      </div>
    </Drawer>
  );
}

/* ---------------- Amend Purpose Drawer ---------------- */

function AmendPurposeDrawer({ purpose, onClose }: { purpose: Purpose; onClose: () => void }) {
  const dataElements = useConsent((s) => s.dataElements);
  const recipients = useConsent((s) => s.recipients);
  const latest = latestVersion(purpose.versions);
  const live = liveVersion(purpose.versions) ?? latest;

  const [draft, setDraft] = useState<PurposeSnapshot>(() => ({ ...latest.snapshot }));
  const [changeNote, setChangeNote] = useState('');

  const isDirty = JSON.stringify(draft) !== JSON.stringify(latest.snapshot);
  const canSubmit = isDirty && changeNote.trim().length > 0;

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Amend ${purpose.label}`}
      width={520}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-action="consent.purposes.purpose.amend"
            disabled={!canSubmit}
            onClick={() => {
              onClose();
              runConsentMutation(
                {
                  actionId: 'consent.purposes.purpose.amend',
                  target: `consent-purpose-amend:${purpose.id}`,
                  title: `Amend purpose "${purpose.label}" (v${latest.number + 1})`,
                  fn: 'amendPurpose',
                  args: [purpose.id, draft, changeNote.trim()],
                  changes: [{ label: 'What changed', to: changeNote.trim() }],
                  verb: 'amend purpose',
                },
                () => toast.success('Amendment created', `${purpose.label} v${latest.number + 1}`),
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
          Create version {latest.number + 1}. Version {live.number} remains live until this amendment is approved and published.
        </p>
        <Field label="Public label">
          <Input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
        </Field>
        <Field label="Plain-language purpose">
          <Textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Legal basis">
            <Input value={draft.legalBasis} onChange={(e) => setDraft({ ...draft, legalBasis: e.target.value })} />
          </Field>
          <Field label="Consent type">
            <Select
              value={draft.consentType}
              onChange={(e) => setDraft({ ...draft, consentType: e.target.value as ConsentType })}
            >
              {CONSENT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Processing retention, days">
            <Input
              type="number"
              value={draft.processingRetentionDays ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, processingRetentionDays: e.target.value ? Number(e.target.value) : undefined })
              }
            />
          </Field>
          <Field label="Evidence retention, days">
            <Input
              type="number"
              value={draft.evidenceRetentionDays}
              onChange={(e) => setDraft({ ...draft, evidenceRetentionDays: Number(e.target.value) || 2555 })}
            />
          </Field>
        </div>
        <Field label="Personal data covered">
          <div className="max-h-32 space-y-1 overflow-y-auto rounded-sm border border-hair p-2">
            {dataElements.map((d) => {
              const checked = draft.dataElementIds.includes(d.id);
              return (
                <label key={d.id} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        dataElementIds: checked
                          ? draft.dataElementIds.filter((x) => x !== d.id)
                          : [...draft.dataElementIds, d.id],
                      })
                    }
                    className="accent-primary"
                  />
                  <span>{d.name}</span>
                </label>
              );
            })}
          </div>
        </Field>
        <Field label="Recipients">
          <div className="space-y-1 rounded-sm border border-hair p-2">
            {recipients.map((r) => {
              const checked = draft.recipientIds.includes(r.id);
              return (
                <label key={r.id} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        recipientIds: checked
                          ? draft.recipientIds.filter((x) => x !== r.id)
                          : [...draft.recipientIds, r.id],
                      })
                    }
                    className="accent-primary"
                  />
                  <span>{r.name}</span>
                </label>
              );
            })}
          </div>
        </Field>
        <Field label="What the person receives">
          <Textarea
            value={draft.whatPersonReceives}
            onChange={(e) => setDraft({ ...draft, whatPersonReceives: e.target.value })}
          />
        </Field>
        <Field label="What happens after withdrawal">
          <Textarea
            value={draft.afterWithdrawal}
            onChange={(e) => setDraft({ ...draft, afterWithdrawal: e.target.value })}
          />
        </Field>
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
