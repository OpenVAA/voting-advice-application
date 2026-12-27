<!--@component

# Elections step

The step of the setup wizard that asks for the elections: a name in each language and a day for each, with a button that adds one and one that removes each when there are several.

### Properties

- `nextNumber`: gives the number of a new election, a different one on every call.
- See `SetupStepProps` for the others.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { setupId } from './setupControlId';
  import { emptyElection, MAX_SETUP_ELECTIONS, MAX_SETUP_NAME_LENGTH, offeredAreas, setupField } from '../projectSetup';
  import type { SetupStepProps } from './SetupStepProps.type';

  let {
    answers = $bindable(),
    locales,
    errorOn,
    nextNumber
  }: SetupStepProps & {
    nextNumber: () => number;
  } = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  async function focusName(index: number): Promise<void> {
    await tick();
    document.getElementById(`${setupId(setupField.electionName(index))}-${locales[0]?.code}`)?.focus();
  }

  async function add(): Promise<void> {
    answers.elections.push(emptyElection(nextNumber()));
    await focusName(answers.elections.length - 1);
  }

  async function remove(index: number): Promise<void> {
    answers.elections.splice(index, 1);
    if (answers.area && !offeredAreas(answers.elections.length).includes(answers.area)) answers.area = null;
    await focusName(Math.min(index, answers.elections.length - 1));
  }
</script>

<div class="gap-xl flex flex-col" id={setupId(setupField.elections)} tabindex="-1">
  {#each answers.elections as election, index (election)}
    <section class="gap-md flex flex-col" aria-labelledby="setup-election-{index}">
      <div class="gap-md flex flex-wrap items-center justify-between">
        <h3 id="setup-election-{index}" class="text-md font-bold">
          {t('adminApp.setup.elections.number', { number: index + 1 })}
        </h3>
        {#if answers.elections.length > 1}
          <Button
            type="button"
            class="w-auto"
            color="warning"
            text={t('adminApp.setup.elections.remove', { number: index + 1 })}
            onclick={() => remove(index)}
            data-testid="admin-setup-election-{index}-remove" />
        {/if}
      </div>
      <LocalizedField
        id={setupId(setupField.electionName(index))}
        label={t('adminApp.structure.fields.name')}
        name="election-{index}"
        {locales}
        values={election.name}
        required
        maxlength={MAX_SETUP_NAME_LENGTH}
        error={errorOn(setupField.electionName(index))}
        oninput={({ target }) => {
          const { lang, value } = target as HTMLInputElement;
          election.name[lang] = value;
        }}
        testIdPrefix="admin-setup-election-{index}-name" />
      <DateField
        label={t('adminApp.structure.fields.date')}
        hint={t('adminApp.setup.elections.dateHint')}
        bind:value={election.date}
        data-testid="admin-setup-election-{index}-date" />
    </section>
  {/each}
  {#if answers.elections.length < MAX_SETUP_ELECTIONS}
    <Button
      type="button"
      class="w-auto self-start"
      icon="addToList"
      iconPos="left"
      text={t('adminApp.setup.elections.add')}
      onclick={add}
      data-testid="admin-setup-election-add" />
  {/if}
</div>
