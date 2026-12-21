<!--@component

# Election selection component

Display the elections to select from, each with a checkbox.

If there's only one selectable option, it is automatically selected and no interactions are allowed.

An election in `disabledIds` is shown with a disabled checkbox and is never selected. The notes of `optionNotes` are shown below an election's name, outside its label, and its checkbox is described by them.

Each election is a checkbox with the election's name beside it. A name longer than the space beside the checkbox wraps onto further lines instead of widening the selector.

### Properties

- `elections`: The `Election`s to show.
- `selected`: Bindable value for the `Id`s of the selected elections.
- `onChange`: Callback triggered when the selection changes.
- `disabledIds`: The `Id`s of the elections that are shown but cannot be selected.
- `optionNotes`: Notes shown below an election's name, keyed by its `Id`: `unavailable` says why it cannot be selected and each of `warnings` is shown as a warning.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ElectionSelector
  elections={ctx.dataRoot.elections}
  bind:selected
  onChange={(ids) => console.info('Selected', ids)} />
```
-->

<script lang="ts">
  import { Warning } from '#lib/components/warning/index.ts';
  import { concatClass, idRefs } from '#lib/utils/components.ts';
  import type { Id } from '@openvaa/core';
  import type { ElectionSelectorProps } from './ElectionSelector.type';

  let {
    elections,
    selected = $bindable([]),
    onChange,
    disabledIds,
    optionNotes,
    ...restProps
  }: ElectionSelectorProps = $props();

  const groupName = $props.id();

  /** The elections that can be selected. */
  const selectable = $derived(disabledIds?.length ? elections.filter((e) => !disabledIds.includes(e.id)) : elections);
  /** Whether a single election can be selected, which is then selected and locked. */
  const singleSelectable = $derived(selectable.length === 1);

  // If there's only one selectable option, it is automatically selected. This must run reactively because `elections` may arrive asynchronously after the component mounts: an init-time short-circuit reads an empty `elections` array on first paint and never re-fires when the data resolves.
  $effect(() => {
    if (singleSelectable && !selected.length) {
      selected = [selectable[0].id];
      handleChange();
    }
  });

  function isDisabled(id: Id): boolean {
    return !!disabledIds?.includes(id);
  }

  function unavailableNoteId(id: Id): string {
    return `${groupName}-${id}-unavailable`;
  }

  function warningId(id: Id, index: number): string {
    return `${groupName}-${id}-few-${index}`;
  }

  /** The ids of an election's notes, or `undefined` when it has none. */
  function noteIds(id: Id): string | undefined {
    const notes = optionNotes?.[id];
    if (!notes) return undefined;
    return idRefs(
      notes.unavailable ? unavailableNoteId(id) : undefined,
      ...(notes.warnings ?? []).map((_, i) => warningId(id, i))
    );
  }

  function handleChange(): void {
    onChange?.(selected);
  }
</script>

<div data-testid="election-selector" {...concatClass(restProps, 'grid gap-sm')}>
  {#each elections as { id, name }}
    {@const disabled = isDisabled(id)}
    {@const notes = optionNotes?.[id]}
    {#if disabled || notes}
      <div class="gap-xs grid" data-testid="election-selector-option-row">
        {@render option(id, name, disabled)}
        {#if notes?.unavailable}
          <p id={unavailableNoteId(id)} class="small-info pl-32" data-testid="election-selector-option-unavailable">
            {notes.unavailable}
          </p>
        {/if}
        {#each notes?.warnings ?? [] as warning, i}
          <Warning id={warningId(id, i)} class="pl-32 text-sm" data-testid="election-selector-option-few-warning">
            {warning}
          </Warning>
        {/each}
      </div>
    {:else}
      {@render option(id, name, false)}
    {/if}
  {/each}
</div>

{#snippet option(id: Id, name: string, disabled: boolean)}
  <label
    class="label gap-sm {disabled ? 'cursor-default' : 'cursor-pointer'} justify-start !p-0"
    class:pointer-events-none={!disabled && singleSelectable}
    data-testid="election-selector-option-label">
    <!-- bind: keep — two-way DOM checkbox group bind:group={selected}; selected is $bindable([]) -->
    <input
      bind:group={selected}
      type="checkbox"
      class="checkbox"
      name={groupName}
      value={id}
      disabled={disabled || singleSelectable}
      aria-describedby={noteIds(id)}
      data-testid="election-selector-option"
      onchange={handleChange} />
    <span class={disabled ? 'text-secondary' : undefined}>
      {name}
    </span>
  </label>
{/snippet}
