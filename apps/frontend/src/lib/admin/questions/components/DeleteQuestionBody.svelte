<!--@component

# Delete question body

The body of the dialog that deletes a question: what deleting it removes, and the alternative of unpublishing it.

- The first sentence names how many answers the delete removes, in all and from candidates and from parties, or says no one has answered it. When the counts could not be read, it says so instead, under `reasonId`.
- The second sentence offers to unpublish a published question instead, followed by Unpublish instead unless the caller places that button elsewhere; for a draft it says voters already do not see it.

### Properties

- `counts`: the candidate and party answer counts, or null when they could not be read.
- `isDraft`: whether the question itself is a draft.
- `reasonId`: the id of the counts-unknown sentence.
- `pending`: whether the unpublish is in progress, which disables Unpublish instead. Default: `false`
- `showUnpublishButton`: whether Unpublish instead is rendered here. Default: `true`
- Any valid attributes of a `<div>` element.

### Callbacks

- `onUnpublishInstead`: called by Unpublish instead.

### Usage

```tsx
<DeleteQuestionBody counts={{ candidates: 3, organizations: 1 }} isDraft={false} reasonId="q1-counts-unknown" onUnpublishInstead={unpublish} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { DeleteQuestionBodyProps } from './DeleteQuestionBody.type';

  let {
    counts,
    isDraft,
    reasonId,
    onUnpublishInstead,
    pending = false,
    showUnpublishButton = true,
    ...restProps
  }: DeleteQuestionBodyProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();
</script>

<div {...concatClass(restProps, 'gap-md flex flex-col')}>
  {#if counts}
    <p>
      {t('adminApp.questions.delete.questionAnswers', {
        total: counts.candidates + counts.organizations,
        candidates: counts.candidates,
        parties: counts.organizations
      })}
    </p>
  {:else}
    <p id={reasonId}>{t('adminApp.questions.delete.questionCountsUnknown')}</p>
  {/if}
  {#if isDraft}
    <p>{t('adminApp.questions.delete.alreadyDraft')}</p>
  {:else}
    <p>{t('adminApp.questions.delete.unpublishOffer')}</p>
    {#if showUnpublishButton}
      <Button
        type="button"
        class="w-auto self-start"
        icon="hide"
        text={t('adminApp.questions.delete.unpublishInstead')}
        disabled={pending}
        onclick={onUnpublishInstead}
        data-testid="admin-questions-delete-unpublish-instead" />
    {/if}
  {/if}
</div>
