import { useState } from 'react';
import { Check, CheckCircle2, Clock, FileText, Link2, Link2Off, Plus, RotateCcw, Send, Sparkles, X, XCircle } from 'lucide-react';
import clsx from 'clsx';
import { useApprovals, useReviewUi } from '../../approvals/store';
import { Avatar, Button, Card, Drawer, FormModal, Pill, Textarea } from '../../components/ui';
import { useApp } from '../../store/app';
import { useAuth } from '../../auth/useAuth';
import { useCurrentUser } from '../../store/app';
import { deptById } from '../../mock/companies';
import { isLinked, type AiMapping, type BusinessProcess, type EvidenceItem, type Finding } from '../../mock/records';
import { toast } from '../../toast/toast';
import { relTime, uid } from '../../lib/util';
import { fingerprint } from '../../lib/fingerprint';
import { detectEvidenceType, downloadStored, parseFileValue } from '../../lib/files';
import { submitLabel, withApproval } from '../../approvals/run';
import { PendingBadge } from '../../approvals/PendingBadge';
import { FileActions } from '../../approvals/SubmissionDetails';
import { usePendingAdds } from '../../approvals/hooks';

const setList = <K extends 'findings' | 'aiMappings' | 'evidenceItems' | 'dfds'>(k: K, fn: (rows: ReturnType<typeof useApp.getState>['records'][K]) => ReturnType<typeof useApp.getState>['records'][K]) =>
  useApp.getState().setRecords({ [k]: fn(useApp.getState().records[k]) } as never);

/** Small "(submit for review)" suffix used on one-click buttons. */
function useSuffix(taskId: string) {
  const role = useAuth((s) => s.role);
  return submitLabel(role, taskId, '') ? ' (submit for review)' : '';
}

/* ---------------- Gap findings (Department Overview) ---------------- */

const FINDING_TASK = 'accept-add-remove-or-reopen-gap-findings';

function changeFinding(f: Finding, to: Finding['status'], verb: string) {
  withApproval(
    {
      actionId: 'dept.bp.gapAnalysis.decideFinding',
      taskId: FINDING_TASK, target: `finding:${f.id}`, title: `${verb} gap finding "${f.title}"`,
      changes: [{ label: 'Finding status', from: f.status, to }], action: { kind: 'list.update', list: 'findings', id: f.id, patch: { status: to } },
    },
    () => {
      setList('findings', (rows) => rows.map((x) => (x.id === f.id ? { ...x, status: to } : x)));
      toast.success(`Finding ${to.toLowerCase()}`);
    },
    `${verb.toLowerCase()} gap finding`,
  );
}

export function GapFindings({ deptId }: { deptId: string }) {
  const all = useApp((s) => s.records.findings);
  const pending = usePendingAdds<Finding>('findings').filter((p) => p.item.deptId === deptId);
  const role = useAuth((s) => s.role);
  const suffix = useSuffix(FINDING_TASK);
  const [adding, setAdding] = useState(false);
  const rows = all.filter((f) => f.deptId === deptId);
  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between border-b border-hair px-4 py-3">
        <span className="text-[13px] font-semibold text-head">Gap findings ({rows.filter((f) => f.status === 'Accepted').length} accepted)</span>
        <Button size="sm" variant="outline" data-action="dept.bp.gapAnalysis.decideFinding" onClick={() => setAdding(true)}>
          <Plus size={12} /> Add finding
        </Button>
      </div>
      {pending.map(({ req, item }) => (
        <div key={req.id} className="flex items-center justify-between gap-2 border-b border-hair px-4 py-2.5 text-xs opacity-70">
          <span className="text-head">{item.title}</span> <PendingBadge target={req.target} />
        </div>
      ))}
      {rows.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-hair px-4 py-2.5 text-xs last:border-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className={f.status === 'Removed' ? 'text-muted line-through' : 'text-head'}>{f.title}</span>
            <Pill tone={f.status === 'Accepted' ? 'green' : f.status === 'Removed' ? 'grey' : 'blue'}>{f.status}</Pill>
            <PendingBadge target={`finding:${f.id}`} />
          </span>
          <span className="flex gap-1.5">
            {f.status === 'Suggested' && (
              <Button size="sm" variant="outline" data-action="dept.bp.gapAnalysis.decideFinding" onClick={() => changeFinding(f, 'Accepted', 'Accept')}>
                <Check size={12} /> Accept{suffix}
              </Button>
            )}
            {f.status !== 'Removed' && (
              <Button size="sm" variant="outline" data-action="dept.bp.gapAnalysis.decideFinding" onClick={() => changeFinding(f, 'Removed', 'Remove')}>
                <X size={12} /> Remove{suffix}
              </Button>
            )}
            {f.status === 'Removed' && (
              <Button size="sm" variant="outline" data-action="dept.bp.gapAnalysis.decideFinding" onClick={() => changeFinding(f, 'Suggested', 'Reopen')}>
                <RotateCcw size={12} /> Reopen{suffix}
              </Button>
            )}
          </span>
        </div>
      ))}
      {!rows.length && !pending.length && <p className="px-4 py-4 text-xs text-muted">No gap findings for this department yet.</p>}
      <FormModal
        open={adding}
        title="Add gap finding"
        submitLabel={submitLabel(role, FINDING_TASK, 'Add')}
        actionId="dept.bp.gapAnalysis.decideFinding"
        fields={[{ key: 'title', label: 'Finding', required: true, textarea: true }]}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          setAdding(false);
          const f: Finding = { id: uid('f'), deptId, title: v.title!.trim(), status: 'Accepted' };
          withApproval(
            { taskId: FINDING_TASK, target: `finding:${f.id}`, title: `Add gap finding "${f.title}"`, changes: [{ label: 'Finding', to: f.title }], action: { kind: 'list.add', list: 'findings', item: f as unknown as { id: string } } },
            () => {
              setList('findings', (rows) => [...rows, f]);
              toast.success('Finding added');
            },
            'add gap finding',
          );
        }}
      />
    </Card>
  );
}

