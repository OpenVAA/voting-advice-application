<!--@component

# Section tabs

The parts of a page behind a bar of tabs that spans the page and stays at its top. One part is shown at a time; the others stay in the document, hidden, so that a form around them still sends their fields.

- The part shown is kept in the address, in the search parameter `param`, without a navigation.
- A dot on a tab says that its part has unsaved changes or something to fix.
- A link on the page to an element inside a hidden part shows that part first, so an error summary's links reach their fields.
- The tabs follow the tabs pattern: the arrow keys, Home and End move between them and show their parts.

### Properties

- `tabs`: the parts, each `{ id, label, content, mark }`.
- `label`: the name of the list of tabs.
- `param`: the search parameter naming the part shown. Default: `'part'`
- `testIdPrefix`: the start of the `data-testid`s, `-tab-<id>` and `-panel-<id>`. Default: `'section'`
- Any valid attributes of a `<div>` element, given to the bar.

### Methods

- `show(id)`: shows a part.

### Usage

```tsx
<SectionTabs label={t('adminApp.questions.editor.sections.label')} tabs={[
  { id: 'text', label: t('adminApp.questions.editor.sections.text'), content: text },
  { id: 'answers', label: t('adminApp.questions.editor.sections.answers'), content: answers, mark: 'problem' }
]} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import type { SectionTabsProps } from './SectionTabs.type';

  let { tabs, label, param = 'part', testIdPrefix = 'section', ...restProps }: SectionTabsProps = $props();

  const { t } = getAppContext();
  const uid = $props.id();

  // The address is read once, when the tabs are mounted; afterwards the tabs write it.
  let chosen = $state(untrack(() => page.url.searchParams.get(param)));
  const current = $derived(tabs.find(({ id }) => id === chosen)?.id ?? tabs[0]?.id);

  export function show(id: string): void {
    if (id === current) return;
    chosen = id;
    const url = new URL(window.location.href);
    if (id === tabs[0]?.id) url.searchParams.delete(param);
    else url.searchParams.set(param, id);
    replaceState(url, page.state);
  }

  function onKeydown(event: KeyboardEvent & { currentTarget: HTMLElement }): void {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
    const next = rovingIndex(event, buttons.indexOf(event.target as HTMLElement), buttons.length, 'horizontal');
    if (next === undefined) return;
    event.preventDefault();
    show(tabs[next].id);
    buttons[next].focus();
  }

  /** Shows the part that holds the target of a link within the page before the link is followed. */
  function onLink(event: MouseEvent): void {
    const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
    const target = link && document.getElementById(decodeURIComponent(link.getAttribute('href')!.slice(1)));
    const panel = target?.closest<HTMLElement>(`[data-section-tabs="${uid}"]`);
    if (panel?.hidden) show(panel.dataset.part!);
  }
</script>

<svelte:document onclickcapture={onLink} />

<!-- svelte-ignore a11y_interactive_supports_focus — the tabs inside take the focus; the list only hears their keys -->
<div
  {...concatClass(
    restProps,
    'wide -ml-safelgl -mr-safelgr pl-safelgl pr-safelgr bg-base-300 sticky top-0 z-10 flex items-center overflow-x-auto py-8'
  )}
  role="tablist"
  aria-label={label}
  onkeydown={onKeydown}>
  {#each tabs as tab (tab.id)}
    {@const selected = tab.id === current}
    <button
      type="button"
      role="tab"
      id="{uid}-tab-{tab.id}"
      aria-selected={selected}
      aria-controls="{uid}-panel-{tab.id}"
      tabindex={selected ? 0 : -1}
      class={[
        'btn btn-outline text-md hover:bg-base-100 hover:text-primary m-0 h-[2.2rem] min-h-[2.2rem] w-auto grow flex-nowrap rounded-sm px-12 font-bold focus-visible:-outline-offset-2',
        selected ? 'bg-base-100' : 'text-primary'
      ]}
      data-testid="{testIdPrefix}-tab-{tab.id}"
      onclick={() => show(tab.id)}>
      <span class="truncate">{tab.label}</span>
      {#if tab.mark}
        <span
          class={['size-8 flex-none rounded-full', tab.mark === 'problem' ? 'bg-warning' : 'bg-primary']}
          data-testid="{testIdPrefix}-tab-{tab.id}-mark">
          <span class="sr-only">{t(`adminApp.components.sectionTabs.${tab.mark}`)}</span>
        </span>
      {/if}
    </button>
  {/each}
</div>
{#each tabs as tab (tab.id)}
  <div
    role="tabpanel"
    id="{uid}-panel-{tab.id}"
    aria-labelledby="{uid}-tab-{tab.id}"
    hidden={tab.id !== current}
    class={tab.id === current ? 'gap-md flex flex-col' : undefined}
    data-section-tabs={uid}
    data-part={tab.id}
    data-testid="{testIdPrefix}-panel-{tab.id}">
    {@render tab.content()}
  </div>
{/each}
