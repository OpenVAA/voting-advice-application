<!--
@component The buttons at the end of a list's row: Move up, Move down and Remove, as in the ranking.
-->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { tightButtonClass } from '../shared';

  type Props = {
    index: number;
    count: number;
    /** The buttons' names. A button without one is not shown. */
    names: { up?: string; down?: string; remove?: string };
    removeDisabled?: boolean;
    testId: string;
    class?: string;
    onMove?: (direction: 'up' | 'down') => void;
    onRemove?: () => void;
  };
  let { index, count, names, removeDisabled = false, testId, class: className, onMove, onRemove }: Props = $props();
  const common = (part: string) => ({ 'data-row-part': part, 'data-row-index': index, 'data-testid': `${testId}-${part}` });
</script>

<div class={cn('ms-auto flex shrink-0 items-center', className)}>
  {#if names.up}
    <Button type="button" variant="icon" icon="moveUp" class={tightButtonClass} text={names.up} disabled={index === 0} {...common('move-up')} onclick={() => onMove?.('up')} />
  {/if}
  {#if names.down}
    <Button type="button" variant="icon" icon="moveDown" class={tightButtonClass} text={names.down} disabled={index === count - 1} {...common('move-down')} onclick={() => onMove?.('down')} />
  {/if}
  {#if names.remove}
    <Button type="button" variant="icon" icon="close" class={tightButtonClass} text={names.remove} disabled={removeDisabled} {...common('remove')} onclick={() => onRemove?.()} />
  {/if}
</div>
