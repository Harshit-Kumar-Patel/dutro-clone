import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, Circle, Download, Eye, MessageSquare, Sparkles, FileText, Folder, Link2, Link2Off, Pencil, Plus, ShieldAlert, Trash2, Upload } from 'lucide-react';
import {
  Banner, Button, Count, Drawer, EmptyRow, FilterSelect, FormModal, Heading, IconButton, KpiCards, KpiStrip, Menu, Modal, NameCell, PageBody, Pill, type FormField,
  SearchInput, Select, Table, Tabs, StoredImage } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { guard } from '../../auth/guard';
import { useAuth } from '../../auth/useAuth';
import { vendorRiskScore } from '../../lib/vendorRisk';
import { ROLE_LABELS } from '../../auth/permissions';
import { DEMO_USERS } from '../../mock/users';
import { currentDepartments } from '../../mock/companies';
import {
  EVIDENCE_STATUSES, EVIDENCE_TYPES, GAP_LAWS, GAP_TYPES, RISK_CATEGORIES, gapStatusColor, seedActions, severityColor,
  type ActionItem, type EvidenceItem, type Gap, type Risk, type Severity, type Vendor,
} from '../../mock/records';
import { fmtDate, uid } from '../../lib/util';
import { detectEvidenceType, downloadStored, downloadZip, exportPdf, parseFileValue } from '../../lib/files';
import { useApp, useCurrentUser } from '../../store/app';
import { withApproval, diff, submitLabel } from '../../approvals/run';
import { modeFor } from '../../approvals/policy';
import { showForbidden } from '../../toast/toast';
import { PendingBadge } from '../../approvals/PendingBadge';
import { FileActions } from '../../approvals/SubmissionDetails';
import { useActionLabel, usePendingAdds } from '../../approvals/hooks';

const today = () => new Date().toISOString().slice(0, 10);
const deptNames = () => currentDepartments().map((d) => d.name);
const SEVERITIES: Severity[] = ['Critical', 'High', 'Medium', 'Low'];

/* ====================================================================== Vendors */

/** Sections and fields of the live vendor detail page. */
const VENDOR_SECTIONS: { key: string; label: string; heading: string; fields: { key: string; label: string; options?: string[] }[] }[] = [
  {
    key: 'profile', label: 'Vendor Profile', heading: 'Basic Information',
    fields: [
      { key: 'Service Provided', label: 'Service Provided' }, { key: 'Industry', label: 'Industry' }, { key: 'Geography', label: 'Geography' },
      { key: 'Country of Incorporation', label: 'Country of Incorporation' }, { key: 'Employee Count', label: 'Employee Count' },
      { key: 'Vendor Role', label: 'Vendor Role' }, { key: 'Vendor Description', label: 'Vendor Description' },
      { key: 'Has DPO?', label: 'Has DPO?' }, { key: 'DPO Name', label: 'DPO Name' }, { key: 'Email', label: 'Email' }, { key: 'Phone', label: 'Phone' },
    ],
  },
  {
    key: 'processing', label: 'Data Processing Details', heading: 'Processing Details',
    fields: [
      { key: 'Data Subjects', label: 'Data Subjects' }, { key: 'Data Categories', label: 'Data Categories' }, { key: 'Data Elements', label: 'Data Elements' },
      { key: 'Purpose of Processing', label: 'Purpose of Processing' }, { key: 'Volume of Data Subjects', label: 'Volume of Data Subjects', options: ['', '<100', '100-1,000', '1,000-10,000', '10,000-1,00,000', '1,00,000+'] },
      { key: 'Frequency of Data Sharing', label: 'Frequency of Data Sharing', options: ['', 'One-time', 'Continuous', 'Daily', 'Weekly', 'Monthly', 'Yearly', 'Other'] },
      { key: 'Data Sharing Mechanism', label: 'Data Sharing Mechanism', options: ['', 'API', 'SFTP', 'Email', 'Portal upload'] },
    ],
  },
  {
    key: 'certs', label: 'Certifications & Controls', heading: 'Certifications & Controls',
    fields: [
      { key: 'Certifications Obtained', label: 'Certifications Obtained' }, { key: 'Policy Based Controls', label: 'Policy Based Controls' },
      { key: 'Incident Response Plan', label: 'Incident Response Plan', options: ['', 'Yes', 'No'] }, { key: 'Data Breach in last 12 months', label: 'Data Breach in last 12 months', options: ['', 'Yes', 'No'] },
    ],
  },
  {
    key: 'legal', label: 'Legal & Compliance', heading: 'Legal & Compliance',
    fields: [
      { key: 'Data Processing Agreement (DPA)', label: 'Data Processing Agreement (DPA)', options: ['', 'Signed', 'In negotiation', 'Not in place'] },
      { key: 'Legal Safeguards Applied', label: 'Legal Safeguards Applied' },
      { key: 'Data Breach Notification Clause', label: 'Data Breach Notification Clause', options: ['', 'Yes', 'No'] }, { key: 'Indemnity Clause', label: 'Indemnity Clause', options: ['', 'Yes', 'No'] },
    ],
  },
  { key: 'subproc', label: 'Sub-Processor Management', heading: 'Sub-Processor Management', fields: [{ key: 'Uses Sub-processors', label: 'Uses Sub-processors', options: ['', 'Yes', 'No'] }, { key: 'Sub-processor list', label: 'Sub-processor list' }] },
  { key: 'risk', label: 'Risk Assessment', heading: 'Risk Assessment & Status', fields: [{ key: 'Assessment Status', label: 'Assessment Status', options: ['Not Set', 'Approved', 'Conditionally approved', 'Declined'] }, { key: 'Risk notes', label: 'Risk notes' }] },
];

const DPO_KEYS = ['Has DPO?', 'DPO Name', 'Email', 'Phone'];