/* ---------------- Evidence panel (department, control or business process) ---------------- */

const UPLOAD_TASK = 'upload-or-link-evidence-department-control-or-business-process-panel';
const UNLINK_TASK = 'unlink-evidence-from-a-record';

/** Evidence linked to one record ("Department: HR", "Business process: Payroll", ...). */
export function EvidencePanel({ deptId, linkTo }: { deptId: string; linkTo: string }) {
  const items = useApp((s) => s.records.evidenceItems);
  const pending = usePendingAdds<EvidenceItem>('evidenceItems').filter((p) => p.item.linkedTo === linkTo);
  const user = useCurrentUser();
  const role = useAuth((s) => s.role);
  const unlinkSuffix = useSuffix(UNLINK_TASK);
  const [open, setOpen] = useState(false);
  const linked = items.filter((e) => isLinked(e, linkTo));
  const unlinked = items.filter((e) => !e.linkedTo);
  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between border-b border-hair px-4 py-3">
        <span className="text-[13px] font-semibold text-head">Evidence ({linked.length})</span>
        <Button size="sm" variant="outline" data-action="dept.discovery.evidence.uploadOrLink" onClick={() => setOpen(true)}>
          <Link2 size={12} /> Upload or link
        </Button>
      </div>
      {pending.map(({ req, item }) => (
        <div key={req.id} className="flex items-center justify-between gap-2 border-b border-hair px-4 py-2.5 text-xs opacity-70">
          <span className="flex items-center gap-2 text-head">
            <FileText size={13} className="text-muted" /> {item.name} <FileActions file={item.file} compact />
          </span>
          <PendingBadge target={req.target} />
        </div>
      ))}
      {linked.map((e) => (
        <div key={e.id} className="flex items-center justify-between gap-2 border-b border-hair px-4 py-2.5 text-xs last:border-0">
          <span className="flex flex-wrap items-center gap-2 text-head">
            <button data-action="dept.discovery.evidence.openFile" className="inline-flex items-center gap-2 hover:text-primary" title={e.kind === 'Link' ? 'Open link' : 'Download'} onClick={() => (e.kind === 'Link' ? window.open(e.description, '_blank', 'noopener') : void downloadStored(e.file ?? { name: e.name }, [`Linked to: ${e.linkedTo}`]))}>
              <FileText size={13} className="text-muted" /> {e.name}
            </button>
            <span className={e.status === 'Changes requested' ? 'text-[11px] text-danger' : e.status === 'Verified' ? 'text-[11px] text-ok' : 'text-[11px] text-muted'} title={e.review?.comment}>
              {e.status}
              {e.status === 'Changes requested' && e.review?.comment ? ` · “${e.review.comment}”` : ''}
            </span>
            <PendingBadge target={`evidence-link:${e.id}`} />
          </span>
          <Button
            size="sm"
            variant="outline"
            data-action="dept.bp.evidence.unlink"
            onClick={() =>
              withApproval(
                {
                  actionId: 'dept.bp.evidence.unlink',
                  taskId: UNLINK_TASK, target: `evidence-link:${e.id}`, title: `Unlink "${e.name}" from ${linkTo}`,
                  changes: [{ label: 'Linked to', from: linkTo, to: 'Not linked' }], action: { kind: 'list.update', list: 'evidenceItems', id: e.id, patch: { linkedTo: '' } },
                },
                () => {
                  setList('evidenceItems', (rows) => rows.map((x) => (x.id === e.id ? { ...x, linkedTo: '' } : x)));
                  toast.success('Evidence unlinked', e.name);
                },
                'unlink evidence',
              )
            }
          >
            <Link2Off size={12} /> Unlink{unlinkSuffix}
          </Button>
        </div>
      ))}
      {!linked.length && !pending.length && <p className="px-4 py-4 text-xs text-muted">No evidence linked to this record yet.</p>}
      <FormModal
        open={open}
        title={`Upload or link evidence · ${linkTo}`}
        submitLabel={submitLabel(role, UPLOAD_TASK, 'Save')}
        actionId="dept.discovery.evidence.uploadOrLink"
        fields={[
          { key: 'existing', label: 'Link existing evidence from the Evidence Bank', options: ['', ...unlinked.map((e) => e.name)] },
          { key: 'kind', label: 'Or add new', options: ['Upload File', 'Paste Link'], showIf: (v) => !v.existing },
          { key: 'name', label: 'Name', placeholder: 'e.g. Retention schedule', showIf: (v) => !v.existing },
          { key: 'source', label: 'File', type: 'file', showIf: (v) => !v.existing && v.kind !== 'Paste Link' },
          { key: 'link', label: 'Link', placeholder: 'https://', showIf: (v) => !v.existing && v.kind === 'Paste Link' },
        ]}
        validate={(v) => {
          if (v.existing) return {} as Record<string, string>;
          const e: Record<string, string> = {};
          if (v.kind === 'Paste Link' ? !/^https?:\/\/\S+\.\S+/.test(v.link ?? '') : !v.source) e[v.kind === 'Paste Link' ? 'link' : 'source'] = v.kind === 'Paste Link' ? 'Enter a full web address starting with https://' : 'Choose a file, or pick existing evidence.';
          return e;
        }}
        onClose={() => setOpen(false)}
        onSubmit={(v) => {
          setOpen(false);
          const existing = unlinked.find((e) => e.name === v.existing);
          if (existing) {
            withApproval(
              {
                actionId: 'dept.discovery.evidence.uploadOrLink',
                taskId: UPLOAD_TASK, target: `evidence-link:${existing.id}`, title: `Link "${existing.name}" to ${linkTo}`,
                changes: [{ label: 'Linked to', from: 'Not linked', to: linkTo }], action: { kind: 'list.update', list: 'evidenceItems', id: existing.id, patch: { linkedTo: linkTo } },
              },
              () => {
                setList('evidenceItems', (rows) => rows.map((x) => (x.id === existing.id ? { ...x, linkedTo: linkTo } : x)));
                toast.success('Evidence linked', existing.name);
              },
              'link evidence',
            );
            return;
          }
          const isLink = v.kind === 'Paste Link';
          const file = isLink ? null : parseFileValue(v.source);
          const now = new Date().toISOString();
          const item: EvidenceItem = {
            id: uid('ev'), name: v.name?.trim() || file?.name || v.link!, folderId: `ef-${deptId}`, kind: isLink ? 'Link' : 'File', linkedTo: linkTo,
            description: isLink ? v.link! : '', status: 'Pending verification', uploadedBy: user?.name ?? '—', updatedAt: now,
            type: detectEvidenceType(file?.name ?? v.name ?? ''),
            ...(file ? { file, versions: [{ file: file.name, at: now, ref: file }] } : {}),
          };
          withApproval(
            {
              actionId: 'dept.discovery.evidence.uploadOrLink',
              taskId: UPLOAD_TASK, target: `evidence:${item.id}`, title: `Evidence "${item.name}" for ${linkTo}`,
              changes: [{ label: 'Name', to: item.name }, { label: 'Linked to', to: linkTo }], action: { kind: 'list.add', list: 'evidenceItems', item: item as unknown as { id: string } },
            },
            () => {
              setList('evidenceItems', (rows) => [...rows, item]);
              toast.success('Evidence uploaded', item.name);
            },
            'upload evidence',
          );
        }}
      />
    </Card>
  );
}

