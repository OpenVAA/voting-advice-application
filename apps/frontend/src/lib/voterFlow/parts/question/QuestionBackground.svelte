<!--@component
The background information of the shown question. Left out for a question with a video, which carries it.

## Settings

- `questions.showArgumentsInBasicInfo`: Whether the information also shows the question's pros and cons.
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { QuestionInfo } from '#lib/dynamic-components/questionInfo/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const voterCtx = getVoterContext();
  const q = getVoterFlow().question;
</script>

{#if q.question && !getCustomData(q.question).video}
  <QuestionInfo
    question={q.question}
    showArguments={voterCtx.appSettings.questions.showArgumentsInBasicInfo}
    data-testid="voter-questions-info-button" />
{/if}
