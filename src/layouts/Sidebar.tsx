import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  BarChart3, Building2, ChevronDown, ChevronLeft, ChevronRight, Compass, Cookie, FileText, FolderArchive, FolderKanban,
  Gavel, GitBranch, Globe2, Layers, LayoutDashboard, LayoutGrid, MessageSquare, Scale, ScrollText, Settings,
  ShieldAlert, SearchCheck, SlidersHorizontal, Sparkles, Store, UserCog, Users, BadgeCheck, ClipboardCheck, ClipboardList,
} from 'lucide-react';
import { Wordmark } from '../components/Wordmark';
import { SoonPill } from '../components/ui';
import { useApp, useCompany } from '../store/app';
import { useCan } from '../auth/useAuth';
import { useAwaitingMe } from '../approvals/store';
import { useStudio } from '../approvals/studio';
import { FEATURES } from '../lib/features';

function Section({ label, children, collapsed }: { label: string; children: ReactNode; collapsed: boolean }) {
  const [open, setOpen] = useState(true);
  if (collapsed) return <div className="space-y-0.5 border-t border-hair py-2 first:border-0">{children}</div>;
  return (
    <div className="mt-4">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-1.5 text-[10px] font-medium tracking-[0.08em] text-muted uppercase">
        {label}
        <ChevronDown size={13} className={clsx('transition-transform', !open && '-rotate-90')} />
      </button>
      {open && <div className="space-y-0.5 px-3">{children}</div>}
    </div>
  );
}

const itemCls = (active: boolean, collapsed: boolean) =>
  clsx(
    'flex w-full items-center gap-2.5 rounded-sm px-2 py-[7px] text-[13px]',
    collapsed && 'justify-center',
    active ? 'bg-primary-soft font-medium text-primary' : 'text-head hover:bg-soft',
  );

function Item({ to, icon, label, collapsed, end }: { to: string; icon: ReactNode; label: string; collapsed: boolean; end?: boolean }) {
  return (
    <NavLink to={to} end={end} title={collapsed ? label : undefined} className={({ isActive }) => itemCls(isActive, collapsed)}>
      {icon}
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  );
}

function SoonItem({ icon, label, collapsed }: { icon: ReactNode; label: string; collapsed: boolean }) {
  return (
    <div title={collapsed ? `${label} (soon)` : undefined} className={clsx(itemCls(false, collapsed), 'cursor-not-allowed text-muted! opacity-70 hover:bg-transparent')}>
      {icon}
      {!collapsed && (
        <>
          <span className="flex-1 truncate">{label}</span>
          <SoonPill />
        </>
      )}
    </div>
  );
}

