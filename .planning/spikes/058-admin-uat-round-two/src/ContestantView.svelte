<script lang="ts">
  import { untrack } from 'svelte';
  import { Input } from '#lib/components/input/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { data } from './data.svelte';
  import { Form } from './guard.svelte';
  import Page from './Page.svelte';
  import { bed } from './bed.svelte';
  import PictureField from './PictureField.svelte';
  import { samplePortrait } from './picture';
  import SaveBar from './SaveBar.svelte';
  import SectionTabs from './SectionTabs.svelte';
  import Toggle from './Toggle.svelte';
  import type { Go } from './guard.svelte';

  let { id, go }: { id: string; go: Go } = $props();
  const c = untrack(() => data.contestants.find((x) => x.id === id) ?? data.contestants[0]);
  const [last, first] = c.name.split(', ');
  const full = `${first} ${last}`;
  c.picture ??= samplePortrait(c.portrait ?? '#5b5f97');
  const form = new Form(
    { picture: c.picture, first, last, profession: 'Teacher', confirmed: c.confirmed, symbol: c.symbol, nominationConfirmed: c.nominationConfirmed },
    (d) => Object.assign(c, { picture: d.picture, name: `${d.last}, ${d.first}`, confirmed: d.confirmed, symbol: d.symbol, nominationConfirmed: d.nominationConfirmed }),
    (d) => (d.last.trim() ? [] : [{ fieldId: 'person-last', message: 'Write the last name', tab: 'details' }])
  );
  let tab = $state('details');
  let parts: SectionTabs | undefined = $state();
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });
  const ACCOUNT = { in: 'Has signed in with this address.', invited: 'Invited, has not signed in yet.', none: 'Has no account yet.' };
</script>

{#snippet details()}
  <PictureField id="person-portrait" label="Portrait" tools={bed.knobs.portrait === 'crop' ? ['rotate', 'crop'] : ['rotate']} bind:value={form.draft.picture} />
  <Input type="text" commitOn="input" id="person-first" label="First name" bind:value={form.draft.first} />
  <Input type="text" commitOn="input" id="person-last" label="Last name" required bind:value={form.draft.last} error={form.problems[0]?.message} />
  <Input type="text" commitOn="input" id="person-profession" label="Profession" bind:value={form.draft.profession} />
  <Toggle
    id="person-confirmed"
    label="Details confirmed"
    hint="Voters see only candidates whose details and nomination are confirmed."
    bind:checked={form.draft.confirmed}
    confirmOff={{ title: 'Remove the confirmation?', body: `When this is saved, voters no longer see ${full}.`, action: 'Remove the confirmation' }} />
{/snippet}
{#snippet nominations()}
  <div class="nomination">
    <h3>Parliamentary 2027</h3>
    <dl><dt>Constituency</dt><dd>{c.district}</dd><dt>Party</dt><dd>{c.party}</dd></dl>
    <Input type="text" onShadedBg commitOn="input" id="nomination-symbol" label="Election symbol" info="Usually the candidate’s number." bind:value={form.draft.symbol} />
    <Toggle
      id="nomination-confirmed"
      label="Nomination confirmed"
      bind:checked={form.draft.nominationConfirmed}
      confirmOff={{ title: 'Remove the confirmation of the nomination?', body: `When this is saved, voters no longer see ${full} in the constituency ${c.district}.`, action: 'Remove the confirmation' }} />
  </div>
{/snippet}
{#snippet account()}
  <p><strong>{c.email}</strong><br />{ACCOUNT[c.account]}</p>
  <div class="row">
    <Button text="Copy a sign-in link" icon="login" iconPos="left" class="w-auto" onclick={() => say('Link copied.')} />
    <Button text="Send an invitation" icon="mail" iconPos="left" class="w-auto" onclick={() => say('The invitation would be sent.')} />
  </div>
{/snippet}
{#snippet history()}
  <ul class="history"><li><span>12 March 2027, 14:05</span>Answered 4 questions</li><li><span>10 March 2027, 9:31</span>Signed in for the first time</li><li><span>8 March 2027, 16:20</span>Nomination confirmed by an admin</li></ul>
{/snippet}

<Page
  back={{ label: 'Candidates', run: () => go('contestants') }}
  title={full}
  tools={[{ label: 'Open in the Candidate App', icon: 'login', worded: true, run: () => say('The Candidate App would open here.') }]}>
  {#snippet actions()}{/snippet}
  <div class="wide" class:unsaid={!done}><StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} /></div>
  <SectionTabs
    bind:this={parts}
    tabs={[
      { id: 'details', label: 'Details', content: details, mark: form.problems.length ? 'problem' : form.changed('picture', 'first', 'last', 'profession', 'confirmed') ? 'changed' : undefined },
      { id: 'nominations', label: 'Nominations', content: nominations, mark: form.changed('symbol', 'nominationConfirmed') ? 'changed' : undefined },
      { id: 'account', label: 'Account', content: account },
      { id: 'history', label: 'History', content: history }
    ]}
    bind:active={tab}
    label="Parts of the candidate’s page" />
  {#snippet bar()}<SaveBar {form} onProblem={(p) => parts?.show(p.tab!)} />{/snippet}
</Page>
