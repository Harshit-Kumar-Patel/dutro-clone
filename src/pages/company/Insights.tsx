import { Fragment, useMemo, useState } from 'react';
import clsx from 'clsx';
import { BookOpen, ChevronRight, Download, FileText, FlaskConical, Gavel, Layers, Lock, Scale } from 'lucide-react';
import { Banner, Button, Card, Count, EmptyRow, EmptyState, FilterSelect, FormModal, Heading, Menu, Modal, PageBody, Pill, SearchInput, Segmented, Table, Tabs, Textarea } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { useApp, useCurrentUser } from '../../store/app';
import { CONTROL_STATUSES, FRAMEWORKS, statusBar, statusColor } from '../../mock/controls';
import { currentDepartments, deptById } from '../../mock/companies';
import { BUSINESS_PROCESSES, FEED, MINUTES, VENDORS, type Significance, type Stream } from '../../mock/records';
import { CASE_LAWS, LAWS, REG_CARDS } from '../../mock/admin';
import { fmtDate } from '../../lib/util';
import { FeedRow } from './Dashboard';
import { vendorReport } from './Registers';
import { exportControls, exportRopa } from '../../lib/exports';
import { withApproval } from '../../approvals/run';
import { downloadStored, exportCsv, exportJson, exportPdf, loadFile, makeWord, parseFileValue, saveFile, type StoredFile } from '../../lib/files';

