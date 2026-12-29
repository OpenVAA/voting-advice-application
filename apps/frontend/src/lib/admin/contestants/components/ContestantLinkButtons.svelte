<!--@component

# Contestant link buttons

The two buttons of one kind of link to the Contestant App, a password reset link or a sign-in link: one mails it, the other copies it, in a `CopyLinkDialog`. Each is named by what the recipient gets.

### Properties

- `contestant`: the contestant's type and id.
- `target`: the account (`{ userId, mail }`, with the kind of link) or the invitation (`{ invitationId }`) the link is for.
- `contestantName`: the contestant's name, which the copy warning names.
- `noLinkReasonId`: the id of the visible sentence that says why no link can be made; while it is set, both buttons are disabled and described by it.
- `send`: gives the send form its Command and the page the outcome.
- `testIdPrefix`: the prefix of the buttons' test ids.

### Usage

```tsx
<ContestantLinkButtons {contestant} target={{ userId, mail: 'recovery' }} contestantName="Anna Aalto" {send} testIdPrefix="admin-contestant" />
```
-->

<script lang="ts">
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import { linkMailOf } from '../contestantLinks';
  import { LINK_KEYS } from '../labels';
  import type { ContestantLinkButtonsProps } from './ContestantLinkButtons.type';

  let { contestant, target, contestantName, noLinkReasonId, send, testIdPrefix }: ContestantLinkButtonsProps = $props();

  // `t`, `track` and `commands` are stable references.
  const { t, track, commands } = getAdminContext();

  const mail = $derived(linkMailOf(target));
  const suffix = $derived(mail === 'recovery' ? 'reset' : 'link');
</script>

<form
  method="POST"
  use:commandForm={send(
    'sendLink',
    () => commands.sendLink({ contestant, target }),
    ({ mail: sent }) => {
      track('adminContestants_linkMade', { entityType: contestant.type, mail: sent, action: 'send' });
      return { key: LINK_KEYS[sent].sent };
    }
  )}>
  <Button
    type="submit"
    text={t(LINK_KEYS[mail].send)}
    disabled={!!noLinkReasonId}
    disabledReasonId={noLinkReasonId}
    class="w-auto"
    data-testid="{testIdPrefix}-send-{suffix}" />
</form>
<CopyLinkDialog {contestant} {target} {contestantName} {noLinkReasonId} data-testid="{testIdPrefix}-copy-{suffix}" />
