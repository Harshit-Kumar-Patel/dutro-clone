/** Building blocks shared by the business process record and its three agent pages. */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronRight, Loader2, MessageSquare, Paperclip, Plus, X } from 'lucide-react';
import { Button, Card, Menu, Select } from '../../../components/ui';
import { useApp } from '../../../store/app';
import { useAuth } from '../../../auth/useAuth';
import { userById } from '../../../mock/users';
import { deptById } from '../../../mock/companies';
import { emptyRopa, type RopaRecord } from '../../../mock/ropa';
import type { BusinessProcess } from '../../../mock/records';
import type { ApplyAction } from '../../../approvals/store';
import { CollectEvidenceModal } from '../DiscoveryApprovals';

export function useProcessCtx() {
  const { companyId = '', deptId = '', processId = '' } = useParams();
  const process = useApp((s) => s.processes.find((p) => p.id === processId));
  const stored = useApp((s) => s.records.ropa.find((r) => r.id === processId));
  const dept = deptById(deptId);
  return { companyId, deptId, processId, process, dept, ropa: stored ?? emptyRopa(processId), hasRopa: !!stored };
}

/** The approval action that writes part of a ROPA record (adds the record if it does not exist yet). */
export function ropaAction(id: string, patch: Partial<RopaRecord>): ApplyAction {
  const exists = useApp.getState().records.ropa.some((r) => r.id === id);
  return exists ? { kind: 'list.update', list: 'ropa', id, patch: patch as Record<string, unknown> } : { kind: 'list.add', list: 'ropa', item: { ...emptyRopa(id), ...patch } as unknown as { id: string } };
}

/** Name and role label of the person signed in, for "Accepted by …" lines. */
export function me(): { name: string; role: string } {
  const { userId, role } = useAuth.getState();
  return { name: (userId && userById(userId)?.name) || 'You', role: role ?? '' };
}

export const ROLE_SHORT: Record<string, string> = { enterprise_admin: 'admin', dpo: 'dpo', program_owner: 'program owner', consultant: 'consultant', dept_owner: 'dept owner', dept_poc: 'dept poc' };

export const fmtDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Breadcrumb "Business Processes / <agent>" with a back link. */
export function AgentCrumb({ label }: { label: string }) {
  const { companyId, deptId } = useProcessCtx();
  return (
    <div className="flex items-center gap-1 text-xs text-muted">
      <Link data-action="dept.bp.shared.backToProcesses" to={`/c/${companyId}/discovery/${deptId}?tab=processes`} className="text-primary hover:underline">
        Business Processes
      </Link>
      <ChevronRight size={12} />
      <span className="text-head">{label}</span>
    </div>
  );
}

/** Department · Owner · <metric> strip at the top of each agent page. */
export function SummaryStrip({ process, metricLabel, metric }: { process: BusinessProcess; metricLabel: string; metric: ReactNode }) {
  const dept = deptById(process.department);
  return (
    <Card className="mt-4 grid grid-cols-3 divide-x divide-hair">
      {[
        ['Department', dept?.name ?? process.department],
        ['Owner', process.owner || '—'],
        [metricLabel, metric],
      ].map(([k, v]) => (
        <div key={String(k)} className="px-5 py-3">
          <div className="text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{k}</div>
          <div className="mt-0.5 text-sm font-semibold text-head">{v}</div>
        </div>
      ))}
    </Card>
  );
}

