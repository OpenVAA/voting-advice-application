<!--@component

# Picker

A labelled field for choosing one or several of many options by typing part of their text: elections, constituencies, organizations or candidates. For a handful of options use a `FormField` of type `select` or a `CheckboxGroup`.

- The search ignores case and diacritics, reads the options' labels and descriptions, and needs every typed word to be found.
- The list renders 100 matches and more as it is scrolled, by pointer or by keyboard, so it takes thousands of options.
- A single picker shows the chosen option's label in the text box. A multiple picker lists the chosen options below it, each with a button that removes it; past 10 it gives the number of the rest.
- Each chosen value is posted under `name` by a hidden input. A change dispatches a bubbling `change` event from the picker, so that a form can tell it has been edited.
- The list opens above a modal dialog that holds the picker, and Escape closes the list alone.

### Properties

- `label`: the visible label.
- `options`: `{ value, label, description?, disabled? }` per option.
- `type`: `single` or `multiple`. Default: `single`
- `value`: the chosen value, or values for `multiple`, bindable.
- `onChange`: called with the new value or values.
- `name`: the name the chosen values are posted under.
- `placeholder`, `hint`, `error`: the empty text box's text, and the sentences below the control.
- `required`, `disabled`: whether something must be chosen, and whether the picker cannot be used. Default: `false`
- `id`, `inputTestId`: the id and the `data-testid` of the text box.
- `aria-describedby`: more ids describing the text box, such as a note the caller shows after it; added after the hint's and the error's.
- Any valid attributes of a `<div>` element, given to the wrapper.

### Keyboard

- Typing or the down arrow opens the list; the arrows and Page Up and Page Down move in it; Enter chooses; Escape and Tab close it. A multiple picker keeps the search after a choice, selected, so that typing starts the next one.

### Usage

```tsx
<Picker
  type="multiple"
  label={t('adminApp.elections.constituencies')}
  options={constituencies.map(({ id, name }) => ({ value: id, label: name }))}
  name="constituencyIds"
  bind:value={constituencyIds} />
```
-->

<script lang="ts">
  import { Combobox, mergeProps } from 'bits-ui';
  import { tick } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { END_PADDING_CLASS, fieldClass, labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { createOptionSearch } from './searchOptions';
  import { FieldMessages, RequiredMark } from '../formField';
  import { closeOnEscape, POPUP_CLASS, POPUP_CONTENT_PROPS, POPUP_ITEM_CLASS, popupTarget } from '../popup';
  import type { PickerOption, PickerProps } from './Picker.type';

  /** How many matches the list renders at first and adds each time it is scrolled near its end. */
  const WINDOW = 100;
  /** How many chosen options a multiple picker lists. */
  const MAX_CHIPS = 10;

  const { t } = getAppContext();
  const uid = $props.id();

  let {
    label,
    options,
    type = 'single',
    value = $bindable(),
    onChange,
    name,
    placeholder,
    hint,
    error,
    required = false,
    disabled = false,
    id = uid,
    inputTestId,
    'aria-describedby': describedByProp = undefined,
    ...restProps
  }: PickerProps = $props();

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);
  const chosenId = $derived(`${id}-chosen`);

  let open = $state(false);
  /** The text being searched for. Undefined until the user types, when a single picker shows its choice. */
  let query = $state<string | undefined>();
  let limit = $state(WINDOW);
  let container = $state<HTMLElement>();
  let input = $state<HTMLInputElement>();

  const values = $derived(Array.isArray(value) ? value : value ? [value] : []);
  const byValue = $derived(new Map(options.map((option) => [option.value, option])));
  const search = $derived(createOptionSearch(options));
  const matches = $derived(open ? search(query ?? '') : []);
  const text = $derived(query ?? (type === 'single' && values.length ? labelOf(values[0]) : ''));
  const clearable = $derived(!disabled && values.length > 0 && !(type === 'single' && required));
  const isMissing = $derived(required && values.length === 0);

  closeOnEscape(
    () => open,
    () => handleOpenChange(false)
  );

  function labelOf(chosen: string): string {
    return byValue.get(chosen)?.label ?? chosen;
  }

  function handleOpenChange(next: boolean): void {
    open = next;
    limit = WINDOW;
    if (!next) query = undefined;
  }

  function commit(next: Array<string>): void {
    if (type === 'multiple') {
      value = next;
      (onChange as ((value: Array<string>) => void) | undefined)?.(next);
      // The search stays, so that more of its matches can be chosen, and typing replaces it.
      if (open) input?.select();
    } else {
      value = next[0] ?? '';
      (onChange as ((value: string) => void) | undefined)?.(value);
    }
    // The hidden inputs must hold the new values before the form reads them.
    tick().then(() => container?.dispatchEvent(new Event('change', { bubbles: true })));
  }

  function remove(chosen: string): void {
    commit(values.filter((other) => other !== chosen));
    input?.focus();
  }

  function clear(): void {
    query = undefined;
    commit([]);
    input?.focus();
  }

  function handleInput(event: Event & { currentTarget: HTMLInputElement }): void {
    query = event.currentTarget.value;
    limit = WINDOW;
    open = true;
  }

  function handleScroll(event: Event & { currentTarget: HTMLElement }): void {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    if (limit < matches.length && scrollTop + 2 * clientHeight >= scrollHeight) limit += WINDOW;
  }

  /** The library's events of the text box and this component's own, merged by the library. */
  const inputHandlers = {
    oninput: handleInput,
    onclick: () => handleOpenChange(true),
    onfocus: () => type === 'single' && input?.select()
  };

  const rootProps = $derived({
    open,
    onOpenChange: handleOpenChange,
    disabled,
    allowDeselect: false
  });
