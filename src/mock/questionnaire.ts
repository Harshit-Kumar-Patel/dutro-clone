import { QUESTIONS } from './records';
import { bankFor } from './questionBank';

export interface QItem {
  id: string;
  text: string;
  custom?: boolean;
  answers: string[];
}

export const freshQuestions = (): QItem[] => QUESTIONS.map((text, i) => ({ id: `q${i}`, text, answers: [''] }));

/** Demo answers for the seeded questionnaires (one per standard question). */
const SEED_ANSWERS = [
  'Onboarding, payroll, benefits and day-to-day administration of the people we work with.',
  'Web forms, email, uploads to the HR system and the payroll provider integration.',
  'Employees, dependants, candidates and contractors.',
  'Requests arrive at the privacy mailbox, are logged and answered within 30 days.',
  'Records are kept for 7 years after exit, then deleted by the system owner.',
  'Incidents are reported to the DPO within 24 hours using the incident form.',
  'Yes, to the hosting provider in the United States under contractual clauses.',
  'Cloud hosting, background screening and the accounting firm.',
  'No automated decisions are made on personal data.',
  'Role-based access, reviewed every quarter by the department owner.',
];
/** Each department's questionnaire as first seeded: Finance 10/10, HR 12/12, Marketing 0/11, Operations 8/10, Admin a custom one with no questions. */
export const seedQuestions = (deptId: string, type: string): QItem[] => {
  if (type === 'Other') return [];
  const base = freshQuestions();
  const bank = bankFor(type).categories.flatMap((c) => c.questions.map((q) => q.q));
  const extra = (n: number) => bank.slice(0, n).map((text, i) => ({ id: `qb${i}`, text, answers: [''] }));
  const answer = (list: QItem[], n: number) => list.map((it, i) => (i < n ? { ...it, answers: [SEED_ANSWERS[i % SEED_ANSWERS.length]!] } : it));
  if (deptId === 'finance') return answer(base, 10);
  if (deptId === 'hr') return answer([...base, ...extra(2)], 12);
  if (deptId === 'marketing') return [...base, ...extra(1)];
  if (deptId === 'operations') return answer(base, 8);
  return base;
};


/** A department's saved questionnaire (Discovery › Department Overview), or its seed when never edited. */
export function questionnaireOf(deptId: string, type: string): QItem[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(`dutro:questionnaire:${deptId}`) : null;
    if (raw) return JSON.parse(raw) as QItem[];
  } catch {
    /* fall back to the seed */
  }
  return seedQuestions(deptId, type);
}

/** Answered and total questions of a department's questionnaire. */
export function questionnaireProgress(deptId: string, type: string) {
  const items = questionnaireOf(deptId, type);
  return { answered: items.filter((it) => it.answers.some((x) => x.trim())).length, total: items.length };
}
