<!--
@component The status line of a field whose text is saved as it is typed: whether the text is being saved, is saved, or could not be saved yet.

The line is always rendered, empty while nothing has been staged, so that what is put into it is announced.

### Properties

- `status`: Where the autosave of the field stands: `'idle'`, `'saving'`, `'saved'` or `'failed'`.
- Any valid attributes of a `<p>` element.

### Accessibility

- The line has `role="status"`, a polite live region.

### Usage

```tsx
<AutosaveStatus status={autosave.status(question.id)} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { AutosaveStatusProps } from './AutosaveStatus.type';

  let { status, ...restProps }: AutosaveStatusProps = $props();

  const { t } = getComponentContext();
</script>

<p
  role="status"
  data-testid="contestant-autosave-status"
  data-status={status}
  {...concatClass(restProps, `small-label mx-md ${status === 'failed' ? 'text-warning' : 'text-secondary'}`)}>
  {#if status === 'saving'}
    {t('contestantApp.common.autosave.saving')}
  {:else if status === 'saved'}
    {t('contestantApp.common.autosave.saved')}
  {:else if status === 'failed'}
    {t('contestantApp.common.autosave.failed')}
  {/if}
</p>
