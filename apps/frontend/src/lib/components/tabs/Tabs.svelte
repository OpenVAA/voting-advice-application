<!--@component
Show a tab title bar that can be used to switch between different tabs.

### Properties

- `tabs`: The tabs, each `{ label, id?, count?, mark? }`. A `mark` stands after the label: a dot, or the warning icon for a `warning` one, with its `label` as the tooltip and as what assistive technology reads.
- `id`: The base of the tab ids `${id}-tab-${index}` and of the panel id `${id}-panel`. Pass the same value to `tabPanelAttributes`. @default a per-instance id from `$props.id()`
- `activeTab`: The `id ?? label` of the active tab. Bind to this to change or read the active tab. When it is unset or matches no tab, the first tab is active. @default the first tab
- `transitionOnChange`: Cross-fade a local tab switch in a View Transition. @default false
- `inverted`: Whether the tabs stand on a `base-100` background, with the active one shaded, rather than the other way round. @default false
- Any valid attributes of a `<div>` element

### Callbacks

- `onChange`: Callback for when the user activates a tab, called with that tab. Note, it's preferable to just bind to the `activeTab` property instead.

### Accessibility

- Follows the WAI-ARIA tabs pattern: a `tablist` of native `<button role="tab">` elements, each with `aria-selected` and `aria-controls` pointing at the shared panel id.
- Roving tabindex: only the selected tab is in the tab order.
- `ArrowRight` and `ArrowLeft` move to the next and previous tab and wrap; `Home` and `End` move to the first and last tab. Moving focus also activates the tab (automatic activation). `Enter` and `Space` activate natively.
- The consumer marks its panel with the attributes from `tabPanelAttributes(id, tabs, activeTab)`, passing the same `id`.

### Usage

```tsx
<Tabs {id} bind:activeTab {tabs}/>
<div {...tabPanelAttributes(id, tabs, activeTab)}>…</div>
```
-->

<script lang="ts" generics="TTab extends Tab = Tab">
  import { Icon } from '#lib/components/icon/index.ts';
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { shouldAnimate, startViewTransition } from '#lib/utils/viewTransition.ts';
  import { tabKey } from './tabKey';
  import { activeTabIndex, tabId, tabPanelId } from './tabPanel';
  import type { Tab, TabsProps } from './Tabs.type';

  let {
    id,
    tabs = [],
    activeTab = $bindable(),
    onChange,
    transitionOnChange = false,
    inverted = false,
    ...restProps
  }: TabsProps<TTab> = $props();

  const uid = $props.id();
  const baseId = $derived(id ?? uid);

  const activeIndex = $derived(activeTabIndex(tabs, activeTab));

  function activate(tab: TTab): void {
    const key = tabKey(tab);
    // A local tab switch has no navigation target, so `shouldAnimate` gets no URL: its SSR, feature-detect and reduced-motion gates still apply.
    if (transitionOnChange && shouldAnimate(undefined)) {
      startViewTransition(() => {
        activeTab = key;
      });
    } else {
      activeTab = key;
    }
    onChange?.(tab);
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: HTMLDivElement }): void {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const current = buttons.findIndex((button) => button === event.target || button.contains(event.target as Node));
    if (current < 0) return;
    const next = rovingIndex(event, current, buttons.length, 'horizontal');
    if (next === undefined) return;
    event.preventDefault();
    buttons[next].focus();
    activate(tabs[next]);
  }
</script>

<div
  role="tablist"
  {...concatClass(
    restProps,
    `flex items-center justify-start px-0 py-8 overflow-auto ${inverted ? 'bg-base-100' : 'bg-base-300'}`
  )}
  onkeydown={handleKeydown}>
  {#each tabs as tab, index}
    {@const selected = index === activeIndex}
    <!-- The tab list scrolls and so clips what reaches beyond it, which is why the focus outline is drawn inside the tab. -->
    <button
      type="button"
      role="tab"
      id={tabId(baseId, index)}
      aria-selected={selected}
      aria-controls={tabPanelId(baseId)}
      tabindex={selected ? 0 : -1}
      class={[
        'btn btn-outline text-md hover:text-primary focus:text-primary m-0 h-[2.2rem] min-h-[2.2rem] w-auto flex-grow truncate rounded-sm px-12 font-bold focus-visible:-outline-offset-2',
        inverted ? 'hover:bg-base-300 focus:bg-base-300' : 'hover:bg-base-100 focus:bg-base-100',
        selected ? (inverted ? 'bg-base-300' : 'bg-base-100') : 'text-primary'
      ]}
      data-testid="tab-{index}"
      onclick={() => activate(tab)}>
      <span class="uc-first">{tab.label}</span>
      <!-- No white space between the two blocks: a tab's text ends with its count when it has no mark. -->
      {#if tab.count !== undefined}<span class="text-secondary font-normal">{tab.count}</span>{/if}{#if tab.mark}
        <span
          class={tab.mark.warning ? 'flex-none' : 'bg-primary size-8 flex-none rounded-full'}
          title={tab.mark.label}>
          {#if tab.mark.warning}<Icon name="warning" size="sm" class="text-warning flex-none" />{/if}
          <span class="sr-only">{tab.mark.label}</span>
        </span>
      {/if}
    </button>
  {/each}
</div>
