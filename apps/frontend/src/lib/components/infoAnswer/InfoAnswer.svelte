<!--
@component Used to display a possibly wrapped entity's answer to an info question. Depending on the question type and the format it is rendered as a `<span>`, a `<figure>`, one `<a>` per link (a link list renders once its link-text module has loaded, so not in server-side rendering), a `<div>` of tag `<span>`s, or, for a ranking, a `RankingDisplay`: an ordered list followed by the unranked choices. In the `tag` format a multiple-choice or multiple-text answer and a ranking are a `<div>` with one tag per item, a ranking's in rank order.

### Properties

- `answer`: The possibly missing answer to the question.
- `question`: The info question object.
- `format`: How to format the answer. Default: `'default'`
  - `default`: use the same format as in `<EntityDetails>`.
  - `tag`: format the answers as a pill or tag. Nb. links are always rendered as tags.
- Any valid common attributes of an HTML element.

### Usage

```tsx
<InfoAnswer answer={candidate.getAnswer(question)} {question}/>
```
-->

<script lang="ts">
  import { isPreferenceOrderQuestion } from '@openvaa/data';
  import { RankingDisplay } from '#lib/components/ranking/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { checkUrl } from '#lib/utils/links.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { escapeHtml } from '#lib/utils/text/escapeHtml.ts';
  import type { InfoAnswerProps } from './InfoAnswer.type';

  let { answer, question, format = 'default', ...restProps }: InfoAnswerProps = $props();

  const { t } = getComponentContext();

  let asTag = $derived(format === 'tag');

  ////////////////////////////////////////////////////////////////////
  // Functions
  ////////////////////////////////////////////////////////////////////

  /**
   * Format one item of a link list as a link; an item that is not a valid http(s) URL renders nothing. The result is sanitised by the caller.
   * @param item - The item of the link list.
   * @param getLinkText - The link-text function of `#lib/utils/linkText.ts`, which is imported only when a link list is shown.
   */
  function formatLinkListItem(item: string, getLinkText: (url: string) => string | undefined): string {
    const link = checkUrl(item);
    if (!link) return '';
    const text = getLinkText(link);
    if (!text) return '';
    return `<a
      href="${link}"
      target="_blank"
      rel="noopener noreferrer"
      class="vaa-tag hyphens-none mb-sm ${restProps.class ?? ''}">
      ${text}
    </a>`;
  }

  /**
   * Format an array-type item as a tag. The item is plain text, so it is escaped; the caller still sanitises the whole because it renders it with `@html`.
   */
  function formatTagItem(item: string): string {
    return `<span class="tag">${escapeHtml(item)}</span>`;
  }
</script>

{#snippet tags()}
  <div {...restProps}>
    {@html sanitizeHtml(
      question.formatAnswer({ answer, separator: t('common.multipleAnswerSeparator'), map: formatTagItem })
    )}
  </div>
{/snippet}

{#if answer == null}
  <!-- `question.formatAnswer` will handle missing answer formatting -->
  <span {...concatClass(restProps, 'text-secondary')}>
    {question.formatAnswer()}
  </span>
{:else if question.subtype === 'link'}
  {@const link = checkUrl(question.formatAnswer({ answer }))}
  {#if link}
    <a
      href={question.formatAnswer({ answer })}
      target="_blank"
      rel="noopener noreferrer"
      {...concatClass(restProps, 'vaa-tag hyphens-none')}>
      {question.shortName}
    </a>
  {:else}
    {question.formatAnswer()}
  {/if}
{:else if question.type === 'multipleText' || question.type === 'multipleChoiceCategorical'}
  {#if question.subtype === 'linkList'}
    {#await import('#lib/utils/linkText.ts') then { getLinkText }}
      {@html sanitizeHtml(
        question.formatAnswer({
          answer,
          separator: ' ',
          map: (item) => formatLinkListItem(item, getLinkText)
        })
      )}
    {/await}
  {:else if asTag}
    {@render tags()}
  {:else}
    <span {...restProps}>
      {question.formatAnswer({ answer, separator: t('common.multipleAnswerSeparator') })}
    </span>
  {/if}
{:else if isPreferenceOrderQuestion(question)}
  {@const ranking = question.ensureValue(answer.value)}
  {#if !Array.isArray(ranking)}
    <span {...concatClass(restProps, 'text-secondary')}>
      {question.formatAnswer()}
    </span>
  {:else if asTag}
    {@render tags()}
  {:else}
    <RankingDisplay options={question.choices} ranked={question.getChoices(ranking)} {...restProps} />
  {/if}
{:else if question.type === 'image'}
  <figure class:vaa-tag={asTag} {...restProps}>
    {@html sanitizeHtml(question.formatAnswer({ answer }))}
  </figure>
{:else}
  <span class:vaa-tag={asTag} {...concatClass(restProps, 'uc-first')}>
    {question.formatAnswer({ answer })}
  </span>
{/if}