/* ---------------- AI-suggested controls (Control Framework tab) ---------------- */

const AI_TASK = 'accept-or-remove-an-ai-mapped-control';

export function AiMappedControls({ deptId }: { deptId: string }) {
  const all = useApp((s) => s.records.aiMappings);
  const suffix = useSuffix(AI_TASK);
  const rows = all.filter((m) => m.deptId === deptId && m.status !== 'Removed');
  if (!rows.length) return null;
  const act = (m: AiMapping, to: AiMapping['status']) =>
    withApproval(
      {
        actionId: to === 'Accepted' ? 'dept.bp.controlMapping.acceptControl' : 'dept.bp.controlMapping.removeControl',
        taskId: AI_TASK, target: `ai-map:${m.id}`, title: `${to === 'Accepted' ? 'Accept' : 'Remove'} AI-mapped control ${m.controlId}`,
        changes: [{ label: `Control ${m.controlId}`, from: m.status, to }], action: { kind: 'list.update', list: 'aiMappings', id: m.id, patch: { status: to } },
      },
      () => {
        setList('aiMappings', (list) => list.map((x) => (x.id === m.id ? { ...x, status: to } : x)));
        toast.success(to === 'Accepted' ? 'Control accepted' : 'Control removed', m.controlId);
      },
      to === 'Accepted' ? 'accept AI-mapped control' : 'remove AI-mapped control',
    );
  return (
    <Card className="mb-5">
      <div className="flex items-center gap-2 border-b border-hair px-4 py-3 text-[13px] font-semibold text-head">
        <Sparkles size={14} className="text-primary" /> AI-suggested controls
      </div>
      {rows.map((m) => (
        <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-hair px-4 py-2.5 text-xs last:border-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-muted">{m.controlId}</span>
            <span className="text-head">{m.title}</span>
            <Pill tone={m.status === 'Accepted' ? 'green' : 'blue'}>{m.status}</Pill>
            <PendingBadge target={`ai-map:${m.id}`} />
          </span>
          <span className="flex gap-1.5">
            {m.status === 'Suggested' && (
              <Button size="sm" variant="outline" data-action="dept.bp.controlMapping.acceptControl" onClick={() => act(m, 'Accepted')}>
                <Check size={12} /> Accept{suffix}
              </Button>
            )}
            <Button size="sm" variant="outline" data-action="dept.bp.controlMapping.removeControl" onClick={() => act(m, 'Removed')}>
              <X size={12} /> Remove{suffix}
            </Button>
          </span>
        </div>
      ))}
    </Card>
  );
}

