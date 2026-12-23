<!--@component

# Editor form

The form in which one row of a collection is created or edited in the Admin App, posted to the page's `save` action: everything but the fields.

- **Save row:** the form ends in the kit's `FormActions`, which stays at the bottom of the window while the form is on screen: Cancel, the save button and, above them, the messages about the save. The save button is idle, with the reason No changes to save, while the fields equal what the form was mounted with or last saved.
- **Refused saves:** the errors of the fields are listed in an error summary, which takes focus once per refused save; any other refusal is a dismissible alert.
- **Versions:** the form posts the version it was loaded with. After a save over a newer one it says so with Reload, keeps what the admin wrote, and saves again over the newer version.
- **Leaving:** while there are unsaved changes, a navigation away is held by a dialog. Cancel in it keeps everything and focuses the save button. Closing the tab uses the browser's own prompt, and Log out asks first. The form's own Cancel leaves without asking.
- **Questions of the editor's own:** a `check` runs before each save. When it has to ask something first, it opens its dialog and answers `ask`, and the dialog's confirmation calls `submitConfirmed`, which posts `confirmed` with that one save.

### Properties

- `testIdPrefix`: the start of the `data-testid`s: `-form`, `-save`, `-cancel`, `-status`, `-errors`, `-conflict`, `-reload`, `-refused` and `-leave-confirm`.
- `submitLabel`, `cancelHref`: the save button's text, and where Cancel goes.
- `version`, `conflict`, `onReload`: the version a save replaces, whether the last save met a newer one, and what follows its Reload.
- `resubmittable`, `saved`: whether the form is mounted with refused values, and whether after a save.
- `errors`, `refusal`, `refusalAction`, `reply`, `status`, `check`: the outcome of the last save, and the check before the next.
- `element`: the `<form>`, bindable.
- `children`: the fields.
- Any valid attributes of a `<form>` element. An `oninput` or `onchange` runs before the form compares its fields.

### Methods

- `submitConfirmed()`: save, past the editor's own question.
- `focusSave()`: move focus to the save button.
- `leave(href)`: go to another page without asking about unsaved changes, as after the row was deleted.
- `refresh()`: compare the fields again, after a change that no `input` or `change` event told of, such as a removed row.

### Usage

```tsx
<EditorForm
  testIdPrefix="admin-election"
  submitLabel={t('adminApp.elections.save')}
  cancelHref={getRoute.current('AdminAppElections')}
  version={election?.updated_at}
  errors={summaryItems}
  reply={form}>
  <LocalizedField name="name" … />
</EditorForm>
```
-->

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { holdUnsavedNavigation } from '#lib/components/preventNavigation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { refreshAll } from '$app/navigation';
  import { ConfirmDialog } from '../dialog';
  import { ErrorSummary } from '../errorSummary';
  import { FormActions } from '../formActions';
  import { StatusBanner } from '../statusBanner';
  import type { HeldLeave } from '#lib/components/preventNavigation/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { EditorFormProps } from './EditorForm.type';

  let {
    testIdPrefix,
    submitLabel,
    cancelHref,
    version,
    conflict = false,
    onReload,
    resubmittable = false,
    saved = false,
    errors = [],
    refusal,
    refusalAction,
    reply,
    status,
    check,
    element = $bindable(),
    oninput,
    onchange,
    children,
    ...restProps
  }: EditorFormProps = $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const saveId = `${uid}-save`;

  /** The posted names that say how a save is made, not what is saved. */
  const CONTROL_NAMES = ['expectedVersion', 'confirmed'];

  /** The fields as they were mounted or last saved, and as they are now, serialized; null until mounted. */
  let baseline = $state<string | null>(null);
  let current = $state<string | null>(null);
  const dirty = $derived(current !== baseline);
  /** Whether a field has been edited since the form was mounted. */
  let edited = false;

  let saving = $state(false);
  /** How many saves have been answered or stopped by the check, so that the error summary is mounted, and takes focus, once per refusal. */
  let answered = $state(0);
  /** Set for the one save that follows an answered question. */
  let confirmed = $state(false);

  // Whether the form was mounted with refused values or after a save is settled then; a later reply does not change it.
  const { mountedResubmittable, mountedSaved } = untrack(() => ({
    mountedResubmittable: resubmittable,
    mountedSaved: saved
  }));
  const idle = $derived(!dirty && !conflict && !mountedResubmittable);

  /** Where a navigation held by the leave guard was going. */
  let pendingLeave: HeldLeave | null = null;
  /** Whether the admin chose to leave without saving. */
  let leaving = false;
  let leaveDialog = $state<ConfirmDialog | undefined>();

  const leaveGuard = holdUnsavedNavigation({
    isActive: () => dirty && !saving,
    ask: (leave) => {
      pendingLeave = leave;
      leaveDialog?.openModal();
    },
    keep: focusSave,
    discard: () => {
      leaving = true;
    }
  });

  onMount(async () => {
    baseline = current = serialized();
    await tick();
    // Inputs that follow another control's state may be rendered only now; an edit made meanwhile is kept as one.
    if (!edited) baseline = current = serialized();
    if (mountedSaved) focusSave();
  });

  export async function submitConfirmed(): Promise<void> {
    confirmed = true;
    await tick();
    element?.requestSubmit();
  }

  export function focusSave(): void {
    saveElement()?.focus();
  }

  export function leave(href: string): void {
    leaveGuard.follow({ url: new URL(href, window.location.href) });
  }

  export async function refresh(): Promise<void> {
    edited = true;
    current = serialized();
    // Some inputs follow the state their controls set, so the fields are read again once it is rendered.
    await tick();
    current = serialized();
  }

  function saveElement(): HTMLElement | null {
    return document.getElementById(saveId);
  }

  function serialized(): string | null {
    if (!element) return null;
    const entries = [...new FormData(element)].filter(([name]) => !CONTROL_NAMES.includes(name));
    return JSON.stringify(entries.map(([name, value]) => [name, describe(value)]));
  }

  /** A field's value as text; a chosen file by what tells it from another. */
  function describe(value: FormDataEntryValue): string {
    return typeof value === 'string' ? value : `${value.name}:${value.size}:${value.lastModified}`;
  }

  function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    // The posted fields are already gathered, so the confirmation is dropped on every path, a cancelled one included.
    const wasConfirmed = confirmed;
    confirmed = false;
    const stopped = check?.({ confirmed: wasConfirmed });
    if (stopped) {
      cancel();
      if (stopped === 'invalid') answered += 1;
      return;
    }
    saving = true;
    const sent = serialized();
    return async ({ result, update }) => {
      try {
        await update({ reset: false });
        if (result.type === 'success') baseline = sent;
      } finally {
        saving = false;
        answered += 1;
      }
    };
  }

  /** Once the leave dialog has closed: go on to where the navigation was going, or, after Cancel, focus the save button. */
  function handleLeaveClose(): void {
    const target = pendingLeave;
    pendingLeave = null;
    if (leaving && target) return leaveGuard.follow(target);
    leaving = false;
    focusSave();
  }

  async function reload(): Promise<void> {
    await refreshAll();
    onReload?.();
  }
