import { beforeEach, describe, expect, it } from 'vitest';
import {
  latestPurposeStatesForSubject,
  liveVersion,
  parseLegacyCsv,
  publishBlocker,
  useConsent,
} from './consent';

describe('Universal Consent store', () => {
  beforeEach(() => {
    useConsent.getState().resetConsentDemo();
  });

  it('1. seed loads with 2 journeys, 3 purposes, 42 data elements, 12 events, and persist roundtrip', () => {
    const s = useConsent.getState();
    expect(s.journeys.length).toBe(2);
    expect(s.purposes.length).toBe(3);
    expect(s.dataElements.length).toBe(42);
    expect(s.events.length).toBe(12);

    const created = s.createJourney({ name: 'Reload check', audience: 'Customers' });
    const snapshot = JSON.stringify({
      journeys: useConsent.getState().journeys,
      selectedJourneyId: useConsent.getState().selectedJourneyId,
    });
    useConsent.getState().resetConsentDemo();
    expect(useConsent.getState().journeys.some((j) => j.id === created.id)).toBe(false);

    const restored = JSON.parse(snapshot) as { journeys: typeof s.journeys; selectedJourneyId: string };
    useConsent.setState(restored);
    expect(useConsent.getState().journeys.some((j) => j.id === created.id)).toBe(true);
    expect(useConsent.getState().selectedJourneyId).toBe(created.id);
  });

  it('2. amending a purpose creates Draft v2 while v1 stays live', () => {
    const s = useConsent.getState();
    const p1 = s.purposes.find((p) => p.id === 'pur-1')!;
    expect(liveVersion(p1.versions)?.number).toBe(1);

    s.amendPurpose('pur-1', { ...p1, description: 'Updated marketing copy' }, 'Clarified marketing copy');
    const updated = useConsent.getState().purposes.find((p) => p.id === 'pur-1')!;
    expect(updated.versions.length).toBe(2);
    expect(updated.versions[1]!.status).toBe('Draft');
    expect(liveVersion(updated.versions)?.number).toBe(1);
    expect(updated.description).toBe(p1.description);
  });

  it('3. releases flow: Draft -> In review -> Approved -> Published, and Reject returns to Draft with reason', () => {
    const s = useConsent.getState();
    const created = s.createPurpose({
      key: 'sms-alerts',
      source: 'Manual',
      label: 'SMS alerts',
      description: 'Order updates by SMS',
      legalBasis: 'Consent',
      consentType: 'Standard consent',
      evidenceRetentionDays: 2555,
      sensitive: false,
      dataElementIds: ['de-g-9'],
      recipientIds: [],
      whatPersonReceives: 'Delivery alerts',
      afterWithdrawal: 'Stop SMS',
    });

    s.submitVersion('Purpose', created.id, 1);
    expect(useConsent.getState().purposes.find((p) => p.id === created.id)!.versions[0]!.status).toBe('In review');

    s.rejectVersion('Purpose', created.id, 1, 'Needs clearer wording');
    const rejected = useConsent.getState().purposes.find((p) => p.id === created.id)!.versions[0]!;
    expect(rejected.status).toBe('Draft');
    expect(rejected.changeNote).toBe('Needs clearer wording');

    s.submitVersion('Purpose', created.id, 1);
    s.approveVersion('Purpose', created.id, 1);
    expect(useConsent.getState().purposes.find((p) => p.id === created.id)!.versions[0]!.status).toBe('Approved');

    const res = s.publishVersion('Purpose', created.id, 1);
    expect(res.ok).toBe(true);
    expect(liveVersion(useConsent.getState().purposes.find((p) => p.id === created.id)!.versions)?.number).toBe(1);
  });

  it('4. publish order: notice blocked while purpose unpublished; collection point blocked while notice unpublished', () => {
    const s = useConsent.getState();
    const pur = s.createPurpose({
      key: 'beta-invites',
      source: 'Manual',
      label: 'Beta invites',
      description: 'Early access',
      legalBasis: 'Consent',
      consentType: 'Standard consent',
      evidenceRetentionDays: 2555,
      sensitive: false,
      dataElementIds: ['de-g-8'],
      recipientIds: [],
      whatPersonReceives: '',
      afterWithdrawal: '',
    });
    const notice = s.createNotice({
      key: 'beta-notice',
      internalName: 'Beta notice',
      title: 'Beta choices',
      shortNotice: 'Choose',
      layeredDetails: '',
      policySource: 'Policy Centre',
      policyUrl: 'https://www.testcorp.example/privacy',
      labels: { accept: 'Accept all', reject: 'Reject all', save: 'Save' },
      layout: 'Modal',
      appearance: {
        accent: '#232323',
        surface: '#ffffff',
        text: '#1f2937',
        radius: 'Subtle',
        spacing: 'Comfortable',
        buttons: 'Solid primary',
        typeface: 'System sans',
        logoUrl: '',
      },
      purposeIds: [pur.id],
    });
    const cp = s.createCollectionPoint({
      key: 'beta-form',
      name: 'Beta form',
      platformId: 'plat-1',
      journeyId: 'jrn-2',
      channel: 'WEB',
      method: 'Inline or modal SDK',
      noticeId: notice.id,
      validityDays: 365,
      allowedOrigins: 'https://www.testcorp.example',
      purposeIds: [pur.id],
    });

    // Notice cannot publish while purpose is unpublished
    expect(publishBlocker(useConsent.getState(), 'Notice', notice.id, 1)).toContain(pur.label);
    expect(s.publishVersion('Notice', notice.id, 1).ok).toBe(false);

    // Publish purpose, then notice can publish
    s.submitVersion('Purpose', pur.id, 1);
    s.approveVersion('Purpose', pur.id, 1);
    expect(s.publishVersion('Purpose', pur.id, 1).ok).toBe(true);

    // Collection point still blocked while notice is unpublished
    expect(publishBlocker(useConsent.getState(), 'Collection point', cp.id, 1)).toContain(notice.key);

    s.submitVersion('Notice', notice.id, 1);
    s.approveVersion('Notice', notice.id, 1);
    expect(s.publishVersion('Notice', notice.id, 1).ok).toBe(true);

    // Now collection point can publish
    s.submitVersion('Collection point', cp.id, 1);
    s.approveVersion('Collection point', cp.id, 1);
    expect(s.publishVersion('Collection point', cp.id, 1).ok).toBe(true);
  });

  it('5. journey becomes Active only when all 8 steps & reviewDone and last dependency published', () => {
    const s = useConsent.getState();
    const cp = s.createCollectionPoint({
      key: 'emp-portal',
      name: 'Employee portal',
      platformId: 'plat-1',
      journeyId: 'jrn-2',
      channel: 'WEB',
      method: 'Inline or modal SDK',
      noticeId: 'not-1', // already published
      validityDays: 365,
      allowedOrigins: 'https://www.testcorp.example',
      purposeIds: ['pur-1'], // already published
    });

    s.submitJourneyForReview('jrn-2');
    expect(useConsent.getState().journeys.find((j) => j.id === 'jrn-2')!.status).toBe('Draft');

    s.approveVersion('Collection point', cp.id, 1);
    s.publishVersion('Collection point', cp.id, 1);

    const j2 = useConsent.getState().journeys.find((j) => j.id === 'jrn-2')!;
    expect(j2.status).toBe('Active');
    expect(useConsent.getState().activity[0]!.action).toBe('Activated');
  });

  it('6. Portal preview shows latest purpose states from ledger (user-001: withdrawn)', () => {
    const s = useConsent.getState();
    const states = latestPurposeStatesForSubject(s.events, 'jrn-1', 'user-001');
    expect(states['pur-1']?.state).toBe('off');
    expect(states['pur-2']?.state).toBe('off');
    expect(states['pur-3']?.state).toBe('off');
  });

  it('7. Legacy CSV validation rejects bad date, unknown purpose key, and missing contact with reasons', () => {
    const csv = [
      'identifier,email,phone,purpose_key,date_of_consent,source',
      'u-1,a@test.com,,marketing-emails,15-01-2025,CRM',
      'u-2,b@test.com,,marketing-emails,2025-01-15,CRM',
      'u-3,c@test.com,,unknown-key,15-01-2025,CRM',
      'u-4,,,marketing-emails,15-01-2025,CRM',
    ].join('\n');

    const res = parseLegacyCsv(csv, new Set(['marketing-emails']));
    expect(res.validCount).toBe(1);
    expect(res.issueCount).toBe(3);
    expect(res.rows[1]!.validation).toContain('DD-MM-YYYY');
    expect(res.rows[2]!.validation).toContain('Unknown purpose key');
    expect(res.rows[3]!.validation).toContain('Missing email and phone');

    const beforeEvents = useConsent.getState().events.length;
    const imp = useConsent.getState().importLegacyCsv('jrn-1', 'crm.csv', csv);
    expect(imp).toEqual({ imported: 1, issues: 3 });
    expect(useConsent.getState().events.length).toBe(beforeEvents + 1);
    expect(useConsent.getState().events[0]!.channel).toBe('IMPORT');
    expect(useConsent.getState().events[0]!.legacy).toBe(true);
  });

  it('8. every mutating action writes an ActivityEntry', () => {
    const before = useConsent.getState().activity.length;
    useConsent.getState().createJourney({ name: 'Prospects outreach', audience: 'Prospects' });
    const after = useConsent.getState().activity;
    expect(after.length).toBe(before + 1);
    expect(after[0]!.action).toBe('Created');
    expect(after[0]!.type).toBe('Consent journey');
    expect(after[0]!.itemName).toBe('Prospects outreach');
  });
});
