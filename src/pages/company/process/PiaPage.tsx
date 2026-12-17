/** Agent 3: Privacy Impact Assessment. Phase 1 answers from the record; Phase 2 detailed risk assessment. */
import { Fragment, useEffect, useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, ChevronDown, ChevronRight, Download, Lock, RefreshCw, Save, Sparkles } from 'lucide-react';
import { Button, Card, EmptyState, PageBody, Pill, Select, Textarea } from '../../../components/ui';
import { useApp } from '../../../store/app';
import { usePage } from '../../../store/ui';
import { toast } from '../../../toast/toast';
import { submitLabel, withApproval } from '../../../approvals/run';
import { PendingBadge, PassBadge } from '../../../approvals/PendingBadge';
import { useAuth } from '../../../auth/useAuth';
import { exportPdf } from '../../../lib/files';
import { IMPACT_SUGGESTIONS, PIA_QUESTIONS, RISK_LEVELS, SOURCE_SUGGESTIONS, THREAT_SUGGESTIONS, runPia, type Pia, type PiaRisk, type RiskLevel } from '../../../mock/ropa';
import { AgentCrumb, AgentRunning, SummaryStrip, useAgentRun, useProcessCtx } from './shared';

const TASK = 'save-the-pia-assessment';
const STEPS = ['Reading the business process record', 'Reading gap findings', 'Answering the eleven Phase 1 questions', 'Rating overall risk'];
const rank = (l: RiskLevel | '') => (l ? RISK_LEVELS.indexOf(l) + 1 : 0);
export const overallOf = (r: PiaRisk): RiskLevel | '' => (!r.severity || !r.likelihood ? '' : rank(r.severity) + rank(r.likelihood) >= 5 ? 'High' : rank(r.severity) + rank(r.likelihood) >= 4 ? 'Medium' : 'Low');
const riskDone = (r: PiaRisk) => r.impacts.length > 0 && r.threats.length > 0 && r.sources.length > 0 && !!r.severity && !!r.likelihood;
const LEVEL_TONE: Record<RiskLevel, 'red' | 'amber' | 'green'> = { High: 'red', Medium: 'amber', Low: 'green' };

