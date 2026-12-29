<!--
@component The status line of a field whose text is saved as it is typed: whether the text is being saved, is saved, could not be saved yet, was not saved because the data changed elsewhere meanwhile, or was not saved because the answer is outside a limit of its question. When it could not be saved yet or the data changed elsewhere, a button that saves the text again follows the line; an answer outside a limit has to be corrected first, and the line names its question.

The line is always rendered, empty while nothing has been staged, so that what is put into it is announced. A saved text is marked with a check icon.

"Saving…" stays for at least `MIN_SAVING_MS` (500 ms), so that a quick save, and each of several in a row, is seen: a state that arrives sooner is shown once that time is up, and a save that starts while the line still says "Saving…" starts the time again.

### Properties

- `status`: Where the autosave of the field stands: `'idle'`, `'saving'`, `'saved'`, `'failed'`, `'changed'` or `'answerOutsideLimit'`.
- `questionName`: The name of the question the field answers, which the line gives while `status` is `'answerOutsideLimit'`.
- `onSaveAgain`: Store the field's text again. The button that calls it is shown while `status` is `'failed'` or `'changed'`.
- `floating`: Whether the line takes no room while it says that the text is being saved or is saved: it is aligned to the end and hangs below the place it is rendered in, over the space that follows, so that nothing around it moves when it appears, changes or disappears. A sentence that the text was not saved takes its room. Use it only where the space below holds no content. Default: `false`
- Any valid attributes of a `<p>` element.

### Accessibility

- The line has `role="status"`, a polite live region. The save-again button is outside it, so that the region's text is all that is announced. The check icon is hidden from assistive technology.

### Usage

```tsx
<AutosaveStatus
  status={autosave.status(question.id)}
  questionName={question.name}
  onSaveAgain={() => autosave.saveAgain(question.id)} />
<AutosaveStatus status={autosave.status(question.id)} questionName={question.name} floating />
```
-->

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { MIN_SAVING_MS } from './minSavingTime';
  import type { AutosaveState } from '#lib/contestant/utils/answerAutosave.svelte.ts';
  import type { AutosaveStatusProps } from './AutosaveStatus.type';

  let { status, questionName, onSaveAgain, floating = false, ...restProps }: AutosaveStatusProps = $props();

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // The state shown, which holds "Saving…" for its least time
  ////////////////////////////////////////////////////////////////////

  /** The state the line shows, starting at the one it is given. */
  // svelte-warning: accepted — the first state is read once at init; every later one reaches `show` through the effect below.
  // svelte-ignore state_referenced_locally
  let shown = $state<AutosaveState>(status);
  /** When the line started to say "Saving…", while it does. */
  // svelte-warning: accepted — read once at init with the first state, as above.
  // svelte-ignore state_referenced_locally
  let savingSince: number | undefined = status === 'saving' ? Date.now() : undefined;
  /** The pending change from "Saving…" to the state that arrived before its least time was up. */
  let pending: ReturnType<typeof setTimeout> | undefined;

  function show(next: AutosaveState): void {
    clearTimeout(pending);
    pending = undefined;
    if (next === 'saving') {
      savingSince = Date.now();
      shown = 'saving';
      return;
    }
    const remaining = savingSince === undefined ? 0 : savingSince + MIN_SAVING_MS - Date.now();
    if (remaining > 0) {
      pending = setTimeout(() => {
        pending = undefined;
        savingSince = undefined;
        shown = next;
      }, remaining);
      return;
    }
    savingSince = undefined;
    shown = next;
  }

  $effect.pre(() => {
    const next = status;
    untrack(() => show(next));
  });

  onDestroy(() => clearTimeout(pending));

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  const notSaved = $derived(shown === 'failed' || shown === 'changed' || shown === 'answerOutsideLimit');

  const classes = $derived(
    cn(
      'mx-md',
      notSaved ? 'text-sm text-warning' : 'small-label',
      floating && !notSaved && 'h-0 self-stretch flex justify-end items-start gap-xs overflow-visible whitespace-nowrap'
    )
  );
</script>

<p role="status" data-testid="contestant-autosave-status" data-status={shown} {...concatClass(restProps, classes)}>
  {#if shown === 'saving'}
    {t('contestantApp.common.autosave.saving')}
  {:else if shown === 'saved'}
    <Icon name="check" size="sm" color="success" class="me-xs inline-block align-text-bottom" />{t(
      'contestantApp.common.autosave.saved'
    )}
  {:else if shown === 'failed'}
    {t('contestantApp.common.autosave.failed')}
  {:else if shown === 'changed'}
    {t('contestantApp.common.autosave.changed')}
  {:else if shown === 'answerOutsideLimit'}
    {t('contestantApp.common.answerOutsideLimit', { question: questionName })}
  {/if}
</p>
{#if (shown === 'changed' || shown === 'failed') && onSaveAgain}
  <Button
    text={t('contestantApp.common.autosave.saveAgain')}
    onclick={onSaveAgain}
    variant="secondary"
    class="mx-md self-start"
    data-testid="contestant-autosave-save-again" />
{/if}
