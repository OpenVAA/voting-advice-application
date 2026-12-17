<!--@component
Show a tab title bar that can be used to switch between different tabs.

### Properties

- `tabs`: The tabs, each `{ label, id? }`.
- `id`: The base of the tab ids `${id}-tab-${index}` and of the panel id `${id}-panel`. Pass the same value to `tabPanelAttributes`. @default a per-instance id from `$props.id()`
- `activeTab`: The `id ?? label` of the active tab. Bind to this to change or read the active tab. When it is unset or matches no tab, the first tab is active. @default the first tab
- `transitionOnChange`: Cross-fade a local tab switch in a View Transition. @default false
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
  import { concatClass } from '#lib/utils/components.ts';
  import { shouldAnimate, startViewTransition } from '#lib/utils/viewTransition.ts';
  import { tabKey } from './tabKey';
  import type { Tab, TabsProps } from './Tabs.type';

  let {
    id,
    tabs = [],
    activeTab = $bindable(),
    onChange,
    transitionOnChange = false,
    ...restProps
  }: TabsProps<TTab> = $props();

  const uid = $props.id();
  const baseId = $derived(id ?? uid);

  const activeKey = $derived(
    tabs.some((tab) => tabKey(tab) === activeTab) ? activeTab : tabs[0] ? tabKey(tabs[0]) : undefined
  );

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
    const n = buttons.length;
    if (current < 0 || n === 0) return;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (current + 1) % n;
        break;
      case 'ArrowLeft':
        next = (current - 1 + n) % n;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = n - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    buttons[next].focus();
    activate(tabs[next]);
  }
</script>

<div
  role="tablist"
  {...concatClass(restProps, 'flex items-center justify-start bg-base-300 px-0 py-8 overflow-auto')}
  onkeydown={handleKeydown}>
  {#each tabs as tab, index}
    {@const selected = tabKey(tab) === activeKey}
    <button
      type="button"
      role="tab"
      id="{baseId}-tab-{index}"
      aria-selected={selected}
      aria-controls="{baseId}-panel"
      tabindex={selected ? 0 : -1}
      class="btn btn-outline text-md hover:bg-base-100 hover:text-primary focus:bg-base-100 focus:text-primary m-0 h-[2.2rem] min-h-[2.2rem] w-auto flex-grow
       truncate rounded-sm px-12 font-bold"
      class:text-primary={!selected}
      class:bg-base-100={selected}
      data-testid="tab-{index}"
      onclick={() => activate(tab)}>
      <span class="uc-first">{tab.label}</span>
    </button>
  {/each}
</div>
