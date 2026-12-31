<!--@component One step of Getting started that is answered on the page itself, with a save button of its own. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { LOCALES } from './bed.svelte';
  import LanguagesField from './LanguagesField.svelte';
  import MultilingualField from './MultilingualField.svelte';
  import { setup } from './setup.svelte';
  import type { SetupStep } from './setup.svelte';

  let { step, saved, onDone }: { step: SetupStep; /** Whether it has been saved before. */ saved: boolean; onDone: (again: boolean) => void } = $props();
  const SHAPES = [
    { value: 'organization_list', label: 'Candidates on party lists' },
    { value: 'organization_list_and_independents', label: 'Candidates on party lists and independent candidates' },
    { value: 'candidate_only', label: 'Candidates only' },
    { value: 'organization_only', label: 'Parties and alliances only' }
  ];
  const a = $derived(setup.answers);
  const locales = $derived(LOCALES.filter((l) => a.locales.includes(l.code)).toSorted((x, y) => Number(y.code === a.defaultLocale) - Number(x.code === a.defaultLocale)));
  const several = $derived(a.elections.length > 1);
  const arrangements = $derived([
    { value: 'single', label: 'The whole area is one constituency' },
    { value: 'shared', label: several ? 'Every election has the same constituencies' : 'There are several constituencies' },
    ...(several ? [{ value: 'separate', label: 'Each election has constituencies of its own' }, { value: 'nested', label: 'Smaller constituencies lie inside larger ones, such as municipalities inside regions' }] : [])
  ]);
  let tried = $state(false);
  let saving = $state(false);
  const problems = $derived(tried ? setup.problems(step) : {});

  async function save(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    const [first] = Object.keys(setup.problems(step));
    if (first) {
      await tick();
      const field = document.getElementById(`setup-${first}`) ?? document.querySelector(`input[id^="setup-${first}-"]`);
      (field?.matches('input, button') ? (field as HTMLElement) : field?.querySelector<HTMLElement>('input, button'))?.focus();
      return;
    }
    saving = true;
    await new Promise((r) => setTimeout(r, 500));
    saving = false;
    // Saving folds the step, and takes this component and its props away.
    const [done, again] = [onDone, saved];
    setup.save(step);
    done(again);
  }
</script>

<form class="setup" onsubmit={save} novalidate>
  {#if step === 'languages'}
    <LanguagesField id="setup-locales" hint="Every name and text you write has a field for each of them." error={problems.locales} bind:locales={setup.answers.locales} bind:defaultLocale={setup.answers.defaultLocale} />
  {:else if step === 'elections'}
    <p>Add every election that voters find in this application. Many projects have only one.</p>
    {#each a.elections as e, i (e)}
      <section class="setup-part" aria-label="Election {i + 1}">
        {#if several}<div class="setup-part-head"><strong>Election {i + 1}</strong><button type="button" class="more" aria-label="Remove election {i + 1}" title="Remove" onclick={() => a.elections.splice(i, 1)}><Icon name="trash" size="sm" /></button></div>{/if}
        <MultilingualField id="setup-election-{i}" label="Name" expected {locales} error={problems[`election-${i}`]} bind:value={e.name} />
        <DateField label="Election day" hint="Leave it empty if the day is not known yet." bind:value={e.date} />
        <RadioGroup legend="Who is nominated" name="shape-{i}" options={SHAPES} bind:selected={e.shape} />
      </section>
    {/each}
    <Button class="w-auto self-start" icon="add" iconPos="left" text="Add another election" onclick={() => setup.add()} />
  {:else}
    <RadioGroup id="setup-arrangement" legend="How are the constituencies arranged?" name="arrangement" options={arrangements} bind:selected={() => a.arrangement as string | undefined, (v) => (a.arrangement = v as typeof a.arrangement)} bind:error={() => problems.arrangement, () => undefined} />
    {#each setup.groupNames as [id, label] (id)}
      <MultilingualField id="setup-group-{id}" {label} hint={id === 'single' ? 'Such as the name of the country, municipality or organisation.' : 'One word for all of them, such as Municipalities. You add the constituencies themselves in the next step.'} expected {locales} error={problems[`group-${id}`]} bind:value={() => a.groups[id] ?? {}, (v) => (a.groups[id] = v)} />
    {/each}
    {#if a.arrangement === 'nested'}{#each a.elections as e, i (e)}<RadioGroup legend="{setup.electionName(i)} is held in" name="level-{i}" options={[{ value: 'larger', label: 'The larger ones' }, { value: 'smaller', label: 'The smaller ones' }]} bind:selected={() => a.levels[i] ?? 'larger', (v) => (a.levels[i] = v ?? 'larger')} />{/each}{/if}
  {/if}
  <div class="setup-buttons"><Button type="submit" variant="main" class="w-auto" loading={saving} text={saved ? 'Save' : 'Save and continue'} /></div>
</form>
