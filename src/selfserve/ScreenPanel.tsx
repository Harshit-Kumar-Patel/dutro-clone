import clsx from 'clsx';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { useApp } from '../store/app';
import { FRAMEWORK_LIST_NOTE, STEP_BY_ID } from './content';
import {
  isPanelFolded,
  lineageWhatToDo,
  rightNow,
  stepForLocation,
  type WhatToDoRow,
} from './progress';
import { useGuide } from './store';
import { useGuideProgress } from './useGuideProgress';

function findLabelElement(label: string): HTMLElement | null {
  const main = document.querySelector('main');
  if (!main) return null;
  const target = label.trim().toLowerCase();
  let firstMatch: HTMLElement | null = null;
  const elements = main.querySelectorAll('*');
  for (const el of elements) {
    if (el.tagName === 'OPTION' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    if (el.closest('[role="dialog"]')) continue;
    if (el.getClientRects().length === 0) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    let ownText = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) ownText += node.textContent ?? '';
    }
    if (ownText.trim().toLowerCase() !== target) continue;
    if (el.closest('th')) return el as HTMLElement;
    if (!firstMatch) firstMatch = el as HTMLElement;
  }
  return firstMatch;
}

export function ScreenPanel() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { companyId, companyName, userId, prefs, state } = useGuideProgress();
  const peekStep = useGuide((s) => s.peekStep);
  const setPeekStep = useGuide((s) => s.setPeekStep);
  const setFolded = useGuide((s) => s.setFolded);

  const uiScale = useApp((s) => s.uiScale);
  const currentStep = stepForLocation(pathname, search);
  const [openWords, setOpenWords] = useState<Record<string, boolean>>({});
  const [presentActions, setPresentActions] = useState<Record<string, boolean>>({});
  const [presentWords, setPresentWords] = useState<Record<string, boolean>>({});
  const [winWidth, setWinWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const ringTimerRef = useRef<number | null>(null);
  const highlightedElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!prefs.on && peekStep && peekStep !== currentStep) {
      setPeekStep(null);
    }
  }, [currentStep, peekStep, prefs.on, setPeekStep]);

  const visible = Boolean(
    currentStep && (prefs.on || peekStep === currentStep),
  );
  const step = currentStep ? STEP_BY_ID[currentStep] : null;
  const isPeek = !prefs.on && peekStep === currentStep;
  const zoom = uiScale / 100;
  const effectiveWidth = winWidth / zoom;
  const folded = currentStep
    ? isPanelFolded(currentStep, prefs.folded[currentStep], effectiveWidth, isPeek)
    : false;

  useEffect(() => {
    setOpenWords({});
  }, [currentStep]);

  useEffect(() => {
    if (!visible || !step || folded) return;
    const targets = step.whatToDo.map((w) => w.showMe).filter((x): x is string => Boolean(x));
    const check = () => {
      const next: Record<string, boolean> = {};
      for (const t of targets) {
        next[t] = Boolean(document.querySelector(`[data-action="${t}"]`));
      }
      setPresentActions(next);

      const nextWords: Record<string, boolean> = {};
      for (const w of step.words) {
        nextWords[w.label] = Boolean(findLabelElement(w.label));
      }
      setPresentWords(nextWords);
    };
    check();
    const obs = new MutationObserver(check);
    const root = document.querySelector('main') ?? document.body;
    obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-action'] });
    return () => obs.disconnect();
  }, [folded, step, visible]);

  useEffect(() => {
    return () => {
      if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
      if (highlightedElRef.current) {
        highlightedElRef.current.style.outline = '';
        highlightedElRef.current.style.outlineOffset = '';
      }
    };
  }, []);

  if (!visible || !step || !currentStep) return null;

  const highlightElement = (el: HTMLElement | null) => {
    if (!el) return;
    if (highlightedElRef.current && highlightedElRef.current !== el) {
      highlightedElRef.current.style.outline = '';
      highlightedElRef.current.style.outlineOffset = '';
    }
    if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.style.outline = '2px solid var(--color-primary, #367AFF)';
    el.style.outlineOffset = '2px';
    highlightedElRef.current = el;
    ringTimerRef.current = window.setTimeout(() => {
      el.style.outline = '';
      el.style.outlineOffset = '';
      if (highlightedElRef.current === el) highlightedElRef.current = null;
    }, 2500);
  };

  const showMe = (actionId: string) => {
    highlightElement(document.querySelector<HTMLElement>(`[data-action="${actionId}"]`));
  };

  if (folded) {
    return (
      <aside
        aria-label="About this screen"
        className="w-10 shrink-0 border-l border-hair bg-card"
      >
        <button
          type="button"
          onClick={() => setFolded(userId, currentStep, false)}
          aria-label="Expand About this screen"
          className="flex h-full w-full flex-col items-center gap-3 py-3 text-muted hover:bg-soft hover:text-head focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <ChevronLeft size={15} />
          <span className="text-[11px] font-medium tracking-wide [writing-mode:vertical-rl] rotate-180">
            About this screen
          </span>
        </button>
      </aside>
    );
  }

  const whatToDoRows: WhatToDoRow[] =
    currentStep === 'lineage'
      ? lineageWhatToDo(step.whatToDo, state)
      : step.whatToDo.map((item, idx) => ({
          num: idx + 1,
          text: item.text,
          showMe: item.showMe,
        }));
  const rightNowLines = rightNow(currentStep, state);

  return (
    <aside
      aria-label="About this screen"
      className="flex w-[288px] shrink-0 flex-col border-l border-hair bg-card"
    >
      <div className="flex items-center justify-between border-b border-hair px-4 py-2.5">
        <h2 className="text-xs font-semibold text-head">About this screen</h2>
        {isPeek ? (
          <button
            type="button"
            aria-label="Close About this screen"
            onClick={() => setPeekStep(null)}
            className="rounded-sm p-1 text-muted hover:bg-soft hover:text-head focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <X size={14} />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Fold About this screen"
            onClick={() => setFolded(userId, currentStep, true)}
            className="rounded-sm p-1 text-muted hover:bg-soft hover:text-head focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <ChevronRight size={14} />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-xs leading-relaxed">
        <section className="space-y-1">
          <h3 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
            What this is
          </h3>
          <p className="text-head">{step.whatThisIs}</p>
        </section>

        <section className="space-y-1">
          <h3 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
            Why it matters
          </h3>
          <p className="text-head">{step.whyItMatters}</p>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
            What to do
          </h3>
          <ol className="space-y-2">
            {whatToDoRows.map((row) => (
              <li key={row.num} className="flex gap-2 text-head">
                <span className="shrink-0 font-semibold text-muted">{row.num}.</span>
                <div className="space-y-1">
                  <p>{row.text}</p>
                  {row.showMe && presentActions[row.showMe] && (
                    <button
                      type="button"
                      onClick={() => showMe(row.showMe!)}
                      className="text-[11px] font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      Show me
                    </button>
                  )}
                  {row.openDept && (
                    <div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          navigate(
                            `/c/${companyId}/discovery/${row.openDept!.deptId}?tab=dfd`,
                          )
                        }
                      >
                        Open {row.openDept.deptName}&apos;s diagram
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {currentStep === 'framework' && (
            <p className="pt-1 text-xs text-muted">{FRAMEWORK_LIST_NOTE}</p>
          )}
        </section>

        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
            Right now in {companyName}
          </h3>
          <ul className="space-y-1 rounded-sm border border-hair bg-soft px-3 py-2 text-head">
            {rightNowLines.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        </section>

        <section className="space-y-1">
          <h3 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
            What happens next
          </h3>
          <p className="text-head">{step.whatHappensNext}</p>
        </section>

        {step.words.some((w) => presentWords[w.label]) && (
          <section className="space-y-1.5">
            <h3 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
              Words on this screen
            </h3>
            <div className="space-y-1">
              {step.words
                .filter((w) => presentWords[w.label])
                .map((word) => {
                  const expanded = Boolean(openWords[word.label]);
                  return (
                    <div key={word.label} className="rounded-sm border border-hair bg-soft">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => {
                          const nextOpen = !expanded;
                          setOpenWords((prev) => ({ ...prev, [word.label]: nextOpen }));
                          if (nextOpen) highlightElement(findLabelElement(word.label));
                        }}
                        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-medium text-head hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                      >
                        <span>{word.label}</span>
                        <span className="text-muted">{expanded ? '−' : '+'}</span>
                      </button>
                      {expanded && (
                        <p className="border-t border-hair px-2.5 py-2 text-xs text-muted">
                          {word.meaning}
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
