<!--@component

# Name change request

What the profile shows of an entity's name change requests: the button that asks for one, the dialog it opens, the request waiting for the administrators and their decisions.

- A request is offered only while the names are locked because the entity is confirmed (`locked-confirmed`), and not while contestant editing is locked, under which the backend refuses it. An unconfirmed entity edits its names directly.
- The dialog shows the profile's own name fields, through `EntityProfileFields`, filled with the pending request's names or, with none pending, the names the entity holds. A candidate asks for a first and last name, an organization for a name and a short name by locale. Send is available once every required name is filled and the names differ from the held ones. Until then it is disabled but stays in the Tab order: the sentence above it says which of the two is lacking and is its description, and a press of it moves focus to the first field. A request that lands closes the dialog and the notices are read again; a refused one keeps the dialog and its values and says why.
- The dialog's fields are a form that Send submits, also on Enter in a field.
- A pending request is shown as waiting for the administrators. A new request replaces it, which the dialog says.
- Each decided request is shown, approved or not accepted, a rejection with the administrator's reason as text, until the user dismisses it.
- While an administrator acts as the entity, the pending request and the decisions are shown and nothing is offered: no request and no dismissal.
- A request or a dismissal writes no entity row, so the profile's own save is untouched.

### Properties

- `type`: the entity's type.
- `currentNames`: the names the entity holds.
- `nameState`: the state of the entity's name fields.
- `editingLocked`: whether contestant editing is locked.
- `actAs`: whether an administrator acts as the entity.
- `notices`: the entity's notices, from `createEntityNotices`.
- `requestNameChange`: sends a request for the names.
- `onStale`: called when the backend refuses a request because the page's state is out of date. @default undefined
- Any valid attributes of a `<div>` element.

The test ids are `profile-name-request-open`, `-dialog`, `-submit`, `-submit-reason`, `-cancel`, `-problem`, `-pending`, `-notice`, `-reason`, `-dismiss`, `-dismiss-failed` and `-load-failed`; the dialog's fields carry the prefix `name-request-`.

### Usage

```tsx
<NameChangeRequest
  type="candidate"
  currentNames={nameValues}
  nameState={currentNameState}
  editingLocked={contestantCtx.answersLocked}
  actAs={!!contestantCtx.actAs}
  {notices}
  requestNameChange={(names) => writer.requestNameChange({ type, id, names })} />
```
-->

