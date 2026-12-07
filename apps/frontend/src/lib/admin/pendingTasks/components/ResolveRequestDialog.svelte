<!--@component

# Resolve request dialog

The dialog in which an administrator resolves one requested-parent group: links its nominations to a party of the project, creates the party, or rejects the request.

- Every nomination of the group is listed with a checkbox, checked, labelled by its contestant and constituency. Only the checked ones are sent, and with none checked nothing can be submitted.
- One action takes at most `MAX_ACTION_MEMBERS` nominations. For a larger group only that many are checked when it opens, a line says the rest are resolved afterwards, and with more checked nothing can be submitted.
- Link chooses from the project's parties, or from its alliances for parties' request, named in the current locale. When the list could not be read, the dialog says so and offers no link. Until one is chosen, Link stays in the Tab order marked unavailable, described by the sentence above it that asks for a choice, and a press of it moves focus to the list.
- Create opens the create dialog for the checked nominations, with the requested name prefilled under the project's default locale.
- Reject, with an optional reason shown to the contestants, is offered only when the election does not require a party: a nomination there must be given another one.
- The dialog closes when it sends a link or a reject; the page reports the outcome.

### Properties

- `parents`: the project's parties and alliances, or null when they could not be read.
- `defaultLocale`: the project's default locale.
- `onSubmit`: sends one action and answers its result.
- `onUploadImage`: uploads a created party's logo.
- `partyHref`: the Admin App page of a party.
- `onCreated`: called when the create dialog closes after the party was created. @default undefined

Open it with `open(row)`. The dialog carries the test id `admin-pending-tasks-resolve`, its parts `-member`, `-limit`, `-parent`, `-no-parents`, `-link`, `-create`, `-reason`, `-reject` and `-cancel`.

### Usage

```tsx
<ResolveRequestDialog bind:this={resolveDialog} parents={data.parents} {defaultLocale} {onSubmit} {onUploadImage} {partyHref} />
```
-->

<script lang="ts">
  import { MAX_ACTION_MEMBERS } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import CreatePartyDialog from './CreatePartyDialog.svelte';
  import { nameText } from '../subject';
  import type { NominationAction } from '@openvaa/app-shared';
  import type { RequestGroupRow, ResolveRequestDialogProps } from './ResolveRequestDialog.type';

  let { parents, defaultLocale, onSubmit, onUploadImage, partyHref, onCreated }: ResolveRequestDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const TEST_ID = 'admin-pending-tasks-resolve';
  /** The longest reason the database takes. */
  const MAX_REASON_LENGTH = 1000;

  const uid = $props.id();
  const parentId = `${uid}-parent`;
  const reasonId = `${uid}-reason`;

  let modalRef = $state<Modal | undefined>();
  let createRef = $state<CreatePartyDialog | undefined>();
  let row = $state<RequestGroupRow | null>(null);
  let checked = $state<Array<string>>([]);
  let parentChoice = $state('');
  let reason = $state('');
  let pending = $state(false);

  const noName = $derived(t('adminApp.pendingTasks.noName'));
  const isAlliance = $derived(row?.kind === 'requested-alliance');
  const choices = $derived(parents ? (isAlliance ? parents.alliance : parents.organization) : null);
  const members = $derived(
    (row?.members ?? [])
      .filter(({ nomination_id }) => checked.includes(nomination_id))
      .map(({ nomination_id, version }) => ({ id: nomination_id, version }))
  );
  const none = $derived(members.length === 0);
  const tooMany = $derived(members.length > MAX_ACTION_MEMBERS);
  /** Whether nothing can be submitted for the checked members: none, or more than one action takes. */
  const blocked = $derived(none || tooMany);

  /**
   * Open the dialog for a group, every nomination checked up to the most one action takes.
   * @param next - The group.
   */
  export function open(next: RequestGroupRow): void {
    row = next;
    checked = next.members.slice(0, MAX_ACTION_MEMBERS).map(({ nomination_id }) => nomination_id);
    parentChoice = '';
    reason = '';
    modalRef?.openModal();
  }

  async function send(action: NominationAction): Promise<void> {
    if (pending) return;
    pending = true;
    modalRef?.closeModal();
    try {
      await onSubmit(action);
    } finally {
      pending = false;
    }
  }

  function link(): void {
    if (blocked || !parentChoice) return;
    send({ action: 'link', members, parent_entity_id: parentChoice });
  }

  function reject(): void {
    if (blocked || row?.parent_required) return;
    const trimmed = reason.trim();
    send({ action: 'reject', members, ...(trimmed ? { reason: trimmed } : {}) });
  }

  function create(): void {
    if (blocked) return;
    modalRef?.closeModal();
    createRef?.open();
  }
</script>

