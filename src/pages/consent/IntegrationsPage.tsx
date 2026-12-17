import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import {
  Banner,
  Button,
  Card,
  Drawer,
  EmptyRow,
  Field,
  Input,
  PageBody,
  Pill,
  Segmented,
  Select,
  Table,
  Tabs,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import {
  latestPurposeStatesForSubject,
  liveVersion,
  maskKey,
  useConsent,
} from '../../store/consent';
import { CopyButton, JourneyHeaderBar, VersionStatusPill } from './shared';

type GuideTab = 'start' | 'keys' | 'sdk' | 'iframe' | 'headless' | 'evaluate' | 'mobile' | 'security';

export function ConsentIntegrationsPage() {
  usePage('Integrations', 'Keys, guides, test evaluation and consent check');
  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const notices = useConsent((s) => s.notices);
  const purposes = useConsent((s) => s.purposes);
  const events = useConsent((s) => s.events);

  const journeyCps = collectionPoints.filter((c) => c.journeyId === selectedJourneyId);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>('start');
  const [selectedCpId, setSelectedCpId] = useState(journeyCps[0]?.id ?? collectionPoints[0]?.id ?? '');
  const [sdkVariant, setSdkVariant] = useState<'mount' | 'modal' | 'config'>('mount');
  const [apiVariant, setApiVariant] = useState<'token' | 'evaluate' | 'record'>('token');

  // Test evaluation
  const [subjectId, setSubjectId] = useState('user-001');
  const [evalPurposeIds, setEvalPurposeIds] = useState<string[]>([]);
  const [evalResults, setEvalResults] = useState<{ label: string; key: string; allowed: boolean }[] | null>(null);

  const cp = journeyCps.find((c) => c.id === selectedCpId) ?? journeyCps[0] ?? collectionPoints[0];
  const masked = cp ? maskKey(cp.publicKey) : 'pk_live_••••';
  const noticeName = (id: string) => notices.find((n) => n.id === id)?.internalName ?? '—';

  const sdkSnippet =
    sdkVariant === 'mount'
      ? `<script src="/api/public/privacy-consent/v1/sdk.js" data-public-key="${masked}"></script>\n<script>DutroConsent.mount({ target: '#consent-root' });</script>`
      : sdkVariant === 'modal'
        ? `DutroConsent.openModal({ publicKey: '${masked}' });`
        : `const config = await DutroConsent.readConfig('${masked}');`;

  const apiSnippet =
    apiVariant === 'token'
      ? `POST /api/public/privacy-consent/v1/subject-token\n{ "publicKey": "${masked}", "externalSubjectId": "user-001" }`
      : apiVariant === 'evaluate'
        ? `POST /api/public/privacy-consent/v1/evaluate\n{ "publicKey": "${masked}", "externalSubjectId": "user-001", "purposeKeys": ["marketing-emails"] }`
        : `POST /api/public/privacy-consent/v1/decisions\n{ "publicKey": "${masked}", "externalSubjectId": "user-001", "decisions": { "marketing-emails": true } }`;

  const runEvaluation = () => {
    const states = latestPurposeStatesForSubject(events, selectedJourneyId, subjectId.trim());
    const res = evalPurposeIds.map((pid) => {
      const p = purposes.find((x) => x.id === pid);
      const st = states[pid]?.state;
      return {
        label: p?.label ?? pid,
        key: p?.key ?? pid,
        allowed: st === 'on',
      };
    });
    setEvalResults(res);
  };

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Integrations</h2>
          <p className="text-xs text-muted">
            Connect websites, apps and backend services using each collection point's public key.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JourneyHeaderBar actionPrefix="consent.integrations" />
          <Button
            data-action="consent.integrations.openGuide"
            onClick={() => {
              setSelectedCpId(journeyCps[0]?.id ?? collectionPoints[0]?.id ?? '');
              setGuideOpen(true);
            }}
          >
            <BookOpen size={13} /> Integration guide
          </Button>
        </div>
      </div>

      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-head">Integration keys</h3>
          <span className="font-mono text-[11px] text-muted">
            SDK path /api/public/privacy-consent/v1/sdk.js
          </span>
        </div>

        <Table head={['Collection point', 'Channel', 'Notice', 'Public key', 'Status']}>
          {journeyCps.map((c) => {
            const live = liveVersion(c.versions);
            return (
              <tr key={c.id}>
                <td className="font-medium text-head">{c.name}</td>
                <td>{c.channel}</td>
                <td>{noticeName(c.noticeId)}</td>
                <td>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted">
                    {maskKey(c.publicKey)}
                    <CopyButton text={c.publicKey} actionId="consent.integrations.copyKey" label="Copy public key" />
                  </span>
                </td>
                <td>
                  <VersionStatusPill status={live ? 'Published' : c.versions[c.versions.length - 1]!.status} />
                </td>
              </tr>
            );
          })}
          {journeyCps.length === 0 && <EmptyRow cols={5}>No collection points in this journey yet.</EmptyRow>}
        </Table>

        <Banner tone="amber">
          The public key may be shipped to a browser or app. The server secret must stay in a secret manager.
        </Banner>
      </Card>

      <Drawer
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Integration guide"
        width={760}
        footer={
          <>
            <Button variant="outline" onClick={() => setGuideOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setGuideOpen(false)}>Done</Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <Field label="Collection point">
            <Select value={cp?.id ?? ''} onChange={(e) => setSelectedCpId(e.target.value)}>
              {journeyCps.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.channel})
                </option>
              ))}
            </Select>
          </Field>

          <Tabs
            actionId="consent.integrations.guide.tab"
            value={guideTab}
            onChange={setGuideTab}
            tabs={[
              { key: 'start', label: 'Start here' },
              { key: 'keys', label: 'Keys & purpose routing' },
              { key: 'sdk', label: 'Web SDK' },
              { key: 'iframe', label: 'Iframe' },
              { key: 'headless', label: 'Headless API' },
              { key: 'evaluate', label: 'Test evaluation' },
              { key: 'mobile', label: 'Mobile' },
              { key: 'security', label: 'Security & test' },
            ]}
          />

          {guideTab === 'start' && (
            <div className="space-y-2">
              <p className="text-head">
                Use the collection point's public key (<span className="font-mono">{masked}</span>) to load its live notice and record identity-linked decisions.
              </p>
              <p className="text-muted">
                Choices are evaluated per purpose key and stored in the journey's append-only ledger.
              </p>
            </div>
          )}

          {guideTab === 'keys' && (
            <div className="space-y-2">
              <div className="font-semibold text-head">Public key: <span className="font-mono">{masked}</span></div>
              <div className="divide-y divide-hair rounded-sm border border-hair">
                {(cp?.purposeIds ?? []).map((pid) => {
                  const p = purposes.find((x) => x.id === pid);
                  return (
                    <div key={pid} className="flex items-center justify-between px-3 py-2">
                      <span className="font-medium text-head">{p?.label ?? pid}</span>
                      <span className="font-mono text-muted">{p?.key ?? pid}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {guideTab === 'sdk' && (
            <div className="space-y-3">
              <Segmented
                actionId="consent.integrations.guide.sdkVariant"
                value={sdkVariant}
                onChange={setSdkVariant}
                options={[
                  { key: 'mount', label: 'Mount' },
                  { key: 'modal', label: 'Modal' },
                  { key: 'config', label: 'Read config' },
                ]}
              />
              <CodeBlock code={sdkSnippet} />
            </div>
          )}

          {guideTab === 'iframe' && (
            <CodeBlock
              code={`<iframe\n  src="https://consent.testcorp.example/embed?key=${masked}"\n  title="Privacy Preferences"\n  style="width:100%;min-height:480px;border:0"\n></iframe>`}
            />
          )}

          {guideTab === 'headless' && (
            <div className="space-y-3">
              <Segmented
                actionId="consent.integrations.guide.apiVariant"
                value={apiVariant}
                onChange={setApiVariant}
                options={[
                  { key: 'token', label: 'Subject token' },
                  { key: 'evaluate', label: 'Evaluate' },
                  { key: 'record', label: 'Record / change' },
                ]}
              />
              <CodeBlock code={apiSnippet} />
            </div>
          )}

          {guideTab === 'evaluate' && (
            <div className="space-y-3">
              <Field label="External subject ID">
                <Input
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  placeholder="e.g. user-001"
                />
              </Field>
              <div className="space-y-1.5 rounded-sm border border-hair p-3">
                <div className="font-semibold text-head">Purposes</div>
                {purposes.map((p) => {
                  const checked = evalPurposeIds.includes(p.id);
                  return (
                    <label key={p.id} className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEvalPurposeIds(
                            checked
                              ? evalPurposeIds.filter((x) => x !== p.id)
                              : [...evalPurposeIds, p.id],
                          )
                        }
                        className="accent-primary"
                      />
                      <span>{p.label}</span>
                      <span className="font-mono text-[11px] text-muted">{p.key}</span>
                    </label>
                  );
                })}
              </div>
              <Button
                data-action="consent.integrations.runEvaluation"
                disabled={!subjectId.trim() || evalPurposeIds.length === 0}
                onClick={runEvaluation}
              >
                Run evaluation
              </Button>
              {evalResults && (
                <div className="divide-y divide-hair rounded-sm border border-hair">
                  {evalResults.map((r) => (
                    <div key={r.key} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <div className="font-medium text-head">{r.label}</div>
                        <div className="font-mono text-[10.5px] text-muted">{r.key}</div>
                      </div>
                      <Pill tone={r.allowed ? 'green' : 'red'}>
                        {r.allowed ? 'Allowed' : 'Not allowed'}
                      </Pill>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {guideTab === 'mobile' && (
            <CodeBlock
              code={`DutroConsentSDK.configure(publicKey: "${masked}")\nDutroConsentSDK.presentNotice(for: "user-001")`}
            />
          )}

          {guideTab === 'security' && (
            <div className="space-y-2 text-head">
              <p>Always validate allowed origins on web collection points and keep server secrets in a secret manager.</p>
              <p className="text-muted">Use Test evaluation before shipping to confirm subject state resolution.</p>
            </div>
          )}
        </div>
      </Drawer>
    </PageBody>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="rounded-sm bg-[#1c1c1e] p-3 text-[11px] text-green-300">
      <div className="mb-2 flex justify-end">
        <CopyButton text={code} actionId="consent.integrations.copyCode" label="Copy code" />
      </div>
      <pre className="overflow-x-auto font-mono whitespace-pre-wrap">{code}</pre>
    </div>
  );
}