<script lang="ts">
  import { isLocalizedString } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { EntityProfileFields } from '#lib/contestant/components/entityProfileFields/index.ts';
  import { entityDescriptorOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { isRequiredNameMissing } from '#lib/contestant/utils/nameRule.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { normalizeLocalizedName, sameLocalizedName } from '#lib/utils/localizedText.ts';
  import type { EntityNames, EntityNotice } from '@openvaa/app-shared';
  import type { RequestNameChangeResult } from '#lib/api/base/dataWriter.type.ts';
  import type { EntityProfileFieldValues } from '#lib/contestant/components/entityProfileFields/index.ts';
  import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { NameChangeRequestProps } from './NameChangeRequest.type';

  let {
    type,
    currentNames,
    nameState,
    editingLocked,
    actAs,
    notices,
    requestNameChange,
    onStale,
    ...restProps
  }: NameChangeRequestProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const TEST_ID = 'profile-name-request';
  const introId = $props.id();
  const formId = `${introId}-form`;
  const sendReasonId = `${introId}-send-reason`;

  /** The sentence a refused request shows, by the backend's answer. */
  const REFUSAL_KEYS: Record<Exclude<RequestNameChangeResult['type'], 'success'>, TranslationKey> = {
    locked: 'contestantApp.basicInfo.nameRequest.refused.locked',
    notConfirmed: 'contestantApp.basicInfo.nameRequest.refused.notConfirmed',
    forbidden: 'contestantApp.basicInfo.nameRequest.refused.failure',
    failure: 'contestantApp.basicInfo.nameRequest.refused.failure'
  };

  let modalRef = $state<Modal | undefined>();
  /** Whether the dialog is open. Its fields are in the document only then. */
  let dialogOpen = $state(false);
  /** The values of the dialog's fields. Raw, because a field clones the object it is given, which a proxy refuses; every edit replaces it. */
  let values = $state.raw<EntityProfileFieldValues>({ text: {}, byLocale: {} });
  let sending = $state(false);
  let problem = $state<TranslationKey | undefined>();

  const offered = $derived(nameState === 'locked-confirmed' && !editingLocked && !actAs);
  const pending = $derived(notices.current?.pending ?? undefined);
  const nameNotices = $derived(
    (notices.current?.notices ?? []).filter(
      (notice): notice is Extract<EntityNotice, { kind: 'name' }> => notice.kind === 'name'
    )
  );

  const nameMissing = $derived(
    entityDescriptorOf(type).identityFields.some((field) => isRequiredNameMissing(field, values))
  );
  const unchanged = $derived(sameNames(namesOf(values), namesOf(currentNames)));
  const canSend = $derived(!sending && !nameMissing && !unchanged);
  /** The key of the sentence that says why Send is disabled, while it is for something the user can change. */
  const sendBlockedReason = $derived.by((): TranslationKey | undefined => {
    if (nameMissing) return 'contestantApp.basicInfo.nameRequest.blocked.nameMissing';
    if (unchanged) return 'contestantApp.basicInfo.nameRequest.blocked.unchanged';
    return undefined;
  });

  /**
   * Move focus to the dialog's first field.
   */
  function focusFirstField(): void {
    document.getElementById(formId)?.querySelector<HTMLInputElement>('input:not([disabled])')?.focus();
  }

  /**
   * The names a request carries for the values of the fields: a candidate's trimmed first and last name, an organization's name and short name by locale with blank entries left out. A blank short name is `null`, asking for it to be cleared, when the organization holds one, and is left out otherwise.
   */
  function namesOf(fields: EntityProfileFieldValues): EntityNames {
    if (type === 'candidate') {
      return { first_name: fields.text.firstName?.trim() ?? '', last_name: fields.text.lastName?.trim() ?? '' };
    }
    const name = normalizeLocalizedName(fields.byLocale.name) ?? {};
    const shortName = normalizeLocalizedName(fields.byLocale.shortName);
    if (shortName) return { name, short_name: shortName };
    return normalizeLocalizedName(currentNames.byLocale.shortName) ? { name, short_name: null } : { name };
  }

  function sameNames(a: EntityNames, b: EntityNames): boolean {
    if ('first_name' in a || 'first_name' in b) {
      return 'first_name' in a && 'first_name' in b && a.first_name === b.first_name && a.last_name === b.last_name;
    }
    return sameLocalizedName(a.name, b.name) && sameLocalizedName(a.short_name, b.short_name);
  }

  /** The values of the fields for a set of names. */
  function valuesOf(names: EntityNames): EntityProfileFieldValues {
    if ('first_name' in names)
      return { text: { firstName: names.first_name, lastName: names.last_name }, byLocale: {} };
    return {
      text: {},
      byLocale: { name: { ...names.name }, shortName: names.short_name ? { ...names.short_name } : undefined }
    };
  }

  /** Names as one line of text: a candidate's first and last name, an organization's name in the UI locale with its short name. */
  function namesText(names: EntityNames): string {
    if ('first_name' in names) return `${names.first_name} ${names.last_name}`.trim();
    const name = translate(names.name, ctx.locale);
    const shortName = names.short_name ? translate(names.short_name, ctx.locale) : '';
    return shortName ? `${name} (${shortName})` : name;
  }

  function open(): void {
    values = pending ? valuesOf(pending.requested) : $state.snapshot(currentNames);
    problem = undefined;
    dialogOpen = true;
    modalRef?.openModal();
  }

  function close(): void {
    modalRef?.closeModal();
  }

  function handleNameChange(property: IdentityFieldDescriptor['property'], value: unknown): void {
    const plain = $state.snapshot(value);
    if (property === 'firstName' || property === 'lastName') {
      if (typeof plain === 'string') values = { ...values, text: { ...values.text, [property]: plain } };
    } else if (property === 'name' || property === 'shortName') {
      values = {
        ...values,
        byLocale: { ...values.byLocale, [property]: isLocalizedString(plain) ? plain : undefined }
      };
    }
  }

  /**
   * Send the request on a submit of the dialog's form, by its button or by Enter in a field.
   * @param event - The submit event, whose post is prevented.
   */
  function handleSubmit(event: SubmitEvent): void {
    event.preventDefault();
    void send();
  }

  /**
   * Send on Enter in a name field. A field commits its value on `change`, after which Send is enabled only once the page has updated, so the browser's own submission on Enter would find Send still disabled: the field is committed first, and the form submitted then.
   * @param event - A keydown in the dialog's form.
   */
  function handleKeydown(event: KeyboardEvent): void {
    const field = event.target;
    if (event.key !== 'Enter' || event.isComposing || !(field instanceof HTMLInputElement)) return;
    event.preventDefault();
    field.dispatchEvent(new Event('change', { bubbles: true }));
    (event.currentTarget as HTMLFormElement).requestSubmit();
  }

  async function send(): Promise<void> {
    if (!canSend) return;
    sending = true;
    problem = undefined;
    try {
      const result = await requestNameChange(namesOf(values)).catch(() => ({ type: 'failure' }) as const);
      if (result.type === 'success') {
        close();
        await notices.load();
        return;
      }
      problem = REFUSAL_KEYS[result.type];
      if (result.type === 'locked' || result.type === 'notConfirmed') onStale?.();
    } finally {
      sending = false;
    }
  }
</script>

{#if offered || dialogOpen || pending || nameNotices.length > 0 || notices.failed}
  <div {...concatClass(restProps, 'mx-md gap-sm flex flex-col items-start')}>
    {#if notices.failed === 'load'}
      <p class="text-warning" data-testid="{TEST_ID}-load-failed">
        {t('contestantApp.basicInfo.nameRequest.loadFailed')}
      </p>
    {/if}

    {#if pending}
      <p role="status" data-testid="{TEST_ID}-pending">
        {t('contestantApp.basicInfo.nameRequest.pending', { names: namesText(pending.requested) })}
      </p>
    {/if}

    {#each nameNotices as notice (notice.id)}
      <div class="bg-base-100 p-md gap-sm flex w-full flex-col rounded-md" data-testid="{TEST_ID}-notice">
        <p>
          {t(
            notice.status === 'approved'
              ? 'contestantApp.basicInfo.nameRequest.approved'
              : 'contestantApp.basicInfo.nameRequest.rejected',
            { names: namesText(notice.details) }
          )}
        </p>
        {#if notice.reason}
          <dl>
            <dt class="font-bold">{t('contestantApp.basicInfo.nameRequest.reasonLabel')}</dt>
            <dd class="whitespace-pre-line" data-testid="{TEST_ID}-reason">{notice.reason}</dd>
          </dl>
        {/if}
        {#if !actAs}
          <Button
            type="button"
            text={t('contestantApp.basicInfo.nameRequest.dismiss')}
            disabled={!!notices.dismissing}
            loading={notices.dismissing === notice.id}
            onclick={() => notices.dismiss(notice.id)}
            class="self-end"
            data-testid="{TEST_ID}-dismiss" />
        {/if}
      </div>
    {/each}
    <!-- Always rendered, so that a failure put into it is announced; while empty it takes back the column's gap. -->
    <div aria-live="assertive" aria-atomic="true" class={notices.failed === 'dismiss' ? undefined : '-mt-sm'}>
      {#if notices.failed === 'dismiss'}
        <p class="text-error" data-testid="{TEST_ID}-dismiss-failed">
          {t('contestantApp.basicInfo.nameRequest.dismissFailed')}
        </p>
      {/if}
    </div>

    {#if offered}
      <Button
        type="button"
        text={t(
          pending ? 'contestantApp.basicInfo.nameRequest.openReplace' : 'contestantApp.basicInfo.nameRequest.open'
        )}
        onclick={open}
        data-testid="{TEST_ID}-open" />
    {/if}

    {#if offered || dialogOpen}
      <!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
      <Modal
        bind:this={modalRef}
        title={t('contestantApp.basicInfo.nameRequest.title')}
        closeOnBackdropClick={false}
        holdOpen={sending}
        onClose={() => (dialogOpen = false)}
        data-testid="{TEST_ID}-dialog">
        {#if dialogOpen}
          <!-- svelte-warning: accepted — Enter in a field is delegated to the form, which commits the field before submitting; the fields themselves stay the interactive elements. -->
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <form
            id={formId}
            method="POST"
            novalidate
            onsubmit={handleSubmit}
            onkeydown={handleKeydown}
            class="gap-md flex flex-col">
            <p id={introId}>
              {t(`contestantApp.basicInfo.nameRequest.intro.${type}`)}
              {#if pending}
                {t('contestantApp.basicInfo.nameRequest.replaceNote')}
              {/if}
            </p>
            <EntityProfileFields
              {type}
              {values}
              nameEditable
              nameNoteId={introId}
              onNameChange={handleNameChange}
              testIdPrefix="name-request-" />
            <p role="alert" class="text-error" data-testid="{TEST_ID}-problem">{problem ? t(problem) : ''}</p>
          </form>
        {/if}
        {#snippet actions()}
          <div class="flex w-full flex-col items-center">
            {#if sendBlockedReason}
              <p id={sendReasonId} class="mb-md text-center" data-testid="{TEST_ID}-submit-reason">
                {t(sendBlockedReason)}
              </p>
            {/if}
            <Button
              type="submit"
              form={formId}
              variant="main"
              text={t('contestantApp.basicInfo.nameRequest.submit')}
              disabled={!canSend}
              disabledReasonId={sendBlockedReason ? sendReasonId : undefined}
              onDisabledPress={focusFirstField}
              loading={sending}
              data-testid="{TEST_ID}-submit" />
            <Button
              type="button"
              text={t('contestantApp.basicInfo.nameRequest.cancel')}
              disabled={sending}
              onclick={close}
              data-testid="{TEST_ID}-cancel" />
          </div>
        {/snippet}
      </Modal>
    {/if}
  </div>
{/if}
