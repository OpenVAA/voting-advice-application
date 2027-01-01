# ClearAnswersModal

# Clear answers modal

A dialog that asks whether to clear the voter's answers. It says when the pinned questions are cleared with them, and offers to clear the bookmarks too when there are any.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `onClear`: Called once the answers are cleared and the dialog has closed and given the focus back, so that the caller can move it. Default: `undefined`

### Bindable functions

- `openModal`: Opens the dialog.

### Usage

```tsx
<ClearAnswersModal bind:this={modalRef} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/clearAnswers/ClearAnswersModal.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/clearAnswers/ClearAnswersModal.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/clearAnswers/ClearAnswersModal.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/clearAnswers/ClearAnswersModal.type.ts)
