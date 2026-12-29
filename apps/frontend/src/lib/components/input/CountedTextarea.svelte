<!--
@component A textarea with a visible label, a limit of characters and a counter of the characters left. The value follows every keystroke, unlike that of an `Input` of the type `textarea`, which reports the text when it is committed or typing pauses.

### Properties

- `label`: The visible label of the textarea.
- `value`: Bindable: The text, updated on every keystroke. Default: `''`
- `maxlength`: The most characters the textarea takes.
- `counterText`: The text of the counter, called with the number of characters left.
- `id`: The id of the textarea. The counter takes the id `<id>-counter`. Default: a generated id
- `element`: Bindable: The textarea element, e.g. for moving focus to it.
- Any valid attributes of a `<textarea>` element. A `class` is merged with the textarea's own classes.

### Accessibility

The counter is named in the textarea's `aria-describedby`, after whatever the caller named there. It is not a live region, so it does not interrupt typing.

### Usage

```tsx
<CountedTextarea
  bind:value={message}
  label={t('support.message.label')}
  maxlength={SUPPORT_MESSAGE_MAX_LENGTH}
  counterText={(remaining) => t('support.message.counter', { remaining })}
  class="min-h-[8rem] resize-y" />
```
-->

<script lang="ts">
  import { concatClass, idRefs } from '#lib/utils/components.ts';
  import { inputBgColor, labelClass, textareaClass } from './shared';
  import type { CountedTextareaProps } from './CountedTextarea.type';

  let {
    label,
    value = $bindable(''),
    maxlength,
    counterText,
    id,
    element = $bindable(),
    'aria-describedby': callerDescribedBy,
    ...restProps
  }: CountedTextareaProps = $props();

  const uid = $props.id();
  const effectiveId = $derived(id ?? uid);
</script>

<div class="grid" style:--inputBgColor={inputBgColor()}>
  <label for={effectiveId} class={labelClass}>{label}</label>
  <textarea
    bind:this={element}
    bind:value
    id={effectiveId}
    {maxlength}
    aria-describedby={idRefs(callerDescribedBy, `${effectiveId}-counter`)}
    {...concatClass(restProps, textareaClass)}></textarea>
  <p id="{effectiveId}-counter" class="small-info mb-0 text-end">{counterText(maxlength - value.length)}</p>
</div>