<!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
<Modal
  bind:this={modalRef}
  title={row
    ? t('adminApp.pendingTasks.resolve.title', {
        name: row.requested_name,
        election: nameText(row.election.name, ctx.locale, noName)
      })
    : ''}
  closeOnBackdropClick={false}
  data-testid={TEST_ID}>
  {#if row}
    <div class="gap-md flex flex-col">
      <fieldset class="gap-xs flex flex-col">
        <legend class="font-bold">{t('adminApp.pendingTasks.resolve.members')}</legend>
        {#each row.members as member (member.nomination_id)}
          <label class="gap-sm flex items-center" data-testid="{TEST_ID}-member">
            <input
              type="checkbox"
              class="checkbox"
              value={member.nomination_id}
              bind:group={checked}
              disabled={pending} />
            <span class="font-bold">{nameText(member.contestant_name, ctx.locale, noName)}</span>
            <span>{nameText(member.constituency.name, ctx.locale, noName)}</span>
          </label>
        {/each}
        {#if none}
          <p class="text-warning">{t('adminApp.pendingTasks.resolve.noneSelected')}</p>
        {/if}
        {#if row.members.length > MAX_ACTION_MEMBERS}
          <p class="text-warning" data-testid="{TEST_ID}-limit">
            {t('adminApp.pendingTasks.resolve.limit', { max: MAX_ACTION_MEMBERS })}
          </p>
        {/if}
      </fieldset>

      {#if choices}
        <div class="gap-xs flex flex-col">
          <label for={parentId} class="font-bold"
            >{t(isAlliance ? 'adminApp.pendingTasks.resolve.alliance' : 'adminApp.pendingTasks.resolve.party')}</label>
          <select
            id={parentId}
            class="select select-bordered w-full"
            required
            bind:value={parentChoice}
            disabled={pending}
            data-testid="{TEST_ID}-parent">
            <option value="">{t('adminApp.pendingTasks.resolve.choose')}</option>
            {#each choices as choice (choice.id)}
              <option value={choice.id}>{nameText(choice.name, ctx.locale, noName)}</option>
            {/each}
          </select>
        </div>
      {:else}
        <p class="text-error" data-testid="{TEST_ID}-no-parents">{t('adminApp.pendingTasks.resolve.parentsFailed')}</p>
      {/if}

      {#if row.parent_required}
        <p class="text-warning">{t('adminApp.pendingTasks.parentRequired.group')}</p>
      {:else}
        <div class="gap-xs flex flex-col">
          <label for={reasonId} class="font-bold">{t('adminApp.pendingTasks.bulk.reason')}</label>
          <textarea
            id={reasonId}
            class="textarea textarea-bordered w-full"
            maxlength={MAX_REASON_LENGTH}
            rows="3"
            bind:value={reason}
            disabled={pending}
            data-testid="{TEST_ID}-reason"></textarea>
        </div>
      {/if}
    </div>
  {/if}
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      {#if choices}
        {#if !blocked && !parentChoice}
          <p id="{parentId}-reason" class="mb-md text-center" data-testid="{TEST_ID}-link-reason">
            {t('adminApp.pendingTasks.chooseFirst')}
          </p>
        {/if}
        <Button
          type="button"
          variant="main"
          text={t('adminApp.pendingTasks.resolve.link')}
          disabled={pending || blocked || !parentChoice}
          disabledReasonId={!blocked && !parentChoice ? `${parentId}-reason` : undefined}
          onDisabledPress={() => document.getElementById(parentId)?.focus()}
          onclick={link}
          data-testid="{TEST_ID}-link" />
      {/if}
      <Button
        type="button"
        text={t(
          isAlliance ? 'adminApp.pendingTasks.resolve.createAlliance' : 'adminApp.pendingTasks.resolve.createParty'
        )}
        disabled={pending || blocked}
        onclick={create}
        data-testid="{TEST_ID}-create" />
      {#if row && !row.parent_required}
        <Button
          type="button"
          color="warning"
          text={t('adminApp.pendingTasks.resolve.reject')}
          disabled={pending || blocked}
          onclick={reject}
          data-testid="{TEST_ID}-reject" />
      {/if}
      <Button
        type="button"
        text={t('adminApp.pendingTasks.bulk.cancel')}
        onclick={() => modalRef?.closeModal()}
        data-testid="{TEST_ID}-cancel" />
    </div>
  {/snippet}
</Modal>

{#if row}
  <!-- bind: keep — createRef is a $state single ref; opened from the create button -->
  <CreatePartyDialog
    bind:this={createRef}
    entity={isAlliance ? 'alliance' : 'party'}
    requestedName={row.requested_name}
    {members}
    {defaultLocale}
    {onSubmit}
    {onUploadImage}
    {partyHref}
    {onCreated} />
{/if}
