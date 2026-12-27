<!--@component

# Contestant link dialog

The dialog in which an admin sends or copies a password reset link or a sign-in link for one contestant of the list.

- It reads the contestant's accounts and open email invitations when it is opened. Each has the buttons of the links it can get, named by what the recipient gets: an account both kinds, an invitation a sign-in link.
- A link that was sent closes the dialog.
- Copy first warns that the link is as good as a password and works only until a newer one is made. Only when the admin goes on is the link made. It is then shown under the warning, focus moves to it, and it is dropped when the dialog closes.
- An account with more access than a contestant gets no link. When there is no one to send to, or the project's Contestant App has no address, the dialog says so, in the same live region as the wait for the answer. When there are recipients, focus moves to the first button among them.

### Properties

- `type`: the type of the contestants.
- `onSent`: called with the sentence that says a link was sent.

### Tracking events

- `adminContestants_linkMade`: sent with the `entityType`, the kind of link as `mail` and the `action` `send` or `copy` when a link is sent or shown.

### Bindable functions

- `open`: open the dialog for a contestant.

### Usage

```tsx
<ContestantLinkDialog bind:this={dialog} type="candidate" onSent={(text) => (status = { text })} />
```
-->

<script lang="ts">
  import { CONTESTANT_LINK_MAILS } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import CopyableValue from './CopyableValue.svelte';
  import { linkMailOf } from '../contestantLinks';
  import { LINK_KEYS } from '../labels';
  import { createLinkRequest } from '../linkRequest.svelte';
  import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';
  import type { ContestantLinkChoices } from '../contestantLinks';
  import type { ContestantLinkDialogProps } from './ContestantLinkDialog.type';

  let { type, onSent }: ContestantLinkDialogProps = $props();

  // `t`, `track` and `commands` are stable references.
  const { t, track, commands } = getAdminContext();

  const uid = $props.id();
  const closeId = `${uid}-close`;
  const linkId = `${uid}-link`;
  const recipientsId = `${uid}-recipients`;
  const showId = `${uid}-show`;
  const warningId = `${uid}-warning`;

  let dialog = $state<AdminDialog | undefined>();
  let contestant = $state.raw({ id: '', name: '' });
  let choices = $state.raw<ContestantLinkChoices | null>(null);
  /** What the admin asked to copy a link for. */
  let copying = $state.raw<ContestantLinkTarget | null>(null);
  const copyKeys = $derived(copying && LINK_KEYS[linkMailOf(copying)]);
  const request = createLinkRequest();

  /** Whom a link can be made for: each reachable account and open invitation, with the links it can get. */
  const recipients = $derived.by(() => {
    if (!choices?.contestantApp) return [];
    return [
      ...choices.accounts.flatMap(({ userId, email, privileged }) =>
        email === null
          ? []
          : [
              {
                email,
                privileged,
                targets: privileged ? [] : CONTESTANT_LINK_MAILS.map((mail): ContestantLinkTarget => ({ userId, mail }))
              }
            ]
      ),
      ...choices.invitations.map(({ id, email }) => ({
        email,
        privileged: false,
        targets: [{ invitationId: id }] as Array<ContestantLinkTarget>
      }))
    ];
  });

  /**
   * Open the dialog for a contestant.
   * @param id - The contestant.
   * @param name - The contestant's name.
   */
  export async function open(id: string, name: string): Promise<void> {
    contestant = { id, name };
    choices = null;
    dialog?.openModal();
    const { result, stale } = await request.follow(commands.getLinkChoices({ contestant: { type, id } }));
    if (stale || result.type !== 'success') return;
    choices = result.data.choices;
    await tick();
    if (document.activeElement?.id === closeId) document.getElementById(recipientsId)?.querySelector('button')?.focus();
  }

  async function send(target: ContestantLinkTarget): Promise<void> {
    if (request.pending) return;
    copying = null;
    const { result, stale } = await request.follow(
      commands.sendLink({ contestant: { type, id: contestant.id }, target })
    );
    if (stale || result.type !== 'success') return;
    track('adminContestants_linkMade', { entityType: type, mail: linkMailOf(target), action: 'send' });
    dialog?.closeModal();
    onSent(t(LINK_KEYS[linkMailOf(target)].sentTo, { name: contestant.name }));
  }

  /** Show the warning, from which the admin goes on to `showLink`. */
  async function askToCopy(target: ContestantLinkTarget): Promise<void> {
    if (request.pending) return;
    request.reset();
    copying = target;
    await tick();
    document.getElementById(showId)?.focus();
  }

  async function showLink(): Promise<void> {
    if (!copying || request.pending) return;
    await request.follow(commands.copyLink({ contestant: { type, id: contestant.id }, target: copying }));
    if (request.link === null) return;
    track('adminContestants_linkMade', { entityType: type, mail: linkMailOf(copying), action: 'copy' });
    await tick();
    document.getElementById(linkId)?.focus();
  }

  function handleClose(): void {
    request.reset();
    copying = null;
  }
