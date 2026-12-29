# ShareAction

# Share action

The top-bar button that shares the Voter App, shown while the page's `share` action is on.

- A press hands the `dynamic.share.title` and `dynamic.share.description` texts and the link to the Web Share API where the browser has it. A cancelled share copies nothing. A press while a share is unfinished does nothing.
- Any other failure, or a browser without the Web Share API, copies the link instead and announces `components.share.linkCopied`, or `components.share.copyFailed`, in a polite live region and in a small toast under the button, both emptied after four seconds. While it is shown, the toast is marked `data-share-toast` and `data-header-overlay`, which raises the header above the page.
- The link is always the front page in the current locale, made absolute against the request origin, never the current page: a shared link carries no answers, selections or results. Its preview is drawn by `OpenGraphTags`.
- Only the browser's own share sheet and clipboard are used: no third-party share endpoint is contacted.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Tracking events

- `share`: Dispatched when a share has ended: with `method: 'sheet'` and the outcome `completed` or `cancelled` for the browser's share sheet, or with `method: 'clipboard'` and the outcome `completed` for a copied link. A failed copy dispatches nothing.

### Usage

```tsx
<ShareAction />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte)
