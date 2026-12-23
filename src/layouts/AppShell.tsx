import { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Bell, BotMessageSquare, Check, ChevronDown, LogOut, Moon, RotateCcw, Sun, Target } from 'lucide-react';
import { ConsentSidebar, CookieSidebar, Sidebar } from './Sidebar';
import { Avatar, Segmented, Select } from '../components/ui';
import { useAwaitingMe, useReviewUi } from '../approvals/store';
import { ReviewDrawer, submitterName } from '../approvals/ReviewDrawer';
import { StudioInterceptor } from '../approvals/StudioInterceptor';
import { Inspector } from '../approvals/Inspector';
import { SubmissionModal } from '../approvals/SubmissionModal';
import { useStudio } from '../approvals/studio';
import { FEATURES } from '../lib/features';
import { SelfServe } from '../components/SelfServe';
import { Finish } from '../selfserve/Finish';
import { GuideSwitch } from '../selfserve/GuideSwitch';
import { HoverTips } from '../selfserve/HoverTips';
import { ScreenPanel } from '../selfserve/ScreenPanel';
import { StepBar } from '../selfserve/StepBar';
import { Welcome } from '../selfserve/Welcome';
import { AccessRequestModal } from '../components/AccessRequestModal';
import { AskDutro } from '../components/AskDutro';
import { useApp, useCurrentUser } from '../store/app';
import { useUi } from '../store/ui';
import { toast, useToastStore } from '../toast/toast';
import { useAuth } from '../auth/useAuth';
import { ROLES, ROLE_LABELS } from '../auth/permissions';
import { brand } from '../brand';
import { FEED } from '../mock/records';
import { COOKIE_DOMAINS } from '../mock/consent';
import { relTime } from '../lib/util';

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open, close]);
  return ref;
}

function HeaderButton({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className="relative grid h-9 w-9 place-items-center rounded-md border border-hair bg-card text-head shadow-xs hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50">
      {children}
    </button>
  );
}

