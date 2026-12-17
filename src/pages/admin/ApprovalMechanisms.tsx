import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, Download, ShieldAlert } from 'lucide-react';
import { Button, Drawer, PageBody, Pill, SearchInput, Segmented } from '../../components/ui';
import { usePage } from '../../store/ui';
import { ROLE_LABELS, type Role } from '../../auth/permissions';
import { actionById, allActions, type ActionDef } from '../../approvals/actions';
import { ruleFor, usePolicy, type Rule } from '../../approvals/policy';
import { RuleEditor } from '../../approvals/RuleEditor';
import { useApprovals } from '../../approvals/store';
import { exportCsv, exportXlsx } from '../../lib/files';
import { fmtDate, relTime } from '../../lib/util';
import { toast } from '../../toast/toast';

type ApprovalFilter = 'All' | 'Approval on' | 'Approval off';

const formatRoleList = (roles: Role[]) => (roles.length ? roles.map((r) => ROLE_LABELS[r]).join(', ') : '—');
const formatChain = (chain: Role[]) => (chain.length ? chain.map((r) => ROLE_LABELS[r]).join(' → ') : '—');
const styleLabel = (s: Rule['style']) => (s === 'any-level-can-finish' ? 'Any level can finish' : 'Every level must approve');

function chainSummary(r: Rule): string {
  if (!r.approval) return '—';
  const subs = r.submitters.length ? r.submitters.map((x) => ROLE_LABELS[x]).join(', ') : '';
  const chain = r.chain.length ? r.chain.map((x) => ROLE_LABELS[x]).join(' → ') : '';
  if (subs && chain) return `${subs} → ${chain}`;
  return chain || '—';
}

