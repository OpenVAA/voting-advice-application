<!--@component

# Form actions

The save bar of an Admin form or section: what is wrong or was done at its start, Cancel and Save at its end.

Make it the last child of the form or section it acts for. With `sticky` it spans the page, its content in the page's column, and stays in view at the bottom of the viewport exactly while that container is on screen. No ancestor up to the scrolling viewport may set `overflow` to anything other than `visible` or `clip`, or the bar sticks to that ancestor instead.

- Leaving the page while `dirty` is asked about, and the bar is shown only when it has something to say: there is something to save, a save is running, or an outcome, errors or messages are there. With `keepShown` it is always shown.
- `errors` are one line, which takes focus once per `errorsKey`: the error itself, or how many there are and a button that lists them, each a link to its field.
- Once a save went well and nothing has changed since, the bar only says so, with a button that closes it until something changes. Not with `keepShown`.
- `messages` are above the row. Their height is capped and they scroll inside, so the bar never covers most of a phone screen.
- The status is a live region by default, mounted before the first status. A caller that remounts the form, for example with `{#key}`, passes `statusLive={false}` and announces the status from an always-mounted live region outside the key.
- Save is not disabled because nothing has changed. A caller that disables it for another reason gives the reason: Save then stays focusable, is described by it and a press neither submits nor calls `onSubmit`.

### Properties

- `submitLabel`: the text of Save.
- `submitType`: `'submit'` or `'button'`. Default: `'submit'`
- `form`: the id of the form Save submits.
- `submitId`: the id of Save, and of Close while that stands in its place.
- `submitDescribedBy`: the id of an element describing Save in every state; the reason Save is disabled is named before it.
- `dirty`: whether there is something to save. Default: `false`
- `keepShown`: whether the bar stays in view with nothing to save. Default: `false`
- `guardsLeave`: whether leaving the page with something to save is asked about by the Admin App's guard (`UnsavedWorkGuard`). Set it to `false` where the page asks itself. Default: `true`
- `pending`: whether the save is running. Default: `false`
- `submitDisabled`: whether Save is disabled. Default: `false`
- `submitDisabledReason`: the sentence saying why Save is disabled, its tooltip while it is.
- `submitDisabledReasonId`: the id of a reason the caller renders itself. Pass this or `submitDisabledReason`, not both.
- `cancelLabel`: the text of Cancel. Default: `t('common.cancel')`
- `cancelHref`: where Cancel leads; Cancel is then a link.
- `errors`, `errorsKey`: the errors of the fields, as `ErrorSummary` takes them, and what is new for each refused save.
- `status`: the outcome of the latest save, a `FormStatus`: its `message` and its `tone` (default `'success'`).
- `statusLive`: whether the status is a live region. Default: `true`
- `sticky`: whether the bar sticks to the bottom while its container is on screen. Default: `true`
- `submitTestId`, `cancelTestId`, `statusTestId`, `errorsTestId`: the test ids of Save, Cancel, the status and the errors.
- Any valid attributes of a `<div>` element, set on the outer element.

### Callbacks

- `onSubmit`: called by an enabled Save.
- `onDisabledPress`: called by a press of a disabled Save with a reason.
- `onCancel`: called by Cancel when it has no `cancelHref`.

### Snippet Props

- `messages`: further messages above the row, such as a conflict with its choices.
- `note`: what else to know before saving, such as where the changes go, below the state.

### Usage