</script>

<!-- bind: keep — element is a $bindable single ref; read into text on every input and submitted again once a question is answered -->
<form
  action="?/save"
  {...concatClass(restProps, 'gap-lg flex flex-col')}
  method="POST"
  novalidate
  use:enhance={submit}
  bind:this={element}
  oninput={(event) => {
    oninput?.(event);
    void refresh();
  }}
  onchange={(event) => {
    onchange?.(event);
    void refresh();
  }}
  data-testid="{testIdPrefix}-form">
  {#if version !== undefined}
    <input type="hidden" name="expectedVersion" value={version} />
  {/if}
  {#if confirmed}
    <input type="hidden" name="confirmed" value="true" />
  {/if}

  {@render children()}

  <FormActions
    {submitLabel}
    submitId={saveId}
    pending={saving}
    submitDisabled={idle}
    submitDisabledReason={t('adminApp.components.formActions.unchanged')}
    onCancel={() => leave(cancelHref)}
    {status}
    statusLive={false}
    submitTestId="{testIdPrefix}-save"
    cancelTestId="{testIdPrefix}-cancel"
    statusTestId="{testIdPrefix}-status">
    {#snippet messages()}
      {#key answered}
        <ErrorSummary {errors} data-testid="{testIdPrefix}-errors" />
      {/key}
      {#if conflict}
        <StatusBanner
          mode="alert"
          tone="warning"
          dismissible={false}
          message={t('adminApp.components.editorForm.conflict')}
          data-testid="{testIdPrefix}-conflict">
          <Button
            type="button"
            class="w-auto"
            text={t('adminApp.components.editorForm.reload')}
            onclick={reload}
            data-testid="{testIdPrefix}-reload" />
        </StatusBanner>
      {/if}
      {#if refusal}
        <StatusBanner
          mode="alert"
          tone="error"
          message={refusal}
          dismissKey={reply}
          focusAfterDismiss={saveElement}
          children={refusalAction}
          data-testid="{testIdPrefix}-refused" />
      {/if}
    {/snippet}
  </FormActions>
</form>

<!-- bind: keep — leaveDialog is a $state single ref; opened by the leave guard while the form has unsaved changes -->
<ConfirmDialog
  bind:this={leaveDialog}
  destructive
  title={t('adminApp.components.editorForm.leave.title')}
  confirmLabel={t('adminApp.components.editorForm.leave.confirm')}
  onConfirm={() => {
    leaving = true;
  }}
  onClose={handleLeaveClose}
  confirmTestId="{testIdPrefix}-leave-confirm">
  <p>{t('adminApp.components.editorForm.leave.body')}</p>
</ConfirmDialog>
