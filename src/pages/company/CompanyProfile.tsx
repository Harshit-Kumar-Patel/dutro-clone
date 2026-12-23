import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BarChart3, Building, CheckCircle2, Eye, FileSearch, Globe, LayoutGrid, Loader2, Pencil, Plus, Trash2, TriangleAlert, Users } from 'lucide-react';
import { Avatar, Button, Count, Drawer, EmptyRow, FilterSelect, FormModal, Heading, IconButton, KpiStrip, Modal, PageBody, Pill, SearchInput, Table, Tabs, type FormField } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { useApp, useCompany, type DeptRow } from '../../store/app';
import { withApproval, diff, submitLabel } from '../../approvals/run';
import { modeFor } from '../../approvals/policy';
import { showForbidden } from '../../toast/toast';
import { PendingBadge, PassBadge } from '../../approvals/PendingBadge';
import { useAuth, useCan } from '../../auth/useAuth';
import { Term } from '../../selfserve/Term';

const useAuthRole = () => useAuth((s) => s.role);
import { guard } from '../../auth/guard';
import { BUSINESS_MODELS, DATA_PROTECTION_REGULATIONS, DEPARTMENT_TYPES, EMPLOYEE_COUNTS, INDUSTRIES, JURISDICTION_OPTIONS, SECTORAL_REGULATIONS, SPECIAL_CATEGORY_DATA, STANDARDS, US_STATES, type Department, type LegalEntity } from '../../mock/companies';
import { userById } from '../../mock/users';

type TabKey = 'overview' | 'legal-entities' | 'departments';

const DETAIL_FIELDS = [
  { key: 'parentEntity', label: 'Parent Entity' },
  { key: 'employeeCount', label: 'Employee Count' },
  { key: 'businessModel', label: 'Business Model' },
  { key: 'specialCategoryData', label: 'Special Category Data' },
  { key: 'industry', label: 'Industry' },
  { key: 'jurisdiction', label: 'Operating Jurisdiction' },
  { key: 'website', label: 'Website URL' },
] as const;

/** The live "Edit Company Details" form: multi-value pickers read "Add another…". */
const EDIT_DETAIL_FIELDS: FormField[] = [
  { key: 'parentEntity', label: 'Parent Entity', required: true, placeholder: 'Parent entity name' },
  { key: 'employeeCount', label: 'Employee Count', options: EMPLOYEE_COUNTS },
  { key: 'businessModel', label: 'Business Model', options: BUSINESS_MODELS.filter((b) => !b.startsWith('Other')), multi: true, creatable: true, required: true, placeholder: 'Add another business model…' },
  { key: 'specialCategoryData', label: 'Special Category Data', options: SPECIAL_CATEGORY_DATA, multi: true, creatable: true, placeholder: 'Add another…', guideId: 'company.special' },
  { key: 'industry', label: 'Industry', options: INDUSTRIES, multi: true, creatable: true, required: true, placeholder: 'Add another industry…' },
  { key: 'jurisdiction', label: 'Operating Jurisdiction', options: JURISDICTION_OPTIONS, multi: true, required: true, placeholder: 'Type to filter countries…', guideId: 'company.jurisdiction' },
  { key: 'website', label: 'Website URL', placeholder: 'https://example.com' },
];

/* ---------------- Overview ---------------- */
type ScanState = 'idle' | 'scanning' | 'done';

