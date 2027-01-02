import type { SvelteHTMLElements } from 'svelte/elements';

export type TabsProps<TTab extends Tab = Tab> = SvelteHTMLElements['div'] & {
  /**
   * The base of the tab ids `${id}-tab-${index}` and of the panel id `${id}-panel`. Pass the same value to `tabPanelAttributes`. @default a per-instance id from `$props.id()`
   */
  id?: string;
  /**
   * The tabs to show, in order.
   */
  tabs: Array<TTab>;
  /**
   * The key of the active tab, matched against each tab's `id ?? label` (see `tabKey`). Bind to this to change or read the active tab. When it is unset or matches no tab, the first tab is active. @default the first tab
   */
  activeTab?: string;
  /**
   * Callback for when the user activates a tab, called with that tab — the same object passed in `tabs`, so its extra properties are available without a lookup.
   */
  onChange?: (tab: TTab) => void;
  /**
   * Opt-in: when `true`, the local `activeTab` state mutation on tab switch is wrapped in a View Transition (cross-fade), gated by `shouldAnimate`. Use for tabs that switch via LOCAL state (e.g. the entity-detail drawer) where the global root-layout `onNavigate` hook never fires. Navigation-driven tab callsites should leave this `false` (the default) so the global hook owns their animation. @default false
   */
  transitionOnChange?: boolean;
  /**
   * Whether the tabs stand on a `base-100` background, with the active one shaded, rather than the other way round. @default false
   */
  inverted?: boolean;
};

export interface Tab {
  /** The visible title of the tab. */
  label: string;
  /** A stable key for the tab, independent of the localized `label`. @default label */
  id?: string;
  /** How many things the tab holds, shown after the label. */
  count?: number;
  /** A mark after the label: a dot, or the warning icon when `warning` is set, for something to fix. Its `label` is the mark's tooltip and what assistive technology reads. */
  mark?: { label: string; warning?: boolean };
}
