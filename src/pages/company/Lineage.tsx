/**
 * Company Data Lineage: built only from business processes whose department data flow diagram is
 * approved and unchanged since. Draft, under-review, stale and empty processes are counted, not drawn.
 */
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Background, Controls, MiniMap, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AlertTriangle, CircleHelp, GitBranch, LayoutGrid, Palette, RefreshCw, Save, ShoppingBasket, Workflow, X } from 'lucide-react';
import { Button, Card, FilterSelect, Input, PageBody, Select } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { useApp } from '../../store/app';
import { usePersisted } from '../../lib/persisted';
import { withApproval } from '../../approvals/run';
import { GuideNote } from '../../selfserve/GuideNote';
import { Term } from '../../selfserve/Term';
import { PassBadge } from '../../approvals/PendingBadge';
import { fingerprint } from '../../lib/fingerprint';
import { categoryOf, type RopaRecord } from '../../mock/ropa';
import type { BusinessProcess, Dfd } from '../../mock/records';

/* ---------------- Facts ---------------- */

type Kind = 'Collection' | 'Processing' | 'Storage' | 'Internal' | 'External';
const KINDS: Kind[] = ['Collection', 'Processing', 'Storage', 'Internal', 'External'];
const KIND_LABEL: Record<Kind, string> = {
  Collection: 'Collection and Sources',
  Processing: 'Processing and Use',
  Storage: 'Storage, Retention and Deletion',
  Internal: 'Internal Sharing',
  External: 'External, Vendor and Cross-Border Sharing',
};
const SENSITIVE = /Health|Financial|Biometric|Government ID|Children/i;

/** One approved data movement: from a source/process to a store, department, vendor or country. */
export interface Fact {
  id: string;
  kind: Kind;
  processId: string;
  process: string;
  deptId: string;
  dept: string;
  entities: string[];
  from: string;
  to: string;
  elements: string[];
  categories: string[];
  subjects: string[];
  vendor?: string;
  country?: string;
  precision: 'Evidenced' | 'Declared';
  sensitive: boolean;
  ai: boolean;
  review: boolean;
}

type CoverageState = 'approved' | 'review' | 'draft' | 'stale' | 'missing';

/** Where each process stands for the company lineage. */
export function coverageOf(p: BusinessProcess, r: RopaRecord | undefined, dfd: Dfd | undefined): CoverageState {
  const hasFlows = !!r && r.elements.length > 0 && (r.storage.length > 0 || r.interDept.enabled === 'Yes' || r.vendorTransfer.enabled === 'Yes' || r.crossBorder.enabled === 'Yes');
  if (!hasFlows) return 'missing';
  if (!dfd || dfd.status === 'Draft') return 'draft';
  if (dfd.status === 'Under Review') return 'review';
  if (dfd.snapshot && dfd.snapshot[p.id] !== fingerprint(r ?? null)) return 'stale';
  return 'approved';
}

function buildFacts(p: BusinessProcess, r: RopaRecord, deptName: (id: string) => string, deptEntities: string): Fact[] {
  const dept = deptName(p.department);
  const entities = r.entities.length ? r.entities.map((e) => e.name) : deptEntities === 'All Legal Entities' ? [] : deptEntities.split(', ');
  const ai = /yes/i.test(r.aiUsage);
  const evidenced = (els: string[]) => (els.length && els.every((e) => r.inventory[e]?.status === 'Yes') ? 'Evidenced' : 'Declared');
  const base = (kind: Kind, from: string, to: string, elements: string[], extra: Partial<Fact> = {}): Fact => {
    const categories = [...new Set(elements.map(categoryOf))];
    const sensitive = categories.some((c) => SENSITIVE.test(c));
    return {
      id: `${p.id}:${kind}:${to}`, kind, processId: p.id, process: p.name, deptId: p.department, dept, entities, from, to, elements, categories,
      subjects: r.subjectCategories, precision: evidenced(elements), sensitive, ai, review: sensitive || ai || kind === 'External' && !!extra.country, ...extra,
    };
  };
  const out: Fact[] = [];
  const source = r.receivedFrom || r.sources[0] || 'Data subject';
  out.push(base('Collection', source, p.name, r.elements));
  out.push(base('Processing', p.name, p.name, r.elements));
  r.storage.forEach((s) => out.push(base('Storage', p.name, s.name || 'Unnamed store', s.elements.length ? s.elements : r.elements)));
  if (r.interDept.enabled === 'Yes')
    r.interDept.departments.forEach((d) => out.push(base('Internal', p.name, deptName(d), r.interDept.elements.length ? r.interDept.elements : r.elements)));
  if (r.vendorTransfer.enabled === 'Yes')
    r.vendorTransfer.vendors.forEach((v) => out.push(base('External', p.name, v.vendor, v.elements, { vendor: v.vendor })));
  if (r.crossBorder.enabled === 'Yes')
    r.crossBorder.countries.forEach((c) => out.push(base('External', p.name, c, r.crossBorder.elements, { country: c })));
  return out;
}