function WebsiteReport({ open, url, onClose }: { open: boolean; url: string; onClose: () => void }) {
  const checks: [boolean, string][] = [
    [true, 'Privacy notice linked from every page footer'],
    [true, 'Consent banner shown before non-essential cookies'],
    [false, 'Signup form collects phone number without stating the purpose'],
    [false, '2 analytics cookies set before consent on /pricing'],
    [true, 'HTTPS enforced on all pages'],
  ];
  return (
    <Modal open={open} title="Website Report" onClose={onClose} width={560}>
      <p className="text-xs text-muted">
        Mock scan of <span className="font-medium text-head">{url}</span> · just now
      </p>
      <div className="grid grid-cols-4 divide-x divide-hair rounded-sm border border-hair text-center">
        {[
          ['Pages crawled', 42],
          ['Cookies found', 7],
          ['Forms with personal data', 2],
          ['Third-party trackers', 3],
        ].map(([l, v]) => (
          <div key={l} className="px-2 py-3">
            <div className="text-lg font-semibold text-head">{v}</div>
            <div className="text-[10px] text-muted">{l}</div>
          </div>
        ))}
      </div>
      <div className="divide-y divide-hair">
        {checks.map(([ok, text]) => (
          <div key={text} className="flex items-start gap-2 py-2.5 text-xs">
            {ok ? <CheckCircle2 size={15} className="shrink-0 text-ok" /> : <TriangleAlert size={15} className="shrink-0 text-warn" />}
            <span className="text-head">{text}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Overview({ companyId }: { companyId: string }) {
  const role = useAuthRole();
  const company = useCompany(companyId)!;
  const editCompany = useApp((s) => s.editCompany);
  const [editing, setEditing] = useState(false);
  const [scan, setScan] = useState<ScanState>('idle');
  const [report, setReport] = useState(false);

  const startScan = () => {
    setScan('scanning');
    setTimeout(() => setScan('done'), 3000);
  };

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-head">
          Company Details <PendingBadge target={`company:${companyId}`} />
        </h3>
        <Button
          variant="outline"
          data-action="company.profile.details.edit"
          onClick={() => {
            if (modeFor(role, 'company.profile.details.edit') === 'denied') return showForbidden('edit company details');
            guard('company.edit', 'edit company details', () => setEditing(true));
          }}
        >
          <Pencil size={13} /> Edit
        </Button>
      </div>
      <div className="divide-y divide-hair border-t border-hair">
        {DETAIL_FIELDS.map((f) => {
          const termLabel =
            f.key === 'businessModel'
              ? 'Business Model'
              : f.key === 'specialCategoryData'
                ? 'Special Category Data'
                : f.key === 'jurisdiction'
                  ? 'Operating Jurisdiction'
                  : null;
          return (
          <div key={f.key} className="grid grid-cols-[170px_1fr_auto] items-center py-3.5 text-xs">
            <span className="text-muted">{termLabel ? <Term step="details" label={termLabel}>{f.label}</Term> : f.label}</span>
            {f.key === 'website' ? (
              <a data-action="company.profile.website.open" href={company.details.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                {company.details.website}
              </a>
            ) : (
              <span className="text-head">{company.details[f.key] || '—'}</span>
            )}
            {f.key === 'website' &&
              (scan === 'done' ? (
                <Button data-action="company.profile.website.viewReport" variant="outline" size="sm" onClick={() => setReport(true)}>
                  <FileSearch size={13} /> View Website Report
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <PassBadge actionId="company.profile.website.scan" target={`website:${companyId}`} />
                  <Button
                    variant="outline"
                    size="sm"
                    data-action="company.profile.website.scan"
                    onClick={() =>
                      withApproval(
                        {
                          actionId: 'company.profile.website.scan',
                          kind: 'agent',
                          target: `website:${companyId}`,
                          title: `Scan website ${company.details.website}`,
                          changes: [],
                          action: { kind: 'pass.grant' },
                        },
                        startScan,
                        'scan website',
                      )
                    }
                    disabled={scan === 'scanning'}
                  >
                    {scan === 'scanning' ? <Loader2 size={13} className="animate-spin" /> : <Globe size={13} />} {scan === 'scanning' ? 'Scanning...' : 'Scan Website'}
                  </Button>
                </span>
              ))}
          </div>
          );
        })}
      </div>
      <FormModal
        open={editing}
        title="Edit Company Details"
        description="Update your company information"
        submitLabel={submitLabel(role, 'edit-company-details', 'Save Changes')}
        actionId="company.profile.details.edit"
        fields={EDIT_DETAIL_FIELDS}
        initial={Object.fromEntries(Object.entries(company.details).map(([k, v]) => [k, v === '—' ? '' : v])) as Record<string, string>}
        validate={(v) => (v.website && !/^https?:\/\/\S+\.\S+/.test(v.website) ? { website: 'Enter a full web address starting with https://' } : ({} as Record<string, string>))}
        onClose={() => setEditing(false)}
        onSubmit={(v) => {
          setEditing(false);
          const labels = Object.fromEntries(DETAIL_FIELDS.map((f) => [f.key, f.label]));
          withApproval(
            {
              actionId: 'company.profile.details.edit',
              taskId: 'edit-company-details',
              target: `company:${companyId}`,
              title: `Company details of ${company.name}`,
              changes: diff(company.details, v, labels),
              action: { kind: 'company.edit', companyId, patch: v },
            },
            () => {
              editCompany(companyId, v);
              toast.success('Company details saved');
            },
            'edit company details',
          );
        }}
      />
      <WebsiteReport open={report} url={company.details.website} onClose={() => setReport(false)} />
    </div>
  );
}

/* ---------------- Legal entities ---------------- */
const isUS = (v: Record<string, string>) => /United States|\(US\)/.test(v.jurisdictions ?? '');
const ENTITY_FIELDS = (mode: 'add' | 'edit'): FormField[] => [
  { key: 'name', label: 'Entity Name', required: true, placeholder: mode === 'add' ? 'e.g. EdTech India' : 'Entity name' },
  { key: 'type', label: 'Entity Type', options: ['Parent Entity', 'Subsidiary'], required: true, placeholder: 'Select type…', guideId: 'entity.type' },
  { key: 'jurisdictions', label: 'Applicable Jurisdictions', options: JURISDICTION_OPTIONS, multi: true, required: true, placeholder: 'Type to search jurisdiction…', morePlaceholder: 'Add another jurisdiction…' },
  { key: 'usStates', label: 'US States', options: US_STATES, multi: true, placeholder: 'Select states…', morePlaceholder: 'Add another state…', showIf: isUS },
  { key: 'regulations', label: 'Data Protection Regulations', options: DATA_PROTECTION_REGULATIONS, multi: true, creatable: true, placeholder: 'Add applicable jurisdictions for suggestions…', morePlaceholder: 'Type a regulation and press Enter…', guideId: 'entity.regulations' },
  { key: 'sectoral', label: 'Sectoral Data Protection Regulations', options: SECTORAL_REGULATIONS, multi: true, creatable: true, placeholder: 'Add jurisdictions & industry for suggestions…', morePlaceholder: 'Type a regulation and press Enter…' },
  { key: 'standards', label: 'Applicable Standards', options: STANDARDS, multi: true, creatable: true, placeholder: 'Add jurisdictions & special category for suggestions…', morePlaceholder: 'Type a standard and press Enter…' },
  { key: 'owner', label: 'Entity Owner Name', placeholder: "Enter entity owner's name", hint: 'For reference only. Actual users are assigned from Administration › Users.' },
];
const split = (v?: string) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);
const entityToForm = (e: LegalEntity): Record<string, string> => ({ name: e.name, type: e.type, jurisdictions: e.jurisdictions.join(', '), usStates: (e.usStates ?? []).join(', '), regulations: (e.regulations ?? []).join(', '), sectoral: (e.sectoral ?? []).join(', '), standards: (e.standards ?? []).join(', '), owner: e.owner ?? '' });
const entityFromForm = (v: Record<string, string>) => ({ name: v.name!, country: split(v.jurisdictions)[0] ?? '', type: v.type!, jurisdictions: split(v.jurisdictions), usStates: isUS(v) ? split(v.usStates) : [], regulations: split(v.regulations), sectoral: split(v.sectoral), standards: split(v.standards), owner: v.owner ?? '' });
const entityTotal = (e: LegalEntity) => (e.regulations?.length ?? 0) + (e.sectoral?.length ?? 0) + (e.standards?.length ?? 0);

function LegalEntities() {
  const canView = useCan('legalEntity.view');
  const rows = useApp((st) => st.records.legalEntities);
  const setRows = (legalEntities: LegalEntity[]) => useApp.getState().setRecords({ legalEntities });
  const role = useAuthRole();
  const [q, setQ] = useState('');
  const [jur, setJur] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LegalEntity | null>(null);
  const [viewing, setViewing] = useState<LegalEntity | null>(null);
  const [deleting, setDeleting] = useState<LegalEntity | null>(null);
  const depts = useApp((st) => st.records.departments);
  const jurisdictions = Array.from(new Set(rows.flatMap((e) => e.jurisdictions)));
  // Inline denial: without legalEntity.view the list is empty and the body shows a red "Forbidden" row.
  const visible = canView ? rows : [];
  const shown = visible.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()) && (!jur || r.jurisdictions.includes(jur)));

  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="company.profile.legalEntity.search" placeholder="Search entities..." value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <FilterSelect data-action="company.profile.legalEntity.filterJurisdiction" label="Applicable Jurisdictions" options={jurisdictions} value={jur} onChange={setJur} />
        <Count shown={shown.length} total={visible.length} />
        <div className="flex-1" />
        <Button
          variant="outline"
          data-action="company.profile.legalEntity.add"
          onClick={() => {
            if (modeFor(role, 'company.profile.legalEntity.add') === 'denied') return showForbidden('add legal entity');
            guard('legalEntity.add', 'add legal entity', () => setAdding(true));
          }}
        >
          <Plus size={13} /> Add Entity
        </Button>
      </div>
      <Table head={['Entity name', <Term key="jur" step="entities" label="Applicable jurisdictions">Applicable jurisdictions</Term>, 'Total regulations & standards', 'Actions']}>
        {!canView ? (
          <tr data-testid="legal-entities-forbidden">
            <td colSpan={4} className="py-6! text-center text-[13px] font-semibold text-danger">
              Forbidden
            </td>
          </tr>
        ) : (
          <>
            {shown.map((e) => (
              <tr key={e.id}>
                <td className="font-medium text-head">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {e.name} <PendingBadge target={`entity:${e.id}`} />
                  </span>
                </td>
                <td>
                  <span className="inline-flex flex-wrap gap-1">
                    {e.jurisdictions.slice(0, 2).map((j) => (
                      <Pill key={j} tone="blue">
                        {j}
                      </Pill>
                    ))}
                    {e.jurisdictions.length > 2 && <Pill tone="grey">+{e.jurisdictions.length - 2} more</Pill>}
                  </span>
                </td>
                <td>{entityTotal(e)}</td>
                <td>
                  <div className="flex gap-0.5">
                    <IconButton aria-label={`View ${e.name}`} data-action="company.profile.legalEntity.view" onClick={() => setViewing(e)}>
                      <Eye size={14} />
                    </IconButton>
                    <IconButton
                      aria-label={`Edit ${e.name}`}
                      data-action="company.profile.legalEntity.edit"
                      onClick={() => {
                        if (modeFor(role, 'company.profile.legalEntity.edit') === 'denied') return showForbidden('edit legal entity');
                        guard('legalEntity.edit', 'edit legal entity', () => setEditing(e));
                      }}
                    >
                      <Pencil size={14} />
                    </IconButton>
                    <IconButton
                      aria-label={`Delete ${e.name}`}
                      data-action="company.profile.legalEntity.delete"
                      className="hover:text-danger"
                      onClick={() => {
                        if (modeFor(role, 'company.profile.legalEntity.delete') === 'denied') return showForbidden('delete legal entity');
                        guard('legalEntity.delete', 'delete legal entity', () => setDeleting(e));
                      }}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
            {!shown.length && <EmptyRow cols={4}>No legal entities.</EmptyRow>}
          </>
        )}
      </Table>
      <FormModal
        open={adding}
        title="Add Legal Entity"
        description="Fill in the details for the new entity"
        submitLabel="Add Entity"
        actionId="company.profile.legalEntity.add"
        fields={ENTITY_FIELDS('add')}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          if (rows.some((r) => r.name.toLowerCase() === v.name!.trim().toLowerCase())) return toast.error('Entity already exists', `${v.name} is already a legal entity.`);
          const entity: LegalEntity = { id: `le-${Date.now()}`, registration: `REG-${String(rows.length + 1).padStart(4, '0')}`, ...entityFromForm({ ...v, name: v.name!.trim() }) };
          setAdding(false);
          withApproval(
            {
              actionId: 'company.profile.legalEntity.add',
              target: `entity:${entity.id}`,
              title: `Add legal entity ${entity.name}`,
              changes: [{ label: 'Entity', to: entity.name }],
              action: { kind: 'list.add', list: 'legalEntities', item: entity as unknown as { id: string } },
            },
            () => {
              setRows([...useApp.getState().records.legalEntities, entity]);
              toast.success('Legal entity added', v.name);
            },
            'add legal entity',
          );
        }}
      />
      <FormModal
        open={!!editing}
        title={`Edit ${editing?.name ?? ''}`}
        description="Update entity information"
        submitLabel={submitLabel(role, 'edit-a-legal-entity', 'Save Changes')}
        actionId="company.profile.legalEntity.edit"
        initial={editing ? entityToForm(editing) : undefined}
        fields={ENTITY_FIELDS('edit')}
        onClose={() => setEditing(null)}
        onSubmit={(v) => {
          const e = editing!;
          setEditing(null);
          const patch: Partial<LegalEntity> = entityFromForm(v);
          withApproval(
            {
              actionId: 'company.profile.legalEntity.edit',
              taskId: 'edit-a-legal-entity', target: `entity:${e.id}`, title: `Legal entity ${e.name}`,
              changes: diff(entityToForm(e), v, { name: 'Entity name', type: 'Entity type', jurisdictions: 'Applicable jurisdictions', regulations: 'Data protection regulations', sectoral: 'Sectoral regulations', standards: 'Applicable standards', owner: 'Entity owner' }),
              action: { kind: 'list.update', list: 'legalEntities', id: e.id, patch: patch as Record<string, unknown> },
            },
            () => {
              setRows(rows.map((x) => (x.id === e.id ? { ...x, ...patch } : x)));
              toast.success('Legal entity updated');
            },
            'edit legal entity',
          );
        }}
      />
      <Drawer
        open={!!viewing}
        title={viewing?.name ?? ''}
        subtitle={viewing ? `${viewing.type} · ${viewing.registration}` : undefined}
        onClose={() => setViewing(null)}
        footer={
          <Button
            variant="outline"
            data-action="company.profile.legalEntity.edit"
            onClick={() => {
              const v = viewing;
              setViewing(null);
              if (modeFor(role, 'company.profile.legalEntity.edit') === 'denied') return showForbidden('edit legal entity');
              guard('legalEntity.edit', 'edit legal entity', () => setEditing(v));
            }}
          >
            <Pencil size={13} /> Edit this entity
          </Button>
        }
      >
        {viewing && (
          <div className="space-y-5 text-xs">
            {(
              [
                ['Applicable jurisdictions', viewing.jurisdictions],
                ...(viewing.usStates?.length ? ([['US states', viewing.usStates]] as const) : []),
                ['Data protection regulations', viewing.regulations ?? []],
                ['Sectoral data protection regulations', viewing.sectoral ?? []],
                ['Applicable standards', viewing.standards ?? []],
              ] as [string, readonly string[]][]
            ).map(([k, list]) => (
              <div key={k}>
                <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">{k}</div>
                {list.length ? (
                  <div className="flex flex-wrap gap-1">{list.map((x) => <Pill key={x}>{x}</Pill>)}</div>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </div>
            ))}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Entity owner</div>
              {viewing.owner ? (
                <div className="flex items-center gap-2 rounded-sm border border-hair p-2.5">
                  <Avatar name={viewing.owner} size={26} />
                  <span className="font-medium text-head">{viewing.owner}</span>
                </div>
              ) : (
                <span className="text-muted">—</span>
              )}
            </div>
          </div>
        )}
      </Drawer>
      <Modal
        open={!!deleting}
        title={`Delete ${deleting?.name ?? ''}?`}
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button
              className="bg-danger! border-danger!"
              data-action="company.profile.legalEntity.delete"
              onClick={() => {
                const e = deleting!;
                setDeleting(null);
                const nextDepts = depts.map((d) => (d.legalEntities.split(', ').includes(e.name) ? { ...d, legalEntities: d.legalEntities.split(', ').filter((n) => n !== e.name).join(', ') || 'All Legal Entities' } : d));
                withApproval(
                  {
                    actionId: 'company.profile.legalEntity.delete',
                    target: `entity:${e.id}`,
                    title: `Delete legal entity ${e.name}`,
                    changes: [{ label: 'Entity', from: e.name, to: 'Deleted' }],
                    action: {
                      kind: 'batch',
                      actions: [
                        { kind: 'list.remove', list: 'legalEntities', id: e.id },
                        { kind: 'list.set', list: 'departments', items: nextDepts as unknown as ({ id: string } & Record<string, unknown>)[] },
                      ],
                    },
                  },
                  () => {
                    setRows(useApp.getState().records.legalEntities.filter((r) => r.id !== e.id));
                    useApp.getState().setRecords({ departments: nextDepts });
                    toast.success('Legal entity deleted', e.name);
                  },
                  'delete legal entity',
                );
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-xs text-muted">
          This removes the entity and its regulations from the company profile.
          {deleting && depts.some((d) => d.legalEntities.split(', ').includes(deleting.name)) ? ' Departments mapped only to it go back to All Legal Entities.' : ''}
        </p>
      </Modal>
    </div>
  );
}

/* ---------------- Departments ---------------- */
const DEPT_FIELDS = (entities: string[]): FormField[] => [
  { key: 'name', label: 'Department Name', required: true, placeholder: 'e.g. Engineering', section: 'Department details' },
  { key: 'type', label: 'Department Type', options: DEPARTMENT_TYPES, required: false, placeholder: '— select type —', hint: "The department type selected here is used to populate this department's privacy questionnaire in Data Discovery.", guideId: 'department.type' },
  { key: 'structure', label: 'Department Structure', options: ['Centralised', 'Decentralised'], segmented: true, guideId: 'department.structure' },
  { key: 'priority', label: 'Priority', options: ['High', 'Medium', 'Low'], segmented: true, required: true, guideId: 'department.priority' },
  { key: 'legalEntities', label: 'Entity Mapping', options: entities, multi: true, placeholder: 'Select entities', showIf: (v) => v.structure === 'Decentralised' },
  { key: 'owner', label: 'Department Owner', placeholder: "Enter department owner's name", hint: 'This field is intended for stakeholder mapping purposes only. User assignment is managed exclusively through Administration › Users.' },
];

/** A url-safe id for a new department, unique among the existing ones. */
const deptId = (name: string, taken: string[]) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'department';
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
};

function DepartmentDrawer({ dept, onClose, onEdit }: { dept: DeptRow | null; onClose: () => void; onEdit: (d: DeptRow) => void }) {
  const processes = useApp((s) => s.processes);
  const vendors = useApp((s) => s.records.vendors);
  const controls = useApp((s) => s.records.controls);
  if (!dept) return null;
  const procs = processes.filter((b) => b.department === dept.id);
  const rows: [string, React.ReactNode][] = [
    ['Legal entities', dept.legalEntities],
    ['Business processes', procs.length],
    ['Vendors', vendors.filter((v) => v.department === dept.name).length],
    ['Controls tagged', controls.filter((c) => c.departments.includes(dept.id)).length],
  ];
  return (
    <Drawer
      open
      title={dept.name}
      subtitle={dept.type}
      onClose={onClose}
      footer={
        <Button variant="outline" data-action="company.profile.department.openEdit" onClick={() => onEdit(dept)}>
          <Pencil size={13} /> Edit
        </Button>
      }
    >
      <p className="text-xs text-muted">{[dept.owner, dept.priority, dept.structure].join(' · ')}</p>
      <div className="mt-4 mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Department owner</div>
      {dept.owner && dept.owner !== '—' ? (
        <div className="flex items-center gap-2 rounded-sm border border-hair p-2.5 text-xs">
          <Avatar name={dept.owner} size={26} />
          <span className="font-medium text-head">{dept.owner}</span>
        </div>
      ) : (
        <p className="text-xs text-muted">No owner set.</p>
      )}
      <dl className="mt-4 divide-y divide-hair text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[150px_1fr] py-2.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-head">{v}</dd>
          </div>
        ))}
      </dl>
      {procs.length > 0 && (
        <>
          <div className="mt-5 mb-2 text-[10px] font-semibold tracking-wider text-muted uppercase">Business processes</div>
          {procs.map((p) => (
            <div key={p.id} className="flex justify-between border-b border-hair py-2 text-xs last:border-0">
              <span className="text-head">{p.name}</span>
              <Pill tone={p.status === 'Active' ? 'green' : 'grey'}>{p.status}</Pill>
            </div>
          ))}
        </>
      )}
    </Drawer>
  );
}

function Departments() {
  const rows = useApp((s) => s.records.departments);
  const entities = useApp((s) => s.records.legalEntities);
  const processes = useApp((s) => s.processes);
  const role = useAuthRole();
  const setRecords = useApp((s) => s.setRecords);
  const setRows = (departments: DeptRow[]) => setRecords({ departments });
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [priority, setPriority] = useState('');
  const [owner, setOwner] = useState('');
  const [form, setForm] = useState<null | { mode: 'add' } | { mode: 'edit'; dept: DeptRow }>(null);
  const [viewing, setViewing] = useState<DeptRow | null>(null);
  const [deleting, setDeleting] = useState<DeptRow | null>(null);
  const shown = rows
    .filter((d) => d.name.toLowerCase().includes(q.toLowerCase()) && (!type || d.structure === type) && (!priority || d.priority === priority) && (!owner || d.owner === owner))
    .sort((a, b) => a.name.localeCompare(b.name));
  const owners = Array.from(new Set(rows.map((r) => r.owner).filter((o) => o && o !== '—')));
  const blockers = deleting ? processes.filter((p) => p.department === deleting.id) : [];
  const edit = (d: DeptRow) => {
    if (modeFor(role, 'company.profile.department.edit') === 'denied') return showForbidden('edit department');
    guard('department.edit', 'edit department', () => setForm({ mode: 'edit', dept: d }));
  };

  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="company.profile.department.search" placeholder="Search departments..." value={q} onChange={(e) => setQ(e.target.value)} className="w-56" />
        <FilterSelect data-action="company.profile.department.filterOrgType" label="Org Type" options={['Centralised', 'Decentralised']} value={type} onChange={setType} />
        <FilterSelect data-action="company.profile.department.filterPriority" label="Priority" options={['High', 'Medium', 'Low']} value={priority} onChange={setPriority} />
        <FilterSelect data-action="company.profile.department.filterOwner" label="Owner" options={owners} value={owner} onChange={setOwner} />
        <Count shown={shown.length} total={rows.length} />
        <div className="flex-1" />
        <Button
          variant="outline"
          data-action="company.profile.department.add"
          className="border-primary! text-primary!"
          onClick={() => {
            if (modeFor(role, 'company.profile.department.add') === 'denied') return showForbidden('add department');
            guard('department.add', 'add department', () => setForm({ mode: 'add' }));
          }}
        >
          <Plus size={13} /> Add Department
        </Button>
      </div>
      <Table head={['Department', 'Department structure', 'Legal entities', <Term key="owner" step="departments" label="Owner">Owner</Term>, 'Priority', 'Actions']}>
        {shown.map((d) => (
          <tr key={d.id}>
            <td className="font-medium text-head">
              <span className="inline-flex items-center gap-2">
                {d.name} <PendingBadge target={`dept:${d.id}`} />
              </span>
            </td>
            <td>{d.structure}</td>
            <td>
              {d.legalEntities === 'All Legal Entities' ? (
                <span className="text-muted">All Legal Entities</span>
              ) : (
                <span className="inline-flex flex-wrap gap-1">{d.legalEntities.split(', ').map((n) => <Pill key={n}>{n}</Pill>)}</span>
              )}
            </td>
            <td>{d.owner}</td>
            <td>
              <span className="inline-flex items-center gap-1">
                <BarChart3 size={13} className={d.priority === 'High' ? 'text-danger' : d.priority === 'Medium' ? 'text-warn' : 'text-muted'} />
                {d.priority}
              </span>
            </td>
            <td>
              <div className="flex gap-0.5">
                <IconButton aria-label={`View ${d.name}`} data-action="company.profile.department.view" onClick={() => setViewing(d)}>
                  <Eye size={14} />
                </IconButton>
                <IconButton aria-label={`Edit ${d.name}`} data-action="company.profile.department.edit" onClick={() => edit(d)}>
                  <Pencil size={14} />
                </IconButton>
                <IconButton
                  aria-label={`Delete ${d.name}`}
                  data-action="company.profile.department.delete"
                  onClick={() => {
                    if (modeFor(role, 'company.profile.department.delete') === 'denied') return showForbidden('delete department');
                    guard('department.delete', 'delete department', () => setDeleting(d));
                  }}
                  className="hover:text-danger"
                >
                  <Trash2 size={14} />
                </IconButton>
              </div>
            </td>
          </tr>
        ))}
        {!shown.length && <EmptyRow cols={6}>No departments match these filters.</EmptyRow>}
      </Table>
      <FormModal
        open={!!form}
        title={form?.mode === 'edit' ? 'Edit Department' : 'Add Department'}
        description={form?.mode === 'edit' ? 'Update department details' : 'Fill in the details for the new department'}
        submitLabel={form?.mode === 'edit' ? submitLabel(role, 'edit-a-department', 'Save Changes') : 'Add Department'}
        actionId={form?.mode === 'edit' ? 'company.profile.department.edit' : 'company.profile.department.add'}
        fields={DEPT_FIELDS(entities.map((e) => e.name))}
        initial={form?.mode === 'edit' ? { name: form.dept.name, type: form.dept.type, structure: form.dept.structure, legalEntities: form.dept.legalEntities === 'All Legal Entities' ? '' : form.dept.legalEntities, owner: form.dept.owner === '—' ? '' : form.dept.owner, priority: form.dept.priority } : { name: '', type: '', structure: 'Centralised', legalEntities: '', owner: '', priority: 'Medium' }}
        validate={(v) => {
          const clash = rows.find((r) => r.name.toLowerCase() === (v.name ?? '').trim().toLowerCase() && (form?.mode !== 'edit' || r.id !== form.dept.id));
          const e: Record<string, string> = {};
          if (clash) e.name = 'A department with this name already exists.';
          if (v.structure === 'Decentralised' && !v.legalEntities) e.legalEntities = 'Map a decentralised department to at least one entity.';
          return e;
        }}
        onClose={() => setForm(null)}
        onSubmit={(v) => {
          const patch = { name: v.name!.trim(), type: v.type || 'Other', structure: v.structure as Department['structure'], legalEntities: v.structure === 'Decentralised' && v.legalEntities ? v.legalEntities : 'All Legal Entities', owner: v.owner?.trim() || '—', priority: v.priority as Department['priority'] };
          setForm(null);
          if (form?.mode === 'edit') {
            const dept = form.dept;
            withApproval(
              {
                actionId: 'company.profile.department.edit',
                taskId: 'edit-a-department',
                target: `dept:${dept.id}`,
                title: `Department ${dept.name}`,
                changes: diff(dept, patch, { name: 'Name', type: 'Type', structure: 'Structure', legalEntities: 'Legal entities', owner: 'Owner', priority: 'Priority' }),
                action: { kind: 'list.update', list: 'departments', id: dept.id, patch },
              },
              () => {
                setRows(rows.map((r) => (r.id === dept.id ? { ...r, ...patch } : r)));
                toast.success('Department updated');
              },
              'edit department',
            );
          } else {
            const id = deptId(patch.name, rows.map((r) => r.id));
            const newDept = { id, unread: 0, ...patch };
            const newFolder = { id: `ef-${id}`, name: patch.name, owner: patch.owner, updatedAt: new Date().toISOString(), items: 0 };
            withApproval(
              {
                actionId: 'company.profile.department.add',
                target: `dept:${id}`,
                title: `Add department ${patch.name}`,
                changes: [{ label: 'Department', to: patch.name }],
                action: {
                  kind: 'batch',
                  actions: [
                    { kind: 'list.add', list: 'departments', item: newDept as unknown as { id: string } },
                    { kind: 'list.add', list: 'evidenceFolders', item: newFolder as unknown as { id: string } },
                  ],
                },
              },
              () => {
                const st = useApp.getState();
                setRecords({
                  departments: [...st.records.departments, newDept],
                  evidenceFolders: [...st.records.evidenceFolders, newFolder],
                });
                toast.success('Department added', `${patch.name} now appears in Discovery, the Evidence Bank and Workspace.`);
              },
              'add department',
            );
          }
        }}
      />
      <DepartmentDrawer dept={viewing} onClose={() => setViewing(null)} onEdit={(d) => { setViewing(null); edit(d); }} />
      <Modal
        open={!!deleting}
        title={`Delete ${deleting?.name ?? ''}?`}
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button
              className="bg-danger! border-danger!"
              data-action="company.profile.department.delete"
              disabled={blockers.length > 0}
              onClick={() => {
                const d = deleting!;
                setDeleting(null);
                withApproval(
                  {
                    actionId: 'company.profile.department.delete',
                    target: `dept:${d.id}`,
                    title: `Delete department ${d.name}`,
                    changes: [{ label: 'Department', from: d.name, to: 'Deleted' }],
                    action: { kind: 'list.remove', list: 'departments', id: d.id },
                  },
                  () => {
                    const st = useApp.getState();
                    setRecords({
                      departments: st.records.departments.filter((r) => r.id !== d.id),
                      evidenceFolders: st.records.evidenceFolders.filter((f) => f.id !== `ef-${d.id}` || st.records.evidenceItems.some((e) => e.folderId === f.id)),
                      controls: st.records.controls.map((c) => (c.departments.includes(d.id) ? { ...c, departments: c.departments.filter((x) => x !== d.id) } : c)),
                    });
                    toast.success('Department deleted', d.name);
                  },
                  'delete department',
                );
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        {blockers.length ? (
          <p className="text-xs text-danger">
            {deleting?.name} still has {blockers.length} business process{blockers.length === 1 ? '' : 'es'} ({blockers.map((p) => p.name).join(', ')}). Delete or move them first.
          </p>
        ) : (
          <p className="text-xs text-muted">This removes the department and untags it from framework controls. Its evidence files are kept in the Evidence Bank.</p>
        )}
      </Modal>
    </div>
  );
}

/* ---------------- Page ---------------- */
export function CompanyProfilePage() {
  usePage('Company Profile', 'Jurisdictional configuration');
  const { companyId = '' } = useParams();
  const company = useCompany(companyId);
  const canSeeEntities = useCan('legalEntity.view');
  const entities = useApp((s) => s.records.legalEntities);
  const departments = useApp((s) => s.records.departments);
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as TabKey) || 'overview';
  if (!company) return <PageBody>Company not found.</PageBody>;
  const dpos = company.dpoIds.map((id) => userById(id)?.name).filter(Boolean).join(', ') || '—';

  return (
    <PageBody>
      <Heading title={company.name} sub="Company setup, legal structure and departments." />
      <KpiStrip
        items={[
          { label: 'Legal Entities', value: canSeeEntities ? entities.length : 0 },
          { label: 'Departments', value: departments.length },
          { label: 'Operating Jurisdiction', value: split(company.details.jurisdiction).filter((x) => x !== '—').length },
          { label: 'Industry', value: split(company.details.industry).filter((x) => x !== '—').length },
          { label: 'DPOs', value: <span className="text-xs font-medium text-primary">{dpos}</span> },
          { label: 'Program Owner', value: <span className="text-xs font-medium text-head">{company.programOwner}</span> },
        ]}
      />
      <Tabs
        className="mt-6"
        actionId="company.profile.tab"
        value={tab}
        onChange={(k) => setParams({ tab: k })}
        tabs={[
          { key: 'overview', label: 'Overview', icon: <LayoutGrid size={14} /> },
          { key: 'legal-entities', label: 'Legal Entities', icon: <Building size={14} /> },
          { key: 'departments', label: 'Departments', icon: <Users size={14} /> },
        ]}
      />
      {tab === 'overview' && <Overview companyId={companyId} />}
      {tab === 'legal-entities' && <LegalEntities />}
      {tab === 'departments' && <Departments />}
    </PageBody>
  );
}
