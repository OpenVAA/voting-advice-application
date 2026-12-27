<!--
@component The review of what a language model wrote: each question's drafts in one language, as plain text, with a button to approve them and one to discard them.

Each button submits a form to the page's default action with the fields `intent` (`approve` or `discard`), `questionId`, `locale` and `kind`; the page's load is rerun after it.

### Properties

- `drafts`: The drafts waiting for review, or `undefined` when they could not be read.
- Any valid properties of a `<section>` element

### Usage

```tsx
<AiDraftReview drafts={data.drafts} />
```
-->

<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { AiDraftReviewProps } from './AiDraftReview.type';

  let { drafts, ...restProps }: AiDraftReviewProps = $props();

  const ctx = getAdminContext();
  const { t } = ctx;

  const uid = $props.id();

  let pending = $state(false);
  /** Replaced on every result, so that a repeated outcome shows again after a dismissal. */
  let outcome = $state<{ tone: 'success' | 'error'; message: TranslationKey }>();

  function submit({ formData }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    const discarded = formData.get('intent') === 'discard';
    pending = true;
    return async ({ result, update }) => {
      await update({ reset: false });
      pending = false;
      outcome =
        result.type === 'success'
          ? {
              tone: 'success',
              message: discarded
                ? 'adminApp.languageFeatures.review.discarded'
                : 'adminApp.languageFeatures.review.approved'
            }
          : { tone: 'error', message: 'adminApp.languageFeatures.review.failed' };
    };
  }

  function generated(time: string | undefined, model: string | undefined): string {
    if (!time) return '';
    return t('adminApp.languageFeatures.review.generated', {
      time: formatDateTime(time, ctx.locale),
      model: model ?? ''
    });
  }
</script>

<section aria-labelledby="{uid}-title" {...concatClass(restProps, 'gap-md flex w-full flex-col')}>
  <h2 id="{uid}-title">{t('adminApp.languageFeatures.review.title')}</h2>
  <p>{t('adminApp.languageFeatures.review.description')}</p>
  <StatusBanner
    tone={outcome?.tone ?? 'success'}
    message={outcome ? t(outcome.message) : ''}
    dismissKey={outcome}
    data-testid="admin-ai-drafts-status" />
  {#if !drafts}
    <StatusBanner mode="static" tone="error" message={t('adminApp.languageFeatures.review.loadingFailed')} />
  {:else if !drafts.length}
    <p data-testid="admin-ai-drafts-none">{t('adminApp.languageFeatures.review.none')}</p>
  {:else}
    <ul class="gap-md flex flex-col">
      {#each drafts as group (`${group.questionId}:${group.locale}:${group.kind}`)}
        <li class="border-base-300 p-md gap-sm flex flex-col rounded-md border" data-testid="admin-ai-draft">
          <h3>{group.questionName}</h3>
          <p class="small-info text-secondary">
            {t(`adminApp.languageFeatures.review.kind.${group.kind}`)} · {t(`lang.${group.locale}` as TranslationKey)}
            {#if group.generatedAt}· {generated(group.generatedAt, group.model)}{/if}
          </p>
          <div lang={group.locale}>
            {#each group.items as item}
              {#if item.heading}<h4 class="mt-sm font-bold">{item.heading}</h4>{/if}
              <ul class="ps-lg list-disc">
                {#each item.lines as line}
                  <li class="whitespace-pre-line">{line}</li>
                {/each}
              </ul>
            {/each}
          </div>
          <form method="POST" class="gap-sm flex flex-wrap" use:enhance={submit}>
            <input type="hidden" name="questionId" value={group.questionId} />
            <input type="hidden" name="locale" value={group.locale} />
            <input type="hidden" name="kind" value={group.kind} />
            <Button
              type="submit"
              name="intent"
              value="approve"
              variant="main"
              class="py-xs w-auto max-w-full"
              disabled={pending}
              text={t('adminApp.languageFeatures.review.approve')}
              aria-label="{t('adminApp.languageFeatures.review.approve')}: {group.questionName}"
              data-testid="admin-ai-draft-approve" />
            <Button
              type="submit"
              name="intent"
              value="discard"
              class="py-xs w-auto max-w-full"
              disabled={pending}
              text={t('adminApp.languageFeatures.review.discard')}
              aria-label="{t('adminApp.languageFeatures.review.discard')}: {group.questionName}"
              data-testid="admin-ai-draft-discard" />
          </form>
        </li>
      {/each}
    </ul>
  {/if}
</section>
