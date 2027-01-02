# Expander

A component for expanders that contain a title and some content. Use the `variant` prop to specify the expander type.

- `read-more`: the default style of the expander. Used, for example, for getting
  more information about a question.
- `question`: a more prominent style of the expander. Used in question listings
  to display a question that can be expanded to reveal further information.
- `category`: the most prominent style of the expander. Used for collapsible
  categories of items, such as questions.
- `question-help`: used to display questions and answers in the style of the help page.

### Properties

- `title`: The visible text of the toggle button, which also names the button. Either a string or a snippet; a snippet renders inside the button, so it must contain phrasing content only.
- `iconColor`: The color of the next-icon that is used in the expander. Default: `'secondary'`
- `iconPos`: The position of the next-icon that is used in the expander. Default: `'text'`
- `titleClass`: Variable with which to configure the expanders title if no variants are in use.
- `contentClass`: Variable with which to configure the expanders content if no variants are in use.
- `defaultExpanded`: Variable used to define if the expander is expanded or not by default.
- `expanded`: Whether the expander is expanded. Bindable, for a caller that holds the state. Default: `defaultExpanded`
- `headingLevel`: The level of the heading, from 2 to 6, that the toggle button is wrapped in. Without it, the button is in no heading.
- `buttonProps`: Attributes of the toggle button, such as its `id`.
- `variant`: Variable used to define a variant for the expander.
- Any valid attributes of a `<div>` element, applied to the wrapper.

You should not try to use a variant and customize at the same time.

### Callbacks

- `onExpand`: Triggered when the expander is expanded.
- `onCollapse`: Triggered when the expander is collapsed.

### Accessibility

- The expander follows the WAI-ARIA disclosure pattern: the toggle is a native button of type `button`, named by the title, so it never submits a surrounding form.
- `aria-expanded` on the button reflects the state. While expanded, `aria-controls` names the content element; while collapsed the content is not rendered and the button names no controlled element.
- Enter and Space operate the button natively.
- With `headingLevel`, the button is the only content of a heading, so the expander is listed among the page's headings.

### Usage

```tsx
<Expander title="Example title">
  <p>Example content<p/>
</Expander>

<Expander title="Example title" variant="category"  iconColor="primary"
  titleClass="bg-base-100 text-primary" contentClass="bg-base-300 text-info font-bold">
  <p>Example content<p/>
</Expander>
```

## Source

- Component: [apps/frontend/src/lib/components/expander/Expander.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/expander/Expander.svelte)
- Types: [apps/frontend/src/lib/components/expander/Expander.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/expander/Expander.type.ts)
