<!--@component
# Argument Condensation Page

Page for controlling the argument condensation feature.

The generate form ends in the kit's save row, `FormActions`, with Generate as its primary button. Whenever Generate is disabled and not busy, a visible reason above it says why and describes it: a job already running, no project language the tool supports (the language select is then left out), the project's notice to candidates that AI tools process their texts turned off (with a link to the privacy settings), no election chosen, or no question ticked under "selected questions". A start that fails is reported in the save row's status.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { FeatureJobs } from '#lib/admin/components/jobs/index.ts';
  import { AiDraftReview, LanguageSelector } from '#lib/admin/components/languageFeatures/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  // dataRoot is identity-stable (#version-bridge): read `ctx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.
  const ctx = getAdminContext();
  const {
    t,
    commands,
    getRoute,
    jobs: { activeJobsByFeature }
  } = ctx;

  ////////////////////////////////////////////////////////////////////////
  // Get active job
  ////////////////////////////////////////////////////////////////////////

  let argumentCondensationJob = $derived<JobInfo | undefined>(activeJobsByFeature.get('ArgumentCondensation'));

  ////////////////////////////////////////////////////////////////////////
  // Starting the job
  ////////////////////////////////////////////////////////////////////////

  let selectedOption = $state<'all' | 'selectedQuestions'>('all');
  let selectedElectionId = $state('');
  let status = $state<'idle' | 'loading' | 'success' | 'error'>('idle');
  /** Replaced on every result, so that a repeated failure shows again after a dismissal. */
  let outcome = $state<object>();

  const uid = $props.id();
  const radioGroupName = `${uid}-question-scope`;

  // Options for the radio group
  const options = [
    {
      value: 'all',
      label: t('adminApp.argumentCondensation.generate.allQuestions')
    },
    {
      value: 'selectedQuestions',
      label: t('adminApp.argumentCondensation.generate.selectedQuestions')
    }
  ] as const;

  let selectedQuestionIds = $state<Array<string>>([]);
  /** The page's language when the tool supports it. */
  const defaultLanguage = $derived(data.languages.includes(ctx.locale) ? ctx.locale : (data.languages[0] ?? ''));
  /** The language to condense in. It is derived from the default alone, so a choice outlives a reload of `data`. */
  let language = $derived(defaultLanguage);

  /** The candidates' texts go to the model, so the project must tell candidates of it first. */
  const NOTICE_OFF = 'adminApp.languageFeatures.generate.reasons.aiProcessingOff';

  /** The first condition that keeps Generate disabled, as the sentence Generate is described by. */
  const blocker = $derived.by<TranslationKey | undefined>(() => {
    if (argumentCondensationJob) return 'adminApp.jobs.alreadyRunning';
    if (data.languages.length === 0) return 'adminApp.languageFeatures.generate.reasons.noLanguage';
    if (data.noticeOff) return NOTICE_OFF;
    if (!selectedElectionId) return 'adminApp.languageFeatures.generate.reasons.noElection';
    if (selectedOption === 'selectedQuestions' && selectedQuestionIds.length === 0)
      return 'adminApp.languageFeatures.generate.reasons.noQuestions';
    return undefined;
  });

  const loading = $derived(status === 'loading');
  const REASON_ID = `${uid}-generate-reason`;
  const shownReason = $derived(loading ? undefined : blocker);
  let availableQuestions = $state<Array<AnyQuestionVariant>>([]);
  let questionsFailed = $state(false);

  $effect(() => {
    if (selectedElectionId) {
      try {
        const election = ctx.dataRoot.getElection(selectedElectionId);
        availableQuestions = ctx.dataRoot.findQuestions({ type: 'opinion', elections: election });
        questionsFailed = false;
      } catch (err) {
        log.error("[Admin App argument condensation page] The election's questions could not be read.", { err });
        questionsFailed = true;
        availableQuestions = [];
      }
    } else {
      availableQuestions = [];
      questionsFailed = false;
    }
  });

  /** Run the job. The answer comes when it has ended; the job panel below shows how it goes. */
  async function start(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    // Generate is disabled while a blocker holds; a submission by other means does nothing either.
    if (blocker || loading) return;
    status = 'loading';
    const result = await commands.condenseArguments({
      electionId: selectedElectionId,
      questionIds: selectedOption === 'selectedQuestions' ? selectedQuestionIds : [],
      language
    });
    outcome = {};
    status = result.type === 'success' ? 'success' : 'error';
  }
