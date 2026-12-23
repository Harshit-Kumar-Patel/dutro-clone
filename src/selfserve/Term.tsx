import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../auth/useAuth';
import { FEATURES } from '../lib/features';
import { stepWordMeaning, type StepId } from './content';
import { guideForUser, useGuide } from './store';
import { computeTooltipPosition, estimateTipHeight, type TooltipPosition } from './tooltipPos';

export function Term({ step, label, children }: { step: StepId; label: string; children: ReactNode }) {
  const userId = useAuth((s) => s.userId);
  const byUser = useGuide((s) => s.byUser);
  const prefs = guideForUser(byUser, userId);
  const meaning = stepWordMeaning(step, label);

  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<TooltipPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();

  const active = FEATURES.selfServe && prefs.on && Boolean(meaning);

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    setPos(computeTooltipPosition(el.getBoundingClientRect(), 260, estimateTipHeight(meaning ?? '')));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDocDown = (e: MouseEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  if (!active) return <>{children}</>;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={() => setOpen(false)}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          if (open) setOpen(false);
          else show();
        }}
        className="inline cursor-help rounded-xs border-b border-dotted border-primary/70 text-left font-inherit text-inherit focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        {children}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              top: pos.top,
              left: pos.left,
              transform: pos.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className="pointer-events-none fixed z-[90] max-w-[260px] rounded-md border border-hair bg-card px-3 py-2 text-xs leading-relaxed font-normal text-head shadow-lg"
          >
            {meaning}
          </div>,
          document.body,
        )}
    </>
  );
}
