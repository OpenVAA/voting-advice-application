<script lang="ts">
  import { QuestionInput } from '#lib/components/input/index.ts';
  import { EntityProfileFields } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import Case from './Case.svelte';
  import { answers, LOGO, PORTRAIT, profileQuestions, question } from './data';
  import { t } from './stubs/t';

  let { type }: { type: 'candidate' | 'organization' } = $props();
  const isCandidate = $derived(type === 'candidate');
  const values = () => ({
    text: { firstName: 'Maija', lastName: isCandidate ? 'Meikäläinen' : '' },
    byLocale: { name: { en: 'Green Buses Party', fi: 'Vihreiden bussien puolue' }, shortName: { en: 'GBP' } }
  });
  const nothing = () => {};
</script>

<Case title={isCandidate ? 'Name, editable' : 'Name and short name, editable'}>
  {#snippet children()}
    <EntityProfileFields {type} values={isCandidate ? { ...values(), text: { firstName: 'Maija', lastName: '' } } : { text: {}, byLocale: { name: {}, shortName: {} } }} nameEditable requiredLocale="en" onNameChange={nothing} />
  {/snippet}
</Case>

<Case title={isCandidate ? 'Name and locked information, picture' : 'Name locked, logo and colour'}>
  {#snippet children()}
    {#snippet lockedRows()}
      <QuestionInput question={question('born')} answer={{ value: new Date('1984-05-17') }} locked onShadedBg disableMultilingual />
      <QuestionInput question={question('home')} answer={null} locked onShadedBg disableMultilingual placeholder="Not given" />
    {/snippet}
    <EntityProfileFields
      {type}
      values={values()}
      nameEditable={false}
      onNameChange={nothing}
      image={{ value: { url: isCandidate ? PORTRAIT : LOGO }, onChange: nothing }}
      color={{ value: '#2546a8', onChange: nothing }}
      lockedRows={isCandidate ? lockedRows : undefined} />
  {/snippet}
</Case>

{#if isCandidate}
  <Case title="The candidate's own information" note="Every kind of question the profile page can ask.">
    {#snippet children()}
      <div class="gap-md flex flex-col">
        <EntityProfileFields type="candidate" {...{ values: values() }} nameEditable={false} onNameChange={nothing} image={{ value: null, onChange: nothing }} identityFrame={none} editableFrame={bare} />
        {#each profileQuestions as q (q.id)}
          <QuestionInput question={q} answer={(answers[q.id] ?? null) as never} onShadedBg />
        {/each}
      </div>
    {/snippet}
  </Case>
{/if}

{#snippet none()}{/snippet}
{#snippet bare(fields: import('svelte').Snippet)}{@render fields()}{/snippet}
