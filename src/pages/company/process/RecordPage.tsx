/** Discovery › Business Process › Record: eight sub-tabs, each with an Edit drawer and a "Next" button. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Download, Info, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, Card, Drawer, EmptyRow, Field, IconButton, Input, PageBody, Pill, SearchInput, Select, Table, Textarea } from '../../../components/ui';
import { useApp } from '../../../store/app';
import { usePage } from '../../../store/ui';
import { toast } from '../../../toast/toast';
import { withApproval } from '../../../approvals/run';
import { applyAction, type ApplyAction, type Change } from '../../../approvals/store';
import { PendingBadge } from '../../../approvals/PendingBadge';
import { approvalMode } from '../../../auth/permissions';
import { useAuth } from '../../../auth/useAuth';
import { currentDepartments, deptById } from '../../../mock/companies';
import { exportCsv, exportPdf } from '../../../lib/files';
import { uid } from '../../../lib/util';
import type { BusinessProcess } from '../../../mock/records';
import {
  ACCESS_GOVERNANCE, AUTOMATION, COUNTRIES, DATA_CATEGORIES, ELEMENTS, ENCRYPTION, ENTITY_ROLES, FREQUENCIES, LAWS, LEGAL_BASES, MODES, PERIOD_UNITS, POLICIES, PROTOCOLS,
  ROLE_JUSTIFICATIONS, SAFEGUARDS, SOURCES, STORAGE_MECHANISMS, SUBJECT_CATEGORIES, SUBJECT_COUNTS, TRAINING, TRANSFER_MECHANISMS, VENDOR_ROLES, YNU,
  categoryOf, deriveInventory, ropaProgress, type InventoryEntry, type RopaRecord, type StorageRow, type VendorTransferRow,
} from '../../../mock/ropa';
import { ChipList, ChipsPick, Choice, Row, ropaAction, useProcessCtx } from './shared';

type SubTab = 'details' | 'parties' | 'subjects' | 'retention' | 'inter' | 'vendor' | 'security' | 'inventory';
const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: 'details', label: 'Details' },
  { key: 'parties', label: 'Controllers & Processors' },
  { key: 'subjects', label: 'Data Subjects and Personal Data Elements' },
  { key: 'retention', label: 'Data Retention & Deletion' },
  { key: 'inter', label: 'Inter-Department Transfer' },
  { key: 'vendor', label: 'Third-Party / Vendor Transfer' },
  { key: 'security', label: 'Data Security Measures' },
  { key: 'inventory', label: 'Personal Data Inventory' },
];
const STATUSES: BusinessProcess['status'][] = ['Draft', 'Active', 'Under Review', 'Archived', 'Rejected'];
const ELEMENT_NAMES = ELEMENTS.map(([e]) => e);

const show = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''));

/**
 * Saves part of the record. A record that was never approved is the submitter's draft and saves directly;
 * an approved record goes through "Edit a ROPA record".
 */
function saveSection(process: BusinessProcess, ropa: RopaRecord, section: string, patch: Partial<RopaRecord>, procPatch?: Partial<BusinessProcess>): boolean {
  const labels: Record<string, string> = { name: 'Name', owner: 'Owner' };
  const changes: Change[] = [
    ...Object.entries(procPatch ?? {})
      .filter(([k, v]) => show(process[k as keyof BusinessProcess]) !== show(v))
      .map(([k, v]) => ({ label: labels[k] ?? k, from: show(process[k as keyof BusinessProcess]) || '—', to: show(v) || '—' })),
    ...Object.entries(patch)
      .filter(([k, v]) => k !== 'inventory' && show(ropa[k as keyof RopaRecord]) !== show(v))
      .map(([k, v]) => ({ label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), from: show(ropa[k as keyof RopaRecord]).slice(0, 160) || '—', to: show(v).slice(0, 160) || '—' })),
  ];
  if (!changes.length && !('inventory' in patch)) {
    toast.info('No changes to save');
    return true;
  }
  const merged = { ...ropa, ...patch };
  const full: Partial<RopaRecord> = 'inventory' in patch ? patch : { ...patch, inventory: deriveInventory(merged) };
  const actions: ApplyAction[] = [ropaAction(ropa.id, full), ...(procPatch ? [{ kind: 'process.update' as const, id: process.id, patch: procPatch }] : [])];
  const action: ApplyAction = actions.length === 1 ? actions[0]! : { kind: 'batch', actions };
  if (!process.approvedOnce) {
    applyAction(action);
    toast.success(`${section} saved`, 'The record stays a Draft until it is submitted and approved.');
    return true;
  }
  return withApproval(
    { actionId: 'dept.bp.record.edit', taskId: 'edit-a-ropa-record', target: `ropa:${process.id}:${section}`, title: `Edit ${section} · ${process.name}`, changes: changes.length ? changes : [{ label: section, to: 'Updated' }], action },
    () => {
      applyAction(action);
      toast.success(`${section} saved`);
    },
    'edit business process',
  );
}

/* ---------------- Section shell ---------------- */
function Section({ title, onEdit, next, onNext, children, extra }: { title: string; onEdit?: () => void; next?: string; onNext?: () => void; children: ReactNode; extra?: ReactNode }) {
  return (
    <Card className="mt-4">
      <div className="flex items-center justify-between border-b border-hair px-5 py-3">
        <h3 className="text-sm font-semibold text-head">{title}</h3>
        <div className="flex items-center gap-2">
          {extra}
          {onEdit && (
            <Button size="sm" variant="outline" data-action="dept.bp.record.openEdit" onClick={onEdit}>
              <Pencil size={12} /> Edit
            </Button>
          )}
        </div>
      </div>
      {children}
      {next && (
        <div className="flex justify-end border-t border-hair px-5 py-3">
          <Button size="sm" data-action="dept.bp.record.nextSection" onClick={onNext}>
            Next: {next} <ArrowRight size={12} />
          </Button>
        </div>
      )}
    </Card>
  );
}

function EditDrawer({ open, title, onClose, onSave, children }: { open: boolean; title: string; onClose: () => void; onSave: () => void; children: ReactNode }) {
  return (
    <Drawer
      open={open}
      title={title}
      width={560}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button data-action="dept.bp.record.edit" onClick={onSave}>Save Changes</Button>
        </>
      }
    >
      <div className="space-y-4">{children}</div>
    </Drawer>
  );
}

