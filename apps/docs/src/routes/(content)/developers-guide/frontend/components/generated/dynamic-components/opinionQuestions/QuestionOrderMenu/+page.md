# QuestionOrderMenu

The choice of the order of opinion questions, as a small button that names the one in effect and opens a menu of them.

### Properties

- `order`: The order in effect.
- `orders`: The orders to choose from.
- `align`: Where the menu hangs below its button, as in `Menu`. Default: `'start'`
- Any valid attributes of a `<div>` element
- The CSS variable `--order-outline`: The colour of the focus outline. Default: `var(--color-base-content)`

### Callbacks

- `onOrder`: Called with the order the user chooses.

### Usage

```tsx
<QuestionOrderMenu order={ordering.order} orders={ordering.orders} onOrder={(id) => (picked = id)} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/opinionQuestions/QuestionOrderMenu.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/QuestionOrderMenu.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/opinionQuestions/QuestionOrderMenu.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/QuestionOrderMenu.type.ts)
