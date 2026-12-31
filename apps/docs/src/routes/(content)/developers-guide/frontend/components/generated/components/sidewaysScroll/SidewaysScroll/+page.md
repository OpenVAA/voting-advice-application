# SidewaysScroll

A box that scrolls sideways when its content is wider than it.

### Properties

- `label`: The name of the region the box becomes while it scrolls.
- `children`: The content.
- Any valid attributes of a `<div>` element

### Accessibility

- While the content is wider than the box, the box is a named region in the tab order, so that it can be scrolled with the keyboard.

### Usage

```tsx
<SidewaysScroll label={caption}>
  <table>…</table>
</SidewaysScroll>
```

## Source

- Component: [apps/frontend/src/lib/components/sidewaysScroll/SidewaysScroll.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/sidewaysScroll/SidewaysScroll.svelte)
- Types: [apps/frontend/src/lib/components/sidewaysScroll/SidewaysScroll.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/sidewaysScroll/SidewaysScroll.type.ts)
