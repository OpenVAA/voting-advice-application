import type { IconName } from '#lib/components/icon/index.ts';
import type { View } from './knobs';

export type AppPage = { label: string; icon: IconName; view?: View; id?: string; /** Also open before the project has been set up. */ early?: boolean };
/** The pages of the Admin App in their groups, for the home page and the menu alike. Factions are left out while no election type uses them. */
export const GROUPS: Array<{ title: string; pages: Array<AppPage> }> = [
  { title: 'Contestant support', pages: [{ label: 'Pending tasks', icon: 'info' }, { label: 'Support requests', icon: 'feedback', early: true }, { label: 'Emails', icon: 'mail' }] },
  { title: 'Contestants', pages: [{ label: 'Candidates', icon: 'candidates', view: 'contestants', id: 'candidates' }, { label: 'Parties', icon: 'organization', view: 'contestants', id: 'parties' }, { label: 'Alliances', icon: 'alliance', view: 'alliances' }] },
  { title: 'Configuration', pages: [{ label: 'Settings', icon: 'settings', early: true }, { label: 'Elections', icon: 'election' }, { label: 'Constituencies', icon: 'constituency', view: 'districts' }] },
  { title: 'Content', pages: [{ label: 'Questions', icon: 'opinion', view: 'questions' }, { label: 'Texts', icon: 'language' }, { label: 'Look', icon: 'photo', early: true }] },
  { title: 'Tools', pages: [{ label: 'Export project', icon: 'download' }, { label: 'Jobs', icon: 'replay', early: true }] }
];
