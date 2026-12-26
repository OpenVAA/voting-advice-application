<!--@component

# Areas step

The step of the setup wizard that asks how the constituencies are arranged, what they are called and, when smaller ones lie inside larger ones, which of the two each election is held in.

### Properties

- `electionName`: the name of an election as it is shown, by its index.
- See `SetupStepProps` for the others.
-->

<script lang="ts">
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { setupId } from './setupControlId';
  import { groupIdsOf, MAX_SETUP_NAME_LENGTH, offeredAreas, SETUP_LEVELS, setupField } from '../projectSetup';
  import type { SetupArea } from '../projectSetup';
  import type { SetupStepProps } from './SetupStepProps.type';

  let {
    answers = $bindable(),
    locales,
    errorOn,
    electionName
  }: SetupStepProps & {
    electionName: (index: number) => string;
  } = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const several = $derived(answers.elections.length > 1);

  function areaLabel(area: SetupArea): string {
    return t(area === 'shared' && !several ? 'adminApp.setup.areas.sharedOne' : `adminApp.setup.areas.${area}`);
  }

  /** What the name of the constituency group at an index is asked by. */
  function nameLabel(index: number): string {
    switch (answers.area) {
      case 'separate':
        return t('adminApp.setup.areas.names.separate', { election: electionName(index) });
      case 'nested':
        return t(`adminApp.setup.areas.names.${SETUP_LEVELS[index]}`);
      default:
        return t(`adminApp.setup.areas.names.${answers.area === 'single' ? 'single' : 'shared'}`);
    }
  }
</script>

<div class="gap-xl flex flex-col">
  <RadioGroup
    legend={t('adminApp.setup.areas.legend')}
    name="area"
    options={offeredAreas(answers.elections.length).map((area) => ({ value: area, label: areaLabel(area) }))}
    bind:selected={() => answers.area ?? undefined, (area) => (answers.area = area ?? null)}
    bind:error={() => errorOn(setupField.area), () => undefined}
    radioProps={(area) => ({
      id: area === 'single' ? `${setupId(setupField.area)}-first` : undefined,
      'data-testid': `admin-setup-area-${area}`
    })} />
  {#each groupIdsOf(answers) as id, index (id)}
    <LocalizedField
      id={setupId(setupField.groupName(id))}
      label={nameLabel(index)}
      hint={t(answers.area === 'single' ? 'adminApp.setup.areas.singleHint' : 'adminApp.setup.areas.namesHint')}
      name="group-{id}"
      {locales}
      values={answers.groupNames[id]}
      required
      maxlength={MAX_SETUP_NAME_LENGTH}
      error={errorOn(setupField.groupName(id))}
      oninput={({ target }) => {
        const { lang, value } = target as HTMLInputElement;
        answers.groupNames[id] = { ...answers.groupNames[id], [lang]: value };
      }}
      testIdPrefix="admin-setup-group-{id}" />
  {/each}
  {#if answers.area === 'nested'}
    {#each answers.elections as election, index (election)}
      <RadioGroup
        legend={t('adminApp.setup.areas.level', { election: electionName(index) })}
        name="level-{index}"
        options={SETUP_LEVELS.map((level) => ({ value: level, label: t(`adminApp.setup.areas.levels.${level}`) }))}
        bind:selected={election.level}
        radioProps={(level) => ({ 'data-testid': `admin-setup-level-${index}-${level}` })} />
    {/each}
  {/if}
</div>
