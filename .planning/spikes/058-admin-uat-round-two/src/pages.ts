import type { IconName } from '#lib/components/icon/index.ts';
import type { View } from './knobs';

export type AppPage = { label: string; icon: IconName; view?: View; id?: string; /** Also open before the project has been set up. */ early?: boolean };
export type Group = { title: string; pages: Array<AppPage> };
/** The pages of the Admin App in their groups, for the home page and the menu alike. Factions are left out while no election type uses them. */
export const GROUPS: Array<Group> = [
  { title: 'Contestant support', pages: [{ label: 'Pending tasks', icon: 'info' }, { label: 'Support requests', icon: 'feedback', early: true }, { label: 'Emails', icon: 'mail' }] },
  { title: 'Contestants', pages: [{ label: 'Candidates', icon: 'candidates', view: 'contestants' }, { label: 'Parties', icon: 'organization', view: 'parties' }, { label: 'Alliances', icon: 'alliance', view: 'alliances' }] },
  { title: 'Configuration', pages: [{ label: 'Settings', icon: 'settings', view: 'project', early: true }, { label: 'Elections', icon: 'election' }, { label: 'Constituencies', icon: 'constituency', view: 'districts' }] },
  { title: 'Content', pages: [{ label: 'Questions', icon: 'opinion', view: 'questions' }, { label: 'Texts', icon: 'language' }, { label: 'Look', icon: 'photo', early: true }] },
  { title: 'Tools', pages: [{ label: 'Try the apps', icon: 'previewProfile', view: 'try' }, { label: 'Export project', icon: 'download' }, { label: 'Jobs', icon: 'replay', early: true }] }
];
/** The pages above the projects: of an account's administrator, and of whoever runs the service. */
export const ACCOUNT_GROUPS: Array<Group> = [
  { title: 'Your account', pages: [{ label: 'Your projects', icon: 'list', view: 'projects' }, { label: 'Account', icon: 'account', view: 'account' }] }
];
export const SERVICE_GROUPS: Array<Group> = [
  { title: 'Customers', pages: [{ label: 'Projects', icon: 'list', view: 'projects' }, { label: 'Customers', icon: 'account', view: 'customers' }, { label: 'Plans', icon: 'settings' }] },
  { title: 'Support', pages: [{ label: 'Pending tasks', icon: 'info' }, { label: 'Support requests', icon: 'feedback' }] },
  { title: 'The service', pages: [{ label: 'People with access', icon: 'candidates' }, { label: 'Jobs', icon: 'replay' }] }
];
export const HOME: AppPage = { label: 'Home', icon: 'home', view: 'home' };
export const START: AppPage = { label: 'Getting started', icon: 'checkAll', view: 'start' };
export const SERVICE: AppPage = { label: 'Service', icon: 'home', view: 'service' };
/** The person's own page, last in every menu. */
export const OWN: AppPage = { label: 'Your settings', icon: 'profile', view: 'settings' };
/** The views above the projects. */
export const ABOVE: Array<View> = ['projects', 'account', 'service', 'customers'];

const ICONS = new Map([HOME, START, SERVICE, OWN, ...[...GROUPS, ...SERVICE_GROUPS, ...ACCOUNT_GROUPS].flatMap((g) => g.pages)].flatMap((p) => (p.view ? [[p.view, p.icon] as const] : [])));
/** The icon of a page, which its title repeats. */
export const iconOf = (view: View) => ICONS.get(view);
