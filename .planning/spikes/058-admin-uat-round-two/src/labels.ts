import type { IconName } from '#lib/components/icon/index.ts';

/** Who a project is open to. */
export const ACCESS: Record<string, { text: string; icon: IconName; tone: string }> = {
  closed: { text: 'Not open yet', icon: 'locked', tone: 'plain' },
  candidates: { text: 'Open to candidates', icon: 'show', tone: 'open' },
  both: { text: 'Open to candidates and voters', icon: 'show', tone: 'open' },
  voters: { text: 'Open to voters', icon: 'show', tone: 'open' },
  suspended: { text: 'Suspended', icon: 'warning', tone: 'stopped' },
  maintenance: { text: 'Under maintenance', icon: 'warning', tone: 'stopped' },
  over: { text: 'Closed', icon: 'locked', tone: 'plain' }
};
export const STATUS: Record<string, { text: string; icon: IconName }> = {
  active: { text: 'Active', icon: 'check' },
  suspended: { text: 'Suspended', icon: 'warning' },
  archived: { text: 'Archived', icon: 'removeFromList' }
};
