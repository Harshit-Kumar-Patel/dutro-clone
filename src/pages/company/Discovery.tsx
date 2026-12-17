import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronRight, Download, Info, ListChecks, MessageSquare, Network, Paperclip, Pencil, Plus, SearchCheck, ShieldAlert, Trash2 } from 'lucide-react';
import { Bar, Button, Count, EmptyRow, EmptyState, FilterSelect, IconButton, KpiStrip, Menu, Modal, PageBody, Pill, SearchInput, Table, Tabs, Textarea } from '../../components/ui';
import { usePersisted } from '../../lib/persisted';
import { useApp } from '../../store/app';
import { withApproval, submitLabel } from '../../approvals/run';
import { modeFor } from '../../approvals/policy';
import { showForbidden } from '../../toast/toast';
import { CollectEvidenceModal, DfdPanel, QuestionEvidence } from './DiscoveryApprovals';
import { bankFor } from '../../mock/questionBank';
import { exportPdf, exportWord } from '../../lib/files';
import { exportRopa } from '../../lib/exports';
import { downloadRopaPdf } from './process/RecordPage';
import { DataFlowTab, ElementLineageTab } from './process/DeptLineage';
import { emptyRopa } from '../../mock/ropa';
import { PendingBadge } from '../../approvals/PendingBadge';
import { useAuth } from '../../auth/useAuth';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { deptById } from '../../mock/companies';
import { CONTROL_STATUSES, FRAMEWORKS, byRef, categoryNo, statusColor, type Control } from '../../mock/controls';
import { ControlViewDrawer } from './Framework';
import { isLinked } from '../../mock/records';
import { seedQuestions, type QItem } from '../../mock/questionnaire';
import { fmtDate } from '../../lib/util';

type Tab = 'overview' | 'controls' | 'processes' | 'lineage' | 'dfd';

/** "What are the different activities…" questions offer a list of example activities. */
const hasExamples = (text: string) => /different activities/i.test(text);

