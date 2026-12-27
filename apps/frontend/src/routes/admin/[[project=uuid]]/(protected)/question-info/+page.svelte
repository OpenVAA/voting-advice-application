<!--@component
# Question Info Generation Page

Page for controlling the question info generation feature.

The generate form ends in the kit's save row, `FormActions`, with Generate as its primary button. Whenever Generate is disabled and not busy, a visible reason above it says why and describes it: no election chosen, no question ticked under "selected questions", nothing to generate, or a job already running. A start that fails is reported in the save row's status.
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

  let questionInfoJob = $derived<JobInfo | undefined>(activeJobsByFeature.get('QuestionInfoGeneration'));

  ////////////////////////////////////////////////////////////////////////
  // Form state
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
      label: t('adminApp.questionInfo.generate.allQuestions')
    },
    {
      value: 'selectedQuestions',
      label: t('adminApp.questionInfo.generate.selectedQuestions')
    }
  ] as const;

  let selectedQuestionIds = $state<Array<string>>([]);
  let availableQuestions = $state<Array<AnyQuestionVariant>>([]);
  let questionsFailed = $state(false);

  ////////////////////////////////////////////////////////////////////////
  // Generation options state
  ////////////////////////////////////////////////////////////////////////

  let selectedOperations = $state<Array<string>>(['terms', 'infoSections']);
  const operationOptions = [
    { value: 'terms', label: t('adminApp.questionInfo.options.terms') },
    { value: 'infoSections', label: t('adminApp.questionInfo.options.infoSections') }
  ];
  let sectionTopics = $state('');
  let customInstructions = $state('');
  let questionContext = $state('');

  ////////////////////////////////////////////////////////////////////////
  // What keeps the form from being submitted
  ////////////////////////////////////////////////////////////////////////

  /** The first condition that keeps the submit disabled, as the sentence the submit is described by. */
  const blocker = $derived.by<TranslationKey | undefined>(() => {
    if (questionInfoJob) return 'adminApp.jobs.alreadyRunning';
    if (!selectedElectionId) return 'adminApp.languageFeatures.generate.reasons.noElection';
    if (selectedOption === 'selectedQuestions' && selectedQuestionIds.length === 0)
      return 'adminApp.languageFeatures.generate.reasons.noQuestions';
    if (selectedOperations.length === 0) return 'adminApp.questionInfo.validation.noOperations';
    return undefined;
  });

  const loading = $derived(status === 'loading');
  const REASON_ID = `${uid}-generate-reason`;
  const shownReason = $derived(loading ? undefined : blocker);

  ////////////////////////////////////////////////////////////////////////
  // Available questions
  ////////////////////////////////////////////////////////////////////////

  $effect(() => {
    if (selectedElectionId) {
      try {
        const election = ctx.dataRoot.getElection(selectedElectionId);
        availableQuestions = ctx.dataRoot.findQuestions({ type: 'opinion', elections: election });
        questionsFailed = false;
      } catch (err) {
        log.error("[Admin App question info page] The election's questions could not be read.", { err });
        questionsFailed = true;
        availableQuestions = [];
      }
    } else {
      availableQuestions = [];
      questionsFailed = false;
    }
  });

  ////////////////////////////////////////////////////////////////////////
  // Form handlers
  ////////////////////////////////////////////////////////////////////////

  async function handleSubmit({ cancel }: Parameters<SubmitFunction>[0]) {
    // The submit is disabled while a blocker holds; a submission by other means is cancelled the same way.
    if (blocker) {
      cancel();
      return;
    }

    status = 'loading';

    return async ({ result, update: _update }: { result: ActionResult; update: () => Promise<void> }) => {
      outcome = {};
      if (result.type === 'error') {
        status = 'error';
      } else if (result.type === 'failure') {
        status = 'error';
      } else if (result.type === 'success') {
        status = 'success';
      } else if (result.type === 'redirect') {
        status = 'success';
      }
      // Don't call update() — prevents default form action behavior (page reload)
    };
  }
