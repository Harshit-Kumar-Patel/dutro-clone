import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, ExternalLink, ShieldAlert } from 'lucide-react';
import { Button, Pill, Select } from '../components/ui';
import { ROLES, ROLE_LABELS, type Role } from '../auth/permissions';
import { DEMO_USERS, roleForUser } from '../mock/users';
import { relTime } from '../lib/util';
import { actionById } from './actions';
import { defaultRule, describeRule, ruleFor, usePolicy, type ActionKind } from './policy';
import { RuleEditor } from './RuleEditor';
import { useApprovals } from './store';
import { useStudio } from './studio';

function personFor(role: Role): string {
  return DEMO_USERS.find((u) => roleForUser(u) === role)?.name ?? '—';
}

function formatRoles(roles: Role[]): string {
  return roles.length ? roles.map((r) => ROLE_LABELS[r]).join(', ') : 'None';
}

export function Inspector() {
  const view = useStudio((s) => s.view);
  const inspecting = useStudio((s) => s.inspecting);
  const unregisteredDef = useStudio((s) => s.unregisteredDef);
  const paneCollapsed = useStudio((s) => s.paneCollapsed);
  const setPaneCollapsed = useStudio((s) => s.setPaneCollapsed);
  const dirty = useStudio((s) => s.dirty);
  const setDirty = useStudio((s) => s.setDirty);
  const queuedInspecting = useStudio((s) => s.queuedInspecting);
  const queuedUnregisteredDef = useStudio((s) => s.queuedUnregisteredDef);
  const inspect = useStudio((s) => s.inspect);
  const setQueuedInspecting = useStudio((s) => s.setQueuedInspecting);

  const saved = usePolicy((s) => s.saved);
  const discovered = usePolicy((s) => s.discovered);
  const registerDiscovered = usePolicy((s) => s.registerDiscovered);
  const updateDiscoveredKind = usePolicy((s) => s.updateDiscoveredKind);
  const removeDiscovered = usePolicy((s) => s.removeDiscovered);
  const setRule = usePolicy((s) => s.setRule);
  const log = usePolicy((s) => s.log);
  const requests = useApprovals((s) => s.requests);
  const nav = useNavigate();

  const [turnOnSignal, setTurnOnSignal] = useState(0);
  const [saveSignal, setSaveSignal] = useState(0);
  const [discardSignal, setDiscardSignal] = useState(0);

  useEffect(() => {
    setTurnOnSignal(0);
  }, [inspecting]);

  if (view !== 'edit') return null;

  if (paneCollapsed) {
    return (
      <aside
        data-studio-inspector="true"
        className="z-50 flex h-full w-10 shrink-0 flex-col items-center border-l border-hair bg-card py-3"
      >
        <button
          type="button"
          aria-label="Expand approval pane"
          title="Expand approval pane"
          onClick={() => setPaneCollapsed(false)}
          className="grid h-7 w-7 place-items-center rounded-sm text-muted hover:bg-soft hover:text-head"
        >
          <ChevronLeft size={15} />
        </button>
        <button
          type="button"
          onClick={() => setPaneCollapsed(false)}
          className="mt-4 text-[11px] font-semibold tracking-wider text-muted uppercase [writing-mode:vertical-rl] rotate-180 hover:text-head"
        >
          Approval rule
        </button>
      </aside>
    );
  }

  const registeredDef = inspecting ? actionById(inspecting) : undefined;
  const def = registeredDef ?? (unregisteredDef && unregisteredDef.id === inspecting ? unregisteredDef : undefined);
  const isRegistered = Boolean(registeredDef);
  void saved;
  void discovered;

  const rule = def ? ruleFor(def.id) : null;
  const blocked = rule ? ROLES.filter((r) => !rule.whoCanUse.includes(r)) : [];
  const pendingCount = def
    ? requests.filter((r) => r.status === 'Pending' && (r.actionId === def.id || (def.seedTask && r.taskId === def.seedTask))).length
    : 0;
  const recentLog = def ? log.filter((l) => l.actionId === def.id).slice(0, 5) : [];

  return (
    <aside
      data-studio-inspector="true"
      aria-label="Approval rule inspector"
      className="z-50 flex h-full w-[380px] shrink-0 flex-col overflow-hidden border-l border-hair bg-card shadow-lg"
    >
      <div className="flex items-center justify-between gap-2 border-b border-hair px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-head">{def ? def.label : 'Approval rule'}</div>
          {def && (
            <div className="truncate text-[11px] text-muted">
              {def.landscape} › {def.screen}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="Collapse approval pane"
          title="Collapse approval pane"
          onClick={() => setPaneCollapsed(true)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-sm text-muted hover:bg-soft hover:text-head"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {def && dirty && queuedInspecting && queuedInspecting !== def.id && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
          <span className="truncate">Unsaved changes to {def.label}.</span>
          <span className="flex shrink-0 items-center gap-2 font-semibold">
            <button
              type="button"
              onClick={() => setSaveSignal((n) => n + 1)}
              className="text-primary hover:underline"
            >
              Save
            </button>
            <span className="text-muted">·</span>
              <button
              type="button"
              onClick={() => {
                setDiscardSignal((n) => n + 1);
                setDirty(false);
                inspect(queuedInspecting, queuedUnregisteredDef);
              }}
              className="text-danger hover:underline"
            >
              Discard
            </button>
          </span>
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {!def || !rule ? (
          <div className="rounded-md border border-dashed border-hair bg-soft/40 p-5 text-center">
            <p className="text-xs font-medium text-head">Click any button to see its approval rule.</p>
            <p className="mt-2">
              <Link to="/admin/approvals" className="text-xs font-medium text-primary hover:underline">
                Admin › Approval Mechanisms
              </Link>
            </p>
          </div>
        ) : (
          <>
            <section className="space-y-2 rounded-md border border-hair bg-soft/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-head">
                    {isRegistered ? 'Registered action' : 'Not registered'}
                  </span>
                  {registeredDef?.discovered && <Pill tone="amber">Added from pane</Pill>}
                </div>
                {registeredDef?.discovered ? (
                  <Select
                    aria-label="Action kind"
                    value={def.kind}
                    onChange={(e) => updateDiscoveredKind(def.id, e.target.value as ActionKind)}
                    className="h-7 w-24 shrink-0 text-[11px]"
                  >
                    <option value="data">data</option>
                    <option value="agent">agent</option>
                    <option value="export">export</option>
                    <option value="send">send</option>
                    <option value="view">view</option>
                  </Select>
                ) : (
                  <Pill tone="blue">{def.kind}</Pill>
                )}
              </div>
              <p className="text-[11px] text-muted">{def.where}</p>
              {!isRegistered && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => {
                      registerDiscovered(def);
                      inspect(def.id, null);
                    }}
                  >
                    Register this action
                  </Button>
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-head">
                    <span>Approval required</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={false}
                      aria-label="Approval required"
                      onClick={() => {
                        registerDiscovered(def);
                        const base = defaultRule(def.id);
                        setRule(def.id, {
                          ...base,
                          approval: true,
                          submitters: base.submitters.length ? base.submitters : ['consultant'],
                          chain: base.chain.length ? base.chain : ['dpo'],
                        });
                        inspect(def.id, null);
                      }}
                      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-line transition-colors"
                    >
                      <span className="inline-block h-3.5 w-3.5 translate-x-1 rounded-full bg-white transition-transform" />
                    </button>
                  </label>
                </div>
              )}
              {registeredDef?.discovered && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={rule.approval || pendingCount > 0}
                    title={
                      rule.approval || pendingCount > 0
                        ? 'Turn off approval and clear pending requests before removing.'
                        : 'Remove from register'
                    }
                    onClick={() => {
                      removeDiscovered(def.id);
                      inspect(def.id, { ...def, discovered: true });
                    }}
                    className="text-[11px] font-medium text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline"
                  >
                    Remove from register
                  </button>
                </div>
              )}
            </section>

            {def.discovered && (
              <p className="rounded-sm border border-hair bg-soft/50 px-2.5 py-1.5 text-[11px] text-muted">
                For buttons not wired to apply changes automatically, approval lets the requester run it once.
              </p>
            )}

            <section className="space-y-3 rounded-md border border-hair bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Current rule</h3>
                {rule.approval && (
                  <Pill tone="amber">
                    {rule.style === 'any-level-can-finish' ? 'Any level can finish' : 'Every level must approve'}
                  </Pill>
                )}
              </div>

              {!rule.approval ? (
                <div className="space-y-3">
                  <p className="leading-relaxed text-head">
                    {def.discovered ? (
                      'No approval: this runs straight away for everyone allowed to use it.'
                    ) : (
                      <>
                        No approval on this action. It runs straight away for:{' '}
                        <span className="font-medium">{formatRoles(rule.whoCanUse)}</span>. Blocked for:{' '}
                        <span className="font-medium">{formatRoles(blocked)}</span>.
                      </>
                    )}
                  </p>
                  <Button size="sm" onClick={() => setTurnOnSignal((n) => n + 1)}>
                    Add an approval
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="leading-relaxed text-head">{describeRule(rule)}</p>
                  <div className="flex flex-wrap items-center gap-1.5 rounded-sm border border-hair bg-soft/50 p-2">
                    <div className="rounded-sm border border-warn/40 bg-amber-50 px-2 py-1 text-[11px] dark:bg-amber-950/50">
                      <div className="font-semibold text-warn">Submitters</div>
                      <div className="text-[10px] text-muted">{formatRoles(rule.submitters)}</div>
                    </div>
                    {rule.chain.map((r, i) => (
                      <div key={`${r}-${i}`} className="flex items-center gap-1.5">
                        <ArrowRight size={12} className="shrink-0 text-muted" />
                        <div className="rounded-sm border border-primary/30 bg-primary-soft px-2 py-1 text-[11px]">
                          <div className="font-semibold text-head">
                            L{i + 1}: {ROLE_LABELS[r]}
                          </div>
                          <div className="text-[10px] text-muted">{personFor(r)}</div>
                          {rule.style === 'any-level-can-finish' && (
                            <div className="mt-0.5 flex items-center gap-0.5 text-[9.5px] font-medium text-ok">
                              <Check size={9} /> can approve here
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    <ArrowRight size={12} className="shrink-0 text-muted" />
                    <div className="rounded-sm border border-ok/30 bg-ok/10 px-2 py-1 text-[11px] font-semibold text-ok">
                      Applied
                    </div>
                  </div>
                  {blocked.length > 0 && (
                    <div className="rounded-sm bg-soft px-2.5 py-1.5 text-[11px] text-muted">
                      <span className="font-semibold text-head">Blocked:</span> {formatRoles(blocked)}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-md border border-hair bg-card p-3">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Edit</h3>
              <RuleEditor
                actionId={def.id}
                turnOnSignal={turnOnSignal}
                saveSignal={saveSignal}
                discardSignal={discardSignal}
                onDirtyChange={setDirty}
                onSaved={() => {
                  setDirty(false);
                  if (queuedInspecting) {
                    inspect(queuedInspecting, queuedUnregisteredDef);
                  }
                }}
                extraFooter={
                  <Button
                    variant="ghost"
                    onClick={() => nav(`/admin/approvals?action=${encodeURIComponent(def.id)}`)}
                  >
                    <ExternalLink size={12} /> Open in Admin
                  </Button>
                }
              />
            </section>

            <section className="space-y-2 rounded-md border border-hair bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold text-head">
                  {pendingCount} request{pendingCount === 1 ? '' : 's'} pending under this action
                </span>
                {pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-warn">
                    <ShieldAlert size={12} /> {pendingCount} request{pendingCount === 1 ? '' : 's'} still follow the previous rule.
                  </span>
                )}
              </div>
              {recentLog.length > 0 && (
                <div className="border-t border-hair pt-2">
                  <div className="mb-1.5 text-[10.5px] font-semibold tracking-wider text-muted uppercase">Recent rule changes</div>
                  <ul className="space-y-1">
                    {recentLog.map((l) => (
                      <li key={l.id} className="flex items-center justify-between text-[11px] text-muted">
                        <span>
                          <span className="font-medium text-head">{l.by}</span>{' '}
                          {l.after ? (l.after.approval ? 'updated approval rule' : 'turned approval off') : 'reset to default'}
                        </span>
                        <span>{relTime(l.at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
