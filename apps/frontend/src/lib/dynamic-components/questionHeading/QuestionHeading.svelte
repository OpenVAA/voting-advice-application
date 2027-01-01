<!--
@component Show a `Question`'s text and metadata, such as category and applicable elections.

### Dynamic component

This is a dynamic component, because it accesses the settings via `AppContext` and selected elections from `VoterContext` or `ContestantContext`.

### Properties

- `question`: The `Question` whose text and metadata to show.
- `questionBlocks`: The `QuestionBlocks` containing the question.
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default false
- Any valid properties of a `HeadingGroup` component.

### Accessibility

- The `<h1>` with the question's text is the page's focus target after a navigation (see `focusNavigationTarget`), so a screen reader reads the question first. The metadata stands before it.

### Settings

- `questions.showCategoryTags`: Whether to show the category tags.
- `questions.showQuestionNumber`: With category tags shown, whether to show the overall question number "Question n/N" after the tag instead of the tag's in-category suffix. Without category tags the overall number is always shown. The heading is shared, so this applies in both the Voter and the Contestant App.

### Usage

```tsx
<QuestionHeading id="{question.id}-heading" {question} questionBlocks={selectedQuestionBlocks}/>
```
-->

<script lang="ts">
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { ElectionTag } from '#lib/components/electionTag/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { QuestionText } from '#lib/components/questions/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { getElectionsToShow } from '#lib/utils/questions/index.ts';
  import type { QuestionHeadingProps } from './QuestionHeading.type';

  let { question, questionBlocks, onShadedBg, ...restProps }: QuestionHeadingProps = $props();

  const ctx = getAppContext();
  const { appType, t } = ctx;
  // appSettings/dataRoot are reactive accessors — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);
  // dataRoot is identity-stable (#version-bridge): read `ctx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule".
  // Get the elections source based on app type; reading happens in reactive contexts below
  const voterCtx = appType.current === 'voter' ? getVoterContext() : undefined;
  const contestantCtx = appType.current === 'contestant' ? getContestantContext() : undefined;
  let elections = $derived(
    voterCtx ? voterCtx.selectedElections : contestantCtx ? contestantCtx.selectedElections : ctx.dataRoot.elections
  );

  let blockWithStats = $derived(questionBlocks?.getByQuestion(question));
  let numQuestions = $derived(questionBlocks?.questions.length);
</script>

<!-- z-10: a term's definition opens over the content after the heading, whose positioned elements, such as the answer choices, would otherwise paint above the heading and the definition with it. -->
<HeadingGroup {...concatClass(restProps, 'relative z-10')}>
  <PreHeading class="gap-sm flex flex-row flex-wrap items-center justify-center">
    {#if appSettings.elections.showElectionTags}
      {#each getElectionsToShow({ question, elections }) as election}
        <ElectionTag {election} {onShadedBg} />
      {/each}
    {/if}
    {#if appSettings.questions.showCategoryTags}
      <CategoryTag
        category={question.category}
        suffix={blockWithStats && !appSettings.questions.showQuestionNumber
          ? `${blockWithStats.indexInBlock + 1}/${blockWithStats.block.length}`
          : undefined}
        {onShadedBg} />
    {/if}
    {#if blockWithStats && (!appSettings.questions.showCategoryTags || appSettings.questions.showQuestionNumber)}
      {t('common.question')}
      <span class="text-secondary" data-testid="question-heading-number"
        >{blockWithStats.index + 1}/{numQuestions}</span>
    {/if}
  </PreHeading>
  <!-- The question's text takes the focus after a navigation, and not the group around it: VoiceOver on iOS enters a focused group at its first text, which is the question's number. -->
  <h1 data-focus-on-nav tabindex="-1"><QuestionText {question} /></h1>
</HeadingGroup>
