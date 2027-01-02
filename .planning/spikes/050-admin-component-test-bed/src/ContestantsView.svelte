<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import { bed } from './bed.svelte';
  import { data } from './data.svelte';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import type { Contestant } from './data.svelte';
  import type { Bulk, Column, Item } from './types';

  const ACCOUNT = {
    in: { icon: 'login', text: 'Has signed in' },
    invited: { icon: 'mail', text: 'Invited' },
    none: { icon: 'uncheckAll', text: 'No account' }
  } as const;
  let done = $state<{ text: string }>();
  const people = (n: number) => (n === 1 ? '1 candidate' : `${n} candidates`);
  const say = (text: string) => (done = { text });

  function confirm(ids: Array<string>, on: boolean) {
    for (const c of data.contestants) if (ids.includes(c.id)) c.confirmed = on;
    say(`${people(ids.length)} ${on ? 'confirmed' : 'no longer confirmed'}.`);
  }
  function invite(ids: Array<string>) {
    const open = data.contestants.filter((c) => ids.includes(c.id) && c.account === 'none');
    for (const c of open) c.account = 'invited';
    say(`${people(open.length)} invited.${ids.length > open.length ? ` ${people(ids.length - open.length)} had an invitation or an account already.` : ''}`);
  }

  const columns: Array<Column<Contestant>> = [
    { id: 'name', header: 'Name', cell: nameCell, value: (c) => c.name, filter: 'text', main: true },
    { id: 'number', header: 'Number', cell: numberCell, value: (c) => c.number, end: true, hideBelow: 'sm' },
    { id: 'party', header: 'Party', cell: partyCell, value: (c) => c.party, filter: 'choice', hideBelow: 'sm' },
    { id: 'district', header: 'Constituency', cell: districtCell, value: (c) => c.district, filter: 'choice', hideBelow: 'md' },
    { id: 'answered', header: 'Answers', cell: answeredCell, value: (c) => c.answered, end: true, hideBelow: 'md' },
    { id: 'email', header: 'Email', cell: emailCell, value: (c) => c.email, filter: 'text', hideBelow: 'lg' },
    { id: 'account', header: 'Account', cell: accountCell, value: (c) => c.account, words: (a) => ACCOUNT[a as Contestant['account']].text, filter: 'choice' },
    { id: 'confirmed', header: 'Confirmed', cell: confirmedCell, value: (c) => (c.confirmed ? 'yes' : 'no'), words: (v) => (v === 'yes' ? 'Confirmed' : 'Not confirmed'), filter: 'choice' }
  ];
  const rowActions = (c: Contestant): Array<Item> => [
    { label: 'Open', icon: 'candidate', run: () => say(`The page of ${c.name} would open here.`) },
    { label: 'Copy a sign-in link', icon: 'login', run: () => say('Link copied.') },
    { label: 'Send an invitation', icon: 'mail', disabled: c.account !== 'none', run: () => invite([c.id]) },
    { label: c.confirmed ? 'Remove the confirmation' : 'Confirm', icon: c.confirmed ? 'close' : 'check', run: () => confirm([c.id], !c.confirmed) },
    { label: 'Delete…', icon: 'trash', danger: true, line: true, run: () => say('A confirmation would open here.') }
  ];
  const bulk: Array<Bulk> = [
    { label: 'Write an email', icon: 'mail', run: (ids) => say(`A mail to ${people(ids.length)} would open here.`) },
    { label: 'Send invitations', icon: 'share', run: invite },
    { label: 'Confirm', icon: 'check', run: (ids) => confirm(ids, true) },
    { label: 'Delete…', icon: 'trash', danger: true, run: (ids) => say(`A confirmation to delete ${people(ids.length)} would open here.`) }
  ];
</script>

{#snippet nameCell(c: Contestant)}<button class="name" onclick={() => say(`The page of ${c.name} would open here.`)}>{c.name}</button>{/snippet}
{#snippet numberCell(c: Contestant)}{c.number}{/snippet}
{#snippet partyCell(c: Contestant)}{c.party}{/snippet}
{#snippet districtCell(c: Contestant)}{c.district}{/snippet}
{#snippet answeredCell(c: Contestant)}{c.answered} / 26{/snippet}
{#snippet emailCell(c: Contestant)}{c.email}{/snippet}
{#snippet accountCell(c: Contestant)}<Adaptive icon={ACCOUNT[c.account].icon} text={ACCOUNT[c.account].text} mode={bed.knobs.indicators} />{/snippet}
{#snippet confirmedCell(c: Contestant)}
  <Adaptive icon={c.confirmed ? 'check' : 'warning'} text={c.confirmed ? 'Confirmed' : 'Not confirmed'} tone={c.confirmed ? 'quiet' : 'warning'} mode={bed.knobs.indicators} />
{/snippet}

<Page
  title="Candidates"
  intro="Find a candidate, see the state of their account and help them sign in."
  tools={[
    { label: 'Export candidates', icon: 'download', run: () => say('The export would open here.') },
    { label: 'Import candidates', icon: 'upload', run: () => say('The import would open here.') }
  ]}>
  {#snippet actions()}
    <Button variant="main" class="w-auto" icon="addToList" iconPos="left" text="Add candidate" onclick={() => say('The new candidate’s page would open here.')} />
  {/snippet}
  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    <DataTable label="Candidates" noun={['candidate', 'candidates']} rows={data.contestants} rowId={(c) => c.id} rowName={(c) => c.name} {columns} actions={rowActions} {bulk} />
  </div>
</Page>
