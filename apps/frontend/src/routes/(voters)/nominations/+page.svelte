<!--@component

# All nominations page

List all nominations in the application.
-->

<script lang="ts">
  import { FilterGroup } from '@openvaa/filters';
  import { MainContent } from '#layouts/main/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { buildParentFilters } from '#lib/contexts/voter/filters/buildParentFilters.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { EntityList, EntityListControls } from '#lib/dynamic-components/entityList/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { ucFirst } from '#lib/utils/text/ucFirst.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // dataRoot/locale are reactive accessors — read via ctx.X, never destructure.
  const ctx = getVoterContext();
  const { t } = ctx;

  ////////////////////////////////////////////////////////////////////
  // Entities
  ////////////////////////////////////////////////////////////////////

  const nominations = ctx.dataRoot.candidateNominations;

  ////////////////////////////////////////////////////////////////////
  // Filters
  ////////////////////////////////////////////////////////////////////

  // This will hold the filtered entities returned by EntityListControls
  let filteredEntities: Array<MaybeWrappedEntityVariant> = $state([]);

  const filterGroup = new FilterGroup(
    buildParentFilters({
      nominations,
      names: {
        alliance: ucFirst(t('common.alliance.singular')),
        faction: ucFirst(t('common.faction.singular')),
        organization: ucFirst(t('common.organization.singular'))
      },
      locale: ctx.locale
    })
  );
</script>

<MainContent title={t('dynamic.nominations.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.nominations.heroEmoji')} />
    </figure>
  {/snippet}
  <p class="text-center" lang={overrideLang('dynamic.nominations.content')}>
    {@html sanitizeHtml(t('dynamic.nominations.content'))}
  </p>
  {#snippet fullWidth()}
    <div
      class="bg-base-300 @container flex min-h-[120vh] flex-col items-center"
      data-testid="voter-nominations-container">
      <div class="pb-safelgb pl-safemdl pr-safemdr @list:px-0 w-full max-w-xl">
        <h3 class="my-lg mx-10 text-xl">
          {t('results.candidate.numShown', { numShown: filteredEntities.length })}
        </h3>
        <EntityListControls
          entities={nominations}
          {filterGroup}
          onUpdate={(results) => (filteredEntities = results)}
          class="mb-md mx-10"
          data-testid="voter-nominations-controls" />
        <EntityList
          cards={filteredEntities.map((e) => ({ entity: e, action: false, bookmarkable: false, showElection: true }))}
          class="mb-lg"
          data-testid="voter-nominations-list" />
      </div>
    </div>
  {/snippet}
</MainContent>
