/**
 * Department › Discovery › Element Lineage and Data Flow Diagrams.
 * Both are built from the department's business processes and their Personal Data Inventory,
 * so they change as soon as a record is edited.
 */
import { Fragment, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, Download, GitBranch, Info, Maximize2, Minus, Plus, Search } from 'lucide-react';
import { Banner, Button, Card, Drawer, EmptyState, FilterSelect, Pill, SearchInput, Select } from '../../../components/ui';
import { useApp } from '../../../store/app';
import { deptById } from '../../../mock/companies';
import { categoryOf, emptyRopa, type RopaRecord } from '../../../mock/ropa';
import type { BusinessProcess } from '../../../mock/records';
import { exportCsv, exportPdf } from '../../../lib/files';
import { withApproval } from '../../../approvals/run';

const NOT_FILLED = 'Not filled in';
const NOT_TRACKED = 'Not tracked yet';

/** One element as handled by one process. */
export interface ElementUse {
  element: string;
  category: string;
  process: BusinessProcess;
  ropa: RopaRecord;
  subjects: string[];
  source: string;
  mode: string;
  purpose: string;
  legalBasis: string;
  storage: string;
  retention: string;
  deletion: string;
  encRest: string;
  encTransit: string;
  encrypted: boolean;
  internal: string[];
  vendors: string[];
  crossBorder: string[];
  evidenced: boolean;
}

const deptName = (id: string) => deptById(id)?.name ?? id;

export function useDeptLineage(deptId: string) {
  const processes = useApp((s) => s.processes);
  const ropas = useApp((s) => s.records.ropa);
  return useMemo(() => {
    const uses: ElementUse[] = [];
    for (const p of processes.filter((x) => x.department === deptId)) {
      const r = ropas.find((x) => x.id === p.id) ?? emptyRopa(p.id);
      for (const el of r.elements) {
        const inv = r.inventory[el] ?? {};
        const st = r.storage.find((s) => s.elements.includes(el));
        uses.push({
          element: el,
          category: categoryOf(el),
          process: p,
          ropa: r,
          subjects: inv.subjects?.length ? inv.subjects : r.subjectCategories,
          source: inv.source || r.sources[0] || '',
          mode: r.modes[0] ?? '',
          purpose: inv.purpose || r.purpose,
          legalBasis: inv.legalBasis || Object.values(r.legalBasis)[0] || '',
          storage: inv.storage || st?.name || '',
          retention: inv.retention || (st?.period ? `${st.period} ${st.unit}` : st ? 'No rule' : ''),
          deletion: st?.mechanism && st.mechanism !== 'Not defined' ? st.mechanism : '',
          encRest: inv.encRest || r.security.encRest,
          encTransit: inv.encTransit || r.security.encTransit,
          encrypted: r.security.encryptedElements.includes(el),
          internal: r.interDept.enabled === 'Yes' && (!r.interDept.elements.length || r.interDept.elements.includes(el)) ? r.interDept.departments.map(deptName) : [],
          vendors: r.vendorTransfer.enabled === 'Yes' ? r.vendorTransfer.vendors.filter((v) => v.elements.includes(el)).map((v) => v.vendor) : [],
          crossBorder: r.crossBorder.enabled === 'Yes' && r.crossBorder.elements.includes(el) ? r.crossBorder.countries : [],
          evidenced: inv.status === 'Yes',
        });
      }
    }
    const elements = [...new Set(uses.map((u) => u.element))];
    const subjects = [...new Set(uses.flatMap((u) => u.subjects))];
    const stores = [...new Set(uses.map((u) => u.storage).filter(Boolean))];
    const procs = [...new Set(uses.map((u) => u.process.id))].map((id) => processes.find((p) => p.id === id)!);
    const internal = [...new Set(uses.flatMap((u) => u.internal))];
    const external = [...new Set(uses.flatMap((u) => u.vendors))];
    return { uses, elements, subjects, stores, procs, internal, external };
  }, [processes, ropas, deptId]);
}

const show = (v: string) => (v ? v : <span className="text-muted italic">{NOT_FILLED}</span>);
const enc = (u: ElementUse) => `At rest ${u.encRest || 'Unknown'}, In transit ${u.encTransit || 'Unknown'}`;

function NoData() {
  return <EmptyState className="mt-6" icon={<GitBranch size={20} />} title="No processes with data in this scope" body="Add data elements, storage or transfers to a business process first." />;
}

