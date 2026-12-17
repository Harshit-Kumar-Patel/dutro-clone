import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Copy, Download, Globe2, History, Languages, Loader2, Palette, Plus, Save, Sparkles, Settings2, ShieldCheck } from 'lucide-react';
import { Button, Card, Drawer, EmptyRow, Field, FilterSelect, FormModal, Heading, IconButton, Input, Modal, PageBody, Pill, SearchInput, Segmented, Select, Table, Tabs, Textarea } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import type { ShellContext } from '../../layouts/AppShell';
import { useApp, type Release } from '../../store/app';
import { useAuth } from '../../auth/useAuth';
import { approvalMode } from '../../auth/permissions';
import { withApproval } from '../../approvals/run';
import { PendingBadge } from '../../approvals/PendingBadge';
import { CONSENT_SERIES, COOKIES, type CookieRow, COOKIE_DOMAINS, DOMAINS, LEDGER, POLICY_LANGUAGES, PROVIDERS, SCANS, TEST_RUNS } from '../../mock/consent';
import { fmtDate, rng } from '../../lib/util';
import { usePersisted } from '../../lib/persisted';
import { POLICY_TEXT, RTL, policyHtml } from '../../lib/cookiePolicy';
import { downloadBlob, exportCsv, exportJson } from '../../lib/files';

const useDomain = () => useOutletContext<ShellContext>().cookieDomain;

