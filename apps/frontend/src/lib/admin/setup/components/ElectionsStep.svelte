<!--@component

# Elections step

The step of the setup that asks for the elections: a name in each language, a day and who is nominated for each, with a button that adds one and one that removes each when there are several.

### Properties

See `ElectionsStepProps`.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { ELECTIONS } from '#lib/admin/structure/structure.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { setupId } from './setupControlId';
  import { emptyElection, MAX_SETUP_ELECTIONS, offeredArrangements, setupField } from '../projectSetup';
  import type { NominationShape } from '@openvaa/data';
  import type { TranslationKey } from '#types/index.ts';
  import type { ElectionsStepProps } from './ElectionsStep.type';

  let { answers = $bindable(), locales, errorOn, nextNumber }: ElectionsStepProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const SHAPES = Object.entries(ELECTIONS.fields.nomination_shape.options as Record<string, TranslationKey>);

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
    if (answers.arrangement && !offeredArrangements(answers.elections.length).includes(answers.arrangement))
      answers.arrangement = null;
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
        maxlength={MAX_NAME_LENGTH}
        error={errorOn(setupField.electionName(index))}
        onChange={(name) => (election.name = name)}
        testIdPrefix="admin-setup-election-{index}-name" />
      <DateField
        label={t('adminApp.structure.fields.date')}
        hint={t('adminApp.setup.elections.dateHint')}
        bind:value={election.date}
        data-testid="admin-setup-election-{index}-date" />
      <RadioGroup
        legend={t('adminApp.setup.elections.shape')}
        name="shape-{index}"
        options={SHAPES.map(([shape, label]) => ({ value: shape as NominationShape, label: t(label) }))}
        bind:selected={election.shape}
        radioProps={(shape) => ({ 'data-testid': `admin-setup-shape-${index}-${shape}` })} />
    </section>
  {/each}
  {#if answers.elections.length < MAX_SETUP_ELECTIONS}
    <Button
      type="button"
      class="self-start"
      icon="add"
      text={t('adminApp.setup.elections.add')}
      onclick={add}
      data-testid="admin-setup-election-add" />
  {/if}
</div>
