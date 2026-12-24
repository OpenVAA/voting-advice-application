# SupportModal

The support dialog, mounted once in the root layout. While mounted it registers its opener on the app context as `openSupportModal`, and withdraws it when unmounted; an opener passes the failure the user asks about, the entity and an address to prefill. Each opening shows a new `SupportForm`, which restores the draft a closed one left.

### Properties

- `title`: The title of the dialog. Default: `t('support.title')`
- Any valid properties of a `<Modal>` component.

### Usage

```tsx
<SupportModal />
<Button onclick={() => ctx.openSupportModal.current?.({ failure: 'read-failure' })} text="Contact support" />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/support/SupportModal.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/support/SupportModal.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/support/SupportModal.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/support/SupportModal.type.ts)