/** Chips for picked values plus a dropdown of the rest and a custom "+ Add" input. */
export function ChipsPick({ value, options, onChange, placeholder = 'Select…', allowCustom = true }: { value: string[]; options: readonly string[]; onChange: (v: string[]) => void; placeholder?: string; allowCustom?: boolean }) {
  const [custom, setCustom] = useState('');
  const rest = options.filter((o) => !value.includes(o));
  const add = (v: string) => v.trim() && !value.includes(v.trim()) && onChange([...value, v.trim()]);
  return (
    <div className="space-y-1.5">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((p) => (
            <span key={p} className="inline-flex items-center gap-1 rounded-sm bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
              {p}
              <button type="button" data-action="dept.bp.shared.removeTag" aria-label={`Remove ${p}`} onClick={() => onChange(value.filter((x) => x !== p))}>
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-1.5">
        <Select value="" onChange={(e) => add(e.target.value)} className="flex-1">
          <option value="">{placeholder}</option>
          {rest.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
        {allowCustom && (
          <>
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add(custom);
                  setCustom('');
                }
              }}
              placeholder="Custom…"
              className="w-28 rounded-sm border border-hair bg-card px-2 text-xs outline-none focus:border-primary"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-action="dept.bp.shared.addTag"
              onClick={() => {
                add(custom);
                setCustom('');
              }}
            >
              <Plus size={12} /> Add
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Small segmented control for Yes / No / Unknown style answers. */
export function Choice({ value, options, onChange }: { value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex rounded-sm border border-hair bg-card p-0.5">
      {options.map((o) => (
        <button key={o} type="button" data-action="dept.bp.shared.selectChoice" onClick={() => onChange(o)} className={clsx('rounded-[3px] px-3 py-1 text-xs font-medium', value === o ? 'bg-primary text-white' : 'text-muted hover:text-head')}>
          {o}
        </button>
      ))}
    </div>
  );
}

/** "+" menu on a record field row: Collect Evidence or open a Thread in Workspace. */
export function FieldPlus({ label, process }: { label: string; process: BusinessProcess }) {
  const nav = useNavigate();
  const { companyId } = useParams();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Menu
        align="right"
        trigger={
          <button data-action="dept.bp.shared.fieldMenu" aria-label={`Evidence or thread for ${label}`} className="grid size-6 place-items-center rounded-sm text-muted hover:bg-soft hover:text-primary">
            <Plus size={14} />
          </button>
        }
        items={[
          { label: 'Collect Evidence', actionId: 'dept.discovery.evidence.uploadOrLink', icon: <Paperclip size={13} />, onClick: () => setOpen(true) },
          { label: 'Thread', actionId: 'dept.bp.shared.openThread', icon: <MessageSquare size={13} />, onClick: () => nav(`/c/${companyId}/workspace?channel=${process.department}&thread=Business processes&topic=${encodeURIComponent(`${process.name} › ${label}`)}`) },
        ]}
      />
      <CollectEvidenceModal open={open} deptId={process.department} linkTo={`Business process: ${process.name}`} question={label} onClose={() => setOpen(false)} />
    </>
  );
}

/** One label/value row in a record section. Empty values show "—". */
export function Row({ label, children, process }: { label: string; children: ReactNode; process: BusinessProcess }) {
  const empty = children === '' || children === undefined || children === null || (Array.isArray(children) && !children.length);
  return (
    <div className="group grid grid-cols-[220px_1fr_28px] items-start gap-4 border-b border-hair px-5 py-3 last:border-0">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-xs text-head">{empty ? <span className="text-muted">—</span> : children}</div>
      <FieldPlus label={label} process={process} />
    </div>
  );
}

export function ChipList({ items, tone = 'grey' }: { items: string[]; tone?: 'grey' | 'blue' }) {
  if (!items.length) return <span className="text-muted">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((i) => (
        <span key={i} className={clsx('rounded-sm px-1.5 py-0.5 text-[11px]', tone === 'blue' ? 'bg-primary-soft text-primary' : 'bg-soft text-head')}>
          {i}
        </span>
      ))}
    </div>
  );
}

/** Simulated agent run: shows the step list with a spinner, then calls `done`. */
export function useAgentRun(steps: string[], onDone: () => void) {
  const [step, setStep] = useState(-1);
  const run = () => {
    setStep(0);
    steps.forEach((_, i) => setTimeout(() => setStep(i + 1), (i + 1) * 650));
    setTimeout(() => {
      setStep(-1);
      onDone();
    }, steps.length * 650 + 300);
  };
  return { running: step >= 0, step, run };
}

export function AgentRunning({ title, steps, step }: { title: string; steps: string[]; step: number }) {
  return (
    <Card className="mt-5 p-8">
      <div className="flex items-center gap-2 text-sm font-semibold text-head">
        <Loader2 size={16} className="animate-spin text-primary" /> {title}
      </div>
      <ol className="mt-4 space-y-2">
        {steps.map((s, i) => (
          <li key={s} className={clsx('flex items-center gap-2 text-xs', i < step ? 'text-ok' : i === step ? 'text-head' : 'text-muted')}>
            <span className={clsx('size-1.5 rounded-full', i < step ? 'bg-ok' : i === step ? 'animate-pulse bg-primary' : 'bg-line')} />
            {s}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[11px] text-muted">This demo simulates the AI agent. Results are generated from the business process record.</p>
    </Card>
  );
}

/** Inline "Add internal note" editor used on control and finding cards. */
export function InternalNote({ note, onSave }: { note?: string; onSave: (text: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note ?? '');
  if (!editing)
    return (
      <div className="mt-3">
        {note && <div className="mb-1.5 rounded-sm border border-hair bg-soft/60 px-3 py-2 text-[11px] whitespace-pre-wrap text-head">{note}</div>}
        <button data-action="dept.bp.shared.openNote" className="text-[11px] font-medium text-primary hover:underline" onClick={() => setEditing(true)}>
          {note ? 'Edit internal note' : 'Add internal note'}
        </button>
      </div>
    );
  const save = () => {
    onSave(text.trim());
    setEditing(false);
  };
  return (
    <div className="mt-3 rounded-sm border border-primary/30 bg-primary-soft/40 p-3">
      <div className="mb-1.5 flex justify-between text-[11px]">
        <span className="font-semibold text-head">Add Internal DPO Note</span>
        <span className="text-muted">{text.length}/4000</span>
      </div>
      <textarea
        autoFocus
        maxLength={4000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && save()}
        placeholder="Enter compliance justification, vendor contracts (e.g. DPA details), or implementation review context..."
        className="h-20 w-full resize-none rounded-sm border border-hair bg-card px-2 py-1.5 text-xs outline-none focus:border-primary"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[10px] text-muted">Press Ctrl + Enter to save</span>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button size="sm" data-action="dept.bp.shared.saveNote" onClick={save}>
            Save Note
          </Button>
        </div>
      </div>
    </div>
  );
}
