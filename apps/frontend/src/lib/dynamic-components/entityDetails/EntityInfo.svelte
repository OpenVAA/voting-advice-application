<!--
@component Used to show an entity's basic info and their answers to `info` questions in an `EntityDetails` component.

### Dynamic component

This is a dynamic component, because it accesses `appSettings` and `dataRoot` from `AppContext`.

### Properties

- `entity`: A possibly wrapped entity, e.g. a candidate or a party, or its `Match`.
- `questions`: An array of `info` questions.
- `linkParent`: Whether the nominating organization links to its results page. Default: `true`
- Any valid attributes of a `<div>` element

### Settings

- `results.sections: 'organization'`: Whether to show a link to the nominating organization, unless `linkParent` is `false`.
- `survey.showIn: 'entityDetails'`: Whether to show the survey banner.

### Usage

```tsx
<EntityInfo entity={candidate} questions={infoQuestions} />
```
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { ENTITY_TYPE, isPreferenceOrderQuestion } from '@openvaa/data';
  import { ElectionSymbol } from '#lib/components/electionSymbol/index.ts';
  import { EntityTag } from '#lib/components/entityTag/index.ts';
  import { InfoAnswer } from '#lib/components/infoAnswer/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { SurveyBanner } from '#lib/dynamic-components/survey/banner/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { sanitizeContentHtml } from '#lib/utils/sanitize.ts';
  import InfoItem from './InfoItem.svelte';
  import type { AnyEntityVariant, AnyNominationVariant, EntityType } from '@openvaa/data';
  import type { EntityInfoProps } from './EntityInfo.type';

  let { entity, questions, linkParent = true }: EntityInfoProps = $props();

  const ctx = getAppContext();
  const { getRoute, t } = ctx;
  // appSettings/dataRoot are reactive accessors — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);
  // dataRoot is identity-stable (#version-bridge): read `ctx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule".

  const unwrapped = $derived(unwrapEntity(entity));
  let nakedEntity: AnyEntityVariant = $derived(unwrapped.entity);
  let nomination: AnyNominationVariant | undefined = $derived(unwrapped.nomination);
  let entityType: EntityType = $derived(nakedEntity.type);

  /** A group of info items, separated from the group before it by a rule. */
  const INFO_GROUP =
    'mt-16 flex flex-col gap-md border-t-md border-t-[var(--line-color)] pt-16 first:mt-0 first:border-t-0 first:pt-0';
</script>

<div class="p-lg pb-safelgb grid">
  {#if nakedEntity.info}
    <div class={INFO_GROUP} role="group">
      <div>{@html sanitizeContentHtml(nakedEntity.info)}</div>
    </div>
  {/if}

  {#if nomination}
    {@const { election, electionSymbol, constituency, parentNomination } = nomination}
    <div class={INFO_GROUP} role="group">
      {#if ctx.dataRoot.elections.length > 1}
        <InfoItem label={t('common.election')}>{election.name}</InfoItem>
      {/if}
      {#if !election.singleConstituency}
        <InfoItem label={t('common.constituency')}>{constituency.name}</InfoItem>
      {/if}
      {#if parentNomination}
        <InfoItem
          label={entityType === ENTITY_TYPE.Organization ? t('common.alliance.singular') : t('common.electionList')}>
          {#if linkParent && appSettings.results.sections?.includes(ENTITY_TYPE.Organization) && parentNomination.entityType === ENTITY_TYPE.Organization}
            <a
              href={getRoute.current({
                route: 'ResultEntity',
                entityTab: 'organizations',
                entity: parentNomination.entityType,
                id: parentNomination.entity.id,
                nominationId: parentNomination.id
              })}>
              <EntityTag entity={parentNomination} variant="full" />
            </a>
          {:else}
            <EntityTag entity={parentNomination} variant="full" />
          {/if}
        </InfoItem>
      {/if}
      {#if electionSymbol || appSettings.entityDetails.showMissingElectionSymbol[entityType]}
        <InfoItem label={t(`common.electionSymbol.${entityType}`)}>
          {#if electionSymbol}<ElectionSymbol text={electionSymbol} />{:else}{t('common.missingAnswer')}{/if}
        </InfoItem>
      {/if}
    </div>
  {/if}

  {#if questions?.length}
    {@const nonLinkQuestions = questions.filter((q) => q.subtype !== 'link')}
    {@const linkQuestions = questions.filter((q) => q.subtype === 'link')}
    <div class={INFO_GROUP} role="group">
      {#if nonLinkQuestions.length}
        {#each nonLinkQuestions as question}
          {@const answer = nakedEntity.getAnswer(question)}
          {@const { longText } = getCustomData(question)}
          {#if answer || appSettings.entityDetails.showMissingAnswers[entityType]}
            <InfoItem label={question.text} vertical={!!longText || isPreferenceOrderQuestion(question)}
              ><InfoAnswer {answer} {question} /></InfoItem>
          {/if}
        {/each}
      {/if}
      {#if linkQuestions.length}
        <InfoItem label={t('entityDetails.links')}>
          {#each linkQuestions as question}
            {@const answer = nakedEntity.getAnswer(question)}
            {#if answer}<InfoAnswer {answer} {question} class="tag mb-sm me-sm last:me-0" />{/if}
          {/each}
        </InfoItem>
      {/if}
    </div>
  {/if}

  {#if appSettings.survey?.showIn?.includes('entityDetails')}
    <SurveyBanner class="mt-lg" />
  {/if}
</div>
