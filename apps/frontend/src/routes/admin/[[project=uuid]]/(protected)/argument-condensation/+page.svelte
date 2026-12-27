<!--@component
# Argument Condensation Page

Page for controlling the argument condensation feature.

The generate form ends in the kit's save row, `FormActions`, with Generate as its primary button. Whenever Generate is disabled and not busy, a visible reason above it says why and describes it: a job already running, no project language the tool supports (the language select is then left out), no election chosen, or no question ticked under "selected questions". A start that fails is reported in the save row's status.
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
  import { enhance } from '$app/forms';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { JobInfo } from '#lib/server/admin/jobs/jobInfo.type.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ActionResult, SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////////

  // dataRoot is identity-stable (#version-bridge): read `ctx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.
  const ctx = getAdminContext();
  const {
    t,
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

  /** The first condition that keeps Generate disabled, as the sentence Generate is described by. */
  const blocker = $derived.by<TranslationKey | undefined>(() => {
    if (argumentCondensationJob) return 'adminApp.jobs.alreadyRunning';
    if (data.languages.length === 0) return 'adminApp.languageFeatures.generate.reasons.noLanguage';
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

  async function handleSubmit({ cancel }: Parameters<SubmitFunction>[0]) {
    // Generate is disabled while a blocker holds; a submission by other means is cancelled the same way.
    if (blocker) {
      cancel();
      return;
    }

    status = 'loading';

    // The form will submit to the server action which will:
    // 1. Create a job for tracking progress
    // 2. Run the actual argument condensation
    // 3. Update job progress and messages in real-time
    return async ({ result, update: _update }: { result: ActionResult; update: () => Promise<void> }) => {
      outcome = {};
      if (result.type === 'error') {
        status = 'error';
      } else if (result.type === 'failure') {
        // SvelteKit returns `failure` for `fail(...)`; treat as error UX-wise
        status = 'error';
      } else if (result.type === 'success') {
        status = 'success';
      } else if (result.type === 'redirect') {
        // Shouldn't happen here, but log if it does
        status = 'success';
      }
      // Don't call update() — prevents default form action behavior (page reload)
    };
  }
</script>

<AdminPage title={t('adminApp.argumentCondensation.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.argumentCondensation.description')}</p>
  {/snippet}

  <form
    method="POST"
    class="gap-lg grid w-full"
    use:enhance={handleSubmit}
    data-testid="admin-argument-condensation-form">
    {#if !loading && !argumentCondensationJob}
      <FormField
        type="select"
        id="election-select"
        name="electionId"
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
            name="questionIds"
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
        <LanguageSelector name="language" languages={data.languages} />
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
            message={t(shownReason)} />
        {/if}
      {/snippet}
    </FormActions>
  </form>

  <AiDraftReview drafts={data.drafts} />

  <!-- Both active and past jobs -->
  <FeatureJobs class="w-full" feature="ArgumentCondensation" showFeatureLink={false} />
</AdminPage>
