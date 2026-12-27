<!--@component

# Constituencies step

The step of the setup wizard that asks how the constituencies are arranged, what they are called and, when smaller ones lie inside larger ones, which of the two each election is held in.

### Properties

See `ConstituenciesStepProps`.
-->

<script lang="ts">
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { setupId } from './setupControlId';
  import { groupIdsOf, offeredArrangements, SETUP_LEVELS, setupField } from '../projectSetup';
  import type { SetupArrangement } from '../projectSetup';
  import type { ConstituenciesStepProps } from './ConstituenciesStep.type';

  let { answers = $bindable(), locales, errorOn, electionName }: ConstituenciesStepProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const several = $derived(answers.elections.length > 1);

  function arrangementLabel(arrangement: SetupArrangement): string {
    return t(
      arrangement === 'shared' && !several
        ? 'adminApp.setup.constituencies.sharedOne'
        : `adminApp.setup.constituencies.${arrangement}`
    );
  }

  /** What the name of the constituency group at an index is asked by. */
  function nameLabel(index: number): string {
    switch (answers.arrangement) {
      case 'separate':
        return t('adminApp.setup.constituencies.names.separate', { election: electionName(index) });
      case 'nested':
        return t(`adminApp.setup.constituencies.names.${SETUP_LEVELS[index]}`);
      default:
        return t(`adminApp.setup.constituencies.names.${answers.arrangement === 'single' ? 'single' : 'shared'}`);
    }
  }
</script>

<div class="gap-xl flex flex-col">
  <RadioGroup
    legend={t('adminApp.setup.constituencies.legend')}
    name="arrangement"
    options={offeredArrangements(answers.elections.length).map((arrangement) => ({
      value: arrangement,
      label: arrangementLabel(arrangement)
    }))}
    bind:selected={() => answers.arrangement ?? undefined, (arrangement) => (answers.arrangement = arrangement ?? null)}
    bind:error={() => errorOn(setupField.arrangement), () => undefined}
    radioProps={(arrangement) => ({
      id: arrangement === 'single' ? `${setupId(setupField.arrangement)}-first` : undefined,
      'data-testid': `admin-setup-arrangement-${arrangement}`
    })} />
  {#each groupIdsOf(answers) as id, index (id)}
    <LocalizedField
      id={setupId(setupField.groupName(id))}
      label={nameLabel(index)}
      hint={t(
        answers.arrangement === 'single'
          ? 'adminApp.setup.constituencies.singleHint'
          : 'adminApp.setup.constituencies.namesHint'
      )}
      name="group-{id}"
      {locales}
      values={answers.groupNames[id]}
      required
      maxlength={MAX_NAME_LENGTH}
      error={errorOn(setupField.groupName(id))}
      onChange={(name) => (answers.groupNames[id] = name)}
      testIdPrefix="admin-setup-group-{id}" />
  {/each}
  {#if answers.arrangement === 'nested'}
    {#each answers.elections as election, index (election)}
      <RadioGroup
        legend={t('adminApp.setup.constituencies.level', { election: electionName(index) })}
        name="level-{index}"
        options={SETUP_LEVELS.map((level) => ({
          value: level,
          label: t(`adminApp.setup.constituencies.levels.${level}`)
        }))}
        bind:selected={election.level}
        radioProps={(level) => ({ 'data-testid': `admin-setup-level-${index}-${level}` })} />
    {/each}
  {/if}
</div>