export function ApprovalMechanismsPage() {
  usePage('Approval Mechanisms', 'Configure per-button approval rules');
  const [params, setParams] = useSearchParams();
  const saved = usePolicy((s) => s.saved);
  const discovered = usePolicy((s) => s.discovered);
  const setRule = usePolicy((s) => s.setRule);
  const requests = useApprovals((s) => s.requests);

  const [q, setQ] = useState('');
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('All');
  const [showViewOnly, setShowViewOnly] = useState(false);
  const [selectedScreen, setSelectedScreen] = useState<{ landscape: string; screen: string } | null>(null);
  const [collapsedLandscapes, setCollapsedLandscapes] = useState<Record<string, boolean>>({});
  const [turnOnSignal, setTurnOnSignal] = useState(0);

  const editingId = params.get('action');
  const editingDef = editingId ? actionById(editingId) ?? null : null;

  const openEditor = (id: string, turnOn = false) => {
    const next = new URLSearchParams(params);
    next.set('action', id);
    setParams(next, { replace: true });
    if (turnOn) setTurnOnSignal((n) => n + 1);
  };

  const closeEditor = () => {
    const next = new URLSearchParams(params);
    next.delete('action');
    setParams(next, { replace: true });
  };

  const all = useMemo(() => {
    void discovered;
    return allActions();
  }, [discovered]);

  const visiblePool = useMemo(() => {
    return showViewOnly ? all : all.filter((a) => a.kind !== 'view');
  }, [all, showViewOnly]);

  const treeData = useMemo(() => {
    void saved;
    const map = new Map<string, Map<string, { on: number; total: number }>>();
    for (const a of visiblePool) {
      let sMap = map.get(a.landscape);
      if (!sMap) {
        sMap = new Map();
        map.set(a.landscape, sMap);
      }
      const prev = sMap.get(a.screen) ?? { on: 0, total: 0 };
      const isOn = ruleFor(a.id).approval ? 1 : 0;
      sMap.set(a.screen, { on: prev.on + isOn, total: prev.total + 1 });
    }
    return Array.from(map.entries()).map(([landscape, sMap]) => ({
      landscape,
      screens: Array.from(sMap.entries()).map(([screen, counts]) => ({ screen, ...counts })),
    }));
  }, [visiblePool, saved]);

  const filteredActions = useMemo(() => {
    void saved;
    const needle = q.trim().toLowerCase();
    return visiblePool
      .filter((a) => {
        if (selectedScreen && (a.landscape !== selectedScreen.landscape || a.screen !== selectedScreen.screen)) {
          return false;
        }
        const rule = ruleFor(a.id);
        if (approvalFilter === 'Approval on' && !rule.approval) return false;
        if (approvalFilter === 'Approval off' && rule.approval) return false;
        if (needle && !`${a.label} ${a.where} ${a.screen} ${a.landscape} ${a.id}`.toLowerCase().includes(needle)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [visiblePool, saved, selectedScreen, approvalFilter, q]);

  const groupedByScreen = useMemo(() => {
    const map = new Map<string, { landscape: string; screen: string; items: ActionDef[] }>();
    for (const a of filteredActions) {
      const key = `${a.landscape}::${a.screen}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(a);
      } else {
        map.set(key, { landscape: a.landscape, screen: a.screen, items: [a] });
      }
    }
    // Same order as the tree on the left (landscape, then screen), not the order rows happen to appear in.
    const order = new Map<string, number>();
    treeData.forEach((t) => t.screens.forEach((sc) => order.set(`${t.landscape}::${sc.screen}`, order.size)));
    const pos = (g: { landscape: string; screen: string }) => order.get(`${g.landscape}::${g.screen}`) ?? Number.MAX_SAFE_INTEGER;
    return Array.from(map.values()).sort((x, y) => pos(x) - pos(y));
  }, [filteredActions, treeData]);

  const exportRows = () => {
    const header = [
      'Landscape',
      'Screen',
      'Button',
      'Where',
      'Kind',
      'Approval',
      'Who can use',
      'Submit for review',
      'Chain',
      'Style',
      'Note',
      'Last changed',
      'Changed by',
    ];
    const body = all.map((a) => {
      const r = ruleFor(a.id);
      const s = saved[a.id];
      return [
        a.landscape,
        a.screen,
        a.label,
        a.where,
        a.kind,
        r.approval ? 'On' : 'Off',
        formatRoleList(r.whoCanUse),
        r.approval ? formatRoleList(r.submitters) : '—',
        r.approval ? formatChain(r.chain) : '—',
        r.approval ? styleLabel(r.style) : '—',
        r.note ?? '',
        s ? fmtDate(s.updatedAt) : '—',
        s ? s.updatedBy : '—',
      ];
    });
    return [header, ...body];
  };

  const doExport = (format: 'csv' | 'xlsx') => {
    const name = `Approval mechanisms - ${new Date().toISOString().slice(0, 10)}.${format}`;
    if (format === 'xlsx') exportXlsx(name, exportRows(), 'Approval Mechanisms');
    else exportCsv(name, exportRows());
    toast.success('Export ready', name);
  };

  const handleRowSwitch = (a: ActionDef, nextOn: boolean) => {
    const rule = ruleFor(a.id);
    if (nextOn) {
      if (rule.chain.length === 0 || rule.submitters.length === 0) {
        openEditor(a.id, true);
        return;
      }
      setRule(a.id, { ...rule, approval: true });
      toast.success('Approval turned on', a.label);
    } else {
      setRule(a.id, { ...rule, approval: false });
      toast.success('Approval turned off', a.label);
    }
  };

  const editingPendingCount = editingDef
    ? requests.filter((r) => r.status === 'Pending' && (r.actionId === editingDef.id || (editingDef.seedTask && r.taskId === editingDef.seedTask))).length
    : 0;

  return (
    <PageBody wide>
      {/* Top bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search actions..."
            className="w-56"
            data-action="admin.approvals.search"
          />
          <Segmented<ApprovalFilter>
            actionId="admin.approvals.filterApproval"
            value={approvalFilter}
            onChange={setApprovalFilter}
            options={[
              { key: 'All', label: 'All' },
              { key: 'Approval on', label: 'Approval on' },
              { key: 'Approval off', label: 'Approval off' },
            ]}
          />
          <label className="flex cursor-pointer items-center gap-2 rounded-sm border border-hair bg-card px-2.5 py-1.5 text-xs text-head">
            <button
              type="button"
              role="switch"
              data-action="admin.approvals.toggleViewOnly"
              aria-checked={showViewOnly}
              aria-label="Show view-only controls"
              onClick={() => setShowViewOnly((v) => !v)}
              className={clsx(
                'relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors',
                showViewOnly ? 'bg-primary' : 'bg-line',
              )}
            >
              <span
                className={clsx(
                  'inline-block h-3 w-3 rounded-full bg-white transition-transform',
                  showViewOnly ? 'translate-x-4' : 'translate-x-0.5',
                )}
              />
            </button>
            <span>Show view-only controls</span>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => doExport('csv')} data-action="admin.approvals.exportCsv">
            <Download size={13} /> Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => doExport('xlsx')} data-action="admin.approvals.exportXlsx">
            <Download size={13} /> Export XLSX
          </Button>
        </div>
      </div>

      {/* Two-column layout: 240px tree + compact action rows */}
      <div className="flex items-start gap-4">
        <nav
          aria-label="Landscape and screen filter"
          className="w-[240px] shrink-0 rounded-md border border-hair bg-card p-2 text-xs"
        >
          <button
            type="button"
            data-action="admin.approvals.filterScreen"
            onClick={() => setSelectedScreen(null)}
            className={clsx(
              'flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left font-medium transition-colors',
              !selectedScreen ? 'bg-primary-soft text-primary' : 'text-head hover:bg-soft',
            )}
          >
            <span>All screens</span>
            <span className="text-[11px] text-muted">{visiblePool.length}</span>
          </button>

          <div className="mt-1.5 space-y-1">
            {treeData.map(({ landscape, screens }) => {
              const collapsed = !!collapsedLandscapes[landscape];
              return (
                <div key={landscape}>
                  <button
                    type="button"
                    data-action="admin.approvals.filterScreen"
                    onClick={() =>
                      setCollapsedLandscapes((prev) => ({ ...prev, [landscape]: !prev[landscape] }))
                    }
                    className="flex w-full items-center gap-1 rounded-sm px-1.5 py-1 text-left text-[11px] font-semibold text-muted hover:bg-soft hover:text-head"
                  >
                    {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                    <span className="truncate">{landscape}</span>
                  </button>
                  {!collapsed && (
                    <div className="ml-3 space-y-0.5 border-l border-hair pl-2">
                      {screens.map(({ screen, on, total }) => {
                        const active =
                          selectedScreen?.landscape === landscape && selectedScreen?.screen === screen;
                        return (
                          <button
                            key={screen}
                            type="button"
                            data-action="admin.approvals.filterScreen"
                            onClick={() => setSelectedScreen({ landscape, screen })}
                            className={clsx(
                              'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1 text-left text-[11.5px] transition-colors',
                              active ? 'bg-primary-soft font-medium text-primary' : 'text-head hover:bg-soft',
                            )}
                          >
                            <span className="truncate">{screen}</span>
                            <span className="shrink-0 tabular-nums text-[10.5px] text-muted">
                              {on}/{total}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        <div className="min-w-0 flex-1 rounded-md border border-hair bg-card">
          {filteredActions.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">No actions match the current filters.</div>
          ) : selectedScreen ? (
            <div className="divide-y divide-hair">
              {filteredActions.map((a) => (
                <ActionRow
                  key={a.id}
                  action={a}
                  rule={ruleFor(a.id)}
                  savedEntry={saved[a.id]}
                  onToggle={(on) => handleRowSwitch(a, on)}
                  onOpen={() => openEditor(a.id)}
                />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-hair">
              {groupedByScreen.map((grp) => (
                <div key={`${grp.landscape}::${grp.screen}`}>
                  <div className="border-b border-hair bg-soft/50 px-3 py-1.5 text-[11px] font-semibold text-muted">
                    {grp.landscape} › {grp.screen}
                  </div>
                  <div className="divide-y divide-hair">
                    {grp.items.map((a) => (
                      <ActionRow
                        key={a.id}
                        action={a}
                        rule={ruleFor(a.id)}
                        savedEntry={saved[a.id]}
                        onToggle={(on) => handleRowSwitch(a, on)}
                        onOpen={() => openEditor(a.id)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Drawer
        open={Boolean(editingDef)}
        onClose={closeEditor}
        title={editingDef ? editingDef.label : ''}
        subtitle={editingDef ? editingDef.where : ''}
      >
        {editingDef && (
          <div className="space-y-4">
            {editingPendingCount > 0 && (
              <div className="flex items-center gap-2 rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                <ShieldAlert size={14} className="shrink-0" />
                <span>
                  {editingPendingCount} pending request{editingPendingCount === 1 ? '' : 's'} still follow the previous rule.
                </span>
              </div>
            )}
            <RuleEditor actionId={editingDef.id} turnOnSignal={turnOnSignal} />
          </div>
        )}
      </Drawer>
    </PageBody>
  );
}

function ActionRow({
  action,
  rule,
  savedEntry,
  onToggle,
  onOpen,
}: {
  action: ActionDef;
  rule: Rule;
  savedEntry: { updatedAt: string; updatedBy: string } | undefined;
  onToggle: (on: boolean) => void;
  onOpen: () => void;
}) {
  const kindTone = action.kind === 'view' ? 'grey' : action.kind === 'agent' ? 'amber' : action.kind === 'export' ? 'green' : 'blue';
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="flex h-10 cursor-pointer items-center gap-3 px-3 text-xs transition-colors hover:bg-soft/60"
    >
      <span className="min-w-[140px] flex-1 truncate font-medium text-head" title={action.label}>{action.label}</span>
      <Pill tone={kindTone}>{action.kind}</Pill>
      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
        <button
          type="button"
          role="switch"
          data-action="admin.approvals.toggleRow"
          aria-checked={rule.approval}
          aria-label={`Toggle approval for ${action.label}`}
          onClick={() => onToggle(!rule.approval)}
          className={clsx(
            'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
            rule.approval ? 'bg-primary' : 'bg-line',
          )}
        >
          <span
            className={clsx(
              'inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform',
              rule.approval ? 'translate-x-4.5' : 'translate-x-1',
            )}
          />
        </button>
      </div>
      <span className="min-w-0 shrink basis-44 truncate text-[11px] text-muted" title={chainSummary(rule)}>{chainSummary(rule)}</span>
      <span className="hidden w-36 shrink-0 truncate text-right text-[11px] text-muted xl:inline">
        {savedEntry ? `${savedEntry.updatedBy} · ${relTime(savedEntry.updatedAt)}` : '—'}
      </span>
    </div>
  );
}
