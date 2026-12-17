import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AppShell } from './layouts/AppShell';
import { ToastProvider } from './toast/ToastProvider';
import { EmptyState, PageBody } from './components/ui';
import { useApp } from './store/app';
import { syncEvidenceDecisions, useApprovals } from './approvals/store';
import { useAuth, useCan } from './auth/useAuth';
import { usePage } from './store/ui';
import type { Capability } from './auth/permissions';
import { ForgotPasswordPage, LegalPage, LoginPage, RegisterPage, ResetPasswordPage, landingFor } from './pages/auth/AuthPages';
import { CompaniesPage } from './pages/company/Companies';
import { CompanyProfilePage } from './pages/company/CompanyProfile';
import { FrameworkPage } from './pages/company/Framework';
import { DashboardPage } from './pages/company/Dashboard';
import { LineagePage } from './pages/company/Lineage';
import { WorkspacePage } from './pages/company/Workspace';
import { DiscoveryPage } from './pages/company/Discovery';
import { ProcessRecordPage } from './pages/company/process/RecordPage';
import { ControlMappingPage } from './pages/company/process/ControlMappingPage';
import { GapAnalysisPage } from './pages/company/process/GapAnalysisPage';
import { PiaPage } from './pages/company/process/PiaPage';
import { EvidencePage, GapsPage, RisksPage, VendorsPage } from './pages/company/Registers';
import { OrgAssessmentPage } from './pages/company/OrgAssessment';
import { ComplianceLogPage, RegulatoryPage, ReportsPage } from './pages/company/Insights';
import { PoliciesPage } from './pages/company/Policies';
import { ConsentDashboardPage } from './pages/consent/DashboardPage';
import { PurposeLibraryPage } from './pages/consent/PurposeLibraryPage';
import { CollectionPointsPage } from './pages/consent/CollectionPointsPage';
import { ConsentJourneysPage, JourneyDetailPage, NewJourneyPage } from './pages/consent/JourneysPage';
import { JourneyWizardPage } from './pages/consent/JourneyWizardPage';
import { LegacyConsentPage } from './pages/consent/LegacyConsentPage';
import { ConsentLedgerPage } from './pages/consent/LedgerPage';
import { ConsentPortalPage } from './pages/consent/PortalPage';
import { ConsentIntegrationsPage } from './pages/consent/IntegrationsPage';
import { ConsentReleasesPage } from './pages/consent/ReleasesPage';
import { ConsentActivityLogPage } from './pages/consent/ActivityLogPage';
import { SettingsPage } from './pages/company/Settings';
import { ApprovalsPage } from './pages/company/Approvals';
import {
  CookieBanner, CookieDashboard, CookieDomains, CookieIntegrations, CookieInventory, CookieLedger, CookiePolicy,
  CookieReleases, CookieScans, CookieTesting,
} from './pages/cookie/CookiePages';
import { AdminPanelPage, CaseLawsPage, ProjectsPage, PromptsPage, UsersPage } from './pages/admin/AdminPages';
import { ApprovalMechanismsPage } from './pages/admin/ApprovalMechanisms';
import { companyById } from './mock/companies';
import { FEATURES } from './lib/features';

function Soon({ title, subtitle }: { title: string; subtitle: string }) {
  usePage(title, subtitle);
  return (
    <PageBody>
      <EmptyState icon={<Lock size={22} />} title="Coming soon" body={`${title} is not available for your role yet.`} />
    </PageBody>
  );
}

/** Nav-level gate: page shows "Coming soon" when the role lacks it. */
function Gate({ cap, title, subtitle, children }: { cap: Capability; title: string; subtitle: string; children: ReactNode }) {
  return useCan(cap) ? <>{children}</> : <Soon title={title} subtitle={subtitle} />;
}

/** Admin-only area: DPO silently falls back to Assigned Companies (observed behaviour). */
function AdminOnly({ children }: { children: ReactNode }) {
  return useCan('nav.admin') ? <>{children}</> : <Navigate to="/companies" replace />;
}

function CompanyGuard({ children }: { children: ReactNode }) {
  const { companyId = '' } = useParams();
  return companyById(companyId) ? <>{children}</> : <Navigate to="/companies" replace />;
}

function Home() {
  const role = useAuth((s) => s.role);
  const last = useApp((s) => s.lastCompanyId);
  return <Navigate to={role ? landingFor(role, last) : '/login'} replace />;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const role = useAuth((s) => s.role);
  const last = useApp((s) => s.lastCompanyId);
  return role ? <Navigate to={landingFor(role, last)} replace /> : <>{children}</>;
}