/* ---------------- Data flow diagram (DFD tab) ---------------- */

const DFD_TASK = 'submit-a-dfd-for-review-and-get-it-approved';

export function DfdPanel({ deptId }: { deptId: string }) {
  const dfd = useApp((s) => s.records.dfds.find((d) => d.id === deptId));
  const role = useAuth((s) => s.role);
  const dept = deptById(deptId)!;
  const status = dfd?.status ?? 'Draft';
  const label = submitLabel(role, DFD_TASK, 'Approve diagram');
  const processes = useApp((s) => s.processes);
  const ropas = useApp((s) => s.records.ropa);
  // What the diagram is built from right now; approving it records this, so later edits mark it stale.
  const snapshot = Object.fromEntries(processes.filter((p) => p.department === deptId).map((p) => [p.id, fingerprint(ropas.find((r) => r.id === p.id) ?? null)]));
  const stale = status === 'Approved' && !!dfd?.snapshot && Object.entries(snapshot).some(([id, fp]) => dfd.snapshot![id] !== fp);
  const set = (to: 'Draft' | 'Under Review' | 'Approved') =>
    setList('dfds', (rows) => (rows.some((d) => d.id === deptId) ? rows.map((d) => (d.id === deptId ? { ...d, status: to, snapshot, updatedAt: new Date().toISOString() } : d)) : [...rows, { id: deptId, status: to, snapshot, updatedAt: new Date().toISOString() }]));
  return (
    <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="text-xs">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-head">
          {dept.name} data flow diagram <Pill tone={stale ? 'amber' : status === 'Approved' ? 'green' : status === 'Draft' ? 'grey' : 'blue'}>{stale ? 'Stale' : status}</Pill>
          <PendingBadge target={`dfd:${deptId}`} />
        </div>
        <p className="mt-1 text-muted">
          {stale ? 'A business process changed after this diagram was approved. Send it for approval again to update the company lineage.' : "The diagram is built from the department's business processes. It is shared once the DPO approves it."}
        </p>
      </div>
      {(status !== 'Approved' || stale) && (
        <Button
          disabled={status === 'Under Review'}
          data-action="dept.discovery.dfd.submit"
          onClick={() =>
            withApproval(
              {
                actionId: 'dept.discovery.dfd.submit',
                taskId: DFD_TASK, target: `dfd:${deptId}`, title: `Data flow diagram · ${dept.name}`,
                changes: [{ label: 'Diagram status', from: stale ? 'Stale' : status, to: 'Approved' }, { label: 'Business processes', to: String(Object.keys(snapshot).length) }],
                action: { kind: 'list.update', list: 'dfds', id: deptId, patch: { status: 'Approved', snapshot, updatedAt: new Date().toISOString() } },
                revert: { kind: 'list.update', list: 'dfds', id: deptId, patch: { status: 'Draft' } },
              },
              () => {
                set('Approved');
                toast.success('Diagram approved');
              },
              'submit data flow diagram',
              () => set('Under Review'),
            )
          }
        >
          <Send size={13} /> {label}
        </Button>
      )}
    </Card>
  );
}

