import { FRAMEWORK_LAWS, FRAMEWORK_ROWS } from './frameworkData';

export type ControlStatus = 'Compliant' | 'Partially Compliant' | 'Non-Compliant' | 'Not Started';

export interface Control {
  /** Reference, e.g. 1.1.1 */
  id: string;
  /** Business requirement */
  title: string;
  category: string;
  /** Numbered sub-category, e.g. "1.1 Organizational structure for data protection" */
  subCategory: string;
  /** Mapped regulations */
  laws: string[];
  status: ControlStatus;
  departments: string[];
  updatedAt: string;
  applicability?: string;
  /** False when the control was marked out of scope. Missing means in scope. */
  inScope?: boolean;
}

const SEEDED = '2026-11-25T10:30:00.000Z';

export const CONTROLS: Control[] = FRAMEWORK_ROWS.map(([category, subNo, subName, id, title, status, applicability, laws, departments]) => ({
  id,
  title,
  category,
  subCategory: `${subNo} ${subName}`,
  laws,
  status: status as ControlStatus,
  departments,
  applicability,
  updatedAt: SEEDED,
}));

/** [category, number of controls] in framework order. */
export const CATEGORIES: [string, number][] = [...new Set(CONTROLS.map((c) => c.category))].map((c) => [c, CONTROLS.filter((x) => x.category === c).length]);
export const SUB_CATEGORIES: string[] = [...new Set(CONTROLS.map((c) => c.subCategory))];
export const FRAMEWORKS = FRAMEWORK_LAWS;
export const CONTROL_STATUSES: ControlStatus[] = ['Compliant', 'Partially Compliant', 'Non-Compliant', 'Not Started'];

/** Number of a category in framework order, from its first control (e.g. 12 for Cookies). */
export const categoryNo = (category: string, controls: Control[] = CONTROLS) => {
  const first = controls.find((c) => c.category === category);
  return first ? Number(first.id.split('.')[0]) : CATEGORIES.findIndex(([c]) => c === category) + 1 || CATEGORIES.length + 1;
};

/** Sort controls by their dotted reference (1.2.1 before 1.10.1). */
export const byRef = (a: { id: string }, b: { id: string }) => {
  const x = a.id.split('.').map(Number);
  const y = b.id.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

export const lawLabel = (laws: string[]) => (laws.length === 1 ? laws[0]! : `${laws.length} law mappings`);

export const statusColor: Record<ControlStatus, string> = {
  Compliant: 'text-ok',
  'Partially Compliant': 'text-warn',
  'Non-Compliant': 'text-danger',
  'Not Started': 'text-muted',
};

export const statusBar: Record<ControlStatus, string> = {
  Compliant: 'bg-ok',
  'Partially Compliant': 'bg-warn',
  'Non-Compliant': 'bg-danger',
  'Not Started': 'bg-line',
};
