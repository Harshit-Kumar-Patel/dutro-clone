import { describe, expect, it, beforeEach } from 'vitest';
import { COMPANIES } from '../mock/companies';
import { useApp } from '../store/app';
import { decisionNoteFor, HOVER_TIPS, STEP_BY_ID, STEPS, type StepId } from './content';
import {
  isDeptDfdApproved,
  isPanelFolded,
  lineageWhatToDo,
  rightNow,
  stepForLocation,
  stepStatus,
  type GuideProgressState,
} from './progress';
import { guideForUser, useGuide, type UserGuidePrefs } from './store';

const pageFiles = import.meta.glob('/src/pages/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function seedProgressState(): GuideProgressState {
  const app = useApp.getState();
  const company = COMPANIES[0];
  return {
    companyDetails: { ...company.details, ...(app.companyEdits[company.id] ?? {}) },
    legalEntities: app.records.legalEntities,
    departments: app.records.departments,
    controls: app.records.controls,
    gaps: app.records.gaps,
    processes: app.processes,
    ropa: app.records.ropa,
    dfds: app.records.dfds,
    viewed: [],
  };
}

describe('Dutro Guide (self-serve)', () => {
  beforeEach(() => {
    useApp.getState().resetDemo();
    useGuide.getState().reset();
  });

  it('1. stepStatus matches section 2 for untouched seed', () => {
    const state = seedProgressState();
    expect(stepStatus('details', state)).toBe('Done');
    expect(stepStatus('entities', state)).toBe('In progress');
    expect(stepStatus('departments', state)).toBe('In progress');
    expect(stepStatus('framework', state)).toBe('In progress');
    expect(stepStatus('dashboard', state)).toBe('To do');
    expect(stepStatus('lineage', state)).toBe('To do');
    expect(stepStatus('workspace', state)).toBe('To do');
  });

  it('2. rightNow matches section 6 for untouched seed', () => {
    const state = seedProgressState();
    expect(rightNow('details', state)).toEqual(['All seven company details are filled in.']);
    expect(rightNow('entities', state)).toEqual(['Test Corp Mexico has no owner. Add one with the pencil icon.']);
    expect(rightNow('departments', state)).toEqual([
      'Admin and Marketing have no owner. Add them with the pencil icon.',
      'Admin has the type Other, so its questionnaire starts empty.',
    ]);
    expect(rightNow('framework', state)).toEqual([
      '127 of 130 controls are Not Started.',
      '110 controls are Untagged, so no department is responsible for them.',
    ]);
    expect(rightNow('lineage', state)).toEqual([
      '0 of 6 business processes are on the map.',
      '4 are waiting for their diagram to be approved.',
      '2 have no data flows recorded, so they can\'t appear yet.',
    ]);
  });

  it('3. approving the HR diagram moves step 6 to In progress and updates rightNow', () => {
    const state = seedProgressState();
    const hrDfd = state.dfds.find((d) => d.id === 'hr');
    expect(hrDfd).toBeDefined();

    const updated: GuideProgressState = {
      ...state,
      dfds: state.dfds.map((d) =>
        d.id === 'hr'
          ? {
              ...d,
              status: 'Approved',
              snapshot: undefined,
            }
          : d,
      ),
    };

    expect(stepStatus('lineage', updated)).toBe('In progress');
    expect(rightNow('lineage', updated)[0]).toBe('2 of 6 business processes are on the map.');
  });

  it('4. every id in HOVER_TIPS exists as data-action or actionId in src/pages', () => {
    const pageSource = Object.values(pageFiles).join('\n');

    const missing = Object.keys(HOVER_TIPS).filter((id) => {
      const hasDataAction =
        pageSource.includes(`data-action="${id}"`) ||
        pageSource.includes(`data-action='${id}'`);
      const hasActionId =
        pageSource.includes(`actionId: '${id}'`) ||
        pageSource.includes(`actionId="${id}"`) ||
        pageSource.includes(`actionId: "${id}"`);
      return !hasDataAction && !hasActionId;
    });

    expect(missing).toEqual([]);
  });

  it('5. every word label of every step exists in its page source under src/pages/company', () => {
    expect(STEPS.map((s) => s.words.length)).toEqual([6, 3, 4, 6, 9, 6, 3]);
    const fileForStep: Record<StepId, string> = {
      details: '/src/pages/company/CompanyProfile.tsx',
      entities: '/src/pages/company/CompanyProfile.tsx',
      departments: '/src/pages/company/CompanyProfile.tsx',
      framework: '/src/pages/company/Framework.tsx',
      dashboard: '/src/pages/company/Dashboard.tsx',
      lineage: '/src/pages/company/Lineage.tsx',
      workspace: '/src/pages/company/Workspace.tsx',
    };
    const missing: string[] = [];
    for (const step of STEPS) {
      const src = (pageFiles[fileForStep[step.id]] ?? '').toLowerCase();
      for (const w of step.words) {
        if (!src.includes(w.label.toLowerCase())) {
          missing.push(`${step.id}:${w.label}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('6. stepForLocation maps all seven routes, /profile without tab, and /vendors', () => {
    expect(stepForLocation('/c/test-corp/profile', '')).toBe('details');
    expect(stepForLocation('/c/test-corp/profile', '?tab=overview')).toBe('details');
    expect(stepForLocation('/c/test-corp/profile', '?tab=legal-entities')).toBe('entities');
    expect(stepForLocation('/c/test-corp/profile', '?tab=departments')).toBe('departments');
    expect(stepForLocation('/c/test-corp/framework', '')).toBe('framework');
    expect(stepForLocation('/c/test-corp/dashboard', '')).toBe('dashboard');
    expect(stepForLocation('/c/test-corp/lineage', '')).toBe('lineage');
    expect(stepForLocation('/c/test-corp/workspace', '')).toBe('workspace');
    expect(stepForLocation('/c/test-corp/vendors', '')).toBeNull();
  });

  it('7. panel default fold at 1280, 1440 and 1536px for framework, lineage and details', () => {
    expect(isPanelFolded('framework', undefined, 1280, false)).toBe(true);
    expect(isPanelFolded('framework', undefined, 1440, false)).toBe(false);
    expect(isPanelFolded('framework', undefined, 1536, false)).toBe(false);

    expect(isPanelFolded('lineage', undefined, 1280, false)).toBe(true);
    expect(isPanelFolded('lineage', undefined, 1440, false)).toBe(true);
    expect(isPanelFolded('lineage', undefined, 1536, false)).toBe(false);

    expect(isPanelFolded('details', undefined, 1280, false)).toBe(false);
    expect(isPanelFolded('details', undefined, 1440, false)).toBe(false);
    expect(isPanelFolded('details', undefined, 1536, false)).toBe(false);

    // User choice wins, and peek always opens
    expect(isPanelFolded('framework', false, 1280, false)).toBe(false);
    expect(isPanelFolded('framework', true, 1536, false)).toBe(true);
    expect(isPanelFolded('lineage', true, 1280, true)).toBe(false);
  });

  it('8. Data Lineage What to do list handles all three approval states', () => {
    const base = seedProgressState();
    const items = STEP_BY_ID.lineage.whatToDo;

    // 1) None approved
    const state0 = lineageWhatToDo(items, base);
    expect(state0).toHaveLength(4);
    expect(state0[0]?.num).toBe(1);
    expect(state0[0]?.text).toContain("The map is empty for now. Select Open HR's diagram");
    expect(state0[0]?.openDept?.deptId).toBe('hr');

    // 2) At least one approved, another waiting
    const withHrApproved: GuideProgressState = {
      ...base,
      dfds: base.dfds.map((d) =>
        d.id === 'hr' ? { ...d, status: 'Approved', snapshot: undefined } : d,
      ),
    };
    expect(isDeptDfdApproved('hr', withHrApproved)).toBe(true);
    const state1 = lineageWhatToDo(items, withHrApproved);
    expect(state1).toHaveLength(4);
    expect(state1[0]?.num).toBe(1);
    expect(state1[0]?.text).toBe(
      "To add more to the map, select Open Finance's diagram, check it, then select Approve diagram.",
    );
    expect(state1[0]?.openDept?.deptId).toBe('finance');

    // 3) No diagram waiting -> items 1 and 2 hidden, remaining numbered from 1
    const withAllApproved: GuideProgressState = {
      ...base,
      dfds: base.dfds.map((d) => ({ ...d, status: 'Approved', snapshot: undefined })),
    };
    const state2 = lineageWhatToDo(items, withAllApproved);
    expect(state2).toHaveLength(2);
    expect(state2[0]?.num).toBe(1);
    expect(state2[0]?.text).toContain('Switch between views');
    expect(state2[1]?.num).toBe(2);
    expect(state2[1]?.text).toContain('Under Request impact');
  });

  it('9. lastStep is saved per user, survives reload, and falls back to details', () => {
    useGuide.getState().setLastStep('u-admin', 'framework');
    expect(guideForUser(useGuide.getState().byUser, 'u-admin').lastStep).toBe('framework');

    // Simulate reload via persist rehydrate / partialize shape
    const persisted = JSON.stringify({
      state: { byUser: useGuide.getState().byUser },
      version: 1,
    });
    const parsed = JSON.parse(persisted) as { state: { byUser: ReturnType<typeof useGuide.getState>['byUser'] } };
    expect(guideForUser(parsed.state.byUser, 'u-admin').lastStep).toBe('framework');

    // Saved data without lastStep falls back to details (step 1)
    const legacy: Record<string, UserGuidePrefs> = {
      'u-legacy': { on: true, welcomed: true, viewed: ['details'], folded: {} },
    };
    expect(guideForUser(legacy, 'u-legacy').lastStep).toBe('details');
  });

  it('10. department.type note handles HR, Engineering, Other and empty value', () => {
    expect(decisionNoteFor('department.type', 'HR')).toBe(
      'This department gets the standard questionnaire, with examples and extra questions written for HR.',
    );
    expect(decisionNoteFor('department.type', 'Engineering')).toBe(
      'This department gets the standard questionnaire. Dutro has no examples or extra questions for Engineering yet, so it offers the HR ones.',
    );
    expect(decisionNoteFor('department.type', 'Other')).toBe(
      'Other starts with an empty questionnaire, so you write every question yourself. Pick a closer match if there is one.',
    );
    expect(decisionNoteFor('department.type', '')).toBe(
      'Pick the closest match. It decides which examples and extra questions Dutro offers this department. If you leave this empty, Dutro saves it as Other.',
    );
  });

  it('11. rightNow fallback lines match section 5 for every step that has one', () => {
    const base = seedProgressState();
    const complete: GuideProgressState = {
      ...base,
      legalEntities: base.legalEntities.map((e) => ({
        ...e,
        owner: e.owner || 'Owner',
        regulations: e.regulations?.length ? e.regulations : ['DPDPA 2023'],
      })),
      departments: base.departments.map((d) => ({
        ...d,
        owner: d.owner && d.owner !== '—' ? d.owner : 'Owner',
        type: d.type === 'Other' ? 'IT' : d.type,
      })),
      controls: base.controls.map((c) => ({
        ...c,
        inScope: true,
        status: 'Not Started',
        departments: ['hr'],
      })),
      gaps: [],
      channels: [
        { id: 'general', name: 'General', group: 'GENERAL', unread: 0 },
      ],
    };

    expect(rightNow('details', complete)).toEqual(['All seven company details are filled in.']);
    expect(rightNow('entities', complete)).toEqual([
      'Every legal entity has its laws and an owner recorded.',
    ]);
    expect(rightNow('departments', complete)).toEqual([
      'Every department has an owner, and none has the type Other.',
    ]);
    expect(
      rightNow('framework', {
        ...complete,
        controls: complete.controls.map((c) => ({ ...c, status: 'Compliant' })),
      }),
    ).toEqual(['Every control in scope has a status and a department.']);
    expect(rightNow('dashboard', complete)).toEqual([
      'No control is Compliant yet, and no gaps are open.',
    ]);
    expect(rightNow('workspace', complete)).toEqual(['There are no unread messages.']);
  });
});