/* ---------------- Privacy impact assessment (business process record) ---------------- */

const PIA_TASK = 'save-the-pia-assessment';
const PIA_FIELDS = [
  { key: 'necessity', label: 'Is the processing necessary and proportionate?' },
  { key: 'risks', label: 'Risks to data subjects' },
  { key: 'mitigations', label: 'Measures to reduce the risks' },
  { key: 'outcome', label: 'Outcome and residual risk' },
] as const;

export function PiaCard({ record }: { record: BusinessProcess }) {
  const role = useAuth((s) => s.role);
  const saved = record.pia ?? { necessity: '', risks: '', mitigations: '', outcome: '' };
  const [values, setValues] = useState(saved);
  return (
    <Card className="mt-6 p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-head">
          Privacy Impact Assessment (PIA) <PendingBadge target={`pia:${record.id}`} />
        </span>
        <Button
          size="sm"
          data-action="dept.bp.pia.save"
          onClick={() =>
            withApproval(
              {
                actionId: 'dept.bp.pia.save',
                taskId: PIA_TASK, target: `pia:${record.id}`, title: `PIA for ${record.name}`,
                changes: PIA_FIELDS.filter((f) => values[f.key] !== saved[f.key]).map((f) => ({ label: f.label, from: saved[f.key] || '—', to: values[f.key] || '—' })),
                action: { kind: 'process.update', id: record.id, patch: { pia: values } },
              },
              () => {
                useApp.getState().updateProcess(record.id, { pia: values });
                toast.success('PIA saved');
              },
              'save PIA',
            )
          }
        >
          {submitLabel(role, PIA_TASK, 'Save PIA')}
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {PIA_FIELDS.map((f) => (
          <label key={f.key} className="block text-xs">
            <span className="mb-1 block font-medium text-muted">{f.label}</span>
            <Textarea rows={3} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          </label>
        ))}
      </div>
    </Card>
  );
}

/* ---------------- Question actions (Department Overview questionnaire) ---------------- */

/** Evidence collected against one questionnaire answer; shown under the answer. */
export function QuestionEvidence({ linkTo }: { linkTo: string }) {
  const items = useApp((s) => s.records.evidenceItems).filter((e) => isLinked(e, linkTo));
  const pending = usePendingAdds<EvidenceItem>('evidenceItems').filter((p) => p.item.linkedTo === linkTo);
  if (!items.length && !pending.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {items.map((e) => (
        <EvidenceChip key={e.id} e={e} />
      ))}
      {pending.map(({ req, item }) => (
        <span key={req.id} className="inline-flex items-center gap-1.5 rounded-sm border border-dashed border-hair px-2 py-1 text-[11px] text-head opacity-80">
          <FileText size={12} className="text-muted" /> {item.name} <FileActions file={item.file} compact /> <PendingBadge target={req.target} />
        </span>
      ))}
    </div>
  );
}

