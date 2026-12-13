<!--
@component Used to display a message when an action succeeds.

### Properties

- `inline`: Whether to show an inline version of the message. By default the message tries to center itself in the available area and displays a large emoji. The inline version shows a small emoji before the message, hidden from assistive technology, so that the message is what is spoken. Default: `false`
- `message`: The message to display. Default: `t('common.success')`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<SuccessMessage />
<SuccessMessage inline message="Password saved!" />
```
-->

<script lang="ts">
  import { StatusMessage } from '#lib/components/statusMessage/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { SuccessMessageProps } from './SuccessMessage.type';

  let { inline = false, message, ...restProps }: SuccessMessageProps = $props();

  const { t } = getComponentContext();
</script>

<StatusMessage kind="success" {...restProps} {inline} message={message || t('common.success')} />
