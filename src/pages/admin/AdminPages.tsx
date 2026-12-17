import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight, Info, Inbox, Plus, Sparkles, Trash2, UserPlus } from 'lucide-react';
import { Avatar, Banner, Button, Card, Count, EmptyRow, EmptyState, FilterSelect, FormModal, Heading, IconButton, Modal, NameCell, PageBody, Pill, SearchInput, Segmented, Table, Tabs } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { requestDetails, useApp, useCurrentUser, useUsers, type ProjectCompany } from '../../store/app';
import { downloadStored, parseFileValue } from '../../lib/files';
import { COMPANIES, PROJECTS, companyById, type Project } from '../../mock/companies';
import { USERS, userById, type User } from '../../mock/users';
import { fmtDate, relTime, uid } from '../../lib/util';
import { useApprovals, useReviewUi } from '../../approvals/store';
import { withApproval } from '../../approvals/run';
import { StatusPill } from '../../approvals/ReviewDrawer';
import { UserAccess, assignmentsOf } from './UserAccess';

/** Self-registered users waiting for the Enterprise Admin (rows open the review panel). */
function SignupRequests() {
  const requests = useApprovals((s) => s.requests);
  const open = useReviewUi((s) => s.open);
  const rows = requests.filter((r) => r.taskId === 'approve-or-reject-a-new-user-sign-up-or-sso-onboarding');
  if (!rows.length) return <EmptyState icon={<UserPlus size={22} />} title="No sign-ups waiting" body="New sign-ups from the Register page appear here until you approve or reject them." />;
  return (
    <Table head={['Name', 'Email', 'Requested', 'Status', '']}>
      {rows.map((r) => (
        <tr key={r.id} className="cursor-pointer hover:bg-soft/50" onClick={() => open(r.id)}>
          <td className="font-medium text-head">{r.submitterName}</td>
          <td>{r.changes.find((c) => c.label === 'Email')?.to}</td>
          <td className="text-muted">{relTime(r.createdAt)}</td>
          <td>
            <StatusPill r={r} />
          </td>
          <td className="text-right">
            {r.status === 'Pending' && (
              <Button size="sm" variant="outline" data-action="admin.panel.signup.approve" onClick={(e) => { e.stopPropagation(); open(r.id); }}>
                Review
              </Button>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

const peopleFor = (companyId: string) => USERS.filter((u) => u.companyIds.includes(companyId)).length;
const ROLES = Array.from(new Set(USERS.map((u) => u.role)));

/* ---------------- Admin Panel ---------------- */
type AdminTab = 'companies' | 'approvals' | 'assignments';
type ApprovalTab = 'signups' | 'sso' | 'laws' | 'access';
type Decision = 'Pending' | 'Approved' | 'Declined';

function CompaniesTab() {
  const nav = useNavigate();
  const setCompany = useApp((s) => s.setCompany);
  const [q, setQ] = useState('');
  const [project, setProject] = useState('');
  const rows = COMPANIES.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) && (!project || PROJECTS.find((p) => p.id === c.projectId)?.name === project));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="admin.panel.companies.search" placeholder="Search companies..." value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <FilterSelect data-action="admin.panel.companies.filterProject" label="Project" options={PROJECTS.map((p) => p.name)} value={project} onChange={setProject} />
        <Count shown={rows.length} total={COMPANIES.length} noun="companies" />
      </div>
      <Banner icon={<Info size={14} />} className="mb-3">
        Clicking a company switches the app to it and opens its Company Profile. Every page in the sidebar then shows that company's data.
      </Banner>
      <Table head={['Company', 'Project', 'People assigned', 'Actions']}>
        {rows.map((c) => {
          const n = peopleFor(c.id);
          return (
            <tr key={c.id}>
              <td>
                <NameCell name={c.name} square />
              </td>
              <td>{PROJECTS.find((p) => p.id === c.projectId)?.name}</td>
              <td>{n ? <span className="font-medium text-primary">{n} people</span> : <span className="text-warn">No one assigned</span>}</td>
              <td>
                <Button
                  size="sm"
                  variant="outline"
                  data-action="admin.panel.companies.switch"
                  onClick={() => {
                    setCompany(c.id);
                    nav(`/c/${c.id}/profile`);
                  }}
                >
                  Switch to company <ArrowRight size={12} />
                </Button>
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}

function DecisionTable({ helper, head, rows, empty }: { helper: string; head: string[]; rows: React.ReactNode[]; empty: string }) {
  return (
    <>
      <p className="mb-3 max-w-xl text-xs text-muted">{helper}</p>
      <Table head={head}>
        {rows}
        {!rows.length && <EmptyRow cols={head.length}>{empty}</EmptyRow>}
      </Table>
    </>
  );
}

function RequestedBy({ name, role, email }: { name: string; role: string; email: string }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar name={name} size={26} />
      <div>
        <div className="font-medium text-head">{name}</div>
        <div className="text-[11px] text-muted">
          {role} · {email}
        </div>
      </div>
    </div>
  );
}

function Actions({ onApprove, onReject, actionId }: { onApprove: () => void; onReject: () => void; actionId?: string }) {
  return (
    <div className="flex gap-1.5">
      <Button size="sm" data-action={actionId} onClick={onApprove}>
        Approve
      </Button>
      <Button size="sm" variant="outline" data-action={actionId} onClick={onReject}>
        Reject
      </Button>
    </div>
  );
}

function ApprovalsTab() {
  const [params, setParams] = useSearchParams();
  const sub = (params.get('sub') as ApprovalTab) || 'laws';
  const [decision, setDecision] = useState<Decision>('Pending');
  const lawUnlocks = useApp((s) => s.lawUnlocks);
  const decideLaw = useApp((s) => s.decideLaw);
  const accessRequests = useApp((s) => s.accessRequests);
  const decideAccess = useApp((s) => s.decideAccess);
  const ssoOrgs = useApp((s) => s.ssoOrgs);
  const [onboarding, setOnboarding] = useState(false);
  const pendingLaws = lawUnlocks.filter((l) => l.status === 'Pending').length;
  const pendingAccess = accessRequests.filter((r) => r.status === 'Pending').length;
  const setSub = (k: ApprovalTab) => setParams({ tab: 'approvals', sub: k });

  const subTabs: [ApprovalTab, string][] = [
    ['signups', 'User sign-ups'],
    ['sso', 'SSO onboarding'],
    ['laws', `Law unlocks (${pendingLaws})`],
    ['access', `Access requests (${pendingAccess})`],
  ];

  return (
    <>
      <div className="mb-4 inline-flex rounded-sm border border-hair bg-card p-0.5">
        {subTabs.map(([k, l]) => (
          <button key={k} data-action="admin.panel.approvals.subTab" onClick={() => setSub(k)} className={clsx('rounded-[3px] px-3 py-1.5 text-xs', sub === k ? 'bg-soft font-semibold text-head' : 'text-muted hover:text-head')}>
            {l}
          </button>
        ))}
      </div>

      {sub === 'signups' && <SignupRequests />}

      {sub === 'sso' && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="text-[13px] font-semibold text-head">Organization SSO onboarding</div>
            <div className="mt-0.5 text-xs text-muted">0 requests need attention</div>
          </Card>
          <Card className="flex items-center justify-between p-5">
            <div>
              <div className="text-[13px] font-semibold text-head">Onboard a new client</div>
              <div className="text-xs text-muted">Register an identity provider so a client's staff can sign in with company SSO.</div>
            </div>
            <Button data-action="admin.panel.sso.onboard" onClick={() => setOnboarding(true)}>Onboard new client</Button>
          </Card>
          <Table head={['Organization', 'Domain', 'Contact', 'Status']}>
            {ssoOrgs.map((o) => (
              <tr key={o.id}>
                <td className="font-medium text-head">{o.org}</td>
                <td>
                  {o.domain} · {o.protocol}
                </td>
                <td>{o.contact}</td>
                <td>
                  <span className="inline-flex items-center gap-2">
                    <Pill tone={o.status === 'Active' ? 'green' : 'grey'}>{o.status}</Pill>
                    <Button size="sm" variant="ghost" data-action="admin.panel.sso.toggle" onClick={() => useApp.setState({ ssoOrgs: ssoOrgs.map((x) => (x.id === o.id ? { ...x, status: x.status === 'Active' ? 'Disabled' : 'Active' } : x)) })}>
                      {o.status === 'Active' ? 'Disable' : 'Enable'}
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </Table>
          <FormModal
            open={onboarding}
            title="Onboard new client"
            description="Staff whose email ends in this domain can then use Continue with company SSO on the sign-in page."
            submitLabel="Onboard client"
            actionId="admin.panel.sso.onboard"
            initial={{ org: '', domain: '', protocol: 'OIDC', issuer: '', clientId: '', contact: '' }}
            fields={[
              { key: 'org', label: 'Organization', required: true },
              { key: 'domain', label: 'Email domain', required: true, placeholder: 'example.com' },
              { key: 'protocol', label: 'Protocol', options: ['OIDC', 'SAML'] },
              { key: 'issuer', label: 'Issuer URL / IdP metadata URL', required: true, placeholder: 'https://login.example.com' },
              { key: 'clientId', label: 'Client ID / Entity ID', required: true },
              { key: 'contact', label: 'IT contact email', required: true, type: 'email' },
            ]}
            validate={(v) => {
              const e: Record<string, string> = {};
              if (v.domain && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v.domain.trim())) e.domain = 'Enter a domain like example.com';
              if (v.domain && ssoOrgs.some((o) => o.domain.toLowerCase() === v.domain!.trim().toLowerCase())) e.domain = 'That domain is already onboarded.';
              if (v.issuer && !/^https:\/\//.test(v.issuer)) e.issuer = 'Use an https:// address.';
              return e;
            }}
            onClose={() => setOnboarding(false)}
            onSubmit={(v) => {
              useApp.setState({ ssoOrgs: [...ssoOrgs, { id: uid('sso'), org: v.org!.trim(), domain: v.domain!.trim().toLowerCase(), protocol: v.protocol!, contact: v.contact!.trim(), status: 'Active' }] });
              setOnboarding(false);
              toast.success('Client onboarded', `${v.org} can now sign in with ${v.protocol} SSO.`);
            }}
          />
        </div>
      )}

      {(sub === 'laws' || sub === 'access') && (
        <div className="mb-4 flex flex-wrap items-start gap-4">
          <Segmented
            actionId="admin.caseLaws.filterDecision"
            value={decision}
            onChange={setDecision}
            options={[
              { key: 'Pending', label: 'Pending' },
              { key: 'Approved', label: 'Approved' },
              { key: 'Declined', label: 'Declined' },
            ]}
          />
        </div>
      )}

      {sub === 'laws' && (
        <DecisionTable
          helper="Approving opens the law in Regulatory Intelligence, view only, for the whole company. It does not add it to their control framework."
          head={['Law', 'Company', 'Requested by', 'Reason', 'Requested', decision === 'Pending' ? 'Actions' : 'Status']}
          empty={`No ${decision.toLowerCase()} law unlocks.`}
          rows={lawUnlocks
            .filter((l) => l.status === decision)
            .map((l) => (
              <tr key={l.id}>
                <td className="max-w-[160px] font-medium text-head">{l.law}</td>
                <td>{l.company}</td>
                <td>
                  <RequestedBy {...l.requestedBy} />
                </td>
                <td>{l.reason ?? <i className="text-muted">No reason given</i>}</td>
                <td className="whitespace-nowrap">{fmtDate(l.requestedAt)}</td>
                <td>
                  {decision === 'Pending' ? (
                    <Actions
                      actionId="admin.panel.law.decide"
                      onApprove={() =>
                        withApproval(
                          { actionId: 'admin.panel.law.decide', kind: 'data', target: `law-decide:${l.id}`, title: `Approve law unlock: ${l.law}`, changes: [{ label: 'Status', from: 'Pending', to: 'Approved' }], action: { kind: 'pass.grant' } },
                          () => {
                            decideLaw(l.id, true);
                            toast.success('Law unlocked', `${l.law} is now visible to ${l.company}.`);
                          },
                          'approve law unlock',
                        )
                      }
                      onReject={() =>
                        withApproval(
                          { actionId: 'admin.panel.law.decide', kind: 'data', target: `law-decide:${l.id}`, title: `Decline law unlock: ${l.law}`, changes: [{ label: 'Status', from: 'Pending', to: 'Declined' }], action: { kind: 'pass.grant' } },
                          () => {
                            decideLaw(l.id, false);
                            toast.info('Request declined', l.law);
                          },
                          'decline law unlock',
                        )
                      }
                    />
                  ) : (
                    <Pill tone={l.status === 'Approved' ? 'green' : 'red'}>{l.status}</Pill>
                  )}
                </td>
              </tr>
            ))}
        />
      )}

      {sub === 'access' && (
        <DecisionTable
          helper="Approving a request raised from a Forbidden message grants that capability to the person across this workspace. Requests raised from Settings are free-form: approving one only notifies the requester. Rejecting keeps the Forbidden message."
          head={['Access requested', 'Landscape › Screen', 'Requested by', 'Reason', 'Approver', 'Requested', decision === 'Pending' ? 'Actions' : 'Status']}
          empty={`No ${decision.toLowerCase()} access requests. A DPO can raise one from the "Request access" link in a Forbidden message.`}
          rows={accessRequests
            .filter((r) => r.status === decision)
            .map((r) => {
              const u = userById(r.userId)!;
              const d = requestDetails(r);
              return (
                <tr key={r.id}>
                  <td className="font-medium text-head">
                    {d.action}
                    <div className="font-mono text-[10px] text-muted">{r.capability ?? 'custom request'}</div>
                  </td>
                  <td className="text-xs">
                    <div className="text-head">{d.landscape}</div>
                    <div className="text-muted">{d.screen}</div>
                  </td>
                  <td>
                    <RequestedBy name={u.name} role={u.role} email={u.email} />
                  </td>
                  <td>{r.reason || <i className="text-muted">No reason given</i>}</td>
                  <td>{r.approverRole}</td>
                  <td className="whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                  <td>
                    {decision === 'Pending' ? (
                      <Actions
                        actionId="admin.panel.access.decide"
                        onApprove={() =>
                          withApproval(
                            { actionId: 'admin.panel.access.decide', kind: 'data', target: `access-decide:${r.id}`, title: `Approve access: ${d.action}`, changes: [{ label: 'Status', from: 'Pending', to: 'Approved' }], action: { kind: 'pass.grant' } },
                            () => {
                              decideAccess(r.id, true);
                              toast.success('Access granted', r.capability ? `${u.name} can now ${d.action.toLowerCase()}.` : `${u.name} was notified.`);
                            },
                            'approve access request',
                          )
                        }
                        onReject={() =>
                          withApproval(
                            { actionId: 'admin.panel.access.decide', kind: 'data', target: `access-decide:${r.id}`, title: `Decline access: ${d.action}`, changes: [{ label: 'Status', from: 'Pending', to: 'Declined' }], action: { kind: 'pass.grant' } },
                            () => {
                              decideAccess(r.id, false);
                              toast.info('Request declined', `${u.name} was notified.`);
                            },
                            'decline access request',
                          )
                        }
                      />
                    ) : (
                      <Pill tone={r.status === 'Approved' ? 'green' : 'red'}>{r.status}</Pill>
                    )}
                  </td>
                </tr>
              );
            })}
        />
      )}
    </>
  );
}

function AssignmentsTab() {
  const [q, setQ] = useState('');
  const [project, setProject] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [viewing, setViewing] = useState<User | null>(null);
  const users = useUsers();
  const rows = users.filter(
    (u) =>
      `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()) &&
      (!project || u.projectIds.some((p) => PROJECTS.find((x) => x.id === p)?.name === project)) &&
      (!company || u.companyIds.some((c) => companyById(c)?.name === company)) &&
      (!role || u.role === role),
  );
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="admin.panel.users.search" placeholder="Search people..." value={q} onChange={(e) => setQ(e.target.value)} className="w-56" />
        <FilterSelect data-action="admin.panel.users.filterProject" label="Project" options={PROJECTS.map((p) => p.name)} value={project} onChange={setProject} />
        <FilterSelect data-action="admin.panel.users.filterCompany" label="Company" options={COMPANIES.map((c) => c.name)} value={company} onChange={setCompany} />
        <FilterSelect data-action="admin.panel.users.filterRole" label="Role" options={ROLES} value={role} onChange={setRole} />
        <span className="text-xs text-muted">{rows.length} people</span>
      </div>
      <Table head={['Person', 'Role', 'Assigned projects', 'Assigned companies', 'Actions']}>
        {rows.map((u) => (
          <tr key={u.id}>
            <td>
              <NameCell name={u.name} sub={u.email} />
            </td>
            <td>
              <Pill tone="blue">{u.role}</Pill>
            </td>
            <td>{u.projectIds.length || '—'}</td>
            <td>{u.companyIds.length || '—'}</td>
            <td>
              <Button size="sm" variant="outline" data-action="admin.panel.users.view" onClick={() => setViewing(u)}>
                View assignments
              </Button>
            </td>
          </tr>
        ))}
      </Table>
      <FormModal
        open={!!viewing}
        title={`Assignments · ${viewing?.name ?? ''}`}
        description={viewing ? `Companies: ${viewing.companyIds.map((c) => companyById(c)?.name ?? c).join(', ') || 'none'} · Projects: ${viewing.projectIds.map((p) => PROJECTS.find((x) => x.id === p)?.name ?? p).join(', ') || 'none'}` : ''}
        fields={[
          { key: 'role', label: 'Role', options: ROLES },
          { key: 'companies', label: 'Assigned companies', options: COMPANIES.map((c) => c.name), multi: true },
          { key: 'projects', label: 'Assigned projects', options: PROJECTS.map((p) => p.name), multi: true },
        ]}
        initial={viewing ? { role: viewing.role, companies: viewing.companyIds.map((c) => companyById(c)?.name ?? '').filter(Boolean).join(', '), projects: viewing.projectIds.map((p) => PROJECTS.find((x) => x.id === p)?.name ?? '').filter(Boolean).join(', ') } : undefined}
        submitLabel="Save assignment"
        actionId="admin.panel.users.saveAssignment"
        onClose={() => setViewing(null)}
        onSubmit={(v) => {
          const names = (x?: string) => (x ?? '').split(',').map((n) => n.trim()).filter(Boolean);
          useApp.getState().updateUser({
            ...viewing!,
            role: v.role as User['role'],
            companyIds: COMPANIES.filter((c) => names(v.companies).includes(c.name)).map((c) => c.id),
            projectIds: PROJECTS.filter((p) => names(v.projects).includes(p.name)).map((p) => p.id),
          });
          setViewing(null);
          toast.success('Assignment saved', viewing!.name);
        }}
      />
    </>
  );
}

export function AdminPanelPage() {
  const user = useCurrentUser()!;
  usePage('Admin Panel', `Welcome home, ${user.name}`);
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as AdminTab) || 'companies';
  const pending = useApp((s) => s.lawUnlocks.filter((l) => l.status === 'Pending').length + s.accessRequests.filter((r) => r.status === 'Pending').length);
  return (
    <PageBody wide>
      <Tabs
        actionId="admin.panel.tab"
        value={tab}
        onChange={(k) => setParams({ tab: k })}
        tabs={[
          { key: 'companies', label: 'Companies', count: COMPANIES.length },
          { key: 'approvals', label: 'Approvals', count: pending },
          { key: 'assignments', label: 'Assignments' },
        ]}
      />
      <div className="mt-5">
        {tab === 'companies' && <CompaniesTab />}
        {tab === 'approvals' && <ApprovalsTab />}
        {tab === 'assignments' && <AssignmentsTab />}
      </div>
    </PageBody>
  );
}

/* ---------------- Projects ---------------- */
/** Project detail: status, companies (letterhead, edit, delete) and activity. */
function ProjectDetail({ project, onBack, onChange }: { project: Project; onBack: () => void; onChange: (p: Project) => void }) {
  const user = useCurrentUser()!;
  const navigate = useNavigate();
  const users = useUsers();
  const stored = useApp((s) => s.projectCompanies[project.id]);
  const companies: ProjectCompany[] = stored ?? COMPANIES.filter((c) => c.projectId === project.id).map((c) => ({ id: c.id, name: c.name, people: users.filter((u) => u.companyIds.includes(c.id)).length, updatedAt: project.updatedAt }));
  const setCompanies = (list: ProjectCompany[]) => useApp.setState({ projectCompanies: { ...useApp.getState().projectCompanies, [project.id]: list } });
  const [tab, setTab] = useState<'companies' | 'activity'>('companies');
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [letterFor, setLetterFor] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const log = useApp((s) => s.projectLog[project.id]) ?? [{ at: project.updatedAt, text: `${project.createdBy} performed create on project` }];
  const note = (text: string) => useApp.setState({ projectLog: { ...useApp.getState().projectLog, [project.id]: [{ at: new Date().toISOString(), text: `${user.name} ${text}` }, ...log] } });
  return (
    <PageBody wide>
      <button data-action="admin.projects.back" onClick={onBack} className="mb-4 text-xs font-medium text-primary hover:underline">
        ← Projects
      </button>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-head">{project.name}</h2>
          <p className="text-xs text-muted">
            Project · {companies.length} compan{companies.length === 1 ? 'y' : 'ies'}
          </p>
        </div>
        <Button variant="outline" data-action="admin.projects.project.edit" onClick={() => setEditing(true)}>
          Edit project
        </Button>
        <Button data-action="admin.projects.company.add" onClick={() => setAdding(true)}>
          <Plus size={13} /> Add company
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Status', <Pill key="s" tone={project.status === 'Active' ? 'green' : project.status === 'Disabled' ? 'red' : 'amber'}>{project.status}</Pill>],
          ['Created by', project.createdBy],
          ['Created', fmtDate(project.updatedAt)],
          ['Last updated', fmtDate(log[0]!.at)],
        ].map(([k, v]) => (
          <Card key={k as string} className="p-3">
            <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">{k}</div>
            <div className="mt-1 text-xs text-head">{v}</div>
          </Card>
        ))}
      </div>
      <Tabs
        className="mt-5"
        actionId="admin.projects.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'companies', label: 'Companies', count: companies.length },
          { key: 'activity', label: 'Activity' },
        ]}
      />
      <div className="mt-4">
        {tab === 'companies' ? (
          <Table head={['Company', 'People assigned', 'Last updated', 'Actions']}>
            {companies.map((c) => (
              <tr key={c.id}>
                <td>
                  <NameCell name={c.name} sub={c.letterhead ? `Letterhead: ${c.letterhead.name}` : undefined} square />
                  {c.letterhead && (
                    <button data-action="admin.projects.company.downloadLetterhead" className="ml-10 text-[11px] text-primary hover:underline" onClick={() => void downloadStored(c.letterhead!)}>
                      Download letterhead
                    </button>
                  )}
                </td>
                <td>{c.people ? `${c.people} people` : 'No one assigned'}</td>
                <td>{fmtDate(c.updatedAt)}</td>
                <td>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" data-action="admin.projects.company.uploadLetterhead" onClick={() => setLetterFor(c.id)}>
                      Upload letterhead
                    </Button>
                    <Button size="sm" variant="outline" data-action="admin.projects.company.open" onClick={() => navigate(`/c/${c.id}/profile`)}>
                      Edit
                    </Button>
                    <IconButton aria-label={`Delete ${c.name}`} data-action="admin.projects.company.delete" className="hover:text-danger" onClick={() => setDeleting(c.id)}>
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
            {!companies.length && <EmptyRow cols={4}>No companies in this project yet.</EmptyRow>}
          </Table>
        ) : (
          <div className="space-y-2">
            {log.map((l, i) => (
              <div key={i} className="flex items-center gap-3 rounded-sm border border-hair bg-card px-4 py-2 text-xs">
                <Avatar name={l.text} size={22} />
                <span className="flex-1 text-head">{l.text}</span>
                <span className="text-muted">{new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <FormModal
        open={editing}
        title="Edit project"
        submitLabel="Save changes"
        actionId="admin.projects.project.edit"
        initial={{ name: project.name, status: project.status === 'Archived' ? 'Disabled' : project.status }}
        fields={[
          { key: 'name', label: 'Project name', required: true },
          { key: 'status', label: 'Status', options: ['Active', 'Draft', 'Final Review', 'Disabled'] },
        ]}
        onClose={() => setEditing(false)}
        onSubmit={(v) => {
          onChange({ ...project, name: v.name!.trim(), status: v.status as Project['status'], updatedAt: new Date().toISOString() });
          note(`performed update on project`);
          setEditing(false);
          toast.success('Project updated');
        }}
      />
      <FormModal
        open={adding}
        title="Add company"
        submitLabel="Add company"
        actionId="admin.projects.company.add"
        fields={[{ key: 'name', label: 'Company name', required: true }]}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          setCompanies([...companies, { id: `co-${Date.now()}`, name: v.name!.trim(), people: 0, updatedAt: new Date().toISOString() }]);
          note(`performed create on company`);
          setAdding(false);
          toast.success('Company added', v.name);
        }}
      />
      <FormModal
        open={!!letterFor}
        title="Upload letterhead"
        description="Used on exported reports and minutes for this company."
        submitLabel="Upload"
        actionId="admin.projects.company.uploadLetterhead"
        fields={[{ key: 'file', label: 'Letterhead file', required: true, type: 'file', accept: '.png,.jpg,.jpeg,.docx', hint: 'PNG, JPEG or Word (.docx)' }]}
        onClose={() => setLetterFor(null)}
        onSubmit={(v) => {
          const f = parseFileValue(v.file)!;
          setCompanies(companies.map((c) => (c.id === letterFor ? { ...c, letterhead: f, updatedAt: new Date().toISOString() } : c)));
          note(`performed update on company letterhead`);
          setLetterFor(null);
          toast.success('Letterhead uploaded', f.name);
        }}
      />
      <Modal
        open={!!deleting}
        title="Delete company?"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              className="bg-danger"
              data-action="admin.projects.company.delete"
              onClick={() => {
                const c = companies.find((x) => x.id === deleting)!;
                setCompanies(companies.filter((x) => x.id !== deleting));
                note(`performed delete on company`);
                setDeleting(null);
                toast.success('Company deleted', c.name);
              }}
            >
              Delete company
            </Button>
          </>
        }
      >
        <p className="text-xs text-head">This removes {companies.find((x) => x.id === deleting)?.name} and all of its compliance records from the project. This cannot be undone.</p>
      </Modal>
    </PageBody>
  );
}

export function ProjectsPage() {
  usePage('Projects', 'Manage compliance projects');
  const rows = useApp((s) => s.projects);
  const setRows = (list: Project[]) => useApp.setState({ projects: list });
  const [openId, setOpenId] = useState<string | null>(null);
  const projectCompanies = useApp((s) => s.projectCompanies);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const user = useCurrentUser()!;
  const shown = rows.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  const opened = rows.find((p) => p.id === openId);
  if (opened) return <ProjectDetail key={opened.id} project={opened} onBack={() => setOpenId(null)} onChange={(p) => setRows(rows.map((r) => (r.id === p.id ? p : r)))} />;
  return (
    <PageBody wide>
      <div className="mb-3 flex items-center gap-2">
        <SearchInput placeholder="Search projects..." value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <Count shown={shown.length} total={rows.length} noun="projects" />
        <div className="flex-1" />
        <Button data-action="admin.projects.project.create" onClick={() => setAdding(true)}>
          <Plus size={13} /> Create project
        </Button>
      </div>
      <Table head={['Project', 'Status', 'Assigned companies', 'Created by', 'Last updated', 'Actions']}>
        {shown.map((p) => (
          <tr key={p.id}>
            <td>
              <NameCell name={p.name} square />
            </td>
            <td>
              <Pill tone={p.status === 'Active' ? 'green' : p.status === 'Disabled' ? 'red' : p.status === 'Archived' ? 'grey' : 'amber'}>{p.status}</Pill>
            </td>
            <td>{projectCompanies[p.id]?.length ?? COMPANIES.filter((c) => c.projectId === p.id).length}</td>
            <td>{p.createdBy}</td>
            <td>{fmtDate(p.updatedAt)}</td>
            <td>
              <Button size="sm" variant="outline" data-action="admin.projects.project.open" onClick={() => setOpenId(p.id)}>
                Open project
              </Button>
            </td>
          </tr>
        ))}
      </Table>
      <FormModal
        open={adding}
        title="Create project"
        actionId="admin.projects.project.create"
        fields={[{ key: 'name', label: 'Project name' }]}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          setRows([{ id: `p-${Date.now()}`, name: v.name || 'Untitled project', status: 'Active', createdBy: user.name, updatedAt: new Date().toISOString() }, ...rows]);
          setAdding(false);
          toast.success('Project created');
        }}
      />
    </PageBody>
  );
}

/* ---------------- Users ---------------- */
export function UsersPage() {
  usePage('User Management', 'Manage roles, status, system access');
  const rows = useUsers();
  const setRows = (next: User[]) => {
    next.forEach((u) => {
      const cur = rows.find((r) => r.id === u.id);
      if (cur !== u) useApp.getState().updateUser(u);
    });
    rows.filter((r) => !next.some((n) => n.id === r.id)).forEach((r) => useApp.getState().removeUser(r.id));
  };
  const [tab, setTab] = useState<'All' | 'Active' | 'Pending' | 'Suspended'>('All');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<User | null>(null);
  const byTab = tab === 'All' ? rows : rows.filter((u) => u.status === tab);
  const shown = byTab.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const n = (s: User['status']) => rows.filter((u) => u.status === s).length;
  if (editing)
    return (
      <PageBody wide>
        <UserAccess
          key={editing.id}
          user={editing}
          onBack={() => setEditing(null)}
          onChange={(u) => {
            setRows(rows.map((r) => (r.id === u.id ? u : r)));
            setEditing(u);
          }}
        />
      </PageBody>
    );
  return (
    <PageBody wide>
      <Tabs
        actionId="admin.users.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'All', label: 'All', count: rows.length },
          { key: 'Active', label: 'Active', count: n('Active') },
          { key: 'Pending', label: 'Pending', count: n('Pending') },
          { key: 'Suspended', label: 'Suspended', count: n('Suspended') },
        ]}
      />
      <div className="mt-5 mb-3 flex items-center gap-2">
        <SearchInput data-action="admin.users.search" placeholder="Search by name or email..." value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
        <Count shown={shown.length} total={byTab.length} noun="members" />
      </div>
      <Table head={['Member', 'Status', 'Assignments', 'Actions']}>
        {shown.map((u) => (
          <tr key={u.id}>
            <td>
              <NameCell name={u.name} sub={u.email} />
            </td>
            <td className={u.status === 'Active' ? 'font-medium text-ok' : u.status === 'Pending' ? 'font-medium text-warn' : 'font-medium text-danger'}>{u.status}</td>
            <td>
              {(() => {
                const k = assignmentsOf(u).length;
                return k ? <span className="text-primary">{k} assignment{k > 1 ? 's' : ''}</span> : '—';
              })()}
            </td>
            <td>
              <div className="flex items-center gap-1">
                {u.status === 'Suspended' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    data-action="admin.users.user.reactivate"
                    onClick={() => {
                      setRows(rows.map((r) => (r.id === u.id ? { ...r, status: 'Active' } : r)));
                      toast.success('User reactivated', u.name);
                    }}
                  >
                    Reactivate
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" data-action="admin.users.user.edit" onClick={() => setEditing(u)}>
                    Edit access
                  </Button>
                )}
                <IconButton
                  aria-label="Remove user"
                  data-action="admin.users.user.remove"
                  className="hover:text-danger"
                  disabled={u.id === 'u-dpo' || u.id === 'u-admin'}
                  onClick={() => {
                    setRows(rows.filter((r) => r.id !== u.id));
                    toast.success('Member removed', u.name);
                  }}
                >
                  <Trash2 size={14} />
                </IconButton>
              </div>
            </td>
          </tr>
        ))}
        {!shown.length && <EmptyRow cols={4}>No members.</EmptyRow>}
      </Table>
    </PageBody>
  );
}

export { PromptsPage } from './Prompts';

/* ---------------- Pending case laws ---------------- */
const SRC = {
  eu: { name: 'CELLAR', intro: 'Fetch from CELLAR into the inbox table. Accept copies a case into Case Laws. Nothing reaches the main table until you accept.', note: 'CELLAR rows are uncurated stubs (title, date, CELEX, EUR-Lex/Curia). Legal principle and summary are not the operative text.' },
  uk: { name: 'Find Case Law', intro: 'Fetch from Find Case Law into the UK inbox. Accept copies a case into Case Laws (UK). Nothing reaches the main table until you accept.', note: 'Find Case Law rows are uncurated stubs (title, date, NCN, court, official URL). Legal principle and summary are not the operative text. ICO decisions are not included.' },
  nl: { name: 'Rechtspraak', intro: 'Fetch from Rechtspraak into the NL inbox. Accept copies a case into Case Laws (NL). Nothing reaches the main table until you accept.', note: 'Rechtspraak rows are uncurated stubs (title, date, ECLI, court, official URL). Keyword hit on AVG/GDPR in Atom title or summary, not a curated GDPR list. AP decisions are not included.' },
} as const;

export function CaseLawsPage() {
  usePage('Pending case laws', 'Fetch official hits, then accept into case laws');
  const [court, setCourt] = useState<'eu' | 'uk' | 'nl'>('eu');
  const [fetching, setFetching] = useState(false);
  return (
    <PageBody>
      <Tabs
        actionId="admin.caseLaws.tab"
        value={court}
        onChange={setCourt}
        tabs={[
          { key: 'eu', label: 'EU (CJEU)' },
          { key: 'uk', label: 'UK' },
          { key: 'nl', label: 'NL' },
        ]}
      />
      <p className="mt-4 text-xs text-muted">{SRC[court].intro}</p>
      <Banner tone="grey" className="mt-3">
        {SRC[court].note}
      </Banner>
      <div className="my-4 flex gap-2">
        <Button
          variant="outline"
          className="border-primary! text-primary!"
          data-action="admin.caseLaws.review"
          disabled={fetching}
          onClick={() =>
            withApproval(
              { actionId: 'admin.caseLaws.review', kind: 'data', target: `caselaws:${court}`, title: `Fetch pending case laws (${SRC[court].name})`, changes: [], action: { kind: 'pass.grant' } },
              () => {
                setFetching(true);
                setTimeout(() => {
                  setFetching(false);
                  toast.info('No new judgments', 'Nothing new was published by the source courts in the last 14 days.');
                }, 1800);
              },
              'fetch case laws',
            )
          }
        >
          {fetching ? 'Fetching...' : `Fetch from ${SRC[court].name}`}
        </Button>
        <Button variant="outline" data-action="admin.caseLaws.review" disabled>
          Accept selected
        </Button>
        <Button variant="outline" data-action="admin.caseLaws.review" disabled>
          Discard selected
        </Button>
      </div>
      <Card className="py-12 text-center">
        <Inbox size={24} className="mx-auto mb-2 text-muted" />
        <div className="text-sm font-semibold text-head">Inbox is empty.</div>
        <div className="mt-1 text-xs text-muted">Click Fetch from {SRC[court].name} to look for new judgments (last 14 days).</div>
      </Card>
    </PageBody>
  );
}