const CHIP_STYLE: Record<EvidenceItem['status'], { box: string; text: string; label: string; Icon: typeof CheckCircle2 }> = {
  Verified: { box: 'border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-950/40', text: 'text-green-700 dark:text-green-400', label: 'Accepted', Icon: CheckCircle2 },
  'Changes requested': { box: 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40', text: 'text-red-700 dark:text-red-400', label: 'Rejected', Icon: XCircle },
  'Pending verification': { box: 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40', text: 'text-amber-700 dark:text-amber-400', label: 'Pending verification', Icon: Clock },
  'In review': { box: 'border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/40', text: 'text-blue-700 dark:text-blue-400', label: 'In review', Icon: Clock },
  Unverified: { box: 'border-hair bg-card', text: 'text-muted', label: 'Not verified', Icon: Clock },
};

/** An evidence file under a question or record, coloured by its review outcome (Accepted / Rejected / pending). */
function EvidenceChip({ e }: { e: EvidenceItem }) {
  const st = CHIP_STYLE[e.status] ?? CHIP_STYLE.Unverified;
  const openReview = useReviewUi((s) => s.open);
  const lastReq = useApprovals((s) => s.requests.find((r) => r.target === `evidence:${e.id}` && r.status !== 'Pending'));
  const who = e.review ? `${e.review.by} (${e.review.role})` : e.verifiedBy;
  return (
    <div className={clsx('inline-flex max-w-full flex-col rounded-sm border px-2.5 py-1.5 text-[11px]', st.box)}>
      <div className="flex items-center gap-2">
        <button
          data-action="dept.discovery.evidence.openFile"
          title={e.kind === 'Link' ? 'Open link' : 'Download'}
          onClick={() => (e.kind === 'Link' ? window.open(e.description, '_blank', 'noopener') : void downloadStored(e.file ?? { name: e.name }, [`Linked to: ${e.linkedTo}`]))}
          className="inline-flex items-center gap-1.5 font-medium text-head hover:underline"
        >
          {e.kind === 'Link' ? <Link2 size={12} className="text-muted" /> : <FileText size={12} className="text-muted" />} {e.name}
        </button>
        <button
          data-action="dept.discovery.evidence.openReview"
          disabled={!lastReq}
          onClick={() => lastReq && openReview(lastReq.id)}
          title={lastReq ? 'Open the approval decision' : undefined}
          className={clsx('inline-flex items-center gap-1 font-semibold', st.text, lastReq && 'hover:underline')}
        >
          <st.Icon size={12} /> {st.label}
        </button>
      </div>
      {who && e.status !== 'Pending verification' && (
        <div className="mt-0.5 text-[10.5px] text-muted">
          {e.status === 'Verified' ? 'Approved' : 'Rejected'} by {who}
          {e.review?.at ? ` · ${relTime(e.review.at)}` : ''}
        </div>
      )}
      {e.review?.comment && <div className={clsx('mt-0.5 max-w-[420px] text-[10.5px]', e.status === 'Changes requested' ? st.text : 'text-head')}>“{e.review.comment}”</div>}
      {e.status === 'Changes requested' && <div className="mt-0.5 text-[10.5px] text-muted">Upload a corrected file with + to send it for review again.</div>}
    </div>
  );
}

/** "Collect Evidence" panel: what is linked to this record, plus Upload New (file or link) or Choose Existing from the Evidence Bank. */
export function CollectEvidenceModal({ open, deptId, linkTo, question, onClose }: { open: boolean; deptId: string; linkTo: string; question: string; onClose: () => void }) {
  const user = useCurrentUser();
  const role = useAuth((s) => s.role);
  const all = useApp((s) => s.records.evidenceItems);
  const linked = all.filter((e) => isLinked(e, linkTo));
  const pending = usePendingAdds<EvidenceItem>('evidenceItems').filter((p) => p.item.linkedTo === linkTo);
  const [mode, setMode] = useState<'list' | 'new' | 'existing'>('list');
  const [kind, setKind] = useState<'Upload File' | 'Paste Link'>('Upload File');
  const [q, setQ] = useState('');
  const close = () => { setMode('list'); setQ(''); onClose(); };
  const choices = all.filter((e) => !isLinked(e, linkTo) && `${e.name} ${e.uploadedBy}`.toLowerCase().includes(q.toLowerCase()));

  const link = (e: EvidenceItem) => {
    const alsoLinked = [...(e.alsoLinked ?? []), linkTo];
    withApproval(
      { taskId: UPLOAD_TASK, target: `evidence-link:${e.id}:${linkTo}`, title: `Link evidence "${e.name}" to ${linkTo}`, changes: [{ label: 'Evidence', to: e.name }, { label: 'Linked to', to: linkTo }], action: { kind: 'list.update', list: 'evidenceItems', id: e.id, patch: { alsoLinked } } },
      () => {
        setList('evidenceItems', (rows) => rows.map((x) => (x.id === e.id ? { ...x, alsoLinked } : x)));
        toast.success('Evidence linked', e.name);
      },
      'link evidence',
    );
    setMode('list');
  };
  const unlink = (e: EvidenceItem) => {
    const patch: Partial<EvidenceItem> = e.linkedTo === linkTo ? { linkedTo: '' } : { alsoLinked: (e.alsoLinked ?? []).filter((x) => x !== linkTo) };
    withApproval(
      { taskId: 'unlink-evidence-from-a-record', target: `evidence-link:${e.id}:${linkTo}`, title: `Unlink evidence "${e.name}" from ${linkTo}`, changes: [{ label: 'Evidence', from: linkTo, to: 'Unlinked' }], action: { kind: 'list.update', list: 'evidenceItems', id: e.id, patch: patch as Record<string, unknown> } },
      () => {
        setList('evidenceItems', (rows) => rows.map((x) => (x.id === e.id ? { ...x, ...patch } : x)));
        toast.success('Evidence unlinked', e.name);
      },
      'unlink evidence',
    );
  };

  return (
    <>
      <Drawer
        open={open && mode !== 'new'}
        title="Collect Evidence"
        subtitle={question.length > 110 ? `${question.slice(0, 110)}…` : question}
        onClose={close}
        width={480}
        footer={<p className="w-full text-[11px] text-muted">Evidence is stored securely and linked to this requirement.</p>}
      >
        {mode === 'list' && (
          <div className="space-y-3 text-xs">
            {linked.length || pending.length ? (
              <>
                {pending.map(({ req, item }) => (
                  <div key={req.id} className="flex items-center gap-2 rounded-sm border border-hair p-2.5 opacity-70">
                    <FileText size={14} className="text-muted" />
                    <span className="flex-1 text-head">{item.name}</span>
                    <PendingBadge target={req.target} />
                  </div>
                ))}
                {linked.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 rounded-sm border border-hair p-2.5">
                    {e.kind === 'Link' ? <Link2 size={14} className="text-muted" /> : <FileText size={14} className="text-muted" />}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-head">{e.name}</div>
                      <div className="text-[10.5px] text-muted">{e.status} · {e.uploadedBy}</div>
                    </div>
                    <FileActions file={e.file} compact />
                    <button aria-label={`Unlink ${e.name}`} data-action="dept.bp.evidence.unlink" onClick={() => unlink(e)} className="text-muted hover:text-danger"><Link2Off size={13} /></button>
                  </div>
                ))}
              </>
            ) : (
              <div className="py-8 text-center">
                <div className="font-semibold text-head">No evidence added yet</div>
                <p className="mt-1 text-muted">Add a file or a link to documents, screenshots, or supporting material.</p>
              </div>
            )}
            <div className="flex gap-2">
              <Button data-action="dept.discovery.evidence.uploadOrLink" onClick={() => setMode('new')}><Plus size={13} /> Add Evidence</Button>
              <Button variant="outline" data-action="dept.discovery.evidence.chooseExisting" onClick={() => setMode('existing')}>Choose Existing</Button>
            </div>
          </div>
        )}
        {mode === 'existing' && (
          <div className="space-y-3 text-xs">
            <button className="text-primary hover:underline" onClick={() => setMode('list')}>‹ Back</button>
            <input className="w-full rounded-sm border border-line bg-card px-2.5 py-1.5 text-xs" placeholder="Search company evidence bank..." value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="divide-y divide-hair rounded-sm border border-hair">
              {choices.map((e) => (
                <div key={e.id} className="flex items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-head">{e.name}</div>
                    <div className="text-[10.5px] text-muted">{relTime(e.updatedAt)} • {e.uploadedBy}</div>
                  </div>
                  <Button size="sm" variant="outline" data-action="dept.discovery.evidence.linkExisting" onClick={() => link(e)}>Select</Button>
                </div>
              ))}
              {!choices.length && <div className="py-6 text-center text-muted">No evidence matches.</div>}
            </div>
          </div>
        )}
      </Drawer>
      <FormModal
        open={open && mode === 'new'}
        title="Upload New"
        submitLabel={submitLabel(role, UPLOAD_TASK, 'Add')}
        actionId="dept.discovery.evidence.uploadOrLink"
        description={question.length > 90 ? `${question.slice(0, 90)}…` : question}
        initial={{ kind, name: '', source: '', link: '', expiry: '' }}
        fields={[
          { key: 'kind', label: 'Source', options: ['Upload File', 'Paste Link'] },
          { key: 'name', label: 'Label', required: true, placeholder: 'e.g. HR activity register' },
          { key: 'source', label: 'File', required: true, type: 'file', hint: 'Max 500 MB. PDF, DOC, DOCX, XLS, XLSX, PNG, JPG, JPEG, CSV, JSON', showIf: (v) => v.kind !== 'Paste Link' },
          { key: 'link', label: 'URL', required: true, placeholder: 'https://', showIf: (v) => v.kind === 'Paste Link' },
          { key: 'expiry', label: 'Expiry Date (optional)', type: 'date' },
        ]}
        onClose={() => setMode('list')}
        onSubmit={(v) => {
          setMode('list');
          setKind(v.kind as 'Upload File' | 'Paste Link');
          const file = v.kind === 'Paste Link' ? null : parseFileValue(v.source);
          const now = new Date().toISOString();
          const item: EvidenceItem = {
            id: uid('ev'), name: v.name!.trim(), folderId: `ef-${deptId}`, kind: v.kind === 'Paste Link' ? 'Link' : 'File', linkedTo: linkTo,
            description: v.kind === 'Paste Link' ? v.link! : '', status: 'Pending verification', uploadedBy: user?.name ?? '—', updatedAt: now,
            type: detectEvidenceType(file?.name ?? v.name!), expiry: v.expiry || undefined,
            history: [{ action: 'Uploaded', by: user?.name ?? '—', role: '', at: now }],
            ...(file ? { file, versions: [{ file: file.name, at: now, ref: file }] } : {}),
          };
          withApproval(
            {
              taskId: UPLOAD_TASK, target: `evidence:${item.id}`, title: `Evidence "${item.name}" for ${linkTo || 'a questionnaire answer'}`,
              changes: [{ label: 'For', to: question }, { label: 'Name', to: item.name }, { label: item.kind, to: v.kind === 'Paste Link' ? v.link! : (file?.name ?? '') }],
              action: { kind: 'list.add', list: 'evidenceItems', item: item as unknown as { id: string } },
            },
            () => {
              setList('evidenceItems', (rows) => [...rows, item]);
              toast.success('Evidence collected', item.name);
            },
            'collect evidence',
          );
        }}
      />
    </>
  );
}

