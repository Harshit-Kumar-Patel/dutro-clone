import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Monitor, Smartphone } from 'lucide-react';
import { Banner, Button, Card, Field, Input, PageBody, Pill } from '../../components/ui';
import { usePage } from '../../store/ui';
import { companyById } from '../../mock/companies';
import { latestPurposeStatesForSubject, useConsent } from '../../store/consent';
import { fmtDate } from '../../lib/util';
import { JourneyHeaderBar } from './shared';

export function ConsentPortalPage() {
  usePage('Consent Portal', 'The page people use to see and withdraw consent');
  const { companyId = '' } = useParams();
  const company = companyById(companyId);

  const selectedJourneyId = useConsent((s) => s.selectedJourneyId);
  const events = useConsent((s) => s.events);
  const purposes = useConsent((s) => s.purposes);

  const [subjectInput, setSubjectInput] = useState('user-001');
  const [previewUserId, setPreviewUserId] = useState('user-001');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');

  const states = previewUserId
    ? latestPurposeStatesForSubject(events, selectedJourneyId, previewUserId)
    : {};
  const entries = Object.entries(states);

  return (
    <PageBody wide>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Consent Portal</h2>
          <p className="text-xs text-muted">
            The central page every notice and message links to. People see the consents they gave over time and withdraw them here.
          </p>
        </div>
        <JourneyHeaderBar actionPrefix="consent.portal" />
      </div>

      <Banner tone="amber" className="mb-4">
        First version. This page will be developed further.
      </Banner>

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <Card className="space-y-4 p-4 text-xs">
          <h3 className="text-[13px] font-semibold text-head">Page settings</h3>
          <Field label="Page address">
            <Input value="Assigned when the portal is released" disabled className="bg-soft text-muted" />
          </Field>
          <Field label="Preview as">
            <div className="flex gap-2">
              <Input
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                placeholder="e.g. user-001"
              />
              <Button
                size="sm"
                data-action="consent.portal.previewShow"
                onClick={() => setPreviewUserId(subjectInput.trim())}
              >
                Show
              </Button>
            </div>
          </Field>
          <p className="rounded-sm border border-hair bg-soft/60 px-2.5 py-2 text-[11px] text-muted">
            Powered by Dutro is fixed on this page.
          </p>
        </Card>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-head">Preview</span>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant={device === 'desktop' ? 'primary' : 'outline'}
                data-action="consent.portal.previewDevice"
                onClick={() => setDevice('desktop')}
              >
                <Monitor size={12} /> Desktop
              </Button>
              <Button
                size="sm"
                variant={device === 'mobile' ? 'primary' : 'outline'}
                data-action="consent.portal.previewDevice"
                onClick={() => setDevice('mobile')}
              >
                <Smartphone size={12} /> Mobile
              </Button>
            </div>
          </div>

          <div className="flex justify-center rounded-md border border-hair bg-soft p-6">
            <Card
              className={`w-full p-6 shadow-md transition-all ${
                device === 'mobile' ? 'max-w-[340px]' : 'max-w-2xl'
              }`}
            >
              <h3 className="text-base font-semibold text-head">Your privacy choices</h3>
              <p className="mt-0.5 text-xs text-muted">
                {company?.name ?? 'Test Corp'} · consents linked to your account
              </p>

              <div className="mt-4 divide-y divide-hair border-y border-hair">
                {entries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted">No consents recorded for this person.</p>
                ) : (
                  entries.map(([pid, info]) => {
                    const p = purposes.find((x) => x.id === pid);
                    return (
                      <div key={pid} className="flex items-center justify-between gap-3 py-3 text-xs">
                        <div>
                          <div className="font-medium text-head">{p?.label ?? pid}</div>
                          <div className="text-[11px] text-muted">Updated {fmtDate(info.at)}</div>
                        </div>
                        <Pill tone={info.state === 'on' ? 'green' : 'red'}>
                          {info.state === 'on' ? 'Consented' : 'Withdrawn'}
                        </Pill>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-4 flex items-center justify-between text-[11px] text-muted">
                <span className="underline">Read the privacy policy</span>
                <span>Powered by Dutro</span>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </PageBody>
  );
}
