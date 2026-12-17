<!--
@component The field of a question's open answer that starts compact. While the answer holds no text it is a single row whose placeholder is the field's label, with no translations shown. The first character typed into it turns it, in place, into the full field of the question's own page, `Input` of the `textarea-multilingual` kind (or `textarea` where the field is not multilingual), which reports the text once typing pauses and when it is left. Focus and the caret move into the full field with the typed text, and the field's height grows smoothly unless the user asks for reduced motion. An answer that holds text shows the full field from the start.

### Properties

- `id`: The id of the full field, as `Input` takes it. The compact field carries `{id}-compact`.
- `label`: The label of the field, which the compact field shows as its placeholder.
- `value`: The open answer, a `LocalizedString` or, where the field is not multilingual, a string.
- `multilingual`: Whether the full field holds a text for each locale. @default `true`
- `disabled`: Whether the field is disabled. @default `false`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default `false`
- `onChange`: Called with the whole open answer: once with the first text typed into the compact field, then as the full field reports it.
- `testId`: The test id of the full field; the compact field's is this followed by `-compact`. @default `'open-answer-field'`
- Any valid attributes of a `<div>` element

### Accessibility

- The compact field is named by the label, as the full field is.
- The full field takes focus with the caret where it was in the compact one, so typing goes on without a break.

### Usage

```tsx
<OpenAnswerField
  id="open-answer-{question.id}"
  label={t('contestantApp.questions.openAnswerPrompt')}
  value={answer?.info}
  onChange={(info) => saveInfo(question.id, info)} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Input } from '#lib/components/input/index.ts';
  import { textareaClass } from '#lib/components/input/shared.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import type { OpenAnswerFieldProps } from './OpenAnswerField.type';

  let {
    id,
    label,
    value = undefined,
    multilingual = true,
    disabled = false,
    onShadedBg = false,
    onChange,
    testId = 'open-answer-field',
    ...restProps
  }: OpenAnswerFieldProps = $props();

  const ctx = getComponentContext();

  /** How long the height of the field takes to grow, in milliseconds. */
  const EXPAND_MS = 200;

  /** Whether the open answer holds any text. */
  const hasText = $derived(
    typeof value === 'string'
      ? value.trim() !== ''
      : !!value && Object.values(value).some((text) => typeof text === 'string' && text.trim() !== '')
  );

  /** The text typed into the compact field, which the full field shows until the caller hands it back as `value`. */
  let typed = $state.raw<LocalizedString | string | undefined>();
  /** Whether the full field is shown. Once shown it stays, even if its text is removed. */
  let expanded = $state(false);
  const full = $derived(expanded || hasText);

  let wrapper: HTMLDivElement | undefined = $state();

  /**
   * Turn the compact field into the full one when the first character is typed into it, and move focus and the caret there.
   */
  async function handleCompactInput(event: Event & { currentTarget: HTMLTextAreaElement }): Promise<void> {
    const text = event.currentTarget.value;
    if (text === '') return;
    const caret = event.currentTarget.selectionEnd ?? text.length;
    const fromHeight = wrapper?.offsetHeight ?? 0;
    typed = multilingual ? { [ctx.locale]: text } : text;
    expanded = true;
    onChange(typed);
    await tick();
    const field = document.getElementById(multilingual ? `${id}-${ctx.locale}` : id);
    if (field instanceof HTMLTextAreaElement) {
      field.focus({ preventScroll: true });
      field.setSelectionRange(caret, caret);
    }
    growFrom(fromHeight);
  }

  /**
   * Let the field's height grow from the compact field's to its own.
   */
  function growFrom(fromHeight: number): void {
    if (!wrapper || prefersReducedMotion()) return;
    const el: HTMLDivElement = wrapper;
    const toHeight = el.scrollHeight;
    if (toHeight <= fromHeight) return;
    el.style.height = `${fromHeight}px`;
    el.style.overflow = 'hidden';
    // Read the layout once, so that the height set above is the one the transition starts from.
    void el.offsetHeight;
    el.style.transition = `height ${EXPAND_MS}ms ease-out`;
    el.style.height = `${toHeight}px`;
    function done(): void {
      el.style.removeProperty('height');
      el.style.removeProperty('overflow');
      el.style.removeProperty('transition');
    }
    el.addEventListener('transitionend', done, { once: true });
    setTimeout(done, EXPAND_MS + 100);
  }
</script>

<!-- bind: keep — wrapper is $state(); its height is animated when the field grows -->
<div
  bind:this={wrapper}
  style:--inputBgColor={onShadedBg ? 'var(--color-base-100)' : 'var(--color-base-300)'}
  data-expanded={full ? 'true' : 'false'}
  {...concatClass(restProps, 'w-full')}>
  {#if full && multilingual}
    <Input
      type="textarea-multilingual"
      {id}
      {label}
      value={(hasText ? value : typed) as LocalizedString | undefined}
      {disabled}
      {onShadedBg}
      commitOn="input"
      onChange={(next) => onChange(next as LocalizedString)}
      data-testid={testId}
      class="w-full" />
  {:else if full}
    <Input
      type="textarea"
      {id}
      {label}
      value={(hasText ? value : typed) as string | undefined}
      {disabled}
      {onShadedBg}
      commitOn="input"
      onChange={(next) => onChange(next as string)}
      data-testid={testId}
      class="w-full" />
  {:else}
    <textarea
      id="{id}-compact"
      rows="1"
      aria-label={label}
      placeholder={label}
      {disabled}
      class="{textareaClass} min-h-touch w-full"
      oninput={handleCompactInput}
      data-testid="{testId}-compact"></textarea>
  {/if}
</div>
