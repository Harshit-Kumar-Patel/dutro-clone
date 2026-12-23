import { Fragment, useMemo, useState } from 'react';
import { guard } from '../../auth/guard';
import clsx from 'clsx';
import { ChevronDown, Eye, Pencil, Trash2, X } from 'lucide-react';
import { Banner, Button, Count, Drawer, Field, FilterSelect, FormModal, IconButton, Input, KpiStrip, Menu, Modal, PageBody, Pill, SearchInput, Select, Textarea } from '../../components/ui';
import { useApp } from '../../store/app';
import { useAuth } from '../../auth/useAuth';
import { submitLabel, withApproval } from '../../approvals/run';
import { modeFor } from '../../approvals/policy';
import { showForbidden } from '../../toast/toast';
import { PendingBadge, PassBadge } from '../../approvals/PendingBadge';
import { usePendingAdds } from '../../approvals/hooks';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { FEATURES } from '../../lib/features';
import { CONTROL_STATUS_NOTES } from '../../selfserve/content';
import { GuideNote } from '../../selfserve/GuideNote';
import { guideForUser, useGuide } from '../../selfserve/store';
import { CATEGORIES, CONTROL_STATUSES, FRAMEWORKS, byRef, categoryNo, lawLabel, statusBar, statusColor, type Control, type ControlStatus } from '../../mock/controls';
import { currentDepartments, deptById } from '../../mock/companies';
import { exportControls } from '../../lib/exports';
import { loadFile, parseFileValue, readSpreadsheet } from '../../lib/files';

const SHORT: Record<ControlStatus, string> = { Compliant: 'C', 'Partially Compliant': 'PC', 'Non-Compliant': 'NC', 'Not Started': 'NS' };

export function ProgressSegments({ controls }: { controls: Control[] }) {
  const counts = CONTROL_STATUSES.map((s) => [s, controls.filter((c) => c.status === s).length] as const).filter(([, n]) => n > 0);
  return (
    <div>
      <div className="flex h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-soft">
        {counts.map(([s, n]) => (
          <div key={s} className={statusBar[s]} style={{ width: `${(n / controls.length) * 100}%` }} />
        ))}
      </div>
      <div className="mt-1 flex gap-2 text-[9.5px] font-medium text-muted">
        {counts.map(([s, n]) => (
          <span key={s} className={statusColor[s]}>
            {n} {SHORT[s]}
          </span>
        ))}
      </div>
    </div>
  );
}

const deptNames = (ids: string[]) => ids.map((d) => deptById(d)?.name ?? d);
const subNo = (sub: string) => sub.split(' ')[0]!;
const subName = (sub: string) => sub.slice(sub.indexOf(' ') + 1);

/** Read-only control view, used by the Framework Library and a department's Control Framework tab. */
export function ControlViewDrawer({ control, onClose, onEdit, footer }: { control: Control | null; onClose: () => void; onEdit?: () => void; footer?: React.ReactNode }) {
  const c = control;
  return (
    <Drawer
      open={!!c}
      title={c ? `Control ${c.id}` : ''}
      subtitle={c ? `${c.status} · ${c.laws.length} law mapping${c.laws.length === 1 ? '' : 's'}` : undefined}
      onClose={onClose}
      width={520}
      footer={footer ?? (onEdit && <Button data-action="company.framework.control.openEdit" onClick={onEdit}><Pencil size={13} /> Edit</Button>)}
    >
      {c && (
        <div className="space-y-5 text-xs">
          <div>
            <div className="mb-1 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{c.category} · {c.subCategory}</div>
            <p className="leading-relaxed text-head">{c.title}</p>
          </div>
          <Section label="Current status">
            <span className={clsx('inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-[11px] font-semibold', statusChip[c.status])}>
              <span className={clsx('size-1.5 rounded-full', statusBar[c.status])} /> {c.status}
            </span>
          </Section>
          <Section label="Mapped regulations">
            {c.laws.length ? <div className="flex flex-wrap gap-1">{c.laws.map((l) => <Pill key={l} tone="blue">{l}</Pill>)}</div> : <span className="text-muted">No regulations mapped</span>}
          </Section>
          {c.departments.length > 0 && (
            <Section label="Mapped departments">
              <div className="flex flex-wrap gap-1">{deptNames(c.departments).map((d) => <Pill key={d}>{d}</Pill>)}</div>
            </Section>
          )}
          {c.inScope === false && <Banner tone="amber">This control is marked out of scope.</Banner>}
        </div>
      )}
    </Drawer>
  );
}

const statusChip: Record<ControlStatus, string> = {
  Compliant: 'bg-ok/10 text-ok',
  'Partially Compliant': 'bg-warn/10 text-warn',
  'Non-Compliant': 'bg-danger/10 text-danger',
  'Not Started': 'bg-soft text-muted',
};

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{label}</div>
      {children}
    </div>
  );
}

