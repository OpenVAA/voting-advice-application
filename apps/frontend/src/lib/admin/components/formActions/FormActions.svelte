<!--@component

# Form actions

The save actions of an Admin form or section: one row with an optional secondary Cancel left of the primary Save, the messages about the save above it, and the reason Save is disabled.

Use it wherever a section's save actions may be off-screen. Make it the last child of the form or section it acts for: with `sticky`, the row then stays in view at the bottom of the viewport exactly while that container is on screen. No ancestor up to the scrolling viewport may set `overflow` to anything other than `visible`, or the row sticks to that ancestor instead.

- The message area holds `messages` and then the status banner. Its height is capped and it scrolls inside, so the row never covers most of a phone screen.
- The status banner is a live region by default, mounted before the first status. A caller that remounts the form, for example with `{#key}`, passes `statusLive={false}` and announces the status from an always-mounted live region outside the key; the banner is then a visible, dismissible copy.
- Dismissing the status returns focus to Save.
- A disabled Save with a reason stays focusable, is described by the reason and a press neither submits nor calls `onSubmit`.

### Properties

- `submitLabel`: the text of Save.
- `submitType`: `'submit'` or `'button'`. Default: `'submit'`
- `form`: the id of the form Save submits.
- `submitId`: the id of Save.
- `pending`: whether the save is running. Default: `false`
- `submitDisabled`: whether Save is disabled. Default: `false`
- `submitDisabledReason`: the sentence shown while Save is disabled.
- `submitDisabledReasonId`: the id of a reason the caller renders itself, replacing `submitDisabledReason`.
- `cancelLabel`: the text of Cancel. Default: `t('common.cancel')`
- `cancelHref`: where Cancel leads; Cancel is then a link.
- `status`: the outcome of the latest save.
- `statusTone`: the tone of the status. Default: `'success'`
- `statusKey`: what a dismissal of the status hides, new per save. Default: `status`
- `statusLive`: whether the status banner is a live region. Default: `true`
- `sticky`: whether the row sticks to the bottom while its container is on screen. Default: `true`
- `submitTestId`, `cancelTestId`, `statusTestId`: the test ids of Save, Cancel and the status banner.
- Any valid attributes of a `<div>` element, set on the outer element.

### Callbacks

- `onSubmit`: called by an enabled Save.
- `onDisabledPress`: called by a press of a disabled Save with a reason.
- `onCancel`: called by Cancel when it has no `cancelHref`.

### Snippet Props

- `messages`: further messages above the status, such as an error summary.

### Usage

```tsx
<form id="editor" method="POST" use:enhance>
  …
  <FormActions
    submitLabel={t('adminApp.questions.editor.save')}
    submitDisabled={!dirty}
    submitDisabledReason={t('adminApp.kit.formActions.unchanged')}
    cancelHref={$getRoute('AdminAppQuestions')}
    status={outcome}
    statusKey={form}
    pending={saving} />
</form>
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { StatusBanner } from '../statusBanner';
  import type { FormActionsProps } from './FormActions.type';

  let {
    submitLabel,
    submitType = 'submit',
    form,
    onSubmit,
    submitId,
    pending = false,
    submitDisabled = false,
    submitDisabledReason,
    submitDisabledReasonId,
    onDisabledPress,
    cancelLabel,
    cancelHref,
    onCancel,
    status,
    statusTone = 'success',
    statusKey,
    statusLive = true,
    messages,
    sticky = true,
    submitTestId,
    cancelTestId,
    statusTestId,
    ...restProps
  }: FormActionsProps = $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const ownReasonId = `${uid}-reason`;

  const saveId = $derived(submitId ?? `${uid}-save`);

  const showOwnReason = $derived(submitDisabled && !!submitDisabledReason && !submitDisabledReasonId);
  const reasonId = $derived(submitDisabledReasonId ?? (showOwnReason ? ownReasonId : undefined));
</script>

<div
  {...concatClass(
    restProps,
    `gap-sm flex flex-col ${sticky ? 'bg-base-100 border-base-300 py-md sticky bottom-0 z-10 border-t' : ''}`
  )}
  role="group"
  aria-label={t('adminApp.kit.formActions.label')}>
  <div class="gap-sm flex max-h-[40vh] flex-col overflow-y-auto">
    {@render messages?.()}
    <StatusBanner
      mode={statusLive ? 'live' : 'static'}
      dismissible={statusLive ? undefined : true}
      tone={statusTone}
      message={status ?? ''}
      dismissKey={statusKey}
      focusAfterDismiss={() => document.getElementById(saveId)}
      data-testid={statusTestId} />
  </div>
  {#if showOwnReason}
    <p id={ownReasonId} class="small-info">{submitDisabledReason}</p>
  {/if}
  <div class="gap-sm flex flex-wrap items-center">
    {#if cancelHref}
      <Button
        href={cancelHref}
        text={cancelLabel ?? t('common.cancel')}
        class="w-auto"
        disabled={pending}
        data-testid={cancelTestId} />
    {:else if onCancel}
      <Button
        type="button"
        text={cancelLabel ?? t('common.cancel')}
        class="w-auto"
        disabled={pending}
        onclick={onCancel}
        data-testid={cancelTestId} />
    {/if}
    <Button
      variant="main"
      text={submitLabel}
      class="w-auto"
      type={submitType}
      {form}
      id={saveId}
      loading={pending}
      disabled={submitDisabled}
      disabledReasonId={submitDisabled ? reasonId : undefined}
      {onDisabledPress}
      onclick={submitType === 'button' ? onSubmit : undefined}
      data-testid={submitTestId} />
  </div>
</div>