</script>

<AdminPage title={t('adminApp.questionInfo.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.questionInfo.description')}</p>
  {/snippet}

  <form method="POST" class="gap-lg grid w-full" use:enhance={handleSubmit} data-testid="admin-question-info-form">
    <input type="hidden" name="operations" value={selectedOperations.join(',')} />
    <input type="hidden" name="sectionTopics" value={sectionTopics} />
    <input type="hidden" name="customInstructions" value={customInstructions} />
    <input type="hidden" name="questionContext" value={questionContext} />

    <FormField
      type="select"
      id="electionId"
      name="electionId"
      label={t('adminApp.questionInfo.selectElection')}
      bind:value={selectedElectionId}>
      <!-- An enabled prompt, so that a screen reader does not open the menu on a dimmed item -->
      {#if !selectedElectionId}
        <option value="">{t('adminApp.questionInfo.selectElection')}</option>
      {/if}
      {#each ctx.dataRoot.elections as election}
        <option value={election.id}>{election.name}</option>
      {/each}
    </FormField>

    {#if selectedElectionId}
      <RadioGroup
        legend={t('adminApp.languageFeatures.generate.questionScope')}
        legendProps={{ class: 'sr-only' }}
        name={radioGroupName}
        {options}
        bind:selected={selectedOption} />

      {#if selectedOption === 'selectedQuestions'}
        {#if questionsFailed}
          <StatusBanner
            mode="alert"
            tone="error"
            message={t('adminApp.languageFeatures.generate.loadingQuestionsFailed')} />
        {:else if availableQuestions.length > 0}
          <CheckboxGroup
            legend={t('adminApp.questionInfo.selectQuestions')}
            name="questionIds"
            scrollable
            options={availableQuestions.map((question, i) => ({
              value: question.id,
              label: `${i + 1}: ${question.name}`
            }))}
            bind:selected={selectedQuestionIds} />
        {:else}
          <p class="small-info">{t('adminApp.questionInfo.noQuestions')}</p>
        {/if}
      {/if}
    {/if}

    <div class="divider"></div>
    <h2 class="text-lg font-bold">{t('adminApp.questionInfo.options.heading')}</h2>

    <LanguageSelector name="language" />

    <CheckboxGroup
      legend={t('adminApp.questionInfo.options.whatToGenerate')}
      options={operationOptions}
      bind:selected={selectedOperations} />

    {#if selectedOperations.includes('infoSections')}
      <FormField
        type="text"
        id="sectionTopics"
        label={t('adminApp.questionInfo.sectionTopics.label')}
        hint={t('adminApp.questionInfo.sectionTopics.help')}
        placeholder={t('adminApp.questionInfo.sectionTopics.placeholder')}
        bind:value={sectionTopics} />
    {/if}

    <FormField
      type="textarea"
      id="customInstructions"
      label={t('adminApp.questionInfo.customInstructions.label')}
      hint={t('adminApp.questionInfo.customInstructions.help')}
      placeholder={t('adminApp.questionInfo.customInstructions.placeholder')}
      bind:value={customInstructions} />

    <FormField
      type="text"
      id="questionContext"
      label={t('adminApp.questionInfo.questionContext.label')}
      hint={t('adminApp.questionInfo.questionContext.help')}
      placeholder={t('adminApp.questionInfo.questionContext.placeholder')}
      bind:value={questionContext} />

    <FormActions
      submitLabel={loading
        ? t('adminApp.questionInfo.generate.buttonLoading')
        : t('adminApp.questionInfo.generate.button')}
      pending={loading}
      submitDisabled={loading || !!blocker}
      submitDisabledReasonId={shownReason ? REASON_ID : undefined}
      status={status === 'error'
        ? { message: t('adminApp.questionInfo.generate.failed'), tone: 'error', key: outcome }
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
  <FeatureJobs class="w-full" feature="QuestionInfoGeneration" showFeatureLink={false} />
</AdminPage>
