<!--@component

# Visibility note

Whether voters see an entity, and every reason why not. The note is announced politely when it changes, as when the entity's Confirmed box is ticked.

### Properties

- `name`: the name of the entity.
- `visibility`: what decides it besides the confirmation.
- `confirmed`: whether the entity is, or would be, confirmed.
- `prospective`: whether the note tells what a change leads to. @default false
- Any valid attributes of a `<div>`.

### Usage

```tsx
<VisibilityNote {name} {visibility} confirmed={checked} prospective={checked !== row.confirmed} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { VisibilityNoteProps } from './VisibilityNote.type';

  let { name, visibility, confirmed, prospective = false, ...restProps }: VisibilityNoteProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const reasons = $derived.by((): Array<TranslationKey> => {
    const found: Array<TranslationKey> = [];
    if (!confirmed) found.push('adminApp.components.visibilityNote.notConfirmed');
    if (visibility.nomination === 'none') found.push('adminApp.components.visibilityNote.noNomination');
    if (visibility.nomination === 'hidden') found.push('adminApp.components.visibilityNote.parentNotConfirmed');
    if (visibility.nomination === 'empty') found.push('adminApp.components.visibilityNote.noneUnder');
    if (!visibility.open) found.push('adminApp.components.visibilityNote.notOpen');
    return found;
  });
  const statement = $derived.by((): TranslationKey => {
    if (reasons.length === 0)
      return prospective ? 'adminApp.components.visibilityNote.willSee' : 'adminApp.components.visibilityNote.see';
    return prospective
      ? 'adminApp.components.visibilityNote.willNotSee'
      : 'adminApp.components.visibilityNote.doNotSee';
  });
</script>

<div role="status" {...concatClass(restProps, 'gap-sm flex items-start')}>
  <Icon name={reasons.length === 0 ? 'show' : 'hide'} aria-hidden="true" />
  <div>
    <p>{t(statement, { name })}</p>
    {#if reasons.length > 0}
      <ul class="ps-lg list-disc">
        {#each reasons as reason (reason)}
          <li>{t(reason)}</li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
