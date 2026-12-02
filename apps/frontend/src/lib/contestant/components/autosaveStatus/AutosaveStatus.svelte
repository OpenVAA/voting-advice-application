<!--
@component The status line of a field whose text is saved as it is typed: whether the text is being saved, is saved, could not be saved yet, or was not saved because the data changed elsewhere meanwhile. In the last case a button that saves the text again follows the line.

The line is always rendered, empty while nothing has been staged, so that what is put into it is announced.

### Properties

- `status`: Where the autosave of the field stands: `'idle'`, `'saving'`, `'saved'`, `'failed'` or `'changed'`.
- `onSaveAgain`: Store the field's text again. The button that calls it is shown while `status` is `'changed'`.
- Any valid attributes of a `<p>` element.

### Accessibility

- The line has `role="status"`, a polite live region. The save-again button is outside it, so that the region's text is all that is announced.

### Usage

```tsx
<AutosaveStatus status={autosave.status(question.id)} onSaveAgain={() => autosave.saveAgain(question.id)} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { AutosaveStatusProps } from './AutosaveStatus.type';

  let { status, onSaveAgain, ...restProps }: AutosaveStatusProps = $props();

  const { t } = getComponentContext();
</script>

<p
  role="status"
  data-testid="contestant-autosave-status"
  data-status={status}
  {...concatClass(
    restProps,
    `small-label mx-md ${status === 'failed' || status === 'changed' ? 'text-warning' : 'text-secondary'}`
  )}>
  {#if status === 'saving'}
    {t('contestantApp.common.autosave.saving')}
  {:else if status === 'saved'}
    {t('contestantApp.common.autosave.saved')}
  {:else if status === 'failed'}
    {t('contestantApp.common.autosave.failed')}
  {:else if status === 'changed'}
    {t('contestantApp.common.autosave.changed')}
  {/if}
</p>
{#if status === 'changed' && onSaveAgain}
  <Button
    text={t('contestantApp.common.autosave.saveAgain')}
    onclick={onSaveAgain}
    variant="secondary"
    class="mx-md self-start"
    data-testid="contestant-autosave-save-again" />
{/if}
