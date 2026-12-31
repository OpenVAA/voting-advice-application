<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Tabs } from '#lib/components/tabs/index.ts';
  import Adaptive from './Adaptive.svelte';
  import { bed } from './bed.svelte';
  import { data } from './data.svelte';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import Portrait from './Portrait.svelte';
  import Waiting from './Waiting.svelte';
  import type { Contestant, Party } from './data.svelte';
  import type { Go } from './guard.svelte';
  import type { Bulk, Column, Item } from './types';

  let { go, kind }: { go: Go; /** The tab it opens on. */ kind: string } = $props();

  const ACCOUNT = {
    in: { icon: 'login', text: 'Has signed in' },
    invited: { icon: 'mail', text: 'Invited' },
    none: { icon: 'uncheckAll', text: 'No account' }
  } as const;
  type Row = Contestant | Party;
  const TABS = [{ id: 'candidates', label: 'Candidates' }, { id: 'parties', label: 'Parties' }];
  // svelte-ignore state_referenced_locally
  let tab = $state(kind);
  /** The type whose rows are on screen, which follows the tab when its data has come. */
  // svelte-ignore state_referenced_locally
  let loaded = $state(kind);
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });

  $effect(() => {
    if (tab === loaded) return;
    const next = tab;
    const timer = setTimeout(() => (loaded = next), Number(bed.knobs.speed));
    return () => clearTimeout(timer);
  });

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
</script>

{#snippet portraitCell(c: Contestant)}<Portrait name={c.name} color={c.portrait} src={c.picture} />{/snippet}
{#snippet logoCell(p: Party)}<Portrait name={p.name} color={p.color} initials={p.short} src={p.picture} />{/snippet}
{#snippet nameCell(c: Contestant)}<button class="name" onclick={() => go('contestant', c.id)}>{c.name}</button>{/snippet}
{#snippet partyNameCell(p: Party)}<button class="name" onclick={() => go('party', p.id)}>{p.name}</button>{/snippet}
{#snippet numberCell(c: Contestant)}{c.number}{/snippet}
{#snippet partyCell(c: Contestant)}{c.party}{/snippet}
{#snippet districtCell(c: Contestant)}{c.district}{/snippet}
{#snippet shortCell(p: Party)}{p.short}{/snippet}
{#snippet countCell(p: Party)}{p.candidates}{/snippet}
{#snippet answeredCell(c: Row)}{c.answered} / 26{/snippet}
{#snippet emailCell(c: Contestant)}{c.email}{/snippet}
{#snippet accountCell(c: Row)}<Adaptive icon={ACCOUNT[c.account].icon} text={ACCOUNT[c.account].text} />{/snippet}
{#snippet confirmedCell(c: Row)}<Adaptive icon={c.confirmed ? 'check' : 'warning'} text={c.confirmed ? 'Confirmed' : 'Not confirmed'} tone={c.confirmed ? 'quiet' : 'warning'} />{/snippet}

<Page
  back={{ label: 'Home', run: () => go('home') }}
  title="Candidates and parties"
  intro="Find a candidate or a party, see the state of their account and help them sign in."
  tools={[
    { label: 'Compare with the official list', icon: 'checkAll', run: () => say('The official candidate list would open here.') },
    { label: 'Export', icon: 'download', run: () => say('The export would open here.') },
    { label: 'Import', icon: 'upload', run: () => say('The import would open here.') }
  ]}>
  {#snippet actions()}
    <Button variant="main" class="w-auto" icon="add" iconPos="left" text={tab === 'parties' ? 'Add party' : 'Add candidate'} onclick={() => say('The new page would open here.')} />
  {/snippet}
  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    <Tabs id="kinds" tabs={TABS} bind:activeTab={tab} aria-label="Candidates or parties" class="kind-tabs" />
    <div id="kinds-panel" class="kind-panel" role="tabpanel" aria-label={TABS.find((x) => x.id === tab)?.label}>
      <Waiting waiting={tab !== loaded}>
        {#if loaded === 'candidates'}
          <DataTable label="Candidates" noun={['candidate', 'candidates']} rows={data.contestants} rowId={(c) => c.id} rowName={(c) => c.name} columns={candidates} actions={(c) => actions(() => go('contestant', c.id))} {bulk} />
        {:else}
          <DataTable label="Parties" noun={['party', 'parties']} rows={data.parties} rowId={(p) => p.id} rowName={(p) => p.name} columns={parties} actions={(p) => actions(() => go('party', p.id))} {bulk} />
        {/if}
      </Waiting>
    </div>
  </div>
</Page>