/* ---------------- Views, themes, saved view ---------------- */

type View = 'department' | 'vendor' | 'crossborder' | 'journey' | 'risk';
const VIEWS: { key: View; label: string; help: string }[] = [
  { key: 'department', label: 'Department network', help: 'Data exchange between departments.' },
  { key: 'vendor', label: 'Vendor map', help: 'Processors, vendors and subprocessors receiving data.' },
  { key: 'crossborder', label: 'Cross-border', help: 'International destinations and the flows to them.' },
  { key: 'journey', label: 'Data journey', help: 'Where data categories enter and which processes use them.' },
  { key: 'risk', label: 'Risk heatmap', help: 'Flows grouped by sensitive, high-risk, AI and review signals.' },
];
const THEMES = ['Privacy', 'Audit', 'Presentation', 'Monochrome', 'High contrast'] as const;
const PALETTES: Record<(typeof THEMES)[number], Record<Kind, string>> = {
  Privacy: { Collection: '#367AFF', Processing: '#7C3AED', Storage: '#16A34A', Internal: '#0D9488', External: '#F28C28' },
  Audit: { Collection: '#1E40AF', Processing: '#4B5563', Storage: '#065F46', Internal: '#374151', External: '#9F1239' },
  Presentation: { Collection: '#0EA5E9', Processing: '#A855F7', Storage: '#22C55E', Internal: '#14B8A6', External: '#F97316' },
  Monochrome: { Collection: '#4B5563', Processing: '#4B5563', Storage: '#4B5563', Internal: '#4B5563', External: '#4B5563' },
  'High contrast': { Collection: '#000000', Processing: '#000000', Storage: '#000000', Internal: '#000000', External: '#000000' },
};
const RIGHTS = ['ACCESS', 'CORRECTION', 'DELETION', 'RESTRICTION', 'PORTABILITY', 'OBJECTION', 'CONSENT WITHDRAWAL'];

interface Filters {
  entity: string; dept: string; process: string; subject: string; category: string; field: string; vendor: string; country: string; precision: string; riskOnly: boolean; aiOnly: boolean;
}
interface Appearance {
  theme: (typeof THEMES)[number]; density: 'Compact' | 'Standard' | 'Detailed'; boundaries: boolean; labels: boolean; snap: boolean; collapsed: Kind[];
}
interface SavedView { view: View; baskets: boolean; filters: Filters; appearance: Appearance }
const NO_FILTERS: Filters = { entity: '', dept: '', process: '', subject: '', category: '', field: '', vendor: '', country: '', precision: '', riskOnly: false, aiOnly: false };
const DEFAULT_VIEW: SavedView = { view: 'department', baskets: false, filters: NO_FILTERS, appearance: { theme: 'Privacy', density: 'Standard', boundaries: true, labels: true, snap: true, collapsed: [] } };

/* ---------------- Graph ---------------- */

interface GNode { id: string; label: string; kind: Kind; sub?: string; heat?: number }
interface GEdge { id: string; source: string; target: string; label: string; facts: string[] }