export function Sidebar({ companyId }: { companyId: string }) {
  const userCollapsed = useApp((s) => s.sidebarCollapsed);
  const toggleSidebar = useApp((s) => s.toggleSidebar);
  // In Editing view, an open approval pane on a screen narrower than 1440px folds the sidebar to
  // icons so the page keeps enough width. The user's own sidebar setting is left untouched.
  const studioView = useStudio((s) => s.view);
  const paneCollapsed = useStudio((s) => s.paneCollapsed);
  const setPaneCollapsed = useStudio((s) => s.setPaneCollapsed);
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1440);
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 1440);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const autoFolded = studioView === 'edit' && !paneCollapsed && narrow;
  const collapsed = userCollapsed || autoFolded;
  // While auto-folded, expanding the sidebar collapses the pane instead (otherwise the button would do nothing).
  const toggle = () => (autoFolded && userCollapsed === false ? setPaneCollapsed(true) : toggleSidebar());
  const departments = useApp((s) => s.records.departments);
  const company = useCompany(companyId);
  const canRisk = useCan('nav.riskRegister');
  const canPolicy = useCan('nav.policyCentre');
  const isAdmin = useCan('nav.admin');
  const awaiting = useAwaitingMe(companyId).length;
  const nav = useNavigate();
  const [discoveryOpen, setDiscoveryOpen] = useState(true);
  const c = `/c/${companyId}`;
  const ic = 16;

  return (
    <aside className={clsx('flex h-full shrink-0 flex-col border-r border-hair bg-card transition-[width]', collapsed ? 'w-[64px]' : 'w-[260px]')}>
      <div className={clsx('flex h-[61px] items-center border-b border-hair', collapsed ? 'justify-center' : 'px-6')}>
        {collapsed ? <span className="text-lg font-extrabold text-head">d</span> : <Wordmark />}
      </div>

      <div className="flex-1 overflow-y-auto pb-4">
        {!collapsed && (
          <button onClick={() => nav(`${c}/dashboard`)} className="mx-3 mt-3 block w-[calc(100%-24px)] rounded-sm border-b border-hair px-2 pb-3 text-left">
            <div className="text-[10px] font-medium tracking-[0.08em] text-muted uppercase">Active company</div>
            <div className="mt-0.5 truncate text-[13px] font-medium text-head">{company?.name ?? '—'}</div>
          </button>
        )}

        <Section label="Company Landscape" collapsed={collapsed}>
          <Item to={`${c}/profile`} icon={<Building2 size={ic} />} label="Company Profile" collapsed={collapsed} />
          <Item to={`${c}/framework`} icon={<Layers size={ic} />} label="Global Framework" collapsed={collapsed} />
          <Item to={`${c}/dashboard`} icon={<LayoutGrid size={ic} />} label="Dashboard" collapsed={collapsed} />
          <Item to={`${c}/lineage`} icon={<GitBranch size={ic} />} label="Data Lineage" collapsed={collapsed} />
          <Item to={`${c}/workspace`} icon={<MessageSquare size={ic} />} label="Workspace" collapsed={collapsed} />
        </Section>

        <Section label="Department Landscape" collapsed={collapsed}>
          {collapsed ? (
            <Item to={`${c}/discovery/${departments[0]?.id ?? ''}`} icon={<Compass size={ic} />} label="Discovery" collapsed />
          ) : (
            <>
              <button onClick={() => setDiscoveryOpen(!discoveryOpen)} className={itemCls(false, false)}>
                <Compass size={ic} />
                <span className="flex-1 text-left">Discovery</span>
                <ChevronDown size={13} className={clsx('text-muted transition-transform', !discoveryOpen && '-rotate-90')} />
              </button>
              {discoveryOpen && (
                <div className="ml-[17px] space-y-0.5 border-l border-hair pl-2">
                  {[...departments].sort((a, b) => a.name.localeCompare(b.name)).map((d) => (
                    <NavLink
                      key={d.id}
                      to={`${c}/discovery/${d.id}`}
                      className={({ isActive }) => clsx('flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs', isActive ? 'bg-primary-soft font-medium text-primary' : 'text-head hover:bg-soft')}
                    >
                      <span className="h-1 w-1 rounded-full bg-current" />
                      {d.name}
                    </NavLink>
                  ))}
                </div>
              )}
            </>
          )}
          <Item to={`${c}/vendors`} icon={<Store size={ic} />} label="Vendors" collapsed={collapsed} />
          <Item to={`${c}/evidence`} icon={<FolderArchive size={ic} />} label="Evidence Bank" collapsed={collapsed} />
        </Section>

        <Section label="Risk Landscape" collapsed={collapsed}>
          <Item to={`${c}/org-assessment`} icon={<ClipboardList size={ic} />} label="Org-Wide Gap Assessment" collapsed={collapsed} />
          <Item to={`${c}/gaps`} icon={<SearchCheck size={ic} />} label="Gap Analysis" collapsed={collapsed} />
          {canRisk ? <Item to={`${c}/risks`} icon={<ShieldAlert size={ic} />} label="Risk Register" collapsed={collapsed} /> : <SoonItem icon={<ShieldAlert size={ic} />} label="Risk Register" collapsed={collapsed} />}
          <Item to={`${c}/reports`} icon={<BarChart3 size={ic} />} label="Reports" collapsed={collapsed} />
        </Section>

        <Section label="Trust Landscape" collapsed={collapsed}>
          <Item to={`${c}/compliance-log`} icon={<ScrollText size={ic} />} label="Compliance Log" collapsed={collapsed} />
          {canPolicy ? <Item to={`${c}/policies`} icon={<FileText size={ic} />} label="Policy Centre" collapsed={collapsed} /> : <SoonItem icon={<FileText size={ic} />} label="Policy Centre" collapsed={collapsed} />}
          <Item to={`${c}/regulatory`} icon={<Scale size={ic} />} label="Regulatory Intelligence" collapsed={collapsed} />
        </Section>

        <Section label="Consent Landscape" collapsed={collapsed}>
          <Item to={`${c}/cookie`} icon={<Cookie size={ic} />} label="Cookie Consent" collapsed={collapsed} />
          <Item to={`${c}/consent`} icon={<BadgeCheck size={ic} />} label="Universal Consent" collapsed={collapsed} />
        </Section>

        <Section label="Administration" collapsed={collapsed}>
          {FEATURES.approvals && (
            <>
              <Item to="/admin/approvals" icon={<SlidersHorizontal size={ic} />} label="Approval Mechanisms" collapsed={collapsed} />
              <NavLink to={`${c}/approvals`} title={collapsed ? 'Approvals' : undefined} className={({ isActive }) => itemCls(isActive, collapsed)}>
                <ClipboardCheck size={ic} />
                {!collapsed && <span className="flex-1 truncate">Approvals</span>}
                {awaiting > 0 && (
                  <span aria-label={`${awaiting} awaiting your approval`} className="rounded-full bg-amber-500 px-1.5 text-[10px] leading-4 font-bold text-white">
                    {awaiting}
                  </span>
                )}
              </NavLink>
            </>
          )}
          {isAdmin ? (
            <>
              <Item to="/admin" end icon={<LayoutDashboard size={ic} />} label="Admin Panel" collapsed={collapsed} />
              <Item to="/admin/projects" icon={<FolderKanban size={ic} />} label="Projects" collapsed={collapsed} />
              <Item to="/admin/users" icon={<Users size={ic} />} label="Users" collapsed={collapsed} />
              <Item to="/admin/prompts" icon={<Sparkles size={ic} />} label="Prompts" collapsed={collapsed} />
              <Item to="/admin/case-laws" icon={<Gavel size={ic} />} label="Pending case laws" collapsed={collapsed} />
            </>
          ) : (
            // Observed behaviour: User Panel silently falls back to Assigned Companies for the DPO.
            <Item to="/companies" icon={<UserCog size={ic} />} label="User Panel" collapsed={collapsed} />
          )}
        </Section>
      </div>

      <div className="border-t border-hair px-3 py-2">
        <Item to={`${c}/settings`} icon={<Settings size={ic} />} label="Settings" collapsed={collapsed} />
      </div>
      <button onClick={toggle} className="grid h-11 place-items-center border-t border-hair text-muted hover:text-head" aria-label="Collapse sidebar">
        {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
      </button>
    </aside>
  );
}

