import { t } from './t';

const ctx = {
  t,
  translate: (s: unknown) => (typeof s === 'string' ? s : ((s as Record<string, string>)?.en ?? '')),
  locale: 'en',
  locales: ['en'],
  track: () => {},
  getRoute: { current: () => '#' }
};
export const getComponentContext = () => ctx;
export const getAppContext = () => ctx;
export const getVoterContext = () => ctx;