function graphFor(view: View, facts: Fact[], openGaps: (processId: string) => number): { nodes: GNode[]; edges: GEdge[] } {
  const nodes = new Map<string, GNode>();
  const edges = new Map<string, GEdge>();
  const node = (id: string, label: string, kind: Kind, sub?: string) => {
    if (!nodes.has(id)) nodes.set(id, { id, label, kind, sub });
    return id;
  };
  const edge = (s: string, t: string, f: Fact) => {
    const id = `${s}->${t}`;
    const e = edges.get(id) ?? { id, source: s, target: t, label: '', facts: [] };
    e.facts.push(f.id);
    const els = new Set([...(e.label ? e.label.split(', ') : []), ...f.elements]);
    e.label = [...els].slice(0, 3).join(', ') + (els.size > 3 ? ` +${els.size - 3}` : '');
    edges.set(id, e);
  };
  for (const f of facts) {
    if (view === 'department') {
      if (f.kind !== 'Internal') continue;
      edge(node(`d:${f.dept}`, f.dept, 'Internal', 'Department'), node(`d:${f.to}`, f.to, 'Internal', 'Department'), f);
    } else if (view === 'vendor') {
      if (!f.vendor) continue;
      edge(node(`d:${f.dept}`, f.dept, 'Internal', 'Department'), node(`p:${f.processId}`, f.process, 'Processing', 'Process'), f);
      edge(`p:${f.processId}`, node(`v:${f.vendor}`, f.vendor, 'External', 'Vendor'), f);
    } else if (view === 'crossborder') {
      if (!f.country) continue;
      const home = f.entities[0] ?? 'Home jurisdiction';
      edge(node(`e:${home}`, home, 'Internal', 'Legal entity'), node(`p:${f.processId}`, f.process, 'Processing', 'Process'), f);
      edge(`p:${f.processId}`, node(`c:${f.country}`, f.country, 'External', 'Destination'), f);
    } else if (view === 'journey') {
      if (f.kind === 'Processing') {
        f.categories.forEach((c) => edge(node(`cat:${c}`, c, 'Collection', 'Data category'), node(`p:${f.processId}`, f.process, 'Processing', f.dept), f));
      } else if (f.kind === 'Collection') {
        edge(node(`s:${f.from}`, f.from, 'Collection', 'Source'), node(`p:${f.processId}`, f.process, 'Processing', f.dept), f);
      } else {
        edge(node(`p:${f.processId}`, f.process, 'Processing', f.dept), node(`${f.kind}:${f.to}`, f.to, f.kind, f.kind === 'Storage' ? 'Store' : f.vendor ? 'Vendor' : f.country ? 'Country' : 'Department'), f);
      }
    } else {
      if (f.kind === 'Processing' || f.kind === 'Collection') continue;
      edge(node(`p:${f.processId}`, f.process, 'Processing', f.dept), node(`${f.kind}:${f.to}`, f.to, f.kind), f);
    }
  }
  if (view === 'risk')
    nodes.forEach((n) => {
      if (n.kind !== 'Processing') return;
      const pf = facts.filter((f) => `p:${f.processId}` === n.id);
      n.heat = Math.min(3, (pf.some((f) => f.sensitive) ? 1 : 0) + (pf.some((f) => f.ai) ? 1 : 0) + (pf.some((f) => f.country) ? 1 : 0) + (openGaps(pf[0]?.processId ?? '') ? 1 : 0));
      n.sub = ['No signals', 'Low risk', 'Review', 'High risk'][n.heat];
    });
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/** Collapsed groups become one node each; edges are redirected to it. */
function collapse(g: { nodes: GNode[]; edges: GEdge[] }, kinds: Kind[]) {
  if (!kinds.length) return g;
  const map = new Map<string, string>();
  const nodes: GNode[] = [];
  for (const k of kinds) {
    const members = g.nodes.filter((n) => n.kind === k);
    if (!members.length) continue;
    const id = `group:${k}`;
    members.forEach((m) => map.set(m.id, id));
    nodes.push({ id, label: `${k} (${members.length})`, kind: k, sub: 'Collapsed group' });
  }
  nodes.push(...g.nodes.filter((n) => !map.has(n.id)));
  const edges = new Map<string, GEdge>();
  for (const e of g.edges) {
    const s = map.get(e.source) ?? e.source;
    const t = map.get(e.target) ?? e.target;
    if (s === t) continue;
    const id = `${s}->${t}`;
    const cur = edges.get(id);
    edges.set(id, cur ? { ...cur, facts: [...cur.facts, ...e.facts] } : { ...e, id, source: s, target: t });
  }
  return { nodes, edges: [...edges.values()] };
}

/** Columns: by kind (Baskets) or by distance from the sources (Flow). */
function place(g: { nodes: GNode[]; edges: GEdge[] }, baskets: boolean, width: number, gap: number) {
  const depth = new Map<string, number>();
  if (!baskets) {
    g.nodes.forEach((n) => depth.set(n.id, 0));
    for (let i = 0; i < g.nodes.length; i++) g.edges.forEach((e) => depth.set(e.target, Math.max(depth.get(e.target) ?? 0, Math.min(8, (depth.get(e.source) ?? 0) + 1))));
  } else g.nodes.forEach((n) => depth.set(n.id, KINDS.indexOf(n.kind)));
  const rows = new Map<number, number>();
  const pos = new Map<string, { x: number; y: number }>();
  [...g.nodes].sort((a, b) => a.label.localeCompare(b.label)).forEach((n) => {
    const col = depth.get(n.id) ?? 0;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    pos.set(n.id, { x: col * (width + 90), y: row * gap + 40 });
  });
  return { pos, rows };
}

/* ---------------- Page ---------------- */

export function LineagePage() {
  usePage('Company Data Lineage', 'Approved data journeys across the company');
  const processes = useApp((s) => s.processes);
  const ropas = useApp((s) => s.records.ropa);
  const dfds = useApp((s) => s.records.dfds);
  const departments = useApp((s) => s.records.departments);
  const gaps = useApp((s) => s.records.gaps);
  const appTheme = useApp((s) => s.theme);
  const [saved, setSaved] = usePersisted<SavedView>('lineage-view', DEFAULT_VIEW);
  const [view, setView] = useState<View>(saved.view);
  const [baskets, setBaskets] = useState(saved.baskets);
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, ...saved.filters });
  const [look, setLook] = useState<Appearance>({ ...DEFAULT_VIEW.appearance, ...saved.appearance });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [help, setHelp] = useState<View | null>(null);
  const [rebuiltAt, setRebuiltAt] = useState(0);
  const [rebuilding, setRebuilding] = useState(false);
  const [layoutKey, setLayoutKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [right, setRight] = useState('ACCESS');
  const [fields, setFields] = useState('');
  const [cats, setCats] = useState('');
  const [impact, setImpact] = useState<{ facts: string[]; text: string } | null>(null);

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? id;
  const coverage = useMemo(
    () => processes.map((p) => ({ p, state: coverageOf(p, ropas.find((r) => r.id === p.id), dfds.find((d) => d.id === p.department)) })),
    // rebuiltAt forces a fresh read after "Rebuild lineage".
    [processes, ropas, dfds, rebuiltAt],
  );
  const count = (s: CoverageState) => coverage.filter((c) => c.state === s).length;
  const allFacts = useMemo(
    () =>
      coverage
        .filter((c) => c.state === 'approved')
        .flatMap(({ p }) => buildFacts(p, ropas.find((r) => r.id === p.id)!, deptName, departments.find((d) => d.id === p.department)?.legalEntities ?? 'All Legal Entities')),
    [coverage, ropas, departments],
  );
  const facts = allFacts.filter(
    (f) =>
      (!filters.entity || f.entities.includes(filters.entity)) &&
      (!filters.dept || f.dept === filters.dept) &&
      (!filters.process || f.process === filters.process) &&
      (!filters.subject || f.subjects.includes(filters.subject)) &&
      (!filters.category || f.categories.includes(filters.category)) &&
      (!filters.field || f.elements.includes(filters.field)) &&
      (!filters.vendor || f.vendor === filters.vendor) &&
      (!filters.country || f.country === filters.country) &&
      (!filters.precision || f.precision === filters.precision) &&
      (!filters.riskOnly || f.review) &&
      (!filters.aiOnly || f.ai),
  );
  const opts = (fn: (f: Fact) => (string | undefined)[]) => [...new Set(allFacts.flatMap(fn).filter(Boolean) as string[])].sort();
  const activeFilters = Object.entries(filters).filter(([, v]) => v).length;

  const palette = PALETTES[look.theme];
  const width = look.density === 'Compact' ? 130 : look.density === 'Detailed' ? 190 : 155;
  const gap = look.density === 'Compact' ? 62 : look.density === 'Detailed' ? 96 : 78;
  const graph = useMemo(() => collapse(graphFor(view, facts, (pid) => gaps.filter((g) => g.status !== 'Closed' && g.sourceDetail === processes.find((x) => x.id === pid)?.name).length), look.collapsed), [view, facts, gaps, processes, look.collapsed]);
  const { pos, rows } = place(graph, baskets, width, gap);
  const selFacts = new Set(selected ? [selected] : (impact?.facts ?? []));
  const litEdges = graph.edges.filter((e) => e.facts.some((f) => selFacts.has(f)));
  const litNodes = new Set(litEdges.flatMap((e) => [e.source, e.target]));
  const heatColor = ['#16A34A', '#CA8A04', '#F28C28', '#DC2626'];

  const rfNodes: Node[] = [
    ...(baskets && look.boundaries
      ? KINDS.filter((k) => graph.nodes.some((n) => n.kind === k)).map((k) => ({
          id: `band:${k}`,
          position: { x: KINDS.indexOf(k) * (width + 90) - 15, y: 0 },
          data: { label: KIND_LABEL[k] },
          draggable: false,
          selectable: false,
          zIndex: -1,
          style: { width: width + 30, height: Math.max(1, rows.get(KINDS.indexOf(k)) ?? 1) * gap + 50, background: `${palette[k]}0F`, border: `1px dashed ${palette[k]}66`, borderRadius: 6, fontSize: 10, color: palette[k], padding: 6, textAlign: 'left' as const },
        }))
      : []),
    ...graph.nodes.map((n) => {
      const color = view === 'risk' && n.heat !== undefined ? heatColor[n.heat]! : palette[n.kind];
      const lit = litNodes.has(n.id);
      return {
        id: n.id,
        position: pos.get(n.id)!,
        data: {
          label: (
            <div>
              <div className="font-medium">{n.label}</div>
              {look.density !== 'Compact' && n.sub && <div className="mt-0.5 text-[9px] opacity-70">{n.sub}</div>}
              {look.density === 'Detailed' && <div className="mt-0.5 text-[9px] opacity-60">{KIND_LABEL[n.kind]}</div>}
            </div>
          ),
        },
        style: {
          border: `${look.theme === 'High contrast' ? 2.5 : 1.5}px solid ${color}`,
          borderRadius: 4,
          fontSize: look.density === 'Compact' ? 10 : 11,
          padding: look.density === 'Compact' ? 5 : 8,
          width,
          background: lit ? '#FEF3C7' : look.theme === 'Presentation' ? `${color}1A` : 'var(--c-card)',
          color: 'var(--c-ink)',
          boxShadow: lit ? `0 0 0 3px ${look.theme === 'High contrast' ? '#FACC15' : '#FDE68A'}` : undefined,
        },
      } satisfies Node;
    }),
  ];
  const rfEdges: Edge[] = graph.edges.map((e) => {
    const lit = litEdges.includes(e);
    return { id: e.id, source: e.source, target: e.target, label: look.labels ? e.label : undefined, animated: lit, style: { stroke: lit ? '#2563EB' : '#9CA3AF', strokeWidth: lit ? 2.5 : 1.2 }, labelStyle: { fontSize: 9 } };
  });

  const kindCount = (k: Kind) => facts.filter((f) => f.kind === k).length;
  const current: SavedView = { view, baskets, filters, appearance: look };
  const dirty = JSON.stringify(current) !== JSON.stringify({ ...DEFAULT_VIEW, ...saved, filters: { ...NO_FILTERS, ...saved.filters }, appearance: { ...DEFAULT_VIEW.appearance, ...saved.appearance } });
  const setF = (k: keyof Filters, v: string | boolean) => setFilters({ ...filters, [k]: v });

  const runImpact = () => {
    const fl = fields.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const cl = cats.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const hit = facts.filter((f) => f.kind !== 'Collection' && (!fl.length || f.elements.some((e) => fl.includes(e.toLowerCase()))) && (!cl.length || f.categories.some((c) => cl.includes(c.toLowerCase()))) && (right !== 'CONSENT WITHDRAWAL' || f.kind === 'External' || f.kind === 'Internal'));
    const procs = new Set(hit.map((f) => f.process)).size;
    const stores = new Set(hit.filter((f) => f.kind === 'Storage').map((f) => f.to)).size;
    const recips = new Set(hit.filter((f) => f.kind === 'Internal' || f.kind === 'External').map((f) => f.to)).size;
    setSelected(null);
    setImpact({ facts: hit.map((f) => f.id), text: hit.length ? `${right.toLowerCase()} request: ${procs} process${procs === 1 ? '' : 'es'}, ${stores} store${stores === 1 ? '' : 's'} and ${recips} recipient${recips === 1 ? '' : 's'} must act.` : 'No approved flow holds these fields or categories.' });
  };

  return (
    <PageBody wide className="flex h-full gap-4">
      <Card className="w-[300px] shrink-0 space-y-3 self-start p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-head">
          <GitBranch size={14} className="text-primary" /> Company lineage
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {VIEWS.map((v) => (
            <div key={v.key} className="relative">
              <button
                data-action="company.lineage.view.select"
                onClick={() => {
                  setView(v.key);
                  setSelected(null);
                  setImpact(null);
                }}
                className={clsx('flex w-full items-center justify-between rounded-sm border px-2 py-2 text-left text-[11px] font-semibold', view === v.key ? 'border-primary bg-primary-soft text-primary' : 'border-hair bg-soft/50 text-head')}
              >
                {v.label}
                <span role="button" data-action="company.lineage.view.help" aria-label={`About ${v.label}`} onClick={(e) => { e.stopPropagation(); setHelp(help === v.key ? null : v.key); }}>
                  <CircleHelp size={12} className="text-muted" />
                </span>
              </button>
              {help === v.key && (
                <div className="absolute top-full left-0 z-20 mt-1 w-56 rounded-sm border border-line bg-card p-2.5 text-[11px] text-head shadow-lg">
                  {v.help}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            variant="outline"
            data-action="company.lineage.graph.rebuild"
            disabled={rebuilding}
            onClick={() =>
              withApproval(
                { actionId: 'company.lineage.graph.rebuild', kind: 'agent', target: 'lineage:rebuild', title: 'Rebuild company lineage', changes: [], action: { kind: 'pass.grant' } },
                () => {
                  setRebuilding(true);
                  setTimeout(() => {
                    setRebuilding(false);
                    setRebuiltAt(Date.now());
                    toast.success('Lineage rebuilt', `${count('approved')} of ${processes.length} processes have approved diagrams.`);
                  }, 900);
                },
                'rebuild lineage',
              )
            }
          >
            <RefreshCw size={13} className={rebuilding ? 'animate-spin' : ''} /> {rebuilding ? 'Rebuilding...' : 'Rebuild lineage'}
          </Button>
          <Button
            variant="outline"
            data-action="company.lineage.view.save"
            disabled={!dirty}
            onClick={() =>
              withApproval(
                { actionId: 'company.lineage.view.save', kind: 'data', target: 'lineage:view', title: 'Save company lineage view', changes: [{ label: 'View', to: view }], action: { kind: 'pass.grant' } },
                () => {
                  setSaved(current);
                  toast.success('View saved', 'This view opens next time you visit Data Lineage.');
                },
                'save lineage view',
              )
            }
          >
            <Save size={13} /> Save my view
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          <PassBadge actionId="company.lineage.graph.rebuild" target="lineage:rebuild" />
          <PassBadge actionId="company.lineage.view.save" target="lineage:view" />
        </div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-hair bg-hair">
          {[
            ['Flows', facts.filter((f) => f.kind !== 'Processing').length],
            ['Processes', new Set(facts.map((f) => f.processId)).size],
            ['Vendors', new Set(facts.map((f) => f.vendor).filter(Boolean)).size],
            ['Review/Risk', facts.filter((f) => f.review).length],
          ].map(([l, n]) => (
            <div key={l} className="bg-card px-3 py-2">
              <div className="text-base font-semibold text-head">{n}</div>
              <div className="text-[11px] text-muted">{l}</div>
            </div>
          ))}
        </div>
        <div className="rounded-sm border border-hair bg-soft/50 p-2.5">
          <div className="flex justify-between text-[11px] font-semibold text-head">
            <Term step="lineage" label="Approved coverage">Approved coverage</Term>{' '}
            <span>
              {count('approved')}/{processes.length} · {processes.length ? Math.round((count('approved') / processes.length) * 100) : 0}%
            </span>
          </div>
          <div className="mt-1 text-[10px] text-muted">
            {count('review')} review · {count('draft')} draft · {count('stale')} stale · {count('missing')} missing
          </div>
        </div>

        <div className="rounded-sm border border-hair">
          <button data-action="company.lineage.filters.toggle" onClick={() => setFiltersOpen(!filtersOpen)} className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[11px] font-semibold text-head">
            <span>{filtersOpen ? '▾' : '▸'} Filters{activeFilters ? ` (${activeFilters})` : ''}</span>
            {activeFilters > 0 && (
              <span role="button" data-action="company.lineage.filters.clear" className="font-normal text-primary" onClick={(e) => { e.stopPropagation(); setFilters(NO_FILTERS); }}>
                Clear
              </span>
            )}
          </button>
          {filtersOpen && (
            <div className="space-y-1.5 border-t border-hair p-2">
              {(
                [
                  ['entity', 'All entities', opts((f) => f.entities)],
                  ['dept', 'All departments', [...new Set([...departments.map((d) => d.name)])].sort()],
                  ['process', 'All processes', opts((f) => [f.process])],
                  ['subject', 'All data subjects', opts((f) => f.subjects)],
                  ['category', 'All categories', opts((f) => f.categories)],
                  ['field', 'All data fields', opts((f) => f.elements)],
                  ['vendor', 'All vendors', opts((f) => [f.vendor])],
                  ['country', 'All countries/regions', opts((f) => [f.country])],
                  ['precision', 'All precision levels', ['Declared', 'Evidenced']],
                ] as const
              ).map(([k, label, options]) => (
                <FilterSelect key={k} data-action="company.lineage.filters.select" label={label} options={options} value={filters[k] as string} onChange={(v) => setF(k, v)} className="w-full" />
              ))}
              <label className="flex items-center gap-2 text-[11px] text-head">
                <input type="checkbox" checked={filters.riskOnly} onChange={(e) => setF('riskOnly', e.target.checked)} /> Risk/review only
              </label>
              <label className="flex items-center gap-2 text-[11px] text-head">
                <input type="checkbox" checked={filters.aiOnly} onChange={(e) => setF('aiOnly', e.target.checked)} /> AI only
              </label>
            </div>
          )}
        </div>

        {!facts.length && (
          <div className="space-y-1.5">
            <div className="flex gap-2 rounded-sm border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
              <AlertTriangle size={13} className="shrink-0" /> {allFacts.length ? 'No lineage facts matched these filters.' : 'No lineage facts matched this view. Approve or rebuild process DFDs first.'}
            </div>
            {count('approved') < processes.length && (
              <div className="flex gap-2 rounded-sm border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                <AlertTriangle size={13} className="shrink-0" /> Approved coverage is {count('approved')} of {processes.length} processes. Draft, stale, review, or missing diagrams are excluded from this lineage.
              </div>
            )}
          </div>
        )}

        <div>
          <div className="mb-1 text-[11px] font-semibold text-head">Lineage facts</div>
          {facts.filter((f) => f.kind !== 'Processing').length ? (
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {facts
                .filter((f) => f.kind !== 'Processing')
                .map((f) => (
                  <button
                    key={f.id}
                    data-action="company.lineage.fact.select"
                    onClick={() => { setImpact(null); setSelected(selected === f.id ? null : f.id); }}
                    className={clsx('block w-full rounded-sm border px-2 py-1.5 text-left text-[10.5px]', selected === f.id ? 'border-primary bg-primary-soft text-primary' : 'border-hair text-head hover:bg-soft')}
                  >
                    <b className="font-medium">{f.from}</b> → {f.to}
                    <div className="truncate text-muted">{f.kind} · {f.elements.join(', ')}</div>
                  </button>
                ))}
            </div>
          ) : (
            <p className="text-[11px] text-muted">Open a flow to highlight it on the diagram.</p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-head">Request impact</div>
          <Select value={right} onChange={(e) => setRight(e.target.value)}>
            {RIGHTS.map((r) => <option key={r}>{r}</option>)}
          </Select>
          <GuideNote id="lineage.request" value={right} />
          <Input placeholder="Data fields, comma separated" value={fields} onChange={(e) => setFields(e.target.value)} />
          <Input placeholder="Data categories, comma separated" value={cats} onChange={(e) => setCats(e.target.value)} />
          <div className="flex gap-1.5">
            <Button
              className="flex-1"
              data-action="company.lineage.impact.run"
              onClick={() =>
                withApproval(
                  { actionId: 'company.lineage.impact.run', kind: 'agent', target: `lineage:impact:${right}`, title: `Run ${right.toLowerCase()} impact`, changes: [], action: { kind: 'pass.grant' } },
                  runImpact,
                  'run impact analysis',
                )
              }
            >
              Run impact
            </Button>
            {impact && <Button variant="outline" data-action="company.lineage.impact.clear" aria-label="Clear impact" onClick={() => setImpact(null)}><X size={13} /></Button>}
          </div>
          <PassBadge actionId="company.lineage.impact.run" target={`lineage:impact:${right}`} />
          {impact && <p className="rounded-sm bg-soft p-2 text-[11px] text-head first-letter:uppercase">{impact.text}</p>}
        </div>
      </Card>

      <Card className="relative min-h-[640px] flex-1 overflow-hidden">
        <div className="absolute top-3 right-3 left-3 z-10 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" data-action="company.lineage.canvas.autoLayout" onClick={() => setLayoutKey(layoutKey + 1)}>
            <LayoutGrid size={13} /> Auto layout
          </Button>
          <div className="inline-flex overflow-hidden rounded-sm border border-hair">
            <button data-action="company.lineage.canvas.mode" onClick={() => setBaskets(false)} className={clsx('flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold', !baskets ? 'bg-primary text-white' : 'bg-card text-head')}>
              <Workflow size={13} /> Flow
            </button>
            <button data-action="company.lineage.canvas.mode" onClick={() => setBaskets(true)} className={clsx('flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold', baskets ? 'bg-primary text-white' : 'bg-card text-head')}>
              <ShoppingBasket size={13} /> Baskets
            </button>
          </div>
          <div className="relative">
            <Button variant="outline" size="sm" data-action="company.lineage.canvas.appearance" aria-label="Canvas appearance" onClick={() => setAppearanceOpen(!appearanceOpen)}>
              <Palette size={13} /> Appearance
            </Button>
            {appearanceOpen && (
              <div className="absolute top-full left-0 z-30 mt-1 w-64 space-y-3 rounded-sm border border-line bg-card p-3 text-[11px] shadow-lg">
                <div>
                  <div className="mb-1 font-semibold text-head">Theme</div>
                  <div className="flex flex-wrap gap-1">
                    {THEMES.map((t) => (
                      <button key={t} data-action="company.lineage.canvas.theme" onClick={() => setLook({ ...look, theme: t })} className={clsx('rounded-sm border px-1.5 py-0.5', look.theme === t ? 'border-primary bg-primary-soft text-primary' : 'border-hair text-head')}>{t}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 font-semibold text-head">Node density</div>
                  <div className="flex gap-1">
                    {(['Compact', 'Standard', 'Detailed'] as const).map((d) => (
                      <button key={d} data-action="company.lineage.canvas.density" onClick={() => setLook({ ...look, density: d })} className={clsx('flex-1 rounded-sm border px-1.5 py-0.5', look.density === d ? 'border-primary bg-primary-soft text-primary' : 'border-hair text-head')}>{d}</button>
                    ))}
                  </div>
                </div>
                {(
                  [
                    ['boundaries', 'Show category boundaries'],
                    ['labels', 'Show connector labels'],
                    ['snap', 'Snap nodes to grid'],
                  ] as const
                ).map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-head">
                    <input type="checkbox" checked={look[k]} onChange={(e) => setLook({ ...look, [k]: e.target.checked })} /> {l}
                  </label>
                ))}
                <div>
                  <div className="mb-1 font-semibold text-head">Collapse groups</div>
                  <div className="flex flex-wrap gap-1">
                    {KINDS.map((k) => (
                      <button key={k} data-action="company.lineage.canvas.collapseGroup" onClick={() => setLook({ ...look, collapsed: look.collapsed.includes(k) ? look.collapsed.filter((x) => x !== k) : [...look.collapsed, k] })} className={clsx('rounded-sm border px-1.5 py-0.5', look.collapsed.includes(k) ? 'border-primary bg-primary-soft text-primary' : 'border-hair text-head')}>
                        {k === 'Internal' ? 'Internal' : k === 'External' ? 'External' : k}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {KINDS.map((k) => (
              <span key={k} title={KIND_LABEL[k]} className="flex items-center gap-1 rounded-full border border-hair bg-card px-2 py-0.5 text-[10px] text-muted">
                <span className="h-2 w-2 rounded-full border-2" style={{ borderColor: palette[k] }} /> {KIND_LABEL[k].split(' ')[0]} {kindCount(k)}
              </span>
            ))}
          </div>
        </div>
        {graph.nodes.length ? (
          <ReactFlow
            key={`${view}-${baskets}-${layoutKey}-${look.density}-${look.boundaries}-${look.collapsed.join()}-${graph.nodes.length}`}
            nodes={rfNodes}
            edges={rfEdges}
            className={appTheme}
            fitView
            fitViewOptions={{ padding: 0.3 }}
            nodesConnectable={false}
            snapToGrid={look.snap}
            snapGrid={[15, 15]}
            onEdgeClick={(_e, edge) => {
              const g = graph.edges.find((x) => x.id === edge.id);
              setImpact(null);
              setSelected(g?.facts[0] ?? null);
            }}
          >
            <Background gap={look.snap ? 15 : 16} size={1} />
            <Controls showInteractive />
            <MiniMap pannable zoomable />
          </ReactFlow>
        ) : (
          <div className="flex h-full min-h-[640px] items-center justify-center px-10 text-center text-xs text-muted">
            <div>
              <GitBranch size={28} className="mx-auto mb-2 text-muted" />
              <div className="font-medium text-head">Nothing to draw in this view yet</div>
              <p className="mt-1">Approve a department's data flow diagram (Discovery › Data Flow Diagrams) to add its processes to the company lineage.</p>
            </div>
          </div>
        )}
      </Card>
    </PageBody>
  );
}
