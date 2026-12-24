<!--@component

# Semantic changes

The list, inside the question editor's confirmation, of the changes a save makes that alter what the question's stored answers mean.

- One item per change, in the given order, each one localised sentence.
- Types and category types are named by their labels; a choice by its label in the UI locale, resolved as `translate` resolves it, else by its position or, for a removed choice, its id.
- Limits and scope parts are named by their labels and joined as the UI locale joins a list; a ranking question's limits use the ranking labels.
- No item names a candidate or party.
- With `counts`, a paragraph before the list states how many answers candidates and parties have given, or that they could not be read.
- With `intro`, a paragraph after the counts introduces the list.

### Properties

- `changes`: the changes, as `semanticDiff` returns them.
- `counts`: the question's answer counts, `null` when they could not be read. @default none, and no paragraph
- `intro`: the sentence that introduces the list. @default none, and no paragraph
- Any valid attributes of the `<ul>` element.

### Usage

```tsx
<SemanticChanges changes={semanticDiff({ stored, storedCategoryType, model, targetCategoryType, locales })} />
```
-->

<script lang="ts">
  import { CATEGORY_TYPE_KEYS, QUESTION_TYPE_KEYS } from '#lib/admin/questions/labels.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { AdminChoice } from '@openvaa/app-shared';
  import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SemanticChangesProps } from './SemanticChanges.type';

  let { changes, counts, intro, ...restProps }: SemanticChangesProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const CHANGES = 'adminApp.questions.editor.changes';

  /** The label of each limit, by question type where it differs. */
  const RANKED_LIMIT_KEYS: Readonly<Record<string, TranslationKey>> = {
    minSelections: 'adminApp.questions.editor.settings.minRanked',
    maxSelections: 'adminApp.questions.editor.settings.maxRanked'
  };

  const SCOPE_KEYS: Readonly<Record<'elections' | 'constituencies' | 'entityTypes', TranslationKey>> = {
    elections: 'adminApp.questions.editor.changes.scopeElections',
    constituencies: 'adminApp.questions.editor.changes.scopeConstituencies',
    entityTypes: 'adminApp.questions.editor.changes.scopeEntityTypes'
  };

  /** A choice label in the UI locale, resolved by `translate`, else empty. */
  function labelText(label: AdminChoice['label']): string {
    return translate(label, ctx.locale).trim();
  }

  /** Items joined as the UI locale joins a list. */
  function joined(items: ReadonlyArray<string>): string {
    return new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(items);
  }

  /** The sentence of one change. */
  function sentence(change: SemanticChange): string {
    switch (change.code) {
      case 'type':
        return t(`${CHANGES}.type`, { from: t(QUESTION_TYPE_KEYS[change.from]), to: t(QUESTION_TYPE_KEYS[change.to]) });
      case 'categoryType':
        return t(`${CHANGES}.categoryType`, {
          from: t(CATEGORY_TYPE_KEYS[change.from]),
          to: t(CATEGORY_TYPE_KEYS[change.to])
        });
      case 'choiceLabel':
        return t(`${CHANGES}.choiceLabel`, {
          position: change.position,
          label:
            labelText(change.label) || t('adminApp.questions.editor.choices.heading', { position: change.position })
        });
      case 'choiceValue':
        return t(`${CHANGES}.choiceValue`, { position: change.position, from: change.from ?? '', to: change.to ?? '' });
      case 'choiceRemoved':
        return t(`${CHANGES}.choiceRemoved`, {
          label: labelText(change.label) || t('adminApp.questions.editor.choices.id', { id: String(change.id) })
        });
      case 'choiceAdded':
        return t(`${CHANGES}.choiceAdded`, { count: change.count });
      case 'bounds':
        return t(`${CHANGES}.bounds`, {
          limits: joined(
            change.keys.map((key) =>
              t(
                (change.type === 'preferenceOrder' && RANKED_LIMIT_KEYS[key]) ||
                  (`adminApp.questions.editor.settings.${key}` as TranslationKey)
              )
            )
          )
        });
      case 'scope':
        return t(`${CHANGES}.scope`, { parts: joined(change.parts.map((part) => t(SCOPE_KEYS[part]))) });
    }
  }
</script>

{#if counts !== undefined}
  <p>
    {counts === null
      ? t('adminApp.questions.editor.confirm.countsUnknown')
      : t('adminApp.questions.editor.confirm.counts', {
          candidates: counts.candidates,
          parties: counts.organizations
        })}
  </p>
{/if}
{#if intro}
  <p>{intro}</p>
{/if}
<ul {...concatClass(restProps, 'list-disc ps-lg gap-xs flex flex-col')}>
  {#each changes as change, index (index)}
    <li>{sentence(change)}</li>
  {/each}
</ul>
