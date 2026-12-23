import type { Company } from '../mock/companies';
import type { Control } from '../mock/controls';
import type { Department, LegalEntity } from '../mock/companies';
import type { BusinessProcess, Dfd, Gap } from '../mock/records';
import type { RopaRecord } from '../mock/ropa';
import { CHANNELS, type Channel } from '../mock/workspace';
import { coverageOf } from '../pages/company/Lineage';
import { LINEAGE_MORE_TEXT, type StepId, type WhatToDoItem } from './content';

export type StepStatus = 'To do' | 'In progress' | 'Done' | 'Viewed';

export interface GuideProgressState {
  companyDetails: Company['details'];
  legalEntities: LegalEntity[];
  departments: Department[];
  controls: Control[];
  gaps: Gap[];
  processes: BusinessProcess[];
  ropa: RopaRecord[];
  dfds: Dfd[];
  viewed: StepId[];
  channels?: Channel[];
}

const DETAIL_KEYS: [keyof Company['details'], string][] = [
  ['parentEntity', 'Parent Entity'],
  ['employeeCount', 'Employee Count'],
  ['businessModel', 'Business Model'],
  ['specialCategoryData', 'Special Category Data'],
  ['industry', 'Industry'],
  ['jurisdiction', 'Operating Jurisdiction'],
  ['website', 'Website URL'],
];

function isMissingValue(v: string | undefined): boolean {
  const t = (v ?? '').trim();
  return !t || t === '—' || t === 'Not set';
}

function formatNameList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function readChannels(override?: Channel[]): Channel[] {
  if (override) return override;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('dutro:workspace-channels');
      if (raw) return JSON.parse(raw) as Channel[];
    }
  } catch {
    // ignore storage errors
  }
  return CHANNELS;
}

export function stepStatus(id: StepId, state: GuideProgressState): StepStatus {
  switch (id) {
    case 'details': {
      const missing = DETAIL_KEYS.some(([k]) => isMissingValue(state.companyDetails[k]));
      return missing ? 'In progress' : 'Done';
    }
    case 'entities': {
      if (state.legalEntities.length === 0) return 'To do';
      const complete = state.legalEntities.every((e) => (e.regulations?.length ?? 0) > 0 && !isMissingValue(e.owner));
      return complete ? 'Done' : 'In progress';
    }
    case 'departments': {
      if (state.departments.length === 0) return 'To do';
      return state.departments.some((d) => isMissingValue(d.owner)) ? 'In progress' : 'Done';
    }
    case 'framework': {
      const inScope = state.controls.filter((c) => c.inScope !== false);
      if (inScope.length === 0) return 'Done';
      const notStarted = inScope.filter((c) => c.status === 'Not Started').length;
      if (notStarted === inScope.length) return 'To do';
      if (notStarted === 0) return 'Done';
      return 'In progress';
    }
    case 'dashboard': {
      return state.viewed.includes('dashboard') ? 'Viewed' : 'To do';
    }
    case 'lineage': {
      if (state.processes.length === 0) return 'To do';
      const states = state.processes.map((p) =>
        coverageOf(
          p,
          state.ropa.find((r) => r.id === p.id),
          state.dfds.find((d) => d.id === p.department),
        ),
      );
      const approved = states.filter((s) => s === 'approved').length;
      if (approved === 0) return 'To do';
      if (approved === states.length) return 'Done';
      return 'In progress';
    }
    case 'workspace': {
      return state.viewed.includes('workspace') ? 'Viewed' : 'To do';
    }
  }
}

