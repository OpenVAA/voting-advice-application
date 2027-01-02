<!--@component
The background information of the shown question. Left out for a question with a video, which gives the same.
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { QuestionInfo } from '#lib/dynamic-components/questionInfo/index.ts';

  const voterCtx = getVoterContext();
  const q = voterCtx.flow.question;
</script>

{#if q.question && !getCustomData(q.question).video}
  <QuestionInfo
    question={q.question}
    showArguments={voterCtx.appSettings.questions.showArgumentsInBasicInfo}
    data-testid="voter-questions-info-button" />
{/if}
