/** Agent 2: ROPA Gap Analysis. Findings against accepted controls, evidence and the process record. */
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, Pencil, Plus, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import { Button, Card, EmptyState, Field, Input, Menu, Modal, PageBody, Pill, SearchInput, Select, Textarea } from '../../../components/ui';
import { useApp } from '../../../store/app';
import { usePage } from '../../../store/ui';
import { toast } from '../../../toast/toast';
import { withApproval } from '../../../approvals/run';
import { usePendingAdds } from '../../../approvals/hooks';
import { PendingBadge, PassBadge } from '../../../approvals/PendingBadge';
import { useApprovals, type ApplyAction } from '../../../approvals/store';
import { deptById } from '../../../mock/companies';
import { exportCsv, exportPdf, exportXlsx } from '../../../lib/files';
import { uid } from '../../../lib/util';
import { isLinked, type Gap } from '../../../mock/records';
import { DIMENSIONS, STATUTES, executiveSummary, runGapAnalysis, type BpFinding, type FindingSeverity } from '../../../mock/ropa';
import { AgentCrumb, AgentRunning, InternalNote, SummaryStrip, fmtDay, me, useAgentRun, useProcessCtx } from './shared';

const TASK = 'accept-add-remove-or-reopen-gap-findings';
const STEPS = ['Reading the business process record', 'Checking accepted controls', 'Checking linked evidence', 'Comparing against applicable laws', 'Writing findings and remediation'];
const SEVERITIES: FindingSeverity[] = ['High', 'Medium', 'Low'];
const SEV_TONE: Record<FindingSeverity, 'red' | 'amber' | 'grey'> = { High: 'red', Medium: 'amber', Low: 'grey' };

const setFindings = (fn: (rows: BpFinding[]) => BpFinding[]) => useApp.getState().setRecords({ bpFindings: fn(useApp.getState().records.bpFindings) });
const lawPrefix = (r: string) => r.split(' ')[0]!;

