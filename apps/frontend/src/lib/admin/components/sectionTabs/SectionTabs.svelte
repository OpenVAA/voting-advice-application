<!--@component

# Section tabs

The parts of a page behind a bar of tabs that spans the page and stays at its top. One part is shown at a time; the others stay in the document, hidden, so that a form around them still sends their fields.

- The part shown is kept in the address, in the search parameter `param`, without a navigation.
- A mark on a tab says that its part has unsaved changes (a dot) or something to fix (a warning icon).
- A link on the page to an element inside a hidden part shows that part first, so an error summary's links reach their fields.
- The tabs follow the tabs pattern: the arrow keys, Home and End move between them and show their parts.

### Properties

- `tabs`: the parts, each `{ id, label, content, mark }`.
- `label`: the name of the list of tabs.
- `param`: the search parameter naming the part shown. Default: `'part'`
- `testIdPrefix`: the start of the `data-testid`s of the parts, `-panel-<id>`. Default: `'section'`. The tabs are the shared `Tabs`, with its `tab-<index>`.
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
  import { tabPanelAttributes, Tabs } from '#lib/components/tabs/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import type { SectionTabsProps } from './SectionTabs.type';

  let { tabs, label, param = 'part', testIdPrefix = 'section', ...restProps }: SectionTabsProps = $props();

  const { t } = getAppContext();
  const uid = $props.id();

  // The address is read once, when the tabs are mounted; afterwards the tabs write it.
  let chosen = $state(untrack(() => page.url.searchParams.get(param)));
  const current = $derived(tabs.find(({ id }) => id === chosen)?.id ?? tabs[0]?.id);
  const shown = $derived(
    tabs.map(({ id, label, mark }) => ({
      id,
      label,
      mark: mark && { label: t(`adminApp.components.sectionTabs.${mark}`), warning: mark === 'problem' }
    }))
  );

  export function show(id: string): void {
    if (id === current) return;
    chosen = id;
    const url = new URL(window.location.href);
    if (id === tabs[0]?.id) url.searchParams.delete(param);
    else url.searchParams.set(param, id);
    // `goto` with `shallow` runs the navigation hooks (the leave guards, the pageview, the View Transition and the focus reset), which a change of tab must not start.
    replaceState(url, page.state);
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

<Tabs
  {...restProps}
  id={uid}
  tabs={shown}
  activeTab={current}
  onChange={({ id }) => show(id)}
  aria-label={label}
  class="page-wide -ml-safelgl -mr-safelgr !pl-safelgl !pr-safelgr sticky top-0 z-10 {restProps.class ?? ''}" />
{#each tabs as tab (tab.id)}
  {@const isShown = tab.id === current}
  <div
    {...isShown ? tabPanelAttributes(uid, shown, current) : {}}
    hidden={!isShown}
    class={isShown ? 'gap-md flex flex-col' : undefined}
    data-section-tabs={uid}
    data-part={tab.id}
    data-testid="{testIdPrefix}-panel-{tab.id}">
    {@render tab.content()}
  </div>
{/each}
