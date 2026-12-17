import type { ReactNode } from 'react';
import PeopleOutline from '@mui/icons-material/PeopleOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import WidgetsOutlined from '@mui/icons-material/WidgetsOutlined';
import AutoModeOutlined from '@mui/icons-material/AutoModeOutlined';
import ApiOutlined from '@mui/icons-material/ApiOutlined';
import WebhookOutlined from '@mui/icons-material/WebhookOutlined';

export interface SettingsSection {
  /** Path segment under /settings. */
  path: string;
  label: string;
  description: string;
  icon: ReactNode;
  permission: string;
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
      { path: 'users', label: 'Users', description: 'Invite teammates, edit profiles and deactivate accounts.', icon: <PeopleOutline />, permission: 'users:read' },
      { path: 'roles', label: 'Roles & Permissions', description: 'Control what each role can see and do.', icon: <AdminPanelSettingsOutlined />, permission: 'roles:read' },
      { path: 'hierarchy', label: 'Reporting Hierarchy', description: 'Set who reports to whom, which decides who sees whose records.', icon: <AccountTreeOutlined />, permission: 'hierarchy:read' },
    ],
  },
  {
    title: 'Customization',
    sections: [
      { path: 'modules', label: 'Modules & Fields', description: 'Add modules and fields, and design layouts.', icon: <WidgetsOutlined />, permission: 'modules:read' },
      { path: 'automation', label: 'Automation', description: 'Workflows, field updates, email notifications, templates and functions.', icon: <AutoModeOutlined />, permission: 'automation:read' },
    ],
  },
  {
    title: 'Integrations',
    sections: [
      { path: 'api-apps', label: 'API apps', description: 'Let other software use your CRM data through the REST API.', icon: <ApiOutlined />, permission: 'api_apps:read' },
      { path: 'webhooks', label: 'Webhooks', description: 'Tell other software, such as Zapier, n8n or your own server, when records change.', icon: <WebhookOutlined />, permission: 'webhooks:read' },
    ],
  },
  {
    title: 'Organization',
    sections: [
      { path: 'organization', label: 'Organization', description: 'Your company name, workspace details and API access.', icon: <BusinessOutlined />, permission: 'organization:update' },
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
