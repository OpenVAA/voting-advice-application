# StatusMessage

Displays an error or success message, either centered in the available area with a large emoji or inline with a small one. The emoji is hidden from assistive technology in both layouts, so that the message is what is spoken. Use `ErrorMessage` or `SuccessMessage` rather than this component directly.

### Properties

- `kind`: Whether the message reports an `'error'` or a `'success'`, which sets its colour and emoji.
- `inline`: Whether to show an inline version of the message. By default the message tries to center itself in the available area and displays a large emoji. Default: `false`
- `message`: The message to display.
- `content`: Content shown below the message in the default, non-inline layout.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<StatusMessage kind="success" inline message="Password saved!" />
```

## Source

- Component: [apps/frontend/src/lib/components/statusMessage/StatusMessage.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/statusMessage/StatusMessage.svelte)
- Types: [apps/frontend/src/lib/components/statusMessage/StatusMessage.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/statusMessage/StatusMessage.type.ts)