function RiskScoreCard({ details }: { details: Record<string, string> }) {
  const { total, band, parts } = vendorRiskScore(details);
  const tone = band === 'Low' ? 'border-green-300 bg-green-50 text-green-900 dark:bg-green-950/40 dark:text-green-300' : band === 'Medium' ? 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300' : 'border-red-300 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-300';
  return (
    <div className="grid grid-cols-[220px_1fr] gap-4">
      <div className={clsx('rounded-sm border p-4', tone)}>
        <div className="text-[10px] font-semibold tracking-[0.06em] uppercase">Risk score</div>
        <div className="mt-1 text-2xl font-semibold">{total.toFixed(2)} <span className="text-sm font-normal opacity-70">/ 3.00</span></div>
        <div className="mt-1 text-xs font-medium">{band} risk</div>
        <div className="mt-3 space-y-0.5 text-[10.5px] opacity-80">
          <div>1.0 – 1.5 Low</div>
          <div>1.6 – 2.2 Medium</div>
          <div>2.3 – 3.0 High</div>
        </div>
      </div>
      <div className="rounded-sm border border-hair p-4">
        <div className="mb-2 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">Breakdown</div>
        <div className="space-y-2">
          {parts.map((p) => (
            <div key={p.label} className="grid grid-cols-[90px_1fr_70px] items-center gap-3 text-xs">
              <span className="text-head">{p.label} <span className="text-muted">{Math.round(p.weight * 100)}%</span></span>
              <div className="h-1.5 rounded-full bg-soft"><div className={clsx('h-1.5 rounded-full', p.score <= 1.5 ? 'bg-green-500' : p.score <= 2.2 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${(p.score / 3) * 100}%` }} /></div>
              <span className="text-right text-muted">{p.score.toFixed(2)} / 3</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10.5px] text-muted">Calculated from the processing, transfer, certification and legal answers. Update those tabs to change the score.</p>
      </div>
    </div>
  );
}
const VENDOR_SERVICES = ['Cloud hosting', 'Payment processing', 'Marketing services', 'Analytics', 'Customer support', 'Payroll processing', 'HR & payroll software', 'IT services'];
const VENDOR_INDUSTRIES = ['Technology', 'Fintech', 'Healthcare', 'E-commerce', 'SaaS', 'HRMS', 'Financial Services', 'Other'];
const VENDOR_ROLES = ['Processor', 'Sub-processor', 'Controller', 'Joint Controller'];
/** The live "Edit Vendor Profile" form. */
const PROFILE_FORM: FormField[] = [
  { key: 'Vendor Name', label: 'Vendor name', required: true, section: 'Basic Information' },
  { key: 'Website URL', label: 'Website URL', required: true, placeholder: 'https://' },
  { key: 'Logo', label: 'Logo', type: 'file', accept: '.png,.jpg,.jpeg,.gif,.webp', placeholder: 'Upload logo', hint: 'PNG, JPEG, GIF or WEBP — max 5 MB' },
  { key: 'Service Provided', label: 'Service provided', options: VENDOR_SERVICES, multi: true, required: true, placeholder: 'Add Service' },
  { key: 'Other Service', label: 'Other service (if not listed)' },
  { key: 'Industry', label: 'Industry', options: VENDOR_INDUSTRIES, required: true, placeholder: 'Select industry' },
  { key: 'Other Industry', label: 'Other industry', required: true, showIf: (v) => v.Industry === 'Other' },
  { key: 'Geography', label: 'Geography', required: true, placeholder: 'e.g. India, Delhi' },
  { key: 'Country of Incorporation', label: 'Country of incorporation', required: true },
  { key: 'Employee Count', label: 'Employee count', options: ['1 - 50', '51 - 200', '201 - 1000', '1000+'], required: true, placeholder: 'Select range' },
  { key: 'Vendor Role', label: 'Vendor role', options: VENDOR_ROLES, multi: true, required: true, placeholder: 'Add Role' },
  { key: 'Vendor Description', label: 'Vendor description', textarea: true, required: true },
  { key: 'Notes', label: 'Notes', textarea: true },
  { key: 'Has DPO?', label: 'Does vendor have a DPO?', options: ['Yes', 'No'], required: true, section: 'DPO Information' },
  { key: 'DPO Name', label: 'DPO name', required: true, showIf: (v) => v['Has DPO?'] === 'Yes' },
  { key: 'Email', label: 'Email', required: true, type: 'email', showIf: (v) => v['Has DPO?'] === 'Yes' },
  { key: 'Phone', label: 'Phone (optional)', showIf: (v) => v['Has DPO?'] === 'Yes' },
];

/** The vendor privacy assessment report as a real PDF: every section and its answers. */
export function vendorReport(v: Vendor) {
  const d = v.details ?? {};
  const lines = [`Website: ${v.website || '—'}`, `Department: ${v.department || '—'}`, `Risk level: ${v.risk}`, `Legal documents: ${v.documents.join(', ') || 'None'}`, `Linked evidence: ${(v.evidence ?? []).join(', ') || 'None'}`, `Last updated: ${v.updatedAt}`];
  VENDOR_SECTIONS.forEach((s) => {
    lines.push('', s.heading.toUpperCase());
    s.fields.forEach((f) => lines.push(`${f.label}: ${d[f.key] ?? '—'}`));
  });
  if (v.notes) lines.push('', `Notes: ${v.notes}`);
  exportPdf(`${v.name} - Privacy Assessment.pdf`, `${v.name} — Vendor Privacy Assessment`, lines);
}

/** Download a vendor's legal document (stored bytes when uploaded here). */
const downloadVendorDoc = (v: Vendor, d: string) => void downloadStored(v.files?.[d] ?? { name: `${v.name} ${d}.pdf` }, [`Vendor: ${v.name}`, `Document: ${d}`]);

function VendorDetail({ vendorId, onClose }: { vendorId: string | null; onClose: () => void }) {
  const vendor = useApp((s) => s.records.vendors.find((v) => v.id === vendorId));
  const evidenceItems = useApp((s) => s.records.evidenceItems);
  const me = useCurrentUser();
  const [tab, setTab] = useState('profile');
  const [editing, setEditing] = useState<string | null>(null);
  const [docOpen, setDocOpen] = useState(false);
  const [evOpen, setEvOpen] = useState(false);
  const editTask = 'edit-a-vendor-profile-or-risk-assessment';
  const docTask = 'upload-or-delete-a-vendor-legal-document-dpa-sccs';
  const evTask = 'add-link-or-unlink-vendor-evidence';
  const r = useAuth((s) => s.role);
  if (!vendor) return null;
  const details = vendor.details ?? {};
  const section = VENDOR_SECTIONS.find((s) => s.key === tab)!;
  const sectionValues = (key: string): Record<string, string> => {
    const sec = VENDOR_SECTIONS.find((s) => s.key === key)!;
    const base = Object.fromEntries(sec.fields.map((f) => [f.key, details[f.key] ?? (f.options ? f.options[0]! : '')]));
    if (key === 'profile') return { 'Vendor Name': vendor.name, 'Website URL': vendor.website ?? '', ...base, Notes: vendor.notes ?? '' };
    if (key === 'risk') return { 'Risk Level': vendor.risk, ...base };
    return base;
  };
  const fieldsFor = (key: string) => {
    const sec = VENDOR_SECTIONS.find((s) => s.key === key)!;
    const f = sec.fields.map((x) => ({ key: x.key, label: x.label, options: x.options }));
    if (key === 'profile') return PROFILE_FORM;
    if (key === 'risk') return [{ key: 'Risk Level', label: 'Risk Level', options: ['Not Assessed', 'Low', 'Medium', 'High'] }, ...f];
    return f;
  };
  const filled = VENDOR_SECTIONS.reduce((n, s) => n + s.fields.filter((f) => details[f.key] && details[f.key] !== 'Unknown' && details[f.key] !== 'Not Set').length, 0);
  const total = VENDOR_SECTIONS.reduce((n, s) => n + s.fields.length, 0);
  const sectionIndex = VENDOR_SECTIONS.findIndex((s) => s.key === tab);
  const next = VENDOR_SECTIONS[sectionIndex + 1];
  const shownValues = Object.entries(sectionValues(section.key)).filter(([k]) => !(section.key === 'profile' && (DPO_KEYS.includes(k) || k === 'Logo' || k === 'Other Service' || k === 'Other Industry')));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft size={13} /> Back to vendors
        </Button>
        <Button size="sm" variant="outline" data-action="dept.vendors.vendor.exportReport" onClick={() => vendorReport(vendor)}>
          <Download size={13} /> Download PDF Report
        </Button>
      </div>
      <div className="flex items-center gap-3">
        {parseFileValue(details.Logo) ? <StoredImage file={parseFileValue(details.Logo)!} className="h-9 w-9 rounded-sm border border-hair object-contain" /> : null}
        <NameCell name={vendor.name} />
        <span className="text-[11px] text-muted">
          {vendor.department} · {Math.round((filled / total) * 100)}% completed
        </span>
      </div>
      <Tabs actionId="dept.vendors.drawer.tab" value={tab} onChange={setTab} tabs={VENDOR_SECTIONS.map((s) => ({ key: s.key, label: s.label }))} />
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-2 text-[13px] font-semibold text-head">
          {section.heading} <PendingBadge target={`vendor:${vendor.id}:${section.key}`} />
        </h4>
        <Button size="sm" variant="outline" data-action="dept.vendors.vendor.edit" onClick={() => setEditing(section.key)}>
          <Pencil size={12} /> {section.key === 'risk' ? 'Edit Status' : 'Edit'}
        </Button>
      </div>
      {section.key === 'risk' && <RiskScoreCard details={details} />}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
        {shownValues.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[10px] font-medium tracking-wide text-muted uppercase">{k}</dt>
            <dd className="mt-0.5 text-head">{v || '—'}</dd>
          </div>
        ))}
      </dl>
      {section.key === 'profile' && (
        <>
          <h4 className="text-[13px] font-semibold text-head">DPO Information</h4>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            {DPO_KEYS.map((k) => (
              <div key={k}>
                <dt className="text-[10px] font-medium tracking-wide text-muted uppercase">{k}</dt>
                <dd className="mt-0.5 text-head">{details[k] || '—'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {section.key === 'legal' && (
        <div className="mt-2 rounded-sm border border-hair">
          <div className="flex items-center justify-between border-b border-hair px-3 py-2">
            <span className="text-xs font-semibold text-head">Legal documents (DPA, SCCs)</span>
            <Button size="sm" variant="outline" data-action="dept.vendors.document.manage" onClick={() => setDocOpen(true)}>
              <Upload size={12} /> Upload document
            </Button>
          </div>
          {vendor.documents.map((d) => (
            <div key={d} className="flex items-center justify-between border-b border-hair px-3 py-2 text-xs last:border-0">
              <button data-action="dept.vendors.document.download" className="flex items-center gap-2 text-head hover:text-primary" onClick={() => downloadVendorDoc(vendor, d)} title="Download">
                <FileText size={13} className="text-muted" /> {d}
                {vendor.files?.[d] && <span className="text-muted">· {vendor.files[d]!.name}</span>}
                <PendingBadge target={`vendor-doc:${vendor.id}:${d}`} />
              </button>
              <span className="flex-1" />
              <IconButton aria-label={`Download ${d}`} data-action="dept.vendors.document.download" onClick={() => downloadVendorDoc(vendor, d)}>
                <Download size={13} />
              </IconButton>
              <IconButton
                aria-label={`Delete ${d}${submitLabel(r, docTask, '') ? ' (submit for review)' : ''}`}
                data-action="dept.vendors.document.manage"
                className="hover:text-danger"
                onClick={() =>
                  withApproval(
                    {
                      actionId: 'dept.vendors.document.manage',
                      taskId: docTask, target: `vendor-doc:${vendor.id}:${d}`, title: `Delete ${d} of ${vendor.name}`,
                      changes: [{ label: 'Document', from: d, to: 'Deleted' }],
                      action: { kind: 'list.update', list: 'vendors', id: vendor.id, patch: { documents: vendor.documents.filter((x) => x !== d) } },
                    },
                    () => {
                      useApp.getState().setRecords({ vendors: useApp.getState().records.vendors.map((v) => (v.id === vendor.id ? { ...v, documents: v.documents.filter((x) => x !== d) } : v)) });
                      toast.success('Document deleted', d);
                    },
                    'delete vendor document',
                  )
                }
              >
                <Trash2 size={13} />
              </IconButton>
            </div>
          ))}
          {!vendor.documents.length && <p className="px-3 py-3 text-xs text-muted">No legal documents uploaded.</p>}
        </div>
      )}

      {section.key === 'certs' && (
        <div className="mt-2 rounded-sm border border-hair">
          <div className="flex items-center justify-between border-b border-hair px-3 py-2">
            <span className="text-xs font-semibold text-head">Vendor evidence</span>
            <Button size="sm" variant="outline" data-action="dept.vendors.evidence.manage" onClick={() => setEvOpen(true)}>
              <Link2 size={12} /> Add or link evidence
            </Button>
          </div>
          {(vendor.evidence ?? []).map((e) => (
            <div key={e} className="flex items-center justify-between border-b border-hair px-3 py-2 text-xs last:border-0">
              <span className="flex items-center gap-2 text-head">
                <FileText size={13} className="text-muted" /> {e} <PendingBadge target={`vendor-ev:${vendor.id}:${e}`} />
              </span>
              <Button
                size="sm"
                variant="outline"
                data-action="dept.vendors.evidence.manage"
                onClick={() =>
                  withApproval(
                    {
                      actionId: 'dept.vendors.evidence.manage',
                      taskId: evTask, target: `vendor-ev:${vendor.id}:${e}`, title: `Unlink "${e}" from ${vendor.name}`,
                      changes: [{ label: 'Evidence', from: e, to: 'Unlinked' }],
                      action: { kind: 'list.update', list: 'vendors', id: vendor.id, patch: { evidence: (vendor.evidence ?? []).filter((x) => x !== e) } },
                    },
                    () => {
                      useApp.getState().setRecords({ vendors: useApp.getState().records.vendors.map((v) => (v.id === vendor.id ? { ...v, evidence: (v.evidence ?? []).filter((x) => x !== e) } : v)) });
                      toast.success('Evidence unlinked', e);
                    },
                    'unlink vendor evidence',
                  )
                }
              >
                <Link2Off size={12} /> {submitLabel(r, evTask, '') ? 'Unlink (submit for review)' : 'Unlink'}
              </Button>
            </div>
          ))}
          {!(vendor.evidence ?? []).length && <p className="px-3 py-3 text-xs text-muted">No evidence linked to this vendor.</p>}
        </div>
      )}

      {editing && (
        <FormModal
          open
          title={`Edit ${VENDOR_SECTIONS.find((s) => s.key === editing)!.label}`}
          description={editing === 'profile' ? 'Update basic and DPO information' : undefined}
          submitLabel={submitLabel(r, editTask, 'Save Changes')}
          actionId="dept.vendors.vendor.edit"
          fields={fieldsFor(editing)}
          initial={sectionValues(editing)}
          validate={(v) => ((parseFileValue(v.Logo)?.size ?? 0) > 5 * 1024 * 1024 ? { Logo: 'The logo is larger than 5 MB.' } : ({} as Record<string, string>))}
          onClose={() => setEditing(null)}
          onSubmit={(v) => {
            const key = editing;
            setEditing(null);
            const before = sectionValues(key);
            const { 'Vendor Name': name, 'Website URL': website, Notes: notes, 'Risk Level': risk, ...rest } = v;
            const patch: Partial<Vendor> = { details: { ...details, ...rest }, updatedAt: today() };
            if (name !== undefined) patch.name = name;
            if (website !== undefined) patch.website = website || undefined;
            if (notes !== undefined) patch.notes = notes || undefined;
            if (risk !== undefined) patch.risk = risk as Vendor['risk'];
            const show = (k: string, x?: string) => (k === 'Logo' ? parseFileValue(x)?.name : x) || '—';
            const changes = Object.keys(v).filter((k) => (v[k] ?? '') !== (before[k] ?? '')).map((k) => ({ label: k, from: show(k, before[k]), to: show(k, v[k]) }));
            withApproval(
              {
                actionId: 'dept.vendors.vendor.edit',
                taskId: editTask, target: `vendor:${vendor.id}:${key}`, title: `${vendor.name}: ${VENDOR_SECTIONS.find((s) => s.key === key)!.label}`,
                changes, action: { kind: 'list.update', list: 'vendors', id: vendor.id, patch: patch as Record<string, unknown> },
              },
              () => {
                useApp.getState().setRecords({ vendors: useApp.getState().records.vendors.map((x) => (x.id === vendor.id ? { ...x, ...patch } : x)) });
                toast.success('Vendor updated');
              },
              'edit vendor profile',
            );
          }}
        />
      )}
      <FormModal
        open={docOpen}
        title="Upload legal document"
        submitLabel={submitLabel(r, docTask, 'Upload')}
        actionId="dept.vendors.document.manage"
        fields={[
          { key: 'type', label: 'Document type', required: true, options: ['DPA', 'SCCs', 'NDA', 'Other'] },
          { key: 'file', label: 'File', required: true, type: 'file', accept: '.pdf,.doc,.docx', hint: 'PDF or Word, max 25 MB' },
        ]}
        validate={(v) => ((parseFileValue(v.file)?.size ?? 0) > 25 * 1024 * 1024 ? { file: 'The file is larger than 25 MB.' } : ({} as Record<string, string>))}
        onClose={() => setDocOpen(false)}
        onSubmit={(v) => {
          setDocOpen(false);
          const f = parseFileValue(v.file)!;
          const doc = v.type === 'Other' ? f.name : v.type!;
          const documents = Array.from(new Set([...vendor.documents, doc]));
          const files = { ...(vendor.files ?? {}), [doc]: f };
          withApproval(
            {
              actionId: 'dept.vendors.document.manage',
              taskId: docTask, target: `vendor-doc:${vendor.id}:${doc}`, title: `${doc} for ${vendor.name}`,
              changes: [{ label: 'Document', to: `${doc} (${f.name})` }], action: { kind: 'list.update', list: 'vendors', id: vendor.id, patch: { documents, files } },
            },
            () => {
              useApp.getState().setRecords({ vendors: useApp.getState().records.vendors.map((x) => (x.id === vendor.id ? { ...x, documents, files } : x)) });
              toast.success('Document uploaded', doc);
            },
            'upload vendor document',
          );
        }}
      />
      <FormModal
        open={evOpen}
        title="Add or link evidence"
        submitLabel={submitLabel(r, evTask, 'Add')}
        actionId="dept.vendors.evidence.manage"
        fields={[
          { key: 'existing', label: 'Link existing evidence', options: ['', ...evidenceItems.map((e) => e.name)] },
          { key: 'file', label: 'Or upload new evidence', type: 'file', hint: 'Saved to the Evidence Bank and linked to this vendor.' },
        ]}
        validate={(v) => (!v.existing && !v.file ? { file: 'Pick existing evidence or upload a file.' } : ({} as Record<string, string>))}
        onClose={() => setEvOpen(false)}
        onSubmit={(v) => {
          setEvOpen(false);
          const f = v.existing ? null : parseFileValue(v.file);
          const name = v.existing || f!.name;
          if (f) {
            const dept = currentDepartments().find((d) => d.name === vendor.department) ?? currentDepartments()[0]!;
            const now = new Date().toISOString();
            const item: EvidenceItem = { id: uid('ev'), name: f.name, folderId: `ef-${dept.id}`, kind: 'File', linkedTo: `Vendor: ${vendor.name}`, description: '', status: 'Pending verification', uploadedBy: me?.name ?? '—', updatedAt: now, type: detectEvidenceType(f.name), file: f, versions: [{ file: f.name, at: now, ref: f }] };
            useApp.getState().setRecords({ evidenceItems: [...useApp.getState().records.evidenceItems, item] });
          }
          const evidence = Array.from(new Set([...(vendor.evidence ?? []), name]));
          withApproval(
            {
              actionId: 'dept.vendors.evidence.manage',
              taskId: evTask, target: `vendor-ev:${vendor.id}:${name}`, title: `${v.existing ? 'Link' : 'Add'} evidence "${name}" for ${vendor.name}`,
              changes: [{ label: 'Evidence', to: name }], action: { kind: 'list.update', list: 'vendors', id: vendor.id, patch: { evidence } },
            },
            () => {
              useApp.getState().setRecords({ vendors: useApp.getState().records.vendors.map((x) => (x.id === vendor.id ? { ...x, evidence } : x)) });
              toast.success('Evidence linked', name);
            },
            'add vendor evidence',
          );
        }}
      />
      {next && (
        <div className="flex justify-end border-t border-hair pt-3">
          <Button data-action="dept.vendors.drawer.next" onClick={() => setTab(next.key)}>Next: {next.label}</Button>
        </div>
      )}
    </div>
  );
}

export function VendorsPage() {
  usePage('Vendors', 'Third-party vendor management');
  const rows = useApp((s) => s.records.vendors);
  const pendingAdds = usePendingAdds<Vendor>('vendors');
  const r = useAuth((s) => s.role);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [risk, setRisk] = useState('');
  const [sort, setSort] = useState('Name (A-Z)');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dpaOpen, setDpaOpen] = useState(false);
  const shown = rows
    .filter((v) => v.name.toLowerCase().includes(q.toLowerCase()) && (!dept || v.department.split(', ').includes(dept)) && (!risk || `${v.risk} Risk` === risk || v.risk === risk))
    .sort((a, b) => (sort === 'Name (A-Z)' ? a.name.localeCompare(b.name) : sort === 'Newest first' ? b.updatedAt.localeCompare(a.updatedAt) : a.updatedAt.localeCompare(b.updatedAt)));

  if (openId)
    return (
      <PageBody>
        <VendorDetail vendorId={openId} onClose={() => setOpenId(null)} />
      </PageBody>
    );

  return (
    <PageBody>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput data-action="dept.vendors.search" placeholder="Search vendors..." value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <FilterSelect data-action="dept.vendors.filterDepartment" label="Department" options={deptNames()} value={dept} onChange={setDept} />
        <FilterSelect data-action="dept.vendors.filterRisk" label="Risk" options={['High Risk', 'Medium Risk', 'Low Risk', 'Not Assessed']} value={risk} onChange={setRisk} />
        <Menu
          trigger={<Button variant="outline" data-action="dept.vendors.sort">Sort: {sort}</Button>}
          items={['Name (A-Z)', 'Newest first', 'Oldest first'].map((o) => ({ label: o, actionId: 'dept.vendors.sort', onClick: () => setSort(o) }))}
        />
        <div className="flex-1" />
        <Button
          variant="outline"
          data-action="dept.vendors.document.manage"
          onClick={() => {
            if (modeFor(r, 'dept.vendors.document.manage') === 'denied') return showForbidden('upload vendor document');
            setDpaOpen(true);
          }}
        >
          <Upload size={14} /> Upload DPA / MSA
        </Button>
        <Button
          data-action="dept.vendors.vendor.add"
          onClick={() => {
            if (modeFor(r, 'dept.vendors.vendor.add') === 'denied') return showForbidden('add vendor');
            setAdding(true);
          }}
        >
          <Plus size={14} /> Add Vendor
        </Button>
      </div>
      <Table head={['Vendor', 'Department', 'Documents uploaded', 'Risk', 'Updated', '']}>
        {pendingAdds.map(({ req, item }) => (
          <tr key={req.id} className="opacity-70">
            <td>
              <span className="inline-flex items-center gap-2">
                <NameCell name={item.name} /> <PendingBadge target={req.target} />
              </span>
            </td>
            <td>{item.department}</td>
            <td className="text-muted">—</td>
            <td className="text-muted">Not Assessed</td>
            <td className="font-mono text-[11px] text-muted">{item.updatedAt}</td>
            <td />
          </tr>
        ))}
        {shown.map((v) => (
          <tr key={v.id} className="cursor-pointer hover:bg-soft/50" onClick={() => setOpenId(v.id)}>
            <td>
              <span className="inline-flex items-center gap-2">
                <NameCell name={v.name} /> <PendingBadge target={`vendor:${v.id}`} />
              </span>
            </td>
            <td>{v.department}</td>
            <td>
              <div className="flex gap-3">
                {v.documents.length ? (
                  v.documents.map((d) => (
                    <button key={d} data-action="dept.vendors.document.download" title={`Download ${d}`} onClick={(e) => { e.stopPropagation(); downloadVendorDoc(v, d); }} className="inline-flex items-center gap-1 font-medium text-ok hover:underline">
                      {d} <CheckCircle2 size={12} />
                    </button>
                  ))
                ) : (
                  <span className="text-muted">—</span>
                )}
              </div>
            </td>
            <td className={clsx(v.risk === 'High' ? 'text-danger' : v.risk === 'Medium' ? 'text-warn' : v.risk === 'Low' ? 'text-ok' : 'text-muted')}>{v.risk}</td>
            <td className="font-mono text-[11px] text-muted">{v.updatedAt}</td>
            <td onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-end gap-0.5">
                <IconButton aria-label="View documents" data-action="dept.vendors.vendor.view" onClick={() => setOpenId(v.id)}>
                  <FileText size={14} />
                </IconButton>
                <IconButton
                  aria-label="Download report"
                  data-action="dept.vendors.vendor.exportReport"
                  onClick={() =>
                    withApproval(
                      { actionId: 'dept.vendors.vendor.exportReport', kind: 'export', target: `vendor-pdf:${v.id}`, title: `Download report for ${v.name}`, changes: [], action: { kind: 'pass.grant' } },
                      () => vendorReport(v),
                      'download vendor report',
                    )
                  }
                >
                  <Download size={14} />
                </IconButton>
                <IconButton
                  aria-label={submitLabel(r, 'delete-a-vendor', '') ? 'Delete (submit for review)' : 'Delete'}
                  data-action="dept.vendors.vendor.delete"
                  className="hover:text-danger"
                  onClick={() =>
                    withApproval(
                      { actionId: 'dept.vendors.vendor.delete', taskId: 'delete-a-vendor', target: `vendor:${v.id}`, title: `Delete vendor ${v.name}`, changes: [{ label: 'Vendor', from: v.name, to: 'Deleted' }], action: { kind: 'list.remove', list: 'vendors', id: v.id } },
                      () => {
                        useApp.getState().setRecords({ vendors: rows.filter((x) => x.id !== v.id) });
                        toast.success('Vendor removed', v.name);
                      },
                      'delete vendor',
                    )
                  }
                >
                  <Trash2 size={14} />
                </IconButton>
              </div>
            </td>
          </tr>
        ))}
        {!shown.length && !pendingAdds.length && <EmptyRow cols={6}>No vendors found.</EmptyRow>}
      </Table>
      <FormModal
        open={adding}
        title="Add Vendor"
        description="Add a new vendor or system"
        submitLabel={submitLabel(r, 'add-a-vendor', 'Add Vendor')}
        actionId="dept.vendors.vendor.add"
        fields={[
          { key: 'name', label: 'Name', required: true, placeholder: 'Vendor name' },
          { key: 'department', label: 'Department', required: true, options: deptNames(), placeholder: 'Select a department…' },
          { key: 'website', label: 'Website URL', placeholder: 'https://', type: 'url' },
          { key: 'notes', label: 'Notes', textarea: true },
        ]}
        validate={(v) => (v.website && !/^https?:\/\/\S+\.\S+/.test(v.website) ? { website: 'Enter a full URL starting with http:// or https://' } : ({} as Record<string, string>))}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          const vendor: Vendor = { id: `v-${Date.now()}`, name: v.name!, department: v.department!, website: v.website || undefined, notes: v.notes || undefined, documents: [], risk: 'Not Assessed', updatedAt: today() };
          setAdding(false);
          withApproval(
            {
              actionId: 'dept.vendors.vendor.add',
              taskId: 'add-a-vendor',
              target: `vendor:${vendor.id}`,
              title: `New vendor ${vendor.name}`,
              changes: [{ label: 'Name', to: vendor.name }, { label: 'Department', to: vendor.department }, ...(vendor.website ? [{ label: 'Website', to: vendor.website }] : [])],
              action: { kind: 'list.add', list: 'vendors', item: vendor as unknown as { id: string }, prepend: true },
            },
            () => {
              useApp.getState().setRecords({ vendors: [vendor, ...rows] });
              toast.success('Vendor added', v.name);
            },
            'add vendor',
          );
        }}
      />
      <FormModal
        open={dpaOpen}
        title="Upload DPA / MSA"
        description="Attach a signed agreement to a vendor. It appears in the vendor's Legal & Compliance section."
        submitLabel={submitLabel(r, 'upload-or-delete-a-vendor-legal-document-dpa-sccs', 'Upload')}
        actionId="dept.vendors.document.manage"
        fields={[
          { key: 'vendor', label: 'Vendor', required: true, options: rows.map((v) => v.name), placeholder: 'Select a vendor…' },
          { key: 'type', label: 'Document type', required: true, options: ['DPA', 'MSA'] },
          { key: 'file', label: 'File', required: true, type: 'file', accept: '.pdf,.doc,.docx', hint: 'PDF or Word, max 25 MB' },
        ]}
        validate={(v) => ((parseFileValue(v.file)?.size ?? 0) > 25 * 1024 * 1024 ? { file: 'The file is larger than 25 MB.' } : ({} as Record<string, string>))}
        onClose={() => setDpaOpen(false)}
        onSubmit={(v) => {
          setDpaOpen(false);
          const vendor = rows.find((x) => x.name === v.vendor)!;
          const f = parseFileValue(v.file)!;
          const documents = Array.from(new Set([...vendor.documents, v.type!]));
          const files = { ...(vendor.files ?? {}), [v.type!]: f };
          withApproval(
            {
              actionId: 'dept.vendors.document.manage',
              taskId: 'upload-or-delete-a-vendor-legal-document-dpa-sccs', target: `vendor-doc:${vendor.id}:${v.type}`, title: `${v.type} for ${vendor.name}`,
              changes: [{ label: 'Document', to: `${v.type} (${f.name})` }], action: { kind: 'list.update', list: 'vendors', id: vendor.id, patch: { documents, files } },
            },
            () => {
              useApp.getState().setRecords({ vendors: useApp.getState().records.vendors.map((x) => (x.id === vendor.id ? { ...x, documents, files } : x)) });
              toast.success('Document uploaded', `${v.type} for ${vendor.name}`);
            },
            'upload vendor document',
          );
        }}
      />
    </PageBody>
  );
}

/* ====================================================================== Evidence Bank */

/** The live "Upload Evidence" panel. */
function EvidenceForm({ open, title, initial, folders, onClose, onSubmit, label }: {
  open: boolean; title: string; label: string; initial?: Record<string, string>; folders: { id: string; name: string }[];
  onClose: () => void; onSubmit: (v: Record<string, string>) => void;
}) {
  return (
    <FormModal
      open={open}
      title={title}
      description={initial?.linkedTo ? `Linked to ${initial.linkedTo}` : 'Not linked to a business process, control, or vendor record'}
      submitLabel={label}
      actionId="dept.evidenceBank.item.upload"
      initial={initial ?? { kind: 'Upload File', folder: '', name: '', source: '', type: 'Auto-detect from file', expiry: '', linkedTo: '', description: '' }}
      fields={[
        { key: 'kind', label: 'Source', options: ['Upload File', 'Paste Link'] },
        { key: 'folder', label: 'Department', required: true, options: folders.map((f) => f.name), placeholder: 'Select department…' },
        { key: 'name', label: 'Name', required: true, placeholder: 'e.g. ISO 27001 Certificate' },
        { key: 'source', label: 'File', required: true, type: 'file', placeholder: 'Choose file', hint: 'PDF, Word, Excel, images or any document', showIf: (v) => v.kind !== 'Paste Link' },
        { key: 'link', label: 'Link', required: true, placeholder: 'https://', showIf: (v) => v.kind === 'Paste Link' },
        { key: 'type', label: 'Evidence type', options: ['Auto-detect from file', ...EVIDENCE_TYPES] },
        { key: 'expiry', label: 'Expiry date', type: 'date' },
      ]}
      validate={(v) => (v.kind === 'Paste Link' && v.link && !/^https?:\/\/\S+\.\S+/.test(v.link) ? { link: 'Enter a full web address starting with https://' } : ({} as Record<string, string>))}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}

const ROPA = 'Business Process Records (ROPA)';
const MANUAL = 'Manually Uploaded Evidence';
const subfolderOf = (e: EvidenceItem) => (e.linkedTo.startsWith('Business process') ? ROPA : MANUAL);
const evCode = (all: EvidenceItem[], e: EvidenceItem) => `EV-${String(all.indexOf(e) + 1).padStart(3, '0')}`;
/** Download an evidence item: links open in a new tab, files download (stored bytes when uploaded here). */
function downloadEvidence(e: EvidenceItem) {
  if (e.kind === 'Link') {
    if (/^https?:\/\//.test(e.description)) window.open(e.description, '_blank', 'noopener');
    else toast.info('No link address', 'This evidence link has no web address.');
    return;
  }
  void downloadStored(e.file ?? { name: e.name }, evidenceDetails(e));
}
const evidenceDetails = (e: EvidenceItem) => [`Name: ${e.name}`, `Type: ${e.type ?? '—'}`, `Status: ${e.status}`, `Uploaded by: ${e.uploadedBy}`, `Linked to: ${e.linkedTo || '—'}`, `Description: ${e.description || '—'}`];
const statusTone = (s: string) => (s === 'Verified' ? 'text-ok' : s === 'Changes requested' ? 'text-danger' : s === 'In review' ? 'text-primary' : 'text-warn');
/** Roles that can verify evidence or ask for changes. Department roles can only ask for verification. */
const VERIFIERS = ['dpo', 'program_owner', 'consultant', 'enterprise_admin', 'platform_admin'];
const canVerify = (role: string | null) => !!role && VERIFIERS.includes(role);
const REVIEWERS = ['Dana Okafor (DPO)', 'Priya Nair (Program Owner)', 'Chris Bauer (Consultant)'];

/** Saves a verification step on an evidence item and adds it to its history. */
function verifyStep(item: EvidenceItem, action: string, patch: Partial<EvidenceItem>, comment?: string) {
  const u = currentUserName();
  const role = useAuth.getState().role;
  const at = new Date().toISOString();
  const history = [...(item.history ?? [{ action: 'Uploaded', by: item.uploadedBy, role: '', at: item.updatedAt }]), { action, by: u, role: role ? ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role : '', at, ...(comment ? { comment } : {}) }];
  const all = useApp.getState().records.evidenceItems;
  useApp.getState().setRecords({ evidenceItems: all.map((x) => (x.id === item.id ? { ...x, ...patch, history } : x)) });
}
function currentUserName() {
  const { userId } = useAuth.getState();
  return DEMO_USERS.find((d) => d.id === userId)?.name ?? 'You';
}

/** Right-hand panel with an evidence item's file information, links and versions. */
function EvidenceDetail({ item, onClose, onEdit }: { item: EvidenceItem; onClose: () => void; onEdit: () => void }) {
  const all = useApp((s) => s.records.evidenceItems);
  const folder = useApp((s) => s.records.evidenceFolders.find((f) => f.id === item.folderId));
  const r = useAuth((s) => s.role);
  const [newVersion, setNewVersion] = useState(false);
  const [asking, setAsking] = useState(false);
  const [changing, setChanging] = useState(false);
  const open = item.status === 'Pending verification' || item.status === 'In review';
  const versions = item.versions ?? [{ file: item.kind === 'Link' ? item.description : item.name, at: item.updatedAt }];
  const rows: [string, string][] = [
    ['Evidence ID', evCode(all, item)],
    ['Type', item.type ?? 'Report'],
    ['File', item.kind === 'Link' ? item.description : item.name],
    ['File size', item.kind === 'Link' ? '—' : '80 KB · PDF'],
    ['Uploaded by', item.uploadedBy],
    ['Upload date', fmtDate(item.updatedAt)],
    ['Department', folder?.name ?? '—'],
    ['Expiry date', item.expiry ? fmtDate(item.expiry) : '—'],
    ['Verification', item.status],
    ['Verified by', item.verifiedBy ?? '—'],
  ];
  return (
    <Drawer
      open
      title={item.name}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button variant="outline" data-action="dept.evidenceBank.item.download" onClick={() => downloadEvidence(item)}>
            <Download size={13} /> {item.kind === 'Link' ? 'Open link' : 'Download'}
          </Button>
          <Button variant="outline" data-action="dept.evidenceBank.item.edit" onClick={onEdit}>
            <Pencil size={13} /> Edit
          </Button>
          <Button variant={open ? 'outline' : 'primary'} data-action="dept.evidenceBank.item.uploadVersion" onClick={() => setNewVersion(true)}>
            <Upload size={13} /> Upload New Version
          </Button>
          {open && (
            <>
              <Button variant="outline" data-action="dept.evidenceBank.item.requestVerification" onClick={() => setAsking(true)}>Request Verification</Button>
              {canVerify(r) && <Button variant="outline" className="text-danger" data-action="dept.evidenceBank.item.requestChanges" onClick={() => setChanging(true)}>Request Changes</Button>}
              {canVerify(r) && (
                <Button
                  data-action="dept.evidenceBank.item.verify"
                  onClick={() => {
                    const who = currentUserName();
                    verifyStep(item, 'Marked as verified', { status: 'Verified', verifiedBy: `${who} · ${fmtDate(new Date().toISOString())}`, review: { decision: 'Verified', by: who, role: ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? '', at: new Date().toISOString() } });
                    toast.success('Marked as verified', item.name);
                  }}
                >
                  <CheckCircle2 size={13} /> Mark as Verified
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <div>
          <div className="text-muted">
            {folder?.name} · {subfolderOf(item) === ROPA ? 'ROPA' : 'MANUAL'} {subfolderOf(item)}
          </div>
          <div className={clsx('mt-1 font-medium', statusTone(item.status))}>
            {item.status === 'Verified' ? `Compliance Verified · Reviewed by ${item.verifiedBy ?? '—'}` : item.status}
          </div>
          <PendingBadge target={`evidence:${item.id}`} />
          {item.review && (
            <div className={clsx('mt-2 rounded-md border p-3', item.review.decision === 'Verified' ? 'border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/40' : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40')}>
              <div className="font-semibold text-head">
                {item.review.decision === 'Verified' ? 'Approved' : 'Rejected'} by {item.review.by} <span className="font-normal text-muted">({item.review.role}) · {fmtDate(item.review.at)}</span>
              </div>
              {item.review.file && <div className="text-[11px] text-muted">File: {item.review.file}</div>}
              <p className="mt-1 whitespace-pre-wrap text-head">{item.review.comment ? `“${item.review.comment}”` : 'No comment.'}</p>
              {item.review.decision === 'Changes requested' && <p className="mt-1 text-[11px] text-muted">Upload a new version to send it for review again.</p>}
            </div>
          )}
        </div>
        <div>
          <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">File information</div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[10px] tracking-wide text-muted uppercase">{k}</dt>
                <dd className="mt-0.5 break-words text-head">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Verification history</div>
          {(item.history ?? [{ action: 'Uploaded', by: item.uploadedBy, role: '', at: item.updatedAt }]).slice().reverse().map((h, i) => (
            <div key={i} className="border-b border-hair py-2 last:border-0">
              <div className="flex justify-between gap-2">
                <span className="text-head"><b className="font-medium">{h.action}</b> · {h.by}{h.role ? ` (${h.role})` : ''}</span>
                <span className="shrink-0 text-muted">{fmtDate(h.at)}</span>
              </div>
              {h.comment && <p className="mt-0.5 text-muted">“{h.comment}”</p>}
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Linked controls & records</div>
          {[item.linkedTo, ...(item.alsoLinked ?? [])].filter(Boolean).length ? (
            <div className="flex flex-wrap gap-1">{[item.linkedTo, ...(item.alsoLinked ?? [])].filter(Boolean).map((l) => <Pill key={l} tone="blue">{l}</Pill>)}</div>
          ) : (
            <p className="text-muted">Not linked to a business process, control, or vendor record.</p>
          )}
        </div>
        <div>
          <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Version history</div>
          {[...versions].reverse().map((v, i) => (
            <div key={i} className="flex items-center justify-between border-b border-hair py-2 last:border-0">
              <span className="text-head">
                v{versions.length - i} · {v.file}
              </span>
              <span className="flex items-center gap-2 text-muted">
                {i === 0 ? 'Current' : ''} · {fmtDate(v.at)}
                <IconButton aria-label="Download this version" data-action="dept.evidenceBank.item.download" onClick={() => void downloadStored(v.ref ?? { name: v.file }, evidenceDetails(item))}>
                  <Download size={12} />
                </IconButton>
              </span>
            </div>
          ))}
        </div>
      </div>
      <FormModal
        open={asking}
        title="Request Verification"
        description={`Ask a reviewer to verify ${item.name}.`}
        submitLabel="Send request"
        actionId="dept.evidenceBank.item.requestVerification"
        initial={{ reviewer: REVIEWERS[0]!, note: '' }}
        fields={[{ key: 'reviewer', label: 'Reviewer', options: REVIEWERS }, { key: 'note', label: 'Note (optional)', textarea: true }]}
        onClose={() => setAsking(false)}
        onSubmit={(v) => {
          setAsking(false);
          const name = v.reviewer!.replace(/ \(.*\)$/, '');
          verifyStep(item, `Verification requested from ${name}`, { status: 'In review', reviewer: name }, v.note || undefined);
          toast.success('Verification requested', `${name} will see it under Awaiting My Review.`);
        }}
      />
      <FormModal
        open={changing}
        title="Request Changes"
        description="Tell the uploader what to fix. They upload a new version to send it back for review."
        submitLabel="Request Changes"
        actionId="dept.evidenceBank.item.requestChanges"
        fields={[{ key: 'comment', label: 'What needs to change', required: true, textarea: true }]}
        onClose={() => setChanging(false)}
        onSubmit={(v) => {
          setChanging(false);
          const who = currentUserName();
          verifyStep(item, 'Changes requested', { status: 'Changes requested', review: { decision: 'Changes requested', by: who, role: ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? '', comment: v.comment, at: new Date().toISOString() } }, v.comment);
          toast.success('Changes requested', item.name);
        }}
      />
      <FormModal
        open={newVersion}
        title="Upload New Version"
        description={`Replaces the current file of ${item.name}. Earlier versions stay in the history.`}
        submitLabel={submitLabel(r, 'edit-evidence-details', 'Upload')}
        actionId="dept.evidenceBank.item.edit"
        fields={[{ key: 'file', label: 'File', required: true, type: 'file' }]}
        onClose={() => setNewVersion(false)}
        onSubmit={(v) => {
          setNewVersion(false);
          const f = parseFileValue(v.file)!;
          const patch: Partial<EvidenceItem> = { file: f, versions: [...versions, { file: f.name, at: new Date().toISOString(), ref: f }], status: 'Pending verification', updatedAt: new Date().toISOString() };
          withApproval(
            {
              actionId: 'dept.evidenceBank.item.edit',
              taskId: 'edit-evidence-details', target: `evidence:${item.id}`, title: `New version of "${item.name}"`,
              changes: [{ label: 'File', from: versions[versions.length - 1]!.file, to: f.name }],
              action: { kind: 'list.update', list: 'evidenceItems', id: item.id, patch: patch as Record<string, unknown> },
            },
            () => {
              verifyStep(item, `New version uploaded (${f.name})`, patch);
              toast.success('New version uploaded', 'Pending verification.');
            },
            'upload a new evidence version',
          );
        }}
      />
    </Drawer>
  );
}

export function EvidencePage() {
  usePage('Evidence Bank', 'Control evidence repository');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const folders = useApp((s) => s.records.evidenceFolders);
  const items = useApp((s) => s.records.evidenceItems);
  const pending = usePendingAdds<EvidenceItem>('evidenceItems');
  const user = useCurrentUser();
  const r = useAuth((s) => s.role);
  const [uploading, setUploading] = useState(false);
  const [path, setPath] = useState<{ folder?: string; sub?: string }>({});
  const [viewing, setViewing] = useState<string | null>(null);
  const [editing, setEditing] = useState<EvidenceItem | null>(null);
  const folder = folders.find((f) => f.id === path.folder);
  const count = (id: string) => folders.find((f) => f.id === id)!.items + items.filter((e) => e.folderId === id).length;
  const matchStatus = (e: EvidenceItem) =>
    !status ||
    (status === 'Verified' && e.status === 'Verified') ||
    (status === 'Pending' && e.status === 'Pending verification') ||
    (status === 'In Review' && e.status === 'In review') ||
    (status === 'Changes Requested' && e.status === 'Changes requested') ||
    (status === 'Unverified' && e.status === 'Unverified') ||
    (status === 'Awaiting My Review' && (e.status === 'In review' ? e.reviewer === user?.name : e.status === 'Pending verification' && canVerify(r))) ||
    (status === 'Expiring Soon' && !!e.expiry && new Date(e.expiry).getTime() - Date.now() < 30 * 864e5 && new Date(e.expiry).getTime() > Date.now()) ||
    (status === 'Expired' && !!e.expiry && new Date(e.expiry).getTime() < Date.now());
  const inFolder = (id: string, sub?: string) => items.filter((e) => e.folderId === id && (!sub || subfolderOf(e) === sub));
  const visibleItems = folder && path.sub ? inFolder(folder.id, path.sub).filter((e) => e.name.toLowerCase().includes(q.toLowerCase()) && matchStatus(e)) : [];
  const lastUpdated = (list: EvidenceItem[], fallback: string) => list.map((e) => e.updatedAt).sort().pop() ?? fallback;
  const viewingItem = items.find((e) => e.id === viewing);
  const go = (p: { folder?: string; sub?: string }) => {
    setPath(p);
    setQ('');
  };

  return (
    <PageBody>
      <KpiCards
        items={[
          { label: 'Total Items', value: items.length },
          { label: 'Verified', value: items.filter((e) => e.status === 'Verified').length, tone: 'ok' },
          { label: 'Pending Verification', value: items.filter((e) => e.status === 'Pending verification' || e.status === 'In review').length, tone: 'warn' },
          { label: 'Expiring Soon', value: items.filter((e) => e.expiry && new Date(e.expiry).getTime() > Date.now() && new Date(e.expiry).getTime() - Date.now() < 30 * 864e5).length, tone: 'warn' },
          { label: 'Expired', value: items.filter((e) => e.expiry && new Date(e.expiry).getTime() < Date.now()).length, tone: 'danger' },
        ]}
      />
      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <nav className="flex items-center gap-1.5 text-sm font-semibold text-head">
            <button data-action="dept.evidenceBank.breadcrumb" className={clsx(path.folder && 'text-primary hover:underline')} onClick={() => go({})}>
              Evidence Bank
            </button>
            {folder && (
              <>
                <span className="text-muted">/</span>
                <button data-action="dept.evidenceBank.breadcrumb" className={clsx(path.sub && 'text-primary hover:underline')} onClick={() => go({ folder: folder.id })}>
                  {folder.name}
                </button>
              </>
            )}
            {path.sub && (
              <>
                <span className="text-muted">/</span>
                <span>{path.sub}</span>
              </>
            )}
          </nav>
          <div className="flex gap-2">
            <Button
              variant="outline"
              data-action="dept.evidenceBank.item.download"
              onClick={() => {
                const list = folder ? inFolder(folder.id, path.sub).filter((e) => e.kind === 'File') : items.filter((e) => e.kind === 'File');
                if (!list.length) return toast.info('Nothing to download', 'This folder has no files.');
                withApproval(
                  { actionId: 'dept.evidenceBank.item.download', kind: 'export', target: `ev-zip:${folder?.id ?? 'all'}`, title: `Download all evidence (${list.length} files)`, changes: [], action: { kind: 'pass.grant' } },
                  () => {
                    void downloadZip(`${folder?.name ?? 'Evidence Bank'}${path.sub ? ` - ${path.sub}` : ''}.zip`.replace(/[\\/:*?"<>|]/g, '-'), list.map((e) => ({ name: e.file?.name ?? e.name, ref: e.file ?? { name: e.name }, details: evidenceDetails(e) })));
                    toast.success('Download started', `${list.length} file${list.length === 1 ? '' : 's'} in a zip archive.`);
                  },
                  'download evidence',
                );
              }}
            >
              <Download size={13} /> Download All
            </Button>
            <Button
              data-action="dept.evidenceBank.item.upload"
              onClick={() => {
                if (modeFor(r, 'dept.evidenceBank.item.upload') === 'denied') return showForbidden('upload evidence');
                setUploading(true);
              }}
            >
              <Upload size={13} /> Upload
            </Button>
          </div>
        </div>
        <div className="mb-3 flex gap-2 items-center">
          <SearchInput data-action="dept.evidenceBank.search" placeholder={`Search in ${folder?.name ?? 'Evidence Bank'}…`} value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
          <FilterSelect data-action="dept.evidenceBank.filterStatus" label="Status" options={EVIDENCE_STATUSES} value={status} onChange={setStatus} />
        </div>
        {!folder && (
          <Table head={['Name', 'Owner', 'Last updated', 'Status']}>
            {folders
              .filter((f) => f.name.toLowerCase().includes(q.toLowerCase()) && (!status || inFolder(f.id).some(matchStatus)))
              .map((f) => {
                const waiting = pending.filter((p) => p.item.folderId === f.id).length;
                return (
                  <tr key={f.id} className="cursor-pointer hover:bg-soft/50" onClick={() => go({ folder: f.id })}>
                    <td>
                      <span className="inline-flex items-center gap-2 font-medium text-head">
                        <Folder size={15} className="fill-amber-100 text-amber-500" /> {f.name}
                        {waiting > 0 && <Pill tone="amber">{waiting} awaiting approval</Pill>}
                      </span>
                    </td>
                    <td>{f.owner}</td>
                    <td className="text-muted">{fmtDate(lastUpdated(inFolder(f.id), f.updatedAt))}</td>
                    <td className="text-muted">{count(f.id)} items</td>
                  </tr>
                );
              })}
          </Table>
        )}
        {folder && !path.sub && (
          <Table head={['Name', 'Owner', 'Last updated', 'Status']}>
            {[ROPA, MANUAL]
              .filter((sub) => sub.toLowerCase().includes(q.toLowerCase()))
              .map((sub) => {
                const list = inFolder(folder.id, sub);
                const extra = sub === MANUAL ? folder.items : 0;
                return (
                  <tr key={sub} className="cursor-pointer hover:bg-soft/50" onClick={() => go({ folder: folder.id, sub })}>
                    <td>
                      <span className="inline-flex items-center gap-2 font-medium text-head">
                        <Folder size={15} className="fill-amber-100 text-amber-500" /> {sub}
                      </span>
                    </td>
                    <td>{folder.name}</td>
                    <td className="text-muted">{list.length ? fmtDate(lastUpdated(list, folder.updatedAt)) : '—'}</td>
                    <td className="text-muted">{list.length + extra} items</td>
                  </tr>
                );
              })}
          </Table>
        )}
        {folder && path.sub && (
          <Table head={['Name', 'Owner', 'Last updated', 'Status', '']}>
            {pending
              .filter((p) => p.item.folderId === folder.id && subfolderOf(p.item) === path.sub)
              .map(({ req, item }) => (
                <tr key={req.id} className="opacity-70">
                  <td className="font-medium text-head">
                    <span className="inline-flex items-center gap-2">
                      {item.name} <PendingBadge target={req.target} />
                    </span>
                  </td>
                  <td>{item.uploadedBy}</td>
                  <td className="text-muted">{fmtDate(item.updatedAt)}</td>
                  <td className="text-warn">Awaiting approval</td>
                  <td className="text-right">
                    <FileActions file={item.file} compact />
                  </td>
                </tr>
              ))}
            {visibleItems.map((e) => (
              <tr key={e.id}>
                <td>
                  <div className="flex items-center gap-2 font-medium text-head">
                    <FileText size={14} className="text-muted" /> {e.name} <PendingBadge target={`evidence:${e.id}`} />
                  </div>
                  <div className="pl-6 font-mono text-[10px] text-muted">{evCode(items, e)}</div>
                </td>
                <td>{e.uploadedBy}</td>
                <td className="text-muted">{fmtDate(e.updatedAt)}</td>
                <td className={clsx('capitalize', statusTone(e.status))}>
                  {e.status}
                  {e.status === 'Changes requested' && e.review?.comment && (
                    <div className="max-w-[260px] truncate text-[11px] font-normal normal-case text-muted" title={e.review.comment}>
                      “{e.review.comment}” — {e.review.by}
                    </div>
                  )}
                </td>
                <td>
                  <div className="flex justify-end gap-0.5">
                    <IconButton aria-label="View details" data-action="dept.evidenceBank.item.view" onClick={() => setViewing(e.id)}>
                      <Eye size={14} />
                    </IconButton>
                    <IconButton
                      aria-label="Download"
                      data-action="dept.evidenceBank.item.download"
                      onClick={() =>
                        withApproval(
                          { actionId: 'dept.evidenceBank.item.download', kind: 'export', target: `ev-dl:${e.id}`, title: `Download evidence "${e.name}"`, changes: [], action: { kind: 'pass.grant' } },
                          () => downloadEvidence(e),
                          'download evidence',
                        )
                      }
                    >
                      <Download size={14} />
                    </IconButton>
                    <IconButton
                      aria-label={submitLabel(r, 'delete-evidence', '') ? 'Delete evidence (submit for review)' : 'Delete evidence'}
                      data-action="dept.evidenceBank.item.delete"
                      className="hover:text-danger"
                      onClick={() =>
                        withApproval(
                          { actionId: 'dept.evidenceBank.item.delete', taskId: 'delete-evidence', target: `evidence:${e.id}`, title: `Delete evidence "${e.name}"`, changes: [{ label: 'Evidence', from: e.name, to: 'Deleted' }], action: { kind: 'list.remove', list: 'evidenceItems', id: e.id } },
                          () => {
                            useApp.getState().setRecords({ evidenceItems: items.filter((x) => x.id !== e.id) });
                            toast.success('Evidence deleted', e.name);
                          },
                          'delete evidence',
                        )
                      }
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
            {!visibleItems.length && <EmptyRow cols={5}>No evidence in this folder.</EmptyRow>}
          </Table>
        )}
      </div>
      <EvidenceForm
        open={uploading}
        title="Upload Evidence"
        label={submitLabel(r, 'upload-evidence-file-or-link', 'Upload')}
        folders={folders}
        initial={{ kind: 'Upload File', folder: folder?.name ?? '', name: '', source: '', link: '', type: 'Auto-detect from file', expiry: '', linkedTo: '' }}
        onClose={() => setUploading(false)}
        onSubmit={(v) => {
          const target = folders.find((f) => f.name === v.folder)!;
          setUploading(false);
          const isLink = v.kind === 'Paste Link';
          const file = isLink ? null : parseFileValue(v.source);
          const now = new Date().toISOString();
          const item: EvidenceItem = {
            id: uid('ev'), name: v.name!, folderId: target.id, kind: isLink ? 'Link' : 'File', linkedTo: '',
            description: isLink ? v.link! : '', status: 'Pending verification', uploadedBy: user?.name ?? '—', updatedAt: now,
            type: v.type === 'Auto-detect from file' ? detectEvidenceType(file?.name ?? v.name!) : v.type, expiry: v.expiry || undefined,
            ...(file ? { file, versions: [{ file: file.name, at: now, ref: file }] } : {}),
          };
          withApproval(
            {
              actionId: 'dept.evidenceBank.item.upload',
              taskId: 'upload-evidence-file-or-link',
              target: `evidence:${item.id}`,
              title: `Evidence "${item.name}" for ${target.name}`,
              changes: [{ label: 'Name', to: item.name }, { label: 'Department', to: target.name }, { label: isLink ? 'Link' : 'File', to: isLink ? v.link! : (file?.name ?? '') }, { label: 'Evidence type', to: item.type ?? '' }],
              action: { kind: 'list.add', list: 'evidenceItems', item: item as unknown as { id: string } },
            },
            () => {
              useApp.getState().setRecords({ evidenceItems: [...items, item] });
              toast.success('Evidence uploaded', `Added to ${target.name} › ${MANUAL}. Pending verification.`);
            },
            'upload evidence',
          );
        }}
      />
      {viewingItem && <EvidenceDetail item={viewingItem} onClose={() => setViewing(null)} onEdit={() => setEditing(viewingItem)} />}
      {editing && (
        <FormModal
          open
          title={`Edit ${editing.name}`}
          submitLabel={submitLabel(r, 'edit-evidence-details', 'Save Changes')}
          actionId="dept.evidenceBank.item.edit"
          initial={{ name: editing.name, type: editing.type ?? 'Report', expiry: editing.expiry ?? '', linkedTo: editing.linkedTo }}
          fields={[
            { key: 'name', label: 'Name', required: true },
            { key: 'type', label: 'Evidence type', options: EVIDENCE_TYPES },
            { key: 'expiry', label: 'Expiry date', type: 'date' },
            { key: 'linkedTo', label: 'Linked to (control, business process or vendor)', placeholder: 'Leave empty if not linked' },
          ]}
          onClose={() => setEditing(null)}
          onSubmit={(v) => {
            const e = editing;
            setEditing(null);
            const patch: Partial<EvidenceItem> = { name: v.name, type: v.type, expiry: v.expiry || undefined, linkedTo: v.linkedTo ?? '', updatedAt: new Date().toISOString() };
            withApproval(
              {
                actionId: 'dept.evidenceBank.item.edit',
                taskId: 'edit-evidence-details', target: `evidence:${e.id}`, title: `Evidence details of "${e.name}"`,
                changes: diff(e, patch, { name: 'Name', type: 'Evidence type', expiry: 'Expiry date', linkedTo: 'Linked to' }),
                action: { kind: 'list.update', list: 'evidenceItems', id: e.id, patch: patch as Record<string, unknown> },
              },
              () => {
                useApp.getState().setRecords({ evidenceItems: items.map((x) => (x.id === e.id ? { ...x, ...patch } : x)) });
                toast.success('Evidence updated');
              },
              'edit evidence details',
            );
          }}
        />
      )}
    </PageBody>
  );
}

/* ====================================================================== Action items (gaps and risks) */

function ActionList({ list, recordId, actions, task, label }: { list: 'gaps' | 'risks'; recordId: string; actions: ActionItem[]; task: string; label: string }) {
  const completeLabel = useActionLabel(task, 'Mark completed');
  return (
    <div className="space-y-2">
      {actions.map((a) => (
        <div key={a.id} className="flex items-start justify-between gap-3 rounded-sm border border-hair p-3 text-xs">
          <span className="flex items-start gap-2">
            {a.done ? <CheckCircle2 size={14} className="mt-px text-ok" /> : <Circle size={14} className="mt-px text-muted" />}
            <span>
              <span className={clsx('text-head', a.done && 'line-through')}>{a.title}</span>
              <span className="block text-[11px] text-muted">Owner: {a.owner}</span>
              <PendingBadge target={`${list}-action:${recordId}:${a.id}`} className="mt-1" />
            </span>
          </span>
          {!a.done && (
            <Button
              size="sm"
              variant="outline"
              data-action={list === 'gaps' ? 'risk.gaps.action.complete' : 'risk.register.action.complete'}
              onClick={() => {
                const next = actions.map((x) => (x.id === a.id ? { ...x, done: true } : x));
                withApproval(
                  {
                    actionId: list === 'gaps' ? 'risk.gaps.action.complete' : 'risk.register.action.complete',
                    taskId: task, target: `${list}-action:${recordId}:${a.id}`, title: `${label}: "${a.title}" completed`,
                    changes: [{ label: 'Action', from: 'Open', to: 'Completed' }], action: { kind: 'list.update', list, id: recordId, patch: { actions: next } },
                  },
                  () => {
                    const st = useApp.getState();
                    st.setRecords({ [list]: (st.records[list] as (Gap | Risk)[]).map((x) => (x.id === recordId ? { ...x, actions: next } : x)) } as never);
                    toast.success('Action completed');
                  },
                  'mark action completed',
                );
              }}
            >
              {completeLabel}
            </Button>
          )}
        </div>
      ))}
      {!actions.length && <p className="text-xs text-muted">No remediation actions yet.</p>}
    </div>
  );
}

/* ====================================================================== Gap Analysis */

const GAP_LABELS = { title: 'Title', source: 'Source', department: 'Department', severity: 'Severity', status: 'Status', owner: 'Owner' } as const;

function setGapStatus(gap: Gap, to: Gap['status']) {
  withApproval(
    {
      actionId: 'risk.gaps.gap.toggleClose',
      taskId: 'close-or-reopen-a-gap', target: `gap:${gap.id}`, title: `${to === 'Open' ? 'Reopen' : 'Close'} ${gap.id} · ${gap.title}`,
      changes: [{ label: 'Status', from: gap.status, to }], action: { kind: 'list.update', list: 'gaps', id: gap.id, patch: { status: to } },
    },
    () => {
      useApp.getState().setRecords({ gaps: useApp.getState().records.gaps.map((g) => (g.id === gap.id ? { ...g, status: to } : g)) });
      toast.success(to === 'Open' ? 'Gap reopened' : `Gap ${to.toLowerCase()}`, gap.id);
    },
    to === 'Open' ? 'reopen gap' : 'close gap',
  );
}

function GapDrawer({ gapId, onClose, onEdit }: { gapId: string | null; onClose: () => void; onEdit: (g: Gap) => void }) {
  const gap = useApp((s) => s.records.gaps.find((g) => g.id === gapId));
  const evidenceItems = useApp((s) => s.records.evidenceItems);
  const r = useAuth((s) => s.role);
  const navigate = useNavigate();
  const { companyId = '' } = useParams();
  const [tab, setTab] = useState('overview');
  const [adding, setAdding] = useState(false);
  const closeLabel = useActionLabel('close-or-reopen-a-gap', gap?.status === 'Closed' || gap?.status === 'Partially Closed' ? 'Reopen Gap' : 'Close Gap');
  if (!gap) return null;
  const actions = gap.actions ?? [];
  const done = actions.filter((a) => a.done).length;
  const pct = actions.length ? Math.round((done / actions.length) * 100) : 0;
  const evidence = (gap.evidence ?? []).map((n) => evidenceItems.find((e) => e.name === n)).filter(Boolean) as EvidenceItem[];
  const closed = gap.status === 'Closed' || gap.status === 'Partially Closed';
  const Field = ({ k, v }: { k: string; v: React.ReactNode }) => (
    <div>
      <dt className="text-[10px] font-medium tracking-wide text-muted uppercase">{k}</dt>
      <dd className="mt-0.5 text-head">{v || '—'}</dd>
    </div>
  );
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div className="space-y-2">
      <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">{title}</div>
      {children}
    </div>
  );
  return (
    <Drawer
      open
      title={gap.title}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button data-action="risk.gaps.gap.save" onClick={() => guard('gap.edit', 'edit gap', () => onEdit(gap))}>Edit Gap</Button>
        </>
      }
    >
      <div className="mb-3 text-[11px] text-muted">
        {gap.id} · Created {gap.createdAt ?? '2026-11-25'}
      </div>
      <PendingBadge target={`gap:${gap.id}`} className="mb-3" />
      <Tabs
        actionId="risk.gaps.drawer.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'plan', label: 'Remediation Plan' },
          { key: 'closure', label: 'Closure' },
        ]}
      />
      {tab === 'overview' && (
        <div className="mt-4 space-y-5 text-xs">
          <Section title="Overview">
            <dl className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Field k="Description" v={gap.description} />
              </div>
              <Field k="Source" v={`${gap.source}${gap.sourceDetail ? ` · ${gap.sourceDetail}` : ''}`} />
              <Field k="Gap type" v={gap.gapType} />
              <Field k="Department" v={gap.department} />
              <Field k="Severity" v={<span className={severityColor[gap.severity]}>{gap.severity}</span>} />
            </dl>
          </Section>
          <Section title="Mapping">
            <dl className="grid grid-cols-2 gap-3">
              <Field k="Applicable controls" v={gap.controls} />
              <Field k="Applicable law / article" v={gap.law} />
            </dl>
          </Section>
          <Section title="Remediation">
            <dl className="grid grid-cols-2 gap-3">
              <Field k="Assigned owner" v={<>{gap.owner}{gap.ownerSubtitle && <span className="block text-[11px] text-muted">{gap.ownerSubtitle}</span>}</>} />
              <Field k="Due date" v={gap.dueDate ? fmtDate(gap.dueDate) : ''} />
              <Field k="Residual risk" v={<>{gap.residualRisk ?? 'Low'} <span className="text-muted">after remediation</span></>} />
            </dl>
          </Section>
          <Section title="Evidence">
            {evidence.length ? (
              evidence.map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded-sm border border-hair px-3 py-2">
                  <span>
                    <span className="text-head">
                      {evCode(evidenceItems, e)} · {e.name}
                    </span>
                    <span className="block text-[11px] text-muted">
                      uploaded by {e.uploadedBy} · {fmtDate(e.updatedAt)}
                    </span>
                  </span>
                  <Button size="sm" variant="outline" data-action="risk.gaps.evidence.download" onClick={() => downloadEvidence(e)}>
                    <Download size={12} /> Download
                  </Button>
                </div>
              ))
            ) : (
              <p className="text-muted">No evidence attached.</p>
            )}
          </Section>
          <Section title="Discussion">
            <Button size="sm" variant="outline" data-action="risk.gaps.thread.open" onClick={() => navigate(`/c/${companyId}/workspace?channel=${encodeURIComponent(gap.department)}&thread=gaps`)}>
              <MessageSquare size={12} /> Open Thread
            </Button>
            <p className="text-muted">Discuss this gap with your team — synced to the {gap.department} channel.</p>
          </Section>
        </div>
      )}
      {tab === 'plan' && (
        <div className="mt-4 space-y-4 text-xs">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-head">
                {done} / {actions.length} actions completed
              </span>
              <span className="text-muted">{pct}% complete</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-soft">
              <div className="h-1.5 rounded-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="rounded-sm border border-dashed border-hair p-3">
            <p className="text-muted">AI-suggested action items — coming soon. Will generate a plan from this gap's description, mapped controls, and a control-level remediation reference sheet.</p>
            <Button size="sm" variant="outline" className="mt-2" disabled data-action="risk.gaps.action.suggest">
              <Sparkles size={12} /> Suggest Action Items
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-head">Action Items</span>
            <Button size="sm" variant="outline" data-action="risk.gaps.action.add" onClick={() => setAdding(true)}>
              <Plus size={12} /> Add Action
            </Button>
          </div>
          {actions.length ? <ActionList list="gaps" recordId={gap.id} actions={actions} task="mark-a-remediation-action-completed" label={gap.id} /> : <p className="text-muted">No action items yet.</p>}
          <FormModal
            open={adding}
            title="Add Action"
            submitLabel={submitLabel(r, 'add-or-edit-a-gap', 'Add')}
            actionId="risk.gaps.action.add"
            fields={[
              { key: 'title', label: 'Action', required: true, placeholder: 'e.g. Document the retention schedule' },
              { key: 'owner', label: 'Owner', placeholder: gap.owner },
            ]}
            onClose={() => setAdding(false)}
            onSubmit={(v) => {
              setAdding(false);
              const next = [...actions, { id: uid('act'), title: v.title!, owner: v.owner || gap.owner, done: false }];
              withApproval(
                {
                  actionId: 'risk.gaps.action.add',
                  taskId: 'add-or-edit-a-gap', target: `gap:${gap.id}`, title: `${gap.id}: add action "${v.title}"`,
                  changes: [{ label: 'Action item', to: v.title! }], action: { kind: 'list.update', list: 'gaps', id: gap.id, patch: { actions: next } },
                },
                () => {
                  useApp.getState().setRecords({ gaps: useApp.getState().records.gaps.map((g) => (g.id === gap.id ? { ...g, actions: next } : g)) });
                  toast.success('Action added');
                },
                'add action item',
              );
            }}
          />
        </div>
      )}
      {tab === 'closure' && (
        <div className="mt-4 space-y-3 text-xs">
          <h4 className="text-[13px] font-semibold text-head">{closed ? 'This gap is closed' : 'Close this gap'}</h4>
          <p className="text-muted">
            Status: <span className={clsx('font-medium', gapStatusColor[gap.status])}>{gap.status}</span>
          </p>
          {!closed && (
            <p className="text-head">
              {done} of {actions.length} action items are done. Closing now marks this gap {done === actions.length ? 'Closed' : 'Partially Closed'} — you don't need every action complete to close.
            </p>
          )}
          <Button data-action="risk.gaps.gap.toggleClose" variant={closed ? 'outline' : 'primary'} onClick={() => setGapStatus(gap, closed ? 'Open' : done === actions.length ? 'Closed' : 'Partially Closed')}>
            {closeLabel}
          </Button>
        </div>
      )}
    </Drawer>
  );
}

/** Business process names of a department, for the gap form's source detail. */
const processesFor = (deptName: string) => {
  const dept = currentDepartments().find((d) => d.name === deptName);
  return useApp.getState().processes.filter((p) => p.department === dept?.id).map((p) => p.name);
};

export function GapsPage() {
  usePage('Gap Analysis', 'Compliance gap identification');
  const rows = useApp((s) => s.records.gaps);
  const setRows = (gaps: Gap[]) => useApp.getState().setRecords({ gaps });
  const pendingAdds = usePendingAdds<Gap>('gaps');
  const r = useAuth((s) => s.role);
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const [dept, setDept] = useState('');
  const [sev, setSev] = useState('');
  const [form, setForm] = useState<null | { mode: 'add' } | { mode: 'edit'; gap: Gap }>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = rows.filter(
    (g) => `${g.id} ${g.title} ${g.owner}`.toLowerCase().includes(q.toLowerCase()) && (!source || g.source === source) && (!dept || g.department === dept) && (!sev || g.severity === sev),
  );
  const n = (s: Gap['status']) => rows.filter((g) => g.status === s).length;
  const deleteLabel = useActionLabel('delete-a-gap', 'Delete');

  return (
    <PageBody>
      <div className="mb-4 flex justify-end">
        <Button
          data-action="risk.gaps.gap.save"
          onClick={() => {
            if (modeFor(r, 'risk.gaps.gap.save') === 'denied') return showForbidden('add gap');
            guard('gap.add', 'add gap', () => setForm({ mode: 'add' }));
          }}
        >
          <Plus size={14} /> Add Gap
        </Button>
      </div>
      <KpiStrip
        items={[
          { label: 'Total', value: rows.length },
          { label: 'Open', value: n('Open'), tone: 'warn' },
          { label: 'In Progress', value: n('In Progress'), tone: 'primary' },
          { label: 'Closed', value: n('Closed'), tone: 'ok' },
          { label: 'Critical Severity', value: rows.filter((g) => g.severity === 'Critical').length, tone: 'danger' },
        ]}
      />
      <div className="mt-6 mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="risk.gaps.search" placeholder="Search by ID, title or owner..." value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
        <FilterSelect data-action="risk.gaps.filterSource" label="Source" options={['Business Process', 'Website', 'VPA']} value={source} onChange={setSource} />
        <FilterSelect data-action="risk.gaps.filterDepartment" label="Department" options={deptNames()} value={dept} onChange={setDept} />
        <FilterSelect data-action="risk.gaps.filterSeverity" label="Severity" options={SEVERITIES} value={sev} onChange={setSev} />
        <Count shown={shown.length} total={rows.length} />
      </div>
      <Table head={['Gap ID', 'Title', 'Source', 'Department', 'Severity', 'Status', '']}>
        {pendingAdds.map(({ req, item: gap }) => (
          <tr key={req.id} className="opacity-70">
            <td className="font-mono text-[11px] text-muted">New</td>
            <td className="font-medium text-head">
              <span className="inline-flex items-center gap-2">
                {gap.title} <PendingBadge target={req.target} />
              </span>
            </td>
            <td>{gap.source}</td>
            <td>{gap.department}</td>
            <td className={clsx('font-medium', severityColor[gap.severity])}>{gap.severity}</td>
            <td className={clsx('font-medium', gapStatusColor[gap.status])}>{gap.status}</td>
            <td />
          </tr>
        ))}
        {shown.map((g) => (
          <tr key={g.id} className="cursor-pointer hover:bg-soft/50" onClick={() => setOpenId(g.id)}>
            <td className="font-mono text-[11px] text-muted">{g.id}</td>
            <td className="font-medium text-head">
              <span className="inline-flex flex-wrap items-center gap-2">
                {g.title} <PendingBadge target={`gap:${g.id}`} />
              </span>
            </td>
            <td>{g.source}</td>
            <td>{g.department}</td>
            <td className={clsx('font-medium', severityColor[g.severity])}>{g.severity}</td>
            <td className={clsx('font-medium', gapStatusColor[g.status])}>{g.status}</td>
            <td onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-end gap-0.5">
                <IconButton
                  aria-label={`Edit ${g.id}`}
                  data-action="risk.gaps.gap.save"
                  onClick={() => {
                    if (modeFor(r, 'risk.gaps.gap.save') === 'denied') return showForbidden('edit gap');
                    guard('gap.edit', 'edit gap', () => setForm({ mode: 'edit', gap: g }));
                  }}
                >
                  <Pencil size={14} />
                </IconButton>
                <IconButton
                  aria-label={deleteLabel}
                  data-action="risk.gaps.gap.delete"
                  className="hover:text-danger"
                  onClick={() =>
                    withApproval(
                      { actionId: 'risk.gaps.gap.delete', taskId: 'delete-a-gap', target: `gap:${g.id}`, title: `Delete ${g.id} · ${g.title}`, changes: [{ label: 'Gap', from: `${g.id} · ${g.title}`, to: 'Deleted' }], action: { kind: 'list.remove', list: 'gaps', id: g.id } },
                      () => {
                        setRows(rows.filter((x) => x.id !== g.id));
                        toast.success('Gap deleted', g.id);
                      },
                      'delete gap',
                    )
                  }
                >
                  <Trash2 size={14} />
                </IconButton>
              </div>
            </td>
          </tr>
        ))}
        {!shown.length && !pendingAdds.length && <EmptyRow cols={7}>No gaps match these filters.</EmptyRow>}
      </Table>
      <FormModal
        open={!!form}
        title={form?.mode === 'edit' ? 'Edit Gap' : 'Add Gap'}
        submitLabel={submitLabel(r, 'add-or-edit-a-gap', 'Save')}
        actionId="risk.gaps.gap.save"
        initial={
          form?.mode === 'edit'
            ? { title: form.gap.title, description: form.gap.description ?? '', department: form.gap.department, gapType: form.gap.gapType ?? '', source: form.gap.source, sourceDetail: form.gap.sourceDetail ?? '', severity: form.gap.severity, status: form.gap.status, owner: form.gap.owner, ownerSubtitle: form.gap.ownerSubtitle ?? '', dueDate: form.gap.dueDate ?? '', residualRisk: form.gap.residualRisk ?? 'Low', law: form.gap.law ?? '' }
            : { title: '', description: '', department: '', gapType: 'Missing', source: 'Business Process', sourceDetail: '', severity: 'Medium', status: 'Open', owner: '', ownerSubtitle: '', dueDate: '', residualRisk: 'Low', law: '' }
        }
        fields={[
          { key: 'title', label: 'Title', required: true },
          { key: 'description', label: 'Description', textarea: true },
          { key: 'department', label: 'Department', options: deptNames(), required: true, placeholder: '— Select department —' },
          { key: 'gapType', label: 'Gap type', options: GAP_TYPES },
          { key: 'source', label: 'Source', options: ['Business Process', 'Website', 'VPA'] },
          {
            key: 'sourceDetail', label: 'Source detail', placeholder: 'Select a department first', showIf: (v) => v.source !== 'Business Process' || !v.department,
          },
          ...deptNames().map((d) => ({
            key: 'sourceDetail', label: 'Source detail', placeholder: 'Select a business process…', required: false,
            options: processesFor(d), showIf: (v: Record<string, string>) => v.source === 'Business Process' && v.department === d,
          })),
          { key: 'severity', label: 'Severity', options: SEVERITIES },
          { key: 'status', label: 'Status', options: ['Open', 'In Progress', 'Closed', 'Accepted'] },
          { key: 'owner', label: 'Owner' },
          { key: 'ownerSubtitle', label: 'Owner subtitle', placeholder: 'e.g. Head of HR' },
          { key: 'dueDate', label: 'Due date', type: 'date' },
          { key: 'residualRisk', label: 'Residual risk', options: ['Low', 'Medium', 'High'] },
          { key: 'law', label: 'Applicable law / article', options: GAP_LAWS, multi: true, placeholder: '— select applicable law —' },
        ]}
        onClose={() => setForm(null)}
        onSubmit={(v) => {
          setForm(null);
          if (form?.mode === 'edit') {
            const gap = form.gap;
            const patch = v as Partial<Gap>;
            // Closing or reopening a gap is its own approval task.
            const statusMove = (gap.status === 'Closed') !== (patch.status === 'Closed');
            withApproval(
              {
                taskId: statusMove ? 'close-or-reopen-a-gap' : 'add-or-edit-a-gap',
                target: `gap:${gap.id}`,
                title: `${statusMove ? (patch.status === 'Closed' ? 'Close' : 'Reopen') : 'Edit'} ${gap.id} · ${gap.title}`,
                changes: diff(gap, patch, GAP_LABELS),
                action: { kind: 'list.update', list: 'gaps', id: gap.id, patch: patch as Record<string, unknown> },
              },
              () => {
                setRows(rows.map((x) => (x.id === gap.id ? { ...x, ...patch } : x)));
                toast.success('Gap updated');
              },
              statusMove ? 'close or reopen gap' : 'edit gap',
            );
          } else {
            const id = `GAP-${String(rows.length + pendingAdds.length + 1).padStart(3, '0')}`;
            const gap: Gap = { ...(v as unknown as Gap), title: v.title || 'Untitled gap', id, actions: [], createdAt: today() };
            withApproval(
              {
                taskId: 'add-or-edit-a-gap',
                target: `gap:${gap.id}`,
                title: `New gap: ${gap.title}`,
                changes: [{ label: 'Title', to: gap.title }, { label: 'Department', to: gap.department || '—' }, { label: 'Severity', to: gap.severity || '—' }],
                action: { kind: 'list.add', list: 'gaps', item: gap as unknown as { id: string } },
              },
              () => {
                setRows([...rows, gap]);
                toast.success('Gap added');
              },
              'add gap',
            );
          }
        }}
      />
      <GapDrawer gapId={openId} onClose={() => setOpenId(null)} onEdit={(g) => { setOpenId(null); setForm({ mode: 'edit', gap: g }); }} />
    </PageBody>
  );
}

/* ====================================================================== Risk Register */

const RISK_FIELDS = [
  { key: 'title', label: 'Title', required: true },
  { key: 'category', label: 'Category', options: RISK_CATEGORIES },
  { key: 'severity', label: 'Severity', options: SEVERITIES },
  { key: 'remediation', label: 'Remediation', textarea: true },
  { key: 'status', label: 'Status', options: ['Open', 'In Remediation', 'Closed'] },
  { key: 'owner', label: 'Owner' },
];

function RiskDrawer({ riskId, onClose, onEdit }: { riskId: string | null; onClose: () => void; onEdit: (r: Risk) => void }) {
  const risk = useApp((s) => s.records.risks.find((x) => x.id === riskId));
  if (!risk) return null;
  return (
    <Drawer
      open
      title={`${risk.id} · ${risk.title}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button data-action="risk.register.risk.openEdit" onClick={() => onEdit(risk)}>Edit Risk</Button>
        </>
      }
    >
      <PendingBadge target={`risk:${risk.id}`} className="mb-3" />
      <dl className="grid grid-cols-2 gap-3 text-xs">
        {[['Category', risk.category], ['Severity', risk.severity], ['Status', risk.status], ['Owner', risk.owner], ['Remediation', risk.remediation]].map(([k, v]) => (
          <div key={k}>
            <dt className="text-[10px] font-medium tracking-wide text-muted uppercase">{k}</dt>
            <dd className="mt-0.5 text-head">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Risk actions</div>
      <ActionList list="risks" recordId={risk.id} actions={risk.actions ?? []} task="mark-a-risk-action-completed" label={risk.id} />
    </Drawer>
  );
}

export function RisksPage() {
  usePage('Risk Register', 'Risk identification & tracking');
  const rows = useApp((s) => s.records.risks);
  const pendingAdds = usePendingAdds<Risk>('risks');
  const r = useAuth((s) => s.role);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sev, setSev] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState<null | { mode: 'add' } | { mode: 'edit'; risk: Risk }>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = rows.filter((x) => `${x.id} ${x.title} ${x.owner}`.toLowerCase().includes(q.toLowerCase()) && (!cat || x.category === cat) && (!sev || x.severity === sev) && (!status || x.status === status));
  const task = 'add-or-edit-a-risk';
  return (
    <PageBody>
      <div className="mb-4 flex justify-end">
        <Button
          data-action="risk.register.risk.save"
          onClick={() => {
            if (modeFor(r, 'risk.register.risk.save') === 'denied') return showForbidden('add risk');
            setForm({ mode: 'add' });
          }}
        >
          <Plus size={14} /> Add Risk
        </Button>
      </div>
      <KpiStrip
        items={[
          { label: 'Total', value: rows.length },
          { label: 'Critical', value: rows.filter((x) => x.severity === 'Critical').length, tone: 'danger' },
          { label: 'High', value: rows.filter((x) => x.severity === 'High').length, tone: 'warn' },
          { label: 'In Remediation', value: rows.filter((x) => x.status === 'In Remediation').length, tone: 'primary' },
          { label: 'Closed', value: rows.filter((x) => x.status === 'Closed').length, tone: 'ok' },
        ]}
      />
      <div className="mt-6 mb-3 flex flex-wrap items-center gap-2">
        <SearchInput data-action="risk.register.search" placeholder="Search by ID, title or owner..." value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
        <FilterSelect data-action="risk.register.filterCategory" label="Category" options={RISK_CATEGORIES} value={cat} onChange={setCat} />
        <FilterSelect data-action="risk.register.filterSeverity" label="Severity" options={SEVERITIES} value={sev} onChange={setSev} />
        <FilterSelect data-action="risk.register.filterStatus" label="Status" options={['Open', 'In Remediation', 'Closed']} value={status} onChange={setStatus} />
        <Count shown={shown.length} total={rows.length} />
      </div>
      <Table head={['Risk ID', 'Title', 'Category', 'Severity', 'Remediation', 'Status']}>
        {pendingAdds.map(({ req, item: risk }) => (
          <tr key={req.id} className="opacity-70">
            <td className="font-mono text-[11px] text-muted">New</td>
            <td className="font-medium text-head">
              <span className="inline-flex items-center gap-2">
                {risk.title} <PendingBadge target={req.target} />
              </span>
            </td>
            <td>{risk.category}</td>
            <td className={clsx('font-medium', severityColor[risk.severity])}>{risk.severity}</td>
            <td>{risk.remediation}</td>
            <td>{risk.status}</td>
          </tr>
        ))}
        {shown.map((x) => (
          <tr key={x.id} className="cursor-pointer hover:bg-soft/50" onClick={() => setOpenId(x.id)}>
            <td className="font-mono text-[11px] text-muted">{x.id}</td>
            <td className="font-medium text-head">
              <span className="inline-flex flex-wrap items-center gap-2">
                {x.title} <PendingBadge target={`risk:${x.id}`} />
              </span>
            </td>
            <td>{x.category}</td>
            <td className={clsx('font-medium', severityColor[x.severity])}>{x.severity}</td>
            <td>{x.remediation}</td>
            <td>{x.status}</td>
          </tr>
        ))}
        {!shown.length && !pendingAdds.length && (
          <EmptyRow cols={6}>
            <ShieldAlert size={22} className="mx-auto mb-2" />
            No risks recorded yet.
          </EmptyRow>
        )}
      </Table>
      <FormModal
        open={!!form}
        title={form?.mode === 'edit' ? `Edit ${form.risk.id}` : 'Add risk'}
        submitLabel={submitLabel(r, task, form?.mode === 'edit' ? 'Save' : 'Add Risk')}
        actionId="risk.register.risk.save"
        fields={RISK_FIELDS}
        initial={form?.mode === 'edit' ? { title: form.risk.title, category: form.risk.category, severity: form.risk.severity, remediation: form.risk.remediation, status: form.risk.status, owner: form.risk.owner } : undefined}
        onClose={() => setForm(null)}
        onSubmit={(v) => {
          setForm(null);
          if (form?.mode === 'edit') {
            const risk = form.risk;
            const patch = v as Partial<Risk>;
            withApproval(
              {
                taskId: task, target: `risk:${risk.id}`, title: `Edit ${risk.id} · ${risk.title}`,
                changes: diff(risk, patch, { title: 'Title', category: 'Category', severity: 'Severity', remediation: 'Remediation', status: 'Status', owner: 'Owner' }),
                action: { kind: 'list.update', list: 'risks', id: risk.id, patch: patch as Record<string, unknown> },
              },
              () => {
                useApp.getState().setRecords({ risks: rows.map((x) => (x.id === risk.id ? { ...x, ...patch } : x)) });
                toast.success('Risk updated');
              },
              'edit risk',
            );
            return;
          }
          const id = `RSK-${String(rows.length + pendingAdds.length + 1).padStart(3, '0')}`;
          const risk: Risk = { id, title: v.title || 'Untitled risk', category: v.category!, severity: v.severity as Severity, remediation: v.remediation || '—', status: (v.status as Risk['status']) || 'Open', owner: v.owner || '—', actions: seedActions(id, v.owner || '—') };
          withApproval(
            {
              taskId: task, target: `risk:${risk.id}`, title: `New risk: ${risk.title}`,
              changes: [{ label: 'Title', to: risk.title }, { label: 'Category', to: risk.category || '—' }, { label: 'Severity', to: risk.severity || '—' }],
              action: { kind: 'list.add', list: 'risks', item: risk as unknown as { id: string } },
            },
            () => {
              useApp.getState().setRecords({ risks: [...rows, risk] });
              toast.success('Risk added');
            },
            'add risk',
          );
        }}
      />
      <RiskDrawer riskId={openId} onClose={() => setOpenId(null)} onEdit={(x) => { setOpenId(null); setForm({ mode: 'edit', risk: x }); }} />
    </PageBody>
  );
}