</script>

<AdminPage title={t('adminApp.argumentCondensation.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.argumentCondensation.description')}</p>
  {/snippet}

  <form class="gap-lg grid w-full" onsubmit={start} data-testid="admin-argument-condensation-form">
    {#if !loading && !argumentCondensationJob}
      <FormField
        type="select"
        id="election-select"
        label={t('adminApp.argumentCondensation.generate.selectElection')}
        bind:value={selectedElectionId}
        onchange={() => (selectedQuestionIds = [])}
        required>
        <option value="">{t('adminApp.argumentCondensation.generate.selectElectionPlaceholder')}</option>
        {#each ctx.dataRoot.elections as election}
          <option value={election.id}>{election.name}</option>
        {/each}
      </FormField>

      <RadioGroup
        legend={t('adminApp.languageFeatures.generate.questionScope')}
        legendProps={{ class: 'sr-only' }}
        name={radioGroupName}
        {options}
        radioProps={() => ({ disabled: !selectedElectionId })}
        bind:selected={selectedOption} />

      {#if selectedOption === 'selectedQuestions' && selectedElectionId}
        {#if questionsFailed}
          <StatusBanner
            mode="alert"
            tone="error"
            message={t('adminApp.languageFeatures.generate.loadingQuestionsFailed')} />
        {:else if availableQuestions.length === 0}
          <p class="small-info text-center">
            {t('adminApp.argumentCondensation.generate.noQuestionsForElection')}
          </p>
        {:else}
          <CheckboxGroup
            legend={t('adminApp.argumentCondensation.generate.selectedQuestions')}
            legendClass="sr-only"
            selectAll={{
              label:
                selectedQuestionIds.length === availableQuestions.length
                  ? t('adminApp.argumentCondensation.generate.unselectAll')
                  : t('adminApp.argumentCondensation.generate.selectAll')
            }}
            options={availableQuestions.map((question, i) => ({
              value: question.id,
              label: `${i + 1}: ${question.name}`
            }))}
            bind:selected={selectedQuestionIds} />
        {/if}
      {/if}

      {#if data.languages.length > 0}
        <LanguageSelector bind:selected={language} languages={data.languages} />
      {/if}
    {/if}

    <FormActions
      submitLabel={loading
        ? t('adminApp.argumentCondensation.generate.buttonLoading')
        : t('adminApp.argumentCondensation.generate.button')}
      pending={loading}
      submitDisabled={loading || !!blocker}
      submitDisabledReasonId={shownReason ? REASON_ID : undefined}
      status={status === 'error'
        ? { message: t('adminApp.argumentCondensation.generate.failed'), tone: 'error', key: outcome }
        : undefined}>
      {#snippet messages()}
        {#if shownReason}
          <StatusBanner
            id={REASON_ID}
            mode="static"
            tone={shownReason === 'adminApp.jobs.alreadyRunning' ? 'info' : 'warning'}
            message={t(shownReason)}>
            {#if shownReason === NOTICE_OFF}
              <a
                class="link"
                href={getRoute.current({ route: 'AdminAppSettingsGroup', group: 'privacy' })}
                data-testid="admin-argument-condensation-privacy-settings">
                {t('adminApp.settings.groups.privacy.title')}
              </a>
            {/if}
          </StatusBanner>
        {/if}
      {/snippet}
    </FormActions>
  </form>

  <AiDraftReview drafts={data.drafts} />

  <!-- Both active and past jobs -->
  <FeatureJobs class="w-full" feature="ArgumentCondensation" showFeatureLink={false} />
</AdminPage>