/* ---------------- Reports ---------------- */
type ReportTab = 'controls' | 'processes' | 'vendors' | 'minutes';
export function ReportsPage() {
  usePage('Reports', 'Compliance analytics & exports');
  const [tab, setTab] = useState<ReportTab>('controls');
  const [q, setQ] = useState('');
  const [fw, setFw] = useState('');
  const [status, setStatus] = useState('');
  const controls = useApp((st) => st.records.controls);
  const rows = controls.filter((c) => `${c.id} ${c.title}`.toLowerCase().includes(q.toLowerCase()) && (!fw || c.laws.includes(fw)) && (!status || c.status === status));
  const [pageState, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / 10));
  const page = Math.min(pageState, pages);
  const exportControlsCsv = () => exportControls(rows, 'Controls compliance.csv');
  return (
    <PageBody wide>
      <Tabs
        actionId="risk.reports.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'controls', label: 'Controls Compliance' },
          { key: 'processes', label: 'Business Processes' },
          { key: 'vendors', label: 'Vendors' },
          { key: 'minutes', label: 'Minutes of Meeting' },
        ]}
      />
      <div className="mt-6">
        {tab === 'controls' && (
          <>
            <Heading title="Controls Detail" sub={`${controls.length} controls`} />
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <SearchInput data-action="risk.reports.controls.search" placeholder="Search controls..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="w-64" />
              <FilterSelect data-action="risk.reports.controls.filterFramework" label="Framework" options={FRAMEWORKS} value={fw} onChange={(v) => { setFw(v); setPage(1); }} />
              <FilterSelect data-action="risk.reports.controls.filterStatus" label="Status" options={CONTROL_STATUSES} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
              <Count shown={rows.length} total={controls.length} />
              <div className="flex-1" />
              <Button
                data-action="risk.reports.controls.exportCsv"
                onClick={() =>
                  withApproval(
                    { actionId: 'risk.reports.controls.exportCsv', kind: 'export', target: 'reports:controls-csv', title: 'Export Controls Compliance CSV', changes: [], action: { kind: 'pass.grant' } },
                    exportControlsCsv,
                    'export controls CSV',
                  )
                }
              >
                <Download size={13} /> Export CSV
              </Button>
            </div>
            <Table head={['Control ID', 'Title', 'Framework', 'Category', 'Status', 'Last Updated']}>
              {rows.slice((page - 1) * 10, page * 10).map((c) => (
                <tr key={c.category + c.id}>
                  <td className="relative font-mono text-[11px] text-muted">
                    <span className={clsx('absolute top-0 bottom-0 left-0 w-[3px]', c.status === 'Not Started' ? 'bg-muted' : statusBar[c.status])} />
                    {c.id}
                  </td>
                  <td className="text-head" title={c.title}>{c.subCategory.slice(c.subCategory.indexOf(' ') + 1)}</td>
                  <td className="whitespace-nowrap">{c.laws[0] ?? '—'}</td>
                  <td>{c.category}</td>
                  <td className={clsx('font-semibold whitespace-nowrap uppercase text-[10.5px]', statusColor[c.status])}>{c.status}</td>
                  <td className="whitespace-nowrap text-muted">{fmtDate(c.updatedAt)}</td>
                </tr>
              ))}
              {!rows.length && <EmptyRow cols={6}>No controls match.</EmptyRow>}
            </Table>
            {rows.length > 0 && (
              <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                <span>Page {page} of {pages} ({rows.length} total)</span>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="outline" data-action="risk.reports.controls.paginate" disabled={page === 1} onClick={() => setPage(page - 1)}>Prev</Button>
                  {Array.from({ length: pages }, (_, i) => i + 1)
                    .filter((n) => n >= Math.max(1, Math.min(page - 2, pages - 4)) && n <= Math.max(5, Math.min(pages, page + 2)))
                    .map((n) => (
                      <Button key={n} size="sm" data-action="risk.reports.controls.paginate" variant={n === page ? 'primary' : 'outline'} onClick={() => setPage(n)}>{n}</Button>
                    ))}
                  <Button size="sm" variant="outline" data-action="risk.reports.controls.paginate" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</Button>
                </div>
              </div>
            )}
          </>
        )}
        {tab === 'processes' && <ProcessesReport />}
        {tab === 'vendors' && (
          <>
            <Heading title="Vendors" sub="Third-party vendors and their privacy assessment reports." />
            <p className="mb-2 text-xs text-muted">{VENDORS.length} Vendors</p>
            <Table head={['Vendor', 'Department', 'Risk', 'Status', 'Report']}>
              {VENDORS.map((v) => (
                <tr key={v.id}>
                  <td className="font-medium text-head">{v.name}</td>
                  <td>{v.department || '—'}</td>
                  <td>
                    <Pill tone={v.risk === 'High' ? 'red' : v.risk === 'Medium' ? 'amber' : v.risk === 'Low' ? 'green' : 'grey'}>{v.risk === 'Not Assessed' ? 'NOT ASSESSED' : `${v.risk.toUpperCase()} RISK`}</Pill>
                  </td>
                  <td>
                    <Pill tone="grey">{v.documents.length ? 'IN REVIEW' : 'NOT ASSESSED'}</Pill>
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant="outline"
                      data-action="risk.reports.vendors.exportPdf"
                      onClick={() =>
                        withApproval(
                          { actionId: 'risk.reports.vendors.exportPdf', kind: 'export', target: `reports:vendor:${v.id}`, title: `Download report for ${v.name}`, changes: [], action: { kind: 'pass.grant' } },
                          () => vendorReport(v),
                          'download vendor report',
                        )
                      }
                    >
                      <Download size={12} /> Download PDF
                    </Button>
                  </td>
                </tr>
              ))}
            </Table>
          </>
        )}
        {tab === 'minutes' && <MinutesReport />}
      </div>
    </PageBody>
  );
}

