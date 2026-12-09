import { tabKey } from './tabKey';
import type { Tab } from './Tabs.type';

/**
 * The attributes of the panel a `Tabs` component controls: `role="tabpanel"`, the shared panel id every tab's `aria-controls` points at, and `aria-labelledby` naming the active tab. Pass the same `id` given to `Tabs`.
 * @param id - The `id` passed to `Tabs`.
 * @param tabs - The tabs passed to `Tabs`.
 * @param activeKey - The `id ?? label` of the active tab. When it matches no tab, the panel is labelled by the first tab, as `Tabs` falls back to it.
 */
export function tabPanelAttributes(id: string, tabs: Array<Tab>, activeKey?: string) {
  const index = Math.max(
    0,
    tabs.findIndex((tab) => tabKey(tab) === activeKey)
  );
  return { role: 'tabpanel', id: `${id}-panel`, 'aria-labelledby': `${id}-tab-${index}`, tabindex: 0 } as const;
}