</script>

<!-- bind: keep — dialog is a $state single ref; read in open() -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.contestants.links.title', { name: contestant.name })}
  error={request.problem ? t(request.problem) : undefined}
  onClose={handleClose}
  data-testid="admin-contestants-links-dialog">
  <div class="gap-md flex flex-col">
    <div>
      <div role="status">
        {#if choices === null}
          {#if !request.problem}<Loading />{/if}
        {:else if !choices.contestantApp}
          <p data-testid="admin-contestants-links-no-app">{t('adminApp.contestants.links.noContestantApp')}</p>
        {:else if recipients.length === 0}
          <p data-testid="admin-contestants-links-none">{t('adminApp.contestants.links.none')}</p>
        {/if}
      </div>
      <div id={recipientsId} class="gap-md flex flex-col">
        {#each recipients as { email, privileged, targets }, index (index)}
          <div
            role="group"
            aria-labelledby="{uid}-{index}"
            class="gap-sm border-base-300 p-md flex flex-col rounded-lg border"
            data-testid="admin-contestants-links-recipient">
            <p id="{uid}-{index}" class="font-bold break-all">{email}</p>
            {#if privileged}
              <p>{t('adminApp.contestants.account.privileged')}</p>
            {/if}
            {#each targets as target, targetIndex (targetIndex)}
              {@const mail = linkMailOf(target)}
              <div class="gap-sm flex flex-wrap">
                <Button
                  type="button"
                  text={t(LINK_KEYS[mail].send)}
                  class="w-auto"
                  disabled={request.pending}
                  onclick={() => send(target)}
                  data-testid="admin-contestants-links-send-{mail}" />
                <Button
                  type="button"
                  text={t(LINK_KEYS[mail].copy)}
                  class="w-auto"
                  disabled={request.pending}
                  onclick={() => askToCopy(target)}
                  data-testid="admin-contestants-links-copy-{mail}" />
              </div>
            {/each}
          </div>
        {/each}
      </div>
    </div>
    {#if copyKeys}
      <p id={warningId}>{t(copyKeys.warning, { contestant: contestant.name })}</p>
      {#if request.link === null}
        <Button
          type="button"
          id={showId}
          variant="main"
          text={t('adminApp.contestants.dialogs.copyLink.show')}
          loading={request.pending}
          onclick={showLink}
          aria-describedby={warningId}
          data-testid="admin-contestants-links-show" />
      {:else}
        <CopyableValue
          id={linkId}
          label={t(copyKeys.label)}
          value={request.link}
          copiedText={t('adminApp.contestants.notices.linkCopied')}
          aria-describedby={warningId}
          data-testid="admin-contestants-links-copied" />
      {/if}
    {/if}
  </div>
  {#snippet actions()}
    <Button
      type="button"
      id={closeId}
      text={t('common.close')}
      onclick={() => dialog?.closeModal()}
      data-testid="admin-contestants-links-close" />
  {/snippet}
</AdminDialog>