/** "— add law —" select with an Add button, plus removable chips. */
function LawPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [pick, setPick] = useState('');
  const left = FRAMEWORKS.filter((l) => !value.includes(l));
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((l) => (
            <span key={l} className="inline-flex items-center gap-1 rounded-sm bg-primary-soft px-1.5 py-0.5 text-[11px] text-primary">
              {l}
              <button aria-label={`Remove ${l}`} data-action="company.framework.control.removeLaw" onClick={() => onChange(value.filter((x) => x !== l))} className="hover:text-danger"><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Select value={pick} onChange={(e) => setPick(e.target.value)} className="flex-1">
          <option value="">— add law —</option>
          {left.map((l) => <option key={l} value={l}>{l}</option>)}
        </Select>
        <Button variant="outline" data-action="company.framework.control.addLaw" disabled={!pick} onClick={() => { onChange([...value, pick]); setPick(''); }}>Add</Button>
      </div>
    </div>
  );
}

function DeptPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const depts = useApp((s) => s.records.departments);
  return (
    <div className="space-y-2">
      <div className="text-[11px] text-muted">{value.length ? `${value.length} dept${value.length === 1 ? '' : 's'} selected` : 'No departments selected'}</div>
      <div className="flex flex-wrap gap-1.5">
        {depts.map((d) => {
          const on = value.includes(d.id);
          return (
            <button key={d.id} data-action="company.framework.control.toggleDept" onClick={() => onChange(on ? value.filter((x) => x !== d.id) : [...value, d.id])} className={clsx('rounded-sm border px-2 py-1 text-[11px]', on ? 'border-primary bg-primary-soft text-primary' : 'border-line text-head hover:bg-soft')}>
              {d.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StatusExplanation({ status }: { status: ControlStatus }) {
  const userId = useAuth((s) => s.userId);
  const byUser = useGuide((s) => s.byUser);
  if (!guideForUser(byUser, userId).on) return null;
  const note = CONTROL_STATUS_NOTES[status];
  if (!note) return null;
  return <span className="pl-4 text-[11px] font-normal text-muted">{note}</span>;
}

function ControlEditDrawer({ control, onClose }: { control: Control | null; onClose: () => void }) {
  const role = useAuth((st) => st.role);
  const [d, setD] = useState<Pick<Control, 'title' | 'status' | 'departments' | 'laws'> | null>(null);
  const [for_, setFor] = useState<string | null>(null);
  if (control && for_ !== control.id + control.updatedAt) {
    setFor(control.id + control.updatedAt);
    setD({ title: control.title, status: control.status, departments: control.departments, laws: control.laws });
  }
  const close = () => { setFor(null); onClose(); };
  const save = () => {
    const c = control!;
    const v = d!;
    const changes = [
      ...(v.title.trim() !== c.title ? [{ label: 'Business requirement', from: c.title, to: v.title.trim() }] : []),
      ...(v.status !== c.status ? [{ label: 'Status', from: c.status, to: v.status }] : []),
      ...(v.departments.join() !== c.departments.join() ? [{ label: 'Mapped departments', from: deptNames(c.departments).join(', ') || 'None', to: deptNames(v.departments).join(', ') || 'None' }] : []),
      ...(v.laws.join() !== c.laws.join() ? [{ label: 'Mapped regulations', from: c.laws.join(', ') || 'None', to: v.laws.join(', ') || 'None' }] : []),
    ];
    if (!changes.length) return close();
    const patch = { title: v.title.trim(), status: v.status, departments: v.departments, laws: v.laws, updatedAt: new Date().toISOString() };
    close();
    withApproval(
      { actionId: 'company.framework.control.edit', taskId: 'set-a-control-s-compliance-status-and-owner-departments', target: `control:${c.id}`, title: `Control ${c.id} status and owners`, changes, action: { kind: 'list.update', list: 'controls', id: c.id, patch } },
      () => {
        const all = useApp.getState().records.controls;
        useApp.getState().setRecords({ controls: all.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) });
        toast.success('Control updated', c.id);
      },
      'edit control',
    );
  };
  return (
    <Drawer
      open={!!control && !!d}
      title={control ? `Edit Control ${control.id}` : ''}
      subtitle={control?.subCategory}
      onClose={close}
      width={540}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button data-action="company.framework.control.edit" disabled={!d?.title.trim()} onClick={save}>{submitLabel(role, 'set-a-control-s-compliance-status-and-owner-departments', 'Save Changes')}</Button>
        </>
      }
    >
      {d && (
        <div className="space-y-5 text-xs">
          <Field label="Business Requirement">
            <Textarea rows={4} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </Field>
          <Section label="Current status">
            <div className="grid gap-1.5">
              {CONTROL_STATUSES.map((s) => (
                <button key={s} data-action="company.framework.control.setStatus" onClick={() => setD({ ...d, status: s })} className={clsx('flex flex-col items-start gap-0.5 rounded-sm border px-3 py-2 text-left text-xs', d.status === s ? 'border-primary bg-primary-soft font-semibold text-head' : 'border-line text-head hover:bg-soft')}>
                  <span className="flex items-center gap-2">
                    <span className={clsx('size-2 rounded-full', statusBar[s])} /> {s}
                  </span>
                  {FEATURES.selfServe && <StatusExplanation status={s} />}
                </button>
              ))}
            </div>
          </Section>
          <Section label="Mapped departments">
            <DeptPicker value={d.departments} onChange={(v) => setD({ ...d, departments: v })} />
            <GuideNote id="control.departments" />
          </Section>
          <Section label="Mapped regulations">
            <LawPicker value={d.laws} onChange={(v) => setD({ ...d, laws: v })} />
          </Section>
        </div>
      )}
    </Drawer>
  );
}

function AddControlDrawer({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (category: string) => void }) {
  const role = useAuth((st) => st.role);
  const controls = useApp((st) => st.records.controls);
  const [category, setCategory] = useState('');
  const [newCat, setNewCat] = useState('');
  const [title, setTitle] = useState('');
  const [laws, setLaws] = useState<string[]>([]);
  const cats = [...new Set([...CATEGORIES.map(([c]) => c), ...controls.map((c) => c.category)])];
  const close = () => { setCategory(''); setNewCat(''); setTitle(''); setLaws([]); onClose(); };
  const isNew = category === '__new';
  const cat = isNew ? newCat.trim() : category;
  const save = () => {
    const inCat = controls.filter((c) => c.category === cat);
    const no = inCat.length ? categoryNo(cat, controls) : Math.max(0, ...controls.map((c) => Number(c.id.split('.')[0]) || 0)) + 1;
    const nextSub = Math.max(0, ...inCat.map((c) => Number(c.id.split('.')[1]) || 0)) + 1;
    const req = title.trim();
    const short = req.length > 60 ? `${req.slice(0, 57).replace(/\s+\S*$/, '')}…` : req;
    const control: Control = { id: `${no}.${nextSub}.1`, title: req, category: cat, subCategory: `${no}.${nextSub} ${short}`, laws, status: 'Not Started', departments: [], applicability: 'Applicable', updatedAt: new Date().toISOString() };
    close();
    withApproval(
      {
        actionId: 'company.framework.control.add',
        taskId: 'add-or-delete-a-single-control', target: `control:${control.id}`, title: `Add control ${control.id} · ${short}`,
        changes: [{ label: 'Control', to: `${control.id} · ${req}` }, { label: 'Category', to: cat }, ...(laws.length ? [{ label: 'Mapped regulations', to: laws.join(', ') }] : [])],
        action: { kind: 'list.add', list: 'controls', item: control as unknown as { id: string } },
      },
      () => {
        useApp.getState().setRecords({ controls: [...useApp.getState().records.controls, control] });
        onAdded(cat);
        toast.success('Control added', `${control.id} · ${short}`);
      },
      'add control',
    );
  };
  return (
    <Drawer
      open={open}
      title="Add Control"
      subtitle="Define a new control in the framework"
      onClose={close}
      width={520}
      footer={
        <>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button data-action="company.framework.control.add" disabled={!cat || !title.trim()} onClick={save}>{submitLabel(role, 'add-or-delete-a-single-control', 'Save Control')}</Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <Field label="Category *">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">— select category —</option>
            {cats.map((c) => <option key={c} value={c}>{categoryNo(c, controls)}. {c}</option>)}
            <option value="__new">+ New category…</option>
          </Select>
        </Field>
        {isNew && (
          <Field label="New category name *">
            <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="e.g. Records of Processing" />
          </Field>
        )}
        <Field label="Business Requirement *">
          <Textarea rows={4} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Describe the control requirement…" />
        </Field>
        <Section label="Mapped regulations">
          <LawPicker value={laws} onChange={setLaws} />
        </Section>
      </div>
    </Drawer>
  );
}

export function FrameworkPage() {
  usePage('Framework Library', 'Control mapping & compliance');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [sub, setSub] = useState('');
  const [dept, setDept] = useState('');
  const [reg, setReg] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const controls = useApp((st) => st.records.controls);
  const depts = useApp((st) => st.records.departments);
  const setControls = (list: Control[]) => useApp.getState().setRecords({ controls: list });
  const role = useAuth((st) => st.role);
  const pendingControls = usePendingAdds<Control>('controls');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [viewing, setViewing] = useState<Control | null>(null);
  const [editing, setEditing] = useState<Control | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const sfx = (task: string) => (submitLabel(role, task, '') ? ' (submit for review)' : '');
  const toggleOpen = (k: string) => setOpen(open.includes(k) ? open.filter((x) => x !== k) : [...open, k]);

  const cats = useMemo(() => [...new Set(controls.map((c) => c.category))].sort((a, b) => categoryNo(a, controls) - categoryNo(b, controls)), [controls]);
  const subs = useMemo(() => [...new Set(controls.filter((c) => !category || c.category === category.replace(/^\d+\. /, '')).map((c) => c.subCategory))].sort((a, b) => byRef({ id: subNo(a) }, { id: subNo(b) })), [controls, category]);
  const catFilter = category.replace(/^\d+\. /, '');

  const filtered = useMemo(
    () =>
      controls
        .filter(
          (c) =>
            (!q || `${c.id} ${c.title} ${c.subCategory}`.toLowerCase().includes(q.toLowerCase())) &&
            (!status || c.status === status) &&
            (!catFilter || c.category === catFilter) &&
            (!sub || c.subCategory === sub) &&
            (!dept || c.departments.includes(depts.find((d) => d.name === dept)?.id ?? '')) &&
            (!reg || c.laws.includes(reg)),
        )
        .sort(byRef),
    [controls, q, status, catFilter, sub, dept, reg, depts],
  );
  const filtering = !!(q || status || category || sub || dept || reg);
  const clearAll = () => { setQ(''); setStatus(''); setCategory(''); setSub(''); setDept(''); setReg(''); };

  const count = (s: ControlStatus) => controls.filter((c) => c.status === s).length;

  const remove = (c: Control) =>
    withApproval(
      { actionId: 'company.framework.control.delete', taskId: 'add-or-delete-a-single-control', target: `control:${c.id}`, title: `Delete control ${c.id} · ${c.subCategory}`, changes: [{ label: 'Control', from: `${c.id} · ${c.title}`, to: 'Deleted' }], action: { kind: 'list.remove', list: 'controls', id: c.id } },
      () => {
        setControls(useApp.getState().records.controls.filter((x) => x.id !== c.id));
        toast.success('Control deleted', c.id);
      },
      'delete control',
    );

  const toggleScope = (c: Control) => {
    const to = c.inScope === false;
    withApproval(
      {
        actionId: 'company.framework.control.toggleScope',
        taskId: 'mark-a-control-in-scope-or-out-of-scope', target: `control:${c.id}`, title: `Mark control ${c.id} ${to ? 'in scope' : 'out of scope'}`,
        changes: [{ label: 'Scope', from: to ? 'Out of scope' : 'In scope', to: to ? 'In scope' : 'Out of scope' }],
        action: { kind: 'list.update', list: 'controls', id: c.id, patch: { inScope: to } },
      },
      () => {
        setControls(useApp.getState().records.controls.map((x) => (x.id === c.id ? { ...x, inScope: to } : x)));
        toast.success(to ? 'Control in scope' : 'Control out of scope', c.id);
      },
      'change control scope',
    );
  };

  return (
    <PageBody>
      <KpiStrip
        items={[
          { label: 'Total Controls', value: controls.length },
          { label: 'Compliant', value: count('Compliant'), tone: 'ok' },
          { label: 'Partially Compliant', value: count('Partially Compliant'), tone: 'warn' },
          { label: 'Non-Compliant', value: count('Non-Compliant'), tone: 'danger' },
          { label: 'Not Started', value: count('Not Started') },
        ]}
      />
      <div className="mt-6 mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="company.framework.controls.search" placeholder="Search controls…" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <FilterSelect data-action="company.framework.controls.filterStatus" label="Status" options={CONTROL_STATUSES} value={status} onChange={setStatus} className={clsx(status && 'border-primary text-primary')} />
        <FilterSelect data-action="company.framework.controls.filterCategory" label="Category" options={cats.map((c) => `${categoryNo(c, controls)}. ${c}`)} value={category} onChange={(v) => { setCategory(v); setSub(''); }} className={clsx('max-w-[220px]', category && 'border-primary text-primary')} />
        <FilterSelect data-action="company.framework.controls.filterSubCategory" label="Sub-Category" options={subs} value={sub} onChange={setSub} className={clsx('max-w-[240px]', sub && 'border-primary text-primary')} />
        <FilterSelect data-action="company.framework.controls.filterDepartment" label="Department" options={depts.map((d) => d.name)} value={dept} onChange={setDept} className={clsx(dept && 'border-primary text-primary')} />
        <FilterSelect data-action="company.framework.controls.filterRegulation" label="Regulation" options={[...FRAMEWORKS]} value={reg} onChange={setReg} className={clsx(reg && 'border-primary text-primary')} />
        {filtering && <button data-action="company.framework.controls.clearFilters" onClick={clearAll} className="text-[11px] font-medium text-primary hover:underline">Clear all</button>}
      </div>
      <div className="mb-4 flex items-center gap-3">
        <Count shown={filtered.length} total={controls.length} />
        <Menu
          label="Actions"
          actionId="company.framework.controls.actionsMenu"
          items={[
            {
              label: 'Export CSV',
              actionId: 'company.framework.controls.exportCsv',
              onClick: () =>
                withApproval(
                  { actionId: 'company.framework.controls.exportCsv', kind: 'export', target: 'framework:export', title: 'Export controls CSV', changes: [], action: { kind: 'pass.grant' } },
                  () => exportControls(filtered),
                  'export controls',
                ),
            },
            {
              label: 'Import Controls',
              actionId: 'company.framework.controls.importSpreadsheet',
              onClick: () => {
                if (modeFor(role, 'company.framework.controls.importSpreadsheet') === 'denied') return showForbidden('import controls');
                guard('control.importMaster', 'import controls', () => setUploading(true));
              },
            },
            {
              label: 'Import from Master DB',
              actionId: 'company.framework.controls.importMaster',
              onClick: () => {
                if (modeFor(role, 'company.framework.controls.importMaster') === 'denied') return showForbidden('import from master db');
                guard('control.importMaster', 'import from master db', () => setImporting(true));
              },
            },
            {
              label: 'Add Control',
              actionId: 'company.framework.control.add',
              onClick: () => {
                if (modeFor(role, 'company.framework.control.add') === 'denied') return showForbidden('add control');
                guard('control.add', 'add control', () => setAdding(true));
              },
            },
            { label: toggling ? 'Done toggling' : 'Toggle Controls', actionId: 'company.framework.controls.toggle', onClick: () => setToggling(!toggling) },
            {
              label: 'Wipe Framework',
              actionId: 'company.framework.controls.wipe',
              onClick: () => {
                if (modeFor(role, 'company.framework.controls.wipe') === 'denied') return showForbidden('wipe framework');
                setWiping(true);
              },
              danger: true,
            },
          ]}
        />
        <PassBadge actionId="company.framework.controls.exportCsv" target="framework:export" />
        {toggling && <span className="text-[11px] text-muted">Tick or untick controls to mark them in or out of scope.</span>}
      </div>
      {toggling && <GuideNote id="control.scope" />}

      <PendingBadge target="framework:wipe" className="mb-2" />
      {pendingControls.length > 0 && <Banner tone="amber" className="mb-3">{pendingControls.length} new control{pendingControls.length === 1 ? ' is' : 's are'} waiting for approval and will appear here once approved.</Banner>}
      <div className="overflow-hidden rounded-sm border border-hair bg-card">
        <div className="grid grid-cols-[48px_1fr_220px_130px] border-b border-hair bg-soft/60 px-4 py-2.5 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">
          <span>#</span>
          <span>Category</span>
          <span>Progress</span>
          <span className="text-right">Controls</span>
        </div>
        {cats.map((cat) => {
          const items = filtered.filter((c) => c.category === cat);
          if (!items.length) return null;
          const isOpen = filtering || open.includes(cat);
          const catSubs = [...new Set(items.map((c) => c.subCategory))];
          return (
            <Fragment key={cat}>
              <button data-action="company.framework.category.toggle" onClick={() => toggleOpen(cat)} className="grid w-full grid-cols-[48px_1fr_220px_130px] items-center border-b border-hair px-4 py-3 text-left text-xs hover:bg-soft/50">
                <span className="text-muted">{categoryNo(cat, controls)}</span>
                <span className="font-medium text-head">{cat}</span>
                <ProgressSegments controls={items} />
                <span className="flex items-center justify-end gap-2 text-muted">
                  {items.length} control{items.length === 1 ? '' : 's'} <ChevronDown size={14} className={clsx('transition-transform', isOpen && 'rotate-180')} />
                </span>
              </button>
              {isOpen &&
                catSubs.map((s) => {
                  const subItems = items.filter((c) => c.subCategory === s);
                  const subOpen = filtering || open.includes(s);
                  return (
                    <div key={s} className="border-b border-hair bg-page/60">
                      <button data-action="company.framework.subCategory.toggle" onClick={() => toggleOpen(s)} className="grid w-full grid-cols-[48px_70px_1fr_130px] items-center px-4 py-2.5 text-left text-xs hover:bg-soft/50">
                        <span />
                        <span className="font-mono text-[11px] text-muted">{subNo(s)}</span>
                        <span className="text-head">{subName(s)}</span>
                        <span className="flex items-center justify-end gap-2 text-muted">
                          {subItems.length} controls <ChevronDown size={13} className={clsx('transition-transform', subOpen && 'rotate-180')} />
                        </span>
                      </button>
                      {subOpen &&
                        subItems.map((c) => (
                          <div key={c.id} className={clsx('relative grid grid-cols-[48px_70px_1fr_170px_150px_130px_auto] items-center gap-2 border-t border-hair bg-card px-4 py-2.5 text-xs', c.inScope === false && 'opacity-60')}>
                            <span className={clsx('absolute top-0 bottom-0 left-[60px] w-[3px]', statusBar[c.status])} />
                            <span />
                            <span className="font-mono text-[11px] text-primary">{c.id}</span>
                            <button data-action="company.framework.control.view" onClick={() => setViewing(c)} className="truncate text-left text-head hover:text-primary" title={c.title}>
                              {c.title} <PendingBadge target={`control:${c.id}`} className="ml-1" />
                            </button>
                            <span className="truncate text-muted" title={c.laws.join(', ')}>{c.laws.length ? lawLabel(c.laws) : '—'}</span>
                            <span className="truncate text-muted">{deptNames(c.departments).join(', ') || 'Untagged'}</span>
                            <span className={clsx('text-right font-medium', statusColor[c.status])}>{c.status}</span>
                            <span className="flex items-center justify-end gap-1">
                              {toggling && (
                                <label className="flex cursor-pointer items-center gap-1 text-[11px] text-muted" title={`In scope${sfx('mark-a-control-in-scope-or-out-of-scope')}`}>
                                  <input type="checkbox" data-action="company.framework.control.toggleScope" className="accent-primary" aria-label={`In scope ${c.id}${sfx('mark-a-control-in-scope-or-out-of-scope')}`} checked={c.inScope !== false} onChange={() => toggleScope(c)} />
                                  In scope
                                </label>
                              )}
                              {!toggling && c.inScope === false && <span className="text-[11px] text-muted">Out of scope</span>}
                              <IconButton aria-label={`View ${c.id}`} data-action="company.framework.control.view" onClick={() => setViewing(c)}><Eye size={13} /></IconButton>
                              <IconButton aria-label={`Edit ${c.id}${sfx('set-a-control-s-compliance-status-and-owner-departments')}`} data-action="company.framework.control.edit" onClick={() => { if (modeFor(role, 'company.framework.control.edit') === 'denied') return showForbidden('edit control'); setEditing(c); }}><Pencil size={13} /></IconButton>
                              <IconButton aria-label={`Delete ${c.id}${sfx('add-or-delete-a-single-control')}`} data-action="company.framework.control.delete" className="hover:text-danger" onClick={() => remove(c)}><Trash2 size={13} /></IconButton>
                            </span>
                          </div>
                        ))}
                    </div>
                  );
                })}
            </Fragment>
          );
        })}
        {!filtered.length && <div className="py-10 text-center text-xs text-muted">No controls match these filters.</div>}
      </div>
      <ControlViewDrawer control={viewing ? controls.find((c) => c.id === viewing.id) ?? null : null} onClose={() => setViewing(null)} onEdit={() => { setEditing(controls.find((c) => c.id === viewing!.id) ?? null); setViewing(null); }} />
      <ControlEditDrawer control={editing} onClose={() => setEditing(null)} />
      <AddControlDrawer open={adding} onClose={() => setAdding(false)} onAdded={(cat) => setOpen((o) => [...o, cat])} />
      <FormModal
        open={uploading}
        title="Import Controls"
        description="Upload a spreadsheet of controls (.xlsx or .csv). The file from Actions › Export CSV, or a framework export from the live product, both work."
        submitLabel={submitLabel(role, 'import-framework-controls-spreadsheet-or-master-db', 'Import')}
        actionId="company.framework.controls.importSpreadsheet"
        fields={[{ key: 'file', label: 'Spreadsheet', required: true, type: 'file', accept: '.xlsx,.csv', hint: 'Needs at least Category and Business Requirement columns. Rows whose reference matches an existing control update it.' }]}
        onClose={() => setUploading(false)}
        onSubmit={async (v) => {
          setUploading(false);
          const ref = parseFileValue(v.file)!;
          let rows: string[][] = [];
          try {
            rows = await readSpreadsheet((await loadFile(ref.id))!, ref.name);
          } catch {
            return toast.error('Could not read the file', 'Use an .xlsx or .csv spreadsheet.');
          }
          const parsed = parseControlRows(rows, controls);
          if (!parsed) return toast.error('Missing columns', 'The first row must name at least Category and Business Requirement columns.');
          const { added, updated } = parsed;
          if (!added.length && !updated.length) return toast.info('Nothing to import', `${ref.name} has no rows with a category and business requirement.`);
          withApproval(
            {
              actionId: 'company.framework.controls.importSpreadsheet',
              taskId: 'import-framework-controls-spreadsheet-or-master-db', target: `control-import:${Date.now()}`, title: `Import controls from ${ref.name}`,
              changes: [{ label: 'Spreadsheet', to: ref.name }, { label: 'New controls', to: String(added.length) }, { label: 'Updated controls', to: String(updated.length) }],
              action: {
                kind: 'batch',
                actions: [
                  ...added.map((c) => ({ kind: 'list.add' as const, list: 'controls' as const, item: c as unknown as { id: string } })),
                  ...updated.map((c) => ({ kind: 'list.update' as const, list: 'controls' as const, id: c.id, patch: c as unknown as Record<string, unknown> })),
                ],
              },
            },
            () => {
              const cur = useApp.getState().records.controls;
              setControls([...cur.map((c) => updated.find((u) => u.id === c.id) ?? c), ...added]);
              toast.success('Import finished', `${added.length} added, ${updated.length} updated from ${ref.name}.`);
            },
            'import controls',
          );
        }}
      />
      <ImportMasterModal
        open={importing}
        existing={[...controls, ...pendingControls.map((p) => p.item)]}
        label={submitLabel(role, 'import-framework-controls-spreadsheet-or-master-db', 'Import Selected')}
        onClose={() => setImporting(false)}
        onImport={(picked) => {
          setImporting(false);
          withApproval(
            {
              actionId: 'company.framework.controls.importMaster',
              taskId: 'import-framework-controls-spreadsheet-or-master-db', target: `control-import:${Date.now()}`, title: `Import ${picked.length} control${picked.length === 1 ? '' : 's'} from Master DB`,
              changes: picked.map((c) => ({ label: c.id, to: c.title })),
              action: { kind: 'list.addMany', list: 'controls', items: picked as unknown as { id: string }[] },
            },
            () => {
              setControls([...useApp.getState().records.controls, ...picked]);
              toast.success(`${picked.length} control${picked.length === 1 ? '' : 's'} imported`);
            },
            'import from master db',
          );
        }}
      />
      <Modal
        open={wiping}
        title="Wipe the whole framework?"
        onClose={() => setWiping(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setWiping(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-action="company.framework.controls.wipe"
              onClick={() => {
                setWiping(false);
                withApproval(
                  {
                    actionId: 'company.framework.controls.wipe',
                    taskId: 'wipe-the-whole-framework', target: 'framework:wipe', title: `Wipe the framework (${controls.length} controls)`,
                    changes: [{ label: 'Controls', from: String(controls.length), to: '0' }], action: { kind: 'list.set', list: 'controls', items: [] },
                  },
                  () => {
                    setControls([]);
                    toast.success('Framework wiped');
                  },
                  'wipe framework',
                );
              }}
            >
              {submitLabel(role, 'wipe-the-whole-framework', 'Wipe framework')}
            </Button>
          </>
        }
      >
        <p className="text-xs text-head">All {controls.length} controls, their statuses and department tags will be removed. This cannot be undone.</p>
      </Modal>
    </PageBody>
  );
}

const STATUS_IN: Record<string, ControlStatus> = { not_started: 'Not Started', compliant: 'Compliant', non_compliant: 'Non-Compliant', partially_compliant: 'Partially Compliant', partial: 'Partially Compliant' };

/**
 * Reads a controls spreadsheet. Understands this prototype's Export CSV and the live product's framework export
 * (Control Category, Control Number, Control Description, Reference, Business Requirement, Status, one column per law).
 */
export function parseControlRows(rows: string[][], controls: Control[]): { added: Control[]; updated: Control[] } | null {
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n));
  const like = (...names: string[]) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const ci = {
    cat: col('control category', 'category'),
    subNo: col('control number'),
    subName: col('control description'),
    sub: col('sub-category'),
    ref: col('reference', 'control'),
    req: like('business requirement', 'requirement'),
    status: col('status'),
    laws: like('mapped regulations', 'regulation'),
    depts: like('owner departments', 'departments'),
  };
  if (ci.cat < 0 || ci.req < 0) return null;
  const lawCols = head.map((h, i) => [h, i] as const).filter(([h]) => FRAMEWORKS.some((l) => l.toLowerCase() === h)).map(([, i]) => i);
  const now = new Date().toISOString();
  const added: Control[] = [];
  const updated: Control[] = [];
  let cat = '';
  for (const r of rows.slice(1)) {
    cat = r[ci.cat]?.trim() || cat;
    const title = r[ci.req]?.trim();
    if (!cat || !title) continue;
    const rawStatus = (r[ci.status] ?? '').trim();
    const status = (CONTROL_STATUSES as string[]).includes(rawStatus) ? (rawStatus as ControlStatus) : STATUS_IN[rawStatus.toLowerCase()] ?? 'Not Started';
    const laws = [
      ...(ci.laws >= 0 && r[ci.laws] ? r[ci.laws]!.split(/[;,]/).map((x) => x.trim()).filter(Boolean) : []),
      ...lawCols.filter((i) => (r[i] ?? '').trim()).map((i) => FRAMEWORKS.find((l) => l.toLowerCase() === head[i])!),
    ];
    const departments = ci.depts >= 0 && r[ci.depts] ? r[ci.depts]!.split(/[;,]/).map((n) => n.trim()).map((n) => currentDepartments().find((d) => d.name.toLowerCase() === n.toLowerCase())?.id).filter((x): x is string => !!x) : undefined;
    const id = ci.ref >= 0 ? r[ci.ref]?.trim() ?? '' : '';
    const subCategory = ci.subNo >= 0 && r[ci.subNo] ? `${r[ci.subNo]!.trim()} ${r[ci.subName]?.trim() ?? ''}`.trim() : ci.sub >= 0 && r[ci.sub] ? r[ci.sub]!.trim() : '';
    const existing = id ? controls.find((c) => c.id === id) ?? added.find((c) => c.id === id) : undefined;
    if (existing && !added.includes(existing)) {
      updated.push({ ...existing, title, category: cat, status, laws: laws.length ? laws : existing.laws, departments: departments ?? existing.departments, subCategory: subCategory || existing.subCategory, updatedAt: now });
    } else if (!existing) {
      const all = [...controls, ...added];
      const inCat = all.filter((c) => c.category === cat);
      const no = inCat.length ? categoryNo(cat, all) : Math.max(0, ...all.map((c) => Number(c.id.split('.')[0]) || 0)) + 1;
      const nextSub = Math.max(0, ...inCat.map((c) => Number(c.id.split('.')[1]) || 0)) + 1;
      const newId = id || `${no}.${nextSub}.1`;
      added.push({ id: newId, title, category: cat, subCategory: subCategory || `${newId.split('.').slice(0, 2).join('.')} ${title.slice(0, 60)}`, laws, status, departments: departments ?? [], applicability: 'Applicable', updatedAt: now });
    }
  }
  return { added, updated };
}

/* ---------------- Import from Master DB ---------------- */
const MASTER: Omit<Control, 'updatedAt' | 'departments' | 'status'>[] = [
  { id: '1.5.1', category: "Governance, Accountability & DPO", subCategory: "1.5 Privacy steering committee", title: "A cross-functional privacy steering committee meets at a defined cadence and records its decisions.", laws: ["Indian DPDPA 2023", "Mexico LFPDPPP 2025"] },
  { id: '3.8.1', category: "Security Safeguards", subCategory: "3.8 Vulnerability and patch management", title: "Vulnerabilities in systems that process personal data are identified, prioritised and patched within defined timelines.", laws: ["Indian DPDPA 2023", "Indian DPDP Rules 2025", "California CCPA 2018"] },
  { id: '6.2.1', category: "Data Sharing & Disclosures", subCategory: "6.2 Data sharing agreements", title: "Sharing personal data with other controllers is governed by a written agreement setting out purpose, limits and safeguards.", laws: ["Indian DPDPA 2023", "California CPRA 2023", "Mexico LFPDPPP 2025"] },
  { id: '7.1.1', category: "Cross-Border Transfers", subCategory: "7.1 Transfer mapping", title: "All cross-border flows of personal data are mapped, with destination, recipient and data categories recorded.", laws: ["Indian DPDPA 2023", "Indian DPDP Rules 2025", "Mexico LFPDPPP 2025"] },
  { id: '7.3.1', category: "Cross-Border Transfers", subCategory: "7.3 Transfer impact assessment", title: "Transfers to higher-risk destinations are assessed for the laws and practices of the destination country before they start.", laws: ["Indian DPDPA 2023", "Mexico LFPDPPP 2025"] },
  { id: '12.1.1', category: "Cookies", subCategory: "12.1 Cookie inventory and classification", title: "All cookies and similar technologies are inventoried and classified as strictly necessary, functional, analytics or advertising.", laws: ["California CCPA 2018", "California CPRA 2023"] },
  { id: '13.1.1', category: "Behavioural & Online Tracking", subCategory: "13.1 Tracking technology inventory", title: "Pixels, SDKs and other tracking technologies on websites and apps are inventoried with their purpose and recipients.", laws: ["California CCPA 2018", "California CPRA 2023"] },
  { id: '17.4.1', category: "Training & Awareness", subCategory: "17.4 Training effectiveness measurement", title: "Completion and assessment results are tracked, and training is updated where results show gaps.", laws: ["Indian DPDPA 2023", "Indian DPDP Rules 2025"] },
  { id: '18.3.1', category: "Lawful Basis & Purpose Limitation", subCategory: "18.3 Legitimate interest assessments", title: "Where legitimate interest or legitimate use is relied on, a documented balancing assessment is completed.", laws: ["Indian DPDPA 2023", "Mexico LFPDPPP 2025", "California CPRA 2023"] },
  { id: '19.6.1', category: "Consent Management", subCategory: "19.6 Consent refresh", title: "Consent is refreshed when purposes change materially or at a defined interval where the law requires it.", laws: ["Indian DPDPA 2023", "Indian DPDP Rules 2025", "California CPRA 2023"] },
  { id: '22.7.1', category: "Data Subject Rights", subCategory: "22.7 Right to restrict processing", title: "Data principals can ask for processing of their data to be restricted, and the restriction is applied across systems.", laws: ["Mexico LFPDPPP 2025", "Indian DPDPA 2023"] },
];

function ImportMasterModal({ open, existing, label, onClose, onImport }: { open: boolean; existing: Control[]; label: string; onClose: () => void; onImport: (c: Control[]) => void }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const available = MASTER.filter((m) => !existing.some((c) => c.id === m.id));
  const shown = available.filter((m) => `${m.id} ${m.title} ${m.category}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  const close = () => {
    setPicked([]);
    setQ('');
    onClose();
  };
  return (
    <Modal
      open={open}
      title="Import from Master DB"
      onClose={close}
      width={600}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            data-action="company.framework.controls.importMaster"
            disabled={!picked.length}
            onClick={() => {
              onImport(available.filter((m) => picked.includes(m.id)).map((m) => ({ ...m, status: 'Not Started', departments: [], applicability: 'Applicable', updatedAt: new Date().toISOString() })));
              setPicked([]);
              setQ('');
            }}
          >
            {label} ({picked.length})
          </Button>
        </>
      }
    >
      <SearchInput data-action="company.framework.master.search" placeholder="Search master controls..." value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-80 divide-y divide-hair overflow-y-auto rounded-sm border border-hair">
        {shown.map((m) => (
          <label key={m.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 text-xs hover:bg-soft/50">
            <input type="checkbox" className="mt-0.5 accent-primary" checked={picked.includes(m.id)} onChange={() => toggle(m.id)} />
            <div>
              <div className="text-head">
                <span className="mr-2 font-mono text-[11px] text-muted">{m.id}</span>
                {m.title}
              </div>
              <div className="text-[11px] text-muted">
                {m.category} · {lawLabel(m.laws)}
              </div>
            </div>
          </label>
        ))}
        {!shown.length && <div className="py-8 text-center text-xs text-muted">{available.length ? 'No matches.' : 'Everything in the master DB is already imported.'}</div>}
      </div>
    </Modal>
  );
}
