/** Agent 1: Control Mapping. Suggested controls and applicable laws for a business process. */
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, CheckCircle2, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { Button, Card, EmptyState, Menu, Modal, PageBody, Pill, SearchInput, Select } from '../../../components/ui';
import { useApp } from '../../../store/app';
import { usePage } from '../../../store/ui';
import { toast } from '../../../toast/toast';
import { withApproval } from '../../../approvals/run';
import { usePendingAdds } from '../../../approvals/hooks';
import { PendingBadge, PassBadge } from '../../../approvals/PendingBadge';
import { useApprovals } from '../../../approvals/store';
import { exportCsv, exportPdf, exportXlsx } from '../../../lib/files';
import { uid } from '../../../lib/util';
import { controlKey, findControl, runControlMapping, type BpControl } from '../../../mock/ropa';
import { lawLabel, type Control } from '../../../mock/controls';
import { AgentCrumb, AgentRunning, InternalNote, ROLE_SHORT, SummaryStrip, fmtDay, me, useAgentRun, useProcessCtx } from './shared';

const TASK = 'accept-or-remove-an-ai-mapped-control';
const STEPS = ['Reading the business process record', 'Scoring every framework control against the record', 'Keeping controls that score 50% or more', 'Writing a “why mapped” reason for each control'];

const setControls = (fn: (rows: BpControl[]) => BpControl[]) => useApp.getState().setRecords({ bpControls: fn(useApp.getState().records.bpControls) });
const byNumber = (a: Control | undefined, b: Control | undefined) => (a?.id ?? '').localeCompare(b?.id ?? '', undefined, { numeric: true });

