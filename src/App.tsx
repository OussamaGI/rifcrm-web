import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { FullPageSpinner, GuestOnly, RequireAuth, RequirePermission } from './auth/guards';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { AcceptInvitePage } from './pages/auth/AcceptInvitePage';
import { DashboardPage } from './pages/DashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RedirectTo } from './components/RedirectTo';

// Admin pages are split into separate chunks and loaded on demand.
const UsersPage = lazy(() => import('./pages/admin/UsersPage').then((m) => ({ default: m.UsersPage })));
const RolesPage = lazy(() => import('./pages/admin/RolesPage').then((m) => ({ default: m.RolesPage })));
const HierarchyPage = lazy(() => import('./pages/admin/HierarchyPage').then((m) => ({ default: m.HierarchyPage })));
const OrganizationPage = lazy(() => import('./pages/admin/OrganizationPage').then((m) => ({ default: m.OrganizationPage })));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage').then((m) => ({ default: m.AuditLogPage })));
const ModulesPage = lazy(() => import('./pages/admin/modules/ModulesPage').then((m) => ({ default: m.ModulesPage })));
const AutomationPage = lazy(() => import('./pages/automation/AutomationPage').then((m) => ({ default: m.AutomationPage })));
const AssignmentRulePage = lazy(() => import('./pages/automation/AssignmentRulePage').then((m) => ({ default: m.AssignmentRulePage })));
const WorkflowEditorPage = lazy(() => import('./pages/automation/WorkflowEditorPage').then((m) => ({ default: m.WorkflowEditorPage })));
const FunctionsPage = lazy(() => import('./pages/automation/FunctionsPage').then((m) => ({ default: m.FunctionsPage })));
const FunctionPage = lazy(() => import('./pages/automation/FunctionPage').then((m) => ({ default: m.FunctionPage })));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const SettingsSectionLayout = lazy(() => import('./pages/settings/SettingsPage').then((m) => ({ default: m.SettingsSectionLayout })));
const ApiAppsPage = lazy(() => import('./pages/admin/apiApps/ApiAppsPage').then((m) => ({ default: m.ApiAppsPage })));
const ApiReferencePage = lazy(() => import('./pages/admin/apiApps/ApiReferencePage').then((m) => ({ default: m.ApiReferencePage })));
const BlueprintsPage = lazy(() => import('./pages/blueprints/BlueprintsPage').then((m) => ({ default: m.BlueprintsPage })));
const BlueprintPage = lazy(() => import('./pages/blueprints/BlueprintPage').then((m) => ({ default: m.BlueprintPage })));
const WizardsPage = lazy(() => import('./pages/wizards/WizardsPage').then((m) => ({ default: m.WizardsPage })));
const WizardPage = lazy(() => import('./pages/wizards/WizardPage').then((m) => ({ default: m.WizardPage })));
const LayoutRulesPage = lazy(() => import('./pages/rules/LayoutRulesPage').then((m) => ({ default: m.LayoutRulesPage })));
const ValidationRulesPage = lazy(() => import('./pages/rules/ValidationRulesPage').then((m) => ({ default: m.ValidationRulesPage })));
const WebhooksPage = lazy(() => import('./pages/admin/webhooks/WebhooksPage').then((m) => ({ default: m.WebhooksPage })));
const WebhookPage = lazy(() => import('./pages/admin/webhooks/WebhookPage').then((m) => ({ default: m.WebhookPage })));
const WebhookEditorPage = lazy(() => import('./pages/admin/webhooks/WebhookEditorPage').then((m) => ({ default: m.WebhookEditorPage })));
const ApiAppPage = lazy(() => import('./pages/admin/apiApps/ApiAppPage').then((m) => ({ default: m.ApiAppPage })));
const ModuleBuilderPage = lazy(() => import('./pages/admin/modules/ModuleBuilderPage').then((m) => ({ default: m.ModuleBuilderPage })));
// CRM module pages (list, detail, forms) share one chunk.
const ModulePage = lazy(() => import('./crm/ModulePage').then((m) => ({ default: m.ModulePage })));
const ReportsHomePage = lazy(() => import('./pages/reports/ReportsHomePage').then((m) => ({ default: m.ReportsHomePage })));
const ReportBuilderPage = lazy(() => import('./pages/reports/custom/ReportBuilderPage').then((m) => ({ default: m.ReportBuilderPage })));
const ReportViewPage = lazy(() => import('./pages/reports/custom/ReportViewPage').then((m) => ({ default: m.ReportViewPage })));
const CustomDashboardPage = lazy(() => import('./pages/dashboards/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const WidgetRecordsPage = lazy(() => import('./pages/dashboards/WidgetRecordsPage').then((m) => ({ default: m.WidgetRecordsPage })));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const AuthorizePage = lazy(() => import('./pages/oauth/AuthorizePage').then((m) => ({ default: m.AuthorizePage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

export function App() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      {/* Token links work whether or not someone is signed in. */}
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />

      <Route element={<RequireAuth />}>
        {/* The consent page of API apps (API-7) stands alone, like the sign-in pages. */}
        <Route path="/oauth/authorize" element={<AuthorizePage />} />
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="dashboards">
            {/* Dashboards are picked on the Dashboard page (the selector at its top). */}
            <Route index element={<Navigate to="/" replace />} />
            <Route path=":id" element={<RequirePermission permission="reports:read"><CustomDashboardPage /></RequirePermission>} />
            <Route path=":id/widgets/:widgetId/records" element={<RequirePermission permission="reports:read"><WidgetRecordsPage /></RequirePermission>} />
          </Route>
          <Route path="reports">
            <Route index element={<RequirePermission permission="reports:read"><ReportsHomePage /></RequirePermission>} />
            <Route path="team" element={<RequirePermission permission="reports:read"><ReportsPage /></RequirePermission>} />
            <Route path="new" element={<RequirePermission permission="reports:create"><ReportBuilderPage /></RequirePermission>} />
            <Route path=":id" element={<RequirePermission permission="reports:read"><ReportViewPage /></RequirePermission>} />
            <Route path=":id/edit" element={<RequirePermission permission="reports:read"><ReportBuilderPage /></RequirePermission>} />
          </Route>
          <Route path="settings">
            <Route index element={<SettingsPage />} />
            <Route element={<SettingsSectionLayout />}>
              <Route path="users" element={<RequirePermission permission="users:read"><UsersPage /></RequirePermission>} />
              <Route path="roles" element={<RequirePermission permission="roles:read"><RolesPage /></RequirePermission>} />
              <Route path="hierarchy" element={<RequirePermission permission="hierarchy:read"><HierarchyPage /></RequirePermission>} />
              <Route path="organization" element={<RequirePermission permission="organization:update"><OrganizationPage /></RequirePermission>} />
              <Route path="audit-log" element={<RequirePermission permission="audit_logs:read"><AuditLogPage /></RequirePermission>} />
              <Route path="modules" element={<RequirePermission permission="modules:read"><ModulesPage /></RequirePermission>} />
              <Route path="modules/:name" element={<RequirePermission permission="modules:read"><ModuleBuilderPage /></RequirePermission>} />
              <Route path="automation" element={<RequirePermission permission="automation:read"><AutomationPage /></RequirePermission>} />
              <Route path="automation/assignment-rules/:id" element={<RequirePermission permission="automation:read"><AssignmentRulePage /></RequirePermission>} />
              <Route path="automation/workflows/:id" element={<RequirePermission permission="automation:read"><WorkflowEditorPage /></RequirePermission>} />
              <Route path="blueprints" element={<RequirePermission permission="blueprints:read"><BlueprintsPage /></RequirePermission>} />
              <Route path="blueprints/:id" element={<RequirePermission permission="blueprints:read"><BlueprintPage /></RequirePermission>} />
              <Route path="wizards" element={<RequirePermission permission="wizards:read"><WizardsPage /></RequirePermission>} />
              <Route path="wizards/:id" element={<RequirePermission permission="wizards:read"><WizardPage /></RequirePermission>} />
              <Route path="layout-rules" element={<RequirePermission permission="automation:read"><LayoutRulesPage /></RequirePermission>} />
              <Route path="validation-rules" element={<RequirePermission permission="automation:read"><ValidationRulesPage /></RequirePermission>} />
              <Route path="functions" element={<RequirePermission permission="functions:read"><FunctionsPage /></RequirePermission>} />
              <Route path="functions/:id" element={<RequirePermission permission="functions:read"><FunctionPage /></RequirePermission>} />
              {/* Old address of function pages (before UX-23), still used by notifications. */}
              <Route path="automation/functions/:id" element={<RedirectTo to="/settings/functions/:id" />} />
              <Route path="api-apps" element={<RequirePermission permission="api_apps:read"><ApiAppsPage /></RequirePermission>} />
              <Route path="api-apps/reference" element={<RequirePermission permission="api_apps:read"><ApiReferencePage /></RequirePermission>} />
              <Route path="webhooks" element={<RequirePermission permission="webhooks:read"><WebhooksPage /></RequirePermission>} />
              <Route path="webhooks/new" element={<RequirePermission permission="webhooks:create"><WebhookEditorPage /></RequirePermission>} />
              <Route path="webhooks/:id" element={<RequirePermission permission="webhooks:read"><WebhookPage /></RequirePermission>} />
              <Route path="webhooks/:id/edit" element={<RequirePermission permission="webhooks:update"><WebhookEditorPage /></RequirePermission>} />
              <Route path="api-apps/:id" element={<RequirePermission permission="api_apps:read"><ApiAppPage /></RequirePermission>} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          {/* Old addresses of the administration pages (before UX-20). */}
          {['users', 'roles', 'hierarchy', 'organization', 'audit-log'].map((p) => (
            <Route key={p} path={p} element={<RedirectTo to={`/settings/${p}`} />} />
          ))}
          {/* Static paths above take precedence over these dynamic module routes. */}
          <Route path=":module" element={<ModulePage />} />
          <Route path=":module/:id" element={<ModulePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
    </Suspense>
  );
}
