# Tabs

Show a tab title bar that can be used to switch between different tabs.

### Properties

- `tabs`: The tabs, each `{ label, id?, count?, mark? }`. A `mark` stands after the label: a dot, or the warning icon for a `warning` one, with its `label` as the tooltip and as what assistive technology reads.
- `id`: The base of the tab ids `${id}-tab-${index}` and of the panel id `${id}-panel`. Pass the same value to `tabPanelAttributes`. @default a per-instance id from `$props.id()`
- `activeTab`: The `id ?? label` of the active tab. Bind to this to change or read the active tab. When it is unset or matches no tab, the first tab is active. @default the first tab
- `transitionOnChange`: Cross-fade a local tab switch in a View Transition. @default false
- `inverted`: Whether the tabs stand on a `base-100` background, with the active one shaded, rather than the other way round. @default false
- Any valid attributes of a `<div>` element

### Callbacks

- `onChange`: Callback for when the user activates a tab, called with that tab. Note, it's preferable to just bind to the `activeTab` property instead.

### Accessibility

- Follows the WAI-ARIA tabs pattern: a `tablist` of native `<button role="tab">` elements, each with `aria-selected` and `aria-controls` pointing at the shared panel id.
- Roving tabindex: only the selected tab is in the tab order.
- `ArrowRight` and `ArrowLeft` move to the next and previous tab and wrap; `Home` and `End` move to the first and last tab. Moving focus also activates the tab (automatic activation). `Enter` and `Space` activate natively.
- The consumer marks its panel with the attributes from `tabPanelAttributes(id, tabs, activeTab)`, passing the same `id`.

### Usage

```tsx
<Tabs {id} bind:activeTab {tabs}/>
<div {...tabPanelAttributes(id, tabs, activeTab)}>…</div>
```

## Source

- Component: [apps/frontend/src/lib/components/tabs/Tabs.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/tabs/Tabs.svelte)
- Types: [apps/frontend/src/lib/components/tabs/Tabs.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/tabs/Tabs.type.ts)