export function ControlMappingPage() {
  const { process, ropa } = useProcessCtx();
  const controls = useApp((s) => s.records.controls);
  const all = useApp((s) => s.records.bpControls);
  const requests = useApprovals((s) => s.requests);
  const pendingAdds = usePendingAdds<BpControl>('bpControls').filter((p) => p.item.processId === process?.id);
  const [filter, setFilter] = useState<'All' | 'Accepted' | 'Pending'>('All');
  const [q, setQ] = useState('');
  const [law, setLaw] = useState('');
  const [mapLaw, setMapLaw] = useState('');
  const [adding, setAdding] = useState(false);
  usePage('Control Mapping', 'Suggested controls and applicable laws for this business process');

  const mapping = useMemo(() => all.filter((m) => m.processId === process?.id && m.status !== 'Removed'), [all, process?.id]);
  const agent = useAgentRun(STEPS, () => {
    if (!process) return;
    const fresh = runControlMapping(process, ropa, controls);
    setControls((rows) => {
      const mine = rows.filter((m) => m.processId === process.id);
      const keep = mine.filter((m) => m.status !== 'Pending');
      const known = new Set(keep.map((m) => m.controlId));
      return [...rows.filter((m) => m.processId !== process.id), ...keep, ...fresh.filter((f) => !known.has(f.controlId))];
    });
    toast.success('Control mapping complete', `${fresh.length} controls suggested for ${process.name}.`);
  });

  if (!process) return <PageBody>Business process not found.</PageBody>;
  const accepted = mapping.filter((m) => m.status === 'Accepted');
  const laws = Array.from(new Set(mapping.flatMap((m) => m.laws))).sort();
  const sorted = [...mapping].sort((a, b) => byNumber(findControl(controls, a.controlId), findControl(controls, b.controlId)));
  const shown = sorted.filter((m) => {
    const c = findControl(controls, m.controlId);
    return (filter === 'All' || m.status === filter) && (!law || m.laws.includes(law)) && `${c?.id} ${c?.title} ${c?.category}`.toLowerCase().includes(q.toLowerCase());
  });
  const mappedKeys = new Set(mapping.map((m) => m.controlId));
  const unmapped = controls.filter((c) => c.inScope !== false && !mappedKeys.has(controlKey(c)) && !pendingAdds.some((p) => p.item.controlId === controlKey(c)));

  const decide = (m: BpControl, status: 'Accepted' | 'Removed') => {
    const c = findControl(controls, m.controlId);
    const who = me();
    const patch = status === 'Accepted' ? { status, by: who.name, role: who.role, at: new Date().toISOString() } : { status };
    withApproval(
      {
        actionId: status === 'Accepted' ? 'dept.bp.controlMapping.acceptControl' : 'dept.bp.controlMapping.removeControl',
        taskId: TASK,
        target: `bpc:${m.id}`,
        title: `${status === 'Accepted' ? 'Accept' : 'Remove'} control ${c?.id ?? ''} for ${process.name}`,
        changes: [
          { label: 'Control', to: `${c?.id} ${c?.title ?? ''}` },
          { label: 'Status', from: m.status, to: status },
          { label: 'Why mapped', to: m.why },
        ],
        action: { kind: 'list.update', list: 'bpControls', id: m.id, patch },
      },
      () => {
        setControls((rows) => rows.map((x) => (x.id === m.id ? { ...x, ...patch } : x)));
        toast.success(status === 'Accepted' ? 'Control accepted' : 'Control removed', `${c?.id} ${c?.title ?? ''}`);
      },
      status === 'Accepted' ? 'accept a mapped control' : 'remove a mapped control',
    );
  };

  const addControl = (c: Control) => {
    const who = me();
    const item: BpControl = { id: uid('bpc'), processId: process.id, controlId: controlKey(c), why: `Manually added and verified by ${ROLE_SHORT[who.role] ?? who.role}.`, laws: c.laws, status: 'Accepted', manual: true, by: who.name, role: who.role, at: new Date().toISOString() };
    withApproval(
      { actionId: 'dept.bp.controlMapping.addControl', taskId: TASK, target: `bpc:${item.id}`, title: `Add control ${c.id} to ${process.name}`, changes: [{ label: 'Control', to: `${c.id} ${c.title}` }, { label: 'Status', to: 'Accepted (added manually)' }], action: { kind: 'list.add', list: 'bpControls', item: item as unknown as { id: string } } },
      () => {
        setControls((rows) => [...rows, item]);
        toast.success('Control added and accepted', `${c.id} ${c.title}`);
      },
      'add a control',
    );
  };

  const rows = () => [
    ['Control', 'Title', 'Category', 'Status', 'Why mapped', 'Laws', 'Accepted by', 'Accepted on', 'Internal note'],
    ...sorted.map((m) => {
      const c = findControl(controls, m.controlId);
      return [c?.id ?? '', c?.title ?? '', c?.category ?? '', m.status, m.why, m.laws.join('; '), m.by ?? '', fmtDay(m.at), m.note ?? ''];
    }),
  ];
  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <PageBody>
      <AgentCrumb label="Control Mapping" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-head">{process.name}</h2>
          <p className="text-xs text-muted">Suggested controls and applicable laws for this business process</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" data-action="dept.bp.controlMapping.addControl" onClick={() => setAdding(true)} disabled={!mapping.length}>
            <Plus size={13} /> Add Control <span className="rounded-sm bg-soft px-1 text-[10px] text-muted">{unmapped.length}</span>
          </Button>
          <Menu
            label="Export Report"
            align="right"
            actionId="dept.bp.controlMapping.exportMenu"
            items={[
              {
                label: 'Excel · Full Audit Workpaper',
                actionId: 'dept.bp.controlMapping.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.bp.controlMapping.export', kind: 'export', target: `cm-export:${process.id}`, title: `Export Control Mapping Excel for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                    () => (exportXlsx(`Control Mapping - ${process.name} - ${stamp}.xlsx`, rows(), 'Control Mapping'), toast.success('Export ready')),
                    'export control mapping',
                  ),
              },
              {
                label: 'CSV · Raw CSV Data',
                actionId: 'dept.bp.controlMapping.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.bp.controlMapping.export', kind: 'export', target: `cm-export:${process.id}`, title: `Export Control Mapping CSV for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                    () => (exportCsv(`Control Mapping - ${process.name} - ${stamp}.csv`, rows()), toast.success('Export ready')),
                    'export control mapping',
                  ),
              },
              {
                label: 'PDF · Executive Summary Report',
                actionId: 'dept.bp.controlMapping.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.bp.controlMapping.export', kind: 'export', target: `cm-export:${process.id}`, title: `Export Control Mapping PDF for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                    () => {
                      exportPdf(`Control Mapping - ${process.name} - ${stamp}.pdf`, `Control Mapping — ${process.name}`, [
                        `${accepted.length} of ${mapping.length} suggested controls accepted across ${laws.length} laws.`,
                        '',
                        ...rows().slice(1).map((r) => `${r[0]} ${r[1]} — ${r[3]}. ${r[4]}`),
                      ]);
                      toast.success('Export ready');
                    },
                    'export control mapping',
                  ),
              },
            ]}
          />
          <PassBadge actionId="dept.bp.controlMapping.runAgent" target={`cm-agent:${process.id}`} />
          <Button
            data-action="dept.bp.controlMapping.runAgent"
            onClick={() =>
              withApproval(
                { actionId: 'dept.bp.controlMapping.runAgent', kind: 'agent', target: `cm-agent:${process.id}`, title: `Run Control Mapping for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                agent.run,
                'run control mapping',
              )
            }
            disabled={agent.running}
          >
            <RefreshCw size={13} className={agent.running ? 'animate-spin' : ''} /> {mapping.length ? 'Regenerate Mapping' : 'Run Control Mapping'}
          </Button>
        </div>
      </div>
      <SummaryStrip process={process} metricLabel="Controls" metric={`${accepted.length} of ${mapping.length} Accepted`} />

      {agent.running ? (
        <AgentRunning title="Mapping controls…" steps={STEPS} step={agent.step} />
      ) : !mapping.length ? (
        <EmptyState
          className="mt-5"
          icon={<Sparkles size={24} />}
          title="Control mapping has not run for this process"
          body="The agent reads the record, scores every control in the framework and suggests the ones that apply, with the reason each was mapped."
          action={
            <Button
              data-action="dept.bp.controlMapping.runAgent"
              onClick={() =>
                withApproval(
                  { actionId: 'dept.bp.controlMapping.runAgent', kind: 'agent', target: `cm-agent:${process.id}`, title: `Run Control Mapping for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                  agent.run,
                  'run control mapping',
                )
              }
            >
              Run Control Mapping
            </Button>
          }
        />
      ) : (
        <div className="mt-5 grid grid-cols-[300px_1fr] gap-5">
          <aside className="space-y-3">
            <Card className="p-4">
              <div className="text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Process Context</div>
              <p className="mt-1.5 line-clamp-5 text-xs text-head">{ropa.purpose || ropa.description || 'No purpose recorded yet.'}</p>
            </Card>
            <div className="flex gap-1">
              {(['All', 'Accepted', 'Pending'] as const).map((f) => (
                <button key={f} data-action="dept.bp.controlMapping.filterStatus" onClick={() => setFilter(f)} className={clsx('rounded-sm px-2.5 py-1 text-[11px] font-medium', filter === f ? 'bg-primary text-white' : 'bg-soft text-muted hover:text-head')}>
                  {f} ({f === 'All' ? mapping.length : mapping.filter((m) => m.status === f).length})
                </button>
              ))}
            </div>
            <SearchInput data-action="dept.bp.controlMapping.search" placeholder="Search controls..." value={q} onChange={(e) => setQ(e.target.value)} />
            <Card className="max-h-[560px] overflow-y-auto">
              {shown.map((m) => {
                const c = findControl(controls, m.controlId);
                return (
                  <a key={m.id} data-action="dept.bp.controlMapping.jumpToControl" href={`#${m.id}`} className="flex items-center gap-2 border-b border-hair px-3 py-2 text-[11px] last:border-0 hover:bg-soft">
                    {m.status === 'Accepted' ? <CheckCircle2 size={13} className="shrink-0 text-ok" /> : <span className="mx-[3px] size-2 shrink-0 rounded-full bg-line" />}
                    <span className="font-mono text-muted">{c?.id}</span>
                    <span className="truncate text-head">{c?.title}</span>
                  </a>
                );
              })}
              {!shown.length && <p className="px-3 py-6 text-center text-[11px] text-muted">No controls match.</p>}
            </Card>
          </aside>

          <section className="min-w-0 space-y-3">
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <div className="text-xs text-head">
                <span className="font-semibold">{mapping.length} applicable controls</span> · {laws.length} laws
              </div>
              <Select aria-label="Laws Map" value={mapLaw} onChange={(e) => setMapLaw(e.target.value)} className="w-56">
                <option value="">Laws Map</option>
                {laws.map((l) => (
                  <option key={l} value={l}>
                    {l} ({mapping.filter((m) => m.laws.includes(l)).length})
                  </option>
                ))}
              </Select>
              <Select aria-label="Law filter" value={law} onChange={(e) => setLaw(e.target.value)} className="w-56">
                <option value="">All Regulations</option>
                {laws.map((l) => (
                  <option key={l} value={l}>
                    {l} ({mapping.filter((m) => m.laws.includes(l)).length})
                  </option>
                ))}
              </Select>
              <div className="ml-auto text-xs text-muted">
                Summary <span className="font-semibold text-head">{accepted.length} / {mapping.length}</span> accepted
              </div>
              {mapLaw && (
                <div className="w-full rounded-sm border border-hair bg-soft/50 p-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-head">{mapLaw}</div>
                  <div className="flex flex-wrap gap-1">
                    {sorted
                      .filter((m) => m.laws.includes(mapLaw))
                      .map((m) => (
                        <a key={m.id} data-action="dept.bp.controlMapping.jumpToControl" href={`#${m.id}`} className={clsx('rounded-sm px-1.5 py-0.5 font-mono text-[10px]', m.status === 'Accepted' ? 'bg-green-50 text-green-700' : 'bg-card text-muted')}>
                          {findControl(controls, m.controlId)?.id}
                        </a>
                      ))}
                  </div>
                </div>
              )}
            </Card>

            {pendingAdds.map(({ item }) => {
              const c = findControl(controls, item.controlId);
              return (
                <Card key={item.id} className="border-dashed p-4 opacity-70">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-head">Control {c?.id}</span>
                    <PendingBadge target={`bpc:${item.id}`} />
                  </div>
                  <div className="mt-1 text-sm font-medium text-head">{c?.title}</div>
                  <p className="mt-1 text-[11px] text-muted">Added manually. It appears in the mapping once approved.</p>
                </Card>
              );
            })}

            {shown.map((m) => {
              const c = findControl(controls, m.controlId);
              const pending = requests.some((r) => r.target === `bpc:${m.id}` && r.status === 'Pending');
              return (
                <Card key={m.id} className={clsx('scroll-mt-24 p-4', m.status === 'Accepted' && 'border-l-2 border-l-ok')}>
                  <div id={m.id} className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-head">Control {c?.id}</span>
                      {m.status === 'Accepted' ? (
                        <Pill tone="green">
                          <Check size={10} /> Accepted
                        </Pill>
                      ) : (
                        <Pill>Pending</Pill>
                      )}
                      {m.manual && <Pill tone="blue">Added manually</Pill>}
                      <PendingBadge target={`bpc:${m.id}`} />
                    </div>
                    <div className="flex gap-2">
                      {m.status === 'Pending' ? (
                        <>
                          <Button size="sm" variant="outline" className="text-danger" data-action="dept.bp.controlMapping.removeControl" disabled={pending} onClick={() => decide(m, 'Removed')}>
                            Reject
                          </Button>
                          <Button size="sm" data-action="dept.bp.controlMapping.acceptControl" disabled={pending} onClick={() => decide(m, 'Accepted')}>
                            <Check size={12} /> Accept Control
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" className="text-danger" data-action="dept.bp.controlMapping.removeControl" disabled={pending} onClick={() => decide(m, 'Removed')}>
                          Remove Control
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-head">{c?.title}</div>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {c?.category} · {c?.subCategory}
                  </p>
                  <div className="mt-3 rounded-sm border border-primary/20 bg-primary-soft/40 px-3 py-2">
                    <div className="text-[10px] font-semibold tracking-[0.06em] text-primary uppercase">Why mapped</div>
                    <p className="mt-0.5 text-xs text-head">{m.why}</p>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {m.laws.map((l) => (
                      <span key={l} className="rounded-sm bg-soft px-1.5 py-0.5 text-[10px] text-head">
                        {l}
                      </span>
                    ))}
                  </div>
                  {m.status === 'Accepted' && m.by && (
                    <p className="mt-2 text-[11px] text-muted">
                      Accepted by {m.by} · {ROLE_SHORT[m.role ?? ''] ?? m.role} · {fmtDay(m.at)}
                    </p>
                  )}
                  <InternalNote note={m.note} onSave={(note) => (setControls((rows) => rows.map((x) => (x.id === m.id ? { ...x, note } : x))), toast.success('Note saved'))} />
                </Card>
              );
            })}
            {!shown.length && <Card className="p-8 text-center text-xs text-muted">No controls match these filters.</Card>}
          </section>
        </div>
      )}

      <AddControlModal open={adding} onClose={() => setAdding(false)} unmapped={unmapped} onAdd={addControl} />
    </PageBody>
  );
}

function AddControlModal({ open, onClose, unmapped, onAdd }: { open: boolean; onClose: () => void; unmapped: Control[]; onAdd: (c: Control) => void }) {
  const [q, setQ] = useState('');
  const shown = unmapped.filter((c) => `${c.id} ${c.title} ${c.category}`.toLowerCase().includes(q.toLowerCase())).sort(byNumber);
  return (
    <Modal open={open} title="Add Control from Framework" onClose={onClose} width={640} footer={<Button onClick={onClose}>Done</Button>}>
      <p className="mb-3 rounded-sm bg-primary-soft/50 px-3 py-2 text-[11px] text-primary">Controls added manually are automatically accepted.</p>
      <div className="mb-3 flex items-center gap-2">
        <SearchInput data-action="dept.bp.controlMapping.addControlSearch" placeholder="Search controls..." value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" />
        <span className="text-[11px] text-muted">{unmapped.length} unmapped</span>
      </div>
      <div className="max-h-[420px] space-y-2 overflow-y-auto">
        {shown.map((c) => (
          <div key={controlKey(c)} className="flex items-start justify-between gap-3 rounded-sm border border-hair p-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-head">
                <span className="font-mono text-muted">{c.id}</span> {c.title}
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                {c.category} · {lawLabel(c.laws)}
              </div>
            </div>
            <Button size="sm" variant="outline" data-action="dept.bp.controlMapping.addControl" onClick={() => onAdd(c)}>
              <Plus size={12} /> Add & Accept
            </Button>
          </div>
        ))}
        {!shown.length && <p className="py-6 text-center text-xs text-muted">No unmapped controls match.</p>}
      </div>
    </Modal>
  );
}
