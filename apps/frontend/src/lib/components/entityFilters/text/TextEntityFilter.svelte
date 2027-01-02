<!--
@component Render a text filter for entities.

### Properties

- `filter`: The text filter object.
- `label`: The name of the filter, read to assistive technology as the name of the text field.
- `placeholder`: The placeholder text. Default: `t('entityFilters.text.placeholder')`
- `status`: What the text has led to, such as that nothing matches, read to assistive technology once the typing pauses. Show the same text on the page. `undefined` reads nothing.
- `variant`: The styling variant for the text field. Default: `'default'`
- `onSet`: Called with how the user sets the filter, in place of setting it here.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<TextEntityFilter {filter} label={filter.name}/>
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createLiveAnnouncer, TYPING_ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { setFilterRules } from '#lib/utils/filterRules.ts';
  import type { TextEntityFilterProps } from './TextEntityFilter.type';

  let {
    filter,
    label,
    placeholder,
    status,
    variant = 'default',
    onSet = (rules) => setFilterRules(filter, rules),
    ...restProps
  }: TextEntityFilterProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Filtering
  ////////////////////////////////////////////////////////////////////

  // svelte-warning: accepted — `filter` is stable for the component's lifetime, and `value` is seeded from it once and then bound to the input.
  // svelte-ignore state_referenced_locally
  let value: string = $state(filter.include);

  // Update filter values when selection changes
  $effect(() => {
    const text = value;
    untrack(() => onSet({ text }));
  });

  // Wire onChange in an effect so the cleanup handler runs symmetrically (matches the pattern used elsewhere in the filter components).
  $effect(() => {
    filter.onChange(updateText);
    return () => filter.onChange(updateText, false);
  });

  ////////////////////////////////////////////////////////////////////
  // Announcing the status
  ////////////////////////////////////////////////////////////////////

  const announcer = createLiveAnnouncer(TYPING_ANNOUNCEMENT_DELAY_MS);
  let hasChanged = false;

  // Each key press starts the wait again, because a screen reader drops what it is reading when the next key is pressed.
  $effect(() => {
    void value;
    const text = status ?? '';
    if (hasChanged) announcer.announce(text);
    hasChanged = true;
  });

  ////////////////////////////////////////////////////////////////////
  // Functions
  ////////////////////////////////////////////////////////////////////

  function updateText() {
    value = filter.include;
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  let labelClass = $derived.by(() => {
    let lc = 'input flex items-center gap-2';
    switch (variant) {
      case 'discrete':
        lc += ' bg-base-200';
        break;
      default:
        break;
    }
    return lc;
  });
</script>

<div {...concatClass(restProps, '')}>
  <label class={labelClass}>
    <span class="sr-only">{label}</span>
    <!-- bind: keep — two-way DOM input bind:value; value is $state(filter.include) -->
    <input
      bind:value
      type="text"
      class="w-full grow"
      placeholder={placeholder ?? t('entityFilters.text.placeholder')} />
    {#if value === ''}
      <Icon name="search" />
    {:else}
      <button onclick={() => (value = '')} aria-label={t('common.clear')} title={t('common.clear')}>
        <Icon name="close" />
      </button>
    {/if}
  </label>
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="text-filter-status">
    {announcer.message}
  </div>
</div>
