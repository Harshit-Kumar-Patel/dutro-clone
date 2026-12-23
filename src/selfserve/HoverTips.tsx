import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../auth/useAuth';
import { FEATURES } from '../lib/features';
import { HOVER_TIPS } from './content';
import { guideForUser, useGuide } from './store';
import { computeTooltipPosition, estimateTipHeight, type TooltipPosition } from './tooltipPos';

interface ActiveTip {
  text: string;
  pos: TooltipPosition;
}

export function HoverTips() {
  const userId = useAuth((s) => s.userId);
  const byUser = useGuide((s) => s.byUser);
  const active = FEATURES.selfServe && guideForUser(byUser, userId).on;

  const [tip, setTip] = useState<ActiveTip | null>(null);
  const timerRef = useRef<number | null>(null);
  const currentElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active) {
      setTip(null);
      return;
    }

    const clear = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      currentElRef.current = null;
      setTip(null);
    };

    const scheduleFor = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      const el = target.closest<HTMLElement>('[data-action]');
      if (!el) return;
      const actionId = el.dataset.action;
      if (!actionId) return;
      const text = HOVER_TIPS[actionId];
      if (!text) return;

      if (el.closest('[role="dialog"]') && actionId !== 'company.framework.controls.wipe') {
        return;
      }

      if (currentElRef.current === el) return;
      clear();
      currentElRef.current = el;

      timerRef.current = window.setTimeout(() => {
        if (!document.contains(el)) return;
        const pos = computeTooltipPosition(el.getBoundingClientRect(), 260, estimateTipHeight(text));
        setTip({ text, pos });
      }, 400);
    };

    const onPointerOver = (e: PointerEvent) => {
      scheduleFor(e.target);
    };

    const onPointerOut = (e: PointerEvent) => {
      const cur = currentElRef.current;
      if (!cur) return;
      const related = e.relatedTarget as Node | null;
      if (related && cur.contains(related)) return;
      if (e.target instanceof Node && cur.contains(e.target)) {
        clear();
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      scheduleFor(e.target);
    };

    const onFocusOut = (e: FocusEvent) => {
      const cur = currentElRef.current;
      if (!cur) return;
      const related = e.relatedTarget as Node | null;
      if (related && cur.contains(related)) return;
      clear();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear();
    };

    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('pointerdown', clear, true);
    document.addEventListener('click', clear, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', clear, true);

    return () => {
      clear();
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('pointerdown', clear, true);
      document.removeEventListener('click', clear, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', clear, true);
    };
  }, [active]);

  if (!active || !tip) return null;

  return createPortal(
    <div
      role="tooltip"
      style={{
        top: tip.pos.top,
        left: tip.pos.left,
        transform: tip.pos.placement === 'top' ? 'translateY(-100%)' : undefined,
      }}
      className="pointer-events-none fixed z-[90] max-w-[260px] rounded-md border border-hair bg-card px-3 py-2 text-xs leading-relaxed text-head shadow-lg"
    >
      {tip.text}
    </div>,
    document.body,
  );
}
