import clsx from 'clsx';
import { ArrowLeft, ArrowRight, Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { OUTSIDE_COPY, STEP_BY_ID, STEPS } from './content';
import {
  dfdSideStepDeptId,
  firstUnapprovedDiagramDept,
  isDeptDfdApproved,
  stepForLocation,
  stepStatus,
  type StepStatus,
} from './progress';
import { useGuide } from './store';
import { useGuideProgress } from './useGuideProgress';

function statusChipClass(status: StepStatus): string {
  switch (status) {
    case 'Done':
    case 'Viewed':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
    case 'In progress':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25';
    default:
      return 'bg-soft text-muted border-hair';
  }
}

export function StepBar() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { companyId, userId, prefs, state } = useGuideProgress();
  const lastStep = prefs.lastStep ?? 'details';
  const setLastStep = useGuide((s) => s.setLastStep);
  const markViewed = useGuide((s) => s.markViewed);
  const setFinishOpen = useGuide((s) => s.setFinishOpen);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const currentStep = stepForLocation(pathname, search);
  const sideDeptId = dfdSideStepDeptId(pathname, search);

  useEffect(() => {
    if (!prefs.on || !currentStep) return;
    setLastStep(userId, currentStep);
    markViewed(userId, currentStep);
  }, [currentStep, markViewed, prefs.on, setLastStep, userId]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [menuOpen]);

  if (!prefs.on) return null;

  if (sideDeptId) {
    const approved = isDeptDfdApproved(sideDeptId, state);
    return (
      <div className="shrink-0 border-b border-hair bg-card px-6 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-head">
            {approved
              ? OUTSIDE_COPY.sideStepApproved
              : OUTSIDE_COPY.sideStepMessage}
          </p>
          <Button size="sm" variant="primary" onClick={() => navigate(`/c/${companyId}/lineage`)}>
            {OUTSIDE_COPY.sideStepButton}
          </Button>
        </div>
      </div>
    );
  }

  if (!currentStep) {
    const lastIdx = Math.max(0, STEPS.findIndex((s) => s.id === lastStep));
    const lastDef = STEPS[lastIdx] ?? STEPS[0];
    return (
      <div className="shrink-0 border-b border-hair bg-card px-6 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">{OUTSIDE_COPY.message}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(lastDef.route(companyId))}
          >
            Back to step {lastIdx + 1}: {lastDef.name}
          </Button>
        </div>
      </div>
    );
  }

  const stepIndex = STEPS.findIndex((s) => s.id === currentStep);
  const step = STEP_BY_ID[currentStep];
  const status = stepStatus(currentStep, state);
  const prevStep = stepIndex > 0 ? STEPS[stepIndex - 1] : null;
  const nextStep = stepIndex < STEPS.length - 1 ? STEPS[stepIndex + 1] : null;
  const unapprovedDept =
    currentStep === 'lineage'
      ? firstUnapprovedDiagramDept(
          state.processes,
          state.ropa,
          state.dfds,
          state.departments,
        )
      : null;
  const doThisLine =
    currentStep === 'lineage' && status === 'To do' && step.doThisEmpty
      ? step.doThisEmpty
      : step.doThis;

  return (
    <div className="shrink-0 border-b border-hair bg-card px-6 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold tracking-wider text-primary uppercase">
              COMPANY LANDSCAPE
            </span>
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-sm border border-hair bg-soft px-2 py-0.5 text-xs font-medium text-head hover:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <span>
                  Step {stepIndex + 1} of {STEPS.length}
                </span>
                <ChevronDown size={13} className="text-muted" />
              </button>
              {menuOpen && (
                <div className="absolute top-full left-0 z-50 mt-1 w-72 rounded-md border border-hair bg-card p-1 shadow-lg">
                  {STEPS.map((s, idx) => {
                    const st = stepStatus(s.id, state);
                    const active = s.id === currentStep;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate(s.route(companyId));
                        }}
                        className={clsx(
                          'flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs transition-colors',
                          active ? 'bg-primary-soft text-primary' : 'text-head hover:bg-soft',
                        )}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="w-4 text-[11px] font-semibold text-muted">
                            {idx + 1}.
                          </span>
                          <span className="truncate font-medium">{s.name}</span>
                        </span>
                        <span
                          className={clsx(
                            'inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium',
                            statusChipClass(st),
                          )}
                        >
                          {(st === 'Done' || st === 'Viewed') && <Check size={10} />}
                          {st}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <span className="text-sm font-semibold text-head">{step.name}</span>
            <span
              className={clsx(
                'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] font-medium',
                statusChipClass(status),
              )}
            >
              {(status === 'Done' || status === 'Viewed') && <Check size={11} />}
              {status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-xs text-muted">{doThisLine}</p>
            {unapprovedDept && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(`/c/${companyId}/discovery/${unapprovedDept.deptId}?tab=dfd`)
                }
              >
                Open {unapprovedDept.deptName}&apos;s diagram
              </Button>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {prevStep && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate(prevStep.route(companyId))}
            >
              <ArrowLeft size={13} /> Back
            </Button>
          )}
          {nextStep ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => navigate(nextStep.route(companyId))}
            >
              Next: {nextStep.name} <ArrowRight size={13} />
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => setFinishOpen(true)}>
              Finish
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