export interface ThreadComment {
  id: string;
  author: string;
  at: string;
  text: string;
}

/** Discussion thread on one question. */
export function QuestionThread({ question, comments, onAdd, onClose }: { question: string | null; comments: ThreadComment[]; onAdd: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  if (!question) return null;
  return (
    <Drawer
      open
      title="Thread"
      onClose={onClose}
      footer={
        <Button
          data-action="dept.discovery.thread.post"
          disabled={!text.trim()}
          onClick={() => {
            onAdd(text.trim());
            setText('');
          }}
        >
          <Send size={13} /> Post
        </Button>
      }
    >
      <p className="mb-4 rounded-sm bg-soft px-3 py-2 text-xs text-head">{question}</p>
      <div className="space-y-3">
        {comments.map((c) => (
          <div key={c.id} className="flex gap-2 text-xs">
            <Avatar name={c.author} size={24} />
            <div>
              <div className="text-head">
                <span className="font-medium">{c.author}</span> <span className="text-[11px] text-muted">{relTime(c.at)}</span>
              </div>
              <div className="mt-0.5 whitespace-pre-wrap text-head">{c.text}</div>
            </div>
          </div>
        ))}
        {!comments.length && <p className="text-xs text-muted">No comments yet. Start the discussion for this question.</p>}
      </div>
      <Textarea className="mt-4" rows={3} placeholder="Write a comment..." value={text} onChange={(e) => setText(e.target.value)} />
    </Drawer>
  );
}
