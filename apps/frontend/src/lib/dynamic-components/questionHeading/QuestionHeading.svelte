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
  import { aiProvenanceOf, getCustomData } from '@openvaa/app-shared';
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { ElectionTag } from '#lib/components/electionTag/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { Term } from '#lib/components/term/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { getElectionsToShow } from '#lib/utils/questions/index.ts';
  import { escapeRegExp } from '#lib/utils/regexp.ts';
  import type { TermDefinition } from '@openvaa/app-shared';
  import type { QuestionHeadingProps } from './QuestionHeading.type';

  type TitlePart = { text: string; explanation?: string; title?: string };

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

  let customData = $derived(getCustomData(question));
  let titleParts: Array<TitlePart> = $derived(addTermsToTitle(customData.terms));
  let blockWithStats = $derived(questionBlocks?.getByQuestion(question));
  let numQuestions = $derived(questionBlocks?.questions.length);

  function addTermsToTitle(terms?: Array<TermDefinition>) {
    const triggers = terms
      ?.flatMap((t) => t.triggers ?? [])
      ?.sort((a, b) => b.length - a.length)
      .map(escapeRegExp);
    const parts = triggers ? question.text.split(new RegExp(`(${triggers.join('|')})`)) : [question.text];
    return parts.map<TitlePart>((part) => {
      const term = terms?.find((t) => t.triggers?.includes(part));
      if (!term) return { text: part };
      // A term a language model defined says so in its definition, which is shown as text.
      const explanation = aiProvenanceOf(term) ? `${term.content} (${t('questions.aiGenerated')})` : term.content;
      return { text: part, explanation, title: term.title };
    });
  }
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
  <h1 data-focus-on-nav tabindex="-1">
    {#each titleParts as { text, explanation, title }}
      {#if explanation}<Term definition={title ? `${title}: ${explanation}` : explanation}>{text}</Term
        >{:else}{text}{/if}
    {/each}
  </h1>
</HeadingGroup>
