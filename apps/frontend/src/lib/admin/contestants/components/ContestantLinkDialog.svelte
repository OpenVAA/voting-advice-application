<!--@component

# Contestant link dialog

The dialog in which an admin sends or copies a password reset link or a sign-in link for one contestant of the list.

- It reads the contestant's accounts and open email invitations when it is opened. Each has the buttons of the links it can get, named by what the recipient gets: an account both kinds, an invitation a sign-in link.
- A link that was sent closes the dialog. A copied link is shown in it, under the warning that the link is as good as a password, and is dropped when the dialog closes.
- An account with more access than a contestant gets no link. When there is no one to send to, or the project's Contestant App has no address, the dialog says so.

### Properties

- `type`: the type of the contestants.
- `onSent`: called with the sentence that says a link was sent.

### Bindable functions

- `open`: open the dialog for a contestant.

### Usage

```tsx
<ContestantLinkDialog bind:this={dialog} type="candidate" onSent={(text) => (status = { text })} />
```
-->

<script lang="ts">
  import { CONTESTANT_LINK_MAILS } from '@openvaa/app-shared';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import CopyableValue from './CopyableValue.svelte';
  import { copiedLink, linkMailOf, linkProblem } from '../contestantLinks';
  import { LINK_KEYS } from '../labels';
  import type { ContestantLinkMail } from '@openvaa/app-shared';
  import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ContestantLinkChoices } from '../contestantLinks';
  import type { ContestantLinkDialogProps } from './ContestantLinkDialog.type';

  let { type, onSent }: ContestantLinkDialogProps = $props();

  const { t } = getAppContext();

  const uid = $props.id();

  let dialog = $state<AdminDialog | undefined>();
  let contestant = $state.raw({ id: '', name: '' });
  let choices = $state.raw<ContestantLinkChoices | null>(null);
  let pending = $state(false);
  let problem = $state<TranslationKey | null>(null);
  let copied = $state.raw<{ mail: ContestantLinkMail; link: string } | null>(null);
  /** Counts the dialog's closes, so an answer that comes after one is recognised as stale. */
  let opening = 0;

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
    const answer = await post('getLinkChoices', {});
    if (!answer) return;
    if (answer.result?.type === 'success') choices = answer.result.data?.choices as ContestantLinkChoices;
    else problem = linkProblem(answer.result);
  }

  /** Post an action on the contestant. Undefined when the dialog was closed before the answer came. */
  async function post(action: string, fields: Record<string, string>) {
    const askedIn = opening;
    problem = null;
    const result = await postAction(action, { entityType: type, entityId: contestant.id, ...fields });
    return askedIn === opening ? { result } : undefined;
  }

  async function run(action: 'sendLink' | 'copyLink', target: ContestantLinkTarget): Promise<void> {
    if (pending) return;
    pending = true;
    copied = null;
    const answer = await post(action, target);
    if (!answer) return;
    pending = false;
    const mail = linkMailOf(target);
    if (action === 'copyLink') {
      const link = copiedLink(answer.result);
      if ('link' in link) copied = { mail, link: link.link };
      else problem = link.problem;
    } else if (answer.result?.type === 'success') {
      dialog?.closeModal();
      onSent(`${contestant.name}: ${t(LINK_KEYS[mail].sent)}`);
    } else {
      problem = linkProblem(answer.result);
    }
  }

  function handleClose(): void {
    opening += 1;
    pending = false;
    copied = null;
    problem = null;
  }
</script>

<!-- bind: keep — dialog is a $state single ref; read in open() -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.contestants.links.title', { name: contestant.name })}
  error={problem ? t(problem) : undefined}
  onClose={handleClose}
  data-testid="admin-contestants-links-dialog">
  <div class="gap-md flex flex-col">
    {#if choices === null}
      {#if !problem}<Loading />{/if}
    {:else if !choices.contestantApp}
      <p data-testid="admin-contestants-links-no-app">{t('adminApp.contestants.links.noContestantApp')}</p>
    {:else if recipients.length === 0}
      <p data-testid="admin-contestants-links-none">{t('adminApp.contestants.links.none')}</p>
    {:else}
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
                disabled={pending}
                onclick={() => run('sendLink', target)}
                data-testid="admin-contestants-links-send-{mail}" />
              <Button
                type="button"
                text={t(LINK_KEYS[mail].copy)}
                class="w-auto"
                disabled={pending}
                onclick={() => run('copyLink', target)}
                data-testid="admin-contestants-links-copy-{mail}" />
            </div>
          {/each}
        </div>
      {/each}
    {/if}
    {#if copied}
      <p id="{uid}-warning">{t(LINK_KEYS[copied.mail].warning, { contestant: contestant.name })}</p>
      <CopyableValue
        label={t(LINK_KEYS[copied.mail].label)}
        value={copied.link}
        copiedText={t('adminApp.contestants.notices.linkCopied')}
        aria-describedby="{uid}-warning"
        data-testid="admin-contestants-links-copied" />
    {/if}
  </div>
  {#snippet actions()}
    <Button
      type="button"
      text={t('common.close')}
      onclick={() => dialog?.closeModal()}
      data-testid="admin-contestants-links-close" />
  {/snippet}
</AdminDialog>