/* ---------------- Dashboard ---------------- */
function ConsentChart({ days }: { days: number }) {
  const data = useMemo(() => {
    const r = rng(days);
    return Array.from({ length: Math.min(days, 30) }, () => CONSENT_SERIES.map((_, i) => Math.round(r() * (i === 0 ? 40 : i === 1 ? 18 : 8))));
  }, [days]);
  const max = Math.max(...data.map((d) => d.reduce((a, b) => a + b, 0)));
  const w = 760;
  const h = 220;
  const bw = w / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${h + 20}`} className="w-full">
      {[0, 0.5, 1].map((t) => (
        <line key={t} x1={0} x2={w} y1={h - t * h} y2={h - t * h} stroke="var(--c-hair)" />
      ))}
      {data.map((d, i) => {
        let y = h;
        return (
          <g key={i}>
            {d.map((v, s) => {
              const bh = (v / max) * (h - 10);
              y -= bh;
              return <rect key={s} x={i * bw + 3} y={y} width={bw - 6} height={bh} fill={CONSENT_SERIES[s]!.color} rx={1} />;
            })}
          </g>
        );
      })}
      <text x={0} y={h + 16} fontSize={10} fill="var(--c-muted)">
        {days} days ago
      </text>
      <text x={w} y={h + 16} fontSize={10} fill="var(--c-muted)" textAnchor="end">
        Today
      </text>
    </svg>
  );
}

export function CookieDashboard() {
  usePage('Dashboard', 'Cookie consent overview');
  const domain = useDomain();
  const [range, setRange] = useState<'7' | '30' | '90'>('30');
  const scale = Number(range) / 30;
  return (
    <PageBody>
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-head">Dashboard</h2>
            <p className="mt-1 text-xs text-muted">Consent activity and release readiness for {domain}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Segmented accent="cookie" value={range} onChange={setRange} options={[{ key: '7', label: '7D' }, { key: '30', label: '30D' }, { key: '90', label: '90D' }]} />
            <FilterSelect label="Domains · 1 selected" options={COOKIE_DOMAINS} value="" onChange={() => { }} className="w-52" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 divide-x divide-hair rounded-sm border border-hair md:grid-cols-5">
          {[
            ['Consent receipts', Math.round(1240 * scale), 'Distinct receipts with events in this period'],
            ['Active grants', Math.round(812 * scale), 'Unexpired receipts granting an optional category'],
            ['Denied or withdrawn', Math.round(301 * scale), 'Unexpired receipts with no optional grant'],
            ['Average grant rate', '65%', 'Mean optional-category rate'],
            ['Reject all responses', Math.round(188 * scale), 'Initial Reject All decisions in this period'],
          ].map(([l, v, s]) => (
            <div key={l as string} className="p-4">
              <div className="text-xs text-head">{l}</div>
              <div className="my-2 text-xl font-semibold text-head">{v}</div>
              <div className="text-[11px] text-muted">{s}</div>
            </div>
          ))}
        </div>
        <Card className="mt-6 p-5">
          <div className="mb-3 text-[13px] font-semibold text-head">Consent responses</div>
          <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1">
            {CONSENT_SERIES.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5 text-[11px] text-ink">
                <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} /> {s.key}
              </span>
            ))}
          </div>
          <ConsentChart days={Number(range)} />
        </Card>
      </Card>
    </PageBody>
  );
}

/* ---------------- Scans ---------------- */
export function CookieScans() {
  usePage('Scans', 'Discover cookies and trackers');
  const domain = useDomain();
  const [scans, setScans] = usePersisted('cookie-scans', SCANS);
  const [inventory] = usePersisted<CookieRow[]>('cookie-inventory', COOKIES);
  const [running, setRunning] = useState(false);
  const start = () => {
    setRunning(true);
    setTimeout(() => {
      setRunning(false);
      const found = inventory.length;
      const fresh = inventory.filter((c) => c.review !== 'Reviewed').length;
      setScans((list) => [{ id: `s${Date.now()}`, domain, startedAt: new Date().toISOString(), pages: 37, found, newItems: fresh, status: 'Completed' }, ...list]);
      toast.success('Scan complete', `${domain}: ${found} items found, ${fresh ? `${fresh} need review in Inventory` : 'nothing new'}.`);
    }, 2500);
  };
  return (
    <PageBody>
      <Heading title="Scans" sub="Crawl a domain to discover cookies, storage and pixels." actions={<Button variant="cookie" data-action="cookie.scans.scan.start" onClick={() => withApproval({ actionId: 'cookie.scans.scan.start', kind: 'agent', target: `cookie-scan:${domain}`, title: `Run cookie scan on ${domain}`, changes: [], action: { kind: 'pass.grant' } }, start, 'run cookie scan')} disabled={running}>{running ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} {running ? 'Scanning...' : 'New scan'}</Button>} />
      <div className="mb-6 grid grid-cols-3 gap-3">
        {[['Last scan', fmtDate(scans[0]!.startedAt)], ['Items found', scans[0]!.found], ['New since last scan', scans[0]!.newItems]].map(([l, v]) => (
          <Card key={l as string} className="p-4">
            <div className="text-[11px] text-muted">{l}</div>
            <div className="mt-1 text-lg font-semibold text-head">{v}</div>
          </Card>
        ))}
      </div>
      <Table head={['Domain', 'Started', 'Pages', 'Found', 'New', 'Status']}>
        {scans.map((s) => (
          <tr key={s.id}>
            <td className="font-medium text-head">{s.domain}</td>
            <td>{fmtDate(s.startedAt)}</td>
            <td>{s.pages}</td>
            <td>{s.found}</td>
            <td>{s.newItems}</td>
            <td>
              <Pill tone={s.status === 'Completed' ? 'green' : 'red'}>{s.status}</Pill>
            </td>
          </tr>
        ))}
      </Table>
    </PageBody>
  );
}

/* ---------------- Inventory ---------------- */
export function CookieInventory() {
  usePage('Inventory', 'Cookies & providers');
  const [tab, setTab] = useState<'cookies' | 'other' | 'providers' | 'categories'>('cookies');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [rows, setRows] = usePersisted<CookieRow[]>('cookie-inventory', COOKIES);
  const [adding, setAdding] = useState(false);
  const cats = ['Strictly necessary', 'Functional', 'Analytics', 'Marketing'] as const;
  const shown = rows.filter((c) => (tab === 'cookies' ? c.type === 'Cookie' : c.type !== 'Cookie') && c.name.toLowerCase().includes(q.toLowerCase()) && (!cat || c.category === cat));
  return (
    <PageBody wide>
      <Heading
        title="Cookies & providers"
        actions={
          <>
            <Button variant="outline" data-action="cookie.inventory.saveDraft" onClick={() => withApproval({ actionId: 'cookie.inventory.saveDraft', kind: 'data', target: 'cookie-inv:draft', title: 'Save cookie inventory draft', changes: [], action: { kind: 'pass.grant' } }, () => toast.success('Draft saved'), 'save cookie draft')}>
              <Save size={13} /> Save Draft
            </Button>
            <Button
              variant="cookie"
              data-action="cookie.inventory.addCookie"
              onClick={() => setAdding(true)}
            >
              <Plus size={13} /> Add Cookie
            </Button>
          </>
        }
      />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'cookies', label: 'Cookies' }, { key: 'other', label: 'Other Tracking Technologies' }, { key: 'providers', label: 'Providers' }, { key: 'categories', label: 'Categories' }]} />
      <div className="mt-5">
        {(tab === 'cookies' || tab === 'other') && (
          <>
            <div className="mb-3 flex gap-2 items-center">
              <SearchInput placeholder="Search by name..." value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
              <FilterSelect label="Category" options={cats} value={cat} onChange={setCat} />
            </div>
            <Table head={['Name', 'Type', 'Provider', 'Category', 'Duration', 'Purpose', 'Review', 'Actions']}>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono text-[11px] text-head">{c.name}</td>
                  <td>{c.type}</td>
                  <td>{c.provider}</td>
                  <td>{c.category}</td>
                  <td>{c.duration}</td>
                  <td className="text-muted">{c.purpose}</td>
                  <td>
                    <Pill tone={c.review === 'Reviewed' ? 'green' : 'amber'}>{c.review}</Pill>
                  </td>
                  <td>
                    <Button size="sm" variant="outline" data-action="cookie.inventory.review" onClick={() => withApproval({ actionId: 'cookie.inventory.review', kind: 'data', target: `cookie-rev:${c.id}`, title: `Mark cookie ${c.name} reviewed`, changes: [], action: { kind: 'pass.grant' } }, () => setRows(rows.map((r) => (r.id === c.id ? { ...r, review: 'Reviewed' } : r))), 'review cookie')} disabled={c.review === 'Reviewed'}>
                      Mark reviewed
                    </Button>
                  </td>
                </tr>
              ))}
              {!shown.length && <EmptyRow cols={8}>Nothing found.</EmptyRow>}
            </Table>
          </>
        )}
        {tab === 'providers' && (
          <Table head={['Provider', 'Items', 'Country']}>
            {PROVIDERS.map((p) => (
              <tr key={p.name}>
                <td className="font-medium text-head">{p.name}</td>
                <td>{p.cookies}</td>
                <td>{p.country}</td>
              </tr>
            ))}
          </Table>
        )}
        {tab === 'categories' && (
          <Table head={['Category', 'Items', 'Consent required']}>
            {cats.map((c) => (
              <tr key={c}>
                <td className="font-medium text-head">{c}</td>
                <td>{rows.filter((r) => r.category === c).length}</td>
                <td>{c === 'Strictly necessary' ? 'No' : 'Yes'}</td>
              </tr>
            ))}
          </Table>
        )}
      </div>
      <FormModal
        open={adding}
        title="Add Cookie"
        submitLabel="Add Cookie"
        fields={[
          { key: 'name', label: 'Name', required: true, placeholder: 'e.g. _session' },
          { key: 'type', label: 'Type', options: ['Cookie', 'Local storage', 'Pixel'] },
          { key: 'provider', label: 'Provider', required: true, placeholder: 'First party' },
          { key: 'category', label: 'Category', required: true, options: cats },
          { key: 'duration', label: 'Duration', placeholder: 'Session, 30 days, 13 months...' },
          { key: 'purpose', label: 'Purpose', textarea: true, required: true },
        ]}
        validate={(v) => (rows.some((c) => c.name === v.name) ? { name: 'A cookie with that name already exists.' } : ({} as Record<string, string>))}
        onClose={() => setAdding(false)}
        onSubmit={(v) => {
          setRows([...rows, { id: `ck${Date.now()}`, name: v.name!, type: v.type as CookieRow['type'], provider: v.provider!, category: v.category as CookieRow['category'], duration: v.duration || 'Session', purpose: v.purpose!, review: 'Needs review' }]);
          if (v.type !== 'Cookie') setTab('other');
          setAdding(false);
          toast.success('Cookie added', `${v.name} needs review before publishing.`);
        }}
      />
    </PageBody>
  );
}

/* ---------------- Consent testing ---------------- */
export function CookieTesting() {
  usePage('Consent testing', 'Consent validation');
  const domain = useDomain();
  const [runs, setRuns] = usePersisted('cookie-test-runs', TEST_RUNS);
  const [running, setRunning] = useState(false);
  return (
    <PageBody>
      <Heading
        title="Consent Validation"
        sub="Check that the banner actually blocks trackers until consent is given."
        actions={
          <Button
            variant="cookie"
            data-action="cookie.testing.run"
            disabled={running}
            onClick={() => {
              setRunning(true);
              setTimeout(() => {
                setRunning(false);
                setRuns([{ id: `t${Date.now()}`, name: 'Reject all blocks marketing', domain, at: new Date().toISOString(), result: 'Passed' }, ...runs]);
              }, 2000);
            }}
          >
            {running ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} {running ? 'Running...' : 'New test'}
          </Button>
        }
      />
      <Table head={['Test', 'Domain', 'Run at', 'Result']}>
        {runs.map((t) => (
          <tr key={t.id}>
            <td className="font-medium text-head">{t.name}</td>
            <td>{t.domain}</td>
            <td>{fmtDate(t.at)}</td>
            <td>
              <Pill tone={t.result === 'Passed' ? 'green' : 'red'}>{t.result}</Pill>
            </td>
          </tr>
        ))}
      </Table>
    </PageBody>
  );
}

/* ---------------- Banner design ---------------- */
interface BannerDraft {
  title: string;
  message: string;
  layout: 'box' | 'bar';
  color: string;
  accept: string;
  reject: string;
  prefs: string;
}

const BANNER_STEPS = ['Content', 'Layout', 'Buttons', 'Review'] as const;

function BannerPreview({ d }: { d: BannerDraft }) {
  return (
    <div className={clsx('absolute border border-hair bg-card p-4 shadow-lg', d.layout === 'box' ? 'bottom-4 left-4 w-80 rounded-md' : 'right-0 bottom-0 left-0')}>
      <div className="text-[13px] font-semibold text-head">{d.title}</div>
      <p className="mt-1 text-[11px] text-muted">{d.message}</p>
      <div className="mt-3 flex gap-2">
        <button className="rounded-sm px-3 py-1.5 text-[11px] font-semibold text-white" style={{ background: d.color }}>
          {d.accept}
        </button>
        <button className="rounded-sm border px-3 py-1.5 text-[11px] font-semibold" style={{ borderColor: d.color, color: d.color }}>
          {d.reject}
        </button>
        <button className="px-2 text-[11px] text-muted underline">{d.prefs}</button>
      </div>
    </div>
  );
}

function BannerStepper({ open, initial, onClose, onSave }: { open: boolean; initial: BannerDraft; onClose: () => void; onSave: (d: BannerDraft) => void }) {
  const [step, setStep] = useState(0);
  const [d, setD] = useState(initial);
  useEffect(() => {
    if (open) {
      setStep(0);
      setD(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = <K extends keyof BannerDraft>(k: K, v: BannerDraft[K]) => setD({ ...d, [k]: v });
  const stepValid = step !== 0 || Boolean(d.title.trim() && d.message.trim());
  const last = step === BANNER_STEPS.length - 1;
  return (
    <Modal
      open={open}
      title="Edit draft"
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button variant="outline" onClick={step === 0 ? onClose : () => setStep(step - 1)}>
            {step === 0 ? 'Cancel' : 'Back'}
          </Button>
          <Button variant="cookie" data-action={last ? 'cookie.banner.save' : undefined} disabled={!stepValid} onClick={() => (last ? onSave(d) : setStep(step + 1))}>
            {last ? 'Save draft' : 'Next'}
          </Button>
        </>
      }
    >
      <ol className="mb-2 flex items-center gap-2" aria-label="Steps">
        {BANNER_STEPS.map((name, i) => (
          <li key={name} className="flex flex-1 items-center gap-2">
            <span className={clsx('grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold', i < step ? 'bg-ok text-white' : i === step ? 'bg-cookie text-white' : 'bg-soft text-muted')}>{i < step ? '✓' : i + 1}</span>
            <span className={clsx('text-[11px]', i === step ? 'font-semibold text-head' : 'text-muted')} aria-current={i === step ? 'step' : undefined}>
              {name}
            </span>
            {i < BANNER_STEPS.length - 1 && <span className="h-px flex-1 bg-hair" />}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <>
          <Field label="Title">
            <Input value={d.title} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Message">
            <Textarea value={d.message} onChange={(e) => set('message', e.target.value)} />
          </Field>
          {!stepValid && <p className="text-[11px] text-danger">Title and message are required.</p>}
        </>
      )}
      {step === 1 && (
        <>
          <Field label="Layout">
            <Segmented accent="cookie" value={d.layout} onChange={(v) => set('layout', v)} options={[{ key: 'box', label: 'Box' }, { key: 'bar', label: 'Bar' }]} />
          </Field>
          <Field label="Accent colour">
            <input type="color" value={d.color} onChange={(e) => set('color', e.target.value)} className="block h-8 w-full rounded-sm border border-line" />
          </Field>
        </>
      )}
      {step === 2 && (
        <>
          <Field label="Accept button">
            <Input value={d.accept} onChange={(e) => set('accept', e.target.value)} />
          </Field>
          <Field label="Reject button">
            <Input value={d.reject} onChange={(e) => set('reject', e.target.value)} />
          </Field>
          <Field label="Preferences link">
            <Input value={d.prefs} onChange={(e) => set('prefs', e.target.value)} />
          </Field>
        </>
      )}
      {step === 3 && (
        <div className="relative h-56 overflow-hidden rounded-sm border border-hair bg-soft">
          <BannerPreview d={d} />
        </div>
      )}
    </Modal>
  );
}

const BANNER_TEMPLATES: { name: string; note: string; draft: BannerDraft }[] = [
  { name: 'Minimal box', note: 'Small bottom-left card with equal-weight buttons', draft: { title: 'Cookies on this site', message: 'We use cookies to run this site. With your consent we also use them to measure and improve it.', layout: 'box', color: '#F28C28', accept: 'Accept all', reject: 'Reject all', prefs: 'Choose' } },
  { name: 'GDPR bottom bar', note: 'Full-width bar, reject as prominent as accept', draft: { title: 'Your privacy choices', message: 'We and our partners use cookies for analytics and marketing only if you agree. You can change your mind at any time.', layout: 'bar', color: '#2563EB', accept: 'Accept all', reject: 'Reject all', prefs: 'Manage preferences' } },
  { name: 'DPDP notice', note: 'India DPDP wording with a clear purpose statement', draft: { title: 'Consent for cookies', message: 'We process your data through cookies for the purposes listed in our notice. Give, refuse or withdraw consent at any time.', layout: 'bar', color: '#16A34A', accept: 'I consent', reject: 'I do not consent', prefs: 'See purposes' } },
  { name: 'Dark compact', note: 'Neutral colours for dark-themed sites', draft: { title: 'We value your privacy', message: 'Cookies help us deliver a better experience. Optional cookies stay off unless you turn them on.', layout: 'box', color: '#111827', accept: 'Allow all', reject: 'Only necessary', prefs: 'Settings' } },
];

export function CookieBanner() {
  usePage('Banner Design', 'Consent banner experience');
  const nav = useNavigate();
  const { companyId } = useParams();
  const [gallery, setGallery] = useState(false);
  const [draft, setDraft] = usePersisted<BannerDraft>('banner-draft', {
    title: 'We value your privacy',
    message: 'We use cookies to run this site and, with your consent, to measure and improve it.',
    layout: 'box',
    color: '#F28C28',
    accept: 'Accept all',
    reject: 'Reject all',
    prefs: 'Preferences',
  });
  const [editing, setEditing] = useState(false);
  return (
    <PageBody>
      <Heading
        title="Banner Design"
        actions={
          <>
            <Button variant="outline" data-action="cookie.banner.openTemplates" onClick={() => setGallery(true)}>
              Start from template
            </Button>
            <Button variant="outline" data-action="cookie.banner.openReleases" onClick={() => nav(`/c/${companyId}/cookie/releases`)}>
              <History size={13} /> View releases
            </Button>
          </>
        }
      />
      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-head">Draft v3</span>
            <Pill tone="grey">Draft</Pill>
          </div>
          <dl className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <dt className="text-muted">Layout</dt>
              <dd className="text-head capitalize">{draft.layout}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">
                <Palette size={11} className="mr-1 inline" />
                Accent
              </dt>
              <dd className="flex items-center gap-1 text-head">
                <span className="h-3 w-3 rounded-sm" style={{ background: draft.color }} /> {draft.color}
              </dd>
            </div>
          </dl>
          <Button variant="cookie" className="w-full" data-action="cookie.banner.save" onClick={() => setEditing(true)}>
            Edit draft
          </Button>
        </Card>
        <Card className="relative min-h-[360px] overflow-hidden bg-soft">
          <div className="p-6 text-[11px] text-muted">Preview · {draft.layout === 'box' ? 'bottom-left box' : 'bottom bar'}</div>
          <BannerPreview d={draft} />
        </Card>
      </div>
      <Modal open={gallery} onClose={() => setGallery(false)} title="Start from template" width={640}>
        <p className="mb-3 text-xs text-muted">Replaces the current draft's layout, colour and wording. You can edit everything afterwards.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {BANNER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.name}
              data-action="cookie.banner.applyTemplate"
              onClick={() => {
                setDraft(tpl.draft);
                setGallery(false);
                toast.success('Template applied', `${tpl.name}. The draft is saved; publish it from Releases.`);
              }}
              className="rounded-md border border-hair p-3 text-left hover:border-cookie"
            >
              <div className="relative h-28 overflow-hidden rounded-sm bg-soft">
                <div className={clsx('absolute bg-card p-2 shadow', tpl.draft.layout === 'box' ? 'bottom-2 left-2 w-32 rounded-sm' : 'right-0 bottom-0 left-0')}>
                  <div className="text-[9px] font-semibold text-head">{tpl.draft.title}</div>
                  <div className="mt-1 flex gap-1">
                    <span className="rounded-sm px-1.5 py-0.5 text-[8px] text-white" style={{ background: tpl.draft.color }}>{tpl.draft.accept}</span>
                    <span className="rounded-sm border border-hair px-1.5 py-0.5 text-[8px]">{tpl.draft.reject}</span>
                  </div>
                </div>
              </div>
              <div className="mt-2 text-[13px] font-semibold text-head">{tpl.name}</div>
              <div className="text-[11px] text-muted">{tpl.note}</div>
            </button>
          ))}
        </div>
      </Modal>
      <BannerStepper
        open={editing}
        initial={draft}
        onClose={() => setEditing(false)}
        onSave={(d) => {
          setEditing(false);
          withApproval(
            { actionId: 'cookie.banner.save', kind: 'data', target: 'cookie-banner:draft', title: 'Save cookie banner draft', changes: [], action: { kind: 'pass.grant' } },
            () => {
              setDraft(d);
              toast.success('Draft saved', 'Submit it from Delivery > Releases when ready.');
            },
            'save cookie banner',
          );
        }}
      />
    </PageBody>
  );
}

/* ---------------- Cookie policy ---------------- */
interface PolicySettings { heading: string; tableLabel: string; translated: string[]; savedAt?: string; mode: 'dutro' | 'own'; url: string }

export function CookiePolicy() {
  usePage('Cookie Policy', 'Policy text shown to visitors');
  const { cookieDomain } = useOutletContext<ShellContext>();
  const [cookies] = usePersisted<CookieRow[]>('cookie-inventory', COOKIES);
  const [saved, setSaved] = usePersisted<PolicySettings>('cookie-policy', { heading: '#232323', tableLabel: 'Cookie', translated: ['en'], mode: 'dutro', url: '' });
  const [lang, setLang] = useState('en');
  const [draft, setDraft] = useState(saved);
  const [translating, setTranslating] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const t = POLICY_TEXT[lang] ?? POLICY_TEXT.en!;
  const ready = draft.translated.includes(lang);
  const site = cookieDomain || 'This website';
  const cats = (Object.keys(t.cats) as CookieRow['category'][]).filter((c) => cookies.some((k) => k.category === c));
  const html = () => policyHtml(lang, site, cookies, { heading: draft.heading, tableLabel: lang === 'en' ? draft.tableLabel : '', date: new Date(saved.savedAt ?? Date.now()).toISOString().slice(0, 10) });
  return (
    <PageBody>
      <Heading
        title="Cookie Policy"
        actions={
          <>
            <Button
              variant="indigo"
              data-action="cookie.policy.translateAi"
              disabled={translating || draft.translated.length === POLICY_LANGUAGES.length}
              onClick={() => {
                setTranslating(true);
                setTimeout(() => {
                  setDraft((d) => ({ ...d, translated: [...POLICY_LANGUAGES] }));
                  setTranslating(false);
                  toast.success('Policy translated', `${POLICY_LANGUAGES.length - draft.translated.length} languages added. Review them, then Save.`);
                }, 900);
              }}
            >
              {translating ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Translate with AI
            </Button>
            <Button variant="outline" data-action="cookie.policy.downloadHtml" disabled={draft.mode !== 'dutro' || !ready} onClick={() => withApproval({ actionId: 'cookie.policy.downloadHtml', kind: 'export', target: `cookie-policy:${lang}`, title: 'Download cookie policy HTML', changes: [], action: { kind: 'pass.grant' } }, () => downloadBlob(new Blob([html()], { type: 'text/html' }), `cookie-policy-${lang}.html`), 'download cookie policy')}>
              <Download size={13} /> Download HTML
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented actionId="cookie.policy.mode" accent="cookie" value={draft.mode} onChange={(m) => setDraft({ ...draft, mode: m })} options={[{ key: 'dutro', label: 'Generated policy' }, { key: 'own', label: 'My own policy' }]} />
        {draft.mode === 'dutro' && (
          <div className="flex flex-wrap items-center gap-1">
            <Languages size={14} className="mr-1 text-muted" />
            {POLICY_LANGUAGES.map((l) => (
              <button
                key={l}
                data-action="cookie.policy.selectLanguage"
                title={draft.translated.includes(l) ? undefined : 'Not translated yet'}
                onClick={() => setLang(l)}
                className={clsx('rounded-sm px-2 py-1 font-mono text-[11px]', lang === l ? 'bg-cookie text-white' : draft.translated.includes(l) ? 'text-head hover:bg-soft' : 'text-muted/60 hover:bg-soft')}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
      {draft.mode === 'dutro' ? (
        <div className="grid gap-4 md:grid-cols-[260px_1fr]">
          <Card className="space-y-3 p-4">
            <div className="text-[13px] font-semibold text-head">Editor</div>
            <label className="block text-[11px] text-head">
              Heading colour
              <input type="color" value={draft.heading} onChange={(e) => setDraft({ ...draft, heading: e.target.value })} className="mt-1 block h-7 w-full" />
            </label>
            <label className="block text-[11px] text-head">
              Table header label (English)
              <Input value={draft.tableLabel} onChange={(e) => setDraft({ ...draft, tableLabel: e.target.value })} className="mt-1" />
            </label>
            <Button
              variant="cookie"
              className="w-full"
              data-action="cookie.policy.save"
              disabled={!dirty}
              onClick={() =>
                withApproval(
                  { actionId: 'cookie.policy.save', kind: 'data', target: 'cookie-policy:draft', title: 'Save cookie policy', changes: [], action: { kind: 'pass.grant' } },
                  () => {
                    setSaved({ ...draft, savedAt: new Date().toISOString() });
                    toast.success('Policy saved', `${draft.translated.length} language${draft.translated.length === 1 ? '' : 's'}`);
                  },
                  'save cookie policy',
                )
              }
            >
              <Save size={13} /> Save
            </Button>
            {dirty && <p className="text-[11px] text-warn">Unsaved changes</p>}
            {saved.savedAt && <p className="text-[11px] text-muted">Saved {fmtDate(saved.savedAt)}</p>}
          </Card>
          <Card className="p-6">
            <div dir={RTL.has(lang) ? 'rtl' : 'ltr'}>
              {!ready ? (
                <div className="py-10 text-center text-xs text-muted">
                  No {lang} version yet. Use Translate with AI to create one.
                </div>
              ) : (
                <>
                  <h3 className="text-base font-semibold" style={{ color: draft.heading }}>{t.title}</h3>
                  <p className="mt-2 text-xs text-head">{t.intro.replace('{site}', site)}</p>
                  <h4 className="mt-4 text-[13px] font-semibold" style={{ color: draft.heading }}>{t.what}</h4>
                  <p className="mt-1 text-xs text-head">{t.whatBody}</p>
                  {cats.map((c) => (
                    <div key={c} className="mt-4">
                      <h4 className="text-[13px] font-semibold" style={{ color: draft.heading }}>{t.cats[c][0]}</h4>
                      <p className="mt-1 mb-2 text-xs text-muted">{t.cats[c][1]}</p>
                      <Table head={[lang === 'en' ? draft.tableLabel || t.cols[0] : t.cols[0], t.cols[1], t.cols[2], t.cols[3]]}>
                        {cookies.filter((k) => k.category === c).map((k) => (
                          <tr key={k.id}>
                            <td className="font-mono text-[11px]">{k.name}</td>
                            <td>{k.provider}</td>
                            <td>{k.purpose}</td>
                            <td>{k.duration}</td>
                          </tr>
                        ))}
                      </Table>
                    </div>
                  ))}
                  <h4 className="mt-4 text-[13px] font-semibold" style={{ color: draft.heading }}>{t.manage}</h4>
                  <p className="mt-1 text-xs text-head">{t.manageBody}</p>
                </>
              )}
            </div>
          </Card>
        </div>
      ) : (
        <Card className="space-y-3 p-6">
          <label className="block text-xs font-semibold text-head">
            Policy URL
            <Input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://www.testcorp.example/cookie-policy" className="mt-1" />
          </label>
          <p className="text-[11px] text-muted">The banner's "Cookie policy" link opens this address.</p>
          <div className="flex gap-2">
            <Button
              variant="cookie"
              data-action="cookie.policy.saveOwn"
              disabled={!dirty}
              onClick={() => {
                if (!/^https:\/\/\S+\.\S+/.test(draft.url)) return toast.error('Check the address', 'Use a full https:// web address.');
                setSaved({ ...draft, savedAt: new Date().toISOString() });
                toast.success('Policy link saved', draft.url);
              }}
            >
              Save
            </Button>
            {saved.url && (
              <Button variant="outline" data-action="cookie.policy.openOwn" onClick={() => window.open(saved.url, '_blank', 'noopener')}>
                Open
              </Button>
            )}
          </div>
        </Card>
      )}
    </PageBody>
  );
}

/* ---------------- Consent ledger ---------------- */
export function CookieLedger() {
  usePage('Consent Ledger', 'Evidence of every consent decision');
  const [type, setType] = useState('');
  const [decision, setDecision] = useState('');
  const [dom, setDom] = useState('');
  const rows = LEDGER.filter((l) => (!type || l.eventType === type) && (!decision || l.decision === decision) && (!dom || l.domain === dom));
  return (
    <PageBody wide>
      <Heading
        title="Consent Ledger"
        actions={
          <>
            <Button variant="outline" data-action="cookie.ledger.export" onClick={() => withApproval({ actionId: 'cookie.ledger.export', kind: 'export', target: 'cookie-ledger:csv', title: 'Export consent ledger CSV', changes: [], action: { kind: 'pass.grant' } }, () => exportCsv('consent-ledger.csv', [['Receipt', 'Event type', 'Decision', 'Domain', 'Time'], ...rows.map((l) => [l.id, l.eventType, l.decision, l.domain, l.at])]), 'export consent ledger')}>
              <Download size={13} /> CSV
            </Button>
            <Button variant="outline" data-action="cookie.ledger.export" onClick={() => withApproval({ actionId: 'cookie.ledger.export', kind: 'export', target: 'cookie-ledger:json', title: 'Export consent ledger JSON', changes: [], action: { kind: 'pass.grant' } }, () => exportJson('consent-ledger.json', rows), 'export consent ledger')}>
              <Download size={13} /> JSON
            </Button>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2 items-center">
        <FilterSelect data-action="cookie.ledger.filterEventType" label="Event type" options={['Initial decision', 'Update', 'Withdrawal', 'Expiry']} value={type} onChange={setType} />
        <FilterSelect data-action="cookie.ledger.filterDecision" label="Decision" options={['Accept all', 'Reject all', 'Custom']} value={decision} onChange={setDecision} />
        <FilterSelect data-action="cookie.ledger.filterDomain" label="Domain" options={COOKIE_DOMAINS} value={dom} onChange={setDom} />
        <Input type="date" className="w-40" />
      </div>
      <Table head={['Receipt', 'Event type', 'Decision', 'Domain', 'Date']}>
        {rows.map((l) => (
          <tr key={l.id}>
            <td className="font-mono text-[11px] text-muted">{l.id}</td>
            <td>{l.eventType}</td>
            <td>
              <Pill tone={l.decision === 'Accept all' ? 'green' : l.decision === 'Reject all' ? 'red' : 'blue'}>{l.decision}</Pill>
            </td>
            <td>{l.domain}</td>
            <td>{new Date(l.at).toLocaleString('en-GB')}</td>
          </tr>
        ))}
        {!rows.length && <EmptyRow cols={5}>No consent events match.</EmptyRow>}
      </Table>
    </PageBody>
  );
}

/* ---------------- Integrations ---------------- */
export function CookieIntegrations() {
  usePage('Integrations', 'Install and connect the banner');
  const domain = useDomain();
  const [gcm, setGcm] = useState(true);
  const [gtm, setGtm] = useState(false);
  const snippet = `<script src="https://cdn.example/consent-loader.js" data-domain="${domain}" data-key="DEMO-KEY-0000"></script>`;
  return (
    <PageBody>
      <Heading title="Integrations" />
      <Card className="p-5">
        <div className="mb-1 text-[13px] font-semibold text-head">Install loader snippet</div>
        <p className="mb-3 text-xs text-muted">Paste this as the first script in the &lt;head&gt; of every page. Placeholder key shown.</p>
        <div className="flex items-start gap-2 rounded-sm bg-[#1c1c1e] p-3 font-mono text-[11px] text-green-300">
          <code className="flex-1 break-all">{snippet}</code>
          <button
            aria-label="Copy"
            data-action="cookie.integrations.copySnippet"
            className="text-white/60 hover:text-white"
            onClick={() => {
              navigator.clipboard?.writeText(snippet);
              toast.success('Snippet copied');
            }}
          >
            <Copy size={14} />
          </button>
        </div>
      </Card>
      {[
        ['Google Consent Mode v2', 'Send consent state to Google tags.', gcm, setGcm],
        ['Google Tag Manager', 'Expose consent events to the dataLayer.', gtm, setGtm],
      ].map(([t, d, on, set]) => (
        <Card key={t as string} className="mt-3 flex items-center justify-between p-5">
          <div>
            <div className="text-[13px] font-semibold text-head">{t as string}</div>
            <div className="text-xs text-muted">{d as string}</div>
          </div>
          <button data-action="cookie.integrations.toggleTag" onClick={() => (set as (v: boolean) => void)(!on)} className={clsx('relative h-5 w-9 rounded-full transition-colors', on ? 'bg-cookie' : 'bg-line')} aria-label={`Toggle ${t}`}>
            <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', on ? 'left-[18px]' : 'left-0.5')} />
          </button>
        </Card>
      ))}
    </PageBody>
  );
}

/* ---------------- Releases ---------------- */
const RELEASE_TASK = 'release-a-cookie-banner-version-submit-approve-publish';

export function CookieReleases() {
  usePage('Releases', 'Review and publish banner versions');
  const rows = useApp((st) => st.records.releases);
  const role = useAuth((st) => st.role);
  const mode = approvalMode(role, RELEASE_TASK);
  const set = (id: string, status: string) =>
    useApp.getState().setRecords({ releases: useApp.getState().records.releases.map((x) => (x.id === id ? { ...x, status, at: new Date().toISOString() } : x)) });
  const release = (r: Release) => {
    const live = rows.find((x) => x.status === 'Published' && x.id !== r.id);
    const publish = { kind: 'list.update' as const, list: 'releases' as const, id: r.id, patch: { status: 'Published', at: new Date().toISOString() } };
    withApproval(
      {
        actionId: 'cookie.releases.release.publish',
        taskId: RELEASE_TASK, target: `release:${r.id}`, title: `Publish cookie banner ${r.version}`,
        changes: [{ label: r.version, from: r.status, to: 'Published' }, ...(live ? [{ label: live.version, from: 'Published', to: 'Archived' }] : [])],
        action: live ? { kind: 'batch', actions: [{ kind: 'list.update', list: 'releases', id: live.id, patch: { status: 'Archived' } }, publish] } : publish,
        revert: { kind: 'list.update', list: 'releases', id: r.id, patch: { status: 'Draft' } },
      },
      () => {
        if (live) set(live.id, 'Archived');
        set(r.id, 'Published');
        toast.success(`${r.version} published`, live ? `${live.version} archived.` : undefined);
      },
      'release cookie banner',
      () => set(r.id, 'In Review'),
    );
  };
  return (
    <PageBody>
      <Heading title="Releases" sub="Draft → In Review → Approved → Published" />
      <Table head={['Version', 'Status', 'Author', 'Updated', '']}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="font-mono font-semibold text-head">{r.version}</td>
            <td>
              <span className="inline-flex flex-wrap items-center gap-2">
                <Pill tone={r.status === 'Published' ? 'green' : r.status === 'Archived' ? 'grey' : r.status === 'Draft' ? 'grey' : 'orange'}>{r.status}</Pill>
                <PendingBadge target={`release:${r.id}`} />
              </span>
            </td>
            <td>{r.author}</td>
            <td>{fmtDate(r.at)}</td>
            <td className="text-right">
              {(r.status === 'Draft' || (r.status === 'In Review' && mode !== 'submit')) && (
                <Button size="sm" variant="cookie" data-action="cookie.releases.release.publish" onClick={() => release(r)}>
                  {mode === 'submit' ? 'Submit for review' : 'Approve and publish'}
                </Button>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </PageBody>
  );
}

/* ---------------- Domain settings ---------------- */
const snippet = (d: string) => `<script src="https://cdn.dutro.example/consent.js"\n  data-domain="${d}" async></script>`;

export function CookieDomains() {
  usePage('Domain Settings', 'Domains served by this workspace');
  const [rows, setRows] = usePersisted('cookie-domains', DOMAINS);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [config, setConfig] = useState<(typeof DOMAINS)[number] | null>(null);
  const token = (d: string) => `dutro-verify=${Array.from(d).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16)}`;
  const [adding, setAdding] = useState(false);
  const [domain, setDomain] = useState('');
  const [env, setEnv] = useState('Production');
  const [error, setError] = useState('');
  const add = () => {
    const d = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return setError('Enter a domain like www.example.com');
    if (rows.some((r) => r.domain === d)) return setError('That domain is already added.');
    setRows([...rows, { domain: d, verification: 'Pending', environment: env, banner: 'Not published', updatedAt: new Date().toISOString() }]);
    setAdding(false);
    setDomain('');
    toast.success('Domain added', `Verify ${d} to publish the banner there.`);
  };
  return (
    <PageBody wide>
      <Heading
        title="Domain Settings"
        actions={
          <Button
            variant="cookie"
            data-action="cookie.domains.domain.add"
            disabled={adding}
            onClick={() => {
              setAdding(true);
              setError('');
            }}
          >
            <Plus size={13} /> Add Domain
          </Button>
        }
      />
      {adding && (
        <Card className="mb-3 flex flex-wrap items-start gap-2 p-3">
          <div className="min-w-[260px] flex-1">
            <Input
              autoFocus
              aria-label="Domain"
              placeholder="www.example.com"
              value={domain}
              onChange={(e) => {
                setDomain(e.target.value);
                setError('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
          </div>
          <select aria-label="Environment" value={env} onChange={(e) => setEnv(e.target.value)} className="h-9 rounded-sm border-[1.5px] border-line bg-card px-2 text-xs text-head">
            <option>Production</option>
            <option>Staging</option>
          </select>
          <Button variant="outline" className="h-9" onClick={() => setAdding(false)}>
            Cancel
          </Button>
          <Button variant="cookie" className="h-9" data-action="cookie.domains.domain.add" onClick={() => withApproval({ actionId: 'cookie.domains.domain.add', kind: 'data', target: 'cookie-domain:add', title: 'Add cookie domain', changes: [], action: { kind: 'pass.grant' } }, add, 'add cookie domain')}>
            Add
          </Button>
        </Card>
      )}
      <Table head={['Domain', 'Verification', 'Environment', 'Banner', 'Last updated', 'Actions']}>
        {rows.map((d) => (
          <tr key={d.domain}>
            <td className="font-medium text-head">
              <Globe2 size={13} className="mr-1.5 inline text-muted" />
              {d.domain}
            </td>
            <td>
              <Pill tone={d.verification === 'Verified' ? 'green' : 'amber'}>{d.verification}</Pill>
            </td>
            <td>{d.environment}</td>
            <td>{d.banner}</td>
            <td>{fmtDate(d.updatedAt)}</td>
            <td>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" data-action="cookie.domains.domain.openVerify" disabled={d.verification === 'Verified'} onClick={() => setVerifying(d.domain)}>
                  Verify
                </Button>
                <Button size="sm" variant="outline" data-action="cookie.domains.domain.openConfig" onClick={() => setConfig(d)}>
                  <Settings2 size={12} /> Open configuration
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </Table>
      <Modal
        open={!!verifying}
        title={`Verify ${verifying ?? ''}`}
        onClose={() => setVerifying(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setVerifying(null)}>
              Later
            </Button>
            <Button
              variant="cookie"
              data-action="cookie.domains.domain.verify"
              onClick={() =>
                withApproval(
                  { actionId: 'cookie.domains.domain.verify', kind: 'data', target: `cookie-verify:${verifying}`, title: `Verify domain ${verifying}`, changes: [], action: { kind: 'pass.grant' } },
                  () => {
                    setRows(rows.map((x) => (x.domain === verifying ? { ...x, verification: 'Verified', updatedAt: new Date().toISOString() } : x)));
                    toast.success('Domain verified', `${verifying} can now serve the published banner.`);
                    setVerifying(null);
                  },
                  'verify domain',
                )
              }
            >
              I have added the record
            </Button>
          </>
        }
      >
        <p className="text-xs text-head">Add this TXT record at your DNS provider, then confirm. DNS changes can take a few minutes.</p>
        <div className="mt-3 space-y-2 rounded-sm border border-hair bg-soft p-3 font-mono text-[11px]">
          <div>Type: TXT</div>
          <div>Host: _dutro.{verifying}</div>
          <div className="flex items-center justify-between gap-2">
            <span>Value: {verifying && token(verifying)}</span>
            <IconButton aria-label="Copy value" data-action="cookie.domains.domain.copyToken" onClick={() => void navigator.clipboard.writeText(token(verifying!)).then(() => toast.success('Copied'))}>
              <Copy size={12} />
            </IconButton>
          </div>
        </div>
      </Modal>
      <Drawer open={!!config} title={`Configuration · ${config?.domain ?? ''}`} onClose={() => setConfig(null)}>
        {config && (
          <div className="space-y-4 text-xs">
            <Field label="Environment">
              <Select value={config.environment} onChange={(e) => setConfig({ ...config, environment: e.target.value })}>
                {['Production', 'Staging', 'Development'].map((o) => <option key={o}>{o}</option>)}
              </Select>
            </Field>
            <Field label="Banner shown on this domain">
              <Select value={config.banner} onChange={(e) => setConfig({ ...config, banner: e.target.value })}>
                {['v2 live', 'v1', 'Not published'].map((o) => <option key={o}>{o}</option>)}
              </Select>
            </Field>
            <div>
              <div className="mb-1 text-[11px] font-semibold text-head">Install snippet</div>
              <p className="mb-2 text-[11px] text-muted">Paste this as the first script in the page's &lt;head&gt;.</p>
              <pre className="overflow-x-auto rounded-sm bg-soft p-3 font-mono text-[10.5px] text-head">{snippet(config.domain)}</pre>
              <Button size="sm" variant="outline" data-action="cookie.domains.domain.copySnippet" className="mt-2" onClick={() => void navigator.clipboard.writeText(snippet(config.domain)).then(() => toast.success('Snippet copied'))}>
                <Copy size={12} /> Copy snippet
              </Button>
            </div>
            <Button
              variant="cookie"
              data-action="cookie.domains.domain.saveConfig"
              onClick={() => {
                setRows(rows.map((x) => (x.domain === config.domain ? { ...config, updatedAt: new Date().toISOString() } : x)));
                toast.success('Configuration saved', config.domain);
                setConfig(null);
              }}
            >
              Save configuration
            </Button>
          </div>
        )}
      </Drawer>
    </PageBody>
  );
}
