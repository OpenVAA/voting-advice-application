# HeadingGroup

Used to group the page's main headings, such as a pre-heading (kicker) and the main title.

### Properties

- `aria-roledescription`: The Aria role description of the `<hgroup>` element. Default: `t('components.headingGroup.roleDescription')`
- `role`: The Aria role of the `<hgroup>` element. Default: `'group'`
- Any valid attributes of a `<hgroup>` element.

### Snippets

- `children`: the contents of the heading group.

### Usage

```tsx
<HeadingGroup>
  <PreHeading><CategoryTag {category} /></PreHeading>
  <h1>{question.text}</h1>
</HeadingGroup>
```

## Source

- Component: [apps/frontend/src/lib/components/headingGroup/HeadingGroup.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/headingGroup/HeadingGroup.svelte)
- Types: [apps/frontend/src/lib/components/headingGroup/HeadingGroup.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/headingGroup/HeadingGroup.type.ts)