function Header() {
  const { title, subtitle } = useUi();
  const user = useCurrentUser()!;
  const theme = useApp((s) => s.theme);
  const uiScale = useApp((s) => s.uiScale);
  const collapsed = useApp((s) => s.sidebarCollapsed);
  const [look, setLook] = useState(false);
  const [asking, setAsking] = useState(false);
  const lookRef = useOutside(look, () => setLook(false));
  const toggleTheme = useApp((s) => s.toggleTheme);
  const logout = useApp((s) => s.logout);
  const resetDemo = useApp((s) => s.resetDemo);
  const pendingAccess = useApp((s) => s.accessRequests.filter((r) => r.status === 'Pending').length);
  const nav = useNavigate();
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const menuRef = useOutside(menu, () => setMenu(false));
  const bellRef = useOutside(bell, () => setBell(false));
  const role = useAuth((s) => s.role)!;
  const switchToRole = useApp((s) => s.switchToRole);
  const studioView = useStudio((s) => s.view);
  const setStudioView = useStudio((s) => s.setView);
  const isAdmin = role === 'enterprise_admin';
  const lastCompanyId = useApp((s) => s.lastCompanyId);
  const reviewItems = useAwaitingMe(lastCompanyId);
  const openReview = useReviewUi((s) => s.open);
  const count = (isAdmin ? 24 : 1) + (isAdmin ? pendingAccess : 0) + reviewItems.length;

  return (
    <header className="flex h-[61px] shrink-0 items-center justify-between gap-3 border-b border-hair bg-card px-4 xl:px-8">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl leading-tight font-bold text-head">{title}</h1>
        <div className="truncate text-[10.5px] font-medium tracking-[0.12em] text-muted uppercase">{subtitle}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2 xl:gap-3">
        {FEATURES.approvals && (
          <>
            <Segmented
              value={studioView}
              onChange={setStudioView}
              options={[
                { key: 'edit', label: 'Editing' },
                { key: 'live', label: 'End-user' },
              ]}
            />
            <div className="flex items-center gap-1.5">
              <span className="hidden text-[11px] text-muted xl:inline">View as</span>
              <Select
                aria-label="View as role"
                value={role}
                onChange={(e) => switchToRole(e.target.value as (typeof ROLES)[number])}
                className="h-8 w-28 text-xs xl:w-36"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </div>
          </>
        )}
        <span className="hidden rounded-sm border border-dashed border-line px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-muted uppercase xl:inline-block">{brand.prototypeLabel}</span>
        <SelfServe>
          <GuideSwitch />
        </SelfServe>
        <HeaderButton onClick={toggleTheme} title="Toggle dark mode">
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </HeaderButton>
        <div ref={lookRef} className="relative hidden xl:block">
          <HeaderButton onClick={() => setLook(!look)} title="Appearance">
            <Target size={16} />
          </HeaderButton>
          {look && (
            <div className="absolute top-11 right-0 z-40 w-64 rounded-md border border-hair bg-card p-3 text-xs shadow-lg">
              <div className="mb-2 text-[13px] font-semibold text-head">Appearance</div>
              <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Theme</div>
              <div className="mb-3 grid grid-cols-2 gap-1">
                {(['light', 'dark'] as const).map((t) => (
                  <button key={t} onClick={() => theme !== t && toggleTheme()} className={clsx('rounded-sm border px-2 py-1.5 capitalize', theme === t ? 'border-primary text-primary' : 'border-hair text-head hover:bg-soft')}>
                    {t}
                  </button>
                ))}
              </div>
              <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Text size</div>
              <div className="mb-3 grid grid-cols-4 gap-1">
                {[90, 100, 110, 125].map((z) => (
                  <button key={z} onClick={() => useApp.setState({ uiScale: z })} className={clsx('rounded-sm border px-1 py-1.5', uiScale === z ? 'border-primary text-primary' : 'border-hair text-head hover:bg-soft')}>
                    {z}%
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between text-head">
                Collapse sidebar
                <input type="checkbox" checked={collapsed} onChange={() => useApp.getState().toggleSidebar()} />
              </label>
            </div>
          )}
        </div>
        <HeaderButton onClick={() => setAsking(true)} title="Ask Dutro">
          <BotMessageSquare size={16} />
        </HeaderButton>
        <AskDutro open={asking} onClose={() => setAsking(false)} />
        <div ref={bellRef} className="relative">
          <button onClick={() => setBell(!bell)} className="relative grid h-9 w-9 place-items-center text-head" aria-label="Notifications">
            <Bell size={18} />
            <span className="absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">{count}</span>
          </button>
          {bell && (
            <div className="absolute right-0 z-30 mt-2 w-80 rounded-sm border border-hair bg-card shadow-lg">
              <div className="border-b border-hair px-4 py-2.5 text-xs font-semibold text-head">Notifications</div>
              {reviewItems.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    setBell(false);
                    openReview(r.id);
                  }}
                  className="block w-full border-b border-hair bg-amber-50 px-4 py-2.5 text-left text-xs dark:bg-amber-950"
                >
                  <div className="font-medium text-head">Review: {r.title}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    Submitted by {submitterName(r)} · {relTime(r.createdAt)}
                  </div>
                </button>
              ))}
              {isAdmin && pendingAccess > 0 && (
                <button
                  onClick={() => {
                    setBell(false);
                    nav('/admin?tab=approvals&sub=access');
                  }}
                  className="block w-full border-b border-hair bg-primary-soft px-4 py-2.5 text-left text-xs text-primary"
                >
                  {pendingAccess} new access request{pendingAccess > 1 ? 's' : ''} raised · review now
                </button>
              )}
              {FEED.slice(0, isAdmin ? 5 : 1).map((f) => (
                <div key={f.id} className="border-b border-hair px-4 py-2.5 text-xs last:border-0">
                  <div className="text-head">{f.text}</div>
                  <div className="mt-0.5 text-[11px] text-muted">{relTime(f.at)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="h-7 w-px bg-hair" />
        <div ref={menuRef} className="relative">
          <button onClick={() => setMenu(!menu)} className="flex items-center gap-2">
            <Avatar name={user.name} size={30} className="bg-primary! text-white!" />
            <div className="text-left">
              <div className="text-[13px] leading-tight font-medium text-head">{user.name}</div>
              <div className="text-[10.5px] text-muted">{ROLE_LABELS[role]}</div>
            </div>
            <ChevronDown size={14} className="text-muted" />
          </button>
          {menu && (
            <div className="absolute right-0 z-30 mt-2 w-56 rounded-sm border border-hair bg-card py-1 shadow-lg">
              <div className="border-b border-hair px-3 py-2">
                <div className="text-xs font-semibold text-head">{user.name}</div>
                <div className="text-[11px] text-muted">{ROLE_LABELS[role]}</div>
              </div>
              <div className="border-b border-hair py-1" role="group" aria-label="Role">
                <div className="px-3 pt-1 pb-0.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Role (demo)</div>
                {ROLES.map((r) => (
                  <button
                    key={r}
                    role="menuitemradio"
                    aria-checked={r === role}
                    onClick={() => {
                      setMenu(false);
                      if (r === role) return;
                      switchToRole(r);
                      if (r !== 'enterprise_admin' && loc.pathname.startsWith('/admin')) nav('/companies');
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-xs text-head hover:bg-soft"
                  >
                    {ROLE_LABELS[r]}
                    {r === role && <Check size={13} className="text-primary" />}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  resetDemo();
                  setMenu(false);
                  toast.success('Demo data reset');
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-head hover:bg-soft"
              >
                <RotateCcw size={13} /> Reset demo data
              </button>
              <button
                onClick={() => {
                  logout();
                  nav('/login');
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-danger hover:bg-soft"
              >
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export interface ShellContext {
  cookieDomain: string;
}

export function AppShell() {
  const user = useCurrentUser();
  const params = useParams();
  const loc = useLocation();
  const lastCompanyId = useApp((s) => s.lastCompanyId);
  const studioView = useStudio((s) => s.view);
  const setCompany = useApp((s) => s.setCompany);
  const consumeInbox = useApp((s) => s.consumeInbox);
  const show = useToastStore((s) => s.show);
  const companyId = params.companyId ?? lastCompanyId;
  const [cookieDomain, setCookieDomain] = useState(COOKIE_DOMAINS[0]!);
  const inCookie = /\/c\/[^/]+\/cookie/.test(loc.pathname);
  const inConsent = /\/c\/[^/]+\/consent/.test(loc.pathname);

  useEffect(() => {
    if (params.companyId && params.companyId !== lastCompanyId) setCompany(params.companyId);
  }, [params.companyId, lastCompanyId, setCompany]);

  // Tell the Enterprise Admin about access requests waiting for them, once per sign-in.
  const role = useAuth((s) => s.role);
  const pendingForAdmin = useApp((s) => s.accessRequests.filter((r) => r.status === 'Pending').length);
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!user || role !== 'enterprise_admin' || !pendingForAdmin) return;
    if (announced.current === user.id) return;
    announced.current = user.id;
    show({
      variant: 'info',
      title: pendingForAdmin === 1 ? 'New access request' : `${pendingForAdmin} new access requests`,
      body: `${pendingForAdmin === 1 ? 'A request is' : 'Requests are'} waiting for your approval.`,
      link: { label: 'Review requests', to: '/admin?tab=approvals&sub=access' },
    });
  }, [user, role, pendingForAdmin, show]);
  useEffect(() => {
    if (role !== 'enterprise_admin') announced.current = null;
  }, [role]);

  // Tell an approver, once per sign-in, how many requests wait for them in this company.
  const awaitingMe = useAwaitingMe(companyId).length;
  const announcedApprovals = useRef<string | null>(null);
  useEffect(() => {
    const key = user && role ? `${user.id}:${role}` : null;
    if (!key || !awaitingMe || announcedApprovals.current === key) return;
    announcedApprovals.current = key;
    show({
      variant: 'info',
      title: awaitingMe === 1 ? 'A request awaits your approval' : `${awaitingMe} requests await your approval`,
      body: 'Review them under Administration › Approvals.',
      link: { label: 'Open Approvals', to: `/c/${companyId}/approvals?tab=awaiting` },
    });
  }, [user, role, awaitingMe, companyId, show]);

  // Deliver confirmations (e.g. "Access approved") queued for this user.
  useEffect(() => {
    if (!user) return;
    consumeInbox(user.id).forEach((n) => show({ variant: n.variant, title: n.title, body: n.body }));
  }, [user, consumeInbox, show, loc.pathname]);

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="flex h-full">
      {inCookie ? (
        <CookieSidebar companyId={companyId} domain={cookieDomain} setDomain={setCookieDomain} domains={COOKIE_DOMAINS} />
      ) : inConsent ? (
        <ConsentSidebar companyId={companyId} />
      ) : (
        <Sidebar companyId={companyId} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <SelfServe>
          <StepBar />
        </SelfServe>
        {FEATURES.approvals && studioView === 'edit' && role && (
          <div className="border-b border-amber-200 bg-amber-50 px-8 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
            Editing view: buttons work as they would for {ROLE_LABELS[role]}. The right pane shows each button's approval rule.
          </div>
        )}
        <div className="relative flex min-h-0 flex-1">
          <main className={clsx('min-w-0 flex-1 overflow-y-auto', inCookie && 'bg-page')}>
            <Outlet context={{ cookieDomain } satisfies ShellContext} />
          </main>
          <SelfServe>
            <ScreenPanel />
          </SelfServe>
          {FEATURES.approvals && <Inspector />}
        </div>
      </div>
      <AccessRequestModal />
      {FEATURES.approvals && <ReviewDrawer />}
      {FEATURES.approvals && <SubmissionModal />}
      {FEATURES.approvals && <StudioInterceptor />}
      <SelfServe>
        <HoverTips />
        <Welcome />
        <Finish />
      </SelfServe>
    </div>
  );
}
