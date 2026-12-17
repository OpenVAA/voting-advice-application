<!--@component

# Create party dialog

The dialog in which an administrator creates the party or alliance a group of nominations asked for, with the profile's own fields, and links the nominations to it.

- The fields are the profile's: the name and the short name for each locale and the colour, and for a party its logo. The name the contestants asked for is prefilled under the project's default locale, in which a name is required.
- Submitting is not offered while the required name is blank or the colour field holds an entry that is not a colour, which would otherwise be left out unsaid: the submit button stays in the Tab order marked unavailable, the sentence above it says why and is its description, and a press of it moves focus to that field.
- Submitting sends one `create` action for the members. The party is created confirmed and the members are linked to it.
- The logo is uploaded after the create, to the created party's id at the version the create answered. A create that did not land uploads nothing and says why. A failed upload leaves the party and its links standing: the dialog says that the logo was not saved, links to the party's Admin App page and offers only Close.
- An alliance is offered no logo: the image upload serves candidates and organizations only.

### Properties

- `entity`: what is created, a `party` or an `alliance`.
- `requestedName`: the name the contestants asked for.
- `members`: the nominations linked to the created party, with their versions.
- `defaultLocale`: the project's default locale.
- `onSubmit`: sends the `create` action and answers its result.
- `onUploadImage`: uploads the logo and answers whether it was saved.
- `partyHref`: the Admin App page of a party.
- `onCreated`: called when the dialog closes after the party was created. @default undefined

Open it with `open()`. The dialog carries the test id `admin-create-party`, its parts `-submit`, `-submit-reason`, `-cancel`, `-close`, `-problem` and `-logo-failed`, and the fields `admin-create-party-profile-…`.

### Usage

```tsx
<CreatePartyDialog
  bind:this={createDialog}
  entity="party"
  requestedName={row.requested_name}
  members={selectedMembers}
  {defaultLocale}
  {onSubmit}
  {onUploadImage}
  {partyHref} />
```
-->

<script lang="ts">
  import { isLocalizedString } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { EntityProfileFields } from '#lib/contestant/components/entityProfileFields/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { outcomeKey } from '../labels';
  import type { NominationAction } from '@openvaa/app-shared';
  import type { EntityProfileFieldValues } from '#lib/contestant/components/entityProfileFields/index.ts';
  import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { CreatePartyDialogProps } from './CreatePartyDialog.type';

  let {
    entity,
    requestedName,
    members,
    defaultLocale,
    onSubmit,
    onUploadImage,
    partyHref,
    onCreated
  }: CreatePartyDialogProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const TEST_ID = 'admin-create-party';

  let modalRef = $state<Modal | undefined>();
  let values = $state<EntityProfileFieldValues>({ text: {}, byLocale: {} });
  let color = $state<string | null>(null);
  let logo = $state<ImageWithFile | null>(null);
  let pending = $state(false);
  let problem = $state<TranslationKey | null>(null);
  /** The id of the created party whose logo was not saved. */
  let logoFailedFor = $state<string | null>(null);
  /** Whether the party was created in this opening of the dialog. */
  let created = false;

  const nameMissing = $derived(!values.byLocale.name?.[defaultLocale]?.trim());
  /** The colour field's inline error, set while it holds an entry that is not a colour. */
  let colorError = $state<string | undefined>();
  /** Why the submit button is disabled for something the administrator can change: the sentence's key and the selector of the control focus moves to. */
  const submitBlocked = $derived.by((): { key: TranslationKey; control: string } | undefined => {
    if (nameMissing)
      return {
        key: 'adminApp.pendingTasks.createParty.nameMissing',
        control: `[data-testid="${TEST_ID}-profile-name"] input[lang="${defaultLocale}"]`
      };
    if (colorError)
      return {
        key: 'adminApp.pendingTasks.createParty.invalidColor',
        control: `input[data-testid="${TEST_ID}-profile-color-hex"]`
      };
    return undefined;
  });
  const SUBMIT_REASON_ID = `${TEST_ID}-submit-reason`;

  /**
   * Move focus to the field that keeps the dialog from being submitted.
   */
  function focusBlockingField(): void {
    if (submitBlocked) document.querySelector<HTMLElement>(submitBlocked.control)?.focus();
  }

  /**
   * Open the dialog with the requested name prefilled under the default locale.
   */
  export function open(): void {
    values = { text: {}, byLocale: { name: { [defaultLocale]: requestedName } } };
    color = null;
    logo = null;
    problem = null;
    logoFailedFor = null;
    created = false;
    modalRef?.openModal();
  }

  function handleNameChange(property: IdentityFieldDescriptor['property'], value: unknown): void {
    const plain = $state.snapshot(value);
    if (property !== 'name' && property !== 'shortName') return;
    values.byLocale[property] = isLocalizedString(plain) ? plain : undefined;
  }

  /** The non-blank texts of a localized field, trimmed, or undefined when it has none. */
  function textsOf(value: LocalizedString | undefined): Record<string, string> | undefined {
    const texts: Record<string, string> = {};
    for (const [locale, text] of Object.entries(value ?? {})) if (text.trim()) texts[locale] = text.trim();
    return Object.keys(texts).length > 0 ? texts : undefined;
  }

  function createAction(): NominationAction {
    const shortName = textsOf(values.byLocale.shortName);
    return {
      action: 'create',
      members: members.map(({ id, version }) => ({ id, version })),
      entity: {
        name: textsOf(values.byLocale.name) ?? {},
        ...(shortName ? { short_name: shortName } : {}),
        ...(color ? { color: { normal: color } } : {})
      }
    };
  }

  async function submit(): Promise<void> {
    if (pending || submitBlocked || members.length === 0) return;
    pending = true;
    problem = null;
    const file = logo?.file;
    try {
      const result = await onSubmit(createAction());
      if (!result) {
        problem = 'adminApp.pendingTasks.result.failed';
        return;
      }
      if (result.outcome !== 'done') {
        problem = outcomeKey(result.outcome);
        return;
      }
      created = true;
      const { created_entity_id: id, created_entity_type: type, created_entity_version: version } = result;
      if (file && entity === 'party' && type === 'organization' && id && version) {
        const saved = await onUploadImage(id, version, file).catch(() => false);
        if (!saved) {
          logoFailedFor = id;
          return;
        }
      }
      close();
    } finally {
      pending = false;
    }
  }

  function close(): void {
    modalRef?.closeModal();
  }

  function handleClose(): void {
    if (created) onCreated?.();
    created = false;
  }