export function App() {
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  // Apply approval decisions to the evidence they cover (also catches decisions made before this was saved).
  const requests = useApprovals((s) => s.requests);
  useEffect(() => {
    if (FEATURES.approvals) syncEvidenceDecisions();
  }, [requests]);
  const uiScale = useApp((s) => s.uiScale);
  useEffect(() => {
    document.documentElement.style.zoom = uiScale === 100 ? '' : `${uiScale}%`;
  }, [uiScale]);

  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
        <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
        <Route path="/reset-password" element={<PublicOnly><ResetPasswordPage /></PublicOnly>} />
        <Route path="/legal/:doc" element={<LegalPage />} />
        {['privacy-notice', 'cookie-policy', 'terms-of-service', 'disclaimer'].map((d) => (
          <Route key={d} path={`/${d}`} element={<Navigate to={`/legal/${d}`} replace />} />
        ))}

        <Route element={<AppShell />}>
          <Route path="/companies" element={<CompaniesPage />} />
          <Route path="/admin" element={<AdminOnly><AdminPanelPage /></AdminOnly>} />
          <Route path="/admin/projects" element={<AdminOnly><ProjectsPage /></AdminOnly>} />
          <Route path="/admin/users" element={<AdminOnly><UsersPage /></AdminOnly>} />
          <Route path="/admin/prompts" element={<AdminOnly><PromptsPage /></AdminOnly>} />
          <Route path="/admin/case-laws" element={<AdminOnly><CaseLawsPage /></AdminOnly>} />
          <Route
            path="/admin/approvals"
            element={FEATURES.approvals ? <ApprovalMechanismsPage /> : <Home />}
          />
        </Route>

        <Route path="/c/:companyId" element={<CompanyGuard><AppShell /></CompanyGuard>}>
          <Route index element={<Navigate to="profile" replace />} />
          <Route path="profile" element={<CompanyProfilePage />} />
          <Route path="framework" element={<FrameworkPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="lineage" element={<LineagePage />} />
          <Route path="workspace" element={<WorkspacePage />} />
          <Route path="discovery/:deptId" element={<DiscoveryPage />} />
          <Route path="discovery/:deptId/process/:processId" element={<ProcessRecordPage />} />
          <Route path="discovery/:deptId/process/:processId/control-mapping" element={<ControlMappingPage />} />
          <Route path="discovery/:deptId/process/:processId/gap-analysis" element={<GapAnalysisPage />} />
          <Route path="discovery/:deptId/process/:processId/pia" element={<PiaPage />} />
          <Route path="vendors" element={<VendorsPage />} />
          <Route path="evidence" element={<EvidencePage />} />
          <Route path="org-assessment" element={<OrgAssessmentPage />} />
          <Route path="gaps" element={<GapsPage />} />
          <Route path="risks" element={<Gate cap="nav.riskRegister" title="Risk Register" subtitle="Risk identification & tracking"><RisksPage /></Gate>} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="compliance-log" element={<ComplianceLogPage />} />
          <Route path="policies" element={<Gate cap="nav.policyCentre" title="Policy Centre" subtitle="Policy management & publishing"><PoliciesPage /></Gate>} />
          <Route path="regulatory" element={<RegulatoryPage />} />
          <Route path="consent">
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<ConsentDashboardPage />} />
            <Route path="purposes" element={<PurposeLibraryPage />} />
            <Route path="collection-points" element={<CollectionPointsPage />} />
            <Route path="journeys" element={<ConsentJourneysPage />} />
            <Route path="journeys/new" element={<NewJourneyPage />} />
            <Route path="journeys/:journeyId" element={<JourneyDetailPage />} />
            <Route path="journeys/:journeyId/setup" element={<JourneyWizardPage />} />
            <Route path="legacy" element={<LegacyConsentPage />} />
            <Route path="ledger" element={<ConsentLedgerPage />} />
            <Route path="portal" element={<ConsentPortalPage />} />
            <Route path="integrations" element={<ConsentIntegrationsPage />} />
            <Route path="releases" element={<ConsentReleasesPage />} />
            <Route path="activity" element={<ConsentActivityLogPage />} />
          </Route>
          <Route path="settings" element={<SettingsPage />} />
          <Route
            path="approvals"
            element={FEATURES.approvals ? <ApprovalsPage /> : <Navigate to="../profile" replace />}
          />
          <Route path="cookie">
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<CookieDashboard />} />
            <Route path="scans" element={<CookieScans />} />
            <Route path="inventory" element={<CookieInventory />} />
            <Route path="testing" element={<CookieTesting />} />
            <Route path="banner" element={<CookieBanner />} />
            <Route path="policy" element={<CookiePolicy />} />
            <Route path="ledger" element={<CookieLedger />} />
            <Route path="integrations" element={<CookieIntegrations />} />
            <Route path="releases" element={<CookieReleases />} />
            <Route path="domains" element={<CookieDomains />} />
          </Route>
        </Route>

        <Route path="*" element={<Home />} />
      </Routes>
    </ToastProvider>
  );
}