export function rightNow(id: StepId, state: GuideProgressState): string[] {
  const lines: string[] = [];

  switch (id) {
    case 'details': {
      const missing = DETAIL_KEYS.filter(([k]) => isMissingValue(state.companyDetails[k])).map(([, lbl]) => lbl);
      if (missing.length > 0) {
        lines.push(`${missing.length} of 7 details are missing: ${formatNameList(missing)}.`);
      }
      break;
    }
    case 'entities': {
      for (const e of state.legalEntities) {
        if (!e.regulations || e.regulations.length === 0) {
          lines.push(`${e.name} has no laws recorded. Add them with the pencil icon.`);
        }
      }
      const noOwner = state.legalEntities.filter((e) => isMissingValue(e.owner)).map((e) => e.name);
      if (noOwner.length > 0) {
        lines.push(`${formatNameList(noOwner)} ${noOwner.length === 1 ? 'has' : 'have'} no owner. Add ${noOwner.length === 1 ? 'one' : 'them'} with the pencil icon.`);
      }
      break;
    }
    case 'departments': {
      const noOwner = state.departments.filter((d) => isMissingValue(d.owner)).map((d) => d.name);
      if (noOwner.length > 0) {
        lines.push(`${formatNameList(noOwner)} ${noOwner.length === 1 ? 'has' : 'have'} no owner. Add ${noOwner.length === 1 ? 'one' : 'them'} with the pencil icon.`);
      }
      const otherDepts = state.departments.filter((d) => d.type === 'Other').map((d) => d.name);
      if (otherDepts.length > 0) {
        lines.push(
          otherDepts.length === 1
            ? `${otherDepts[0]} has the type Other, so its questionnaire starts empty.`
            : `${formatNameList(otherDepts)} have the type Other, so their questionnaires start empty.`,
        );
      }
      break;
    }
    case 'framework': {
      const inScope = state.controls.filter((c) => c.inScope !== false);
      const notStarted = inScope.filter((c) => c.status === 'Not Started').length;
      if (notStarted > 0) {
        lines.push(`${notStarted} of ${inScope.length} controls ${notStarted === 1 ? 'is' : 'are'} Not Started.`);
      }
      const noDept = inScope.filter((c) => c.departments.length === 0).length;
      if (noDept > 0) {
        lines.push(
          noDept === 1
            ? '1 control is Untagged, so no department is responsible for it.'
            : `${noDept} controls are Untagged, so no department is responsible for them.`,
        );
      }
      const outOfScope = state.controls.filter((c) => c.inScope === false).length;
      if (outOfScope > 0) {
        lines.push(`${outOfScope} ${outOfScope === 1 ? 'control is' : 'controls are'} marked out of scope.`);
      }
      break;
    }
    case 'dashboard': {
      const total = state.controls.length;
      const compliant = state.controls.filter((c) => c.status === 'Compliant').length;
      if (compliant > 0) {
        lines.push(`${compliant} of ${total} controls ${compliant === 1 ? 'is' : 'are'} Compliant.`);
      }
      const openGaps = state.gaps.filter((g) => g.status !== 'Closed');
      if (openGaps.length > 0) {
        const depts = Array.from(new Set(openGaps.map((g) => g.department).filter(Boolean)));
        const where = depts.length === 0 ? '' : `${openGaps.length > 1 && depts.length === 1 ? ', all' : ''} in ${formatNameList(depts)}`;
        lines.push(`${openGaps.length} ${openGaps.length === 1 ? 'gap is' : 'gaps are'} open${where}.`);
      }
      break;
    }
    case 'lineage': {
      const states = state.processes.map((p) =>
        coverageOf(
          p,
          state.ropa.find((r) => r.id === p.id),
          state.dfds.find((d) => d.id === p.department),
        ),
      );
      const approved = states.filter((s) => s === 'approved').length;
      const waiting = states.filter((s) => s === 'draft' || s === 'review' || s === 'stale').length;
      const missing = states.filter((s) => s === 'missing').length;
      lines.push(`${approved} of ${state.processes.length} business processes are on the map.`);
      if (waiting > 0) {
        lines.push(`${waiting} ${waiting === 1 ? 'is waiting for its' : 'are waiting for their'} diagram to be approved.`);
      }
      if (missing > 0) {
        lines.push(`${missing} ${missing === 1 ? 'has' : 'have'} no data flows recorded, so ${missing === 1 ? 'it' : 'they'} can't appear yet.`);
      }
      break;
    }
    case 'workspace': {
      const channels = readChannels(state.channels);
      const unread = channels.filter((c) => c.unread > 0).map((c) => c.name);
      if (unread.length > 0) {
        lines.push(`${formatNameList(unread)} ${unread.length === 1 ? 'has' : 'have'} unread messages.`);
      }
      break;
    }
  }

  const trimmed = lines.slice(0, 3);
  if (trimmed.length > 0) return trimmed;
  switch (id) {
    case 'details':
      return ['All seven company details are filled in.'];
    case 'entities':
      return ['Every legal entity has its laws and an owner recorded.'];
    case 'departments':
      return ['Every department has an owner, and none has the type Other.'];
    case 'framework':
      return ['Every control in scope has a status and a department.'];
    case 'dashboard':
      return ['No control is Compliant yet, and no gaps are open.'];
    case 'workspace':
      return ['There are no unread messages.'];
    default:
      return [];
  }
}

