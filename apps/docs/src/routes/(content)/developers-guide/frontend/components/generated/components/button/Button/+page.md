# Button

A component for buttons that mostly contain text and an icon. Use the `variant` prop to specify the button type. An `icon` stands before the text, or after it when it is an arrow that points forward; `iconPos` overrides that.

- `main`: A large, prominent button that is used for the main action of the page. In general, there should only be one of these on a page.
- `prominent`: A large, quite prominent button.
- `floating-icon`: A button with a large icon and no text. This is usually used for a floating action button.
- `icon`: A button containing only an icon. Note that you still need to provide the `text` property, which will be used as the `aria-label` and `title` of the button.
- `responsive-icon`: A button rendered as icon only on small screens but which exposes the text label on large screens.
- `secondary`: A button with a smaller (uppercase) text and possibly an icon.
- `normal`: The default button type, which usually consists of an icon and text.

Only `main` buttons have a backround color. The other variants use DaisyUI's `btn-ghost` class, i.e. they do not have a background color. Those with text are as wide as it, except with the icon on top, when they fill the width as the ones with a background do.

The button is rendered as an `<a>` element if `href` is supplied. Otherwise a `<button>` element will be used. Be sure to provide an `onclick` event handler or other way of making the item interactive. A button with `href` is a link to assistive technology; a caller whose `href` button performs an action rather than navigating passes `role="button"`.

### Properties

- `text`: The required text of the button. If `variant` is `icon`, the text will be used as the `aria-label` and `title` for the button. You can override both by providing them as attributes, e.g. `aria-label="Another text"`.
- `suffix`: Plain text shown after `text`, in normal weight and the secondary colour, e.g. how long until the button can be pressed. It is part of the button's name. Not shown for the `icon` and `floating-icon` variants.
- `suffixProps`: Attributes of the element that holds `suffix`, e.g. an `id` that describes the button and a `data-testid`.
- `icon`: The name of the icon to use in the button or `null` if no icon should be used. Default: `'next'` if `variant='main'`, otherwise `null`
- `color`: The color of the button or text. Default: `'primary'`
- `disabled`: Whether the button is disabled. This can also be used with buttons rendered as `<a>` elements.
- `disabledReasonId`: The id of the visible sentence that says why the button is disabled. While the button is `disabled`, not `loading`, and given this, it stays in the Tab order: it is rendered as a `<button>` marked `aria-disabled="true"` instead of natively disabled, is described first by the sentence, before any description the caller gives, and a press of it, by any means, neither calls `onclick`, submits a form nor follows `href`, but calls `onDisabledPress`. It looks the same as a natively disabled button.
- `disabledReason`: The sentence that says why the button is disabled, for a reason that needs no place on the page. It behaves as `disabledReasonId` does, the button described by a hidden copy of the sentence, and shows the sentence as the button's tooltip, on hover and on keyboard focus but not on touch. Pass this or `disabledReasonId`, not both.
- `tooltipAlign`: Where the tooltip of a `disabledReason` stands: `'center'` over the button or `'end'`, with its end at the button's, for a button at the end of the page. Default: `'center'`
- `variant`: Type of the button, which defines it's appearance. Default: `'normal'`
- `tight`: Makes the `icon` variant as wide as it is high, for a button that stands flush in a field or a row. Default: `false`
- `iconPos`: Position of the icon in the button: `start`, `end` or `top`. Only relevant if `icon` is not `null` and `variant` is not `icon` or `floating-icon`. `top` is not supported by `main`, `prominent` and `responsive-icon`. Default: `end` for the icons `next`, `skip` and `skipNext`, otherwise `start`
- `loading`: Set to `true` to show a loading spinner instead of the possible icon and disable the button. Default: `false`
- `loadingText`: The text shown when `loading` is `true`. Default: `t('common.loading')`
- `href`: The URL to navigate to. If this is not supplied be sure to provide an `onclick` event handler or other way of making the item interactive.
- Any valid attributes of either an `<a>` or `<button>` element depending whether `href` was defined or not, respectively.

### Callbacks

- `onDisabledPress`: Called when the button is pressed while it is disabled with a `disabledReasonId` or a `disabledReason`, e.g. to move focus to the field that needs attention.

### Snippet Props

- `badge`: A snippet for adding a badge to the button.

### Accessibility

A natively disabled button is left out of the Tab order, so a keyboard or screen reader user never reaches it or learns why it cannot be pressed. Where a user can be stuck not knowing why, pass `disabledReasonId` with `disabled` and show the reason as text beside the button, or pass `disabledReason` when the reason is obvious enough to live in a tooltip. The tooltip shows on mouse hover and on keyboard focus, but never on touch, so a reason a touch user must read belongs beside the button. Screen readers hear the reason once, through the description; the tooltip's text is drawn by CSS. Keep the plain `disabled` for a button that waits for something in progress.

### Reactivity

Reactivity is not supported for the property `variant`.

### Usage

```tsx
<Button onclick={next} variant="main" icon="next"
text="Continue"/>
<Button onclick={skip} icon="skip" iconPos="top" color="secondary"
text="Skip this question"/>
<Button onclick={resend} aria-disabled="true"
text="Send again" suffix="(in 12s)"/>
<p id="save-reason">Fill in your name to save.</p>
<Button onclick={save} disabled={!name} disabledReasonId="save-reason"
onDisabledPress={() => nameField.focus()} text="Save"/>
<Button onclick={addToList} variant="icon" icon="add"
text="Add to list">
 {#snippet badge()}<InfoBadge text="5" />{/snippet}
</Button>
```

## Source

- Component: [apps/frontend/src/lib/components/button/Button.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/button/Button.svelte)
- Types: [apps/frontend/src/lib/components/button/Button.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/button/Button.type.ts)
