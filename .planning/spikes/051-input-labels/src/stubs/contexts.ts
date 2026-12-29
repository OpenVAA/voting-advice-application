import { bed } from '../bed.svelte';
import { t } from './t';

const handle = <T>(current: T) => ({ current });
/** Stands in for the app's contexts, answering from the test bed's state. */
const ctx = {
  t,
  translate: (s: unknown) => (typeof s === 'string' ? s : ((s as Record<string, string>)?.en ?? '')),
  locale: 'en',
  get locales() {
    return bed.locales.map((l) => l.code);
  },
  track: () => {},
  overrideLang: () => undefined,
  appType: handle('contestant'),
  getRoute: handle(() => '#'),
  appSettings: { admin: { email: 'help@example.org' } },
  fileSupportTicket: async () => ({ type: 'success' }),
  user: undefined
};
export const getComponentContext = () => ctx;
export const getAppContext = () => ctx;
export const getAdminContext = () => ctx;
export const getContestantContext = () => ctx;
export const getVoterContext = () => ctx;
