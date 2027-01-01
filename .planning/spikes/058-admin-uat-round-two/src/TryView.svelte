<!--@component Both apps while they are closed, and candidates and parties made up for trying them. -->
<script lang="ts">
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input, RadioGroup } from '#lib/components/input/index.ts';
  import { bed } from './bed.svelte';
  import { data, DISTRICTS, testWords } from './data.svelte';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import Portrait from './Portrait.svelte';
  import type { Contestant, Filled, Party } from './data.svelte';
  import type { Go } from './guard.svelte';
  import type { Column, Item } from './types';

  let { go }: { go: Go } = $props();
  type Row = Contestant | Party;
  const ANSWERS = [
    { value: 'some', label: 'Most answer all, some leave questions out' },
    { value: 'all', label: 'Everybody answers every question' },
    { value: 'none', label: 'Nobody has answered yet' }
  ];
  const FILLED: Array<{ value: Filled; label: string }> = [
    { value: 'nothing', label: 'Nothing but a name' },
    { value: 'basic', label: 'Basic information' },
    { value: 'nominations', label: 'Basic information and nominations' },
    { value: 'most', label: 'The same, and most answers' },
    { value: 'all', label: 'The same, and every answer' }
  ];
  const forVoters = $derived(['both', 'voters'].includes(bed.knobs.access));
  const maintenance = $derived(bed.knobs.access === 'maintenance');
  const forCandidates = $derived(['both', 'candidates'].includes(bed.knobs.access));
  const isParty = (r: Row): r is Party => 'short' in r;

  let adding: AdminDialog | undefined = $state();
  let addingOne: AdminDialog | undefined = $state();
  let signingIn: AdminDialog | undefined = $state();
  let removing: ConfirmDialog | undefined = $state();
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });

  let parties = $state<number | undefined>(4);
  let each = $state<number | undefined>(3);
  let answers = $state('some');
  let fields = $state<Array<Input>>([]);
  let kind = $state<'candidate' | 'party'>('candidate');
  let filled = $state<Filled>('nothing');
  let whom = $state('');

  function add() {
    if (fields.some((f) => !f.checkValidity())) return false;
    data.addTests(parties ?? 0, each ?? 0, answers as 'some');
    say(`Added ${testWords(parties ?? 0, (each ?? 0) * DISTRICTS.length)}.`);
  }
  function addOne() {
    say(`Added ${named(data.addTest(kind, filled))}. Sign in from the list below.`);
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
    { id: 'district', header: 'Constituency', cell: districtCell, value: (r) => (isParty(r) ? '' : r.district || 'Not nominated'), filter: 'choice', hideBelow: 'sm' },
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
{#snippet districtCell(r: Row)}{isParty(r) ? '' : r.district || 'Not nominated'}{/snippet}
{#snippet answeredCell(r: Row)}{r.answered} / 26{/snippet}
{#snippet useCell(r: Row)}<button class="text-button" aria-label="Sign in as {named(r)}" onclick={() => signIn(r)}>Sign in as</button>{/snippet}

<Page view="try" back={{ label: 'Home', run: () => go('home') }} title="Try the apps" intro="Use the apps as voters and candidates will, before they are open to them.">
  <div class="try-apps">
    <section class="try-part" aria-labelledby="try-voters">
      <h2 id="try-voters">Voter App</h2>
      <p>{maintenance ? 'Under maintenance. Voters see a notice, you see the whole app.' : forVoters ? 'Open to voters. Test candidates and parties don’t show in it any more, not even to you.' : 'Not open to voters. They see a notice, you see the whole app.'}</p>
      <Button class="w-auto" icon="show" iconPos="left" text="Open the Voter App" onclick={() => say('The Voter App would open here, signed in as you.')} />
      <Button class="w-auto" icon="add" iconPos="left" text="Add multiple test candidates and parties" onclick={() => adding?.openModal()} />
    </section>
    <section class="try-part" aria-labelledby="try-candidates">
      <h2 id="try-candidates">Candidate App</h2>
      <p>{maintenance ? 'Under maintenance, except to you and the test candidates.' : forCandidates ? 'Open to candidates.' : 'Not open to candidates.'} {data.tests.length ? 'Sign in as any test candidate or party in the list below.' : 'To sign in to it, add a test candidate or party first.'}</p>
      <Button class="w-auto" icon="add" iconPos="left" text="Add a single candidate or party" onclick={() => addingOne?.openModal()} />
    </section>
  </div>
  <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
  <section class="try-made wide" aria-labelledby="try-made">
    <h2 id="try-made">Test candidates and parties</h2>
    {#if data.tests.length}
      <p>The project has {data.testText}. Voters and the project’s own candidates and parties never see them, and they are left out of counts, emails and exports.</p>
      <Button class="w-auto" icon="trash" iconPos="left" color="warning" text="Remove all…" onclick={() => removing?.openModal()} />
    {:else}
      <p>None yet. Those you add get invented names, portraits and answers. Voters and the project’s own candidates and parties never see them.</p>
    {/if}
  </section>
  {#if data.tests.length}
    <div class="wide flow">
      <DataTable label="Test candidates and parties" noun={['test candidate or party', 'test candidates and parties']} rows={data.tests as Array<Row>} rowId={(r) => r.id} rowName={(r) => r.name} {columns} {actions} selects={false} />
    </div>
  {/if}
</Page>

<AdminDialog bind:this={adding} title="Add multiple test candidates and parties" confirmLabel="Add" onConfirm={add}>
  <div class="try-form">
    <Input bind:this={fields[0]} type="number" id="try-parties" label="Test parties" info="With 0, the project’s own parties nominate the candidates." min={0} max={20} step="1" bind:value={parties} />
    <Input bind:this={fields[1]} type="number" id="try-each" label="Candidates in each constituency" min={1} max={20} step="1" bind:value={each} />
    <RadioGroup id="try-answers" legend="Their answers" name="try-answers" options={ANSWERS} bind:selected={answers} />
    <p role="status">This adds {testWords(parties ?? 0, (each ?? 0) * DISTRICTS.length)}.</p>
  </div>
</AdminDialog>
<AdminDialog bind:this={addingOne} title="Add a single candidate or party" confirmLabel="Add" onConfirm={addOne}>
  <div class="try-form">
    <RadioGroup id="try-kind" legend="Add" name="try-kind" options={[{ value: 'candidate', label: 'A candidate' }, { value: 'party', label: 'A party' }]} bind:selected={kind} />
    <RadioGroup id="try-filled" legend="Filled in" name="try-filled" options={FILLED} bind:selected={filled} />
    <p>What you leave out is yours to fill in in the Candidate App. Only those with nominations show in the Voter App.</p>
  </div>
</AdminDialog>
<AdminDialog bind:this={signingIn} title="Sign in as {whom}" confirmLabel="Copy the link" onConfirm={() => { say('Link copied.'); }}>
  <p>Open the link in a private window, another browser or your phone. In this browser it would sign you out of the Admin App.</p>
  <p>It works once, within an hour, also while the Candidate App is closed.</p>
</AdminDialog>
<ConfirmDialog bind:this={removing} destructive title="Remove the test candidates and parties?" confirmLabel="Remove all" onConfirm={() => { const text = data.testText; data.removeTests(); say(`Removed ${text}.`); }}><p>The {data.testText} are removed with their answers. The project’s own candidates and parties stay.</p></ConfirmDialog>