function RiskBars({ level }: { level: RiskLevel }) {
  const n = rank(level);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex items-end gap-0.5">
        {[1, 2, 3].map((i) => (
          <span key={i} className={clsx('w-1 rounded-sm', i <= n ? (level === 'High' ? 'bg-danger' : level === 'Medium' ? 'bg-warn' : 'bg-ok') : 'bg-line')} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      <span className={level === 'High' ? 'text-danger' : level === 'Medium' ? 'text-warn' : 'text-ok'}>{level}</span>
    </span>
  );
}

export function PiaPage() {
  const { process, ropa } = useProcessCtx();
  const stored = useApp((s) => s.records.pias.find((p) => p.id === process?.id));
  const findings = useApp((s) => s.records.bpFindings);
  const role = useAuth((s) => s.role);
  const [phase, setPhase] = useState<1 | 2>(1);
  const [draft, setDraft] = useState<Pia | null>(stored ?? null);
  const [openSrc, setOpenSrc] = useState<number[]>([]);
  usePage('Privacy Impact Assessment', 'Phase 1 assessment and Phase 2 detailed risk analysis');
  useEffect(() => setDraft(stored ?? null), [stored]);

  const agent = useAgentRun(STEPS, () => {
    if (!process) return;
    const fresh = runPia(process, ropa, findings.filter((f) => f.processId === process.id));
    // Re-running Phase 1 keeps Phase 2 work and reviewer notes.
    setDraft((d) => (d ? { ...fresh, answers: fresh.answers.map((a, i) => ({ ...a, notes: d.answers[i]?.notes ?? '' })), p2Summary: d.p2Summary, p2Plan: d.p2Plan, context: d.context, proportionality: d.proportionality, rights: d.rights, measures: d.measures, risks: d.risks, savedAt: d.savedAt, p2SavedAt: d.p2SavedAt } : fresh));
    toast.success('Phase 1 assessment ready', 'Review the answers, then select Save Assessment.');
  });

  if (!process) return <PageBody>Business process not found.</PageBody>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(stored ?? null);

  const save = (extra: Partial<Pia> = {}) => {
    if (!draft) return;
    const next: Pia = { ...draft, ...extra, savedAt: new Date().toISOString() };
    const exists = useApp.getState().records.pias.some((p) => p.id === process.id);
    withApproval(
      {
        actionId: 'dept.bp.pia.save',
        taskId: TASK,
        target: `pia:${process.id}`,
        title: `Save PIA for ${process.name}`,
        changes: [
          { label: 'Overall risk', from: stored?.overallRisk ?? '—', to: next.overallRisk },
          { label: 'Executive summary', to: next.summary.slice(0, 200) || '—' },
          { label: 'Recommendations', to: next.recommendations.slice(0, 200) || '—' },
          { label: 'Phase 2 risks assessed', to: `${next.risks.filter(riskDone).length} of ${next.risks.length}` },
        ],
        action: exists ? { kind: 'list.update', list: 'pias', id: process.id, patch: next as unknown as Record<string, unknown> } : { kind: 'list.add', list: 'pias', item: next as unknown as { id: string } },
      },
      () => {
        const pias = useApp.getState().records.pias;
        useApp.getState().setRecords({ pias: exists ? pias.map((p) => (p.id === process.id ? next : p)) : [...pias, next] });
        toast.success('Assessment saved', process.name);
      },
      'save the PIA',
    );
  };

  const exportIt = () => {
    if (!draft) return;
    exportPdf(`PIA - ${process.name}.pdf`, `Privacy Impact Assessment — ${process.name}`, [
      `Overall risk: ${draft.overallRisk}`,
      '',
      `Executive summary: ${draft.summary}`,
      `DPO recommendations: ${draft.recommendations.replace(/\n/g, ' ')}`,
      '',
      ...PIA_QUESTIONS.map((q, i) => `${i + 1}.0 ${q}: ${draft.answers[i]?.answer ?? ''}${draft.answers[i]?.notes ? ` (Reviewer: ${draft.answers[i]!.notes})` : ''}`),
      '',
      'Phase 2 — Material risks',
      ...draft.risks.map((r) => `${r.id} ${r.name}: severity ${r.severity || '—'}, likelihood ${r.likelihood || '—'}, overall ${overallOf(r) || 'Pending'}`),
    ]);
    toast.success('Export ready', `PIA - ${process.name}.pdf`);
  };

  return (
    <PageBody>
      <AgentCrumb label="Privacy Impact Assessment" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-head">{process.name}</h2>
          <PendingBadge target={`pia:${process.id}`} />
        </div>
        <div className="flex items-center gap-2">
          <PassBadge actionId="dept.bp.pia.exportPdf" target={`pia-export:${process.id}`} />
          <Button
            variant="outline"
            data-action="dept.bp.pia.exportPdf"
            onClick={() =>
              withApproval(
                { actionId: 'dept.bp.pia.exportPdf', kind: 'export', target: `pia-export:${process.id}`, title: `Export PIA PDF for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                exportIt,
                'export PIA PDF',
              )
            }
            disabled={!draft}
          >
            <Download size={13} /> Export PDF
          </Button>
          <Button data-action="dept.bp.pia.save" onClick={() => save()} disabled={!draft || !dirty}>
            <Save size={13} /> {submitLabel(role, TASK, 'Save Changes')}
          </Button>
        </div>
      </div>
      <SummaryStrip process={process} metricLabel="Overall Risk" metric={draft ? <RiskBars level={draft.overallRisk} /> : '—'} />

      {agent.running ? (
        <AgentRunning title="Running Phase 1 assessment…" steps={STEPS} step={agent.step} />
      ) : !draft ? (
        <EmptyState
          className="mt-5"
          icon={<Sparkles size={24} />}
          title="No impact assessment for this process yet"
          body="Phase 1 answers eleven screening questions from the business process record. Phase 2 then rates each material risk."
          action={
            <Button
              data-action="dept.bp.pia.runAgent"
              onClick={() =>
                withApproval(
                  { actionId: 'dept.bp.pia.runAgent', kind: 'agent', target: `pia-agent:${process.id}`, title: `Run Phase 1 PIA for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                  agent.run,
                  'run PIA assessment',
                )
              }
            >
              Run Phase 1 Assessment
            </Button>
          }
        />
      ) : (
        <>
          <div className="mt-5 flex gap-1 border-b border-hair">
            {([1, 2] as const).map((p) => (
              <button key={p} data-action="dept.bp.pia.selectPhase" onClick={() => setPhase(p)} className={clsx('-mb-px border-b-2 px-4 py-2.5 text-xs font-medium', phase === p ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-head')}>
                Phase {p}
              </button>
            ))}
          </div>
          {phase === 1 ? (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                <Card className="p-4">
                  <div className="mb-1.5 text-xs font-semibold text-head">Executive Summary</div>
                  <Textarea className="h-28" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} placeholder="High-level DPO assessment summary..." />
                </Card>
                <Card className="p-4">
                  <div className="mb-1.5 text-xs font-semibold text-head">DPO Recommendations</div>
                  <Textarea className="h-28" value={draft.recommendations} onChange={(e) => setDraft({ ...draft, recommendations: e.target.value })} placeholder="Actions needed to mitigate risks or address missing information..." />
                </Card>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted">Overall risk</span>
                <Select aria-label="Overall risk" value={draft.overallRisk} onChange={(e) => setDraft({ ...draft, overallRisk: e.target.value as RiskLevel })} className="w-32">
                  {RISK_LEVELS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </Select>
              </div>
              {PIA_QUESTIONS.map((q, i) => {
                const a = draft.answers[i] ?? { answer: '', sources: [], notes: '' };
                const setA = (patch: Partial<typeof a>) => setDraft({ ...draft, answers: draft.answers.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                const srcOpen = openSrc.includes(i);
                return (
                  <Card key={q} className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold text-head">
                        <span className="mr-1.5 font-mono text-primary">{i + 1}.0</span>
                        {q}
                      </div>
                      <button data-action="dept.bp.pia.toggleSources" className="flex items-center gap-1 text-[11px] text-primary" onClick={() => setOpenSrc(srcOpen ? openSrc.filter((x) => x !== i) : [...openSrc, i])}>
                        Data Sources [{a.sources.length}] {srcOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </button>
                    </div>
                    {srcOpen && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {a.sources.map((s) => (
                          <span key={s} className="rounded-sm bg-soft px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                    <Textarea className="mt-2" value={a.answer} onChange={(e) => setA({ answer: e.target.value })} />
                    <Textarea className="mt-2 h-14 bg-soft/40" value={a.notes} onChange={(e) => setA({ notes: e.target.value })} placeholder="Reviewer notes / flags — add annotations, override reasons, or follow-up details..." />
                  </Card>
                );
              })}
              <div className="flex items-center justify-end gap-2">
                <PassBadge actionId="dept.bp.pia.runAgent" target={`pia-agent:${process.id}`} />
                <Button
                  variant="outline"
                  data-action="dept.bp.pia.runAgent"
                  onClick={() =>
                    withApproval(
                      { actionId: 'dept.bp.pia.runAgent', kind: 'agent', target: `pia-agent:${process.id}`, title: `Re-run Phase 1 PIA for ${process.name}`, changes: [], action: { kind: 'pass.grant' } },
                      agent.run,
                      're-run PIA assessment',
                    )
                  }
                >
                  <RefreshCw size={13} /> Re-run Phase 1 Assessment
                </Button>
                <Button data-action="dept.bp.pia.save" onClick={() => save()} disabled={!dirty}>
                  {submitLabel(role, TASK, 'Save Assessment')}
                </Button>
              </div>
            </div>
          ) : (
            <Phase2 draft={draft} setDraft={setDraft} onSave={(extra) => save(extra)} dirty={dirty} role={role} />
          )}
        </>
      )}
    </PageBody>
  );
}

/* ---------------- Phase 2 ---------------- */
function Phase2({ draft, setDraft, onSave, dirty, role }: { draft: Pia; setDraft: (p: Pia) => void; onSave: (extra?: Partial<Pia>) => void; dirty: boolean; role: ReturnType<typeof useAuth.getState>['role'] }) {
  const [openSec, setOpenSec] = useState<string>('R1');
  const foundation = [
    ['context', '1 Context'],
    ['proportionality', '2 Proportionality and necessity'],
    ['rights', '2 Rights controls'],
    ['measures', '3 Planned or existing measures'],
  ] as const;
  const filled = foundation.filter(([k]) => draft[k].trim()).length;
  const setRisk = (id: string, patch: Partial<PiaRisk>) => setDraft({ ...draft, risks: draft.risks.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const rerun = () => {
    const assessed = draft.risks.filter(riskDone);
    const high = assessed.filter((r) => overallOf(r) === 'High');
    setDraft({
      ...draft,
      p2Summary: assessed.length
        ? `${assessed.length} of ${draft.risks.length} material risks assessed. ${high.length ? `High overall: ${high.map((r) => `${r.id} ${r.name.toLowerCase()}`).join(', ')}.` : 'None is rated high overall.'}`
        : 'No material risks have been assessed yet. Complete the consultant questions for R1 to begin.',
      p2Plan: assessed.map((r) => `• ${r.id} ${r.name}: ${r.measures || 'define mitigating measures'}`).join('\n'),
      overallRisk: high.length ? 'High' : assessed.some((r) => overallOf(r) === 'Medium') ? 'Medium' : draft.overallRisk,
    });
    toast.success('Phase 2 assessment updated');
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-head">Phase 2: Detailed Assessment Results</h3>
        {draft.p2SavedAt && !dirty && (
          <Pill tone="green">
            <CheckCircle2 size={10} /> Saved
          </Pill>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-4">
          <div className="mb-1.5 text-xs font-semibold text-head">Executive Summary</div>
          <Textarea className="h-24" value={draft.p2Summary} onChange={(e) => setDraft({ ...draft, p2Summary: e.target.value })} />
        </Card>
        <Card className="p-4">
          <div className="mb-1.5 text-xs font-semibold text-head">Recommendations & Action Plan</div>
          <Textarea className="h-24" value={draft.p2Plan} onChange={(e) => setDraft({ ...draft, p2Plan: e.target.value })} />
        </Card>
      </div>

      <RiskFlow risks={draft.risks} />

      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <Heatmap risks={draft.risks} />
        <Card>
          <div className="border-b border-hair px-4 py-2.5 text-xs font-semibold text-head">Material Risks Register</div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-hair text-[10px] tracking-[0.06em] text-muted uppercase">
                {['Risk Scenario', 'Severity', 'Likelihood', 'Overall'].map((h) => (
                  <th key={h} className="px-4 py-2 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {draft.risks.map((r) => {
                const o = overallOf(r);
                return (
                  <tr key={r.id} className="border-b border-hair last:border-0">
                    <td className="px-4 py-2 text-head">
                      <span className="mr-1.5 font-mono text-muted">{r.id}</span>
                      {r.name}
                    </td>
                    <td className="px-4 py-2">{r.severity || <span className="text-muted">Pending</span>}</td>
                    <td className="px-4 py-2">{r.likelihood || <span className="text-muted">Pending</span>}</td>
                    <td className="px-4 py-2">{o ? <Pill tone={LEVEL_TONE[o]}>{o}</Pill> : <Pill>Pending</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <aside className="space-y-2">
          <div className="text-xs font-semibold text-head">Foundation checklist ({filled})</div>
          {foundation.map(([k, label]) => (
            <Card key={k} className="overflow-hidden">
              <button data-action="dept.bp.pia.toggleSection" className="flex w-full items-center justify-between px-3 py-2 text-xs text-head" onClick={() => setOpenSec(openSec === k ? '' : k)}>
                <span className="flex items-center gap-1.5">
                  {draft[k].trim() ? <CheckCircle2 size={12} className="text-ok" /> : <span className="size-3 rounded-full border border-line" />}
                  {label}
                </span>
                {openSec === k ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
              {openSec === k && (
                <div className="border-t border-hair p-3">
                  {k === 'measures' && <p className="mb-1.5 text-[10px] text-muted">To be filled by the company</p>}
                  <Textarea className="h-20" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
                </div>
              )}
            </Card>
          ))}
        </aside>
        <section className="space-y-2">
          {draft.risks.map((r, i) => {
            const locked = i > 0 && !riskDone(draft.risks[i - 1]!);
            const answered = r.impacts.length > 0 && r.threats.length > 0 && r.sources.length > 0;
            const isOpen = openSec === r.id && !locked;
            return (
              <Card key={r.id} className={clsx('overflow-hidden', locked && 'opacity-60')}>
                <button data-action="dept.bp.pia.toggleRisk" disabled={locked} className="flex w-full items-center justify-between px-4 py-2.5 text-xs text-head" onClick={() => setOpenSec(isOpen ? '' : r.id)}>
                  <span className="flex items-center gap-2">
                    {riskDone(r) ? <CheckCircle2 size={13} className="text-ok" /> : locked ? <Lock size={12} className="text-muted" /> : <span className="size-3 rounded-full border border-line" />}
                    <span className="font-mono text-muted">{r.id}</span> {r.name}
                  </span>
                  <span className="text-[11px] text-muted">{locked ? 'Complete previous section first' : overallOf(r) || 'Pending'}</span>
                </button>
                {isOpen && (
                  <div className="space-y-3 border-t border-hair p-4">
                    <Pill tone="indigo">Filled by legal consultant</Pill>
                    <SuggestQ label="Q21 What would the main impacts on data subjects be?" value={r.impacts} suggestions={IMPACT_SUGGESTIONS} onChange={(impacts) => setRisk(r.id, { impacts })} />
                    <SuggestQ label="Q22 What are the main threats that could lead to this risk?" value={r.threats} suggestions={THREAT_SUGGESTIONS} onChange={(threats) => setRisk(r.id, { threats })} />
                    <SuggestQ label="Q23 What are the risk sources?" value={r.sources} suggestions={SOURCE_SUGGESTIONS} onChange={(sources) => setRisk(r.id, { sources })} />
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        data-action="dept.bp.pia.aiFillRisk"
                        disabled={!answered}
                        title={answered ? undefined : 'Complete all 3 consultant questions above to enable.'}
                        onClick={() => {
                          const sev: RiskLevel = r.impacts.some((x) => /identity|financial|discrimination/i.test(x)) ? 'High' : r.impacts.length > 1 ? 'Medium' : 'Low';
                          const lik: RiskLevel = r.threats.length + r.sources.length >= 4 ? 'High' : r.threats.length + r.sources.length >= 3 ? 'Medium' : 'Low';
                          setRisk(r.id, { severity: sev, likelihood: lik, measures: r.measures || `Restrict access, encrypt stored data and monitor for ${r.threats[0]?.toLowerCase() ?? 'misuse'}.` });
                          toast.success('AI answers filled', `${r.id}: severity ${sev}, likelihood ${lik}`);
                        }}
                      >
                        <Sparkles size={12} /> Fill AI Answers
                      </Button>
                      {!answered && <span className="text-[10px] text-muted">Complete all 3 consultant questions above to enable.</span>}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-[11px] text-muted">
                        Severity
                        <Select value={r.severity} onChange={(e) => setRisk(r.id, { severity: e.target.value as RiskLevel })}>
                          <option value="">Select…</option>
                          {RISK_LEVELS.map((l) => <option key={l}>{l}</option>)}
                        </Select>
                      </label>
                      <label className="text-[11px] text-muted">
                        Likelihood
                        <Select value={r.likelihood} onChange={(e) => setRisk(r.id, { likelihood: e.target.value as RiskLevel })}>
                          <option value="">Select…</option>
                          {RISK_LEVELS.map((l) => <option key={l}>{l}</option>)}
                        </Select>
                      </label>
                    </div>
                    <label className="block text-[11px] text-muted">
                      Planned or existing measures
                      <Textarea value={r.measures} onChange={(e) => setRisk(r.id, { measures: e.target.value })} />
                    </label>
                  </div>
                )}
              </Card>
            );
          })}
        </section>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" data-action="dept.bp.pia.reanalyse" onClick={rerun}>
          <RefreshCw size={13} /> Re-run Phase 2 Assessment
        </Button>
        <Button data-action="dept.bp.pia.save" onClick={() => onSave({ p2SavedAt: new Date().toISOString() })} disabled={!dirty}>
          {submitLabel(role, TASK, 'Save Assessment')}
        </Button>
      </div>
    </div>
  );
}

function SuggestQ({ label, value, suggestions, onChange }: { label: string; value: string[]; suggestions: string[]; onChange: (v: string[]) => void }) {
  return (
    <div>
      <div className="text-[11px] font-medium text-head">{label}</div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {value.map((v) => (
          <button key={v} data-action="dept.bp.pia.removeTag" onClick={() => onChange(value.filter((x) => x !== v))} className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] text-white">
            {v} ×
          </button>
        ))}
        {suggestions
          .filter((s) => !value.includes(s))
          .map((s) => (
            <button key={s} data-action="dept.bp.pia.addSuggestion" onClick={() => onChange([...value, s])} className="rounded-sm border border-dashed border-line px-1.5 py-0.5 text-[10px] text-muted hover:border-primary hover:text-primary">
              + {s}
            </button>
          ))}
      </div>
    </div>
  );
}

function Heatmap({ risks }: { risks: PiaRisk[] }) {
  const levels = [...RISK_LEVELS].reverse();
  const cellTone = (s: number, l: number) => (s + l >= 5 ? 'bg-red-100 dark:bg-red-950' : s + l >= 4 ? 'bg-amber-100 dark:bg-amber-950' : 'bg-green-100 dark:bg-green-950');
  return (
    <Card className="p-4">
      <div className="mb-2 text-xs font-semibold text-head">Heatmap</div>
      <div className="grid grid-cols-[48px_repeat(3,1fr)] gap-1 text-[10px]">
        {levels.map((sev) => (
          <Fragment key={sev}>
            <div className="flex items-center text-muted">
              {sev}
            </div>
            {RISK_LEVELS.map((lik) => {
              const here = risks.filter((r) => r.severity === sev && r.likelihood === lik);
              return (
                <div key={`${sev}-${lik}`} className={clsx('grid h-12 place-items-center rounded-sm font-mono text-head', cellTone(rank(sev), rank(lik)))}>
                  {here.map((r) => r.id).join(' ')}
                </div>
              );
            })}
          </Fragment>
        ))}
        <div />
        {RISK_LEVELS.map((l) => (
          <div key={l} className="text-center text-muted">
            {l}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-muted">
        <span>↑ Severity</span>
        <span>Likelihood →</span>
      </div>
    </Card>
  );
}

/** Impacts, threats and sources (left) linked to the five risks (right). */
function RiskFlow({ risks }: { risks: PiaRisk[] }) {
  const custom = risks.some((r) => r.impacts.length || r.threats.length || r.sources.length);
  const nodes = custom
    ? Array.from(new Set(risks.flatMap((r) => [...r.impacts.map((x) => `I:${x}`), ...r.threats.map((x) => `T:${x}`), ...r.sources.map((x) => `S:${x}`)]))).slice(0, 12)
    : ['I:Loss of confidentiality', 'I:Financial loss', 'T:Unauthorised access', 'T:Misconfigured storage', 'S:External attacker', 'S:Human error'];
  const H = Math.max(nodes.length, risks.length) * 34 + 20;
  const color = (n: string) => (n.startsWith('I:') ? '#7C3AED' : n.startsWith('T:') ? '#DC2626' : '#F28C28');
  const linked = (n: string, r: PiaRisk) => {
    const v = n.slice(2);
    if (!custom) return (risks.indexOf(r) + nodes.indexOf(n)) % 3 === 0;
    return r.impacts.includes(v) || r.threats.includes(v) || r.sources.includes(v);
  };
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold text-head">Privacy Risk Mapping Flow Diagram</div>
        {!custom && <span className="text-[10px] text-muted">Reference benchmark (Fill Phase 2B risk sections below to customize)</span>}
      </div>
      <svg viewBox={`0 0 760 ${H}`} className="mt-2 w-full">
        {nodes.map((n, i) =>
          risks.map((r, j) =>
            linked(n, r) ? <path key={`${n}-${r.id}`} d={`M 230 ${24 + i * 34} C 380 ${24 + i * 34}, 380 ${24 + j * 34}, 520 ${24 + j * 34}`} stroke={color(n)} strokeOpacity={0.45} strokeWidth={2} fill="none" /> : null,
          ),
        )}
        {nodes.map((n, i) => (
          <g key={n}>
            <rect x={10} y={10 + i * 34} width={220} height={26} rx={3} fill={color(n)} fillOpacity={0.1} stroke={color(n)} strokeOpacity={0.4} />
            <text x={20} y={27 + i * 34} fontSize={11} fill="currentColor">
              {n.startsWith('I:') ? 'Impact · ' : n.startsWith('T:') ? 'Threat · ' : 'Source · '}
              {n.slice(2)}
            </text>
          </g>
        ))}
        {risks.map((r, j) => {
          const o = overallOf(r);
          return (
            <g key={r.id}>
              <rect x={520} y={10 + j * 34} width={230} height={26} rx={3} fill="#367AFF" fillOpacity={0.08} stroke="#367AFF" strokeOpacity={0.4} />
              <text x={530} y={27 + j * 34} fontSize={11} fill="currentColor">
                {r.id} {r.name.length > 24 ? `${r.name.slice(0, 24)}…` : r.name}
              </text>
              <rect x={705} y={18 + j * 34} width={36} height={8} rx={2} fill="#E5E7EB" />
              <rect x={705} y={18 + j * 34} width={(rank(o) / 3) * 36} height={8} rx={2} fill={o === 'High' ? '#DC2626' : o === 'Medium' ? '#D97706' : '#16A34A'} />
            </g>
          );
        })}
      </svg>
    </Card>
  );
}
