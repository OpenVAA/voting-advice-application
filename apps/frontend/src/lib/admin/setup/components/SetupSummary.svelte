<!--@component

# Setup summary

The last step of the setup wizard: the answers in words, and what setting the project up does with them.

### Properties

See `SetupSummaryProps`.
-->

<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { servedTypesOf } from '#lib/admin/settings/settingsForm.ts';
  import { ELECTIONS } from '#lib/admin/structure/structure.ts';
  import { formatDay } from '#lib/admin/utils/formatDay.ts';
  import { joinWords } from '#lib/admin/utils/joinWords.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { electionGroupId } from '../projectSetup';
  import type { TranslationKey } from '#types/index.ts';
  import type { SetupSummaryProps } from './SetupSummary.type';

  let { answers, registration, locales, electionName, groupName, again, openForVoters }: SetupSummaryProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const SHAPE_LABELS = ELECTIONS.fields.nomination_shape.options as Record<string, TranslationKey>;
</script>

<div class="gap-lg flex flex-col" data-testid="admin-setup-summary">
  <section class="gap-sm flex flex-col">
    <h3 class="font-bold">{t('adminApp.setup.steps.languages')}</h3>
    <p>
      {joinWords(
        locales.map(({ name }, i) =>
          i === 0 && locales.length > 1 ? t('adminApp.setup.summary.defaultLanguage', { language: name }) : name
        ),
        ctx.locale
      )}
    </p>
  </section>
  {#each answers.elections as election, index (election)}
    {@const name = electionName(index)}
    {@const group = groupName(electionGroupId(answers, index))}
    <section class="gap-sm flex flex-col">
      <h3 class="font-bold" lang={name.lang}>{name.text}</h3>
      <dl class="gap-x-md grid grid-cols-[auto_1fr]">
        <dt>{t('adminApp.structure.fields.date')}</dt>
        <dd>
          {election.date ? formatDay(election.date, ctx.locale, 'long') : t('adminApp.collections.editor.notSet')}
        </dd>
        <dt>{t('adminApp.structure.fields.shape')}</dt>
        <dd>{t(SHAPE_LABELS[election.shape])}</dd>
        <dt>{t('adminApp.setup.summary.heldIn')}</dt>
        <dd lang={group.lang}>{group.text}</dd>
      </dl>
    </section>
  {/each}
  <section class="gap-sm flex flex-col">
    <h3 class="font-bold">{t('adminApp.setup.steps.registration')}</h3>
    {#each servedTypesOf(registration) as type (type)}
      <p>
        {t('adminApp.settings.registration.summary', {
          type: t(`adminApp.settings.registration.${type}`),
          modes: joinWords(
            registration[type]!.registrationModes.map((mode) => t(`adminApp.settings.options.registration.${mode}`)),
            ctx.locale
          )
        })}
      </p>
    {:else}
      <p>{t('adminApp.setup.summary.nobody')}</p>
    {/each}
  </section>
  <section class="gap-sm flex flex-col">
    <h3 class="font-bold">{t('adminApp.setup.steps.privacy')}</h3>
    <dl class="gap-x-md grid grid-cols-[auto_1fr]">
      <dt>{t('adminApp.settings.fields.privacy.controllerName')}</dt>
      <dd>{answers.privacy.controllerName.trim() || t('adminApp.collections.editor.notSet')}</dd>
      <dt>{t('adminApp.settings.fields.privacy.contactEmail')}</dt>
      <dd>{answers.privacy.contactEmail.trim() || t('adminApp.collections.editor.notSet')}</dd>
    </dl>
  </section>
  <StatusBanner
    mode="static"
    tone={openForVoters ? 'warning' : 'info'}
    message={t(openForVoters ? 'adminApp.setup.summary.openNote' : 'adminApp.setup.summary.closedNote')} />
  {#if again}
    <StatusBanner mode="static" tone="warning" message={t('adminApp.setup.summary.replaceNote')} />
  {/if}
</div>
