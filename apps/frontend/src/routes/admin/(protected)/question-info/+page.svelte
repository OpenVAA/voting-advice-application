<!--@component
# Question Info Generation Page

Page for controlling the question info generation feature.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { FeatureJobs } from '#lib/admin/components/jobs/index.ts';
  import { LanguageSelector } from '#lib/admin/components/languageFeatures/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getUUID } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { JobInfo } from '#lib/server/admin/jobs/jobStore.type.ts';
  import type { ActionResult, SubmitFunction } from '$app/forms';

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

  let selectedOption = $state('all');
  let selectedElectionId = $state('');
  let status = $state<'idle' | 'loading' | 'success' | 'error' | 'no-selections' | 'no-election' | 'no-operations'>(
    'idle'
  );

  // Generate a unique ID for the radio group
  const radioGroupName = getUUID();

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
  ];

  let selectedQuestionIds = $state<Array<string>>([]);
  let availableQuestions = $state<Array<AnyQuestionVariant>>([]);
  let questionError = $state<string | null>(null);

  ////////////////////////////////////////////////////////////////////////
  // Generation options state
  ////////////////////////////////////////////////////////////////////////

  let selectedOperations = $state<Array<'terms' | 'infoSections'>>(['terms', 'infoSections']);
  let sectionTopics = $state('');
  let customInstructions = $state('');
  let questionContext = $state('');

  ////////////////////////////////////////////////////////////////////////
  // Available questions
  ////////////////////////////////////////////////////////////////////////

  $effect(() => {
    if (selectedElectionId) {
      try {
        const election = ctx.dataRoot.getElection(selectedElectionId);
        availableQuestions = ctx.dataRoot.findQuestions({ type: 'opinion', elections: election });
        questionError = null;
      } catch (err) {
        questionError = err instanceof Error ? err.message : 'Unknown error';
        availableQuestions = [];
      }
    } else {
      availableQuestions = [];
      questionError = null;
    }
  });

  ////////////////////////////////////////////////////////////////////////
  // Form handlers
  ////////////////////////////////////////////////////////////////////////

  async function handleSubmit({ cancel }: Parameters<SubmitFunction>[0]) {
    status = 'loading';

    // Check if an election has been selected
    if (!selectedElectionId) {
      status = 'no-election';
      cancel();
      return;
    }

    // Check if any questions have been selected
    if (selectedOption === 'selectedQuestions' && selectedQuestionIds.length === 0) {
      status = 'no-selections';
      cancel();
      return;
    }

    // Check if at least one operation is selected
    if (selectedOperations.length === 0) {
      status = 'no-operations';
      cancel();
      return;
    }

    return async ({ result, update: _update }: { result: ActionResult; update: () => Promise<void> }) => {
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

<MainContent title={t('adminApp.questionInfo.title')}>
  <div class="flex flex-col items-center">
    <p class="mb-lg max-w-xl text-center">{t('adminApp.questionInfo.description')}</p>

    <form method="POST" class="gap-lg grid w-full max-w-xl" use:enhance={handleSubmit}>
      <!-- Hidden input for operations -->
      <input type="hidden" name="operations" value={selectedOperations.join(',')} />
      <input type="hidden" name="sectionTopics" value={sectionTopics} />
      <input type="hidden" name="customInstructions" value={customInstructions} />
      <input type="hidden" name="questionContext" value={questionContext} />

      <!-- Election Selector -->
      <div class="w-full">
        <label for="electionId" class="label">
          <span class="">{t('adminApp.questionInfo.selectElection')}</span>
        </label>
        <select id="electionId" name="electionId" class="select w-full" bind:value={selectedElectionId}>
          <!-- An enabled prompt, so that a screen reader does not open the menu on a dimmed item -->
          {#if !selectedElectionId}
            <option value="">{t('adminApp.questionInfo.selectElection')}</option>
          {/if}
          {#each ctx.dataRoot.elections as election}
            <option value={election.id}>{election.name}</option>
          {/each}
        </select>
      </div>

      <!-- All vs Selected Radio -->
      {#if selectedElectionId}
        <div>
          <label for={`${radioGroupName}-all`} class="label cursor-pointer justify-start space-x-8">
            <input
              type="radio"
              id={`${radioGroupName}-all`}
              name={radioGroupName}
              class="radio-primary radio"
              value="all"
              bind:group={selectedOption} />
            <span class="">{options[0].label}</span>
          </label>
          <label for={`${radioGroupName}-selected`} class="label cursor-pointer justify-start space-x-8">
            <input
              type="radio"
              id={`${radioGroupName}-selected`}
              name={radioGroupName}
              class="radio-primary radio"
              value="selectedQuestions"
              bind:group={selectedOption} />
            <span class="">{options[1].label}</span>
          </label>
        </div>

        <!-- Question Multi-Select -->
        {#if selectedOption === 'selectedQuestions' && selectedElectionId}
          {#if questionError}
            <div class="alert alert-error">
              <span>{questionError}</span>
            </div>
          {:else if availableQuestions.length > 0}
            <div class="border-base-300 p-md max-h-64 overflow-y-auto rounded-lg border">
              <div class="label">
                <span class="font-semibold">{t('adminApp.questionInfo.selectQuestions')}</span>
              </div>
              {#each availableQuestions as question, i}
                <label class="border-base-200 flex items-start space-x-10 border-b pb-8 last:border-0">
                  <input
                    type="checkbox"
                    name="questionIds"
                    class="checkbox-primary checkbox"
                    value={question.id}
                    bind:group={selectedQuestionIds} />
                  <span class="mt-2">{i + 1}: {question.name}</span>
                </label>
              {/each}
            </div>
          {:else}
            <p class="text-neutral text-sm">{t('adminApp.questionInfo.noQuestions')}</p>
          {/if}
        {/if}
      {/if}

      <!-- Generation Options Section -->
      <div class="divider"></div>
      <h3 class="text-lg font-semibold">{t('adminApp.questionInfo.options.heading')}</h3>

      <!-- Target Language Selector -->
      <LanguageSelector name="language" />

      <!-- Operations Checkboxes -->
      <div>
        <div class="label">
          <span class="font-medium">{t('adminApp.questionInfo.options.whatToGenerate')}</span>
        </div>
        <label class="label cursor-pointer justify-start space-x-8">
          <input type="checkbox" class="checkbox-primary checkbox" value="terms" bind:group={selectedOperations} />
          <span class="">{t('adminApp.questionInfo.options.terms')}</span>
        </label>
        <label class="label cursor-pointer justify-start space-x-8">
          <input
            type="checkbox"
            class="checkbox-primary checkbox"
            value="infoSections"
            bind:group={selectedOperations} />
          <span class="">{t('adminApp.questionInfo.options.infoSections')}</span>
        </label>
      </div>

      <!-- Section Topics Input -->
      {#if selectedOperations.includes('infoSections')}
        <div class="w-full">
          <label for="sectionTopics" class="label">
            <span class="">{t('adminApp.questionInfo.sectionTopics.label')}</span>
          </label>
          <input
            type="text"
            id="sectionTopics"
            class="input w-full"
            placeholder={t('adminApp.questionInfo.sectionTopics.placeholder')}
            bind:value={sectionTopics} />
          <div class="label">
            <span class="text-neutral">{t('adminApp.questionInfo.sectionTopics.help')}</span>
          </div>
        </div>
      {/if}

      <!-- Custom Instructions Input -->
      <div class="w-full">
        <label for="customInstructions" class="label">
          <span class="">{t('adminApp.questionInfo.customInstructions.label')}</span>
        </label>
        <textarea
          id="customInstructions"
          class="textarea h-24 w-full"
          placeholder={t('adminApp.questionInfo.customInstructions.placeholder')}
          bind:value={customInstructions}></textarea>
        <div class="label">
          <span class="text-neutral">{t('adminApp.questionInfo.customInstructions.help')}</span>
        </div>
      </div>

      <!-- Question Context Input -->
      <div class="w-full">
        <label for="questionContext" class="label">
          <span class="">{t('adminApp.questionInfo.questionContext.label')}</span>
        </label>
        <input
          type="text"
          id="questionContext"
          class="input w-full"
          placeholder={t('adminApp.questionInfo.questionContext.placeholder')}
          bind:value={questionContext} />
        <div class="label">
          <span class="text-neutral">{t('adminApp.questionInfo.questionContext.help')}</span>
        </div>
      </div>

      <!-- Validation Error Messages -->
      {#if status === 'no-election'}
        <div class="alert alert-warning">
          <span>{t('adminApp.questionInfo.validation.noElection')}</span>
        </div>
      {:else if status === 'no-selections'}
        <div class="alert alert-warning">
          <span>{t('adminApp.questionInfo.validation.noQuestions')}</span>
        </div>
      {:else if status === 'no-operations'}
        <div class="alert alert-warning">
          <span>{t('adminApp.questionInfo.validation.noOperations')}</span>
        </div>
      {/if}

      <!-- Submit Button -->
      <div class="gap-sm flex flex-col items-center">
        <Button
          text={status === 'loading'
            ? t('adminApp.questionInfo.generate.buttonLoading')
            : t('adminApp.questionInfo.generate.button')}
          type="submit"
          variant="main"
          loading={status === 'loading'}
          disabled={status === 'loading' ||
            !!questionInfoJob ||
            !selectedElectionId ||
            (selectedOption === 'selectedQuestions' && selectedQuestionIds.length === 0) ||
            selectedOperations.length === 0} />

        {#if !!questionInfoJob}
          <p class="text-neutral mt-1 text-xs">{t('adminApp.jobs.alreadyRunning')}</p>
        {/if}
      </div>
    </form>
  </div>

  <!-- Both active and past jobs -->
  {#snippet fullWidth()}
    <div class="mt-8 w-full">
      <div class="mx-auto max-w-4xl px-4">
        <FeatureJobs class="w-full" feature="QuestionInfoGeneration" showFeatureLink={false} />
      </div>
    </div>
  {/snippet}
</MainContent>