export function stepForLocation(pathname: string, search: string): StepId | null {
  const clean = pathname.replace(/\/+$/, '');
  const m = clean.match(/^\/c\/[^/]+\/([^/]+)$/);
  if (!m) return null;
  const seg = m[1]!;
  if (seg === 'profile') {
    const tab = new URLSearchParams(search).get('tab');
    if (!tab || tab === 'overview') return 'details';
    if (tab === 'legal-entities') return 'entities';
    if (tab === 'departments') return 'departments';
    return null;
  }
  if (seg === 'framework') return 'framework';
  if (seg === 'dashboard') return 'dashboard';
  if (seg === 'lineage') return 'lineage';
  if (seg === 'workspace') return 'workspace';
  return null;
}

export function dfdSideStepDeptId(pathname: string, search: string): string | null {
  const m = pathname.match(/^\/c\/[^/]+\/discovery\/([^/]+)\/?$/);
  if (!m) return null;
  return new URLSearchParams(search).get('tab') === 'dfd' ? m[1]! : null;
}

export function isDfdSideStep(pathname: string, search: string): boolean {
  return dfdSideStepDeptId(pathname, search) !== null;
}

export function isDeptDfdApproved(deptId: string, state: GuideProgressState): boolean {
  const withFlows = state.processes
    .filter((p) => p.department === deptId)
    .map((p) =>
      coverageOf(
        p,
        state.ropa.find((r) => r.id === p.id),
        state.dfds.find((d) => d.id === p.department),
      ),
    )
    .filter((st) => st !== 'missing');
  return withFlows.length > 0 && withFlows.every((st) => st === 'approved');
}

export function defaultPanelFolded(stepId: StepId, effectiveWidth: number): boolean {
  if (stepId === 'framework') return effectiveWidth < 1440;
  if (stepId === 'lineage') return effectiveWidth < 1536;
  return false;
}

export function isPanelFolded(
  stepId: StepId,
  userFolded: boolean | undefined,
  effectiveWidth: number,
  isPeek: boolean,
): boolean {
  if (isPeek) return false;
  if (userFolded !== undefined) return userFolded;
  return defaultPanelFolded(stepId, effectiveWidth);
}

export interface WhatToDoRow {
  num: number;
  text: string;
  showMe?: string;
  openDept?: { deptId: string; deptName: string };
}

export function lineageWhatToDo(
  items: WhatToDoItem[],
  state: GuideProgressState,
): WhatToDoRow[] {
  const unapproved = firstUnapprovedDiagramDept(
    state.processes,
    state.ropa,
    state.dfds,
    state.departments,
  );
  if (!unapproved) {
    return items.slice(2).map((item, idx) => ({
      num: idx + 1,
      text: item.text,
      showMe: item.showMe,
    }));
  }
  const approvedCount = state.processes.filter(
    (p) =>
      coverageOf(
        p,
        state.ropa.find((r) => r.id === p.id),
        state.dfds.find((d) => d.id === p.department),
      ) === 'approved',
  ).length;

  return items.map((item, idx) => {
    if (idx === 0) {
      const tpl = approvedCount > 0 ? LINEAGE_MORE_TEXT : item.text;
      return {
        num: 1,
        text: tpl.replace('{department}', unapproved.deptName),
        showMe: item.showMe,
        openDept: unapproved,
      };
    }
    return {
      num: idx + 1,
      text: item.text,
      showMe: item.showMe,
    };
  });
}

export function firstUnapprovedDiagramDept(
  processes: BusinessProcess[],
  ropa: RopaRecord[],
  dfds: Dfd[],
  departments: Department[],
): { deptId: string; deptName: string } | null {
  for (const p of processes) {
    const st = coverageOf(
      p,
      ropa.find((r) => r.id === p.id),
      dfds.find((d) => d.id === p.department),
    );
    if (st === 'draft' || st === 'stale') {
      const dept = departments.find((d) => d.id === p.department);
      if (dept) return { deptId: dept.id, deptName: dept.name };
    }
  }
  return null;
}
