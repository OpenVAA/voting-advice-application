<!--@component

# Contestant link buttons

The two buttons of one kind of link to the Contestant App, a password reset link or a sign-in link: one mails it, by the page's `sendLink` action, the other copies it, in a `CopyLinkDialog`. Each is named by what the recipient gets.

### Properties

- `entityType`: the contestant's type.
- `target`: the account (`{ userId, mail }`, with the kind of link) or the invitation (`{ invitationId }`) the link is for.
- `contestantName`: the contestant's name, which the copy warning names.
- `noLinkReasonId`: the id of the visible sentence that says why no link can be made; while it is set, both buttons are disabled and described by it.
- `submit`: the enhance callback of the send form.
- `testIdPrefix`: the prefix of the buttons' test ids.

### Usage

```tsx
<ContestantLinkButtons entityType="candidate" target={{ userId, mail: 'recovery' }} contestantName="Anna Aalto" {submit} testIdPrefix="admin-contestant" />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { enhance } from '$app/forms';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import { linkMailOf } from '../contestantLinks';
  import { LINK_KEYS } from '../labels';
  import type { ContestantLinkButtonsProps } from './ContestantLinkButtons.type';

  let { entityType, target, contestantName, noLinkReasonId, submit, testIdPrefix }: ContestantLinkButtonsProps =
    $props();

  const { t } = getAppContext();

  const mail = $derived(linkMailOf(target));
  const suffix = $derived(mail === 'recovery' ? 'reset' : 'link');
</script>

<form method="POST" action="?/sendLink" use:enhance={submit}>
  {#each Object.entries(target) as [name, value] (name)}
    <input type="hidden" {name} {value} />
  {/each}
  <Button
    type="submit"
    text={t(LINK_KEYS[mail].send)}
    disabled={!!noLinkReasonId}
    disabledReasonId={noLinkReasonId}
    class="w-auto"
    data-testid="{testIdPrefix}-send-{suffix}" />
</form>
<CopyLinkDialog {entityType} {target} {contestantName} {noLinkReasonId} data-testid="{testIdPrefix}-copy-{suffix}" />