/* ============================== Element Lineage ============================== */

export function ElementLineageTab({ deptId }: { deptId: string }) {
  const L = useDeptLineage(deptId);
  const [q, setQ] = useState('');
  const [view, setView] = useState<'subject' | 'stage'>('subject');
  const [subject, setSubject] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const [details, setDetails] = useState(false);
  const [catalogue, setCatalogue] = useState<string | null>(null);
  const [flowOf, setFlowOf] = useState<string | null>(null);
  if (!L.uses.length) return <NoData />;

  const els = L.elements.filter((e) => e.toLowerCase().includes(q.toLowerCase()) && (!subject || L.uses.some((u) => u.element === e && u.subjects.includes(subject))));
  const usesOf = (e: string) => L.uses.filter((u) => u.element === e && (!subject || u.subjects.includes(subject)));
  const allOpen = els.length > 0 && els.every((e) => open.includes(e));
  const dept = deptName(deptId);

  const rows = () =>
    L.uses.flatMap((u) => u.subjects.map((s) => [u.element, u.category, s, u.process.name, u.retention || NOT_FILLED, u.storage || NOT_FILLED, enc(u), u.deletion || NOT_FILLED, `${dept}, ${u.process.owner || NOT_FILLED}`]));

  const CHIPS: [string, string, number][] = [
    ['elements', 'Data elements', L.elements.length],
    ['subjects', 'Data subjects', L.subjects.length],
    ['stores', 'Storage systems', L.stores.length],
    ['processes', 'Processes', L.procs.length],
    ['internal', 'Internal departments', L.internal.length],
    ['external', 'External recipients', L.external.length],
  ];

  return (
    <div className="mt-6 space-y-4">
      <Banner icon={<Info size={14} />}>
        <div className="flex items-start justify-between gap-4">
          <span>Built from the business processes and their Personal Data Inventory.</span>
          <button data-action="dept.discovery.lineage.toggleDetails" className="shrink-0 font-medium text-primary hover:underline" onClick={() => setDetails(!details)}>{details ? 'Hide details' : 'Details'}</button>
        </div>
        {details && (
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px]">
            <li><b>{NOT_FILLED}</b>: the field is empty on the business process.</li>
            <li><b>{NOT_TRACKED}</b>: the value isn't recorded anywhere yet.</li>
            <li>Dashed cells in the lifecycle view aren't evidenced yet (the inventory entry isn't marked complete).</li>
          </ul>
        )}
      </Banner>

      <Card className="p-4">
        <div className="mb-2 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Catalogue</div>
        <div className="flex flex-wrap gap-2">
          {CHIPS.map(([k, label, n]) => (
            <button key={k} data-action="dept.discovery.lineage.selectCatalogue" onClick={() => setCatalogue(catalogue === k ? null : k)} className={clsx('rounded-sm border px-2.5 py-1 text-[11px]', catalogue === k ? 'border-primary bg-primary-soft text-primary' : 'border-line text-head hover:bg-soft')}>
              {label} <b className="ml-1">{n}</b>
            </button>
          ))}
        </div>
        {catalogue && <CatalogueTable kind={catalogue} L={L} />}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput data-action="dept.discovery.lineage.search" placeholder="Search elements..." value={q} onChange={(e) => setQ(e.target.value)} className="w-56" />
        <Button variant="outline" size="sm" data-action="dept.discovery.lineage.toggleAll" onClick={() => setOpen(allOpen ? [] : els)}>{allOpen ? 'Collapse all' : 'Expand all'}</Button>
        <div className="flex overflow-hidden rounded-sm border border-line text-[11px]">
          {(['subject', 'stage'] as const).map((v) => (
            <button key={v} data-action="dept.discovery.lineage.switchGroupBy" onClick={() => setView(v)} className={clsx('px-2.5 py-1.5', view === v ? 'bg-primary text-white' : 'text-head hover:bg-soft')}>
              {v === 'subject' ? 'By data subject' : 'By lifecycle stage'}
            </button>
          ))}
        </div>
        <FilterSelect data-action="dept.discovery.lineage.filterSubject" label="Data subject" options={L.subjects} value={subject} onChange={setSubject} />
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          data-action="dept.discovery.lineage.exportPdf"
          onClick={() =>
            withApproval(
              { actionId: 'dept.discovery.lineage.exportPdf', kind: 'export', target: `dept-lineage-pdf:${deptId}`, title: `Export element lineage PDF (${dept})`, changes: [], action: { kind: 'pass.grant' } },
              () => exportPdf(`Element lineage - ${dept}.pdf`, `Element lineage · ${dept}`, rows().map((r) => r.join(' · '))),
              'export element lineage PDF',
            )
          }
        >
          <Download size={13} /> Export PDF
        </Button>
        <Button
          variant="outline"
          size="sm"
          data-action="dept.discovery.lineage.exportCsv"
          onClick={() =>
            withApproval(
              { actionId: 'dept.discovery.lineage.exportCsv', kind: 'export', target: `dept-lineage-csv:${deptId}`, title: `Export element lineage CSV (${dept})`, changes: [], action: { kind: 'pass.grant' } },
              () => exportCsv(`Element lineage - ${dept}.csv`, [['Data element', 'Category', 'Data subject', 'Process', 'Retention cycle', 'Storage location', 'Encryption', 'Deletion mechanism', 'Department owner'], ...rows()]),
              'export element lineage CSV',
            )
          }
        >
          <Download size={13} /> Export CSV
        </Button>
      </div>

      {view === 'subject' ? (
        <div className="overflow-hidden rounded-sm border border-hair bg-card">
          {els.map((e) => {
            const us = usesOf(e);
            const subs = [...new Set(us.flatMap((u) => u.subjects))].filter((s) => !subject || s === subject);
            const isOpen = open.includes(e);
            return (
              <div key={e} className="border-b border-hair last:border-0">
                <div className="flex items-center gap-3 px-4 py-2.5 text-xs">
                  <button data-action="dept.discovery.lineage.toggleElement" onClick={() => setOpen(isOpen ? open.filter((x) => x !== e) : [...open, e])} className="flex flex-1 items-center gap-2 text-left">
                    {isOpen ? <ChevronDown size={14} className="text-muted" /> : <ChevronRight size={14} className="text-muted" />}
                    <span className="font-medium text-head">{e}</span>
                    <span className="text-muted">· {subs.length} data subject{subs.length === 1 ? '' : 's'} · {new Set(us.map((u) => u.process.id)).size} process{new Set(us.map((u) => u.process.id)).size === 1 ? '' : 'es'}</span>
                    <Pill className="ml-1">{us[0]!.category}</Pill>
                  </button>
                  <Button size="sm" variant="outline" data-action="dept.discovery.lineage.openElementFlow" onClick={() => setFlowOf(e)}><GitBranch size={12} /> Lineage</Button>
                </div>
                {isOpen &&
                  subs.map((s) => (
                    <div key={s} className="border-t border-hair bg-page/60 px-4 py-3 pl-10">
                      <div className="mb-2 text-[11px] font-semibold text-head">{s}</div>
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="text-left text-[10px] tracking-[0.05em] text-muted uppercase">
                            {['Process', 'Retention Cycle', 'Storage Location', 'Encryption', 'Deletion Mechanism', 'Department Owner'].map((h) => <th key={h} className="pb-1 font-semibold">{h}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {us.filter((u) => u.subjects.includes(s)).map((u) => (
                            <tr key={u.process.id} className="border-t border-hair">
                              <td className="py-1.5 text-head">{u.process.name}</td>
                              <td>{show(u.retention)}</td>
                              <td>{show(u.storage)}</td>
                              <td>{enc(u)}</td>
                              <td>{show(u.deletion)}</td>
                              <td>{dept}, {u.process.owner || <span className="text-muted italic">{NOT_FILLED}</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
              </div>
            );
          })}
          {!els.length && <div className="py-8 text-center text-xs text-muted">No elements match.</div>}
        </div>
      ) : (
        <StageMatrix els={els} usesOf={usesOf} />
      )}

      <ElementFlowDrawer element={flowOf} uses={flowOf ? usesOf(flowOf) : []} onClose={() => setFlowOf(null)} />
    </div>
  );
}

function CatalogueTable({ kind, L }: { kind: string; L: ReturnType<typeof useDeptLineage> }) {
  const head = 'pb-1 text-left text-[10px] font-semibold tracking-[0.05em] text-muted uppercase';
  if (kind === 'elements')
    return (
      <table className="mt-3 w-full text-[11px]">
        <thead><tr>{['Data Element', 'Category', 'Data Subjects', 'Processes', 'Systems'].map((h) => <th key={h} className={head}>{h}</th>)}</tr></thead>
        <tbody>
          {L.elements.map((e) => {
            const us = L.uses.filter((u) => u.element === e);
            return (
              <tr key={e} className="border-t border-hair">
                <td className="py-1.5 font-medium text-head">{e}</td>
                <td>{us[0]!.category}</td>
                <td>{[...new Set(us.flatMap((u) => u.subjects))].join(', ')}</td>
                <td>{[...new Set(us.map((u) => u.process.name))].join(', ')}</td>
                <td>{[...new Set(us.map((u) => u.storage).filter(Boolean))].join(', ') || <span className="text-muted italic">{NOT_TRACKED}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  const items = kind === 'subjects' ? L.subjects : kind === 'stores' ? L.stores : kind === 'processes' ? L.procs.map((p) => p.name) : kind === 'internal' ? L.internal : L.external;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {items.length ? items.map((i) => <Pill key={i} tone="blue">{i}</Pill>) : <span className="text-[11px] text-muted italic">{NOT_TRACKED}</span>}
    </div>
  );
}

const STAGES = ['Collection', 'Storage', 'Use & Processing', 'Sharing & Transfer', 'Retention & Deletion'] as const;
const stageText = (u: ElementUse, s: (typeof STAGES)[number]) =>
  s === 'Collection' ? [u.source, u.mode].filter(Boolean).join(' · ')
  : s === 'Storage' ? u.storage
  : s === 'Use & Processing' ? `${u.process.name}${u.legalBasis ? ` · ${u.legalBasis}` : ''}`
  : s === 'Sharing & Transfer' ? [...u.internal, ...u.vendors, ...u.crossBorder].join(', ')
  : [u.retention, u.deletion].filter(Boolean).join(' · ');

function StageMatrix({ els, usesOf }: { els: string[]; usesOf: (e: string) => ElementUse[] }) {
  return (
    <div className="overflow-x-auto rounded-sm border border-hair bg-card">
      <table className="min-w-[1000px] text-[11px]">
        <thead>
          <tr className="border-b border-hair bg-soft/60 text-left text-[10px] tracking-[0.05em] text-muted uppercase">
            <th className="px-3 py-2 font-semibold">Data Element</th>
            {STAGES.map((s) => <th key={s} className="px-3 py-2 font-semibold">{s}</th>)}
          </tr>
        </thead>
        <tbody>
          {els.map((e) => {
            const us = usesOf(e);
            return (
              <tr key={e} className="border-b border-hair align-top last:border-0">
                <td className="px-3 py-2 font-medium text-head">{e}</td>
                {STAGES.map((s) => (
                  <td key={s} className="px-2 py-2">
                    <div className="space-y-1">
                      {us.map((u) => {
                        const t = stageText(u, s);
                        return (
                          <div key={u.process.id} className={clsx('rounded-sm border px-2 py-1', u.evidenced ? 'border-line bg-card' : 'border-dashed border-line bg-page')}>
                            {t || <span className="text-muted italic">{s === 'Sharing & Transfer' ? 'Not shared' : NOT_FILLED}</span>}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-hair px-3 py-2 text-[10.5px] text-muted">Dashed = not yet evidenced</p>
    </div>
  );
}

/* ---------- Element flow (shared by both tabs) ---------- */

type NodeKind = 'form' | 'upstream' | 'storage' | 'process' | 'internal' | 'third';
const KIND_STYLE: Record<NodeKind, { label: string; cls: string; dot: string }> = {
  form: { label: 'Form / screen', cls: 'border-blue-300 bg-blue-50 text-blue-900', dot: 'bg-blue-500' },
  upstream: { label: 'From another process', cls: 'border-green-300 bg-green-50 text-green-900', dot: 'bg-green-500' },
  storage: { label: 'Storage', cls: 'border-indigo-300 bg-indigo-50 text-indigo-900', dot: 'bg-indigo-500' },
  process: { label: 'Process', cls: 'border-purple-300 bg-purple-50 text-purple-900', dot: 'bg-purple-500' },
  internal: { label: 'Internal department', cls: 'border-teal-300 bg-teal-50 text-teal-900', dot: 'bg-teal-500' },
  third: { label: 'Third party', cls: 'border-orange-300 bg-orange-50 text-orange-900', dot: 'bg-orange-500' },
};

export function Legend() {
  return (
    <div className="flex flex-wrap gap-3 text-[10.5px] text-muted">
      {(Object.keys(KIND_STYLE) as NodeKind[]).map((k) => (
        <span key={k} className="flex items-center gap-1.5"><span className={clsx('size-2.5 rounded-sm', KIND_STYLE[k].dot)} /> {KIND_STYLE[k].label}</span>
      ))}
    </div>
  );
}

function NodeCard({ kind, title, sub, active, dim, onClick, extra }: { kind: NodeKind; title: string; sub?: string; active?: boolean; dim?: boolean; onClick?: () => void; extra?: React.ReactNode }) {
  return (
    <div onClick={onClick} className={clsx('rounded-sm border px-2.5 py-2 text-[11px] transition', KIND_STYLE[kind].cls, onClick && 'cursor-pointer hover:shadow-sm', active && 'ring-2 ring-primary', dim && 'opacity-35')}>
      <div className="font-medium">{title}</div>
      {sub && <div className="mt-0.5 text-[10px] opacity-75">{sub}</div>}
      {extra}
    </div>
  );
}

function sourceNode(u: ElementUse): { kind: NodeKind; title: string; sub: string } {
  return u.ropa.receivedFrom && /department/i.test(u.source) ? { kind: 'upstream', title: u.ropa.receivedFrom, sub: 'From another process' } : { kind: 'form', title: u.mode || u.source || NOT_FILLED, sub: u.source || NOT_FILLED };
}

function ElementFlowDrawer({ element, uses, onClose }: { element: string | null; uses: ElementUse[]; onClose: () => void }) {
  const [pid, setPid] = useState<string | null>(null);
  const u = uses.find((x) => x.process.id === pid) ?? uses[0];
  return (
    <Drawer open={!!element} title={`Element flow · ${element ?? ''}`} subtitle={u ? `${u.category} · ${uses.length} process${uses.length === 1 ? '' : 'es'}` : undefined} onClose={() => { setPid(null); onClose(); }} width={560}>
      {u && (
        <div className="space-y-4 text-xs">
          {uses.length > 1 && (
            <Select value={u.process.id} onChange={(e) => setPid(e.target.value)}>
              {uses.map((x) => <option key={x.process.id} value={x.process.id}>{x.process.name}</option>)}
            </Select>
          )}
          <FlowChain u={u} />
          <div className="space-y-2 rounded-sm border border-hair p-3">
            {[
              ['Purpose', u.purpose],
              ['Legal basis', u.legalBasis],
              ['Inter-departmental transfer', u.internal.join(', ') || (u.ropa.interDept.enabled === 'No' ? 'No' : '')],
              ['Third-party transfer', u.vendors.join(', ') || (u.ropa.vendorTransfer.enabled === 'No' ? 'No' : '')],
              ['Cross-border', u.crossBorder.join(', ') || (u.ropa.crossBorder.enabled === 'No' ? 'No' : '')],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[170px_1fr] gap-2">
                <span className="text-muted">{k}</span>
                <span className="text-head">{show(v!)}</span>
              </div>
            ))}
          </div>
          <Legend />
        </div>
      )}
    </Drawer>
  );
}

function FlowChain({ u, selected, onPick }: { u: ElementUse; selected?: string; onPick?: (k: string) => void }) {
  const src = sourceNode(u);
  const cols: { key: string; kind: NodeKind; title: string; sub?: string }[][] = [
    [{ key: 'src', ...src }],
    [{ key: 'proc', kind: 'process', title: u.process.name, sub: u.purpose ? u.purpose.slice(0, 60) + (u.purpose.length > 60 ? '…' : '') : NOT_FILLED }],
    [{ key: 'store', kind: 'storage', title: u.storage || NOT_TRACKED, sub: u.retention ? `Retention: ${u.retention}` : undefined }],
    [
      ...u.internal.map((d) => ({ key: `int-${d}`, kind: 'internal' as const, title: d, sub: 'Internal department' })),
      ...u.vendors.map((v) => ({ key: `ven-${v}`, kind: 'third' as const, title: v, sub: 'Third party' })),
      ...u.crossBorder.map((c) => ({ key: `cb-${c}`, kind: 'third' as const, title: c, sub: 'Cross-border' })),
    ],
  ];
  return (
    <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
      {cols.map((col, i) => (
        <Fragment key={i}>
          {i > 0 && <div className="flex items-center text-muted">→</div>}
          <div className="flex min-w-[130px] flex-1 flex-col justify-center gap-1.5">
            {col.length ? col.map((n) => <NodeCard key={n.key} kind={n.kind} title={n.title} sub={n.sub} active={selected === n.key} onClick={onPick ? () => onPick(n.key) : undefined} />) : <div className="rounded-sm border border-dashed border-line px-2 py-2 text-center text-[10.5px] text-muted">Not shared</div>}
          </div>
        </Fragment>
      ))}
    </div>
  );
}

/* ============================== Data Flow Diagrams ============================== */

export function DataFlowTab({ deptId }: { deptId: string }) {
  const L = useDeptLineage(deptId);
  const [view, setView] = useState<'high' | 'lifecycle' | 'element'>('high');
  if (!L.uses.length) return <NoData />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex overflow-hidden rounded-sm border border-line text-[11px]">
          {([['high', 'High-level diagram'], ['lifecycle', 'Lifecycle'], ['element', 'Element flow']] as const).map(([k, l]) => (
            <button key={k} data-action="dept.discovery.dfd.switchView" onClick={() => setView(k)} className={clsx('px-3 py-1.5', view === k ? 'bg-primary text-white' : 'text-head hover:bg-soft')}>{l}</button>
          ))}
        </div>
        <Legend />
      </div>
      {view === 'high' && <HighLevel L={L} />}
      {view === 'lifecycle' && <Lifecycle L={L} />}
      {view === 'element' && <ElementFlowView L={L} />}
    </div>
  );
}

function HighLevel({ L }: { L: ReturnType<typeof useDeptLineage> }) {
  const [q, setQ] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const uses = L.uses.filter((u) => !subjects.length || u.subjects.some((s) => subjects.includes(s)));
  const procs = L.procs.filter((p) => uses.some((u) => u.process.id === p.id));
  const match = (t: string) => !q || t.toLowerCase().includes(q.toLowerCase());
  const linked = (u: ElementUse) => !focus || [u.process.id, `s:${u.storage}`, ...u.internal.map((d) => `i:${d}`), ...u.vendors.map((v) => `v:${v}`), `src:${sourceNode(u).title}`].includes(focus);
  const kpis: [string, number][] = [
    ['Selected data elements', new Set(uses.map((u) => u.element)).size],
    ['Captured PDI subjects', new Set(uses.flatMap((u) => u.subjects)).size],
    ['Business processes', procs.length],
    ['Storage systems', new Set(uses.map((u) => u.storage).filter(Boolean)).size],
    ['Sent to departments', new Set(uses.flatMap((u) => u.internal)).size],
    ['External recipients', new Set(uses.flatMap((u) => u.vendors)).size],
  ];
  const col = (title: string, items: { key: string; kind: NodeKind; title: string; sub?: string; uses: ElementUse[]; extra?: React.ReactNode }[]) => (
    <div className="flex min-w-[170px] flex-1 flex-col gap-2">
      <div className="text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{title}</div>
      {items.length ? items.map((n) => (
        <NodeCard key={n.key} kind={n.kind} title={n.title} sub={n.sub} extra={n.extra} active={focus === n.key} dim={!match(n.title) || (!!focus && !n.uses.some(linked))} onClick={() => setFocus(focus === n.key ? null : n.key)} />
      )) : <div className="rounded-sm border border-dashed border-line px-2 py-3 text-center text-[10.5px] text-muted">None</div>}
    </div>
  );
  const by = <T,>(keyOf: (u: ElementUse) => T[]) => {
    const m = new Map<T, ElementUse[]>();
    uses.forEach((u) => keyOf(u).forEach((k) => m.set(k, [...(m.get(k) ?? []), u])));
    return [...m.entries()];
  };
  return (
    <>
      <div className="grid grid-cols-6 gap-2">
        {kpis.map(([l, n]) => (
          <Card key={l} className="p-3">
            <div className="text-[10px] font-medium tracking-[0.05em] text-muted uppercase">{l}</div>
            <div className="mt-1 text-lg font-semibold text-head">{n}</div>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput data-action="dept.discovery.dfd.search" placeholder="Search process, store or recipient" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        {L.subjects.map((s) => (
          <button key={s} data-action="dept.discovery.dfd.filterSubject" onClick={() => setSubjects(subjects.includes(s) ? subjects.filter((x) => x !== s) : [...subjects, s])} className={clsx('rounded-full border px-2.5 py-1 text-[11px]', subjects.includes(s) ? 'border-primary bg-primary-soft text-primary' : 'border-line text-head hover:bg-soft')}>{s}</button>
        ))}
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="outline" data-action="dept.discovery.dfd.zoomOut" aria-label="Zoom out" onClick={() => setZoom(Math.max(0.6, zoom - 0.1))}><Minus size={12} /></Button>
          <span className="w-10 text-center text-[11px] text-muted">{Math.round(zoom * 100)}%</span>
          <Button size="sm" variant="outline" data-action="dept.discovery.dfd.zoomIn" aria-label="Zoom in" onClick={() => setZoom(Math.min(1.6, zoom + 0.1))}><Plus size={12} /></Button>
          <Button size="sm" variant="outline" data-action="dept.discovery.dfd.zoomFit" aria-label="Fit" onClick={() => setZoom(1)}><Maximize2 size={12} /></Button>
        </div>
      </div>
      <Card className="overflow-auto p-4">
        <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left', width: `${100 / zoom}%` }}>
          <div className="flex items-start gap-3">
            {col('Sources', by((u) => [sourceNode(u).title]).map(([t, us]) => ({ key: `src:${t}`, kind: sourceNode(us[0]!).kind, title: t, sub: sourceNode(us[0]!).sub, uses: us })))}
            <div className="pt-8 text-muted">→</div>
            {col('Business processes', procs.map((p) => {
              const us = uses.filter((u) => u.process.id === p.id);
              const isOpen = expanded.includes(p.id);
              return {
                key: p.id, kind: 'process' as const, title: p.name, sub: `${us.length} element${us.length === 1 ? '' : 's'}`, uses: us,
                extra: (
                  <div className="mt-1">
                    <button data-action="dept.discovery.dfd.toggleProcessElements" aria-label={`${isOpen ? 'Hide' : 'Show'} elements of ${p.name}`} onClick={(e) => { e.stopPropagation(); setExpanded(isOpen ? expanded.filter((x) => x !== p.id) : [...expanded, p.id]); }} className="flex items-center gap-1 text-[10px] font-medium">
                      {isOpen ? <Minus size={10} /> : <Plus size={10} />} {isOpen ? 'Hide elements' : 'Elements'}
                    </button>
                    {isOpen && <div className="mt-1 flex flex-wrap gap-1">{us.map((u) => <span key={u.element} className="rounded-sm bg-white/70 px-1 text-[10px]">{u.element}</span>)}</div>}
                  </div>
                ),
              };
            }))}
            <div className="pt-8 text-muted">→</div>
            {col('Storage', by((u) => (u.storage ? [u.storage] : [])).map(([t, us]) => ({ key: `s:${t}`, kind: 'storage' as const, title: t, sub: `${new Set(us.map((u) => u.element)).size} elements`, uses: us })))}
            <div className="pt-8 text-muted">→</div>
            {col('Recipients', [
              ...by((u) => u.internal).map(([t, us]) => ({ key: `i:${t}`, kind: 'internal' as const, title: t, sub: 'Internal department', uses: us })),
              ...by((u) => u.vendors).map(([t, us]) => ({ key: `v:${t}`, kind: 'third' as const, title: t, sub: 'Third party', uses: us })),
            ])}
          </div>
        </div>
      </Card>
      <p className="text-[11px] text-muted">Click a card to trace what flows through it. Click it again to clear.</p>
    </>
  );
}

function Lifecycle({ L }: { L: ReturnType<typeof useDeptLineage> }) {
  const [pid, setPid] = useState(L.procs[0]!.id);
  const uses = L.uses.filter((u) => u.process.id === pid);
  const cols: [string, NodeKind, (u: ElementUse) => string[]][] = [
    ['Collection', 'form', (u) => [sourceNode(u).title]],
    ['Storage', 'storage', (u) => (u.storage ? [u.storage] : [])],
    ['Use & Processing', 'process', (u) => [u.process.name]],
    ['Sharing & Transfer', 'third', (u) => [...u.internal, ...u.vendors]],
  ];
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted">Process</span>
        <Select value={pid} onChange={(e) => setPid(e.target.value)} className="w-72">
          {L.procs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {cols.map(([title, kind, get]) => {
          const groups = new Map<string, string[]>();
          uses.forEach((u) => get(u).forEach((k) => groups.set(k, [...(groups.get(k) ?? []), u.element])));
          return (
            <Card key={title} className="p-3">
              <div className="mb-2 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{title}</div>
              <div className="space-y-2">
                {[...groups.entries()].map(([k, els]) => {
                  const internal = uses.some((u) => u.internal.includes(k));
                  return <NodeCard key={k} kind={title === 'Collection' ? sourceNode(uses.find((u) => sourceNode(u).title === k)!).kind : internal ? 'internal' : kind} title={k} sub={els.join(', ')} />;
                })}
                {!groups.size && <div className="rounded-sm border border-dashed border-line px-2 py-3 text-center text-[10.5px] text-muted">{title === 'Sharing & Transfer' ? 'Not shared' : NOT_FILLED}</div>}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function ElementFlowView({ L }: { L: ReturnType<typeof useDeptLineage> }) {
  const [el, setEl] = useState(L.elements[0]!);
  const [subject, setSubject] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const uses = L.uses.filter((u) => u.element === el && (!subject || u.subjects.includes(subject)));
  const u0 = uses[0];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-muted">Element</span>
        <Select value={el} onChange={(e) => { setEl(e.target.value); setPicked(null); }} className="w-56">
          {L.elements.map((e) => <option key={e} value={e}>{e}</option>)}
        </Select>
        <span className="ml-2 text-[11px] text-muted">Data subject</span>
        <Select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-48">
          <option value="">All subjects</option>
          {[...new Set(L.uses.filter((u) => u.element === el).flatMap((u) => u.subjects))].map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>
      <div className="grid grid-cols-[1fr_280px] gap-4">
        <Card className="space-y-4 p-4">
          {uses.map((u) => (
            <div key={u.process.id}>
              <div className="mb-1.5 text-[11px] font-semibold text-head">{u.process.name}</div>
              <FlowChain u={u} selected={picked?.startsWith(u.process.id) ? picked.slice(u.process.id.length + 1) : undefined} onPick={(k) => setPicked(`${u.process.id}:${k}`)} />
            </div>
          ))}
          {!uses.length && <div className="py-6 text-center text-xs text-muted">No process captures {el} for this data subject.</div>}
          <p className="text-[11px] text-muted">Click a card to trace it.</p>
        </Card>
        <Card className="p-4 text-xs">
          <div className="mb-2 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Element details</div>
          {u0 ? (
            <div className="space-y-2">
              <Row k="Element" v={el} />
              <Row k="Category" v={u0.category} />
              <Row k="Data subjects" v={[...new Set(uses.flatMap((u) => u.subjects))].join(', ')} />
              <Row k="Processes" v={uses.map((u) => u.process.name).join(', ')} />
              {picked && <PickedDetail picked={picked} uses={uses} />}
            </div>
          ) : (
            <span className="text-muted">—</span>
          )}
        </Card>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-[10.5px] text-muted">{k}</div>
      <div className="text-head">{show(v)}</div>
    </div>
  );
}

function PickedDetail({ picked, uses }: { picked: string; uses: ElementUse[] }) {
  const [pid, key] = [picked.slice(0, picked.indexOf(':')), picked.slice(picked.indexOf(':') + 1)];
  const u = uses.find((x) => x.process.id === pid);
  if (!u) return null;
  const pairs: [string, string][] =
    key === 'src' ? [['Source', u.source], ['Mode of collection', u.mode]]
    : key === 'proc' ? [['Purpose', u.purpose], ['Legal basis', u.legalBasis]]
    : key === 'store' ? [['Storage', u.storage], ['Retention', u.retention], ['Deletion', u.deletion], ['Encryption', enc(u)]]
    : key.startsWith('int-') ? [['Department', key.slice(4)], ['Purpose', u.ropa.interDept.purpose], ['Mechanism', u.ropa.interDept.mechanism], ['Frequency', u.ropa.interDept.frequency]]
    : key.startsWith('ven-') ? (() => { const v = u.ropa.vendorTransfer.vendors.find((x) => x.vendor === key.slice(4)); return [['Vendor', key.slice(4)], ['Role', v?.role ?? ''], ['Purpose', v?.purpose ?? ''], ['Mechanism', v?.mechanism ?? '']] as [string, string][]; })()
    : [['Country', key.slice(3)], ['Safeguards', u.ropa.crossBorder.safeguards], ['Mechanism', u.ropa.crossBorder.mechanism]];
  return (
    <div className="mt-3 space-y-2 border-t border-hair pt-3">
      <div className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.06em] text-primary uppercase"><Search size={11} /> Traced</div>
      {pairs.map(([k, v]) => <Row key={k} k={k} v={v} />)}
    </div>
  );
}
