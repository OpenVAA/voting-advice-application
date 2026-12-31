<!--@component The questions that set a project up, one step at a time. It starts with a choice: answer them, or import a whole project, whose file then answers most of them. The answers stay when the user visits another page. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { LOCALES } from './bed.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import { SAMPLE, setup } from './setup.svelte';
  import type { SetupStep } from './setup.svelte';

  let { level = 'h3', onDone }: { /** The heading of a step. */ level?: 'h2' | 'h3'; onDone: () => void } = $props();
  const TITLES: Record<SetupStep, string> = { start: 'How do you want to begin?', file: 'The project file', languages: 'Languages', elections: 'Elections', types: 'Who is nominated', constituencies: 'Constituencies', registration: 'Who answers the questions', privacy: 'Privacy details', summary: 'Check the answers' };
  const SHAPES: Record<string, string> = { organization_list: 'Candidates on party lists', organization_list_and_independents: 'Candidates on party lists and independent candidates', candidate_only: 'Candidates only', organization_only: 'Parties and alliances only' };
  const REGISTRATION: Record<string, string> = { email: 'By an invitation sent by email', none: 'They do not answer themselves' };
  const HOW = { questions: 'Answer a few questions', file: 'Import a whole project from a file' };

  const a = $derived(setup.answers);
  const step = $derived(setup.step);
  const last = $derived(step === 'summary');
  const locales = $derived(LOCALES.filter((l) => a.locales.includes(l.code)).toSorted((x, y) => Number(y.code === a.defaultLocale) - Number(x.code === a.defaultLocale)));
  const nameOf = (code: string) => LOCALES.find((l) => l.code === code)?.name ?? code;
  const several = $derived(a.elections.length > 1);
  const arrangements = $derived([
    { value: 'single', label: 'The whole area is one constituency' },
    { value: 'shared', label: several ? 'Every election has the same constituencies' : 'There are several constituencies' },
    ...(several ? [{ value: 'separate', label: 'Each election has constituencies of its own' }, { value: 'nested', label: 'Smaller constituencies lie inside larger ones, such as municipalities inside regions' }] : [])
  ]);
  let tried = $state(false);
  let saving = $state(false);
  const problems = $derived(tried ? setup.problems : {});
  let heading: HTMLElement | undefined = $state();

  async function show(to: SetupStep) {
    tried = false;
    setup.step = to;
    await tick();
    heading?.focus();
    heading?.scrollIntoView({ block: 'nearest' });
  }
  async function next(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    const [first] = Object.keys(setup.problems);
    if (first) {
      await tick();
      const field = document.getElementById(`setup-${first}`) ?? document.querySelector(`input[id^="setup-${first}-"]`);
      (field?.matches('input, button') ? (field as HTMLElement) : field?.querySelector<HTMLElement>('input, button'))?.focus();
      return;
    }
    if (!last) return show(setup.steps[setup.index + 1]);
    saving = true;
    await new Promise((r) => setTimeout(r, 700));
    saving = false;
    // Finishing takes this component, and its props, away.
    const done = onDone;
    setup.finish();
    done();
  }
</script>

