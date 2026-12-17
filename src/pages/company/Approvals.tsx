import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, ChevronDown, ChevronRight, Inbox, MessageSquare, Send, SlidersHorizontal, X } from 'lucide-react';
import { Avatar, Button, FilterSelect, KpiStrip, PageBody, SearchInput, Select, Tabs } from '../../components/ui';
import { usePage } from '../../store/ui';
import { useAuth } from '../../auth/useAuth';
import { ROLE_LABELS } from '../../auth/permissions';
import { canDecide, commentsOf, currentApprover, useApprovals, useReviewUi, type ApprovalRequest } from '../../approvals/store';
import { StatusPill, submitterName } from '../../approvals/ReviewDrawer';
import { usePolicy } from '../../approvals/policy';
import { useStudio } from '../../approvals/studio';
import { scopeOf, type RequestScope } from '../../approvals/scope';
import { useApp, useCurrentUser } from '../../store/app';
import { COMPANIES } from '../../mock/companies';
import { relTime } from '../../lib/util';

type TabKey = 'awaiting' | 'mine' | 'all';
type Row = { r: ApprovalRequest; s: RequestScope; company: string };

const GROUPS = { none: 'No grouping', company: 'Company', department: 'Department', module: 'Area', status: 'Status' } as const;
type GroupKey = keyof typeof GROUPS;
const WHEN: Record<string, number> = { 'Last 7 days': 7, 'Last 30 days': 30, 'Last 90 days': 90 };
const uniq = (xs: (string | undefined)[]) => Array.from(new Set(xs.filter(Boolean) as string[])).sort();

/** One compact line per request; opens the review panel. */
function RequestLine({ row, showCompany }: { row: Row; showCompany: boolean }) {
  const open = useReviewUi((s) => s.open);
  const nav = useNavigate();
  const passes = usePolicy((s) => s.passes);
  const { r, s, company } = row;
  const n = commentsOf(r).length;
  const where = [showCompany ? company : null, s.department, s.process].filter(Boolean).join(' › ');
  const dot = r.status === 'Approved' ? 'bg-ok' : r.status === 'Rejected' ? 'bg-danger' : r.status === 'Withdrawn' ? 'bg-muted' : r.level === 2 ? 'bg-orange-500' : 'bg-warn';
  const hasPass = r.status === 'Approved' && r.action.kind === 'pass.grant' && passes.some((p) => p.requestId === r.id && !p.usedAt);
  return (
    <button
      data-action="approvals.request.open"
      onClick={() => open(r.id)}
      className="grid w-full grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-3 border-b border-hair px-4 py-2 text-left text-xs last:border-0 hover:bg-soft/60 md:grid-cols-[10px_minmax(0,1.6fr)_minmax(0,1fr)_160px_150px_70px]"
    >
      <span className={clsx('h-2 w-2 rounded-full', dot)} />
      <span className="min-w-0">
        <span className="block truncate font-medium text-head">{r.title}</span>
        <span className="block truncate text-[11px] text-muted">
          {r.task}
          {where && <span className="md:hidden"> · {where}</span>}
        </span>
      </span>
      <span className="hidden min-w-0 truncate text-[11px] text-muted md:block" title={where}>
        {where || <span className="text-muted/60">Whole company</span>}
      </span>
      <span className="hidden min-w-0 items-center gap-2 md:flex">
        <Avatar name={submitterName(r)} size={22} />
        <span className="truncate text-[11px] text-head">{submitterName(r)}</span>
      </span>
      <span className="hidden items-center gap-1.5 md:flex">
        {hasPass && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              if (!r.routePath) return;
              e.stopPropagation();
              if (r.actionId) useStudio.getState().setPulse(r.actionId);
              nav(r.routePath);
            }}
            className="rounded-sm bg-ok/15 px-1.5 py-0.5 text-[10px] font-semibold text-ok hover:bg-ok/25"
          >
            Run now
          </span>
        )}
        <StatusPill r={r} />
      </span>
      <span className="flex items-center justify-end gap-2 text-[11px] whitespace-nowrap text-muted">
        {n > 0 && (
          <span className="inline-flex items-center gap-0.5" title={`${n} comment${n === 1 ? '' : 's'}`}>
            <MessageSquare size={11} /> {n}
          </span>
        )}
        {relTime(r.createdAt).replace(' ago', '')}
      </span>
    </button>
  );
}

