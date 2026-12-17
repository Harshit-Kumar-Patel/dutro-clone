import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { exportWord, exportXlsx } from '../../lib/files';
import { draftPolicy } from '../../lib/policyDraft';
import { ArrowLeft, Download, Plus, Sparkles, TriangleAlert } from 'lucide-react';
import { Avatar, Banner, Button, Card, EmptyState, FormModal, Heading, KpiCards, PageBody, Pill, SearchInput, Select, Table, Tabs, Textarea } from '../../components/ui';
import { useCompany, useCurrentUser } from '../../store/app';
import { fmtDate } from '../../lib/util';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { type Policy } from '../../mock/records';
import { useApp } from '../../store/app';
import { useAuth } from '../../auth/useAuth';
import { approvalMode } from '../../auth/permissions';
import { withApproval } from '../../approvals/run';
import { modeFor } from '../../approvals/policy';
import { showForbidden } from '../../toast/toast';
import { PendingBadge } from '../../approvals/PendingBadge';

const PUBLISH = 'send-a-policy-for-review-approve-and-publish-it';
const ARCHIVE = 'archive-a-policy-or-move-it-back-to-draft';
const bump = (v: string) => {
  const n = parseFloat(v.replace(/[^\d.]/g, '')) || 0;
  return `v${n < 1 ? '1.0' : (Math.floor(n) + 1).toFixed(1)}`;
};

/** Send for review / Publish / Archive / Move to draft, under the policy approval rules. */
function PolicyActions({ p }: { p: Policy }) {
  const role = useAuth((s) => s.role);
  const set = (patch: Partial<Policy>) => useApp.getState().setRecords({ policies: useApp.getState().records.policies.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) });
  const publishMode = approvalMode(role, PUBLISH);
  const archiveMode = approvalMode(role, ARCHIVE);
  const publish = () => {
    const version = bump(p.version);
    withApproval(
      {
        actionId: 'trust.policies.policy.publish',
        taskId: PUBLISH, target: `policy:${p.id}`, title: `Publish ${p.name} ${version}`,
        changes: [{ label: 'Status', from: p.status, to: 'Published' }, { label: 'Version', from: p.version, to: version }],
        action: { kind: 'list.update', list: 'policies', id: p.id, patch: { status: 'Published', version, overdueDays: undefined } },
        revert: { kind: 'list.update', list: 'policies', id: p.id, patch: { status: 'Draft' } },
      },
      () => {
        set({ status: 'Published', version, overdueDays: undefined });
        toast.success('Policy published', `${p.name} ${version}`);
      },
      'publish policy',
      () => set({ status: 'Pending Approval' }),
    );
  };
  const archive = (to: 'Archived' | 'Draft') =>
    withApproval(
      {
        actionId: 'trust.policies.policy.archive',
        taskId: ARCHIVE, target: `policy:${p.id}`, title: `${to === 'Archived' ? 'Archive' : 'Move back to draft'}: ${p.name}`,
        changes: [{ label: 'Status', from: p.status, to }], action: { kind: 'list.update', list: 'policies', id: p.id, patch: { status: to } },
      },
      () => {
        set({ status: to });
        toast.success(to === 'Archived' ? 'Policy archived' : 'Policy moved to draft', p.name);
      },
      to === 'Archived' ? 'archive policy' : 'move policy to draft',
    );
  const sfx = archiveMode === 'submit' ? ' (submit for review)' : '';
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      {(p.status === 'Draft' || p.status === 'In Review' || p.status === 'Pending Approval') && (
        <Button size="sm" data-action="trust.policies.policy.publish" onClick={publish} disabled={p.status === 'Pending Approval' && publishMode === 'submit'}>
          {publishMode === 'submit' ? 'Send for Review' : 'Approve and publish'}
        </Button>
      )}
      {p.status !== 'Archived' && (
        <Button size="sm" variant="outline" data-action="trust.policies.policy.archive" onClick={() => archive('Archived')}>
          Archive{sfx}
        </Button>
      )}
      {(p.status === 'Archived' || p.status === 'Published') && (
        <Button size="sm" variant="outline" data-action="trust.policies.policy.archive" onClick={() => archive('Draft')}>
          Move to draft{sfx}
        </Button>
      )}
      <PendingBadge target={`policy:${p.id}`} />
    </div>
  );
}

