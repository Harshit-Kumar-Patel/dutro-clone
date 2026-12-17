import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Avatar, Bar, Card, ComingSoon, PageBody, SectionLabel, Table } from '../../components/ui';
import { usePage } from '../../store/ui';
import { useAwaitingMe } from '../../approvals/store';
import { ReviewQueue } from '../../approvals/ReviewQueue';
import { useApp } from '../../store/app';
import { FEED, significanceBorder } from '../../mock/records';
import { questionnaireProgress } from '../../mock/questionnaire';
import { vendorAssessment } from '../../lib/vendorRisk';
import { useCompany } from '../../store/app';
import { relTime } from '../../lib/util';

function Tile({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub: string; tone?: string }) {
  return (
    <div className="px-6 py-6 text-center">
      <div className="text-[11px] font-medium tracking-[0.06em] text-head uppercase">{label}</div>
      <div className={clsx('my-2 text-3xl font-semibold', tone ?? 'text-head')}>{value}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}

export function FeedRow({ f }: { f: (typeof FEED)[number] }) {
  return (
    <div className={clsx('flex gap-3 border-b border-l-[3px] border-b-hair bg-card px-4 py-3', significanceBorder[f.significance])}>
      <Avatar name={f.actor} size={28} />
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold tracking-wider text-muted">{f.stream}</div>
        <div className="mt-0.5 text-[13px] text-head">{f.text}</div>
      </div>
      <span className="shrink-0 text-[11px] text-muted">{relTime(f.at)}</span>
    </div>
  );
}

export function DashboardPage() {
  usePage('Governance Overview', 'Strategic privacy analysis');
  const { companyId } = useParams();
  const lastCompanyId = useApp((s) => s.lastCompanyId);
  const pendingApprovals = useAwaitingMe(lastCompanyId).length;
  const controls = useApp((s) => s.records.controls);
  const compliant = controls.filter((c) => c.status === 'Compliant').length;
  const GAPS = useApp((s) => s.records.gaps);
  const VENDORS = useApp((s) => s.records.vendors);
  const BUSINESS_PROCESSES = useApp((s) => s.processes);
  const DEPARTMENTS = useApp((s) => s.records.departments);
  const evidence = useApp((s) => s.records.evidenceItems);
  const EVIDENCE_KPIS = { total: evidence.length, verified: evidence.filter((e) => e.status === 'Verified').length, pending: evidence.filter((e) => e.status === 'Pending verification' || e.status === 'In review').length };
  const risks = useApp((s) => s.records.risks);
  const openRisks = risks.filter((r) => r.status !== 'Closed');
  const pias = useApp((s) => s.records.pias);
  const activity = useApp((s) => s.records.activity ?? []);
  const entities = useApp((s) => s.records.legalEntities);
  const company = useCompany(companyId ?? '');
  const feed = [...activity, ...FEED].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  // Company: the 7 company details plus at least one legal entity and one department.
  const companyFields = [...Object.values(company?.details ?? {}).map((v) => !!v && v !== '—'), entities.length > 0, DEPARTMENTS.length > 0];
  const companyFilled = companyFields.filter(Boolean).length;
  // Department: average share of each department's privacy questionnaire that is answered.
  const deptPct = DEPARTMENTS.length ? Math.round((DEPARTMENTS.reduce((n, d) => { const p = questionnaireProgress(d.id, d.type); return n + (p.total ? p.answered / p.total : 0); }, 0) / DEPARTMENTS.length) * 100) : 0;
  const tone = (pct: number) => (pct >= 80 ? { color: 'bg-ok', text: 'text-ok' } : pct >= 40 ? { color: 'bg-warn', text: 'text-warn' } : { color: 'bg-danger', text: 'text-danger' });
  const companyPct = Math.round((companyFilled / companyFields.length) * 100);
  const vendorStats = VENDORS.map(vendorAssessment);
  const assessedPct = VENDORS.length ? Math.round((vendorStats.filter((v) => v.assessed).length / VENDORS.length) * 100) : 0;
  const now = Date.now();
  const expiring = evidence.filter((e) => e.expiry && new Date(e.expiry).getTime() > now && new Date(e.expiry).getTime() - now <= 30 * 864e5).length;
  const expired = evidence.filter((e) => e.expiry && new Date(e.expiry).getTime() < now).length;
  const openGaps = GAPS.filter((g) => g.status !== 'Closed');
  const sevs = ['Critical', 'High', 'Medium', 'Low'] as const;
  const sources = ['Business Process', 'VPA', 'Discovery', 'Website'] as const;
  const gapCount = (src?: string, sev?: string) => GAPS.filter((g) => (!src || g.source === src) && (!sev || g.severity === sev)).length;

  return (
    <PageBody>
      <div className="grid grid-cols-2 divide-x divide-hair border-y border-hair md:grid-cols-4">
        <Tile label="PCF Compliant" value={`${controls.length ? Math.round((compliant / controls.length) * 100) : 0}%`} sub={`${compliant} of ${controls.length} controls`} />
        <Tile label="Open Gaps" value={openGaps.length} sub={`${openGaps.filter((g) => g.severity === 'Critical').length} critical`} tone="text-danger" />
        <Tile label="Open Risks" value={openRisks.length} sub={risks.length ? `${openRisks.filter((r) => r.severity === 'Critical').length} critical` : 'No risks recorded'} />
        <Tile label="Pending Approvals" value={pendingApprovals} sub="Awaiting your review" />
      </div>

      <SectionLabel>Reviews</SectionLabel>
      <ReviewQueue companyId={lastCompanyId} />

      <SectionLabel>Module completion</SectionLabel>
      <div className="grid grid-cols-2 divide-x divide-hair border-y border-hair md:grid-cols-4">
        {[
          { label: 'Company', pct: companyPct, sub: `${companyFilled} of ${companyFields.length} fields filled`, ...tone(companyPct) },
          { label: 'Department', pct: deptPct, sub: `${DEPARTMENTS.length} depts tracked`, ...tone(deptPct) },
        ].map((m) => (
          <div key={m.label} className="px-6 py-6">
            <div className="text-[11px] font-medium tracking-[0.06em] text-head uppercase">{m.label}</div>
            <Bar value={m.pct} color={m.color} className="my-3 max-w-[125px]" />
            <span className={clsx('text-2xl font-semibold', m.text)}>{m.pct}%</span> <span className="text-xs text-muted">{m.sub}</span>
          </div>
        ))}
        {['Risk', 'Trust'].map((l) => (
          <div key={l} className="px-6 py-6">
            <div className="text-[11px] font-medium tracking-[0.06em] text-head uppercase">{l}</div>
            <Bar value={0} className="my-3 max-w-[125px]" />
            <span className="text-2xl text-muted">—</span> <span className="ml-8 text-xs text-muted">Coming soon</span>
          </div>
        ))}
      </div>

      <SectionLabel
        right={
          <Link data-action="company.dashboard.complianceLog.open" to={`/c/${companyId}/compliance-log`} className="text-xs text-primary">
            View all
          </Link>
        }
      >
        Compliance feed
      </SectionLabel>
      <div className="border-t border-hair">
        {feed.map((f) => (
          <FeedRow key={f.id} f={f} />
        ))}
      </div>

      <SectionLabel>Department landscape</SectionLabel>
      <Table head={['Department', 'Processing activities', 'Vendors', 'PIA/DPIA', 'Gaps', 'Risks', 'Evidence']}>
        {DEPARTMENTS.map((d) => (
          <tr key={d.id}>
            <td>
              <Link data-action="company.dashboard.discovery.open" to={`/c/${companyId}/discovery/${d.id}`} className="font-medium text-head hover:text-primary">
                {d.name}
              </Link>
            </td>
            <td>{BUSINESS_PROCESSES.filter((b) => b.department === d.id).length}</td>
            <td>{VENDORS.filter((v) => v.department === d.name).length}</td>
            <td>{pias.filter((p) => BUSINESS_PROCESSES.some((b) => b.id === p.id && b.department === d.id)).length || '—'}</td>
            <td className={clsx(GAPS.some((g) => g.department === d.name && g.status !== 'Closed') && 'font-medium text-warn')}>{GAPS.filter((g) => g.department === d.name && g.status !== 'Closed').length}</td>
            <td>{'—'}</td>
            <td>{evidence.filter((e) => e.folderId === `ef-${d.id}`).length}</td>
          </tr>
        ))}
      </Table>

      <SectionLabel>Gap analysis</SectionLabel>
      <Table head={['', ...sevs, 'Total']}>
        {sources.map((s) => (
          <tr key={s}>
            <td className="font-medium text-head">{s}</td>
            {sevs.map((v) => (
              <td key={v}>{gapCount(s, v)}</td>
            ))}
            <td className="font-semibold">{gapCount(s)}</td>
          </tr>
        ))}
        <tr className="bg-soft/50 font-semibold">
          <td>Total</td>
          {sevs.map((v) => (
            <td key={v}>{gapCount(undefined, v)}</td>
          ))}
          <td>{GAPS.length}</td>
        </tr>
      </Table>

      <SectionLabel>Evidence bank & vendor risk</SectionLabel>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-medium tracking-[0.06em] text-muted uppercase">Evidence bank</div>
            <Link data-action="company.dashboard.evidence.open" to={`/c/${companyId}/evidence`} className="text-xs text-primary">Open</Link>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-3 text-center">
            {(
              [
                ['Total items', EVIDENCE_KPIS.total, 'text-head'],
                ['Pending verification', EVIDENCE_KPIS.pending, 'text-warn'],
                ['Expiring ≤30 days', expiring || '—', 'text-warn'],
                ['Expired', expired || '—', 'text-danger'],
              ] as const
            ).map(([l, v, c]) => (
              <div key={l}>
                <div className={clsx('text-xl font-semibold', v === '—' ? 'text-muted' : c)}>{v}</div>
                <div className="text-[11px] text-muted">{l}</div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-medium tracking-[0.06em] text-muted uppercase">Vendor risk</div>
            <Link data-action="company.dashboard.vendors.open" to={`/c/${companyId}/vendors`} className="text-xs text-primary">Open</Link>
          </div>
          <p className="mt-2 text-xs text-muted">
            {VENDORS.length} vendor record{VENDORS.length === 1 ? '' : 's'} · {assessedPct}% assessed
          </p>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-soft">
            {(['Low', 'Medium', 'High'] as const).map((b) => {
              const n = vendorStats.filter((v) => v.band === b).length;
              return n ? <div key={b} className={b === 'Low' ? 'bg-ok' : b === 'Medium' ? 'bg-warn' : 'bg-danger'} style={{ width: `${(n / VENDORS.length) * 100}%` }} /> : null;
            })}
          </div>
          <div className="mt-3 flex gap-5 text-xs">
            {(['Low', 'Medium', 'High'] as const).map((b) => (
              <span key={b} className="flex items-center gap-1.5">
                <span className={clsx('size-2 rounded-full', b === 'Low' ? 'bg-ok' : b === 'Medium' ? 'bg-warn' : 'bg-danger')} />
                {b} <b className="text-head">{vendorStats.filter((v) => v.band === b).length}</b>
              </span>
            ))}
          </div>
        </Card>
      </div>

      <SectionLabel>Coming soon</SectionLabel>
      <div className="grid gap-4 md:grid-cols-3">
        {['Remediation Progress', 'Pending Actionables', 'Risk Register Status', 'Policy & Audit Readiness', 'Key Deliverables', 'Actions & Next Steps'].map((t, i) => (
          <ComingSoon key={t} title={t}>
            <div className="text-2xl font-semibold text-head">{[42, 12, 7, 68, 5, 9][i]}{i === 0 || i === 3 ? '%' : ''}</div>
            <Bar value={[42, 30, 55, 68, 20, 40][i]!} className="mt-3" />
            <div className="mt-2 text-[11px] text-muted">Sample figures</div>
          </ComingSoon>
        ))}
      </div>
    </PageBody>
  );
}
