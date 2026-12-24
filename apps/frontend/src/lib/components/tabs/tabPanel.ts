import { tabKey } from './tabKey';
import type { Tab } from './Tabs.type';

/**
 * The index of the active tab: the tab whose `id ?? label` is `activeTab`, else the first tab, as `Tabs` falls back to it.
 * @param tabs - The tabs passed to `Tabs`.
 * @param activeTab - The `id ?? label` of the active tab.
 */
export function activeTabIndex(tabs: Array<Tab>, activeTab?: string): number {
  return Math.max(
    0,
    tabs.findIndex((tab) => tabKey(tab) === activeTab)
  );
}

/**
 * The id of a tab of `Tabs`.
 * @param id - The `id` passed to `Tabs`.
 * @param index - The index of the tab.
 */
export function tabId(id: string, index: number): string {
  return `${id}-tab-${index}`;
}

/**
 * The id of the panel every tab of `Tabs` controls.
 * @param id - The `id` passed to `Tabs`.
 */
export function tabPanelId(id: string): string {
  return `${id}-panel`;
}

/**
 * The attributes of the panel a `Tabs` component controls: `role="tabpanel"`, the shared panel id every tab's `aria-controls` points at, and `aria-labelledby` naming the active tab. Pass the same `id` given to `Tabs`.
 * @param id - The `id` passed to `Tabs`.
 * @param tabs - The tabs passed to `Tabs`.
 * @param activeKey - The `id ?? label` of the active tab. When it matches no tab, the panel is labelled by the first tab, as `Tabs` falls back to it.
 */
export function tabPanelAttributes(id: string, tabs: Array<Tab>, activeKey?: string) {
  return {
    role: 'tabpanel',
    id: tabPanelId(id),
    'aria-labelledby': tabId(id, activeTabIndex(tabs, activeKey)),
    tabindex: 0
  } as const;
}
