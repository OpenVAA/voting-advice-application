<!--@component Both apps while they are closed, and candidates and parties made up for trying them. -->
<script lang="ts">
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { bed } from './bed.svelte';
  import { data, DISTRICTS, testWords } from './data.svelte';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import Portrait from './Portrait.svelte';
  import type { Contestant, Party } from './data.svelte';
  import type { Go } from './guard.svelte';
  import type { Column, Item } from './types';

  let { go }: { go: Go } = $props();
  type Row = Contestant | Party;
  const ANSWERS = [
    { id: 'some', label: 'Most answer all, some leave questions out' },
    { id: 'all', label: 'Everybody answers every question' },
    { id: 'none', label: 'Nobody has answered yet' }
  ];
  const forVoters = $derived(['both', 'voters'].includes(bed.knobs.access));
  const forCandidates = $derived(['both', 'candidates'].includes(bed.knobs.access));
  const isParty = (r: Row): r is Party => 'short' in r;

  let adding: AdminDialog | undefined = $state();
  let signingIn: AdminDialog | undefined = $state();
  let removing: ConfirmDialog | undefined = $state();
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });

  let parties = $state<number | undefined>(4);
  let each = $state<number | undefined>(3);
  let answers = $state('some');
  let fields = $state<Array<Input>>([]);
  let whom = $state('');

  function add() {
    if (fields.some((f) => !f.checkValidity())) return false;
    data.addTests(parties ?? 0, each ?? 0, answers as 'some');
    say(`Added ${data.testText}.`);
  }
  const named = (r: Row) => (isParty(r) ? r.name : r.name.split(', ').reverse().join(' '));
  function signIn(r: Row) {
    whom = named(r);
    signingIn?.openModal();
  }
  const columns: Array<Column<Row>> = [
    { id: 'picture', header: 'Picture', cell: pictureCell, value: () => '', bare: true },
    { id: 'name', header: 'Name', cell: nameCell, value: (r) => r.name, filter: 'text', main: true },
    { id: 'party', header: 'Party', cell: partyCell, value: (r) => (isParty(r) ? '' : r.party), hideBelow: 'md' },
    { id: 'district', header: 'Constituency', cell: districtCell, value: (r) => (isParty(r) ? '' : r.district), filter: 'choice', hideBelow: 'sm' },
    { id: 'answered', header: 'Answers', cell: answeredCell, value: (r) => r.answered, end: true, hideBelow: 'sm' },
    { id: 'use', header: 'Candidate App', cell: useCell, value: () => '' }
  ];
  const actions = (r: Row): Array<Item> => [
    { label: 'Open its page', icon: 'candidate', run: () => go(isParty(r) ? 'party' : 'contestant', r.id) },
    { label: 'Open as administrator', icon: 'previewProfile', run: () => say(`The Candidate App would open on ${named(r)}, with you as an administrator.`) }
  ];
</script>

{#snippet pictureCell(r: Row)}{#if isParty(r)}<Portrait name={r.name} color={r.color} initials={r.short} />{:else}<Portrait name={r.name} color={r.portrait} />{/if}{/snippet}
{#snippet nameCell(r: Row)}{r.name}{/snippet}
{#snippet partyCell(r: Row)}{isParty(r) ? '' : r.party}{/snippet}
{#snippet districtCell(r: Row)}{isParty(r) ? 'All' : r.district}{/snippet}
{#snippet answeredCell(r: Row)}{r.answered} / 26{/snippet}
{#snippet useCell(r: Row)}<button class="text-button" aria-label="Sign in as {named(r)}" onclick={() => signIn(r)}>Sign in as</button>{/snippet}

<Page view="try" back={{ label: 'Home', run: () => go('home') }} title="Try the apps" intro="Use the apps as voters and candidates will, before they are open to them.">
  <div class="try-apps">
    <section class="try-part" aria-labelledby="try-voters">
      <h2 id="try-voters">Voter App</h2>
      <p>{forVoters ? 'Open to voters. Test candidates and parties don’t show in it any more, not even to you.' : 'Not open to voters. They see a notice, you see the whole app.'}</p>
      <Button class="w-auto" icon="show" iconPos="left" text="Open the Voter App" onclick={() => say('The Voter App would open here, signed in as you.')} />
    </section>
    <section class="try-part" aria-labelledby="try-candidates">
      <h2 id="try-candidates">Candidate App</h2>
      <p>{forCandidates ? 'Open to candidates.' : 'Not open to candidates.'} {data.tests.length ? 'Sign in as any test candidate or party in the list below.' : 'To sign in to it, add test candidates first.'}</p>
    </section>
  </div>
  <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
  <section class="try-made wide" aria-labelledby="try-made">
    <h2 id="try-made">Test candidates and parties</h2>
    {#if data.tests.length}
      <p>The project has {data.testText}. Voters never see them, and they are left out of counts, emails and exports.</p>
      <div class="row">
        <Button class="w-auto" icon="replay" iconPos="left" text="Make new ones…" onclick={() => adding?.openModal()} />
        <Button class="w-auto" icon="trash" iconPos="left" color="warning" text="Remove all…" onclick={() => removing?.openModal()} />
      </div>
    {:else}
      <p>Invented names, portraits and answers, already confirmed and nominated in every constituency. Voters never see them.</p>
      <Button variant="main" class="w-auto" icon="add" iconPos="left" text="Add test candidates and parties" onclick={() => adding?.openModal()} />
    {/if}
  </section>
  {#if data.tests.length}
    <div class="wide flow">
      <DataTable label="Test candidates and parties" noun={['test candidate or party', 'test candidates and parties']} rows={data.tests as Array<Row>} rowId={(r) => r.id} rowName={(r) => r.name} {columns} {actions} selects={false} />
    </div>
  {/if}
</Page>

<AdminDialog bind:this={adding} title={data.tests.length ? 'Make new test candidates and parties' : 'Add test candidates and parties'} confirmLabel={data.tests.length ? 'Replace' : 'Add'} onConfirm={add}>
  <div class="try-form">
    <Input bind:this={fields[0]} type="number" id="try-parties" label="Test parties" info="With 0, the project’s own parties nominate the candidates." min={0} max={20} step="1" bind:value={parties} />
    <Input bind:this={fields[1]} type="number" id="try-each" label="Candidates in each constituency" min={1} max={20} step="1" bind:value={each} />
    <Input type="select" id="try-answers" label="Their answers" options={ANSWERS} bind:value={answers} />
    <p role="status">This makes {testWords(parties ?? 0, (each ?? 0) * DISTRICTS.length)}.{#if data.tests.length}{' '}The {data.testText} there are now go, with what has been written for them.{/if}</p>
  </div>
</AdminDialog>
<AdminDialog bind:this={signingIn} title="Sign in as {whom}" confirmLabel="Copy the link" onConfirm={() => { say('Link copied.'); }}>
  <p>Open the link in a private window, another browser or your phone. In this browser it would sign you out of the Admin App.</p>
  <p>It works once, within an hour, also while the Candidate App is closed.</p>
</AdminDialog>
<ConfirmDialog bind:this={removing} destructive title="Remove the test candidates and parties?" confirmLabel="Remove all" onConfirm={() => { const text = data.testText; data.removeTests(); say(`Removed ${text}.`); }}><p>The {data.testText} are removed with their answers. The project’s own candidates and parties stay.</p></ConfirmDialog>
