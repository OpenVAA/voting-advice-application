<!--@component

# Editor form

The form in which one row of a collection is created or edited in the Admin App, saved by a Command: everything but the fields.

- **Save bar:** the form ends in the kit's `FormActions`, which stays at the bottom of the window while the form is on screen. For a row that exists it is shown once the fields or `edits` differ from what the form was mounted with or last saved, or there is an outcome to tell; for a new row, always.
- **Refused saves:** the errors of the fields are one line of the bar, which takes focus once per refused save and leads to each field; any other refusal is a dismissible alert.
- **Versions:** the form carries the version it was loaded with. After a save over a newer one it says so with Reload, keeps what the admin wrote, and saves again over the newer version.
- **Leaving:** while there are unsaved changes, a navigation away is held by a dialog. Cancel in it keeps everything and focuses the save button. Closing the tab uses the browser's own prompt, and Log out asks first. The form's own Cancel leaves without asking.
- **Questions of the editor's own:** a `check` runs before each save. When it has to ask something first, it opens its dialog and answers `ask`, and the dialog's confirmation calls `submitConfirmed`, which makes that one save a confirmed one.

### Properties

- `testIdPrefix`: the start of the `data-testid`s: `-form`, `-save`, `-cancel`, `-status`, `-errors`, `-conflict`, `-reload`, `-refused` and `-leave-confirm`.
- `submitLabel`, `cancelHref`: the save button's text, and where Cancel goes.
- `save`: calls the Command, given the form's fields, whether the save was confirmed and the version it replaces.
- `version`, `conflict`, `onReload`: the version a save replaces, whether the last save met a newer one, and what follows its Reload.
- `editsOnly`: whether the form sends only what was edited, so that a save over a newer version keeps the other changes in it, as the conflict message then says. Default: `false`
- `edits`: what the editor holds outside the form's fields, as JSON-serializable state, so that a change of it is an unsaved change as well.
- `resubmittable`, `saved`: whether the form is mounted with refused values, and whether after a save.
- `errors`, `refusal`, `refusalAction`, `reply`, `status`, `check`: the outcome of the last save, and the check before the next.
- `note`: what else to know before saving, shown below the state.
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
  save={(fields, { version }) => commands.saveElection({ …, expectedVersion: version })}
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
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { refreshAll } from '$app/navigation';
  import { LeaveDialog } from '../dialog';
  import { FormActions } from '../formActions';
  import { StatusBanner } from '../statusBanner';
  import type { CommandFormSubmit } from '#lib/commands/index.ts';
  import type { EditorFormProps } from './EditorForm.type';

  let {
    testIdPrefix,
    submitLabel,
    cancelHref,
    save,
    version,
    conflict = false,
    editsOnly = false,
    edits,
    onReload,
    resubmittable = false,
    saved = false,
    errors = [],
    refusal,
    refusalAction,
    reply,
    status,
    note,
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

  /** The fields as they were mounted or last saved, and as they are now, serialized; null until mounted. */
  let baseline = $state<string | null>(null);
  let current = $state<string | null>(null);
  /** What the editor holds outside the fields, serialized, as it is now and as it was mounted or last saved. */
  const heldNow = $derived(JSON.stringify(edits));
  let heldBaseline = $state(untrack(() => heldNow));
  const dirty = $derived(current !== baseline || heldNow !== heldBaseline);
  /** Whether a field has been edited since the form was mounted. */
  let edited = false;

  let saving = $state(false);
  /** How many saves have been answered or stopped by the check, so that the error summary is mounted, and takes focus, once per refusal. */
  let answered = $state(0);
  /** Set for the one save that follows an answered question. */
  let confirmed = false;

  // Whether the form was mounted with refused values or after a save is settled then; a later reply does not change it.
  const { mountedResubmittable, mountedSaved } = untrack(() => ({
    mountedResubmittable: resubmittable,
    mountedSaved: saved
  }));
  /** Whether the save bar has something to save. Undefined for a new row nobody has written in, whose bar is shown all the same. */
  const saveable = $derived(dirty || conflict || mountedResubmittable || (version === undefined ? undefined : false));

  let leaveDialog = $state<LeaveDialog | undefined>();

  onMount(async () => {
    setBaseline();
    await tick();
    // Inputs that follow another control's state may be rendered only now; an edit made meanwhile is kept as one.
    if (!edited) setBaseline();
    if (mountedSaved) focusSave();
  });

  export function submitConfirmed(): void {
    confirmed = true;
    element?.requestSubmit();
  }

  export function focusSave(): void {
    saveElement()?.focus();
  }

  export function leave(href: string): void {
    leaveDialog?.follow({ url: new URL(href, window.location.href) });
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

  /** Take what the form holds now as saved. */
  function setBaseline(): void {
    baseline = current = serialized();
    heldBaseline = heldNow;
  }

  function serialized(): string | null {
    if (!element) return null;
    return JSON.stringify([...new FormData(element)].map(([name, value]) => [name, describe(value)]));
  }

  /** A field's value as text; a chosen file by what tells it from another. An empty file input gives a nameless file dated now. */
  function describe(value: FormDataEntryValue): string {
    if (typeof value === 'string') return value;
    return value.name ? `${value.name}:${value.size}:${value.lastModified}` : '';
  }

  /** Whether the save being sent follows an answered question. */
  let sentConfirmed = false;

  function submit({ cancel }: Parameters<CommandFormSubmit>[0]): ReturnType<CommandFormSubmit> {
    // The confirmation counts for this submission alone, a cancelled one included.
    sentConfirmed = confirmed;
    confirmed = false;
    const stopped = check?.({ confirmed: sentConfirmed });
    if (stopped) {
      cancel();
      if (stopped === 'invalid') answered += 1;
      return;
    }
    saving = true;
    const sent = serialized();
    const heldSent = heldNow;
    return async ({ result, update }) => {
      try {
        await update({ reset: false });
        if (result.type === 'success') {
          baseline = sent;
          heldBaseline = heldSent;
        }
      } finally {
        saving = false;
        answered += 1;
      }
    };
  }

  async function reload(): Promise<void> {
    await refreshAll();
    onReload?.();
  }
</script>

<!-- bind: keep — element is a $bindable single ref; read into text on every input and submitted again once a question is answered -->
<form
  {...concatClass(restProps, 'gap-lg flex flex-col')}
  method="POST"
  novalidate
  use:commandForm={{ run: (fields) => save(fields, { confirmed: sentConfirmed, version: version ?? '' }), submit }}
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
  {@render children()}

  <FormActions
    {submitLabel}
    submitId={saveId}
    pending={saving}
    dirty={saveable}
    guardsLeave={false}
    {errors}
    errorsKey={answered}
    onCancel={() => leave(cancelHref)}
    {status}
    {note}
    statusLive={false}
    submitTestId="{testIdPrefix}-save"
    cancelTestId="{testIdPrefix}-cancel"
    statusTestId="{testIdPrefix}-status"
    errorsTestId="{testIdPrefix}-errors"
    messages={conflict || refusal ? messages : undefined} />
</form>

{#snippet messages()}
  {#if conflict}
    <StatusBanner
      mode="alert"
      tone="warning"
      dismissible={false}
      message={t(
        editsOnly ? 'adminApp.components.editorForm.conflictEditsOnly' : 'adminApp.components.editorForm.conflict'
      )}
      data-testid="{testIdPrefix}-conflict">
      <Button
        type="button"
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

<!-- bind: keep — leaveDialog is a $state single ref; followed by the form's Cancel -->
<LeaveDialog
  bind:this={leaveDialog}
  isActive={() => dirty && !saving}
  keep={focusSave}
  title={t('adminApp.components.editorForm.leave.title')}
  confirmLabel={t('adminApp.components.editorForm.leave.confirm')}
  confirmTestId="{testIdPrefix}-leave-confirm">
  <p>{t('adminApp.components.editorForm.leave.body')}</p>
</LeaveDialog>
