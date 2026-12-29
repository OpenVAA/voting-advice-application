<!--
@component The review of what a language model wrote: each question's drafts in one language, as plain text, with a button to approve them and one to discard them.

Each button runs the Command `reviewAiDrafts`, and the page's load is rerun after it.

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
  import { refreshAll } from '$app/navigation';
  import type { TranslationKey } from '#types/index.ts';
  import type { AiDraftDecision, AiDraftGroup } from '#lib/server/admin/features/aiDrafts.ts';
  import type { AiDraftReviewProps } from './AiDraftReview.type';

  let { drafts, ...restProps }: AiDraftReviewProps = $props();

  const ctx = getAdminContext();
  const { t, commands } = ctx;

  const uid = $props.id();

  let pending = $state(false);
  /** Replaced on every result, so that a repeated outcome shows again after a dismissal. */
  let outcome = $state<{ tone: 'success' | 'error'; message: TranslationKey }>();

  async function review({ questionId, locale, kind }: AiDraftGroup, decision: AiDraftDecision): Promise<void> {
    pending = true;
    const result = await commands.reviewAiDrafts({ questionId, language: locale, kind, decision });
    if (result.type === 'success') await refreshAll();
    pending = false;
    outcome =
      result.type === 'success'
        ? {
            tone: 'success',
            message:
              decision === 'discard'
                ? 'adminApp.languageFeatures.review.discarded'
                : 'adminApp.languageFeatures.review.approved'
          }
        : { tone: 'error', message: 'adminApp.languageFeatures.review.failed' };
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
          <div class="gap-sm flex flex-wrap">
            <Button
              onclick={() => review(group, 'approve')}
              variant="main"
              class="py-xs w-auto max-w-full"
              disabled={pending}
              text={t('adminApp.languageFeatures.review.approve')}
              aria-label="{t('adminApp.languageFeatures.review.approve')}: {group.questionName}"
              data-testid="admin-ai-draft-approve" />
            <Button
              onclick={() => review(group, 'discard')}
              class="py-xs w-auto max-w-full"
              disabled={pending}
              text={t('adminApp.languageFeatures.review.discard')}
              aria-label="{t('adminApp.languageFeatures.review.discard')}: {group.questionName}"
              data-testid="admin-ai-draft-discard" />
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>