```tsx
<form id="editor" method="POST" use:commandForm={{ run, submit }}>
  …
  <FormActions
    submitLabel={t('adminApp.questions.editor.save')}
    {dirty}
    {errors}
    errorsKey={form}
    cancelHref={$getRoute('AdminAppQuestions')}
    status={outcome ? { message: outcome } : undefined}
    pending={saving} />
</form>
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { registerUnsavedWork } from '#lib/admin/unsaved/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { ErrorSummary } from '../errorSummary';
  import type { StatusBannerTone } from '../statusBanner';
  import type { FormActionsProps, FormStatus } from './FormActions.type';

  let {
    submitLabel,
    submitType = 'submit',
    form,
    onSubmit,
    submitId,
    submitDescribedBy,
    dirty = false,
    keepShown = false,
    guardsLeave = true,
    pending = false,
    submitDisabled = false,
    submitDisabledReason,
    submitDisabledReasonId,
    onDisabledPress,
    cancelLabel,
    cancelHref,
    onCancel,
    errors = [],
    errorsKey,
    status,
    statusLive = true,
    messages,
    note,
    sticky = true,
    submitTestId,
    cancelTestId,
    statusTestId,
    errorsTestId,
    ...restProps
  }: FormActionsProps = $props();

  const { t } = getAppContext();

  let element = $state<HTMLElement | undefined>();

  onMount(() =>
    registerUnsavedWork({
      isDirty: () => guardsLeave && dirty && !pending,
      keep: () => element?.querySelector<HTMLElement>('[data-form-save]')?.focus()
    })
  );

  /** Whether the user closed the bar after a save that went well. It opens again with the next change or save. */
  let closed = $state(false);
  $effect(() => {
    if (dirty || pending) closed = false;
  });

  /** Whether the latest save went well and nothing has changed since: the bar then only says so and can be closed. */
  const finished = $derived(
    !keepShown && !dirty && !pending && errors.length === 0 && !messages && !!status && isGood(status)
  );

  // Save and Close stand in the same place, so focus on the one that goes is given to the one that comes.
  let heldFocus = false;
  $effect.pre(() => {
    void finished;
    heldFocus = !!element?.contains(document.activeElement);
  });
  $effect(() => {
    void finished;
    if (heldFocus && !element?.contains(document.activeElement))
      element?.querySelector<HTMLElement>('[data-form-save]')?.focus();
  });

  const shown = $derived(
    keepShown || dirty === true || pending || errors.length > 0 || !!messages || (!!status && !closed)
  );

  /** What the bar says while there are no errors: the save in progress, a failed save, what is unsaved, or a save that went well. */
  const outcome = $derived.by((): { text: string; tone?: StatusBannerTone } => {
    if (pending) return { text: t('adminApp.components.formActions.saving') };
    if (status && !(dirty && isGood(status))) return { text: status.message, tone: status.tone ?? 'success' };
    return { text: dirty ? t('adminApp.components.formActions.unsaved') : '' };
  });

  function isGood({ tone = 'success' }: FormStatus): boolean {
    return tone === 'success';
  }

  const TONE_CLASS: Record<StatusBannerTone, string> = {
    success: 'text-success',
    error: 'text-error',
    warning: 'text-warning',
    info: 'text-info'
  };
</script>

<div
  bind:this={element}
  {...concatClass(
    restProps,
    `flex flex-col ${shown ? '' : 'invisible'} ${
      sticky
        ? 'page-wide sticky bottom-0 z-10 -ml-safelgl -mr-safelgr pl-safelgl pr-safelgr border-t border-base-300 bg-base-100'
        : ''
    }`
  )}
  role="group"
  aria-label={t('adminApp.components.formActions.label')}>
  {#if messages}
    <div class="gap-sm pt-sm mx-auto flex max-h-[40vh] w-full max-w-xl flex-col overflow-y-auto empty:hidden">
      {@render messages()}
    </div>
  {/if}
  <div class="gap-x-md mx-auto flex min-h-60 w-full max-w-xl flex-wrap items-center py-6">
    <div class="min-w-0">
      {#key errorsKey}
        <ErrorSummary {errors} folded data-testid={errorsTestId} />
      {/key}
      <div
        class="flex items-center gap-6 {outcome.tone ? TONE_CLASS[outcome.tone] : ''}"
        role={statusLive ? 'status' : undefined}
        data-testid={statusTestId}>
        {#if errors.length === 0 && outcome.text}
          {#if outcome.tone}<Icon name={outcome.tone === 'success' ? 'check' : 'warning'} size="sm" />{/if}
          {outcome.text}
        {/if}
      </div>
      {#if note && !finished}
        <div class="text-secondary text-sm" data-testid="form-actions-note">{@render note()}</div>
      {/if}
    </div>
    <div class="ms-auto flex max-w-full flex-wrap items-center justify-end gap-6">
      {#if finished}
        <Button
          type="button"
          variant="icon"
          icon="close"
          text={t('common.close')}
          id={submitId}
          data-form-save
          onclick={() => (closed = true)}
          data-testid="form-actions-close" />
      {:else}
        {#if cancelHref || onCancel}
          <Button
            href={cancelHref}
            type={cancelHref ? undefined : 'button'}
            text={cancelLabel ?? t('common.cancel')}
            class="py-xs"
            disabled={pending}
            onclick={cancelHref ? undefined : onCancel}
            data-testid={cancelTestId} />
        {/if}
        <Button
          variant="main"
          text={submitLabel}
          class="py-xs w-auto max-w-full"
          type={submitType}
          {form}
          id={submitId}
          aria-describedby={submitDescribedBy}
          loading={pending}
          disabled={submitDisabled}
          {...submitDisabledReasonId
            ? { disabledReasonId: submitDisabledReasonId }
            : { disabledReason: submitDisabledReason }}
          tooltipAlign="end"
          {onDisabledPress}
          onclick={submitType === 'button' ? onSubmit : undefined}
          data-form-save
          data-testid={submitTestId} />
      {/if}
    </div>
  </div>
</div>
