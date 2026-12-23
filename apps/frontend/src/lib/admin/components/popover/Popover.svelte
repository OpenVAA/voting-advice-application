<!--@component

# Popover

A button that opens a small panel beside it for controls or help that need not be on the page all the time, such as which columns a list shows. For a question the user must answer use a dialog, and for a list of actions an `ActionsMenu`.

- The panel is a non-modal dialog named by `label`. Focus moves into it when it opens and back to the button when it closes.
- A press outside the panel and Escape close it. It opens above a modal dialog that holds its button, and Escape then closes the panel alone.

### Properties

- `text`: the text of the button.
- `label`: the name of the panel. Default: `text`
- `isOpen`: whether the panel is open, bindable. Default: `false`
- `children`: the panel's content, called with a function that closes it.
- `variant`, `icon`, `iconPos`, `color`, `disabled`, `id`, `class`, `data-testid`: given to the `Button`.

### Usage

```tsx
<Popover text={t('adminApp.common.columns')} icon="settings">
  <CheckboxGroup legend={t('adminApp.common.columns')} {options} bind:selected />
</Popover>
```
-->

<script lang="ts">
  import { Popover } from 'bits-ui';
  import { Button } from '#lib/components/button/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { closeOnEscape, POPUP_CLASS, popupTarget } from '../popup';
  import type { PopoverProps } from './Popover.type';

  let { text, label, id, isOpen = $bindable(false), children, ...restProps }: PopoverProps = $props();

  let trigger = $state<HTMLElement | null>(null);

  function close(): void {
    isOpen = false;
  }

  closeOnEscape(() => isOpen, close);
</script>

<Popover.Root bind:open={isOpen}>
  <Popover.Trigger id={id ?? undefined} bind:ref={trigger}>
    {#snippet child({ props })}
      <Button type="button" {...restProps} {...props} {text} />
    {/snippet}
  </Popover.Trigger>
  <Popover.Portal to={popupTarget(trigger)}>
    <Popover.Content
      class={cn(POPUP_CLASS, 'p-lg overflow-y-auto')}
      style="max-height: var(--bits-popover-content-available-height)"
      sideOffset={4}
      collisionPadding={8}
      preventScroll={false}
      role="dialog"
      aria-label={label ?? text}>
      {@render children(close)}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
