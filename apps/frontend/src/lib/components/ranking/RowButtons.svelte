<!--
@component The buttons at the end of a row of an ordered list, flush with the row's end: Move up, Move down and Remove. Each move button is disabled at its end of the list.

The buttons carry `data-move` or `data-remove` and `data-index`, by which `./rowControls.ts` finds them to move focus.

### Properties
See `RowButtons.type.ts`. Any valid attributes of a `<div>` element are passed to the root element.

### Usage
```tsx
<RowButtons {index} count={rows.length} names={{ up, down, remove }} onMove={(direction) => move(index, direction)} onRemove={() => remove(index)} />
```
-->

<script lang="ts">
  import { Button, TIGHT_BUTTON_CLASS } from '#lib/components/button/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { RowButtonsProps } from './RowButtons.type';

  let {
    index,
    count,
    names,
    disabled = false,
    testIdPrefix,
    onMove,
    onRemove,
    ...restProps
  }: RowButtonsProps = $props();

  function sharedProps(action: string) {
    return {
      type: 'button',
      variant: 'icon',
      class: TIGHT_BUTTON_CLASS,
      'data-index': index,
      'data-testid': testIdPrefix && `${testIdPrefix}-${action}`
    } as const;
  }
</script>

<div {...concatClass(restProps, 'ms-auto flex shrink-0 items-center')}>
  {#if names.up}
    <Button
      {...sharedProps('move-up')}
      icon="moveUp"
      text={names.up}
      disabled={disabled || index === 0}
      data-move="up"
      onclick={() => onMove?.('up')} />
  {/if}
  {#if names.down}
    <Button
      {...sharedProps('move-down')}
      icon="moveDown"
      text={names.down}
      disabled={disabled || index === count - 1}
      data-move="down"
      onclick={() => onMove?.('down')} />
  {/if}
  {#if names.remove}
    <Button
      {...sharedProps('remove')}
      icon="close"
      text={names.remove}
      {disabled}
      data-remove
      onclick={() => onRemove?.()} />
  {/if}
</div>
