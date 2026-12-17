import { usePersisted } from '../../lib/persisted';
import { useState } from 'react';
import clsx from 'clsx';
import { ArrowLeft, Check, Trash2, X } from 'lucide-react';
import { Banner, Button, IconButton, NameCell, Pill, Select, Table, Tabs } from '../../components/ui';
import { toast } from '../../toast/toast';
import { COMPANIES, PROJECTS, companyById, currentDepartments } from '../../mock/companies';
import { PERMISSIONS } from '../../mock/permissionCatalog';
import type { User, UserRole } from '../../mock/users';

/** Role cards on the live "Add or Change a Role" panel (Entity Owner is not used in this prototype). */
const ROLE_CARDS: { role: UserRole | 'User'; title: string; level: 'Global' | 'Project level' | 'Company level' | 'Department level' | 'No access'; body: string }[] = [
  { role: 'Enterprise Admin', title: 'Global', level: 'Global', body: 'Full access to everything, including user and project administration.' },
  { role: 'Consultant', title: 'Consultant', level: 'Project level', body: 'Runs compliance work for every company in a project: profiles, frameworks, discovery, risks and vendors. No user administration.' },
  { role: 'Customer', title: 'Customer', level: 'Company level', body: 'Read-only access to the companies they are given.' },
  { role: 'Dept Owner', title: 'Dept Owner', level: 'Department level', body: 'Manages compliance for one department: business processes, vendors, risks and policies.' },
  { role: 'Dept POC', title: 'Dept POC', level: 'Department level', body: "Keeps one department's vendors, risks and policies up to date and submits evidence." },
  { role: 'DPO', title: 'DPO', level: 'Company level', body: 'Data Protection Officer for a company. Views compliance work, manages data-flow diagrams and cookie consent, and adds notes and evidence.' },
  { role: 'Program Owner', title: 'Program Owner', level: 'Company level', body: 'Owns the privacy programme for a company. Views compliance work, runs gap analyses and impact assessments, and adds notes and evidence.' },
  { role: 'User', title: 'User', level: 'No access', body: 'Default for new sign-ups. No access until another role is assigned.' },
];

export interface Assignment {
  role: string;
  where: string;
}
interface Grant {
  effect: 'Allow' | 'Deny';
  action: string;
}

const isView = (k: string) => /:view$|:audit:view$/.test(k);
const ROLE_SCOPE: Record<string, (k: string) => boolean> = {
  'Enterprise Admin': () => true,
  'Super Admin': () => true,
  Admin: () => true,
  Consultant: (k) => !/^(user|project|company:assign_roles|company:reassign_own_role)/.test(k),
  Customer: isView,
  'Program Owner': (k) => isView(k) || /^(gap|dpia|workspace|org_gap)/.test(k),
  DPO: (k) => isView(k) || /^(dfd|consent|workspace)/.test(k),
  'Dept Owner': (k) => isView(k) || /^(business_process|vendor|risk|policy|workspace|department:edit)/.test(k),
  'Dept POC': (k) => isView(k) || /^(vendor|risk|policy|workspace)/.test(k),
};

/** Seed assignments from the user record: Enterprise Admin applies globally, other roles per company. */
export function assignmentsOf(u: User): Assignment[] {
  if (/Admin/.test(u.role)) return [{ role: 'Enterprise Admin', where: 'Global' }];
  return u.companyIds.map((id) => ({ role: u.role, where: companyById(id)?.name ?? id }));
}

const area = (k: string) =>
  k
    .split(':')[0]!
    .split('_')
    .map((w) => (w === 'dfd' || w === 'dpia' ? w.toUpperCase() : w[0]!.toUpperCase() + w.slice(1)))
    .join(' ');

