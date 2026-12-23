import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../components/ui';
import { FINISH_COPY, STEPS } from './content';
import { stepStatus, type StepStatus } from './progress';
import { useGuide } from './store';
import { useGuideProgress } from './useGuideProgress';

function badgeClass(status: StepStatus): string {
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

export function Finish() {
  const navigate = useNavigate();
  const { companyId, state } = useGuideProgress();
  const finishOpen = useGuide((s) => s.finishOpen);
  const setFinishOpen = useGuide((s) => s.setFinishOpen);

  const firstDept = [...state.departments]
    .filter((d) => d.type !== 'Other')
    .sort((a, b) => a.name.localeCompare(b.name))[0];

  const close = () => setFinishOpen(false);

  return (
    <Modal
      open={finishOpen}
      title={FINISH_COPY.title}
      onClose={close}
      width={500}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Close
          </Button>
          {firstDept && (
            <Button
              variant="primary"
              onClick={() => {
                close();
                navigate(`/c/${companyId}/discovery/${firstDept.id}`);
              }}
            >
              Open Discovery
            </Button>
          )}
        </>
      }
    >
      <p className="text-sm leading-relaxed text-head">{FINISH_COPY.body}</p>
      <div className="divide-y divide-hair rounded-sm border border-hair">
        {STEPS.map((s, idx) => {
          const st = stepStatus(s.id, state);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                close();
                navigate(s.route(companyId));
              }}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <span className="font-medium text-head">
                <span className="mr-2 text-muted">{idx + 1}.</span>
                {s.name}
              </span>
              <span
                className={clsx(
                  'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] font-medium',
                  badgeClass(st),
                )}
              >
                {(st === 'Done' || st === 'Viewed') && <Check size={11} />}
                {st}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs leading-relaxed text-muted">{FINISH_COPY.next}</p>
    </Modal>
  );
}
