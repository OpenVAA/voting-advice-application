<!-- The app's `Tabs` with a count beside the label. -->
<script lang="ts" generics="TTab extends Tab & { count?: number } = Tab & { count?: number }">
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { shouldAnimate, startViewTransition } from '#lib/utils/viewTransition.ts';
  import { tabKey } from '../../../../apps/frontend/src/lib/components/tabs/tabKey';
  import { activeTabIndex, tabId, tabPanelId } from '../../../../apps/frontend/src/lib/components/tabs/tabPanel';
  import type { Tab, TabsProps } from '../../../../apps/frontend/src/lib/components/tabs/Tabs.type';

  let {
    id,
    tabs = [],
    activeTab = $bindable(),
    onChange,
    transitionOnChange = false,
    inverted = false,
    ...restProps
  }: TabsProps<TTab> & { /** On white, with the active tab tinted. */ inverted?: boolean } = $props();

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
  {...concatClass(restProps, `flex items-center justify-start ${inverted ? 'bg-base-100' : 'bg-base-300'} px-0 py-8 overflow-auto`)}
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
      class="btn btn-outline text-md {inverted ? 'hover:bg-base-300 focus:bg-base-300' : 'hover:bg-base-100 focus:bg-base-100'} hover:text-primary focus:text-primary m-0 h-[2.2rem] min-h-[2.2rem] w-auto flex-grow truncate
       rounded-sm px-12 font-bold focus-visible:-outline-offset-2"
      class:text-primary={!selected}
      class:bg-base-100={selected && !inverted}
      class:bg-base-300={selected && inverted}
      data-testid="tab-{index}"
      onclick={() => activate(tab)}>
      <span class="uc-first">{tab.label}</span>{#if tab.count !== undefined}<span class="text-secondary font-normal">{tab.count}</span>{/if}
    </button>
  {/each}
</div>