</script>

{#snippet option(item: PickerOption, index: number)}
  <Combobox.Item
    value={item.value}
    label={item.label}
    disabled={item.disabled}
    aria-setsize={matches.length}
    aria-posinset={index + 1}
    class={cn(POPUP_ITEM_CLASS, 'data-disabled:text-secondary data-disabled:cursor-not-allowed')}>
    {#snippet children({ selected })}
      <span class="w-24 shrink-0" aria-hidden="true">
        {#if selected}<Icon name="check" size="sm" />{/if}
      </span>
      <span class="flex min-w-0 flex-col">
        <span class="break-words">{item.label}</span>
        {#if item.description}<span class="small-info">{item.description}</span>{/if}
      </span>
    {/snippet}
  </Combobox.Item>
{/snippet}

{#snippet control()}
  <div class="relative">
    <Combobox.Input
      {id}
      bind:ref={() => input ?? null, (node) => (input = (node as HTMLInputElement) ?? undefined)}
      {...inputHandlers}>
      {#snippet child({ props })}
        <input
          {...props}
          type="text"
          autocomplete="off"
          class={cn(fieldClass, END_PADDING_CLASS[clearable ? 2 : 1])}
          value={text}
          placeholder={placeholder ?? t('adminApp.components.picker.placeholder')}
          required={required && type === 'single'}
          aria-required={required ? 'true' : undefined}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={idRefs(
            type === 'multiple' && values.length ? chosenId : undefined,
            hint ? hintId : undefined,
            error ? errorId : undefined,
            describedByProp
          )}
          data-testid={inputTestId} />
      {/snippet}
    </Combobox.Input>
    <div class="absolute inset-y-0 end-0 flex">
      {#if clearable}
        <button
          type="button"
          class="btn btn-ghost min-h-touch min-w-touch text-primary h-full p-0"
          aria-label={t('adminApp.components.picker.clear', { field: label })}
          onclick={clear}>
          <Icon name="close" size="sm" />
        </button>
      {/if}
      <Combobox.Trigger
        type="button"
        tabindex={-1}
        class="btn btn-ghost min-h-touch min-w-touch text-primary h-full p-0"
        aria-label={t('adminApp.components.picker.open', { field: label })}>
        <Icon name="expand" />
      </Combobox.Trigger>
    </div>
  </div>
  <Combobox.Portal to={popupTarget(container)}>
    <Combobox.Content
      class="{POPUP_CLASS} p-xs max-h-[min(20rem,var(--bits-combobox-content-available-height))] w-[var(--bits-combobox-anchor-width)] min-w-[12rem] overflow-y-auto"
      {...POPUP_CONTENT_PROPS}
      aria-label={label}>
      {#snippet child({ props, wrapperProps })}
        <div {...wrapperProps}>
          <!-- The listbox itself scrolls: a scrolling element inside it would have to take focus, which stays in the text box. -->
          <Combobox.Viewport>
            {#snippet child({ props: viewportProps })}
              <div {...mergeProps(viewportProps, props)} onscroll={handleScroll}>
                {#each matches.slice(0, limit) as item, index (item.value)}
                  {@render option(item, index)}
                {/each}
                {#if !matches.length}
                  <p class="p-sm" role="presentation">{t('adminApp.components.picker.noMatches')}</p>
                {/if}
              </div>
            {/snippet}
          </Combobox.Viewport>
        </div>
      {/snippet}
    </Combobox.Content>
  </Combobox.Portal>
{/snippet}

<div {...concatClass(restProps, 'flex flex-col')} bind:this={container}>
  <label for={id} class={cn(labelClass, isMissing && 'text-warning')}>
    {label}
    {#if isMissing}<RequiredMark />{/if}
  </label>
  {#if type === 'multiple'}
    <Combobox.Root type="multiple" {...rootProps} bind:value={() => values, commit}>{@render control()}</Combobox.Root>
  {:else}
    <Combobox.Root type="single" {...rootProps} bind:value={() => values[0] ?? '', (next) => commit(next ? [next] : [])}
      >{@render control()}</Combobox.Root>
  {/if}
  <span class="sr-only" role="status">
    {open ? t('adminApp.components.picker.matchCount', { count: matches.length }) : ''}
  </span>
  {#if name && !disabled}
    {#each values as chosen (chosen)}
      <input type="hidden" {name} value={chosen} />
    {/each}
  {/if}
  {#if type === 'multiple' && values.length}
    <ul
      id={chosenId}
      class="gap-xs mx-0 mt-6 mb-0 flex list-none flex-wrap p-0"
      aria-label={t('adminApp.components.picker.chosen', { field: label })}>
      {#each values.slice(0, MAX_CHIPS) as chosen (chosen)}
        <li class="bg-base-300 ps-sm flex max-w-full items-center rounded-lg">
          <span class="min-w-0 break-words">{labelOf(chosen)}</span>
          {#if !disabled}
            <button
              type="button"
              class="btn btn-ghost min-h-touch min-w-touch text-primary h-auto p-0"
              aria-label={t('adminApp.components.picker.remove', { label: labelOf(chosen) })}
              onclick={() => remove(chosen)}>
              <Icon name="close" size="sm" />
            </button>
          {/if}
        </li>
      {/each}
      {#if values.length > MAX_CHIPS}
        <li class="px-sm min-h-touch flex items-center">
          {t('adminApp.components.picker.more', { count: values.length - MAX_CHIPS })}
        </li>
      {/if}
    </ul>
  {/if}
  <FieldMessages {id} {hint} {error} />
</div>
