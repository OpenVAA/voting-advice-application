<!--
@component The choice of the order of opinion questions, as a small button that names the one in effect and opens a menu of them.

### Properties

- `order`: The order in effect.
- `orders`: The orders to choose from.
- `align`: Where the menu hangs below its button, as in `Menu`. Default: `'start'`
- Any valid attributes of a `<div>` element
- The CSS variable `--order-outline`: The colour of the focus outline. Default: `var(--color-base-content)`

### Callbacks

- `onOrder`: Called with the order the user chooses.

### Usage

```tsx
<QuestionOrderMenu order={ordering.order} orders={ordering.orders} onOrder={(id) => (picked = id)} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { Menu } from '#lib/components/menu/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { QuestionOrderMenuProps } from './QuestionOrderMenu.type';

  let { order, orders, onOrder, ...restProps }: QuestionOrderMenuProps = $props();

  const { t } = getComponentContext();

  const label = $derived(t('bookmarks.compare.order.label'));
  const current = $derived(t(`bookmarks.compare.order.short.${order}`));
</script>

<Menu
  {...restProps}
  {label}
  items={orders.map((id) => ({ id, text: t(`bookmarks.compare.order.${id}`) }))}
  selected={order}
  onSelect={({ id }) => onOrder?.(id)}>
  {#snippet trigger(attributes)}
    <!-- As tall to the finger as any button -->
    <button
      type="button"
      class="small-label bg-base-300 relative flex h-[1.75rem] cursor-pointer items-center gap-4 rounded-full ps-12 pe-8 whitespace-nowrap outline-offset-2 outline-[color:var(--order-outline,var(--color-base-content))] before:absolute before:inset-x-0 before:-inset-y-8 focus-visible:outline-2"
      aria-label={t('common.labelAndValue', { label, value: current })}
      title={label}
      data-testid="question-order"
      {...attributes}>{current}<Icon name="expand" size="sm" /></button>
  {/snippet}
</Menu>
