# CountedTextarea

A textarea with a visible label, a limit of characters and a counter of the characters left. The value follows every keystroke, unlike that of an `Input` of the type `textarea`, which reports the text when it is committed or typing pauses.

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
  class="min-h-[8rem] resize-y"
/>
```

## Source

- Component: [apps/frontend/src/lib/components/input/CountedTextarea.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/CountedTextarea.svelte)
- Types: [apps/frontend/src/lib/components/input/CountedTextarea.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/CountedTextarea.type.ts)