</script>

<!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
<Modal
  bind:this={modalRef}
  title={t(
    entity === 'party'
      ? 'adminApp.pendingTasks.createParty.titleParty'
      : 'adminApp.pendingTasks.createParty.titleAlliance'
  )}
  closeOnBackdropClick={false}
  holdOpen={pending}
  onClose={handleClose}
  data-testid={TEST_ID}>
  <div class="gap-md flex flex-col">
    <EntityProfileFields
      type="organization"
      {values}
      nameEditable={logoFailedFor === null}
      requiredLocale={defaultLocale}
      onNameChange={handleNameChange}
      color={{
        value: color,
        onChange: (value) => (color = typeof value === 'string' && value ? value : null),
        onErrorChange: (error) => (colorError = error)
      }}
      image={entity === 'party'
        ? {
            value: logo,
            onChange: (value) => (logo = value ? (value as ImageWithFile) : null),
            locked: logoFailedFor !== null
          }
        : undefined}
      testIdPrefix="{TEST_ID}-" />
    <p role="status" aria-live="polite" class="text-error" data-testid="{TEST_ID}-problem">
      {problem ? t(problem) : ''}
    </p>
    {#if logoFailedFor}
      {@const href = partyHref(logoFailedFor)}
      <p role="alert" class="text-warning" data-testid="{TEST_ID}-logo-failed">
        {t('adminApp.pendingTasks.createParty.logoFailed')}
        {#if href}<a class="link" {href}>{t('adminApp.pendingTasks.createParty.openParty')}</a>{/if}
      </p>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      {#if logoFailedFor}
        <Button
          type="button"
          variant="main"
          text={t('adminApp.pendingTasks.createParty.close')}
          onclick={close}
          data-testid="{TEST_ID}-close" />
      {:else}
        {#if submitBlocked}
          <p id={SUBMIT_REASON_ID} class="mb-md text-center" data-testid={SUBMIT_REASON_ID}>
            {t(submitBlocked.key)}
          </p>
        {/if}
        <Button
          type="button"
          variant="main"
          text={t(
            entity === 'party'
              ? 'adminApp.pendingTasks.createParty.submitParty'
              : 'adminApp.pendingTasks.createParty.submitAlliance'
          )}
          disabled={pending || !!submitBlocked || members.length === 0}
          disabledReasonId={submitBlocked ? SUBMIT_REASON_ID : undefined}
          onDisabledPress={focusBlockingField}
          loading={pending}
          onclick={submit}
          data-testid="{TEST_ID}-submit" />
        <Button
          type="button"
          text={t('adminApp.pendingTasks.bulk.cancel')}
          disabled={pending}
          onclick={close}
          data-testid="{TEST_ID}-cancel" />
      {/if}
    </div>
  {/snippet}
</Modal>