function RequestList({ rows, group, empty, showCompany }: { rows: Row[]; group: GroupKey; empty: string; showCompany: boolean }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [limit, setLimit] = useState(50);
  if (!rows.length) return <div className="rounded-md border border-hair bg-card px-4 py-10 text-center text-xs text-muted">{empty}</div>;
  const keyOf = (x: Row) =>
    group === 'company' ? x.company : group === 'department' ? (x.s.department ?? 'Whole company') : group === 'module' ? x.s.module : group === 'status' ? (x.r.status === 'Pending' ? `Waiting on ${ROLE_LABELS[currentApprover(x.r)]}` : x.r.status) : '';
  const shown = rows.slice(0, limit);
  const groups = group === 'none' ? [['', shown] as const] : Array.from(shown.reduce((m, x) => m.set(keyOf(x), [...(m.get(keyOf(x)) ?? []), x]), new Map<string, Row[]>()));
  return (
    <div className="overflow-hidden rounded-md border border-hair bg-card">
      <div className="hidden grid-cols-[10px_minmax(0,1.6fr)_minmax(0,1fr)_160px_150px_70px] gap-3 border-b border-hair bg-soft/60 px-4 py-2 text-[10px] font-semibold tracking-wider text-muted uppercase md:grid">
        <span />
        <span>Request</span>
        <span>Where</span>
        <span>Submitted by</span>
        <span>Status</span>
        <span className="text-right">Age</span>
      </div>
      {groups.map(([g, list]) => (
        <div key={g || 'all'}>
          {g && (
            <button data-action="approvals.group.toggle" onClick={() => setClosed({ ...closed, [g]: !closed[g] })} className="flex w-full items-center gap-1.5 border-b border-hair bg-soft/30 px-4 py-1.5 text-left text-[11px] font-semibold text-head">
              {closed[g] ? <ChevronRight size={13} /> : <ChevronDown size={13} />} {g} <span className="font-normal text-muted">({list.length})</span>
            </button>
          )}
          {!closed[g] && list.map((x) => <RequestLine key={x.r.id} row={x} showCompany={showCompany} />)}
        </div>
      ))}
      {rows.length > limit && (
        <div className="border-t border-hair px-4 py-2 text-center">
          <Button size="sm" variant="ghost" data-action="approvals.group.showMore" onClick={() => setLimit(limit + 50)}>
            Show more ({rows.length - limit} left)
          </Button>
        </div>
      )}
    </div>
  );
}

