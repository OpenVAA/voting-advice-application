<!--@component

# Contestant bulk actions

The selection bar of the contestant list: write a mail to the selected contestants, make registration codes for them, or announce their invitations by email.

- The rows of the page are selected in the table. When the search has more pages, every contestant it matches can be selected instead, which ticks the rows of the page as well; that selection ends when the search or the page changes, or when a row is ticked or unticked.
- When there are too many of them to list, only a mail can be written to them.
- A mail to every contestant the search matches goes to those it matches when the mail is sent.
- Codes and announcements are offered only for a way of registering that the project allows.

### Properties

- `type`: the contestants' type.
- `selection`: the rows selected on the page, made with `createRowSelection`.
- `query`, `total`: the list's address and how many contestants it matches.
- `modes`: the ways to register that the project allows for the type.
- `onDone`: called with the sentence that says what an action did.

### Usage

```tsx
<ContestantBulkActions type="candidate" {selection} {query} total={page.total} {modes} {onDone} />
```
-->

<script lang="ts">
  import { SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { goto } from '$app/navigation';
  import AnnounceDialog from './AnnounceDialog.svelte';
  import CodesDialog from './CodesDialog.svelte';
  import { actionProblem } from '../labels';
  import type { ContestantBulkActionsProps } from './ContestantBulkActions.type';

  let { type, selection, query, total, modes, onDone }: ContestantBulkActionsProps = $props();

  const { t, getRoute } = getAdminContext();

  const TEST_ID = 'admin-contestants-bulk';
  const COUNT_ID = `${TEST_ID}-count-text`;

  let codesDialog = $state<CodesDialog | undefined>();
  let announceDialog = $state<AnnounceDialog | undefined>();

  /** What the selection of every match was made for. It holds only while neither the list nor the ticked rows change. */
  let matched = $state.raw<{ query: string; ticked: string; ids: ReadonlyArray<string> | 'too-many' } | undefined>();
  let collecting = $state(false);
  let writing = $state(false);
  let problem = $state('');

  const ticked = $derived(selection.rows.map(({ id }) => id).join());
  const all = $derived(matched?.query === query && matched.ticked === ticked ? matched.ids : undefined);
  const ids = $derived(all === 'too-many' ? [] : (all ?? selection.rows.map(({ id }) => id)));
  const selected = $derived(all === 'too-many' ? total : ids.length);

  async function selectAll(): Promise<void> {
    if (collecting) return;
    collecting = true;
    problem = '';
    const asked = { query, ticked };
    const result = await postAction('collectContestants', { query });
    collecting = false;
    if (result?.type === 'success' && result.data) {
      if (query !== asked.query || ticked !== asked.ticked) return;
      selection.selectPage();
      matched = { query, ticked, ids: result.data.ids as Array<string> };
    } else if (result?.type === 'failure' && result.data?.reason === 'too-many') {
      selection.selectPage();
      matched = { query, ticked, ids: 'too-many' };
    } else problem = t(actionProblem(result));
  }

  /** Start a mail to the selection and open it. */
  async function writeMail(): Promise<void> {
    if (writing) return;
    writing = true;
    problem = '';
    const result = await postAction('writeMail', all ? { query } : { entityType: type, ids: JSON.stringify(ids) });
    writing = false;
    if (result?.type === 'success')
      return goto(getRoute.current({ route: 'AdminAppMailing', id: String(result.data?.id) }));
    problem = t(actionProblem(result));
  }

  function clear(): void {
    matched = undefined;
    selection.clear();
  }

  function done(message: string): void {
    clear();
    onDone(message);
  }
</script>

<SelectionBar
  label={t('adminApp.invitations.bulk.label')}
  count={problem ||
    (collecting
      ? t('adminApp.invitations.bulk.collecting')
      : t(all === 'too-many' ? 'adminApp.invitations.bulk.tooMany' : 'adminApp.invitations.bulk.selected', {
          count: selected
        }))}
  countId={COUNT_ID}
  testId={TEST_ID}>
  <Button
    type="button"
    class="w-auto"
    text={t('adminApp.invitations.bulk.clear')}
    disabled={selected === 0}
    disabledReasonId={COUNT_ID}
    onclick={clear}
    data-testid="{TEST_ID}-clear" />
  {#if all || total > selection.rows.length}
    <Button
      type="button"
      class="w-auto"
      text={t('adminApp.invitations.bulk.selectAll', { count: total })}
      disabled={collecting || !!all}
      disabledReasonId={COUNT_ID}
      onclick={selectAll}
      data-testid="{TEST_ID}-all" />
  {/if}
  <Button
    type="button"
    class="w-auto"
    text={t('adminApp.mailings.write')}
    disabled={selected === 0}
    disabledReasonId={COUNT_ID}
    loading={writing}
    onclick={writeMail}
    data-testid="{TEST_ID}-mail" />
  {#if modes.includes('code')}
    <Button
      type="button"
      class="w-auto"
      text={t('adminApp.invitations.codes.action')}
      disabled={ids.length === 0}
      disabledReasonId={COUNT_ID}
      onclick={() => codesDialog?.open()}
      data-testid="{TEST_ID}-codes" />
  {/if}
  {#if modes.includes('email')}
    <Button
      type="button"
      class="w-auto"
      text={t('adminApp.invitations.announce.action')}
      disabled={ids.length === 0}
      disabledReasonId={COUNT_ID}
      onclick={() => announceDialog?.open()}
      data-testid="{TEST_ID}-announce" />
  {/if}
</SelectionBar>

<!-- bind: keep — the dialogs are $state single refs; opened from the bar -->
<CodesDialog bind:this={codesDialog} {type} {ids} onDone={done} />
<AnnounceDialog bind:this={announceDialog} {type} {ids} onDone={done} />
