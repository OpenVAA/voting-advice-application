<!--@component

# Option list

A list of things of which one is chosen by pressing it, as in a dialog that asks where to or which one.

### Properties

- `options`: the things, each with its `id`, its `label` and an optional `description` below it in smaller text.
- `disabled`: whether nothing can be chosen for now. Default: `false`
- `onChoose`: called with the `id` of the pressed one.
- `itemTestId`: the test id of every button.
- Any valid attributes of a `<ul>` element.

### Usage

```tsx
<OptionList options={categories.map(({ id, name }) => ({ id, label: name }))} onChoose={(id) => move(id)} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { OptionListProps } from './OptionList.type';

  let { options, disabled = false, onChoose, itemTestId, ...restProps }: OptionListProps = $props();
</script>

<ul {...concatClass(restProps, 'gap-xs m-0 flex list-none flex-col p-0')}>
  {#each options as { id, label, description } (id)}
    <li>
      <button
        type="button"
        class="btn btn-ghost bg-base-200 min-h-touch px-md py-sm h-auto w-full flex-col items-start justify-center gap-2 text-start font-normal"
        {disabled}
        onclick={() => onChoose(id)}
        data-testid={itemTestId}>
        <span class="font-bold">{label}</span>
        {#if description}<span class="text-secondary text-sm">{description}</span>{/if}
      </button>
    </li>
  {/each}
</ul>
