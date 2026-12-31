import { bed } from '../bed.svelte';
import { t } from './t';

/** Stands in for the app's contexts, answering from the test bed's state. */
const ctx = {
  t,
  translate: (s: unknown) => (typeof s === 'string' ? s : ((s as Record<string, string>)?.en ?? '')),
  locale: 'en',
  get locales() {
    return bed.locales.map((l) => l.code);
  },
  track: () => {},
  appType: { current: 'admin' },
  getRoute: { current: () => '#' }
};
export const getComponentContext = () => ctx;
export const getAppContext = () => ctx;
export const getAdminContext = () => ctx;