/** Reports › Business Processes: departments, each expanding to its processes with a PDF report. */
function ProcessesReport() {
  const processes = useApp((st) => st.processes);
  const [open, setOpen] = useState<string | null>(null);
  const depts = currentDepartments().filter((d) => processes.some((p) => p.department === d.id));
  return (
    <>
      <Heading
        title="Business Processes"
        sub="Overview of active corporate departments and their corresponding data processing activities."
        actions={
          <Menu
            label="Actions"
            align="right"
            actionId="risk.reports.ropa.actionsMenu"
            items={[
              {
                label: 'Export Excel (ROPA)',
                actionId: 'risk.reports.ropa.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'risk.reports.ropa.export', kind: 'export', target: 'reports:ropa-xlsx', title: 'Export ROPA Excel', changes: [], action: { kind: 'pass.grant' } },
                    () => exportRopa(processes, 'xlsx'),
                    'export ROPA Excel',
                  ),
              },
              {
                label: 'Export CSV (ROPA)',
                actionId: 'risk.reports.ropa.export',
                onClick: () =>
                  withApproval(
                    { actionId: 'risk.reports.ropa.export', kind: 'export', target: 'reports:ropa-csv', title: 'Export ROPA CSV', changes: [], action: { kind: 'pass.grant' } },
                    () => exportRopa(processes, 'csv'),
                    'export ROPA CSV',
                  ),
              },
            ]}
          />
        }
      />
      <p className="mb-2 text-xs text-muted">Active Departments: {depts.length}</p>
      <Table head={['Department', 'POC']}>
        {depts.map((d) => (
          <Fragment key={d.id}>
            <tr className="cursor-pointer hover:bg-soft/50" onClick={() => setOpen(open === d.id ? null : d.id)}>
              <td className="font-medium text-head">
                <ChevronRight size={12} className={clsx('mr-1 inline transition-transform', open === d.id && 'rotate-90')} />
                {d.name}
              </td>
              <td className="text-muted">{d.owner || '—'}</td>
            </tr>
            {open === d.id && (
              <tr>
                <td colSpan={2} className="bg-page/60">
                  <Table head={['Process', 'Owner', 'Status', 'Risk', 'Report']}>
                    {processes
                      .filter((p) => p.department === d.id)
                      .map((p) => (
                        <tr key={p.id}>
                          <td className="text-head">{p.name}</td>
                          <td>{p.owner}</td>
                          <td>
                            <Pill tone="grey">{p.status.toUpperCase()}</Pill>
                          </td>
                          <td>
                            <Pill tone={p.risk === 'High' ? 'red' : p.risk === 'Medium' ? 'amber' : 'green'}>{p.risk.toUpperCase()}</Pill>
                          </td>
                          <td>
                            <Button
                              size="sm"
                              variant="outline"
                              data-action="risk.reports.ropa.export"
                              onClick={() =>
                                withApproval(
                                  { actionId: 'risk.reports.ropa.export', kind: 'export', target: `reports:ropa-pdf:${p.id}`, title: `Download ROPA PDF for ${p.name}`, changes: [], action: { kind: 'pass.grant' } },
                                  () =>
                                    exportPdf(`${p.name} - ROPA.pdf`, `${p.name} — Business Process Record`, [
                                      `Department: ${d.name}`, `Owner: ${p.owner}`, `Status: ${p.status}`, `Risk: ${p.risk}`, `Revalidation: ${p.revalidation}`, '',
                                      `Purpose of processing: ${p.purpose || '—'}`, `Legal basis: ${p.legalBasis || '—'}`, `Data subjects: ${p.dataSubjects || '—'}`, `Personal data categories: ${p.dataCategories || '—'}`, `Retention period: ${p.retention || '—'}`,
                                      ...(p.pia ? ['', 'PRIVACY IMPACT ASSESSMENT', `Necessity: ${p.pia.necessity}`, `Risks: ${p.pia.risks}`, `Mitigations: ${p.pia.mitigations}`, `Outcome: ${p.pia.outcome}`] : []),
                                    ]),
                                  'download ROPA PDF',
                                )
                              }
                            >
                              <Download size={12} /> Download PDF
                            </Button>
                          </td>
                        </tr>
                      ))}
                  </Table>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </Table>
    </>
  );
}

/** Reports › Minutes of Meeting: one row per department with Generate MoM. */
function MinutesReport() {
  const [forDept, setForDept] = useState<string | null>(null);
  const [made, setMade] = useState<Record<string, StoredFile[]>>({});
  const dept = currentDepartments().find((d) => d.id === forDept);
  return (
    <>
      <Heading title="Minutes of Meeting" sub="Select a department to generate or view Minutes of Meeting reports." />
      <p className="mb-2 text-xs text-muted">{currentDepartments().length} Departments</p>
      <Table head={['Department', 'POC', 'Actions']}>
        {currentDepartments().map((d) => (
          <tr key={d.id}>
            <td className="font-medium text-head">
              {d.name}
              {(made[d.id] ?? []).map((f) => (
                <button key={f.id} data-action="risk.reports.mom.download" className="mt-1 flex items-center gap-1 text-[11px] font-normal text-primary hover:underline" onClick={() => void downloadStored(f)}>
                  <FileText size={11} /> {f.name}
                </button>
              ))}
            </td>
            <td className="text-muted">—</td>
            <td>
              <Button size="sm" variant="outline" data-action="risk.reports.mom.openModal" onClick={() => setForDept(d.id)}>
                Generate MoM
              </Button>
            </td>
          </tr>
        ))}
      </Table>
      <FormModal
        open={!!dept}
        title={`Generate MoM — ${dept?.name ?? ''}`}
        description="Upload the meeting transcript or notes. The AI agent drafts the minutes as a Word document."
        submitLabel="Generate"
        actionId="risk.reports.mom.generate"
        fields={[
          { key: 'date', label: 'Meeting date', required: true, type: 'date' },
          { key: 'attendees', label: 'Attendees', placeholder: 'Comma-separated, optional' },
          { key: 'file', label: 'Transcript or notes', required: true, type: 'file', accept: '.txt,.md,.csv,.vtt,.srt', hint: 'A plain-text transcript (.txt, .vtt, .srt or .md).' },
        ]}
        onClose={() => setForDept(null)}
        onSubmit={async (v) => {
          const d = dept!;
          setForDept(null);
          const ref = parseFileValue(v.file)!;
          const text = (await (await loadFile(ref.id))?.text()) ?? '';
          const lines = text.split(/\r?\n/).map((l) => l.replace(/^\d+$|^[\d:.,]+ --> [\d:.,]+$|^WEBVTT$/, '').trim()).filter(Boolean);
          const speakers = [...new Set(lines.map((l) => /^([A-Z][\w .'-]{1,40}):/.exec(l)?.[1]).filter(Boolean) as string[])];
          const attendees = [...new Set([...(v.attendees ?? '').split(',').map((x) => x.trim()).filter(Boolean), ...speakers])];
          const actions = lines.filter((l) => /\b(will|to do|action|follow up|deadline|by (monday|tuesday|wednesday|thursday|friday|next week))\b/i.test(l));
          const decisions = lines.filter((l) => /\b(agreed|decided|approve[d]?|confirm(ed)?)\b/i.test(l));
          const name = `Minutes_of_Meeting_${d.name.replace(/\s+/g, '_')}_${v.date}.doc`;
          const blob = makeWord(`Minutes of Meeting — ${d.name}`, [
            { text: `Date: ${v.date}\nSource transcript: ${ref.name}` },
            { heading: 'Attendees', text: attendees.join('\n') || 'Not identified in the transcript.' },
            { heading: 'Discussion summary', text: lines.slice(0, 12).join('\n') || 'The transcript was empty.' },
            { heading: 'Decisions', text: decisions.join('\n') || 'No decisions were recorded.' },
            { heading: 'Action items', table: [['#', 'Action'], ...(actions.length ? actions.map((a, i) => [i + 1, a]) : [[1, 'No action items were found.']])] },
          ]);
          const stored = await saveFile(blob, name);
          setMade((m) => ({ ...m, [d.id]: [...(m[d.id] ?? []), stored] }));
          toast.success('Minutes of meeting generated', name);
        }}
      />
    </>
  );
}

/* ---------------- Compliance Log ---------------- */
const STREAMS: Stream[] = ['ACCESS', 'RISK', 'ASSESSMENT', 'VENDOR', 'EVIDENCE', 'POLICY'];
function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.floor((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return 'TODAY';
  if (diff === 1) return 'YESTERDAY';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
}

/** Audit trail rows: the activity feed seen as request-level service events. */
const AUDIT_EVENT: Record<Stream, [string, string, string, string]> = {
  ACCESS: ['HTTP_PATCH_API_USERS_ROLE', 'user', 'PATCH:/api/users/role', 'dpo-identity-service'],
  RISK: ['HTTP_POST_API_RISKS', 'risk', 'POST:/api/risks', 'dpo-risk-service'],
  ASSESSMENT: ['HTTP_POST_API_ASSESSMENTS_RUN', 'system_job', 'POST:/api/assessments/run', 'dpo-assistant-ingestor'],
  VENDOR: ['HTTP_PUT_API_VENDORS', 'vendor', 'PUT:/api/vendors', 'dpo-vendor-service'],
  EVIDENCE: ['HTTP_POST_API_EVIDENCE', 'evidence', 'POST:/api/evidence', 'dpo-evidence-service'],
  POLICY: ['HTTP_POST_API_POLICIES', 'policy', 'POST:/api/policies', 'dpo-policy-service'],
};
const auditOutcome = (o: string) => (o === 'Rejected' ? 'Denied' : o === 'Pending' ? 'Partial' : 'Success');
const requestId = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const x = h.toString(16).padStart(8, '0');
  return `${x}-${x.slice(0, 4)}-`;
};

function AuditTrail() {
  const [outcome, setOutcome] = useState('All outcomes');
  const rows = FEED.map((f) => ({ f, ev: AUDIT_EVENT[f.stream], out: auditOutcome(f.outcome) })).filter((r) => outcome === 'All outcomes' || r.out === outcome);
  return (
    <>
      <p className="mt-4 mb-4 text-xs text-muted">Immutable security and business events with request-level traceability.</p>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented actionId="trust.complianceLog.auditFilter" value={outcome} onChange={setOutcome} options={['All outcomes', 'Success', 'Failure', 'Denied', 'Partial'].map((k) => ({ key: k, label: k }))} />
        <span className="ml-auto" />
        <Button
          variant="outline"
          size="sm"
          data-action="trust.complianceLog.exportCsv"
          onClick={() =>
            withApproval(
              { actionId: 'trust.complianceLog.exportCsv', kind: 'export', target: 'audit-trail:csv', title: 'Export audit trail CSV', changes: [], action: { kind: 'pass.grant' } },
              () => exportCsv('audit-trail.csv', [['Time', 'Event', 'Entity', 'Entity ID', 'Outcome', 'Actor', 'Service', 'Request'], ...rows.map(({ f, ev, out }) => [f.at, ev[0], ev[1], ev[2], out, f.actor, ev[3], requestId(f.id)])]),
              'export audit trail CSV',
            )
          }
        >
          CSV
        </Button>
        <Button
          variant="outline"
          size="sm"
          data-action="trust.complianceLog.exportJson"
          onClick={() =>
            withApproval(
              { actionId: 'trust.complianceLog.exportJson', kind: 'export', target: 'audit-trail:json', title: 'Export audit trail JSON', changes: [], action: { kind: 'pass.grant' } },
              () => exportJson('audit-trail.json', rows.map(({ f, ev, out }) => ({ time: f.at, event: ev[0], entity: ev[1], entityId: ev[2], outcome: out, actor: f.actor, service: ev[3], request: requestId(f.id), detail: f.text }))),
              'export audit trail JSON',
            )
          }
        >
          JSON
        </Button>
      </div>
      <Table head={['Time', 'Event', 'Entity', 'Outcome', 'Actor', 'Service', 'Request']}>
        {rows.slice(0, 50).map(({ f, ev, out }) => (
          <tr key={f.id}>
            <td className="whitespace-nowrap text-muted">{new Date(f.at).toLocaleString('en-GB')}</td>
            <td className="font-mono text-[11px] text-head">{ev[0]}</td>
            <td>
              <div className="text-head">{ev[1]}</div>
              <div className="font-mono text-[10.5px] text-muted">{ev[2]}</div>
            </td>
            <td>
              <Pill tone={out === 'Success' ? 'green' : out === 'Denied' ? 'red' : 'amber'}>{out}</Pill>
            </td>
            <td className="text-head">{f.actor}</td>
            <td className="font-mono text-[11px] text-muted">{ev[3]}</td>
            <td className="font-mono text-[11px] text-muted" title={f.id}>
              {requestId(f.id)}
            </td>
          </tr>
        ))}
        {!rows.length && <EmptyRow cols={7}>No events with this outcome.</EmptyRow>}
      </Table>
    </>
  );
}

export function ComplianceLogPage() {
  usePage('Compliance Log', 'Company compliance activity record');
  const [mode, setMode] = useState<'activity' | 'audit'>('activity');
  const [q, setQ] = useState('');
  const [stream, setStream] = useState('');
  const [sig, setSig] = useState('');
  const [outcome, setOutcome] = useState('');
  const rows = FEED.filter((f) => f.text.toLowerCase().includes(q.toLowerCase()) && (!stream || f.stream === stream) && (!sig || f.significance === (sig as Significance)) && (!outcome || f.outcome === outcome));
  const groups = useMemo(() => {
    const m = new Map<string, typeof rows>();
    rows.forEach((r) => {
      const k = dayLabel(r.at);
      m.set(k, [...(m.get(k) ?? []), r]);
    });
    return [...m.entries()];
  }, [rows]);

  return (
    <PageBody>
      <Segmented
        actionId="trust.complianceLog.mode"
        value={mode}
        onChange={setMode}
        options={[
          { key: 'activity', label: 'Activity' },
          { key: 'audit', label: 'Audit trail' },
        ]}
      />
      {mode === 'audit' ? (
        <AuditTrail />
      ) : (
      <>
      <p className="mt-4 mb-4 text-xs text-muted">A record of every compliance activity in this company — evidence, assessments, gaps, vendors and policies — captured automatically as work happens.</p>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput data-action="trust.complianceLog.search" placeholder="Search entries..." value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <FilterSelect data-action="trust.complianceLog.filterStream" label="Stream" options={STREAMS} value={stream} onChange={setStream} />
        <FilterSelect data-action="trust.complianceLog.filterSignificance" label="Significance" options={['High', 'Medium', 'Low']} value={sig} onChange={setSig} />
        <FilterSelect data-action="trust.complianceLog.filterOutcome" label="Outcome" options={['Success', 'Rejected', 'Pending', 'Queued']} value={outcome} onChange={setOutcome} />
        <span className="text-xs text-muted">{rows.length} entries</span>
      </div>
      {groups.map(([day, items]) => (
          <div key={day} className="mb-5">
            <div className="mb-2 text-[10px] font-semibold tracking-[0.08em] text-muted">{day}</div>
            <div className="overflow-hidden rounded-sm border border-hair">
              {items.map((f) => (
                <FeedRow key={f.id} f={f} />
              ))}
            </div>
          </div>
        ))}
      {!rows.length && <EmptyState title="No entries" body="Try clearing the filters." />}
      </>
      )}
    </PageBody>
  );
}

/* ---------------- Regulatory Intelligence ---------------- */
const REG_ICONS = { kb: <BookOpen size={18} />, cases: <Gavel size={18} />, framework: <Layers size={18} />, penalty: <Scale size={18} />, playground: <FlaskConical size={18} /> };

/** Regulatory Intelligence › Playground: try a tool on sample input; nothing is saved. */
function Playground() {
  const [tool, setTool] = useState('Control Mapping');
  const [input, setInput] = useState('');
  const [out, setOut] = useState('');
  return (
    <div className="space-y-3 text-xs">
      <Banner tone="amber">Test and validate tools before their data goes live — results are not saved.</Banner>
      <div className="flex gap-2">
        {['Control Mapping', 'Gap Analysis', 'Case Law Summary'].map((t) => (
          <button key={t} data-action="trust.regulatory.selectTool" onClick={() => { setTool(t); setOut(''); }} className={clsx('rounded-sm border px-3 py-1.5', tool === t ? 'border-primary bg-primary-soft text-primary' : 'border-hair text-head')}>
            {t}
          </button>
        ))}
      </div>
      <Textarea placeholder={tool === 'Case Law Summary' ? 'Paste a judgment or its CELEX number…' : 'Paste a questionnaire answer or process description…'} value={input} onChange={(e) => setInput(e.target.value)} className="min-h-[100px]" />
      <Button
        disabled={!input.trim()}
        data-action="trust.regulatory.copilot.run"
        onClick={() =>
          withApproval(
            { actionId: 'trust.regulatory.copilot.run', kind: 'agent', target: `copilot:${tool}`, title: `Run AI Copilot (${tool})`, changes: [], action: { kind: 'pass.grant' } },
            () => setOut(tool === 'Control Mapping' ? 'Mapped to 1.2 (DPO appointment), 7.1 (Notice content). Confidence: medium.' : tool === 'Gap Analysis' ? 'Partially Compliant: the practice is described but no supporting document is referenced.' : 'Principle: consent must be specific and informed. Articles cited: 4(11), 7.'),
            'run AI copilot',
          )
        }
      >
        Run
      </Button>
      {out && <div className="rounded-sm border border-hair bg-soft/50 p-3 text-head">{out}</div>}
    </div>
  );
}

export function RegulatoryPage() {
  usePage('Regulatory Intelligence', 'Law repository & commentary');
  const [open, setOpen] = useState<string | null>(null);
  const user = useCurrentUser()!;
  const lawUnlocks = useApp((s) => s.lawUnlocks);
  return (
    <PageBody>
      <Heading title="Overview" />
      <div className="grid gap-4 md:grid-cols-2">
        {REG_CARDS.map((c) => (
          <Card key={c.key} className={clsx('overflow-hidden', c.locked && 'opacity-70')}>
            <div className="flex items-center gap-2 bg-primary-soft px-4 py-3 text-primary">
              {REG_ICONS[c.key as keyof typeof REG_ICONS]}
              <span className="text-[13px] font-semibold">{c.title}</span>
              {c.locked && (
                <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted">
                  <Lock size={12} /> Coming soon
                </span>
              )}
            </div>
            <div className="px-4 py-4">
              <p className="text-xs text-muted">{c.body}</p>
              <Button variant="outline" data-action="trust.regulatory.openTool" className="mt-4" disabled={c.locked} onClick={() => setOpen(c.key)}>
                Open
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={open === 'kb'} title="Knowledge base" onClose={() => setOpen(null)} width={620}>
        <p className="mb-3 text-xs text-muted">Legal text, article by article.</p>
        {[...new Set(LAWS.map((l) => l.jurisdiction))].map((j) => (
          <div key={j} className="mb-3">
            <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{j}</div>
            {LAWS.filter((l) => l.jurisdiction === j).map((l) => {
              const unlocked = l.unlocked || lawUnlocks.some((u) => u.law.startsWith(l.name.split(' ').slice(0, 2).join(' ')) && u.status === 'Approved');
              return (
                <div key={l.id} className="flex items-center justify-between border-b border-hair py-2.5 text-xs last:border-0">
                  <div>
                    <div className="font-medium text-head">{l.name}</div>
                    <div className="text-muted">{l.count ? `${l.region} · ${l.count}` : 'Coming soon'}</div>
                  </div>
                  {!l.count ? (
                    <Pill tone="grey">Coming soon</Pill>
                  ) : unlocked ? (
                    <Pill tone="green">View only</Pill>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      data-action="trust.regulatory.law.requestUnlock"
                      onClick={() =>
                        withApproval(
                          { actionId: 'trust.regulatory.law.requestUnlock', kind: 'send', target: `law-unlock:${l.id}`, title: `Request unlock for ${l.name}`, changes: [], action: { kind: 'pass.grant' } },
                          () => toast.success('Unlock requested', `An administrator will review access to ${l.name} for ${user.name.split(' ')[0]}.`),
                          'request regulation unlock',
                        )
                      }
                    >
                      <Lock size={12} /> Request unlock
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </Modal>
      <Modal open={open === 'playground'} title="Playground" onClose={() => setOpen(null)} width={620}>
        <Playground />
      </Modal>
      <Modal open={open === 'cases'} title="Case Laws" onClose={() => setOpen(null)} width={560}>
        {CASE_LAWS.map((c) => (
          <div key={c.id} className="border-b border-hair py-2.5 text-xs last:border-0">
            <div className="font-medium text-head">{c.name}</div>
            <div className="text-muted">
              {c.court} · {fmtDate(c.date)} · {c.topic}
            </div>
          </div>
        ))}
      </Modal>
      <Modal open={open === 'framework'} title="Control Framework" onClose={() => setOpen(null)} width={560}>
        {FRAMEWORKS.map((f) => (
          <div key={f} className="flex justify-between border-b border-hair py-2.5 text-xs last:border-0">
            <span className="font-medium text-head">{f}</span>
            <span className="text-muted">{useApp.getState().records.controls.filter((c) => c.laws.includes(f)).length} mapped controls</span>
          </div>
        ))}
      </Modal>
    </PageBody>
  );
}
