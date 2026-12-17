import { useEffect } from 'react';
import { matchRoutes, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { useUi } from '../store/ui';
import { showForbidden } from '../toast/toast';
import { actionById, WIRED_ACTION_IDS, type ActionDef, type ActionLandscape } from './actions';
import { modeFor, ruleFor, SCREEN_FOR_ROUTE, usePolicy, type ActionKind } from './policy';
import { resolveActionLabel, withApproval } from './run';
import { useStudio } from './studio';

const ROUTE_PATTERNS = [
  '/companies',
  '/admin',
  '/admin/projects',
  '/admin/users',
  '/admin/prompts',
  '/admin/case-laws',
  '/admin/approvals',
  '/c/:companyId/profile',
  '/c/:companyId/framework',
  '/c/:companyId/dashboard',
  '/c/:companyId/lineage',
  '/c/:companyId/workspace',
  '/c/:companyId/discovery/:deptId',
  '/c/:companyId/discovery/:deptId/process/:processId',
  '/c/:companyId/discovery/:deptId/process/:processId/control-mapping',
  '/c/:companyId/discovery/:deptId/process/:processId/gap-analysis',
  '/c/:companyId/discovery/:deptId/process/:processId/pia',
  '/c/:companyId/vendors',
  '/c/:companyId/evidence',
  '/c/:companyId/org-assessment',
  '/c/:companyId/gaps',
  '/c/:companyId/risks',
  '/c/:companyId/reports',
  '/c/:companyId/compliance-log',
  '/c/:companyId/policies',
  '/c/:companyId/regulatory',
  '/c/:companyId/consent',
  '/c/:companyId/consent/dashboard',
  '/c/:companyId/consent/purposes',
  '/c/:companyId/consent/collection-points',
  '/c/:companyId/consent/journeys',
  '/c/:companyId/consent/journeys/new',
  '/c/:companyId/consent/journeys/:journeyId',
  '/c/:companyId/consent/journeys/:journeyId/setup',
  '/c/:companyId/consent/legacy',
  '/c/:companyId/consent/ledger',
  '/c/:companyId/consent/portal',
  '/c/:companyId/consent/integrations',
  '/c/:companyId/consent/releases',
  '/c/:companyId/consent/activity',
  '/c/:companyId/settings',
  '/c/:companyId/approvals',
  '/c/:companyId/cookie/dashboard',
  '/c/:companyId/cookie/scans',
  '/c/:companyId/cookie/inventory',
  '/c/:companyId/cookie/testing',
  '/c/:companyId/cookie/banner',
  '/c/:companyId/cookie/policy',
  '/c/:companyId/cookie/ledger',
  '/c/:companyId/cookie/integrations',
  '/c/:companyId/cookie/releases',
  '/c/:companyId/cookie/domains',
].map((path) => ({ path }));

function matchedRoutePattern(pathname: string): string {
  const m = matchRoutes(ROUTE_PATTERNS, pathname);
  return m?.[0]?.route.path ?? pathname;
}

function guessKind(label: string): ActionKind {
  if (/\b(export|download|csv|xlsx|pdf|word)\b/i.test(label)) return 'export';
  if (/\b(run|scan|generate|rebuild|copilot|analyse|analyze)\b/i.test(label)) return 'agent';
  if (/\b(send|invite|share|request|notify)\b/i.test(label)) return 'send';
  return 'data';
}

function landscapeForRoute(pattern: string): ActionLandscape {
  if (pattern.startsWith('/admin')) return 'Admin';
  if (pattern.includes('/cookie/')) return 'Cookie Consent';
  if (pattern.includes('/consent')) return 'Universal Consent';
  if (pattern.includes('/discovery/') || pattern.endsWith('/vendors') || pattern.endsWith('/evidence')) return 'Department Landscape';
  if (pattern.endsWith('/org-assessment') || pattern.endsWith('/gaps') || pattern.endsWith('/risks') || pattern.endsWith('/reports')) return 'Risk Landscape';
  if (pattern.endsWith('/compliance-log') || pattern.endsWith('/policies') || pattern.endsWith('/regulatory')) return 'Trust Landscape';
  if (pattern.endsWith('/approvals')) return 'Approvals';
  return 'Company Landscape';
}

/** Strips counts and numbering so "Accepted (6)" and "Accepted (7)" share one rule. */
function normalise(text: string): string {
  return text.replace(/\(\s*\d+\s*\)/g, ' ').replace(/\b\d+(\.\d+)*\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function elementLabel(el: HTMLElement): string {
  const raw = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
    || el.getAttribute('aria-label')?.trim()
    || el.getAttribute('title')?.trim()
    || '';
  return normalise(raw).slice(0, 60) || 'Button';
}

/** A heading is a usable section name only if it is short (record titles are not). */
function sectionText(h: Element | null | undefined): string {
  const txt = normalise(h?.textContent ?? '');
  return txt && txt.length <= 40 ? txt : '';
}

function nearestSection(el: HTMLElement): string {
  const dialog = el.closest('[role="dialog"]');
  if (dialog) {
    // Drawers show a record (vendor, gap...), so their title would split one rule per record.
    if (dialog.tagName === 'ASIDE') return 'Drawer';
    return sectionText(dialog.querySelector('h1, h2, h3')) || 'Dialog';
  }
  // Skip the first heading on the page: it is usually the record or company name.
  const headings = Array.from(document.querySelectorAll<HTMLElement>('main h1, main h2, main h3')).slice(1);
  let best = '';
  for (const h of headings) {
    if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) {
      best = sectionText(h) || best;
    }
  }
  return best || normalise(useUi.getState().title || '') || 'Page';
}

const DISMISS = /^(cancel|close|done|back|dismiss)$/i;

function isExcluded(el: HTMLElement): boolean {
  if (el.closest('[data-studio-inspector], [data-studio-modal], .animate-toast, [aria-label="Breadcrumb"]')) return true;
  // The studio's own submission box: its footer buttons sit outside [data-studio-modal].
  const dialog = el.closest('[role="dialog"]');
  if (dialog?.querySelector('[data-studio-modal]')) return true;
  // Plain dismiss buttons never need approval and should not replace the rule in the pane.
  if (!el.dataset.action && DISMISS.test(elementLabel(el))) return true;
  // Page content, modals and drawers count; only the app's own sidebar and header are excluded
  // (drawers and some page panels are <aside> too).
  if (el.closest('main, [role="dialog"]')) return false;
  if (el.closest('aside, header')) return true;
  return false;
}

function findInterceptTarget(raw: EventTarget | null): HTMLElement | null {
  const node = raw as HTMLElement | null;
  if (!node) return null;
  const el = node.closest<HTMLElement>('[data-action], button, [role="button"], [role="menuitem"], [role="tab"], main a');
  if (!el || isExcluded(el)) return null;
  return el;
}

function resolveAutoDef(el: HTMLElement, pathname: string): ActionDef {
  const routePattern = matchedRoutePattern(pathname);
  const label = elementLabel(el);
  const section = nearestSection(el);
  const id = `auto:${routePattern}:${section}:${label}`;
  const existing = actionById(id);
  if (existing) return existing;
  const screen = SCREEN_FOR_ROUTE[routePattern] ?? (useUi.getState().title || routePattern);
  return {
    id,
    label,
    kind: guessKind(label),
    landscape: landscapeForRoute(routePattern),
    screen,
    where: `${screen} › ${section} › ${label}`,
    discovered: true,
  };
}

function stateFor(actionId: string): 'on' | 'denied' | 'none' {
  const role = useAuth.getState().role;
  const rule = ruleFor(actionId);
  const mode = modeFor(role, actionId);
  if (mode === 'denied') return 'denied';
  if (rule.approval) return 'on';
  return 'none';
}

function refreshMarkers(pathname: string, view: 'edit' | 'live', inspecting: string | null, pulseAction: string | null) {
  const { role } = useAuth.getState();
  const { saved } = usePolicy.getState();
  const els = document.querySelectorAll<HTMLElement>('[data-action], button, [role="button"], [role="menuitem"], [role="tab"], main a');
  els.forEach((el) => {
    if (isExcluded(el)) return;
    const explicitId = el.dataset.action;
    const actionId = explicitId ?? resolveAutoDef(el, pathname).id;

    if (view === 'edit') {
      el.dataset.studioTarget = actionId;
      el.dataset.actionState = stateFor(actionId);
      if (inspecting && inspecting === actionId) el.dataset.studioInspecting = 'true';
      else delete el.dataset.studioInspecting;
    } else {
      delete el.dataset.studioTarget;
      delete el.dataset.actionState;
      delete el.dataset.studioInspecting;
    }

    const rule = ruleFor(actionId);
    if (saved[actionId] || rule.approval) {
      const origText = el.dataset.studioOrigLabel ?? elementLabel(el);
      const nextLabel = resolveActionLabel(role, actionId, origText);
      const alreadyResolved =
        origText === nextLabel ||
        (modeFor(role, actionId) === 'submit' && !rule.texts?.submitLabel?.trim() && origText.endsWith(' (review)'));
      if (!alreadyResolved && nextLabel !== origText) {
        if (!el.dataset.studioLabel) {
          el.dataset.studioOrigLabel = origText;
          el.style.setProperty('--studio-label-color', getComputedStyle(el).color);
        }
        el.dataset.studioLabel = nextLabel;
      } else {
        delete el.dataset.studioLabel;
        delete el.dataset.studioOrigLabel;
        el.style.removeProperty('--studio-label-color');
      }
    } else {
      delete el.dataset.studioLabel;
      delete el.dataset.studioOrigLabel;
      el.style.removeProperty('--studio-label-color');
    }

    if (view === 'live' && pulseAction && pulseAction === actionId) {
      el.dataset.studioPulse = 'true';
    } else {
      delete el.dataset.studioPulse;
    }
  });
}

/**
 * Mounted once in AppShell.
 * - In Editing view: capture-phase listener records the clicked button and updates the docked Inspector
 *   (or queues if dirty) while letting the click run normally for the View-as role.
 * - In both views: enforces saved rules on discovered buttons (direct / denied / submit with one-time pass).
 */
export function StudioInterceptor() {
  const view = useStudio((s) => s.view);
  const inspecting = useStudio((s) => s.inspecting);
  const paneCollapsed = useStudio((s) => s.paneCollapsed);
  const pulseAction = useStudio((s) => s.pulseAction);
  const role = useAuth((s) => s.role);
  const saved = usePolicy((s) => s.saved);
  const { pathname, search } = useLocation();

  useEffect(() => {
    if (view === 'edit') {
      document.body.dataset.studio = 'edit';
      document.body.style.setProperty('--studio-pane-w', paneCollapsed ? '40px' : '380px');
    } else {
      delete document.body.dataset.studio;
      document.body.style.removeProperty('--studio-pane-w');
    }
    refreshMarkers(pathname, view, inspecting, pulseAction);
    return () => {
      delete document.body.dataset.studio;
      document.body.style.removeProperty('--studio-pane-w');
    };
  }, [view, paneCollapsed, inspecting, role, saved, pathname, pulseAction]);

  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      const el = findInterceptTarget(e.target);
      if (!el) return;

      const explicitId = el.dataset.action;
      const def = explicitId ? actionById(explicitId) : resolveAutoDef(el, pathname);
      const actionId = explicitId ?? def?.id;

      if (view === 'edit' && actionId) {
        const unreg = !explicitId && def && !actionById(def.id) ? def : null;
        const st = useStudio.getState();
        if (st.dirty && st.inspecting && st.inspecting !== actionId) {
          st.setQueuedInspecting(actionId, unreg);
        } else {
          st.inspect(actionId, unreg);
        }
      }

      // Registered buttons wired to withApproval handle their own enforcement
      if (!def || (explicitId && WIRED_ACTION_IDS.has(explicitId))) return;
      if (!usePolicy.getState().saved[def.id]) return;

      if (useStudio.getState().pulseAction === def.id) {
        useStudio.getState().setPulse(null);
      }

      const curRole = useAuth.getState().role;
      const mode = modeFor(curRole, def.id);
      if (mode === 'direct') return;

      if (mode === 'denied') {
        e.preventDefault();
        e.stopPropagation();
        showForbidden(def.label);
        return;
      }

      // mode === 'submit'
      const userId = useAuth.getState().userId ?? '';
      const target = `auto:${pathname}:${def.id}`;
      if (userId && usePolicy.getState().usePass(def.id, userId, target)) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      withApproval(
        {
          actionId: def.id,
          kind: def.kind,
          target,
          title: def.label,
          changes: [],
          action: { kind: 'pass.grant' },
          routePath: `${pathname}${search}`,
        },
        () => { },
        def.label,
      );
    };

    document.addEventListener('click', onClickCapture, true);
    const observer = new MutationObserver(() => {
      const st = useStudio.getState();
      refreshMarkers(pathname, view, st.inspecting, st.pulseAction);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      document.removeEventListener('click', onClickCapture, true);
      observer.disconnect();
    };
  }, [view, pathname, search]);

  return null;
}
