<!--@component

# Setup summary

The last step of the setup wizard: the answers in words, and what setting the project up does with them.

### Properties

- `answers`, `registration`: the answers, and who uses the Contestant App by them.
- `locales`: the project's languages by the answers, the default first.
- `electionName`, `groupName`: the names of an election, by its index, and of a constituency group, by its external id, as they are shown.
- `again`: whether the answers replace those of an earlier setup.
- `openForVoters`: whether voters can open the application.
-->

<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { servedTypesOf } from '#lib/admin/settings/settingsForm.ts';
  import { ELECTIONS } from '#lib/admin/structure/structure.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { electionGroupId } from '../projectSetup';
  import type { RegistrationValue } from '#lib/admin/settings/settingsForm.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SetupAnswers } from '../projectSetup';

  let {
    answers,
    registration,
    locales,
    electionName,
    groupName,
    again,
    openForVoters
  }: {
    answers: SetupAnswers;
    registration: RegistrationValue;
    locales: ReadonlyArray<{ code: string; name: string }>;
    electionName: (index: number) => string;
    groupName: (id: string) => string;
    again: boolean;
    openForVoters: boolean;
  } = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const SHAPE_LABELS = ELECTIONS.fields.nomination_shape.options as Record<string, TranslationKey>;

  function listOf(words: Array<string>): string {
    return new Intl.ListFormat(ctx.locale, { style: 'long', type: 'conjunction' }).format(words);
  }

  /** A calendar day in words. It has no time zone, so it is written as it is stored. */
  function dayOf(date: string): string {
    return new Intl.DateTimeFormat(ctx.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));
  }
</script>

<div class="gap-lg flex flex-col" data-testid="admin-setup-summary">
  <section class="gap-sm flex flex-col">
    <h3 class="font-bold">{t('adminApp.setup.steps.languages')}</h3>
    <p>
      {listOf(
        locales.map(({ name }, i) =>
          i === 0 && locales.length > 1 ? t('adminApp.setup.summary.defaultLanguage', { language: name }) : name
        )
      )}
    </p>
  </section>
  {#each answers.elections as election, index (election)}
    <section class="gap-sm flex flex-col">
      <h3 class="font-bold">{electionName(index)}</h3>
      <dl class="gap-x-md grid grid-cols-[auto_1fr]">
        <dt>{t('adminApp.structure.fields.date')}</dt>
        <dd>{election.date ? dayOf(election.date) : t('adminApp.collections.editor.notSet')}</dd>
        <dt>{t('adminApp.structure.fields.shape')}</dt>
        <dd>{t(SHAPE_LABELS[election.shape])}</dd>
        <dt>{t('adminApp.setup.summary.heldIn')}</dt>
        <dd>{groupName(electionGroupId(answers, index))}</dd>
      </dl>
    </section>
  {/each}
  <section class="gap-sm flex flex-col">
    <h3 class="font-bold">{t('adminApp.setup.steps.registration')}</h3>
    {#each servedTypesOf(registration) as type (type)}
      <p>
        {t('adminApp.settings.registration.summary', {
          type: t(`adminApp.settings.registration.${type}`),
          modes: listOf(
            registration[type]!.registrationModes.map((mode) => t(`adminApp.settings.options.registration.${mode}`))
          )
        })}
      </p>
    {:else}
      <p>{t('adminApp.setup.summary.nobody')}</p>
    {/each}
  </section>
  <StatusBanner
    mode="static"
    tone={openForVoters ? 'warning' : 'info'}
    message={t(openForVoters ? 'adminApp.setup.summary.openNote' : 'adminApp.setup.summary.closedNote')} />
  {#if again}
    <StatusBanner mode="static" tone="warning" message={t('adminApp.setup.summary.replaceNote')} />
  {/if}
</div>
