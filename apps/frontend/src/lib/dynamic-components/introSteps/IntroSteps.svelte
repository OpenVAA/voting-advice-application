<!--@component

# Intro steps

The numbered list of the steps a voter takes in the Voter App: choosing the elections and the constituency, when the voter will meet each step (see `selectionStepsOf` of `#lib/routes`), then answering the opinion questions, saying how important each question is while the project offers question weights, seeing the results and reading the details. Shown on `/intro` and, with `frontPage.showSteps`, on the front page.

The wording is the `dynamic.intro.list.*` messages. The list depends on the elections the data root holds, so it renders nothing until the election data has loaded, as on a server render.

### Properties

- `nominationCounts`: The project's nomination counts, which decide the elections on offer. Without them every election counts as on offer. Default: `undefined`
- Any valid attributes of an `<ol>` element, such as `class` and `data-testid`.

### Settings

- `elections.disallowSelection`: Affects whether the select elections step is shown.
- `elections.startFromConstituencyGroup`: Affects whether the elections are chosen before or after the constituency. While it names a constituency group, the constituency step is always listed; otherwise it is listed only when the constituency is a choice.
- `results.sections`: The entity types whose nominations put an election on offer.
- `matching.questionWeights`: When it offers weight options, the step about the importance of each question is shown after the opinions step.

### Usage

```tsx
<IntroSteps nominationCounts={data.nominationCounts} data-testid="voter-intro-steps" />
```
-->

<script lang="ts">
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { selectionStepsOf, usesSingleConstituencyGroup } from '#lib/routes/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { IntroStepsProps } from './IntroSteps.type';

  let { nominationCounts, ...restProps }: IntroStepsProps = $props();

  // `t` is a stable reference; `appSettings` and `dataRoot` are reactive accessors and are read as `voterCtx.X`. `questionWeights` is a stable reference whose `enabled` is reactive and is read in place.
  const voterCtx = getVoterContext();
  const { t } = voterCtx;

  /** Whether the constituency is chosen before the elections: `startFromConstituencyGroup` names a group the data root holds. */
  const constituencyFirst = $derived(
    !!usesSingleConstituencyGroup({
      appSettings: voterCtx.appSettings,
      constituencyGroups: voterCtx.dataRoot.constituencyGroups
    })
  );

  /** Which selection steps the voter will meet. */
  const selectionSteps = $derived(
    selectionStepsOf({
      dataRoot: voterCtx.dataRoot,
      appSettings: voterCtx.appSettings,
      counts: nominationCounts
    })
  );
</script>

{#if voterCtx.dataRoot.elections.length > 0}
  <ol {...concatClass(restProps, 'list-circled w-fit')}>
    {#if selectionSteps.elections && !constituencyFirst}
      <li lang={overrideLang('dynamic.intro.list.elections')}>{t('dynamic.intro.list.elections')}</li>
    {/if}
    {#if selectionSteps.constituencies}
      <li lang={overrideLang('dynamic.intro.list.constituencies')}>{t('dynamic.intro.list.constituencies')}</li>
    {/if}
    {#if selectionSteps.elections && constituencyFirst}
      <li lang={overrideLang('dynamic.intro.list.elections')}>{t('dynamic.intro.list.elections')}</li>
    {/if}
    <li lang={overrideLang('dynamic.intro.list.opinions')}>{t('dynamic.intro.list.opinions')}</li>
    {#if voterCtx.questionWeights.enabled}
      <li lang={overrideLang('dynamic.intro.list.questionWeights')}>{t('dynamic.intro.list.questionWeights')}</li>
    {/if}
    <li lang={overrideLang('dynamic.intro.list.results')}>{t('dynamic.intro.list.results')}</li>
    <li lang={overrideLang('dynamic.intro.list.details')}>{t('dynamic.intro.list.details')}</li>
  </ol>
{/if}