{#snippet languages(hint?: string)}
  <Picker type="multiple" id="setup-locales" label="Languages" {hint} error={problems.locales} options={(step === 'file' ? LOCALES.filter((l) => SAMPLE.locales.includes(l.code)) : LOCALES).map((l) => ({ value: l.code, label: l.name }))} bind:value={() => a.locales, (v) => { a.locales = v as Array<string>; if (!a.locales.includes(a.defaultLocale)) a.defaultLocale = a.locales[0] ?? ''; }} />
  {#if a.locales.length > 1}<FormField type="select" label="Default language" bind:value={a.defaultLocale}>{#each LOCALES.filter((l) => a.locales.includes(l.code)) as l (l.code)}<option value={l.code}>{l.name}</option>{/each}</FormField>{/if}
{/snippet}
{#snippet row(term: string, text: string, to: SetupStep)}
  <div><dt>{term}</dt><dd><span>{text}</span><button type="button" class="text-button" aria-label="Change: {term}" onclick={() => show(to)}>Change</button></dd></div>
{/snippet}

<form class="setup" onsubmit={next} novalidate>
  <svelte:element this={level} tabindex="-1" class="setup-heading" bind:this={heading}><small>Step {setup.index + 1} of {setup.steps.length}</small>{TITLES[step]}</svelte:element>

  {#if step === 'start'}
    <RadioGroup legend="Begin by" name="how" options={Object.entries(HOW).map(([value, label]) => ({ value: value as keyof typeof HOW, label }))} bind:selected={setup.answers.how}>
      {#snippet option(value)}<p class="small-info ms-lg">{value === 'file' ? 'An Excel workbook or a JSON file exported from another project. It brings the languages, elections, constituencies, questions, candidates and parties. You are asked only what it does not say.' : 'The project gets its languages, elections and constituency groups. You add the rest afterwards.'}</p>{/snippet}
    </RadioGroup>
  {:else if step === 'file'}
    {#if a.file}
      <div class="found">
        <p><strong>{a.file}</strong> <button type="button" class="text-button" onclick={() => (a.file = '')}>Choose another</button></p>
        <ul>{#each SAMPLE.holds as h (h)}<li><Icon name="check" size="sm" />{h}</li>{/each}</ul>
      </div>
      {@render languages('The languages of the file. Text in a language you take away is not imported.')}
    {:else}
      <p>Nothing is saved before the last step: you see first what the file holds.</p>
      <div id="setup-file"><Button class="w-auto" icon="upload" iconPos="left" text="Choose a file" onclick={() => setup.readFile()} /></div>
      {#if problems.file}<p class="problem"><Icon name="warning" size="sm" />{problems.file}</p>{/if}
    {/if}
  {:else if step === 'languages'}
    {@render languages('Every name and text you write from now on has a field for each of them.')}
  {:else if step === 'elections'}
    <p>Add every election that voters find in this application. Many projects have only one.</p>
    {#each a.elections as e, i (e)}
      <section class="setup-part" aria-label="Election {i + 1}">
        {#if several}<div class="setup-part-head"><strong>Election {i + 1}</strong><button type="button" class="more" aria-label="Remove election {i + 1}" title="Remove" onclick={() => a.elections.splice(i, 1)}><Icon name="trash" size="sm" /></button></div>{/if}
        <MultilingualField id="setup-election-{i}" label="Name" expected {locales} error={problems[`election-${i}`]} bind:value={e.name} />
        <DateField label="Election day" hint="Leave it empty if the day is not known yet." bind:value={e.date} />
      </section>
    {/each}
    <Button class="w-auto self-start" icon="add" iconPos="left" text="Add another election" onclick={() => setup.add()} />
  {:else if step === 'types'}
    <p>This decides whom you add to the project, and whether voters are shown parties, candidates or both.</p>
    {#each a.elections as e, i (e)}<RadioGroup legend={setup.electionName(i)} name="shape-{i}" options={Object.entries(SHAPES).map(([value, label]) => ({ value, label }))} bind:selected={e.shape} />{/each}
  {:else if step === 'constituencies'}
    <RadioGroup id="setup-arrangement" legend="How are the constituencies arranged?" name="arrangement" options={arrangements} bind:selected={() => a.arrangement as string | undefined, (v) => (a.arrangement = v as typeof a.arrangement)} bind:error={() => problems.arrangement, () => undefined} />
    {#each setup.groupNames as [id, label] (id)}
      <MultilingualField id="setup-group-{id}" {label} hint={id === 'single' ? 'Such as the name of the country, municipality or organisation.' : 'One word for all of them, such as Municipalities. You add the constituencies themselves afterwards.'} expected {locales} error={problems[`group-${id}`]} bind:value={() => a.groups[id] ?? {}, (v) => (a.groups[id] = v)} />
    {/each}
    {#if a.arrangement === 'nested'}{#each a.elections as e, i (e)}<RadioGroup legend="{setup.electionName(i)} is held in" name="level-{i}" options={[{ value: 'larger', label: 'The larger ones' }, { value: 'smaller', label: 'The smaller ones' }]} bind:selected={() => a.levels[i] ?? 'larger', (v) => (a.levels[i] = v ?? 'larger')} />{/each}{/if}
  {:else if step === 'registration'}
    <p>They answer in the Candidate App themselves. If nobody does, you enter the answers, and the Candidate App stays closed.</p>
    {#each ['candidates', 'parties'] as who (who)}<RadioGroup legend={who === 'parties' ? 'Parties' : 'Candidates'} name="registration-{who}" options={Object.entries(REGISTRATION).map(([value, label]) => ({ value, label }))} bind:selected={a.registration[who]} />{/each}
  {:else if step === 'privacy'}
    <p>The privacy pages are written from your settings. Only these two cannot be worked out. You can also fill them in later, in the settings.</p>
    <FormField type="text" label="Who is responsible for the personal data" bind:value={a.controller} />
    <FormField type="email" label="Address for privacy questions" bind:value={a.email} />
  {:else}
    <dl class="summary">
      {#if a.how === 'file'}{@render row('From the file', SAMPLE.holds.join(', '), 'file')}{/if}
      {@render row('Languages', locales.map((l, i) => (i ? l.name : `${l.name} (default)`)).join(', '), a.how === 'file' ? 'file' : 'languages')}
      {#if a.how === 'questions'}
        {@render row(several ? 'Elections' : 'Election', a.elections.map((_, i) => setup.electionName(i)).join(', '), 'elections')}
        {@render row('Who is nominated', [...new Set(a.elections.map((e) => SHAPES[e.shape]))].join('; '), 'types')}
        {@render row('Constituencies', setup.groupNames.map(([id]) => a.groups[id]?.[a.defaultLocale]).join(' & '), 'constituencies')}
      {/if}
      {@render row('Candidates', REGISTRATION[a.registration.candidates], 'registration')}
      {@render row('Parties', REGISTRATION[a.registration.parties], 'registration')}
      {@render row('Responsible for the data', a.controller || 'Not filled in yet', 'privacy')}
    </dl>
    <p>The application stays closed to voters until you open it in the settings.</p>
  {/if}

  <div class="setup-buttons">
    {#if setup.index > 0}<Button class="w-auto" color="secondary" text="Back" disabled={saving} onclick={() => show(setup.steps[setup.index - 1])} />{/if}
    <Button type="submit" variant="main" class="w-auto" loading={saving} text={last ? 'Set up the project' : 'Continue'} />
  </div>
</form>