/** Sidebar of the Cookie Consent sub-app (orange accent). */
export function CookieSidebar({ companyId, domain, setDomain, domains }: { companyId: string; domain: string; setDomain: (d: string) => void; domains: string[] }) {
  const base = `/c/${companyId}/cookie`;
  const groups: [string, [string, string, ReactNode][]][] = [
    ['Overview', [['dashboard', 'Dashboard', <BarChart3 size={15} />]]],
    ['Discover and Govern', [['scans', 'Scans', <SearchCheck size={15} />], ['inventory', 'Inventory', <Layers size={15} />], ['testing', 'Consent testing', <ShieldAlert size={15} />]]],
    ['Experience', [['banner', 'Banner Design', <LayoutGrid size={15} />], ['policy', 'Cookie Policy', <FileText size={15} />]]],
    ['Evidence', [['ledger', 'Consent Ledger', <ScrollText size={15} />]]],
    ['Delivery', [['integrations', 'Integrations', <GitBranch size={15} />], ['releases', 'Releases', <FolderKanban size={15} />]]],
    ['Administration', [['domains', 'Domain Settings', <Globe2 size={15} />]]],
  ];
  const nav = useNavigate();
  return (
    <aside className="flex h-full w-[260px] shrink-0 flex-col border-r border-hair bg-card">
      <div className="flex h-[61px] items-center gap-3 border-b border-hair px-4">
        <button onClick={() => nav(`/c/${companyId}/dashboard`)} className="grid h-7 w-7 place-items-center rounded-sm border border-hair text-muted hover:text-head" aria-label="Back">
          <ChevronLeft size={15} />
        </button>
        <div>
          <div className="text-[13px] font-semibold text-head">Cookie Consent</div>
          <div className="text-[10px] text-muted">Consent management workspace</div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div className="mb-3 rounded-sm border border-hair bg-soft p-2">
          <div className="mb-1 text-[10px] font-medium text-muted">Domains</div>
          <select value={domain} onChange={(e) => setDomain(e.target.value)} className="h-8 w-full rounded-sm border border-line bg-card px-2 text-xs text-head">
            {domains.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </div>
        {groups.map(([g, items]) => (
          <div key={g} className="mb-3">
            <div className="px-2 pb-1 text-[10px] font-medium text-muted">{g}</div>
            {items.map(([k, label, icon]) => (
              <NavLink
                key={k}
                to={`${base}/${k}`}
                className={({ isActive }) => clsx('flex items-center gap-2.5 rounded-sm px-2 py-[7px] text-[13px]', isActive ? 'bg-cookie-soft font-medium text-cookie' : 'text-head hover:bg-soft')}
              >
                {icon}
                {label}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
    </aside>
  );
}

/** Sidebar of the Universal Consent sub-app. */
export function ConsentSidebar({ companyId }: { companyId: string }) {
  const base = `/c/${companyId}/consent`;
  const company = useCompany(companyId);
  const collapsed = useApp((s) => s.sidebarCollapsed);
  const toggle = useApp((s) => s.toggleSidebar);
  const nav = useNavigate();

  const groups: [string, [string, string, ReactNode][]][] = [
    [
      'Overview',
      [
        ['dashboard', 'Dashboard', <BarChart3 size={15} />],
        ['purposes', 'Purpose Library', <BadgeCheck size={15} />],
        ['collection-points', 'Collection Point Library', <Layers size={15} />],
      ],
    ],
    [
      'Define',
      [
        ['journeys', 'Consent Journeys', <Compass size={15} />],
        ['legacy', 'Legacy Consent', <FolderArchive size={15} />],
      ],
    ],
    [
      'Evidence',
      [
        ['ledger', 'Consent Ledger', <ScrollText size={15} />],
        ['portal', 'Consent Portal', <Globe2 size={15} />],
      ],
    ],
    [
      'Delivery',
      [
        ['integrations', 'Integrations', <GitBranch size={15} />],
        ['releases', 'Releases', <FolderKanban size={15} />],
      ],
    ],
    ['Administration', [['activity', 'Activity Log', <ClipboardList size={15} />]]],
  ];

  return (
    <aside className={clsx('flex h-full shrink-0 flex-col border-r border-hair bg-card transition-[width]', collapsed ? 'w-[64px]' : 'w-[260px]')}>
      <div className={clsx('flex h-[61px] items-center gap-3 border-b border-hair', collapsed ? 'justify-center px-2' : 'px-4')}>
        <button
          onClick={() => nav(`/c/${companyId}/profile`)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-sm border border-hair text-muted hover:text-head"
          aria-label="Back to company"
          title="Back to company"
        >
          <ChevronLeft size={15} />
        </button>
        {!collapsed && (
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-head">Universal Consent</div>
            <div className="truncate text-[10px] text-muted">Identity-linked consent workspace</div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        {!collapsed && (
          <div className="mb-3 rounded-sm border border-hair bg-soft p-2.5">
            <div className="text-[10px] font-medium tracking-[0.06em] text-muted uppercase">Company</div>
            <div className="mt-0.5 truncate text-xs font-medium text-head">{company?.name ?? '—'}</div>
          </div>
        )}
        {groups.map(([g, items]) => (
          <div key={g} className="mb-3">
            {!collapsed && <div className="px-2 pb-1 text-[10px] font-medium text-muted">{g}</div>}
            {items.map(([k, label, icon]) => (
              <NavLink
                key={k}
                to={`${base}/${k}`}
                title={collapsed ? label : undefined}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2.5 rounded-sm px-2 py-[7px] text-[13px]',
                    collapsed && 'justify-center',
                    isActive ? 'bg-primary-soft font-medium text-primary' : 'text-head hover:bg-soft',
                  )
                }
              >
                {icon}
                {!collapsed && <span className="truncate">{label}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </div>

      <button onClick={toggle} className="grid h-11 place-items-center border-t border-hair text-muted hover:text-head" aria-label="Collapse sidebar">
        {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
      </button>
    </aside>
  );
}