function Examples({ type }: { type: string }) {
  const [open, setOpen] = useState(false);
  const list = bankFor(type).examples;
  if (!list.length) return null;
  return (
    <div className="mt-1">
      <button type="button" data-action="dept.discovery.questionnaire.toggleExamples" className="text-[11px] font-medium text-primary hover:underline" onClick={() => setOpen(!open)}>
        {open ? 'Hide examples' : 'Show examples'}
      </button>
      {open && (
        <div className="mt-1.5 rounded-sm bg-soft px-3 py-2 text-[11px] text-head">
          <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted">EXAMPLES</div>
          {list.map((x) => (
            <div key={x} className={/^[A-H]\. /.test(x) ? 'mt-1.5 font-semibold' : 'pl-3'}>
              {x}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The live "Question Bank": All Questions plus one category per privacy domain, with evidence hints. */
function QuestionBankModal({ open, type, existing, onClose, onAdd }: { open: boolean; type: string; existing: string[]; onClose: () => void; onAdd: (qs: string[]) => void }) {
  const bank = bankFor(type);
  const ALL = 'All Questions';
  const [cat, setCat] = useState(ALL);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (open) {
      setPicked([]);
      setQ('');
      setCat(ALL);
    }
  }, [open]);
  const total = bank.categories.reduce((n, c) => n + c.questions.length, 0);
  const cats = bank.categories.filter((c) => cat === ALL || c.name === cat);
  const toggle = (x: string) => setPicked(picked.includes(x) ? picked.filter((p) => p !== x) : [...picked, x]);
  return (
    <Modal
      open={open}
      title="Question Bank"
      onClose={onClose}
      width={820}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">{picked.length ? `${picked.length} selected` : 'No questions selected'}</span>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!picked.length} data-action="dept.discovery.questionnaire.addQuestion" onClick={() => onAdd(picked)}>
            Add Selected ({picked.length})
          </Button>
        </>
      }
    >
      <p className="-mt-2 text-xs text-muted">Select questions to add to the questionnaire</p>
      <div className="grid grid-cols-[220px_1fr] gap-4">
        <nav className="max-h-[60vh] space-y-0.5 overflow-y-auto" aria-label="Question categories">
          {[{ name: ALL, n: total }, ...bank.categories.map((c) => ({ name: c.name, n: c.questions.length }))].map((c) => (
            <button key={c.name} data-action="dept.discovery.questionnaire.bankCategory" onClick={() => setCat(c.name)} className={clsx('flex w-full items-center justify-between rounded-sm px-2.5 py-2 text-left text-xs', cat === c.name ? 'bg-primary-soft font-medium text-primary' : 'text-head hover:bg-soft')}>
              {c.name}
              <span className="text-[10px] text-muted">{c.n}</span>
            </button>
          ))}
        </nav>
        <div className="max-h-[60vh] overflow-y-auto">
          <SearchInput data-action="dept.discovery.questionnaire.bankSearch" placeholder="Search questions..." value={q} onChange={(e) => setQ(e.target.value)} className="mb-2" />
          {cats.map((c) => {
            const list = c.questions.filter((x) => x.q.toLowerCase().includes(q.toLowerCase()));
            if (!list.length) return null;
            return (
              <div key={c.name} className="mb-3">
                <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{c.name}</div>
                <div className="divide-y divide-hair rounded-sm border border-hair">
                  {list.map((x) => {
                    const already = existing.includes(x.q);
                    return (
                      <label key={x.q} className={clsx('flex items-start gap-2.5 px-3 py-2.5 text-xs', already ? 'opacity-50' : 'cursor-pointer hover:bg-soft/50')}>
                        <input type="checkbox" className="mt-0.5 accent-primary" disabled={already} checked={already || picked.includes(x.q)} onChange={() => toggle(x.q)} />
                        <span className="text-head">
                          {x.q}
                          {already && <span className="ml-1 text-muted">(already added)</span>}
                          {x.evidence && <span className="mt-1 block text-[11px] text-muted">📎 {x.evidence}</span>}
                          {hasExamples(x.q) && <Examples type={type} />}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

/** Inline evidence box under a question (Collect Evidence). */
function QuestionEvidenceBox({ linkTo, onAdd, onClose }: { linkTo: string; onAdd: () => void; onClose: () => void }) {
  const has = useApp((s) => s.records.evidenceItems.some((e) => isLinked(e, linkTo)));
  return (
    <div className="mt-2 rounded-sm border border-dashed border-hair p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          {!has && <div className="font-medium text-head">No evidence added yet</div>}
          <div className="text-muted">Add a file or a link to documents, screenshots, or supporting material.</div>
        </div>
        <IconButton aria-label="Close evidence" onClick={onClose}>
          <span className="text-sm leading-none">×</span>
        </IconButton>
      </div>
      <Button size="sm" variant="outline" className="mt-2" data-action="dept.discovery.evidence.uploadOrLink" onClick={onAdd}>
        <Plus size={12} /> Add Evidence
      </Button>
    </div>
  );
}

function Questionnaire({ deptId }: { deptId: string }) {
  const dept = deptById(deptId)!;
  const role = useAuth((s) => s.role);
  const [items, setItems] = usePersisted<QItem[]>(`questionnaire:${deptId}`, seedQuestions(deptId, dept.type));
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const [bankOpen, setBankOpen] = useState(false);
  const [collectFor, setCollectFor] = useState<QItem | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState<Record<string, boolean>>({});
  const navigate = useNavigate();
  const { companyId = '' } = useParams();
  const openThread = (it: QItem) => navigate(`/c/${companyId}/workspace?channel=${encodeURIComponent(dept.name)}&thread=Questionnaire&topic=${encodeURIComponent(it.text)}`);
  const custom = dept.type === 'Other';
  const linkFor = (it: QItem) => `${dept.name} questionnaire: ${it.text}`;
  const total = items.length;
  const answered = items.filter((it) => it.answers.some((x) => x.trim())).length;
  const update = (id: string, fn: (answers: string[]) => string[]) => setItems(items.map((it) => (it.id === id ? { ...it, answers: fn(it.answers) } : it)));
  const addQuestions = (texts: string[], custom: boolean) => setItems([...items, ...texts.map((text) => ({ id: `q-${Math.random().toString(36).slice(2, 8)}`, text, custom, answers: [''] }))]);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-head">
            {custom ? 'Custom Questionnaire' : 'Privacy Questionnaire'} — {dept.name}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Department Type: {dept.type} · {answered} / {total} questions answered
          </p>
        </div>
        <div className="flex gap-2">
          <Menu
            label="Export Overview"
            align="right"
            items={[
              {
                label: 'Export as PDF',
                actionId: 'dept.discovery.questionnaire.exportPdf',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.discovery.questionnaire.exportPdf', kind: 'export', target: `q-pdf:${dept.id}`, title: `Export ${dept.name} questionnaire PDF`, changes: [], action: { kind: 'pass.grant' } },
                    () =>
                      exportPdf(`${dept.name} - Privacy Questionnaire.pdf`, `Privacy Questionnaire — ${dept.name}`, [
                        `Department type: ${dept.type} · ${answered} / ${total} questions answered`,
                        ...items.flatMap((it, i) => ['', `Q${i + 1}. ${it.text}`, `Answer: ${it.answers.filter((x) => x.trim()).join('; ') || '— not answered —'}`]),
                      ]),
                    'export questionnaire PDF',
                  ),
              },
              {
                label: 'Export as Word',
                actionId: 'dept.discovery.questionnaire.exportWord',
                onClick: () =>
                  withApproval(
                    { actionId: 'dept.discovery.questionnaire.exportWord', kind: 'export', target: `q-doc:${dept.id}`, title: `Export ${dept.name} questionnaire Word`, changes: [], action: { kind: 'pass.grant' } },
                    () =>
                      exportWord(`${dept.name} - Privacy Questionnaire.doc`, `Privacy Questionnaire — ${dept.name}`, [
                        { text: `Department type: ${dept.type} · ${answered} / ${total} questions answered` },
                        { table: [['#', 'Question', 'Answer'], ...items.map((it, i) => [i + 1, it.text, it.answers.filter((x) => x.trim()).join('; ') || '—'])] },
                      ]),
                    'export questionnaire Word',
                  ),
              },
            ]}
          />
          {custom ? (
            <Button
              data-action="dept.discovery.questionnaire.addQuestion"
              onClick={() => {
                if (modeFor(role, 'dept.discovery.questionnaire.addQuestion') === 'denied') return showForbidden('add question');
                setCustomText('');
                setCustomOpen(true);
              }}
            >
              <Plus size={13} /> Add Question
            </Button>
          ) : (
            <Menu
              label="Actions"
              align="right"
              actionId="dept.discovery.questionnaire.actionsMenu"
              items={[
                {
                  label: 'Add from Question Bank',
                  actionId: 'dept.discovery.questionnaire.addQuestion',
                  onClick: () => {
                    if (modeFor(role, 'dept.discovery.questionnaire.addQuestion') === 'denied') return showForbidden('add question');
                    setBankOpen(true);
                  },
                },
                {
                  label: 'Add Custom Question',
                  actionId: 'dept.discovery.questionnaire.addQuestion',
                  onClick: () => {
                    if (modeFor(role, 'dept.discovery.questionnaire.addQuestion') === 'denied') return showForbidden('add question');
                    setCustomText('');
                    setCustomOpen(true);
                  },
                },
              ]}
            />
          )}
        </div>
      </div>
      <Bar value={total ? (answered / total) * 100 : 0} className="mt-4" />
      <div className="mt-1 text-right text-[11px] text-muted">{total ? Math.round((answered / total) * 100) : 0}%</div>

      {customOpen && (
        <div className="mt-4 rounded-sm border border-primary/40 bg-primary-soft/40 p-3">
          <label className="mb-1.5 block text-[11px] font-semibold text-head" htmlFor="custom-question">
            Custom Question
          </label>
          <Textarea id="custom-question" autoFocus placeholder="Type your question here..." value={customText} onChange={(e) => setCustomText(e.target.value)} />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCustomOpen(false)}>
              Cancel
            </Button>
            <Button
              data-action="dept.discovery.questionnaire.addQuestion"
              disabled={!customText.trim()}
              onClick={() => {
                addQuestions([customText.trim()], true);
                setCustomOpen(false);
                toast.success('Question added');
              }}
            >
              Add Question
            </Button>
          </div>
        </div>
      )}

      {!items.length && (
        <EmptyState title="No questions yet" body={`This department uses a custom questionnaire. Click ${custom ? 'Add Question' : 'Actions › Add Custom Question'} to get started.`} />
      )}
      <ol className="mt-4 space-y-6">
        {items.map((it, qi) => {
          return (
            <li key={it.id}>
              <div className="mb-2 flex items-start gap-3 text-[13px] text-head">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-soft text-xs text-muted">{qi + 1}</span>
                <span className="flex-1 pt-1">
                  {it.text}
                  <span title="Answer in your own words. Add one entry per item." className="ml-2 inline-block align-[-2px]">
                    <Info size={14} className="text-muted" />
                  </span>
                  {it.custom && <Pill className="ml-2">Custom</Pill>}
                  {hasExamples(it.text) && <Examples type={dept.type} />}
                </span>
                <Menu
                  align="right"
                  trigger={
                    <IconButton aria-label={`Question ${qi + 1} actions`} data-action="dept.discovery.questionnaire.questionMenu" className="border border-hair">
                      <Plus size={14} />
                    </IconButton>
                  }
                  items={[
                    { label: 'Collect Evidence', actionId: 'dept.discovery.evidence.uploadOrLink', icon: <Paperclip size={13} />, onClick: () => setEvidenceOpen({ ...evidenceOpen, [it.id]: !evidenceOpen[it.id] }) },
                    { label: 'Thread', actionId: 'dept.discovery.questionnaire.openThread', icon: <MessageSquare size={13} />, onClick: () => openThread(it) },
                  ]}
                />
                <IconButton aria-label={`Remove question ${qi + 1}`} data-action="dept.discovery.questionnaire.removeQuestion" className="hover:text-danger" onClick={() => setItems(items.filter((x) => x.id !== it.id))}>
                  <Trash2 size={14} />
                </IconButton>
              </div>
              <div className="pl-10">
                <Textarea placeholder="Enter your response..." value={it.answers[0] ?? ''} onChange={(e) => update(it.id, () => [e.target.value])} className="min-h-[72px]" />
                <QuestionEvidence linkTo={linkFor(it)} />
                {evidenceOpen[it.id] && (
                  <QuestionEvidenceBox linkTo={linkFor(it)} onAdd={() => setCollectFor(it)} onClose={() => setEvidenceOpen({ ...evidenceOpen, [it.id]: false })} />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <CollectEvidenceModal open={!!collectFor} deptId={deptId} linkTo={collectFor ? linkFor(collectFor) : ''} question={collectFor?.text ?? ''} onClose={() => setCollectFor(null)} />
      <QuestionBankModal
        open={bankOpen}
        type={dept.type}
        existing={items.map((it) => it.text)}
        onClose={() => setBankOpen(false)}
        onAdd={(qs) => {
          addQuestions(qs, false);
          setBankOpen(false);
          toast.success(`${qs.length} question${qs.length === 1 ? '' : 's'} added`);
        }}
      />
    </div>
  );
}

function ControlsTab({ deptId }: { deptId: string }) {
  const dept = deptById(deptId) ?? { name: deptId };
  const nav = useNavigate();
  const { companyId } = useParams();
  const controls = useApp((s) => s.records.controls);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [reg, setReg] = useState('');
  const [viewing, setViewing] = useState<string | null>(null);
  const [evidenceFor, setEvidenceFor] = useState<Control | null>(null);
  const tagged = controls.filter((c) => c.departments.includes(deptId)).sort(byRef);
  const rows = tagged.filter((c) => (!q || `${c.id} ${c.title}`.toLowerCase().includes(q.toLowerCase())) && (!status || c.status === status) && (!reg || c.laws.includes(reg)));
  const thread = (c: Control) => nav(`/c/${companyId}/workspace?channel=${deptId}&thread=Controls&topic=${encodeURIComponent(`Control ${c.id}`)}`);
  const open = tagged.find((c) => c.id === viewing) ?? null;
  if (!tagged.length) return <div className="mt-6"><EmptyState title={`No controls are tagged to ${dept.name}`} body="Tag controls via Edit Controls in the Framework Library." /></div>;
  const cats = [...new Set(rows.map((c) => c.category))];
  return (
    <div className="mt-6">
      <KpiStrip
        items={[
          { label: 'Total Controls', value: tagged.length },
          ...CONTROL_STATUSES.map((s) => ({ label: s, value: tagged.filter((c) => c.status === s).length, tone: s === 'Compliant' ? ('ok' as const) : s === 'Partially Compliant' ? ('warn' as const) : s === 'Non-Compliant' ? ('danger' as const) : undefined })),
        ]}
      />
      <div className="mt-5 mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="dept.discovery.controls.search" placeholder="Search controls…" value={q} onChange={(e) => setQ(e.target.value)} className="w-60" />
        <FilterSelect data-action="dept.discovery.controls.filterStatus" label="Status" options={CONTROL_STATUSES} value={status} onChange={setStatus} />
        <FilterSelect data-action="dept.discovery.controls.filterRegulation" label="Regulation" options={[...FRAMEWORKS]} value={reg} onChange={setReg} />
        <Count shown={rows.length} total={tagged.length} />
      </div>
      <h3 className="mb-2 text-xs font-semibold text-head">
        {tagged.length} controls tagged to {dept.name}
      </h3>
      <div className="overflow-hidden rounded-sm border border-hair bg-card">
        <div className="grid grid-cols-[48px_1fr_150px] border-b border-hair bg-soft/60 px-4 py-2.5 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">
          <span>#</span>
          <span>Category / Control</span>
          <span className="text-right">Status</span>
        </div>
        {cats.map((cat) => (
          <div key={cat}>
            <div className="grid grid-cols-[48px_1fr] border-b border-hair bg-page/60 px-4 py-2 text-xs">
              <span className="text-muted">{categoryNo(cat, controls)}</span>
              <span className="font-medium text-head">{cat}</span>
            </div>
            {[...new Set(rows.filter((c) => c.category === cat).map((c) => c.subCategory))].map((sub) => (
              <div key={sub}>
                <div className="border-b border-hair px-4 py-2 pl-[64px] text-[11px] text-muted">{sub}</div>
                {rows.filter((c) => c.subCategory === sub).map((c) => (
                  <div key={c.id} className="grid grid-cols-[48px_1fr_150px] items-center border-b border-hair px-4 py-2.5 text-xs last:border-0">
                    <span />
                    <div className="flex min-w-0 items-center gap-2 pl-4">
                      <span className="rounded-sm bg-primary-soft px-1.5 py-0.5 font-mono text-[10.5px] text-primary">{c.id}</span>
                      <button data-action="dept.discovery.controls.view" onClick={() => setViewing(c.id)} className="truncate text-left text-head hover:text-primary" title={c.title}>{c.title}</button>
                      <Menu
                        align="right"
                        trigger={<button aria-label={`Evidence or thread for ${c.id}`} data-action="dept.discovery.controls.itemMenu" className="grid size-6 shrink-0 place-items-center rounded-sm text-muted hover:bg-soft hover:text-primary"><Plus size={14} /></button>}
                        items={[
                          { label: 'Collect Evidence', actionId: 'dept.discovery.evidence.uploadOrLink', icon: <Paperclip size={13} />, onClick: () => setEvidenceFor(c) },
                          { label: 'Thread', actionId: 'dept.discovery.controls.openThread', icon: <MessageSquare size={13} />, onClick: () => thread(c) },
                        ]}
                      />
                    </div>
                    <span className="flex items-center justify-end gap-2">
                      <span className={clsx('font-medium', statusColor[c.status])}>{c.status}</span>
                      <button aria-label={`Open ${c.id}`} data-action="dept.discovery.controls.view" onClick={() => setViewing(c.id)} className="text-muted hover:text-primary"><ChevronRight size={14} /></button>
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
        {!rows.length && <div className="py-8 text-center text-xs text-muted">No controls match these filters.</div>}
      </div>
      <ControlViewDrawer
        control={open}
        onClose={() => setViewing(null)}
        footer={
          open && (
            <>
              <Button variant="outline" data-action="dept.discovery.evidence.uploadOrLink" onClick={() => setEvidenceFor(open)}><Paperclip size={13} /> Evidence</Button>
              <Button variant="outline" data-action="dept.discovery.controls.openThread" onClick={() => thread(open)}><MessageSquare size={13} /> Thread</Button>
            </>
          )
        }
      />
      <CollectEvidenceModal open={!!evidenceFor} deptId={deptId} linkTo={`Control ${evidenceFor?.id ?? ''}`} question={evidenceFor ? `${evidenceFor.id} ${evidenceFor.subCategory}` : ''} onClose={() => setEvidenceFor(null)} />
    </div>
  );
}

function ProcessesTab({ deptId }: { deptId: string }) {
  const { companyId } = useParams();
  const nav = useNavigate();
  const processes = useApp((st) => st.processes);
  const ropas = useApp((st) => st.records.ropa);
  const createProcess = useApp((st) => st.createProcess);
  const role = useAuth((st) => st.role);
  const [status, setStatus] = useState('');
  const [risk, setRisk] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: 'name' | 'owner' | 'status' | 'risk' | 'revalidation'; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const mine = processes.filter((b) => b.department === deptId);
  const shown = mine
    .filter((b) => `${b.name} ${b.owner}`.toLowerCase().includes(q.toLowerCase()) && (!status || b.status === status) && (!risk || b.risk === risk))
    .sort((a, b) => String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? '')) * sort.dir);
  const base = (id: string) => `/c/${companyId}/discovery/${deptId}/process/${id}`;
  const open = (id: string) => nav(base(id));
  const th = (key: typeof sort.key, label: string) => (
    <button data-action="dept.discovery.processes.sort" className="inline-flex items-center gap-1 uppercase" onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : 1 })}>
      {label}
      {sort.key === key && <span>{sort.dir === 1 ? '↑' : '↓'}</span>}
    </button>
  );
  const add = () => open(createProcess(deptId));
  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-[15px] font-semibold text-head">Business Processes</h3>
          <p className="text-xs text-muted">
            {mine.length} record{mine.length === 1 ? '' : 's'} in this department
          </p>
        </div>
        <Menu
          label="Actions"
          align="right"
          actionId="dept.discovery.processes.actionsMenu"
          items={[
            {
              label: 'New Business Process',
              actionId: 'dept.bp.record.create',
              onClick: () => {
                if (modeFor(role, 'dept.bp.record.create') === 'denied') return showForbidden('create business process');
                add();
              },
            },
            {
              label: 'Export Excel (ROPA)',
              actionId: 'dept.bp.record.exportRopa',
              onClick: () =>
                withApproval(
                  { actionId: 'dept.bp.record.exportRopa', kind: 'export', target: `ropa-xlsx:${deptId}`, title: 'Export ROPA Excel', changes: [], action: { kind: 'pass.grant' } },
                  () => exportRopa(mine, 'xlsx', deptById(deptId)?.name),
                  'export ROPA',
                ),
            },
            {
              label: 'Export CSV (ROPA)',
              actionId: 'dept.bp.record.exportRopa',
              onClick: () =>
                withApproval(
                  { actionId: 'dept.bp.record.exportRopa', kind: 'export', target: `ropa-csv:${deptId}`, title: 'Export ROPA CSV', changes: [], action: { kind: 'pass.grant' } },
                  () => exportRopa(mine, 'csv', deptById(deptId)?.name),
                  'export ROPA',
                ),
            },
          ]}
        />
      </div>
      <KpiStrip
        items={[
          { label: 'Total', value: mine.length },
          { label: 'Active', value: mine.filter((b) => b.status === 'Active').length, tone: 'ok' },
          { label: 'Draft', value: mine.filter((b) => b.status === 'Draft').length },
          { label: 'Under Review', value: mine.filter((b) => b.status === 'Under Review').length, tone: 'warn' },
        ]}
      />
      {!mine.length ? (
        <EmptyState className="mt-5" icon={<Network size={24} />} title="No business processes for this department yet" action={<Button data-action="dept.bp.record.create" onClick={add}>Add First Business Process</Button>} />
      ) : (
        <>
          <div className="mt-5 mb-3 flex items-center gap-2">
            <SearchInput data-action="dept.discovery.processes.search" placeholder="Search by name or owner..." value={q} onChange={(e) => setQ(e.target.value)} className="w-60" />
            <FilterSelect data-action="dept.discovery.processes.filterStatus" label="Status" options={['Draft', 'Active', 'Under Review', 'Archived', 'Rejected']} value={status} onChange={setStatus} />
            <FilterSelect data-action="dept.discovery.processes.filterRisk" label="Risk Level" options={['Not Assessed', 'Low', 'Medium', 'High', 'Very High', 'Incomplete']} value={risk} onChange={setRisk} />
            <Count shown={shown.length} total={mine.length} />
          </div>
          <Table head={[th('name', 'Name'), th('owner', 'Owner'), th('status', 'Status'), th('risk', 'Risk'), th('revalidation', 'Revalidation'), '']}>
            {shown.map((b) => {
              const desc = ropas.find((r) => r.id === b.id)?.description || b.purpose;
              return (
                <tr key={b.id}>
                  <td>
                    <button data-action="dept.discovery.processes.open" className="text-left font-medium text-head hover:text-primary" onClick={() => open(b.id)}>
                      {b.name === 'Untitled business process' ? 'No Record Name' : b.name}
                    </button>
                    {desc && <div className="line-clamp-1 max-w-md text-[11px] text-muted">{desc}</div>}
                  </td>
                  <td>{b.owner}</td>
                  <td>
                    <Pill tone={b.status === 'Active' ? 'green' : b.status === 'Under Review' ? 'amber' : b.status === 'Rejected' ? 'red' : 'grey'}>{b.status}</Pill>
                  </td>
                  <td className={b.risk === 'High' || b.risk === 'Very High' ? 'text-danger' : b.risk === 'Medium' ? 'text-warn' : b.risk === 'Low' ? 'text-ok' : 'text-muted'}>{b.risk}</td>
                  <td className="text-muted">{b.revalidation ? fmtDate(b.revalidation) : '—'}</td>
                  <td className="text-right">
                    <span className="inline-flex items-center gap-0.5">
                      <PendingBadge target={`process:${b.id}`} className="mr-1" />
                      <IconButton aria-label={`Control Mapping for ${b.name}`} title="Control Mapping" data-action="dept.discovery.processes.openControlMapping" onClick={() => nav(`${base(b.id)}/control-mapping`)}>
                        <ListChecks size={14} />
                      </IconButton>
                      <IconButton aria-label={`ROPA Gap Analysis for ${b.name}`} title="ROPA Gap Analysis" data-action="dept.discovery.processes.openGapAnalysis" onClick={() => nav(`${base(b.id)}/gap-analysis`)}>
                        <SearchCheck size={14} />
                      </IconButton>
                      <IconButton aria-label={`Privacy Impact Assessment for ${b.name}`} title="Privacy Impact Assessment" data-action="dept.discovery.processes.openPia" onClick={() => nav(`${base(b.id)}/pia`)}>
                        <ShieldAlert size={14} />
                      </IconButton>
                      <IconButton
                        aria-label={`Download PDF report for ${b.name}`}
                        title="Download PDF Report"
                        data-action="dept.bp.record.exportRopa"
                        onClick={() =>
                          withApproval(
                            { actionId: 'dept.bp.record.exportRopa', kind: 'export', target: `ropa-pdf:${b.id}`, title: `Download ROPA PDF for ${b.name}`, changes: [], action: { kind: 'pass.grant' } },
                            () => downloadRopaPdf(b, ropas.find((r) => r.id === b.id) ?? emptyRopa(b.id)),
                            'download ROPA PDF',
                          )
                        }
                      >
                        <Download size={14} />
                      </IconButton>
                      <IconButton aria-label={`Edit ${b.name}`} title="Edit" data-action="dept.discovery.processes.open" onClick={() => open(b.id)}>
                        <Pencil size={14} />
                      </IconButton>
                      <IconButton
                        aria-label={submitLabel(role, 'delete-a-ropa-record', '') ? `Delete ${b.name} (submit for review)` : `Delete ${b.name}`}
                        title="Delete"
                        data-action="dept.bp.record.delete"
                        className="hover:text-danger"
                        onClick={() =>
                          withApproval(
                            { actionId: 'dept.bp.record.delete', taskId: 'delete-a-ropa-record', target: `process:${b.id}`, title: `Delete business process ${b.name}`, changes: [{ label: 'Record', from: b.name, to: 'Deleted' }], action: { kind: 'process.delete', id: b.id } },
                            () => {
                              useApp.setState({ processes: useApp.getState().processes.filter((x) => x.id !== b.id) });
                              toast.success('Business process deleted', b.name);
                            },
                            'delete business process',
                          )
                        }
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    </span>
                  </td>
                </tr>
              );
            })}
            {!shown.length && <EmptyRow cols={6}>No business processes match these filters.</EmptyRow>}
          </Table>
        </>
      )}
    </div>
  );
}

export function DiscoveryPage() {
  const { deptId = '' } = useParams();
  const dept = useApp((s) => s.records.departments.find((d) => d.id === deptId)) ?? deptById(deptId);
  usePage(`Discovery — ${dept?.name ?? ''}`, 'Department data inventory and privacy assessment');
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'overview';
  if (!dept) return <PageBody>Department not found.</PageBody>;
  return (
    <PageBody>
      <Tabs
        actionId="dept.discovery.tab"
        value={tab}
        onChange={(k) => setParams({ tab: k })}
        tabs={[
          { key: 'overview', label: 'Department Overview' },
          { key: 'controls', label: 'Control Framework' },
          { key: 'processes', label: 'Business Process' },
          { key: 'lineage', label: 'Element Lineage' },
          { key: 'dfd', label: 'Data Flow Diagrams' },
        ]}
      />
      {tab === 'overview' && (
        <>
          <Questionnaire key={deptId} deptId={deptId} />
        </>
      )}
      {tab === 'controls' && <ControlsTab deptId={deptId} />}
      {tab === 'processes' && <ProcessesTab deptId={deptId} />}
      {tab === 'lineage' && <ElementLineageTab deptId={deptId} />}
      {tab === 'dfd' && (
        <div className="mt-6">
          <DfdPanel deptId={deptId} />
          <DataFlowTab deptId={deptId} />
        </div>
      )}
    </PageBody>
  );
}

