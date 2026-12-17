import { useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import {
  Banner,
  Button,
  Card,
  EmptyRow,
  Field,
  Input,
  Modal,
  PageBody,
  Pill,
  Table,
  Tabs,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import { parseLegacyCsv, useConsent } from '../../store/consent';
import { exportCsv } from '../../lib/files';
import { fmtDate } from '../../lib/util';
import { toast } from '../../toast/toast';
import { JourneyHeaderBar, runConsentMutation } from './shared';

type LegacyTab = 'import' | 'records' | 'notice' | 'recipients';

export function LegacyConsentPage() {
  usePage('Legacy Consent', 'Consent given before Dutro');
  const journeys = useConsent((s) => s.journeys);
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const purposes = useConsent((s) => s.purposes);
  const legacyImports = useConsent((s) => s.legacyImports);
  const legacyRecords = useConsent((s) => s.legacyRecords);
  const legacyNotices = useConsent((s) => s.legacyNotices);

  const journey = journeys.find((j) => j.id === selectedJourneyId) ?? journeys[0];
  const jImports = legacyImports.filter((x) => x.journeyId === journey?.id);
  const jRecords = legacyRecords.filter((x) => x.journeyId === journey?.id);
  const jNotices = legacyNotices.filter((x) => x.journeyId === journey?.id);

  const [tab, setTab] = useState<LegacyTab>('import');
  const [stagedFile, setStagedFile] = useState('');
  const [stagedCsv, setStagedCsv] = useState('');
  const [stagedStats, setStagedStats] = useState<{ valid: number; issues: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [noticeModal, setNoticeModal] = useState(false);
  const [useEmail, setUseEmail] = useState(true);
  const [useSms, setUseSms] = useState(false);
  const [sendDate, setSendDate] = useState(new Date().toISOString().slice(0, 10));

  const cps = collectionPoints.filter((c) => c.journeyId === journey?.id);
  const jPurposeIds = new Set(cps.flatMap((c) => c.purposeIds));
  const validKeys = new Set(
    purposes.filter((p) => jPurposeIds.size === 0 || jPurposeIds.has(p.id)).map((p) => p.key),
  );

  const validRecords = jRecords.filter((r) => r.validation === 'Valid');
  const issueRecords = jRecords.filter((r) => r.validation !== 'Valid');

  // Recipients derived from valid records (grouped by identifier)
  const recipientMap = new Map<string, { identifier: string; email: string; phone: string }>();
  for (const r of validRecords) {
    if (!recipientMap.has(r.identifier)) {
      recipientMap.set(r.identifier, { identifier: r.identifier, email: r.email, phone: r.phone });
    }
  }
  const recipientList = Array.from(recipientMap.values());
  const byEmail = recipientList.filter((r) => Boolean(r.email));
  const bySms = recipientList.filter((r) => !r.email && Boolean(r.phone));
  const notReachable = recipientList.filter((r) => !r.email && !r.phone);
  const canBeSent = byEmail.length + bySms.length;

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    const res = parseLegacyCsv(text, validKeys);
    setStagedFile(f.name);
    setStagedCsv(text);
    setStagedStats({ valid: res.validCount, issues: res.issueCount });
  };

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Legacy Consent</h2>
          <p className="text-xs text-muted">
            Bring in consent given before Dutro from the client's CRM, then send a one-time notice linking to the Consent Portal.
          </p>
        </div>
        <JourneyHeaderBar actionPrefix="consent.legacy" />
      </div>

      <Banner tone="amber" className="mb-4">
        <strong className="font-semibold">Proposed, not final:</strong> earlier purposes stay on, new ones stay off until the person agrees, and none is turned on without a record.
      </Banner>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-head">{stagedStats ? stagedStats.valid + stagedStats.issues : jRecords.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Rows in file</div>
          <div className="mt-0.5 truncate text-[11px] text-muted">{stagedFile || jImports[0]?.fileName || 'no file uploaded'}</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-ok">{stagedStats ? stagedStats.valid : validRecords.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Can be imported</div>
          <div className="mt-0.5 text-[11px] text-muted">purpose-level evidence</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-warn">{stagedStats ? stagedStats.issues : issueRecords.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Rows needing attention</div>
          <div className="mt-0.5 text-[11px] text-muted">not imported</div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-xl font-semibold text-head">{jNotices.length}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Legacy notices</div>
          <div className="mt-0.5 text-[11px] text-muted">{jNotices.length ? `${jNotices.length} scheduled` : 'none scheduled'}</div>
        </Card>
      </div>

      <Tabs
        className="mt-5"
        actionId="consent.legacy.tab"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'import', label: 'Import' },
          { key: 'records', label: 'Records' },
          { key: 'notice', label: 'Legacy notice' },
          { key: 'recipients', label: 'Recipients' },
        ]}
      />

      {tab === 'import' && (
        <div className="mt-4 space-y-5 text-xs">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="w-64">
                <Field label="Consent journey">
                  <Input value={journey?.name ?? ''} readOnly className="bg-soft text-muted" />
                </Field>
              </div>
              <Button
                variant="outline"
                data-action="consent.legacy.downloadTemplate"
                onClick={() => {
                  exportCsv('legacy-consent-template.csv', [
                    ['identifier', 'email', 'phone', 'purpose_key', 'date_of_consent', 'source'],
                    ['user-101', 'alice@example.com', '+447700900101', 'marketing-emails', '15-01-2025', 'CRM'],
                  ]);
                  toast.success('Template downloaded');
                }}
              >
                <Download size={13} /> Download template
              </Button>
            </div>

            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  void handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                data-action="consent.legacy.chooseFile"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-sm border border-dashed border-line bg-soft/40 px-4 py-8 text-center hover:border-primary"
              >
                <Upload size={18} className="text-muted" />
                <span className="font-medium text-head">Choose the CRM export (CSV)</span>
                <span className="text-[11px] text-muted">
                  Columns: identifier, email, phone, purpose_key, date_of_consent (DD-MM-YYYY), source
                </span>
              </button>
            </div>

            {stagedStats && journey && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-hair bg-soft/50 p-3">
                <div>
                  <div className="font-semibold text-head">{stagedFile}</div>
                  <div className="text-muted">
                    {stagedStats.valid} valid · {stagedStats.issues} needing attention
                  </div>
                </div>
                <Button
                  data-action="consent.legacy.importRows"
                  disabled={stagedStats.valid === 0}
                  onClick={() => {
                    const fName = stagedFile;
                    const csv = stagedCsv;
                    const validN = stagedStats.valid;
                    setStagedFile('');
                    setStagedCsv('');
                    setStagedStats(null);
                    runConsentMutation(
                      {
                        actionId: 'consent.legacy.importRows',
                        target: `consent-legacy-import:${journey.id}`,
                        title: `Import ${validN} legacy consent rows from ${fName}`,
                        fn: 'importLegacyCsv',
                        args: [journey.id, fName, csv],
                        verb: 'import legacy consent',
                      },
                      () => toast.success('Legacy consent imported', `${validN} rows added to ledger.`),
                    );
                  }}
                >
                  Import {stagedStats.valid} valid rows
                </Button>
              </div>
            )}
          </Card>

          {jImports.length > 0 && (
            <Card className="p-4">
              <div className="mb-2 font-semibold text-head">Coverage from last import</div>
              <p className="text-muted">
                Latest file <strong className="text-head">{jImports[0]!.fileName}</strong> imported{' '}
                {jImports[0]!.rows} purpose-level records ({jImports[0]!.issues} rows with issues skipped).
              </p>
            </Card>
          )}

          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-head">Import history</h3>
            <Table head={['File', 'Journey', 'Imported', 'Issues', 'Date']}>
              {jImports.map((imp) => (
                <tr key={imp.id}>
                  <td className="font-medium text-head">{imp.fileName}</td>
                  <td>{journey?.name ?? imp.journeyId}</td>
                  <td>{imp.rows}</td>
                  <td>{imp.issues}</td>
                  <td className="text-muted">{fmtDate(imp.importedAt)}</td>
                </tr>
              ))}
              {jImports.length === 0 && (
                <EmptyRow cols={5}>No legacy consent has been imported into this journey.</EmptyRow>
              )}
            </Table>
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="mt-4 space-y-4">
          <Banner tone="amber">
            <strong className="font-semibold">To be decided:</strong> separate ledger or journey ledger (currently journey ledger, tagged Legacy).
          </Banner>
          <Table head={['Identifier', 'Email', 'Phone', 'Purpose key', 'Consent date', 'Source', 'Validation']}>
            {jRecords.map((r) => (
              <tr key={r.id}>
                <td className="font-mono text-[11px] text-head">{r.identifier || '—'}</td>
                <td>{r.email || '—'}</td>
                <td>{r.phone || '—'}</td>
                <td className="font-mono text-[11px]">{r.purposeKey || '—'}</td>
                <td>{r.consentDate || '—'}</td>
                <td>{r.source}</td>
                <td>
                  <Pill tone={r.validation === 'Valid' ? 'green' : 'red'}>{r.validation}</Pill>
                </td>
              </tr>
            ))}
            {jRecords.length === 0 && <EmptyRow cols={7}>No legacy records imported yet.</EmptyRow>}
          </Table>
        </div>
      )}

      {tab === 'notice' && (
        <div className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button
              data-action="consent.legacy.scheduleNotice"
              disabled={validRecords.length === 0}
              onClick={() => setNoticeModal(true)}
            >
              <Plus size={13} /> New legacy notice
            </Button>
          </div>
          <Table head={['Journey', 'Channels', 'Sent through', 'Recipients', 'Send date', 'Status']}>
            {jNotices.map((n) => (
              <tr key={n.id}>
                <td className="font-medium text-head">{journey?.name ?? n.journeyId}</td>
                <td>{n.channels.join(', ')}</td>
                <td>{n.sentThrough}</td>
                <td>{n.recipients}</td>
                <td>{n.sendDate}</td>
                <td>
                  <Pill tone="blue">{n.status}</Pill>
                </td>
              </tr>
            ))}
            {jNotices.length === 0 && <EmptyRow cols={6}>No legacy notices scheduled.</EmptyRow>}
          </Table>
        </div>
      )}

      {tab === 'recipients' && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{canBeSent}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Can be sent</div>
            </Card>
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{byEmail.length}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">By email</div>
            </Card>
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{bySms.length}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">By SMS</div>
              <div className="mt-0.5 text-[11px] text-muted">phone number only</div>
            </Card>
            <Card className="px-4 py-3">
              <div className="text-xl font-semibold text-head">{notReachable.length}</div>
              <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">Not reachable</div>
              <div className="mt-0.5 text-[11px] text-muted">no email or phone</div>
            </Card>
          </div>
          <Table head={['Identifier', 'Contact', 'Channel', 'Notice status', 'Response']}>
            {recipientList.map((r) => (
              <tr key={r.identifier}>
                <td className="font-mono text-[11px] text-head">{r.identifier}</td>
                <td>{r.email || r.phone || '—'}</td>
                <td>{r.email ? 'Email' : r.phone ? 'SMS' : '—'}</td>
                <td>{jNotices.length ? 'Scheduled' : 'Pending'}</td>
                <td className="text-muted">—</td>
              </tr>
            ))}
            {recipientList.length === 0 && <EmptyRow cols={5}>No recipients imported yet.</EmptyRow>}
          </Table>
        </div>
      )}

      <Modal
        open={noticeModal}
        title="New legacy notice"
        onClose={() => setNoticeModal(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setNoticeModal(false)}>
              Cancel
            </Button>
            <Button
              data-action="consent.legacy.scheduleNotice"
              disabled={!useEmail && !useSms}
              onClick={() => {
                if (!journey) return;
                const channels = [
                  ...(useEmail ? ['Email'] : []),
                  ...(useSms ? ['SMS where there is no email'] : []),
                ];
                setNoticeModal(false);
                runConsentMutation(
                  {
                    actionId: 'consent.legacy.scheduleNotice',
                    target: `consent-legacy-notice:${journey.id}`,
                    title: `Schedule legacy notice for "${journey.name}"`,
                    fn: 'scheduleLegacyNotice',
                    args: [{ journeyId: journey.id, channels, sendDate }],
                    verb: 'schedule legacy notice',
                  },
                  () => toast.success('Legacy notice scheduled'),
                );
              }}
            >
              Schedule notice
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="font-semibold text-head">Channels</div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={useEmail} onChange={(e) => setUseEmail(e.target.checked)} className="accent-primary" />
            Email
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={useSms} onChange={(e) => setUseSms(e.target.checked)} className="accent-primary" />
            SMS where there is no email
          </label>
          <Field label="Send date">
            <Input type="date" value={sendDate} onChange={(e) => setSendDate(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </PageBody>
  );
}
