import clsx from 'clsx';
import { HelpCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { stepForLocation } from './progress';
import { guideForUser, useGuide } from './store';

export function GuideSwitch() {
  const userId = useAuth((s) => s.userId) ?? 'anon';
  const byUser = useGuide((s) => s.byUser);
  const peekStep = useGuide((s) => s.peekStep);
  const setOn = useGuide((s) => s.setOn);
  const setPeekStep = useGuide((s) => s.setPeekStep);

  const prefs = guideForUser(byUser, userId);
  const { pathname, search } = useLocation();
  const currentStep = stepForLocation(pathname, search);

  return (
    <div className="flex items-center gap-1.5">
      {!prefs.on && currentStep && (
        <button
          type="button"
          onClick={() => setPeekStep(peekStep === currentStep ? null : currentStep)}
          title="About this screen"
          aria-label="About this screen"
          aria-pressed={peekStep === currentStep}
          className={clsx(
            'grid h-7 w-7 place-items-center rounded-sm border text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
            peekStep === currentStep
              ? 'border-primary bg-primary-soft text-primary'
              : 'border-hair bg-card text-muted hover:text-head',
          )}
        >
          <HelpCircle size={14} />
        </button>
      )}
      <div className="flex items-center gap-2 rounded-sm border border-hair bg-soft px-2 py-1">
        <span className="text-[11px] font-medium text-head">Guide</span>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.on}
          aria-label="Guide"
          onClick={() => setOn(userId, !prefs.on)}
          className={clsx(
            'relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
            prefs.on ? 'bg-primary' : 'bg-line',
          )}
        >
          <span
            className={clsx(
              'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform',
              prefs.on ? 'translate-x-4' : 'translate-x-0.5',
            )}
          />
        </button>
      </div>
    </div>
  );
}
