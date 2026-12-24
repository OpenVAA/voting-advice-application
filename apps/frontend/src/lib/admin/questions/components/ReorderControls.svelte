<!--@component

# Reorder controls

The reorder controls of one category or question in the Admin App's question list: a drag handle, then Move up and Move down. The item is addressed by its position, so the rows holding these controls are rendered by position, not keyed, and a focused button keeps focus across a move.

- The handle is hidden from assistive technology: every drag has the button equivalent beside it.
- Move up is disabled at the first position and Move down at the last; `disabled` disables both.
- Each button is named after the action and the item, and carries `data-move`, `data-index` and `data-zone`, by which the host finds the button to focus after a move.

### Properties

- `name`: the item's display name.
- `kind`: `category` or `question`, which chooses the buttons' names.
- `index`: the item's 0-based position in its zone.
- `count`: how many items the zone holds.
- `zone`: the zone the item moves in, rendered as `data-zone`.
- `disabled`: whether both buttons are disabled. @default false
- `onmove`: called with `up` or `down`.
- `handle`: the drag attachment for the handle.
- Any valid attributes of a `<div>` element.

The handle carries the Admin App question list's drag-handle test id.

### Usage

```tsx
<ReorderControls name={label} kind="question" {index} count={ids.length} zone={category.id} handle={sortable.handle(id)} onmove={(direction) => moveBy(id, direction)} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { ReorderControlsProps } from './ReorderControls.type';

  let {
    name,
    kind,
    index,
    count,
    zone,
    disabled = false,
    onmove,
    handle,
    ...restProps
  }: ReorderControlsProps = $props();

  const { t } = getAppContext();

  const upText = $derived(
    kind === 'category'
      ? t('adminApp.questions.reorder.moveCategoryUp', { category: name })
      : t('adminApp.questions.reorder.moveQuestionUp', { question: name })
  );
  const downText = $derived(
    kind === 'category'
      ? t('adminApp.questions.reorder.moveCategoryDown', { category: name })
      : t('adminApp.questions.reorder.moveQuestionDown', { question: name })
  );
</script>

<div {...concatClass(restProps, 'flex items-center')}>
  <span
    class="text-secondary flex cursor-grab touch-none select-none"
    aria-hidden="true"
    data-testid="admin-questions-drag-handle"
    {@attach handle}><Icon name="dragHandle" /></span>
  <Button
    type="button"
    variant="icon"
    icon="moveUp"
    text={upText}
    disabled={disabled || index === 0}
    data-move="up"
    data-index={index}
    data-zone={zone}
    onclick={() => onmove('up')} />
  <Button
    type="button"
    variant="icon"
    icon="moveDown"
    text={downText}
    disabled={disabled || index >= count - 1}
    data-move="down"
    data-index={index}
    data-zone={zone}
    onclick={() => onmove('down')} />
</div>
