import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { COMPANIES } from '../mock/companies';
import { useApp } from '../store/app';
import type { GuideProgressState } from './progress';
import { guideForUser, useGuide } from './store';

export function useGuideProgress() {
  const params = useParams<{ companyId?: string }>();
  const lastCompanyId = useApp((s) => s.lastCompanyId);
  const companyEdits = useApp((s) => s.companyEdits);
  const records = useApp((s) => s.records);
  const processes = useApp((s) => s.processes);

  const userId = useAuth((s) => s.userId);
  const byUser = useGuide((s) => s.byUser);
  const prefs = guideForUser(byUser, userId);

  const companyId = params.companyId ?? lastCompanyId ?? COMPANIES[0].id;
  const company = COMPANIES.find((c) => c.id === companyId) ?? COMPANIES[0];

  const state: GuideProgressState = useMemo(
    () => ({
      companyDetails: { ...company.details, ...(companyEdits[company.id] ?? {}) },
      legalEntities: records.legalEntities,
      departments: records.departments,
      controls: records.controls,
      gaps: records.gaps,
      processes,
      ropa: records.ropa,
      dfds: records.dfds,
      viewed: prefs.viewed,
    }),
    [company.details, company.id, companyEdits, prefs.viewed, processes, records.controls, records.departments, records.dfds, records.gaps, records.legalEntities, records.ropa],
  );

  return {
    companyId: company.id,
    companyName: company.name,
    userId: userId ?? 'anon',
    prefs,
    state,
  };
}
