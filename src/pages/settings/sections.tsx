import type { ReactNode } from 'react';
import PeopleOutline from '@mui/icons-material/PeopleOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import WidgetsOutlined from '@mui/icons-material/WidgetsOutlined';
import AutoModeOutlined from '@mui/icons-material/AutoModeOutlined';
import ApiOutlined from '@mui/icons-material/ApiOutlined';
import CodeOutlined from '@mui/icons-material/CodeOutlined';
import WebhookOutlined from '@mui/icons-material/WebhookOutlined';
import RouteOutlined from '@mui/icons-material/RouteOutlined';
import ViewCarouselOutlined from '@mui/icons-material/ViewCarouselOutlined';
import RuleFolderOutlined from '@mui/icons-material/RuleFolderOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';

/** Something people look for that lives inside a page, so the search finds it (UX-22). */
export interface SettingsFeature {
  label: string;
  /** Added to the page's address to open it, such as `?tab=templates`; without it the page itself opens. */
  suffix?: string;
}

export interface SettingsSection {
  /** Path segment under /settings. */
  path: string;
  label: string;
  description: string;
  icon: ReactNode;
  permission: string;
  features?: SettingsFeature[];
}

export interface SettingsGroup {
  title: string;
  sections: SettingsSection[];
}

/** Every administration page, grouped as on the Settings page. */
export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    title: 'People and access',
    sections: [
      { path: 'users', label: 'Users', description: 'Invite teammates, edit profiles and deactivate accounts.', icon: <PeopleOutline />, permission: 'users:read', features: [{ label: 'Invitations' }, { label: 'Managers' }] },
      { path: 'roles', label: 'Roles & Permissions', description: 'Control what each role can see and do.', icon: <AdminPanelSettingsOutlined />, permission: 'roles:read', features: [{ label: 'Custom roles' }, { label: 'Data access' }] },
      { path: 'hierarchy', label: 'Reporting Hierarchy', description: 'Set who reports to whom, which decides who sees whose records.', icon: <AccountTreeOutlined />, permission: 'hierarchy:read' },
    ],
  },
  {
    title: 'Customization',
    sections: [
      { path: 'modules', label: 'Modules & Fields', description: 'Add modules and fields, and design layouts.', icon: <WidgetsOutlined />, permission: 'modules:read', features: [{ label: 'Custom modules' }, { label: 'Custom fields' }, { label: 'Picklists' }, { label: 'Page layouts' }] },
      { path: 'blueprints', label: 'Blueprints', description: 'Guide records step by step through the values of a picklist field.', icon: <RouteOutlined />, permission: 'blueprints:read', features: [{ label: 'Transitions' }, { label: 'Processes' }, { label: 'Blueprint run history' }] },
      { path: 'wizards', label: 'Wizards', description: 'Break a record form into screens that people fill in one after another.', icon: <ViewCarouselOutlined />, permission: 'wizards:read', features: [{ label: 'Screens' }, { label: 'Multi-step forms' }, { label: 'Custom buttons' }, { label: 'Drafts' }] },
      { path: 'layout-rules', label: 'Layout rules', description: 'Show fields or sections and make fields required depending on another field.', icon: <RuleFolderOutlined />, permission: 'automation:read', features: [{ label: 'Field dependencies' }, { label: 'Conditional fields' }, { label: 'Show and hide fields' }, { label: 'Conditionally required fields' }] },
      { path: 'validation-rules', label: 'Validation rules', description: 'Check field values when records are saved, with your own error messages.', icon: <FactCheckOutlined />, permission: 'automation:read', features: [{ label: 'Field checks' }, { label: 'Conditional validation' }, { label: 'Custom error messages' }] },
      { path: 'automation', label: 'Automation', description: 'Workflows, field updates, email notifications, templates and assignment rules.', icon: <AutoModeOutlined />, permission: 'automation:read', features: [{ label: 'Workflows' }, { label: 'Field updates', suffix: '?tab=field-updates' }, { label: 'Email notifications', suffix: '?tab=email-notifications' }, { label: 'Email templates', suffix: '?tab=templates' }, { label: 'Assignment rules', suffix: '?tab=assignment' }, { label: 'Round robin', suffix: '?tab=assignment' }, { label: 'Lead assignment', suffix: '?tab=assignment' }] },
    ],
  },
  {
    title: 'Integrations',
    sections: [
      { path: 'api-apps', label: 'API apps', description: 'Let other software use your CRM data through the REST API.', icon: <ApiOutlined />, permission: 'api_apps:read', features: [{ label: 'Client secrets' }, { label: 'API reference', suffix: '/reference' }, { label: 'SDKs', suffix: '/reference' }] },
      { path: 'webhooks', label: 'Webhooks', description: 'Tell other software, such as Zapier, n8n or your own server, when records change.', icon: <WebhookOutlined />, permission: 'webhooks:read', features: [{ label: 'Delivery log' }] },
      { path: 'functions', label: 'Functions', description: 'Write JavaScript that runs from workflows and buttons, on a schedule, or as an API endpoint.', icon: <CodeOutlined />, permission: 'functions:read', features: [{ label: 'Automation functions' }, { label: 'Scheduled functions' }, { label: 'API functions (FaaS)' }, { label: 'Record buttons' }] },
    ],
  },
  {
    title: 'Organization',
    sections: [
      { path: 'organization', label: 'Organization', description: 'Your company name, workspace details and API access.', icon: <BusinessOutlined />, permission: 'organization:update', features: [{ label: 'Company name' }, { label: 'API access' }, { label: 'Turn functions on or off' }] },
      { path: 'audit-log', label: 'Audit Log', description: 'Security and administrative activity in your organization.', icon: <HistoryOutlined />, permission: 'audit_logs:read' },
    ],
  },
];

export const SETTINGS_SECTIONS = SETTINGS_GROUPS.flatMap((g) => g.sections);

/** The groups and sections this user can open (empty groups dropped). */
export function visibleSettings(can: (permission: string) => boolean): SettingsGroup[] {
  return SETTINGS_GROUPS
    .map((g) => ({ ...g, sections: g.sections.filter((s) => can(s.permission)) }))
    .filter((g) => g.sections.length > 0);
}

export interface SettingsMatch extends SettingsSection {
  /** The query matches the page's own name. */
  byName: boolean;
  /** The features that match the query. */
  features: SettingsFeature[];
}

/** Lower case, without accents. */
const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** The pages matching every word of the query, by label, description, group or feature. An empty query keeps them all. */
export function searchSettings(groups: SettingsGroup[], query: string): { title: string; sections: SettingsMatch[] }[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((w) => fold(text).includes(w));
  return groups
    .map((g) => ({
      title: g.title,
      sections: g.sections
        .map((s) => ({
          ...s,
          byName: matches(s.label),
          features: words.length ? (s.features ?? []).filter((f) => matches(f.label)) : [],
        }))
        .filter((s) => s.features.length > 0 || matches(`${s.label} ${s.description} ${g.title}`)),
    }))
    .filter((g) => g.sections.length > 0);
}
