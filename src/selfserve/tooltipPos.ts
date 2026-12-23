export interface TooltipPosition {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

export function getPageZoom(): number {
  if (typeof document === 'undefined') return 1;
  const raw = document.documentElement.style.zoom;
  if (!raw) return 1;
  const parsed = raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** Rough height of a tip: 12px text wraps at about 38 characters a line. */
export function estimateTipHeight(text: string): number {
  return 18 + 20 * Math.ceil(text.length / 38);
}

/** `top` is the tip's top edge when it sits below the anchor, and its bottom edge when above. */
export function computeTooltipPosition(
  anchorRect: DOMRect,
  tipWidth = 260,
  tipHeight = 84,
): TooltipPosition {
  const z = getPageZoom();
  const vw = (typeof window !== 'undefined' ? window.innerWidth : 1280) / z;
  const vh = (typeof window !== 'undefined' ? window.innerHeight : 800) / z;

  const rectLeft = anchorRect.left / z;
  const rectRight = anchorRect.right / z;
  const rectTop = anchorRect.top / z;
  const rectBottom = anchorRect.bottom / z;

  const gap = 8;
  const pad = 8;

  const fitsBelow = rectBottom + gap + tipHeight <= vh - pad;
  const placement: 'top' | 'bottom' = fitsBelow || rectTop - gap - tipHeight < pad ? 'bottom' : 'top';
  const top =
    placement === 'bottom'
      ? Math.min(vh - pad - tipHeight, rectBottom + gap)
      : rectTop - gap;

  const center = (rectLeft + rectRight) / 2;
  const left = Math.max(pad, Math.min(vw - pad - tipWidth, center - tipWidth / 2));

  return { top, left, placement };
}