export function UserAccess({ user, onBack, onChange }: { user: User; onBack: () => void; onChange: (u: User) => void }) {
  const [tab, setTab] = useState<'assign' | 'effective' | 'grants' | 'test'>('assign');
  const [assignments, setAssignments] = usePersisted<Assignment[]>(`user-assignments:${user.id}`, assignmentsOf(user));
  const [grants, setGrants] = usePersisted<Grant[]>(`user-grants:${user.id}`, []);
  const [pick, setPick] = useState<(typeof ROLE_CARDS)[number] | null>(null);
  const [where, setWhere] = useState('');
  const [effect, setEffect] = useState<Grant['effect']>('Allow');
  const [action, setAction] = useState('');
  const [testWhere, setTestWhere] = useState('');
  const [testAction, setTestAction] = useState('');
  const [result, setResult] = useState<{ ok: boolean; why: string } | null>(null);
  const [narrowed, setNarrowed] = usePersisted<string[]>(`user-narrowed:${user.id}`, []);
  const first = user.name.split(' ')[0];

  const allowedBy = (k: string, place: string) => {
    const g = grants.find((x) => x.action === k);
    if (g) return { ok: g.effect === 'Allow', why: `Custom grant: ${g.effect} ${k}.` };
    const a = assignments.find((x) => (x.where === 'Global' || !place || x.where === place || place.startsWith(x.where)) && (ROLE_SCOPE[x.role] ?? isView)(k));
    return a ? { ok: true, why: `${a.role} at ${a.where} includes ${k}.` } : { ok: false, why: assignments.length ? `None of ${first}'s roles include ${k} at this place.` : `${first} has no assignments.` };
  };
  const effective = PERMISSIONS.filter((p) => allowedBy(p.key, '').ok);
  const groups = [...new Set(effective.map((p) => area(p.key)))];
  const placeOptions = (level: string) =>
    level === 'Project level' ? PROJECTS.map((p) => p.name) : level === 'Department level' ? COMPANIES.flatMap((c) => currentDepartments().map((d) => `${c.name} › ${d.name}`)) : COMPANIES.map((c) => c.name);
  const reset = () => {
    setAssignments([]);
    setGrants([]);
    onChange({ ...user, role: 'Customer', companyIds: [] });
    toast.success('Access reset', `${user.name} is back to the User role with no access.`);
  };
  const suspended = user.status === 'Suspended';

  return (
    <div>
      <button data-action="admin.users.access.back" onClick={onBack} className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
        <ArrowLeft size={13} /> Back to Users
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <NameCell name={user.name} sub={user.email} />
        <Pill tone={suspended ? 'red' : user.status === 'Pending' ? 'amber' : 'green'}>{user.status}</Pill>
        <span className="flex-1" />
        <Button variant="outline" data-action="admin.users.access.reset" onClick={reset}>
          Reset to User
        </Button>
        <Button
          variant="outline"
          data-action="admin.users.access.toggleSuspend"
          className={suspended ? '' : 'text-danger'}
          onClick={() => {
            onChange({ ...user, status: suspended ? 'Active' : 'Suspended' });
            toast.success(suspended ? 'User reactivated' : 'User suspended', user.name);
          }}
        >
          {suspended ? 'Reactivate' : 'Suspend'}
        </Button>
      </div>
      <Tabs
        className="mt-5"
        actionId="admin.users.access.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'assign', label: 'Assignments', count: assignments.length },
          { key: 'effective', label: 'Effective Permissions' },
          { key: 'grants', label: 'Custom Grants' },
          { key: 'test', label: 'Test Access' },
        ]}
      />
      <div className="mt-5">
        {tab === 'assign' && (
          <>
            <h3 className="text-sm font-semibold text-head">Current Assignments</h3>
            <p className="mb-2 text-xs text-muted">The roles {user.name} holds and where each one applies.</p>
            {assignments.length ? (
              <Table head={['Role', 'Where it applies', '']}>
                {assignments.map((a, i) => (
                  <tr key={`${a.role}-${a.where}`}>
                    <td className="font-medium text-head">{a.role}</td>
                    <td>{a.where}</td>
                    <td className="text-right">
                      <IconButton aria-label={`Remove ${a.role} at ${a.where}`} data-action="admin.users.access.removeAssignment" className="hover:text-danger" onClick={() => setAssignments(assignments.filter((_, j) => j !== i))}>
                        <Trash2 size={13} />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Banner tone="grey">No assignments, so {user.name} has no access to any company. Add a role below.</Banner>
            )}
            <h3 className="mt-6 text-sm font-semibold text-head">Add or Change a Role</h3>
            <p className="mb-3 text-xs text-muted">Pick a role, then choose where it applies.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {ROLE_CARDS.map((r) => (
                <button
                  key={r.title}
                  data-action="admin.users.access.selectRole"
                  onClick={() => {
                    setPick(r);
                    setWhere('');
                  }}
                  className={clsx('rounded-sm border p-3 text-left', pick?.title === r.title ? 'border-primary bg-primary-soft/50' : 'border-hair bg-card hover:border-primary/50')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-head">{r.title}</span>
                    <span className="text-[10px] text-muted">{r.level}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">{r.body}</p>
                </button>
              ))}
            </div>
            {pick && (
              <div className="mt-4 rounded-sm border border-hair bg-card p-4">
                <div className="text-xs font-semibold text-head">Where it applies</div>
                {pick.level === 'Global' || pick.level === 'No access' ? (
                  <p className="mt-1 text-xs text-muted">{pick.level === 'Global' ? 'This role applies everywhere, so there is no company, entity or department to pick.' : 'This role gives no access, so there is nothing to pick.'}</p>
                ) : (
                  <Select aria-label="Where it applies" className="mt-2 max-w-md" value={where} onChange={(e) => setWhere(e.target.value)}>
                    <option value="">Select a {pick.level.replace(' level', '').toLowerCase()}…</option>
                    {placeOptions(pick.level).map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </Select>
                )}
                <Button
                  className="mt-3"
                  data-action="admin.users.access.addAssignment"
                  disabled={!(pick.level === 'Global' || pick.level === 'No access' || where)}
                  onClick={() => {
                    const role = pick.role === 'User' ? null : pick.role;
                    const next = role ? [...assignments.filter((a) => a.where !== (where || 'Global')), { role, where: where || 'Global' }] : [];
                    setAssignments(next);
                    onChange({ ...user, role: role ? (role as UserRole) : 'Customer', companyIds: role ? COMPANIES.filter((c) => next.some((a) => a.where.startsWith(c.name))).map((c) => c.id) : [] });
                    toast.success('Role assigned', `${pick.title}${where ? ` at ${where}` : ''}`);
                    setPick(null);
                  }}
                >
                  Assign {pick.role === 'User' ? 'User' : pick.role}
                </Button>
              </div>
            )}
          </>
        )}
        {tab === 'effective' && (
          <>
            <p className="mb-3 text-xs text-muted">Every action this user is allowed, grouped by area, and where it applies. Narrow a permission to keep it in one place only.</p>
            {!effective.length && <Banner tone="grey">{user.name} has no permissions. Add a role on the Assignments tab.</Banner>}
            {groups.map((g) => {
              const list = effective.filter((p) => area(p.key) === g);
              return (
                <div key={g} className="mb-3 rounded-sm border border-hair bg-card">
                  <div className="flex items-center gap-2 border-b border-hair px-4 py-2 text-xs font-semibold text-head">
                    {g} <span className="text-[10px] font-normal text-muted">{list.length}</span>
                  </div>
                  {list.map((p) => (
                    <div key={p.key} className="flex flex-wrap items-center gap-3 border-b border-hair px-4 py-2 text-xs last:border-0">
                      <div className="min-w-0 flex-1">
                        <div className="text-head">{p.label}</div>
                        <div className="font-mono text-[10.5px] text-muted">{p.key}</div>
                      </div>
                      <span className="text-[11px] text-muted">{narrowed.includes(p.key) ? `Only at ${assignments[0]?.where ?? '—'}` : `Applies to ${assignments[0]?.where === 'Global' ? 'everything' : `${assignments[0]?.where ?? '—'} and everything below`}`}</span>
                      <Button size="sm" variant="ghost" data-action="admin.users.access.narrowPermission" onClick={() => setNarrowed(narrowed.includes(p.key) ? narrowed.filter((x) => x !== p.key) : [...narrowed, p.key])}>
                        {narrowed.includes(p.key) ? 'Widen' : 'Narrow…'}
                      </Button>
                    </div>
                  ))}
                </div>
              );
            })}
          </>
        )}
        {tab === 'grants' && (
          <>
            <p className="mb-3 text-xs text-muted">One-off Allow or Deny rules for {user.name}, separate from their roles.</p>
            {grants.length ? (
              <Table head={['Effect', 'Action', '']}>
                {grants.map((g) => (
                  <tr key={g.action}>
                    <td>
                      <Pill tone={g.effect === 'Allow' ? 'green' : 'red'}>{g.effect}</Pill>
                    </td>
                    <td className="font-mono text-[11px] text-head">{g.action}</td>
                    <td className="text-right">
                      <IconButton aria-label={`Remove grant ${g.action}`} data-action="admin.users.access.removeGrant" className="hover:text-danger" onClick={() => setGrants(grants.filter((x) => x.action !== g.action))}>
                        <Trash2 size={13} />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Banner tone="grey">No custom grants. Add one below to allow or deny a single action.</Banner>
            )}
            <div className="mt-4 rounded-sm border border-hair bg-card p-4">
              <div className="text-xs font-semibold text-head">Add a Grant</div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <div>
                  <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Effect</div>
                  <div className="inline-flex rounded-sm border border-hair p-0.5">
                    {(['Allow', 'Deny'] as const).map((e) => (
                      <button key={e} data-action="admin.users.access.grantEffect" onClick={() => setEffect(e)} className={clsx('rounded-sm px-3 py-1 text-xs', effect === e ? 'bg-primary text-white' : 'text-head')}>
                        {e}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="min-w-[320px] flex-1">
                  <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Action</div>
                  <Select aria-label="Action" value={action} onChange={(e) => setAction(e.target.value)}>
                    <option value="">Select an action…</option>
                    {PERMISSIONS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.key} — {p.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  data-action="admin.users.access.addGrant"
                  disabled={!action}
                  onClick={() => {
                    setGrants([...grants.filter((g) => g.action !== action), { effect, action }]);
                    toast.success('Grant added', `${effect} ${action}`);
                    setAction('');
                  }}
                >
                  Add Grant
                </Button>
              </div>
            </div>
          </>
        )}
        {tab === 'test' && (
          <>
            <p className="mb-3 text-xs text-muted">Check whether {user.name} would be allowed an action at a specific place, and why.</p>
            <div className="flex flex-wrap items-end gap-3 rounded-sm border border-hair bg-card p-4">
              <div className="min-w-[220px]">
                <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Where</div>
                <Select aria-label="Where" value={testWhere} onChange={(e) => { setTestWhere(e.target.value); setResult(null); }}>
                  <option value="">N/A (system level)</option>
                  {COMPANIES.map((c) => (
                    <option key={c.id}>{c.name}</option>
                  ))}
                </Select>
                <div className="mt-1 font-mono text-[10.5px] text-muted">{testWhere ? `arn:dutient:company/${COMPANIES.find((c) => c.name === testWhere)?.id}` : 'arn:dutient:system'}</div>
              </div>
              <div className="min-w-[320px] flex-1">
                <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Action</div>
                <Select aria-label="Test action" value={testAction} onChange={(e) => { setTestAction(e.target.value); setResult(null); }}>
                  <option value="">Select an action…</option>
                  {PERMISSIONS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.key} — {p.label}
                    </option>
                  ))}
                </Select>
              </div>
              <Button data-action="admin.users.access.testCheck" disabled={!testAction} onClick={() => setResult(allowedBy(testAction, testWhere))}>
                Check Access
              </Button>
            </div>
            {result && (
              <div className={clsx('mt-3 flex items-start gap-2 rounded-sm border p-3 text-xs', result.ok ? 'border-ok/40 bg-ok/5 text-head' : 'border-danger/40 bg-danger/5 text-head')}>
                {result.ok ? <Check size={14} className="text-ok" /> : <X size={14} className="text-danger" />}
                <div>
                  <div className="font-semibold">{result.ok ? 'Allowed' : 'Denied'}</div>
                  {result.why}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
