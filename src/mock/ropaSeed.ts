/** Seeded agent results so the Business Process agents show data on first load. */
import { BUSINESS_PROCESSES, type Gap } from './records';
import { CONTROLS } from './controls';
import { deptById } from './companies';
import { runControlMapping, runGapAnalysis, runPia, seedRopa, type BpControl, type BpFinding, type Pia } from './ropa';

const AT = '2026-11-25T10:30:00.000Z';
const BY = 'Chris Bauer';

export const SEED_ROPA = seedRopa(BUSINESS_PROCESSES);
const ropaOf = (id: string) => SEED_ROPA.find((r) => r.id === id)!;
const MAPPED = ['bp1', 'bp2', 'bp3'];

export const SEED_BP_CONTROLS: BpControl[] = MAPPED.flatMap((id) => {
  const p = BUSINESS_PROCESSES.find((b) => b.id === id)!;
  return runControlMapping(p, ropaOf(id), CONTROLS).map((m, i) => (i < 6 ? { ...m, status: 'Accepted' as const, by: BY, role: 'consultant', at: AT } : m));
});

/** Talent Acquisition's six findings as on the live product: three accepted into the register, three open. */
const BP2_ORDER = [
  'No Lawful Basis Declared for Any Processing Activity',
  'Indefinite Data Retention and Missing Deletion Mechanisms',
  'Missed Processing Owner',
  'Unhedged Cross-Border Transfer and Incomplete Processor Governance',
  'Mismatched Legal Basis for Prospective Candidate Processing',
  'Contradictory and Pending Evidence Attachment',
];
const MISSED_OWNER: Omit<BpFinding, 'id' | 'processId'> = {
  title: 'Missed Processing Owner',
  severity: 'Medium',
  dimension: 'Field Completeness',
  description: 'No one is named as accountable for the talent pool kept for future vacancies, so retention and consent decisions for past applicants have no owner.',
  remediation: 'Name an owner for the talent pool and record them on the business process.',
  controls: [],
  regulations: [],
  status: 'Open',
};

export const SEED_REGISTER_GAPS: Gap[] = [];
export const SEED_BP_FINDINGS: BpFinding[] = MAPPED.flatMap((id) => {
  const p = BUSINESS_PROCESSES.find((b) => b.id === id)!;
  let found = runGapAnalysis(p, ropaOf(id), SEED_BP_CONTROLS.filter((m) => m.processId === id), CONTROLS, id === 'bp2' ? 1 : 0);
  if (id === 'bp2') {
    const all = [...found, { ...MISSED_OWNER, id: '', processId: id }];
    found = BP2_ORDER.map((t) => all.find((f) => f.title === t)).filter((f): f is BpFinding => !!f);
  }
  return found.map((f, i) => {
    const base = { ...f, id: `bpf-${id}-${i}`, generatedAt: AT };
    if (id !== 'bp2' || i > 2) return base;
    const gapId = `GAP-00${i + 1}`;
    SEED_REGISTER_GAPS.push({
      id: gapId,
      title: f.title,
      source: 'Business Process',
      sourceDetail: p.name,
      department: deptById(p.department)?.name ?? p.department,
      severity: f.severity,
      status: 'Open',
      owner: p.owner,
      description: f.description,
      gapType: 'Compliance',
      controls: f.controls.join(', '),
      law: f.regulations.join(', '),
      residualRisk: 'Low',
      createdAt: AT,
      actions: [],
    });
    return { ...base, status: 'Accepted' as const, gapId, by: BY, at: AT, custom: i === 0 };
  });
});

export const SEED_PIAS: Pia[] = ['bp2'].map((id) => ({
  ...runPia(BUSINESS_PROCESSES.find((b) => b.id === id)!, ropaOf(id), SEED_BP_FINDINGS.filter((f) => f.processId === id)),
  savedAt: AT,
}));