/* ---------------- Page ---------------- */
export function ProcessRecordPage() {
  const { companyId, deptId, process, dept, ropa } = useProcessCtx();
  const role = useAuth((s) => s.role);
  const [tab, setTab] = useState<SubTab>('details');
  const [editing, setEditing] = useState<SubTab | null>(null);
  usePage(process?.name ?? 'Business process', `Discovery · ${dept?.name ?? ''} · Business process`);
  if (!process || !dept) return <PageBody>Business process not found.</PageBody>;
  const pct = ropaProgress(process, ropa);
  const idx = SUB_TABS.findIndex((t) => t.key === tab);
  const nextTab = SUB_TABS[idx + 1];
  const goNext = () => nextTab && setTab(nextTab.key);
  const props = { process, ropa, editing, setEditing, next: nextTab?.label, onNext: goNext };
  const createTask = 'create-a-ropa-record-business-process';

  const setStatus = (status: BusinessProcess['status']) => {
    if (status === process.status) return;
    if (status === 'Active' && !process.approvedOnce) return submit();
    withApproval(
      { actionId: 'dept.bp.record.edit', taskId: 'edit-a-ropa-record', target: `process:${process.id}`, title: `Change status of ${process.name} to ${status}`, changes: [{ label: 'Status', from: process.status, to: status }], action: { kind: 'process.update', id: process.id, patch: { status } } },
      () => {
        useApp.getState().updateProcess(process.id, { status });
        toast.success('Status changed', `${process.name} is now ${status}.`);
      },
      'change business process status',
    );
  };
  const submit = () =>
    withApproval(
      {
        actionId: 'dept.bp.record.create',
        taskId: createTask,
        target: `process:${process.id}`,
        title: `New business process ${process.name} (${dept.name})`,
        changes: [
          { label: 'Name', to: process.name },
          { label: 'Owner', to: process.owner },
          { label: 'Purpose', to: ropa.purpose || '—' },
          { label: 'Completion', to: `${pct}%` },
        ],
        action: { kind: 'process.update', id: process.id, patch: { status: 'Active', approvedOnce: true } },
        revert: { kind: 'process.update', id: process.id, patch: { status: 'Draft' } },
      },
      () => {
        useApp.getState().updateProcess(process.id, { status: 'Active', approvedOnce: true });
        toast.success('Business process activated', 'No approval needed for your role.');
      },
      'submit business process',
      () => useApp.getState().updateProcess(process.id, { status: 'Under Review' }),
    );
  const mode = approvalMode(role, createTask);

  return (
    <PageBody>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link data-action="dept.bp.record.backToRecords" to={`/c/${companyId}/discovery/${deptId}?tab=processes`} className="inline-flex items-center gap-1 text-xs text-primary">
            <ArrowLeft size={13} /> Back to records
          </Link>
          <h2 className="text-lg font-bold text-head">{process.name === 'Untitled business process' ? 'No Record Name' : process.name}</h2>
          <PendingBadge target={`process:${process.id}`} />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            data-action="dept.bp.record.exportRopa"
            onClick={() =>
              withApproval(
                { actionId: 'dept.bp.record.exportRopa', kind: 'export', target: `ropa-pdf:${process.id}`, title: `Download ROPA PDF for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                () => downloadRopaPdf(process, ropa),
                'download ROPA PDF',
              )
            }
          >
            <Download size={13} /> Download PDF (ROPA)
          </Button>
          {!process.approvedOnce && (
            <Button data-action="dept.bp.record.create" onClick={submit} disabled={process.status === 'Under Review'}>
              {mode === 'submit' ? 'Submit for review' : 'Approve and activate'}
            </Button>
          )}
          <Select aria-label="Status" value={process.status} onChange={(e) => setStatus(e.target.value as BusinessProcess['status'])} className="w-36">
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
          <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-semibold text-head">{pct}% completed</span>
        <span title="Fields answered “No” count as complete: the question was answered.">
          <Info size={13} className="text-muted" />
        </span>
      </div>

      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-hair">
        {SUB_TABS.map((t, i) => (
          <button key={t.key} data-action="dept.bp.record.tab" onClick={() => setTab(t.key)} className={clsx('-mb-px border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap', tab === t.key ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-head')}>
            <span className="mr-1 text-[10px] opacity-60">{i + 1}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'details' && <DetailsTab {...props} />}
      {tab === 'parties' && <PartiesTab {...props} />}
      {tab === 'subjects' && <SubjectsTab {...props} />}
      {tab === 'retention' && <RetentionTab {...props} />}
      {tab === 'inter' && <InterTab {...props} />}
      {tab === 'vendor' && <VendorTab {...props} />}
      {tab === 'security' && <SecurityTab {...props} />}
      {tab === 'inventory' && <InventoryTab process={process} ropa={ropa} />}
      <p className="mt-3 text-[11px] text-muted">{process.approvedOnce ? 'Changes to an approved record are sent for review where your role requires it.' : 'This record is a Draft. Edits save straight away; submit it when it is complete.'}</p>
    </PageBody>
  );
}

interface TabProps {
  process: BusinessProcess;
  ropa: RopaRecord;
  editing: SubTab | null;
  setEditing: (t: SubTab | null) => void;
  next?: string;
  onNext: () => void;
}

/* ---------------- 1. Details ---------------- */
function DetailsTab({ process, ropa, editing, setEditing, next, onNext }: TabProps) {
  const [d, setD] = useState({ name: '', owner: '', description: '', subjectCount: '', aiUsage: 'Unknown' });
  const open = () => {
    setD({ name: process.name === 'Untitled business process' ? '' : process.name, owner: process.owner === '—' ? '' : process.owner, description: ropa.description, subjectCount: ropa.subjectCount, aiUsage: ropa.aiUsage });
    setEditing('details');
  };
  return (
    <>
      <Section title="Details" onEdit={open} next={next} onNext={onNext}>
        <Row label="Name" process={process}>{process.name === 'Untitled business process' ? '' : process.name}</Row>
        <Row label="Owner" process={process}>{process.owner === '—' ? '' : process.owner}</Row>
        <Row label="Description" process={process}>{ropa.description}</Row>
        <Row label="Approximate Data Subjects" process={process}>{ropa.subjectCount}</Row>
        <Row label="AI Usage" process={process}>
          <Pill tone={ropa.aiUsage === 'Yes' ? 'amber' : ropa.aiUsage === 'No' ? 'green' : 'grey'}>{ropa.aiUsage}</Pill>
        </Row>
      </Section>
      <EditDrawer
        open={editing === 'details'}
        title="Edit Details"
        onClose={() => setEditing(null)}
        onSave={() => {
          if (!d.name.trim()) return toast.error('Name is required');
          saveSection(process, ropa, 'Details', { description: d.description, subjectCount: d.subjectCount, aiUsage: d.aiUsage }, { name: d.name.trim(), owner: d.owner.trim() || '—' }) && setEditing(null);
        }}
      >
        <Field label="Name *">
          <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="e.g. Talent Acquisition" />
        </Field>
        <Field label="Owner" hint="L2 external owner — does not have access to the tool">
          <Input value={d.owner} onChange={(e) => setD({ ...d, owner: e.target.value })} placeholder="Owner's name" />
        </Field>
        <Field label="Description">
          <Textarea value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="What happens in this process and why" />
        </Field>
        <Field label="Approximate Data Subjects">
          <Select value={d.subjectCount} onChange={(e) => setD({ ...d, subjectCount: e.target.value })}>
            <option value="">Select range…</option>
            {SUBJECT_COUNTS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        </Field>
        <Field label="AI Usage">
          <Choice value={d.aiUsage} options={YNU} onChange={(v) => setD({ ...d, aiUsage: v })} />
        </Field>
      </EditDrawer>
    </>
  );
}

/* ---------------- 2. Controllers & Processors ---------------- */
function PartiesTab({ process, ropa, editing, setEditing, next, onNext }: TabProps) {
  const entities = useApp((s) => s.records.legalEntities);
  const [d, setD] = useState<{ laws: string[]; entities: RopaRecord['entities'] }>({ laws: [], entities: [] });
  const open = () => {
    setD({ laws: ropa.laws, entities: ropa.entities });
    setEditing('parties');
  };
  const setEnt = (i: number, patch: Partial<RopaRecord['entities'][number]>) => setD({ ...d, entities: d.entities.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  return (
    <>
      <Section title="Controllers & Processors" onEdit={open} next={next} onNext={onNext}>
        <Row label="Applicable Laws" process={process}>
          <ChipList items={ropa.laws} tone="blue" />
        </Row>
        {ropa.entities.length ? (
          ropa.entities.map((e) => (
            <Row key={e.name} label={e.name} process={process}>
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone="blue">{e.role}</Pill>
                <span className="text-muted">{e.type}</span>
                {e.justification.map((j) => (
                  <Pill key={j}>{j}</Pill>
                ))}
              </div>
              {e.note && <p className="mt-1 text-[11px] text-muted">{e.note}</p>}
            </Row>
          ))
        ) : (
          <Row label="Entities" process={process}>{''}</Row>
        )}
      </Section>
      <EditDrawer
        open={editing === 'parties'}
        title="Edit Controllers & Processors"
        onClose={() => setEditing(null)}
        onSave={() => {
          if (!d.laws.length) return toast.error('Select at least one applicable regulation');
          if (d.entities.some((e) => !e.name || !e.role)) return toast.error('Each entity needs a name and a role');
          saveSection(process, ropa, 'Controllers & Processors', { laws: d.laws, entities: d.entities }) && setEditing(null);
        }}
      >
        <Field label="Applicable regulations *">
          <ChipsPick value={d.laws} options={LAWS} onChange={(laws) => setD({ ...d, laws })} allowCustom={false} placeholder="Add regulation…" />
        </Field>
        {d.entities.map((e, i) => (
          <div key={i} className="space-y-3 rounded-sm border border-hair p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-head">
              Entity {i + 1}
              <IconButton aria-label="Remove entity" data-action="dept.bp.record.removeEntity" onClick={() => setD({ ...d, entities: d.entities.filter((_, j) => j !== i) })}>
                <Trash2 size={13} />
              </IconButton>
            </div>
            <Field label="Name *">
              <Select value={e.name} onChange={(ev) => setEnt(i, { name: ev.target.value, type: entities.find((x) => x.name === ev.target.value)?.type ?? 'Subsidiary' })}>
                <option value="">Select entity…</option>
                {entities.map((x) => (
                  <option key={x.id}>{x.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Type *">
              <Input value={e.type} disabled />
            </Field>
            <Field label="Role *">
              <Select value={e.role} onChange={(ev) => setEnt(i, { role: ev.target.value })}>
                <option value="">Select role…</option>
                {ENTITY_ROLES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </Select>
            </Field>
            <Field label="Justification">
              <ChipsPick value={e.justification} options={ROLE_JUSTIFICATIONS} onChange={(justification) => setEnt(i, { justification })} />
            </Field>
            <Field label={`Notes (${e.note.length}/250)`}>
              <Textarea maxLength={250} value={e.note} onChange={(ev) => setEnt(i, { note: ev.target.value })} />
            </Field>
          </div>
        ))}
        <Button variant="outline" size="sm" data-action="dept.bp.record.addEntity" onClick={() => setD({ ...d, entities: [...d.entities, { name: '', type: '', role: '', justification: [], note: '' }] })}>
          <Plus size={12} /> Add Entity
        </Button>
      </EditDrawer>
    </>
  );
}

/* ---------------- 3. Data subjects and elements ---------------- */
function SubjectsTab({ process, ropa, editing, setEditing, next, onNext }: TabProps) {
  const [d, setD] = useState<Pick<RopaRecord, 'subjectCategories' | 'dataCategories' | 'elements' | 'purpose' | 'sources' | 'modes' | 'legalBasis'>>(ropa);
  const [lbOpen, setLbOpen] = useState<string | null>(null);
  const open = () => {
    setD({ subjectCategories: ropa.subjectCategories, dataCategories: ropa.dataCategories, elements: ropa.elements, purpose: ropa.purpose, sources: ropa.sources, modes: ropa.modes, legalBasis: ropa.legalBasis });
    setEditing('subjects');
  };
  return (
    <>
      <Section title="Data Subjects and Personal Data Elements" onEdit={open} next={next} onNext={onNext}>
        <Row label="Data Subject Categories" process={process}><ChipList items={ropa.subjectCategories} /></Row>
        <Row label="Data Categories" process={process}><ChipList items={ropa.dataCategories} /></Row>
        <Row label="Personal Data Elements" process={process}><ChipList items={ropa.elements} tone="blue" /></Row>
        <Row label="Purpose of Processing" process={process}>{ropa.purpose}</Row>
        <Row label="Sources" process={process}><ChipList items={ropa.sources} /></Row>
        <Row label="Collection Modes" process={process}><ChipList items={ropa.modes} /></Row>
        <Row label="Legal Basis" process={process}>
          {ropa.laws.length ? (
            <div className="space-y-1">
              {ropa.laws.map((l) => (
                <div key={l}>
                  <span className="text-muted">{l}:</span> <span className={!ropa.legalBasis[l] || ropa.legalBasis[l] === 'Not determined' ? 'text-danger' : ''}>{ropa.legalBasis[l] || 'Not determined'}</span>
                </div>
              ))}
            </div>
          ) : (
            ''
          )}
        </Row>
      </Section>
      <EditDrawer open={editing === 'subjects'} title="Edit Data Subjects and Personal Data Elements" onClose={() => setEditing(null)} onSave={() => saveSection(process, ropa, 'Data Subjects', d) && setEditing(null)}>
        <Field label="Data Subject Categories">
          <ChipsPick value={d.subjectCategories} options={SUBJECT_CATEGORIES} onChange={(v) => setD({ ...d, subjectCategories: v })} />
        </Field>
        <Field label="Data Categories">
          <ChipsPick value={d.dataCategories} options={DATA_CATEGORIES} onChange={(v) => setD({ ...d, dataCategories: v })} />
        </Field>
        <Field label="Personal Data Elements">
          <ChipsPick
            value={d.elements}
            options={ELEMENT_NAMES}
            placeholder="Search elements…"
            onChange={(v) => setD({ ...d, elements: v, dataCategories: Array.from(new Set([...d.dataCategories, ...v.map(categoryOf).filter((c) => c !== 'Other')])) })}
          />
        </Field>
        <Field label="Purpose">
          <Textarea value={d.purpose} onChange={(e) => setD({ ...d, purpose: e.target.value })} placeholder="Why is this data processed?" />
        </Field>
        <Field label="Sources">
          <ChipsPick value={d.sources} options={SOURCES} onChange={(v) => setD({ ...d, sources: v })} />
        </Field>
        <Field label="Collection Modes">
          <ChipsPick value={d.modes} options={MODES} onChange={(v) => setD({ ...d, modes: v })} />
        </Field>
        <div>
          <div className="mb-1.5 text-xs font-medium text-head">Legal Basis</div>
          {!ropa.laws.length && <p className="text-[11px] text-muted">Select applicable laws under Controllers & Processors first.</p>}
          {ropa.laws.map((l) => (
            <div key={l} className="mb-1.5 rounded-sm border border-hair">
              <button data-action="dept.bp.record.toggleLegalBasis" className="flex w-full items-center justify-between px-3 py-2 text-xs text-head" onClick={() => setLbOpen(lbOpen === l ? null : l)}>
                {l}
                <span className="flex items-center gap-2 text-muted">
                  {d.legalBasis[l] || 'Not determined'}
                  {lbOpen === l ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
              </button>
              {lbOpen === l && (
                <div className="border-t border-hair p-3">
                  <Select value={d.legalBasis[l] ?? ''} onChange={(e) => setD({ ...d, legalBasis: { ...d.legalBasis, [l]: e.target.value } })}>
                    <option value="">Select legal basis…</option>
                    {LEGAL_BASES.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
          ))}
        </div>
      </EditDrawer>
    </>
  );
}

/* ---------------- 4. Retention ---------------- */
const blankStore = (): StorageRow => ({ id: uid('st'), name: '', elements: [], retentionDefined: 'Unknown', period: '', unit: 'Years', reason: '', deleteAfter: 'Unknown', mechanism: '', automation: '' });
function RetentionTab({ process, ropa, next, onNext }: TabProps) {
  const [row, setRow] = useState<StorageRow | null>(null);
  const isNew = row && !ropa.storage.some((s) => s.id === row.id);
  const save = () => {
    if (!row) return;
    if (!row.name.trim()) return toast.error('Storage location name is required');
    const storage = isNew ? [...ropa.storage, row] : ropa.storage.map((s) => (s.id === row.id ? row : s));
    saveSection(process, ropa, 'Data Retention & Deletion', { storage }) && setRow(null);
  };
  return (
    <>
      <Section
        title="Data Retention & Deletion"
        next={next}
        onNext={onNext}
        extra={
          <Button size="sm" variant="outline" data-action="dept.bp.record.addStorage" onClick={() => setRow(blankStore())}>
            <Plus size={12} /> Add storage location
          </Button>
        }
      >
        <div className="p-4">
          <Table head={['Storage Location', 'Data Elements', 'Retention Period', 'Deletes After Retention', '']}>
            {ropa.storage.map((s) => (
              <tr key={s.id}>
                <td className="font-medium text-head">{s.name}</td>
                <td><ChipList items={s.elements} /></td>
                <td className={s.period ? '' : 'text-danger'}>{s.period ? `${s.period} ${s.unit}` : 'Not defined'}</td>
                <td>{s.deleteAfter}</td>
                <td className="text-right whitespace-nowrap">
                  <IconButton aria-label={`Edit ${s.name}`} data-action="dept.bp.record.editStorage" onClick={() => setRow(s)}>
                    <Pencil size={13} />
                  </IconButton>
                  <IconButton aria-label={`Delete ${s.name}`} data-action="dept.bp.record.deleteStorage" className="hover:text-danger" onClick={() => saveSection(process, ropa, 'Data Retention & Deletion', { storage: ropa.storage.filter((x) => x.id !== s.id) })}>
                    <Trash2 size={13} />
                  </IconButton>
                </td>
              </tr>
            ))}
            {!ropa.storage.length && <EmptyRow cols={5}>No storage locations yet.</EmptyRow>}
          </Table>
        </div>
      </Section>
      <EditDrawer open={!!row} title={isNew ? 'Add Storage Location' : 'Edit Storage Location'} onClose={() => setRow(null)} onSave={save}>
        {row && (
          <>
            <Field label="Storage Location Name *">
              <Input value={row.name} onChange={(e) => setRow({ ...row, name: e.target.value })} placeholder="e.g. HRMS, Shared drive" />
            </Field>
            <Field label="Data Elements">
              <ChipsPick value={row.elements} options={ropa.elements.length ? ropa.elements : ELEMENT_NAMES} onChange={(v) => setRow({ ...row, elements: v })} allowCustom={false} />
            </Field>
            <Field label="Is a retention period defined?">
              <Choice value={row.retentionDefined} options={YNU} onChange={(v) => setRow({ ...row, retentionDefined: v })} />
            </Field>
            {row.retentionDefined === 'Yes' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Period">
                  <Input type="number" min={0} value={row.period} onChange={(e) => setRow({ ...row, period: e.target.value })} />
                </Field>
                <Field label="Unit">
                  <Select value={row.unit} onChange={(e) => setRow({ ...row, unit: e.target.value })}>
                    {PERIOD_UNITS.map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
            <Field label="Reason for retention">
              <Textarea value={row.reason} onChange={(e) => setRow({ ...row, reason: e.target.value })} />
            </Field>
            <Field label="Is data deleted after the period?">
              <Choice value={row.deleteAfter} options={YNU} onChange={(v) => setRow({ ...row, deleteAfter: v })} />
            </Field>
            <Field label="Deletion mechanism">
              <Select value={row.mechanism} onChange={(e) => setRow({ ...row, mechanism: e.target.value })}>
                <option value="">Select…</option>
                {STORAGE_MECHANISMS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </Select>
            </Field>
            <Field label="Automation level">
              <Select value={row.automation} onChange={(e) => setRow({ ...row, automation: e.target.value })}>
                <option value="">Select…</option>
                {AUTOMATION.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </Select>
            </Field>
          </>
        )}
      </EditDrawer>
    </>
  );
}

/* ---------------- 5. Inter-department ---------------- */
function InterTab({ process, ropa, editing, setEditing, next, onNext }: TabProps) {
  const { companyId } = useProcessCtx();
  const processes = useApp((s) => s.processes);
  const [d, setD] = useState({ interDept: ropa.interDept, crossBorder: ropa.crossBorder });
  const from = processes.find((p) => p.name === ropa.receivedFrom);
  const deptNames = (ids: string[]) => ids.map((i) => deptById(i)?.name ?? i);
  const open = () => {
    setD({ interDept: ropa.interDept, crossBorder: ropa.crossBorder });
    setEditing('inter');
  };
  const i = d.interDept;
  const c = d.crossBorder;
  return (
    <>
      <Section title="Inter-Department Transfer" onEdit={open} next={next} onNext={onNext}>
        <Row label="Received from" process={process}>
          {from ? (
            <Link data-action="dept.bp.record.openSourceProcess" className="text-primary hover:underline" to={`/c/${companyId}/discovery/${from.department}/process/${from.id}`}>
              {from.name}
            </Link>
          ) : (
            ropa.receivedFrom
          )}
        </Row>
        <Row label="Enabled" process={process}>{ropa.interDept.enabled}</Row>
        {ropa.interDept.enabled === 'Yes' && (
          <>
            <Row label="Departments" process={process}><ChipList items={deptNames(ropa.interDept.departments)} /></Row>
            <Row label="Purpose" process={process}>{ropa.interDept.purpose}</Row>
            <Row label="Data Elements" process={process}><ChipList items={ropa.interDept.elements} tone="blue" /></Row>
            <Row label="Mechanism" process={process}>{ropa.interDept.mechanism}</Row>
            <Row label="Frequency" process={process}>{ropa.interDept.frequency}</Row>
          </>
        )}
        <div className="border-t border-hair bg-soft/40 px-5 py-2 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Cross-Border</div>
        <Row label="Cross-border transfer" process={process}>{ropa.crossBorder.enabled}</Row>
        {ropa.crossBorder.enabled === 'Yes' && (
          <>
            <Row label="Destination countries" process={process}><ChipList items={ropa.crossBorder.countries} /></Row>
            <Row label="Region" process={process}>{ropa.crossBorder.region}</Row>
            <Row label="Purpose" process={process}>{ropa.crossBorder.purpose}</Row>
            <Row label="Data Elements" process={process}><ChipList items={ropa.crossBorder.elements} tone="blue" /></Row>
            <Row label="Safeguards" process={process}>
              <span className={ropa.crossBorder.safeguards === 'None' ? 'text-danger' : ''}>{ropa.crossBorder.safeguards}</span>
            </Row>
            <Row label="Frequency" process={process}>{ropa.crossBorder.frequency}</Row>
          </>
        )}
      </Section>
      <EditDrawer open={editing === 'inter'} title="Edit Inter-Department Transfer" onClose={() => setEditing(null)} onSave={() => saveSection(process, ropa, 'Inter-Department Transfer', d) && setEditing(null)}>
        <Field label="Is data transferred to other departments?">
          <Choice value={i.enabled} options={['Yes', 'No']} onChange={(v) => setD({ ...d, interDept: { ...i, enabled: v } })} />
        </Field>
        {i.enabled === 'Yes' && (
          <>
            <Field label="Departments">
              <ChipsPick value={deptNames(i.departments)} options={currentDepartments().filter((x) => x.id !== process.department).map((x) => x.name)} allowCustom={false} onChange={(v) => setD({ ...d, interDept: { ...i, departments: v.map((n) => currentDepartments().find((x) => x.name === n)?.id ?? n) } })} />
            </Field>
            <Field label="Purpose">
              <Textarea value={i.purpose} onChange={(e) => setD({ ...d, interDept: { ...i, purpose: e.target.value } })} />
            </Field>
            <Field label="Data Elements">
              <ChipsPick value={i.elements} options={ropa.elements} allowCustom={false} onChange={(v) => setD({ ...d, interDept: { ...i, elements: v } })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mechanism">
                <Select value={i.mechanism} onChange={(e) => setD({ ...d, interDept: { ...i, mechanism: e.target.value } })}>
                  <option value="">Select…</option>
                  {TRANSFER_MECHANISMS.map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
              <Field label="Frequency">
                <Select value={i.frequency} onChange={(e) => setD({ ...d, interDept: { ...i, frequency: e.target.value } })}>
                  <option value="">Select…</option>
                  {FREQUENCIES.map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
            </div>
          </>
        )}
        <Field label="Is data transferred across borders?">
          <Choice value={c.enabled} options={['Yes', 'No']} onChange={(v) => setD({ ...d, crossBorder: { ...c, enabled: v } })} />
        </Field>
        {c.enabled === 'Yes' && (
          <>
            <Field label="Countries">
              <ChipsPick value={c.countries} options={COUNTRIES} onChange={(v) => setD({ ...d, crossBorder: { ...c, countries: v } })} />
            </Field>
            <Field label="Region">
              <Input value={c.region} onChange={(e) => setD({ ...d, crossBorder: { ...c, region: e.target.value } })} placeholder="e.g. North America" />
            </Field>
            <Field label="Purpose">
              <Textarea value={c.purpose} onChange={(e) => setD({ ...d, crossBorder: { ...c, purpose: e.target.value } })} />
            </Field>
            <Field label="Data Elements">
              <ChipsPick value={c.elements} options={ropa.elements} allowCustom={false} onChange={(v) => setD({ ...d, crossBorder: { ...c, elements: v } })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mechanism">
                <Select value={c.mechanism} onChange={(e) => setD({ ...d, crossBorder: { ...c, mechanism: e.target.value } })}>
                  <option value="">Select…</option>
                  {TRANSFER_MECHANISMS.map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
              <Field label="Frequency">
                <Select value={c.frequency} onChange={(e) => setD({ ...d, crossBorder: { ...c, frequency: e.target.value } })}>
                  <option value="">Select…</option>
                  {FREQUENCIES.map((o) => <option key={o}>{o}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Safeguards">
              <Select value={c.safeguards} onChange={(e) => setD({ ...d, crossBorder: { ...c, safeguards: e.target.value } })}>
                <option value="">Select…</option>
                {SAFEGUARDS.map((o) => <option key={o}>{o}</option>)}
              </Select>
            </Field>
          </>
        )}
      </EditDrawer>
    </>
  );
}

/* ---------------- 6. Vendor transfer ---------------- */
function VendorTab({ process, ropa, editing, setEditing, next, onNext }: TabProps) {
  const vendors = useApp((s) => s.records.vendors);
  const [d, setD] = useState(ropa.vendorTransfer);
  const open = () => {
    setD(ropa.vendorTransfer);
    setEditing('vendor');
  };
  const setV = (i: number, patch: Partial<VendorTransferRow>) => setD({ ...d, vendors: d.vendors.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  return (
    <>
      <Section title="Third-Party / Vendor Transfer" onEdit={open} next={next} onNext={onNext}>
        <Row label="Shared with vendors" process={process}>{ropa.vendorTransfer.enabled}</Row>
        {ropa.vendorTransfer.enabled === 'Yes' && (
          <div className="p-4">
            <Table head={['Vendor', 'Role', 'Purpose', 'Data Elements', 'Mechanism']}>
              {ropa.vendorTransfer.vendors.map((v) => (
                <tr key={v.id}>
                  <td className="font-medium text-head">{v.vendor}</td>
                  <td>{v.role}</td>
                  <td>{v.purpose}</td>
                  <td><ChipList items={v.elements} /></td>
                  <td>{v.mechanism}</td>
                </tr>
              ))}
              {!ropa.vendorTransfer.vendors.length && <EmptyRow cols={5}>No vendors selected.</EmptyRow>}
            </Table>
          </div>
        )}
        <Row label="Cross-border (vendor)" process={process}>{ropa.vendorTransfer.crossBorder}</Row>
      </Section>
      <EditDrawer open={editing === 'vendor'} title="Edit Third-Party / Vendor Transfer" onClose={() => setEditing(null)} onSave={() => saveSection(process, ropa, 'Vendor Transfer', { vendorTransfer: d }) && setEditing(null)}>
        <Field label="Is data shared with third parties or vendors?">
          <Choice value={d.enabled} options={['Yes', 'No']} onChange={(v) => setD({ ...d, enabled: v })} />
        </Field>
        {d.enabled === 'Yes' && (
          <>
            {d.vendors.map((v, i) => (
              <div key={v.id} className="space-y-3 rounded-sm border border-hair p-3">
                <Field label="Vendor">
                  <Select value={v.vendor} onChange={(e) => setV(i, { vendor: e.target.value })}>
                    <option value="">Select vendor…</option>
                    {vendors.map((x) => (
                      <option key={x.id}>{x.name}</option>
                    ))}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Role">
                    <Select value={v.role} onChange={(e) => setV(i, { role: e.target.value })}>
                      {VENDOR_ROLES.map((o) => <option key={o}>{o}</option>)}
                    </Select>
                  </Field>
                  <Field label="Frequency">
                    <Select value={v.frequency} onChange={(e) => setV(i, { frequency: e.target.value })}>
                      <option value="">Select…</option>
                      {FREQUENCIES.map((o) => <option key={o}>{o}</option>)}
                    </Select>
                  </Field>
                </div>
                <Field label="Purpose">
                  <Input value={v.purpose} onChange={(e) => setV(i, { purpose: e.target.value })} />
                </Field>
                <Field label="Data Elements">
                  <ChipsPick value={v.elements} options={ropa.elements} allowCustom={false} onChange={(el) => setV(i, { elements: el })} />
                </Field>
                <Field label="Mechanism">
                  <Select value={v.mechanism} onChange={(e) => setV(i, { mechanism: e.target.value })}>
                    <option value="">Select…</option>
                    {TRANSFER_MECHANISMS.map((o) => <option key={o}>{o}</option>)}
                  </Select>
                </Field>
                <Button size="sm" variant="ghost" data-action="dept.bp.record.removeVendor" className="text-danger" onClick={() => setD({ ...d, vendors: d.vendors.filter((_, j) => j !== i) })}>
                  Remove
                </Button>
              </div>
            ))}
            <Button size="sm" variant="outline" data-action="dept.bp.record.addVendor" onClick={() => setD({ ...d, vendors: [...d.vendors, { id: uid('vt'), vendor: '', role: 'Processor', purpose: '', elements: [], mechanism: '', frequency: '' }] })}>
              <Plus size={12} /> Select Vendor
            </Button>
            <Field label="Do vendors transfer data across borders?">
              <Choice value={d.crossBorder} options={['Yes', 'No']} onChange={(v) => setD({ ...d, crossBorder: v })} />
            </Field>
          </>
        )}
      </EditDrawer>
    </>
  );
}

/* ---------------- 7. Security ---------------- */
function SecurityTab({ process, ropa, editing, setEditing, next, onNext }: TabProps) {
  const [d, setD] = useState(ropa.security);
  const s = ropa.security;
  const open = () => {
    setD(ropa.security);
    setEditing('security');
  };
  const encTone = (v: string) => (v === 'Yes' ? 'text-ok' : v === 'No' ? 'text-danger' : v === 'Partial' ? 'text-warn' : '');
  return (
    <>
      <Section title="Data Security Measures" onEdit={open} next={next} onNext={onNext}>
        <Row label="Encryption at Rest" process={process}>{s.encRest && <span className={encTone(s.encRest)}>{s.encRest}</span>}</Row>
        <Row label="Encryption in Transit" process={process}>{s.encTransit && <span className={encTone(s.encTransit)}>{s.encTransit}</span>}</Row>
        <Row label="Encrypted Elements" process={process}><ChipList items={s.encryptedElements} /></Row>
        <Row label="Protocols" process={process}><ChipList items={s.protocols} /></Row>
        <Row label="Training" process={process}><ChipList items={[...s.training, ...(s.trainingOther ? [s.trainingOther] : [])]} /></Row>
        <Row label="Policies" process={process}><ChipList items={s.policies} /></Row>
        <Row label="Access Governance" process={process}>{s.accessGovernance}</Row>
        <Row label="Vendor Security Management" process={process}>{s.vendorManagement}</Row>
      </Section>
      <EditDrawer open={editing === 'security'} title="Edit Data Security Measures" onClose={() => setEditing(null)} onSave={() => saveSection(process, ropa, 'Data Security Measures', { security: d }) && setEditing(null)}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Encryption at Rest">
            <Select value={d.encRest} onChange={(e) => setD({ ...d, encRest: e.target.value })}>
              <option value="">Select…</option>
              {ENCRYPTION.map((o) => <option key={o}>{o}</option>)}
            </Select>
          </Field>
          <Field label="Encryption in Transit">
            <Select value={d.encTransit} onChange={(e) => setD({ ...d, encTransit: e.target.value })}>
              <option value="">Select…</option>
              {ENCRYPTION.map((o) => <option key={o}>{o}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Encrypted Elements">
          <ChipsPick value={d.encryptedElements} options={ropa.elements} allowCustom={false} onChange={(v) => setD({ ...d, encryptedElements: v })} />
        </Field>
        <Field label="Protocols">
          <ChipsPick value={d.protocols} options={PROTOCOLS} onChange={(v) => setD({ ...d, protocols: v })} />
        </Field>
        <Field label="Training">
          <ChipsPick value={d.training} options={TRAINING} allowCustom={false} onChange={(v) => setD({ ...d, training: v })} />
        </Field>
        <Field label="Other training">
          <Input value={d.trainingOther} onChange={(e) => setD({ ...d, trainingOther: e.target.value })} />
        </Field>
        <Field label="Policies">
          <ChipsPick value={d.policies} options={POLICIES} onChange={(v) => setD({ ...d, policies: v })} />
        </Field>
        <Field label="Access Governance">
          <Select value={d.accessGovernance} onChange={(e) => setD({ ...d, accessGovernance: e.target.value })}>
            <option value="">Select…</option>
            {ACCESS_GOVERNANCE.map((o) => <option key={o}>{o}</option>)}
          </Select>
        </Field>
        <Field label="Vendor Security Management">
          <Choice value={d.vendorManagement} options={YNU} onChange={(v) => setD({ ...d, vendorManagement: v })} />
        </Field>
      </EditDrawer>
    </>
  );
}

/* ---------------- 8. Inventory ---------------- */
const INV_ROWS: [keyof InventoryEntry | 'category' | 'inter' | 'third', string][] = [
  ['subjects', 'Data Subject Categories'],
  ['category', 'Data Category'],
  ['purpose', 'Purpose'],
  ['legalBasis', 'Legal Basis'],
  ['source', 'Source'],
  ['inter', 'Inter-departmental Transfer'],
  ['third', 'Third-Party Transfer'],
  ['storage', 'Data Storage'],
  ['retention', 'Data Retention'],
  ['encRest', 'Encryption at Rest'],
  ['encTransit', 'Encryption in Transit'],
];
function InventoryTab({ process, ropa }: { process: BusinessProcess; ropa: RopaRecord }) {
  const [q, setQ] = useState('');
  const [openEls, setOpenEls] = useState<string[]>([]);
  const [edit, setEdit] = useState<{ el: string; v: InventoryEntry } | null>(null);
  const shown = ropa.elements.filter((e) => e.toLowerCase().includes(q.toLowerCase()));
  const value = (el: string, k: (typeof INV_ROWS)[number][0]): string => {
    const e = ropa.inventory[el] ?? {};
    if (k === 'category') return categoryOf(el);
    if (k === 'inter') return ropa.interDept.elements.includes(el) ? ropa.interDept.departments.map((d) => deptById(d)?.name ?? d).join(', ') : 'No';
    if (k === 'third') return ropa.vendorTransfer.vendors.filter((v) => v.elements.includes(el)).map((v) => v.vendor).join(', ') || 'No';
    const v = e[k];
    return Array.isArray(v) ? v.join(', ') : String(v ?? '');
  };
  const rows = () => [['Element', ...INV_ROWS.map(([, l]) => l), 'Complete'], ...ropa.elements.map((el) => [el, ...INV_ROWS.map(([k]) => value(el, k)), ropa.inventory[el]?.status ?? ''])];
  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hair px-5 py-3">
        <h3 className="text-sm font-semibold text-head">Personal Data Inventory</h3>
        <div className="flex items-center gap-2">
          <SearchInput data-action="dept.bp.inventory.search" placeholder="Search elements…" value={q} onChange={(e) => setQ(e.target.value)} className="w-48" />
          <IconButton aria-label="Refresh from record" data-action="dept.bp.inventory.refresh" onClick={() => saveSection(process, ropa, 'Personal Data Inventory', { inventory: deriveInventory(ropa) })}>
            <RefreshCw size={14} />
          </IconButton>
          <Button size="sm" variant="outline" data-action="dept.bp.inventory.toggleAll" onClick={() => setOpenEls(openEls.length === shown.length ? [] : shown)}>
            {openEls.length === shown.length && shown.length ? 'Collapse all' : 'Expand all'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-action="dept.bp.inventory.export"
            onClick={() =>
              withApproval(
                { actionId: 'dept.bp.inventory.export', kind: 'export', target: `inv-pdf:${process.id}`, title: `Export Personal Data Inventory PDF for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                () => exportPdf(`Personal Data Inventory - ${process.name}.pdf`, `Personal Data Inventory — ${process.name}`, rows().slice(1).map((r) => r.filter(Boolean).join(' · '))),
                'export inventory PDF',
              )
            }
          >
            Export PDF
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-action="dept.bp.inventory.export"
            onClick={() =>
              withApproval(
                { actionId: 'dept.bp.inventory.export', kind: 'export', target: `inv-csv:${process.id}`, title: `Export Personal Data Inventory CSV for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                () => exportCsv(`Personal Data Inventory - ${process.name}.csv`, rows()),
                'export inventory CSV',
              )
            }
          >
            Export CSV
          </Button>
        </div>
      </div>
      {!ropa.elements.length && <p className="px-5 py-10 text-center text-xs text-muted">Add personal data elements under Data Subjects to build the inventory.</p>}
      {shown.map((el) => {
        const e = ropa.inventory[el] ?? {};
        const isOpen = openEls.includes(el);
        return (
          <div key={el} className="border-b border-hair last:border-0">
            <div className="flex items-center justify-between px-5 py-2.5">
              <button data-action="dept.bp.inventory.toggleElement" className="flex items-center gap-2 text-xs font-medium text-head" onClick={() => setOpenEls(isOpen ? openEls.filter((x) => x !== el) : [...openEls, el])}>
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                {el}
                {e.edited && <Pill tone="blue">Edited</Pill>}
                {e.status === 'Partial' && <Pill tone="amber">Partial</Pill>}
                {e.status === 'Yes' && <Pill tone="green">Complete</Pill>}
              </button>
              <IconButton aria-label={`Edit ${el}`} data-action="dept.bp.inventory.editElement" onClick={() => setEdit({ el, v: { ...e, subjects: e.subjects ?? ropa.subjectCategories } })}>
                <Pencil size={13} />
              </IconButton>
            </div>
            {isOpen && (
              <div className="mx-5 mb-3 rounded-sm border border-hair">
                {e.status === 'Partial' && <div className="border-b border-hair bg-amber-50 px-3 py-1.5 text-[11px] text-warn">Saved as "Partial". Choose Yes or No for this element.</div>}
                {INV_ROWS.map(([k, l]) => (
                  <div key={k} className="grid grid-cols-[200px_1fr] border-b border-hair px-3 py-1.5 text-[11px] last:border-0">
                    <span className="text-muted">{l}</span>
                    <span className="text-head">{value(el, k) || <span className="text-muted">Not filled in</span>}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <EditDrawer
        open={!!edit}
        title={`Edit ${edit?.el ?? ''}`}
        onClose={() => setEdit(null)}
        onSave={() => {
          if (!edit) return;
          saveSection(process, ropa, 'Personal Data Inventory', { inventory: { ...ropa.inventory, [edit.el]: { ...edit.v, edited: true } } }) && setEdit(null);
        }}
      >
        {edit && (
          <>
            <Field label="Data Subject Categories">
              <div className="flex flex-wrap gap-1">
                {ropa.subjectCategories.map((s) => {
                  const on = edit.v.subjects?.includes(s);
                  return (
                    <button key={s} data-action="dept.bp.inventory.toggleSubject" onClick={() => setEdit({ ...edit, v: { ...edit.v, subjects: on ? edit.v.subjects!.filter((x) => x !== s) : [...(edit.v.subjects ?? []), s] } })} className={clsx('rounded-sm border px-2 py-1 text-[11px]', on ? 'border-primary bg-primary-soft text-primary' : 'border-hair text-muted')}>
                      {s}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Data Category">
              <Input value={categoryOf(edit.el)} disabled />
            </Field>
            {(['purpose', 'legalBasis', 'source', 'storage'] as const).map((k) => (
              <Field key={k} label={INV_ROWS.find(([x]) => x === k)![1]}>
                {k === 'legalBasis' ? (
                  <Select value={edit.v[k] ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, [k]: e.target.value } })}>
                    <option value="">Select…</option>
                    {LEGAL_BASES.map((o) => <option key={o}>{o}</option>)}
                  </Select>
                ) : k === 'storage' ? (
                  <Select value={edit.v[k] ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, [k]: e.target.value } })}>
                    <option value="">Select…</option>
                    {ropa.storage.map((s) => <option key={s.id}>{s.name}</option>)}
                  </Select>
                ) : (
                  <Input value={edit.v[k] ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, [k]: e.target.value } })} />
                )}
              </Field>
            ))}
            <Field label="Data Retention">
              <Textarea value={edit.v.retention ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, retention: e.target.value } })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {(['encRest', 'encTransit'] as const).map((k) => (
                <Field key={k} label={k === 'encRest' ? 'Encryption at Rest' : 'Encryption in Transit'}>
                  <Select value={edit.v[k] ?? ''} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, [k]: e.target.value } })}>
                    <option value="">Select…</option>
                    {ENCRYPTION.map((o) => <option key={o}>{o}</option>)}
                  </Select>
                </Field>
              ))}
            </div>
            <Field label="Is this element's record complete?">
              <Choice value={edit.v.status ?? ''} options={['Yes', 'No', 'Partial']} onChange={(v) => setEdit({ ...edit, v: { ...edit.v, status: v as InventoryEntry['status'] } })} />
            </Field>
          </>
        )}
      </EditDrawer>
    </Card>
  );
}

/* ---------------- PDF ---------------- */
export function downloadRopaPdf(p: BusinessProcess, r: RopaRecord) {
  const dept = deptById(p.department)?.name ?? p.department;
  const lines = [
    `Department: ${dept}`,
    `Owner: ${p.owner}`,
    `Status: ${p.status}`,
    `Completion: ${ropaProgress(p, r)}%`,
    '',
    `Description: ${r.description || '—'}`,
    `Approximate data subjects: ${r.subjectCount || '—'}`,
    `AI usage: ${r.aiUsage}`,
    `Applicable laws: ${r.laws.join(', ') || '—'}`,
    `Entities: ${r.entities.map((e) => `${e.name} (${e.role})`).join(', ') || '—'}`,
    `Data subjects: ${r.subjectCategories.join(', ') || '—'}`,
    `Data elements: ${r.elements.join(', ') || '—'}`,
    `Purpose: ${r.purpose || '—'}`,
    `Legal basis: ${r.laws.map((l) => `${l}: ${r.legalBasis[l] || 'Not determined'}`).join('; ') || '—'}`,
    `Storage and retention: ${r.storage.map((s) => `${s.name} – ${s.period ? `${s.period} ${s.unit}` : 'not defined'}`).join('; ') || '—'}`,
    `Inter-department transfer: ${r.interDept.enabled}`,
    `Cross-border transfer: ${r.crossBorder.enabled}${r.crossBorder.enabled === 'Yes' ? ` (${r.crossBorder.countries.join(', ')}; safeguards: ${r.crossBorder.safeguards || '—'})` : ''}`,
    `Vendors: ${r.vendorTransfer.vendors.map((v) => `${v.vendor} (${v.role})`).join(', ') || '—'}`,
    `Encryption: at rest ${r.security.encRest || '—'}, in transit ${r.security.encTransit || '—'}`,
  ];
  exportPdf(`ROPA - ${p.name}.pdf`, `Record of Processing — ${p.name}`, lines);
  toast.success('Export ready', `ROPA - ${p.name}.pdf`);
}