export function GapAnalysisPage() {
  const { process, ropa } = useProcessCtx();
  const all = useApp((s) => s.records.bpFindings);
  const mapping = useApp((s) => s.records.bpControls);
  const controls = useApp((s) => s.records.controls);
  const evidence = useApp((s) => s.records.evidenceItems);
  const requests = useApprovals((s) => s.requests);
  const pendingAdds = usePendingAdds<BpFinding>('bpFindings').filter((p) => p.item.processId === process?.id);
  const [filter, setFilter] = useState<'All' | 'Open' | 'Accepted'>('All');
  const [q, setQ] = useState('');
  const [law, setLaw] = useState('');
  const [reg, setReg] = useState('');
  const [popover, setPopover] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [form, setForm] = useState<{ finding?: BpFinding } | null>(null);
  usePage('Gap Analysis', 'Findings against accepted controls, evidence, and this process record.');

  const findings = useMemo(() => all.filter((f) => f.processId === process?.id && f.status !== 'Removed'), [all, process?.id]);
  const files = evidence.filter((e) => process && isLinked(e, `Business process: ${process.name}`));
  const agent = useAgentRun(STEPS, () => {
    if (!process) return;
    const fresh = runGapAnalysis(process, ropa, mapping.filter((m) => m.processId === process.id), controls, files.filter((f) => f.status !== 'Verified').length);
    setFindings((rows) => {
      const mine = rows.filter((f) => f.processId === process.id);
      const keep = mine.filter((f) => f.status === 'Accepted' || f.custom || f.status === 'Removed');
      const titles = new Set(keep.map((f) => f.title));
      return [...rows.filter((f) => f.processId !== process.id), ...keep, ...fresh.filter((f) => !titles.has(f.title))];
    });
    toast.success('Gap analysis complete', `${fresh.length} findings for ${process.name}.`);
  });

  if (!process) return <PageBody>Business process not found.</PageBody>;
  const accepted = findings.filter((f) => f.status === 'Accepted');
  const open = findings.filter((f) => f.status === 'Open');
  const regs = Array.from(new Set(findings.flatMap((f) => f.regulations.map(lawPrefix)))).sort();
  const generated = findings.map((f) => f.generatedAt).filter(Boolean).sort().pop();
  const shown = findings.filter(
    (f) =>
      (filter === 'All' || f.status === filter) &&
      (!law || f.regulations.some((r) => lawPrefix(r) === law)) &&
      (!reg || f.regulations.includes(reg)) &&
      `${f.title} ${f.description} ${f.dimension}`.toLowerCase().includes(q.toLowerCase()),
  );
  const sorted = [...shown].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  const dept = deptById(process.department)?.name ?? process.department;

  const isPending = (f: BpFinding) => requests.some((r) => r.target === `bpf:${f.id}` && r.status === 'Pending');

  const toGap = (f: BpFinding, id: string): Gap => ({
    id,
    title: f.title,
    source: 'Business Process',
    sourceDetail: process.name,
    department: dept,
    severity: f.severity,
    status: 'Open',
    owner: process.owner,
    description: f.description,
    gapType: f.dimension === 'Field Completeness' ? 'Documentation' : f.dimension === 'Evidence Support' ? 'Documentation' : 'Compliance',
    controls: f.controls.join(', '),
    law: f.regulations.join(', '),
    residualRisk: 'Low',
    createdAt: new Date().toISOString(),
    actions: [],
  });

  const nextGapId = () => {
    const nums = useApp.getState().records.gaps.map((g) => Number(/^GAP-(\d+)$/.exec(g.id)?.[1] ?? 0));
    return `GAP-${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
  };

  const decide = (f: BpFinding, to: 'Accepted' | 'Removed' | 'Open') => {
    const who = me();
    let action: ApplyAction;
    let run: () => void;
    if (to === 'Accepted') {
      const gapId = nextGapId();
      const patch = { status: 'Accepted', gapId, by: who.name, at: new Date().toISOString() };
      action = { kind: 'batch', actions: [{ kind: 'list.update', list: 'bpFindings', id: f.id, patch }, { kind: 'list.add', list: 'gaps', item: toGap(f, gapId) as unknown as { id: string }, prepend: true }] };
      run = () => {
        setFindings((rows) => rows.map((x) => (x.id === f.id ? ({ ...x, ...patch } as BpFinding) : x)));
        useApp.getState().setRecords({ gaps: [toGap(f, gapId), ...useApp.getState().records.gaps] });
        toast.success('Gap accepted', `${gapId} added to the Gap Analysis register.`);
      };
    } else if (to === 'Open') {
      const patch = { status: 'Open', gapId: undefined };
      action = { kind: 'batch', actions: [{ kind: 'list.update', list: 'bpFindings', id: f.id, patch }, ...(f.gapId ? [{ kind: 'list.remove' as const, list: 'gaps' as const, id: f.gapId }] : [])] };
      run = () => {
        setFindings((rows) => rows.map((x) => (x.id === f.id ? ({ ...x, ...patch } as BpFinding) : x)));
        if (f.gapId) useApp.getState().setRecords({ gaps: useApp.getState().records.gaps.filter((g) => g.id !== f.gapId) });
        toast.success('Finding re-opened', f.gapId ? `${f.gapId} removed from the register.` : f.title);
      };
    } else {
      action = { kind: 'list.update', list: 'bpFindings', id: f.id, patch: { status: 'Removed' } };
      run = () => {
        setFindings((rows) => rows.map((x) => (x.id === f.id ? { ...x, status: 'Removed' } : x)));
        toast.success('Finding removed', f.title);
      };
    }
    const verb = to === 'Accepted' ? 'Accept' : to === 'Open' ? 'Re-open' : 'Remove';
    withApproval(
      {
        actionId: 'dept.bp.gapAnalysis.decideFinding',
        taskId: TASK,
        target: `bpf:${f.id}`,
        title: `${verb} gap "${f.title}" (${process.name})`,
        changes: [
          { label: 'Finding', to: f.title },
          { label: 'Severity', to: f.severity },
          { label: 'Status', from: f.status, to: to === 'Accepted' ? 'Accepted (In register)' : to },
          { label: 'Remediation', to: f.remediation },
        ],
        action,
      },
      run,
      `${verb.toLowerCase()} a gap finding`,
    );
  };

  const saveForm = (v: Omit<BpFinding, 'id' | 'processId' | 'status'>) => {
    const existing = form?.finding;
    if (existing) {
      const patch = { title: v.title, severity: v.severity, dimension: v.dimension, description: v.description, remediation: v.remediation, regulations: v.regulations };
      const gapPatch = { title: v.title, severity: v.severity, description: v.description, law: v.regulations.join(', ') };
      const action: ApplyAction = existing.gapId
        ? { kind: 'batch', actions: [{ kind: 'list.update', list: 'bpFindings', id: existing.id, patch }, { kind: 'list.update', list: 'gaps', id: existing.gapId, patch: gapPatch }] }
        : { kind: 'list.update', list: 'bpFindings', id: existing.id, patch };
      const changes = (Object.keys(patch) as (keyof typeof patch)[])
        .filter((k) => String(existing[k]) !== String(patch[k]))
        .map((k) => ({ label: k[0]!.toUpperCase() + k.slice(1), from: String(existing[k]) || '—', to: String(patch[k]) || '—' }));
      if (!changes.length) return setForm(null);
      withApproval(
        { actionId: 'dept.bp.gapAnalysis.editFinding', taskId: TASK, target: `bpf:${existing.id}`, title: `Edit gap "${existing.title}" (${process.name})`, changes, action },
        () => {
          setFindings((rows) => rows.map((x) => (x.id === existing.id ? { ...x, ...patch } : x)));
          if (existing.gapId) useApp.getState().setRecords({ gaps: useApp.getState().records.gaps.map((g) => (g.id === existing.gapId ? { ...g, ...gapPatch } : g)) });
          toast.success('Gap saved', v.title);
        },
        'edit a gap finding',
      );
    } else {
      const item: BpFinding = { ...v, id: uid('bpf'), processId: process.id, status: 'Open', custom: true, controls: [], generatedAt: new Date().toISOString() };
      withApproval(
        { actionId: 'dept.bp.gapAnalysis.editFinding', taskId: TASK, target: `bpf:${item.id}`, title: `Add custom gap "${item.title}" (${process.name})`, changes: [{ label: 'Title', to: item.title }, { label: 'Severity', to: item.severity }, { label: 'Dimension', to: item.dimension }, { label: 'Remediation', to: item.remediation || '—' }], action: { kind: 'list.add', list: 'bpFindings', item: item as unknown as { id: string } } },
        () => {
          setFindings((rows) => [...rows, item]);
          toast.success('Custom gap added', item.title);
        },
        'add a custom gap',
      );
    }
    setForm(null);
  };

  const rows = () => [
    ['Title', 'Severity', 'Dimension', 'Status', 'Description', 'Remediation', 'Controls', 'Regulations', 'Register gap', 'Custom', 'Internal note'],
    ...findings.map((f) => [f.title, f.severity, f.dimension, f.status === 'Accepted' ? 'In register' : f.status, f.description, f.remediation, f.controls.join('; '), f.regulations.join('; '), f.gapId ?? '', f.custom ? 'Yes' : '', f.note ?? '']),
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  const summary = executiveSummary(process, findings);

  return (
    <PageBody>
      <AgentCrumb label="Gap Analysis" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-head">{process.name}</h2>
          <p className="text-xs text-muted">Findings against accepted controls, evidence, and this process record.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" data-action="dept.bp.gapAnalysis.editFinding" onClick={() => setForm({})}>
            <Plus size={13} /> Add Custom Gap
          </Button>
          <Menu
            label="Export Report"
            align="right"
            actionId="dept.bp.gapAnalysis.exportMenu"
            items={[
              {
                label: 'Excel · Full Audit Workpaper',
                actionId: 'dept.bp.gapAnalysis.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.bp.gapAnalysis.export', kind: 'export', target: `ga-export:${process.id}`, title: `Export Gap Analysis Excel for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                    () => (exportXlsx(`Gap Analysis - ${process.name} - ${stamp}.xlsx`, rows(), 'Findings'), toast.success('Export ready')),
                    'export gap analysis',
                  ),
              },
              {
                label: 'CSV · Raw CSV Data',
                actionId: 'dept.bp.gapAnalysis.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.bp.gapAnalysis.export', kind: 'export', target: `ga-export:${process.id}`, title: `Export Gap Analysis CSV for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                    () => (exportCsv(`Gap Analysis - ${process.name} - ${stamp}.csv`, rows()), toast.success('Export ready')),
                    'export gap analysis',
                  ),
              },
              {
                label: 'PDF · Executive Summary Report',
                actionId: 'dept.bp.gapAnalysis.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.bp.gapAnalysis.export', kind: 'export', target: `ga-export:${process.id}`, title: `Export Gap Analysis PDF for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                    () => (exportPdf(`Gap Analysis - ${process.name} - ${stamp}.pdf`, `Gap Analysis — ${process.name}`, [summary, '', ...findings.map((f) => `[${f.severity}] ${f.title} — ${f.status === 'Accepted' ? 'In register' : f.status}. ${f.remediation}`)]), toast.success('Export ready')),
                    'export gap analysis',
                  ),
              },
            ]}
          />
          <PassBadge actionId="dept.bp.gapAnalysis.runAgent" target={`ga-agent:${process.id}`} />
          <Button
            data-action="dept.bp.gapAnalysis.runAgent"
            onClick={() =>
              withApproval(
                { actionId: 'dept.bp.gapAnalysis.runAgent', kind: 'agent', target: `ga-agent:${process.id}`, title: `Run Gap Analysis for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                agent.run,
                'run gap analysis',
              )
            }
            disabled={agent.running}
          >
            <RefreshCw size={13} className={agent.running ? 'animate-spin' : ''} /> {findings.length ? 'Re-run Analysis' : 'Run Gap Analysis'}
          </Button>
        </div>
      </div>
      <SummaryStrip process={process} metricLabel="Findings" metric={`${accepted.length} of ${findings.length} Accepted`} />

      {agent.running ? (
        <AgentRunning title="Running ROPA gap analysis…" steps={STEPS} step={agent.step} />
      ) : !findings.length && !pendingAdds.length ? (
        <EmptyState
          className="mt-5"
          icon={<Sparkles size={24} />}
          title="Gap analysis has not run for this process"
          body="The agent checks the record against accepted controls, linked evidence and the applicable laws, and lists what is missing with a remediation for each finding."
          action={
            <Button
              data-action="dept.bp.gapAnalysis.runAgent"
              onClick={() =>
                withApproval(
                  { actionId: 'dept.bp.gapAnalysis.runAgent', kind: 'agent', target: `ga-agent:${process.id}`, title: `Run Gap Analysis for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                  agent.run,
                  'run gap analysis',
                )
              }
            >
              Run Gap Analysis
            </Button>
          }
        />
      ) : (
        <div className="mt-5 grid grid-cols-[300px_1fr] gap-5">
          <aside className="space-y-3">
            <Card className="p-4">
              <div className="text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Process context</div>
              <p className="mt-1.5 line-clamp-4 text-xs text-head">{ropa.purpose || ropa.description || 'No purpose recorded yet.'}</p>
              <a data-action="dept.bp.gapAnalysis.jumpToSummary" href="#exec-summary" className="mt-2 inline-block text-[11px] font-medium text-primary hover:underline">
                Executive summary
              </a>
            </Card>
            <div className="flex gap-1">
              {(['All', 'Open', 'Accepted'] as const).map((f) => (
                <button key={f} data-action="dept.bp.gapAnalysis.filterStatus" onClick={() => setFilter(f)} className={clsx('rounded-sm px-2.5 py-1 text-[11px] font-medium', filter === f ? 'bg-primary text-white' : 'bg-soft text-muted hover:text-head')}>
                  {f} ({f === 'All' ? findings.length : f === 'Open' ? open.length : accepted.length})
                </button>
              ))}
            </div>
            <SearchInput data-action="dept.bp.gapAnalysis.search" placeholder="Search findings..." value={q} onChange={(e) => setQ(e.target.value)} />
            <Card className="max-h-[560px] overflow-y-auto">
              {SEVERITIES.map((sev) => {
                const group = sorted.filter((f) => f.severity === sev);
                if (!group.length) return null;
                return (
                  <div key={sev}>
                    <div className="bg-soft/60 px-3 py-1.5 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{sev}</div>
                    {group.map((f) => (
                      <a key={f.id} data-action="dept.bp.gapAnalysis.jumpToFinding" href={`#${f.id}`} className="flex items-center gap-2 border-b border-hair px-3 py-2 text-[11px] last:border-0 hover:bg-soft">
                        {f.status === 'Accepted' ? <Check size={12} className="shrink-0 text-ok" /> : <span className={clsx('mx-[3px] size-2 shrink-0 rounded-full', sev === 'High' ? 'bg-danger' : sev === 'Medium' ? 'bg-warn' : 'bg-line')} />}
                        <span className="truncate text-head">{f.title}</span>
                      </a>
                    ))}
                  </div>
                );
              })}
              {!sorted.length && <p className="px-3 py-6 text-center text-[11px] text-muted">No findings match.</p>}
            </Card>
          </aside>

          <section className="min-w-0 space-y-3">
            <Card className="flex flex-wrap items-center gap-3 p-4 text-xs">
              <span className="text-head">
                <span className="font-semibold">{files.length} files</span> ({new Set(files.map((f) => f.linkedTo)).size} fields)
              </span>
              <span className="text-muted">Generated {generated ? new Date(generated).toLocaleDateString('en-GB') : '—'}</span>
              <Select aria-label="Law filter" value={law} onChange={(e) => setLaw(e.target.value)} className="w-44">
                <option value="">All Regulations</option>
                {regs.map((r) => (
                  <option key={r} value={r}>
                    {r === 'IN' ? 'India' : r === 'US' ? 'United States' : r === 'MX' ? 'Mexico' : r}
                  </option>
                ))}
              </Select>
              {reg && (
                <Pill tone="blue">
                  Active filter: {reg}
                  <button aria-label="Clear regulation filter" data-action="dept.bp.gapAnalysis.clearRegulationFilter" onClick={() => setReg('')}>
                    <X size={10} />
                  </button>
                </Pill>
              )}
              <span className="ml-auto text-muted">
                Summary{' '}
                <span className="font-semibold text-head">
                  {SEVERITIES.map((s) => `${open.filter((f) => f.severity === s).length} ${s}`).join(', ')}, {accepted.length} / {findings.length} accepted
                </span>
              </span>
            </Card>

            <Card className="p-4">
              <div id="exec-summary" className="scroll-mt-24 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Executive summary</div>
              <p className="mt-1.5 text-xs leading-relaxed text-head">{summary}</p>
            </Card>

            {pendingAdds.map(({ item }) => (
              <Card key={item.id} className="border-dashed p-4 opacity-70">
                <div className="flex items-center gap-2">
                  <Pill tone={SEV_TONE[item.severity]}>{item.severity}</Pill>
                  <Pill tone="indigo">Custom Gap</Pill>
                  <PendingBadge target={`bpf:${item.id}`} />
                </div>
                <div className="mt-1.5 text-sm font-semibold text-head">{item.title}</div>
                <p className="mt-1 text-[11px] text-muted">It appears in the findings once approved.</p>
              </Card>
            ))}

            {sorted.map((f) => {
              const pending = isPending(f);
              const more = expanded.includes(f.id);
              return (
                <Card key={f.id} className={clsx('scroll-mt-24 p-4', f.status === 'Accepted' && 'border-l-2 border-l-ok')}>
                  <div id={f.id} className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone={SEV_TONE[f.severity]}>{f.severity}</Pill>
                      {f.status === 'Accepted' && (
                        <Pill tone="green">
                          <Check size={10} /> In register{f.gapId ? ` · ${f.gapId}` : ''}
                        </Pill>
                      )}
                      {f.custom && <Pill tone="indigo">Custom Gap</Pill>}
                      <PendingBadge target={`bpf:${f.id}`} />
                    </div>
                    <span className="text-[11px] text-muted">{f.dimension}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-head">{f.title}</div>
                  <p className="mt-1 text-xs text-head">{f.description}</p>
                  {f.details && more && <p className="mt-1 text-xs text-muted">{f.details}</p>}
                  {f.details && (
                    <button data-action="dept.bp.gapAnalysis.toggleRecommendation" className="mt-1 text-[11px] font-medium text-primary hover:underline" onClick={() => setExpanded(more ? expanded.filter((x) => x !== f.id) : [...expanded, f.id])}>
                      {more ? 'Show less' : 'Show full details'}
                    </button>
                  )}
                  {f.remediation && (
                    <div className="mt-3 rounded-sm border border-ok/30 bg-green-50/60 px-3 py-2 dark:bg-green-950/30">
                      <div className="text-[10px] font-semibold tracking-[0.06em] text-ok uppercase">Remediation</div>
                      <p className="mt-0.5 text-xs text-head">{f.remediation}</p>
                    </div>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {f.controls.map((c) => (
                      <span key={c} className="rounded-sm bg-primary-soft px-1.5 py-0.5 font-mono text-[10px] text-primary">
                        {c}
                      </span>
                    ))}
                    {f.regulations.map((r) => (
                      <span key={r} className="relative">
                        <button data-action="dept.bp.gapAnalysis.openStatute" onClick={() => setPopover(popover === `${f.id}:${r}` ? null : `${f.id}:${r}`)} className={clsx('rounded-sm px-1.5 py-0.5 text-[10px]', reg === r ? 'bg-primary text-white' : 'bg-soft text-head hover:bg-primary-soft')}>
                          {r}
                        </button>
                        {popover === `${f.id}:${r}` && (
                          <div className="absolute top-6 left-0 z-20 w-72 rounded-sm border border-hair bg-card p-3 shadow-lg">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-head">{r}</span>
                              {reg === r && <Pill tone="blue">Active filter</Pill>}
                            </div>
                            <p className="mt-1 text-[11px] text-muted">{STATUTES[r] ?? 'Statute text not available in the demo.'}</p>
                            <Button
                              size="sm"
                              variant="outline"
                              data-action="dept.bp.gapAnalysis.filterByRegulation"
                              className="mt-2"
                              onClick={() => {
                                setReg(reg === r ? '' : r);
                                setPopover(null);
                              }}
                            >
                              {reg === r ? 'Clear filter' : 'Filter findings to this section'}
                            </Button>
                          </div>
                        )}
                      </span>
                    ))}
                  </div>
                  {f.status === 'Accepted' && f.by && (
                    <p className="mt-2 text-[11px] text-muted">
                      Accepted by {f.by} · {fmtDay(f.at)}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hair pt-3">
                    <InternalNote note={f.note} onSave={(note) => (setFindings((rows) => rows.map((x) => (x.id === f.id ? { ...x, note } : x))), toast.success('Note saved'))} />
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" data-action="dept.bp.gapAnalysis.editFinding" disabled={pending} onClick={() => setForm({ finding: f })}>
                        <Pencil size={12} /> Edit
                      </Button>
                      {f.status === 'Open' ? (
                        <>
                          <Button size="sm" variant="outline" className="text-danger" data-action="dept.bp.gapAnalysis.decideFinding" disabled={pending} onClick={() => decide(f, 'Removed')}>
                            Remove
                          </Button>
                          <Button size="sm" className="bg-ok hover:bg-ok/90" data-action="dept.bp.gapAnalysis.decideFinding" disabled={pending} onClick={() => decide(f, 'Accepted')}>
                            <Check size={12} /> Accept Gap
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" data-action="dept.bp.gapAnalysis.decideFinding" disabled={pending} onClick={() => decide(f, 'Open')}>
                          <RotateCcw size={12} /> Re-open
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
            {!sorted.length && <Card className="p-8 text-center text-xs text-muted">No findings match these filters.</Card>}
          </section>
        </div>
      )}

      <GapForm open={!!form} finding={form?.finding} onClose={() => setForm(null)} onSave={saveForm} />
    </PageBody>
  );
}

function GapForm({ open, finding, onClose, onSave }: { open: boolean; finding?: BpFinding; onClose: () => void; onSave: (v: Omit<BpFinding, 'id' | 'processId' | 'status'>) => void }) {
  const blank = { title: '', severity: 'High' as FindingSeverity, dimension: 'Security Controls', description: '', remediation: '', regs: '' };
  const [v, setV] = useState(blank);
  const [key, setKey] = useState<string | undefined>('init');
  const id = open ? (finding?.id ?? 'new') : undefined;
  if (id !== key) {
    setKey(id);
    if (open) setV(finding ? { title: finding.title, severity: finding.severity, dimension: finding.dimension, description: finding.description, remediation: finding.remediation, regs: finding.regulations.join(', ') } : blank);
  }
  const submit = () => {
    if (!v.title.trim()) return toast.error('Gap title is required');
    onSave({ title: v.title.trim(), severity: v.severity, dimension: v.dimension, description: v.description.trim(), remediation: v.remediation.trim(), regulations: v.regs.split(',').map((x) => x.trim()).filter(Boolean), controls: finding?.controls ?? [], custom: finding?.custom });
  };
  return (
    <Modal
      open={open}
      title={finding ? 'Edit gap' : 'Add custom gap'}
      onClose={onClose}
      width={560}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button data-action="dept.bp.gapAnalysis.editFinding" onClick={submit}>{finding ? 'Save gap' : 'Add gap'}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Gap title">
          <Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="e.g. Unencrypted backup storage for candidate files" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Severity">
            <Select value={v.severity} onChange={(e) => setV({ ...v, severity: e.target.value as FindingSeverity })}>
              {SEVERITIES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Dimension">
            <Select value={v.dimension} onChange={(e) => setV({ ...v, dimension: e.target.value })}>
              {DIMENSIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description">
          <Textarea value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder="Explain the finding or the missing field or evidence." />
        </Field>
        <Field label="Remediation">
          <Textarea value={v.remediation} onChange={(e) => setV({ ...v, remediation: e.target.value })} placeholder="e.g. Enable AES-256 encryption at rest on backup storage." />
        </Field>
        <Field label="Regulations (comma separated)">
          <Input value={v.regs} onChange={(e) => setV({ ...v, regs: e.target.value })} placeholder="e.g. DPDPA s.8(5), CCPA 1798.150" />
        </Field>
      </div>
    </Modal>
  );
}