const versionsOf = (p: Policy) => p.versions ?? [{ version: p.version, summary: 'Initial draft', author: p.owner ?? 'Harshit Patel', date: '2026-11-24' }];

/** The live policy page: header actions and five tabs. */
function PolicyDetail({ p, onBack }: { p: Policy; onBack: () => void }) {
  const [tab, setTab] = useState('overview');
  const [newVersion, setNewVersion] = useState(false);
  const [tone, setTone] = useState('Plain English (recommended)');
  const [context, setContext] = useState('');
  const [draft, setDraft] = useState(p.content ?? '');
  const user = useCurrentUser();
  const { companyId } = useParams();
  const company = useCompany(companyId)?.name ?? 'The Company';
  const exportDoc = () =>
    exportWord(`${p.name} ${p.version}.doc`, p.name, [
      { table: [['Field', 'Value'], ['Status', p.status], ['Version', p.version], ['Owner', p.owner ?? 'Unassigned'], ['Type', p.type], ['Audience', p.audience], ['Applicable regulations', (p.regulations ?? []).join(', ') || '—'], ['Next review', p.nextReview ?? '—']] },
      { heading: 'Policy text', text: p.content || 'No policy text yet. Use AI Draft to generate a first draft.' },
      { heading: 'Version history', table: [['Version', 'Change summary', 'Author', 'Date'], ...versionsOf(p).map((v) => [v.version, v.summary, v.author, v.date])] },
    ]);
  const set = (patch: Partial<Policy>) => useApp.getState().setRecords({ policies: useApp.getState().records.policies.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) });
  const versions = versionsOf(p);
  const VersionTable = ({ rows }: { rows: typeof versions }) => (
    <Table head={['Ver.', 'Change summary', 'Author', 'Date', '']}>
      {[...rows].reverse().map((v, i) => (
        <tr key={v.version + i}>
          <td className="font-mono text-[11px]">{v.version}</td>
          <td>{v.summary}</td>
          <td>{v.author}</td>
          <td className="text-muted">{fmtDate(v.date)}</td>
          <td>{i === 0 && <Pill tone="blue">Current</Pill>}</td>
        </tr>
      ))}
    </Table>
  );
  return (
    <PageBody>
      <button data-action="trust.policies.back" className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline" onClick={onBack}>
        <ArrowLeft size={13} /> Policy Centre
      </button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-head">{p.name}</h2>
            <Pill tone={STATUS_TONE[p.status]}>{p.status}</Pill>
            <span className="font-mono text-[11px] text-muted">{p.version}</span>
          </div>
          <div className="mt-1 text-xs text-muted">Owner: {p.owner ?? 'Unassigned'}</div>
        </div>
        <div className="flex flex-wrap items-start gap-1.5">
          <Button size="sm" variant="outline" data-action="trust.policies.policy.exportWord" onClick={() => withApproval({ actionId: 'trust.policies.policy.exportWord', kind: 'export', target: `policy-doc:${p.id}`, title: `Export ${p.name} Word`, changes: [], action: { kind: 'pass.grant' } }, exportDoc, 'export policy')}>
            <Download size={13} /> Export
          </Button>
          <Button size="sm" variant="indigo" data-action="trust.policies.ai.openTab" onClick={() => setTab('ai')}>
            <Sparkles size={13} /> Regenerate with AI
          </Button>
          <div className="-mt-3">
            <PolicyActions p={p} />
          </div>
        </div>
      </div>
      <Tabs
        className="mt-5"
        actionId="trust.policies.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'versions', label: 'Version History' },
          { key: 'workflow', label: 'Approval Workflow' },
          { key: 'ai', label: 'AI Draft' },
          { key: 'controls', label: 'Linked Controls' },
        ]}
      />
      {tab === 'overview' && (
        <div className="mt-5 space-y-6 text-xs">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {(
              [
                ['Type', p.audience === 'External' ? 'External-facing' : 'Internal'],
                ['Category', p.type],
                ['Current version', p.version],
                ['Effective date', p.effective ? fmtDate(p.effective) : '—'],
                ['Next review', p.nextReview ? fmtDate(p.nextReview) : '—'],
                ['Approver', p.approver ?? '—'],
                ['Scope', p.scope || '—'],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-[10px] font-medium tracking-wide text-muted uppercase">{k}</dt>
                <dd className="mt-0.5 text-head">{v}</dd>
              </div>
            ))}
            <div>
              <dt className="text-[10px] font-medium tracking-wide text-muted uppercase">Applicable regulations</dt>
              <dd className="mt-1 flex flex-wrap gap-1">{(p.regulations ?? []).length ? p.regulations!.map((r) => <Pill key={r} tone="blue">{r}</Pill>) : '—'}</dd>
            </div>
          </dl>
          <div>
            <div className="mb-2 text-[10px] font-semibold tracking-wider text-muted uppercase">Recent versions</div>
            <VersionTable rows={versions.slice(-3)} />
          </div>
        </div>
      )}
      {tab === 'versions' && (
        <div className="mt-5 space-y-3">
          <div className="flex justify-end">
            <Button size="sm" variant="outline" data-action="trust.policies.version.create" onClick={() => setNewVersion(true)}>
              <Plus size={13} /> New Version
            </Button>
          </div>
          <VersionTable rows={versions} />
        </div>
      )}
      {tab === 'workflow' && <p className="mt-6 text-xs text-muted">Approval workflow visualisation coming soon. Use the status buttons in the header to advance the policy.</p>}
      {tab === 'ai' && (
        <Card className="mt-5 max-w-2xl space-y-4 p-5 text-xs">
          <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-head">
            <Sparkles size={14} className="text-indigo-500" /> Context for AI Generation
          </h4>
          <div>
            <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Applicable regulations</div>
            <div className="flex flex-wrap gap-1">{(p.regulations ?? ['GDPR', 'DPDPA']).map((r) => <Pill key={r} tone="blue">{r}</Pill>)}</div>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Tone</div>
            <div className="flex flex-wrap gap-2">
              {['Plain English (recommended)', 'Formal / Legal', 'Simplified'].map((t) => (
                <label key={t} className="flex items-center gap-1.5">
                  <input type="radio" checked={tone === t} onChange={() => setTone(t)} /> {t}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Additional context (optional)</div>
            <Textarea value={context} onChange={(e) => setContext(e.target.value)} placeholder="Anything the draft should cover, e.g. data shared with group companies" />
          </div>
          <div className="flex gap-2">
            <Button
              variant="indigo"
              data-action="trust.policies.ai.generate"
              onClick={() => {
                setDraft(draftPolicy(p, company, tone, context));
                toast.success('Draft generated', 'Review and edit it below, then save it as a new version.');
              }}
            >
              <Sparkles size={13} /> Generate Draft
            </Button>
            <Button variant="outline" data-action="trust.policies.ai.resetContext" onClick={() => { setTone('Plain English (recommended)'); setContext(''); }}>
              Reset context
            </Button>
          </div>
          {draft && (
            <div>
              <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Draft</div>
              <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-[320px] font-mono text-[11.5px]" />
              <div className="mt-2 flex gap-2">
                <Button
                  data-action="trust.policies.policy.editContent"
                  disabled={draft === p.content}
                  onClick={() => {
                    const n = (parseFloat(p.version.replace(/[^\d.]/g, '')) || 0) + 0.1;
                    const version = `v${n.toFixed(1)}`;
                    const nextVersions = [...versions, { version, summary: 'AI draft saved', author: user?.name ?? '—', date: new Date().toISOString().slice(0, 10) }];
                    withApproval(
                      {
                        actionId: 'trust.policies.policy.editContent',
                        kind: 'data',
                        target: `policy-edit:${p.id}`,
                        title: `Save new version ${version} of ${p.name}`,
                        changes: [{ label: 'Version', from: p.version, to: version }],
                        action: { kind: 'list.update', list: 'policies', id: p.id, patch: { content: draft, version, status: 'Draft', versions: nextVersions } },
                      },
                      () => {
                        set({ content: draft, version, status: 'Draft', versions: nextVersions });
                        toast.success('Draft saved', `${p.name} ${version}`);
                      },
                      'save policy content',
                    );
                  }}
                >
                  Save as new version
                </Button>
                <Button variant="outline" data-action="trust.policies.ai.discardDraft" onClick={() => setDraft(p.content ?? '')}>
                  Discard changes
                </Button>
              </div>
            </div>
          )}
          <Banner tone="amber">
            <TriangleAlert size={13} className="mr-1 inline" />
            AI-generated drafts must be reviewed by a qualified legal professional before publication. Regulations and their interpretation change — always verify against current law.
          </Banner>
        </Card>
      )}
      {tab === 'controls' && <p className="mt-6 text-xs text-muted">Linked controls integration is on the roadmap.</p>}
      <FormModal
        open={newVersion}
        title="New Version"
        description={`Starts a new draft version of ${p.name}.`}
        submitLabel="Create Version"
        actionId="trust.policies.version.create"
        fields={[{ key: 'summary', label: 'Change summary', required: true, placeholder: 'What changed and why' }]}
        onClose={() => setNewVersion(false)}
        onSubmit={(v) => {
          setNewVersion(false);
          const n = (parseFloat(p.version.replace(/[^\d.]/g, '')) || 0) + 0.1;
          const version = `v${n.toFixed(1)}`;
          set({ version, status: 'Draft', versions: [...versions, { version, summary: v.summary!, author: user?.name ?? '—', date: new Date().toISOString().slice(0, 10) }] });
          toast.success('New version created', `${p.name} ${version} is a draft.`);
        }}
      />
    </PageBody>
  );
}

const STATUS_TONE = { Published: 'green', Draft: 'grey', 'In Review': 'blue', 'Pending Approval': 'amber', Archived: 'grey' } as const;

export function PoliciesPage() {
  usePage('Policy Centre', 'Policy management & publishing');
  const role = useAuth((s) => s.role);
  const rows = useApp((s) => s.records.policies);
  const setRows = (policies: Policy[]) => useApp.getState().setRecords({ policies });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = rows.find((p) => p.id === openId);
  const shown = rows.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) && (!status || p.status === status) && (!type || p.audience === type || p.type === type));

  if (opened) return <PolicyDetail p={opened} onBack={() => setOpenId(null)} />;
  return (
    <PageBody>
      <Heading
        title="Policy Centre"
        sub={`${rows.length} ${rows.length === 1 ? 'policy' : 'policies'} · AI-assisted drafting enabled`}
        actions={
          <>
            <Button
              variant="outline"
              data-action="trust.policies.register.exportXlsx"
              onClick={() =>
                withApproval(
                  { actionId: 'trust.policies.register.exportXlsx', kind: 'export', target: 'policy-register:xlsx', title: 'Export Policy Register XLSX', changes: [], action: { kind: 'pass.grant' } },
                  () =>
                    exportXlsx('Policy register.xlsx', [
                      ['Policy', 'Type', 'Audience', 'Status', 'Version', 'Owner', 'Applicable regulations', 'Next review', 'Has text'],
                      ...rows.map((x) => [x.name, x.type, x.audience, x.status, x.version, x.owner ?? '', (x.regulations ?? []).join(', '), x.nextReview ?? '', x.content ? 'Yes' : 'No']),
                    ], 'Policies'),
                  'export policy register',
                )
              }
            >
              <Download size={13} /> Export all
            </Button>
            <Button variant="indigo" data-action="trust.policies.policy.create" onClick={() => { if (modeFor(role, 'trust.policies.policy.create') === 'denied') return showForbidden('create policy'); setAdding(true); }}>
              <Sparkles size={13} /> Generate with AI
            </Button>
            <Button data-action="trust.policies.policy.create" onClick={() => { if (modeFor(role, 'trust.policies.policy.create') === 'denied') return showForbidden('create policy'); setAdding(true); }}>
              <Plus size={13} /> Add Policy
            </Button>
          </>
        }
      />
      <KpiCards
        items={[
          { label: 'Published', value: rows.filter((p) => p.status === 'Published').length, tone: 'ok' },
          { label: 'In Review / Approval', value: rows.filter((p) => p.status === 'In Review' || p.status === 'Pending Approval').length, tone: 'primary' },
          { label: 'Draft', value: rows.filter((p) => p.status === 'Draft').length },
          { label: 'Review overdue', value: rows.filter((p) => p.overdueDays).length, tone: 'warn' },
          { label: 'Expiring this month', value: 0, tone: 'danger' },
        ]}
      />
      <div className="mt-6 mb-4 flex gap-2 items-center">
        <SearchInput data-action="trust.policies.search" placeholder="Search policies..." value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-44">
          <option value="">All Statuses</option>
          {['Draft', 'In Review', 'Pending Approval', 'Published', 'Archived'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="w-36">
          <option value="">All Types</option>
          <option>External</option>
          <option>Internal</option>
          <option>Privacy Notice</option>
        </Select>
      </div>
      {shown.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="flex cursor-pointer items-start justify-between" onClick={() => setOpenId(p.id)}>
                <div>
                  <div className="text-[13px] font-semibold text-head">{p.name}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {p.type} · {p.version}
                  </div>
                </div>
                <Pill tone={STATUS_TONE[p.status]}>{p.status}</Pill>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-muted">
                  {p.owner ? <Avatar name={p.owner} size={22} /> : <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-primary text-[10px] font-bold text-white">?</span>}
                  {p.owner ?? 'Unassigned'}
                </span>
                <span className="text-head">{p.audience}</span>
              </div>
              <PolicyActions p={p} />
              {p.overdueDays && <div className="mt-3 rounded-sm bg-red-50 px-3 py-2 text-[11px] text-danger dark:bg-red-950">Overdue by {p.overdueDays} days</div>}
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No policies match" body="Try a different status or type." />
      )}
      <FormModal
        open={adding}
        title="New Policy"
        submitLabel="Create Policy"
        actionId="trust.policies.policy.create"
        initial={{ name: '', type: '', audience: 'External-facing', owner: '', scope: '', regulations: '', nextReview: '' }}
        fields={[
          { key: 'name', label: 'Name', required: true, placeholder: 'e.g. Privacy Notice' },
          { key: 'type', label: 'Category', required: true, placeholder: 'e.g. Privacy Notice, Information Security' },
          { key: 'audience', label: 'Type', options: ['External-facing', 'Internal'] },
          { key: 'owner', label: 'Owner' },
          { key: 'scope', label: 'Scope (optional)', textarea: true, placeholder: 'Who/what this policy applies to...' },
          { key: 'regulations', label: 'Applicable regulations (comma-separated)', placeholder: 'GDPR, DPDPA, CCPA' },
          { key: 'nextReview', label: 'Next review due (optional)', type: 'date' },
        ]}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          setRows([
            ...rows,
            {
              id: `pol-${Date.now()}`, name: v.name!, type: v.type!, status: 'Draft', version: 'v0.1', audience: v.audience === 'Internal' ? 'Internal' : 'External', owner: v.owner || null,
              scope: v.scope, regulations: (v.regulations ?? '').split(',').map((x) => x.trim()).filter(Boolean), nextReview: v.nextReview || undefined,
            },
          ]);
          setAdding(false);
          toast.success('Policy created as draft');
        }}
      />
    </PageBody>
  );
}