export function ApprovalsPage() {
  usePage('Approvals', 'Review and approve submitted changes');
  const { companyId = '' } = useParams();
  const role = useAuth((s) => s.role);
  const userId = useAuth((s) => s.userId);
  const me = useCurrentUser();
  const requests = useApprovals((s) => s.requests);
  const records = useApp((s) => s.records);
  const processes = useApp((s) => s.processes);
  const [params, setParams] = useSearchParams();
  const [more, setMore] = useState(false);

  const p = (k: string) => params.get(k) ?? '';
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  const companies = role === 'enterprise_admin' ? COMPANIES : COMPANIES.filter((c) => me?.companyIds.includes(c.id) || c.id === companyId);
  const coName = (id: string) => COMPANIES.find((c) => c.id === id)?.name ?? 'No company (sign-up)';
  const co = p('co') || companyId; // "all" = every company the user can see
  const showCompany = co === 'all';

  const rows: Row[] = useMemo(
    () =>
      requests
        .filter((r) => r.submitterRole === 'user' || companies.some((c) => c.id === r.companyId))
        .map((r) => ({ r, s: scopeOf(r, records, processes), company: coName(r.companyId) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requests, records, processes, role, me?.id],
  );
  const inCompany = rows.filter((x) => co === 'all' || x.r.companyId === co || x.r.submitterRole === 'user');
  const awaiting = inCompany.filter((x) => canDecide(x.r, role));
  const mine = inCompany.filter((x) => x.r.submittedBy === userId);
  const tab = (p('tab') as TabKey) || (awaiting.length ? 'awaiting' : 'all');
  const base = tab === 'awaiting' ? awaiting : tab === 'mine' ? mine : inCompany;

  // Filter options come from the requests in this tab, so every choice returns something.
  const opt = {
    department: uniq(base.map((x) => x.s.department)),
    entity: uniq([...records.legalEntities.map((e) => e.name), ...base.flatMap((x) => x.s.entities)]),
    process: uniq(base.filter((x) => !p('dept') || x.s.department === p('dept')).map((x) => x.s.process)),
    module: uniq(base.map((x) => x.s.module)),
    task: uniq(base.filter((x) => !p('module') || x.s.module === p('module')).map((x) => x.r.task)),
    by: uniq(base.map((x) => submitterName(x.r))),
    wait: uniq(base.filter((x) => x.r.status === 'Pending').map((x) => ROLE_LABELS[currentApprover(x.r)])),
  };
  const q = p('q').toLowerCase();
  const days = WHEN[p('when')];
  const filtered = base.filter(
    ({ r, s }) =>
      (!p('dept') || s.department === p('dept')) &&
      (!p('entity') || !s.entities.length || s.entities.includes(p('entity'))) &&
      (!p('proc') || s.process === p('proc')) &&
      (!p('module') || s.module === p('module')) &&
      (!p('task') || r.task === p('task')) &&
      (!p('by') || submitterName(r) === p('by')) &&
      (!p('wait') || (r.status === 'Pending' && ROLE_LABELS[currentApprover(r)] === p('wait'))) &&
      (!p('status') || r.status === p('status')) &&
      (!days || Date.now() - new Date(r.createdAt).getTime() <= days * 864e5) &&
      (!q || `${r.title} ${r.task} ${submitterName(r)} ${s.department ?? ''} ${s.process ?? ''}`.toLowerCase().includes(q)),
  );

  const FILTER_LABELS: Record<string, string> = { dept: 'Department', entity: 'Legal entity', proc: 'Business process', module: 'Area', task: 'Approval task', by: 'Submitted by', wait: 'Waiting on', status: 'Status', when: 'Submitted' };
  const active = Object.keys(FILTER_LABELS).filter((k) => p(k));
  const moreActive = ['module', 'task', 'by', 'wait', 'status', 'when'].filter((k) => p(k)).length;
  const clear = () => set(Object.fromEntries([...Object.keys(FILTER_LABELS), 'q'].map((k) => [k, ''])));
  const group = (p('group') as GroupKey) || (showCompany ? 'company' : 'none');

  return (
    <PageBody wide>
      <KpiStrip
        items={[
          { label: 'Awaiting you', value: awaiting.length, tone: 'warn' },
          { label: 'Pending', value: inCompany.filter((x) => x.r.status === 'Pending').length, tone: 'primary' },
          { label: 'Escalated', value: inCompany.filter((x) => x.r.status === 'Pending' && x.r.level === 2).length },
          { label: 'Approved', value: inCompany.filter((x) => x.r.status === 'Approved').length, tone: 'ok' },
          { label: 'Rejected', value: inCompany.filter((x) => x.r.status === 'Rejected').length, tone: 'danger' },
        ]}
      />
      <Tabs
        className="mt-6"
        actionId="approvals.tab"
        value={tab}
        onChange={(k) => set({ tab: k })}
        tabs={[
          { key: 'awaiting', label: `Awaiting my approval (${awaiting.length})`, icon: <Inbox size={14} /> },
          { key: 'mine', label: `My submissions (${mine.length})`, icon: <Send size={14} /> },
          { key: 'all', label: `All requests (${inCompany.length})`, icon: <CheckCircle2 size={14} /> },
        ]}
      />

      <div className="mt-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput data-action="approvals.search" placeholder="Search requests..." value={p('q')} onChange={(e) => set({ q: e.target.value })} className="w-60" />
          <Select value={co} onChange={(e) => set({ co: e.target.value === companyId ? '' : e.target.value })} className="w-44">
            {companies.length > 1 && <option value="all">All companies</option>}
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <FilterSelect data-action="approvals.filterDepartment" label="All departments" options={opt.department} value={p('dept')} onChange={(v) => set({ dept: v, proc: '' })} />
          <FilterSelect data-action="approvals.filterEntity" label="All legal entities" options={opt.entity} value={p('entity')} onChange={(v) => set({ entity: v })} />
          <FilterSelect data-action="approvals.filterProcess" label="All business processes" options={opt.process} value={p('proc')} onChange={(v) => set({ proc: v })} />
          <Button variant="outline" data-action="approvals.toggleMoreFilters" onClick={() => setMore(!more)} className={clsx(moreActive > 0 && 'border-primary! text-primary!')}>
            <SlidersHorizontal size={13} /> More filters{moreActive ? ` (${moreActive})` : ''}
          </Button>
        </div>
        {more && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-hair bg-soft/40 p-2">
            <FilterSelect data-action="approvals.filterArea" label="All areas" options={opt.module} value={p('module')} onChange={(v) => set({ module: v, task: '' })} />
            <FilterSelect data-action="approvals.filterTask" label="All approval tasks" options={opt.task} value={p('task')} onChange={(v) => set({ task: v })} className="max-w-[260px]" />
            <FilterSelect data-action="approvals.filterRequester" label="Anyone" options={opt.by} value={p('by')} onChange={(v) => set({ by: v })} />
            {tab !== 'awaiting' && <FilterSelect data-action="approvals.filterWaitingOn" label="Waiting on anyone" options={opt.wait} value={p('wait')} onChange={(v) => set({ wait: v })} />}
            {tab !== 'awaiting' && <FilterSelect data-action="approvals.filterStatus" label="Any status" options={['Pending', 'Approved', 'Rejected', 'Withdrawn']} value={p('status')} onChange={(v) => set({ status: v })} />}
            <FilterSelect data-action="approvals.filterWhen" label="Any time" options={Object.keys(WHEN)} value={p('when')} onChange={(v) => set({ when: v })} />
          </div>
        )}
        <div className="flex min-h-9 flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">
            {filtered.length} of {base.length} request{base.length === 1 ? '' : 's'}
          </span>
          {active.map((k) => (
            <span key={k} className="inline-flex items-center gap-1 rounded-full border border-hair bg-card py-0.5 pr-1 pl-2 text-[11px] text-head">
              <span className="text-muted">{FILTER_LABELS[k]}:</span> {p(k)}
              <button aria-label={`Clear ${FILTER_LABELS[k]}`} data-action="approvals.clearFilter" onClick={() => set({ [k]: '' })} className="rounded-full p-0.5 text-muted hover:bg-soft hover:text-head">
                <X size={11} />
              </button>
            </span>
          ))}
          {(active.length > 0 || p('q')) && (
            <button data-action="approvals.clearFilters" onClick={clear} className="text-[11px] text-primary hover:underline">
              Clear all
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs whitespace-nowrap text-muted">Group by</span>
            <Select value={group} onChange={(e) => set({ group: e.target.value })} className="w-36">
              {Object.entries(GROUPS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <div className="mt-2">
        <RequestList
          key={`${tab}-${group}`}
          rows={filtered}
          group={group}
          showCompany={showCompany}
          empty={
            active.length || p('q')
              ? 'No requests match these filters.'
              : tab === 'awaiting'
                ? 'Nothing is waiting for your approval.'
                : tab === 'mine'
                  ? 'You have not submitted anything for review.'
                  : 'No approval requests yet.'
          }
        />
      </div>
    </PageBody>
  );
}

