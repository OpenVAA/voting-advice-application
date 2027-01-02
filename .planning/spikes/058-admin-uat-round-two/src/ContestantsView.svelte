<!--@component The candidates, or the parties. -->
<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import { data } from './data.svelte';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import Portrait from './Portrait.svelte';
  import type { Contestant, Party } from './data.svelte';
  import type { Go } from './guard.svelte';
  import type { Bulk, Column, Item } from './types';

  let { go, kind }: { go: Go; kind: 'candidates' | 'parties' } = $props();

  const ACCOUNT = {
    in: { icon: 'login', text: 'Has signed in' },
    invited: { icon: 'mail', text: 'Invited' },
    none: { icon: 'uncheckAll', text: 'No account' }
  } as const;
  type Row = Contestant | Party;
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });

  const account: Column<Row> = { id: 'account', header: 'Account', cell: accountCell, value: (c) => c.account, words: (a) => ACCOUNT[a as Contestant['account']].text, filter: 'choice', hideBelow: 'sm' };
  const confirmed: Column<Row> = { id: 'confirmed', header: 'Confirmed', cell: confirmedCell, value: (c) => (c.confirmed ? 'yes' : 'no'), words: (v) => (v === 'yes' ? 'Confirmed' : 'Not confirmed'), filter: 'choice' };
  const answers: Column<Row> = { id: 'answered', header: 'Answers', cell: answeredCell, value: (c) => c.answered, end: true, hideBelow: 'md' };
  const candidates: Array<Column<Contestant>> = [
    { id: 'portrait', header: 'Portrait', cell: portraitCell, value: (c) => (c.portrait ? 'yes' : ''), bare: true },
    { id: 'name', header: 'Name', cell: nameCell, value: (c) => c.name, filter: 'text', main: true },
    { id: 'number', header: 'Number', cell: numberCell, value: (c) => c.number, end: true, hideBelow: 'sm' },
    { id: 'party', header: 'Party', cell: partyCell, value: (c) => c.party, filter: 'choice', hideBelow: 'sm' },
    { id: 'district', header: 'Constituency', cell: districtCell, value: (c) => c.district, filter: 'choice', hideBelow: 'md' },
    answers as Column<Contestant>,
    { id: 'email', header: 'Email', cell: emailCell, value: (c) => c.email, filter: 'text', hideBelow: 'lg' },
    account as Column<Contestant>,
    confirmed as Column<Contestant>
  ];
  const parties: Array<Column<Party>> = [
    { id: 'logo', header: 'Logo', cell: logoCell, value: (p) => p.short, bare: true },
    { id: 'name', header: 'Name', cell: partyNameCell, value: (p) => p.name, filter: 'text', main: true },
    { id: 'short', header: 'Abbreviation', cell: shortCell, value: (p) => p.short, hideBelow: 'sm' },
    { id: 'candidates', header: 'Candidates', cell: countCell, value: (p) => p.candidates, end: true, hideBelow: 'sm' },
    answers as Column<Party>,
    account as Column<Party>,
    confirmed as Column<Party>
  ];
  const actions = (open: () => void): Array<Item> => [
    { label: 'Open', icon: 'candidate', run: open },
    { label: 'Copy a sign-in link', icon: 'login', run: () => say('Link copied.') },
    { label: 'Delete…', icon: 'trash', danger: true, line: true, run: () => say('A confirmation would open here.') }
  ];
  const bulk: Array<Bulk> = [
    { label: 'Write an email', icon: 'mail', run: (ids) => say(`A mail to ${ids.length} would open here.`) },
    { label: 'Delete…', icon: 'trash', danger: true, run: (ids) => say(`A confirmation to delete ${ids.length} would open here.`) }
  ];
  const TOOLS = [
    { label: 'Export', icon: 'download', run: () => say('The export would open here.') },
    { label: 'Import', icon: 'upload', run: () => say('The import would open here.') },
    { label: 'Add test candidates and parties', icon: 'previewProfile', run: () => go('try') }
  ] as const;
</script>

{#snippet add(text: string)}<Button variant="main" class="w-auto" icon="add" iconPos="left" {text} onclick={() => say('The new page would open here.')} />{/snippet}
{#snippet message()}<StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />{/snippet}
{#snippet portraitCell(c: Contestant)}<Portrait name={c.name} color={c.portrait} src={c.picture} />{/snippet}
{#snippet logoCell(p: Party)}<Portrait name={p.name} color={p.color} initials={p.short} src={p.picture} />{/snippet}
{#snippet nameCell(c: Contestant)}<div><button class="name" onclick={() => go('contestant', c.id)}>{c.name}</button>{#if c.test}<span class="test-mark">Test</span>{/if}</div>{/snippet}
{#snippet partyNameCell(p: Party)}<div><button class="name" onclick={() => go('party', p.id)}>{p.name}</button>{#if p.test}<span class="test-mark">Test</span>{/if}</div>{/snippet}
{#snippet numberCell(c: Contestant)}{c.number}{/snippet}
{#snippet partyCell(c: Contestant)}{c.party}{/snippet}
{#snippet districtCell(c: Contestant)}{c.district}{/snippet}
{#snippet shortCell(p: Party)}{p.short}{/snippet}
{#snippet countCell(p: Party)}{p.candidates}{/snippet}
{#snippet answeredCell(c: Row)}{c.answered} / 26{/snippet}
{#snippet emailCell(c: Contestant)}{c.email}{/snippet}
{#snippet accountCell(c: Row)}<Adaptive icon={ACCOUNT[c.account].icon} text={ACCOUNT[c.account].text} />{/snippet}
{#snippet confirmedCell(c: Row)}<Adaptive icon={c.confirmed ? 'check' : 'warning'} text={c.confirmed ? 'Confirmed' : 'Not confirmed'} tone={c.confirmed ? 'quiet' : 'warning'} />{/snippet}

{#if kind === 'candidates'}
  <Page
    view="contestants"
    back={{ label: 'Home', run: () => go('home') }}
    title="Candidates"
    intro="Find a candidate, see the state of their account and help them sign in."
    tools={[{ label: 'Compare with the official list', icon: 'checkAll', run: () => say('The official candidate list would open here.') }, ...TOOLS]}>
    {#snippet actions()}{@render add('Add candidate')}{/snippet}
    <div class="wide flow">
      {@render message()}
      <DataTable label="Candidates" noun={['candidate', 'candidates']} rows={data.contestants} rowId={(c) => c.id} rowName={(c) => c.name} columns={candidates} actions={(c) => actions(() => go('contestant', c.id))} {bulk} slow />
    </div>
  </Page>
{:else}
  <Page view="parties" back={{ label: 'Home', run: () => go('home') }} title="Parties" intro="Find a party, see the state of its account and help its editors sign in." tools={TOOLS}>
    {#snippet actions()}{@render add('Add party')}{/snippet}
    <div class="wide flow">
      {@render message()}
      <DataTable label="Parties" noun={['party', 'parties']} rows={data.parties} rowId={(p) => p.id} rowName={(p) => p.name} columns={parties} actions={(p) => actions(() => go('party', p.id))} {bulk} />
    </div>
  </Page>
{/if}
