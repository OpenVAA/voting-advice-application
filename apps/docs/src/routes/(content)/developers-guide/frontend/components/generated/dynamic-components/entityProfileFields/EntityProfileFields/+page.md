# EntityProfileFields

The identity, image and colour fields of an entity's profile, as the Contestant App's profile page shows them. Every value comes in as a prop and every edit goes out through a callback, so the fields render wherever the app context is set, in the Contestant App and in the Admin App alike.

- The name fields are read from the descriptor of the entity's type: a candidate's first and last name as single-line fields, an organization's name and short name with a field for each locale. While `nameEditable` is `false` they are locked, show no help line and are not marked as required.
- The single-line name fields and the caller's `lockedRows` follow each other in one list.
- The image is rendered when `image` is passed, the colour when `color` is passed and the type is offered one.
- With `identityFrame` and `editableFrame`, the name fields and the image and colour are rendered inside the caller's elements; without them, inside one `<div>` of the component.

### Properties

- `type`: the entity type whose fields are rendered.
- `values`: the values the name fields show.
- `nameEditable`: whether the name fields can be edited.
- `requiredLocale`: the locale a required name held by locale needs an entry in. Default: the project's default locale.
- `nameNoteId`: the id of the element that describes the name fields.
- `onNameChange`: called with a name field's property and its new value.
- `color`: the colour field's value, callback and lock, and a callback told the field's inline error, which is set while the field holds an entry it refused and so did not hand on.
- `image`: the image field's value, callback, lock and a control after its upload button.
- `lockedRows`: further fields after the single-line name fields.
- `identityFrame`, `editableFrame`: the caller's elements around the two parts.
- `onShadedBg`: whether the fields are on a dark (`base-300`) background. Default: `false`
- `testIdPrefix`: a prefix added to every test id. Default: `''`
- Any valid attributes of a `<div>` element, given to the component's own `<div>` when no frame is passed.

### Usage

```tsx
<EntityProfileFields
  type="organization"
  values={{ text: {}, byLocale: { name: { en: 'Green Party' } } }}
  nameEditable
  onNameChange={(property, value) => (names[property] = value)}
  color={{ value: color, onChange: (value) => (color = value) }}
  testIdPrefix="admin-create-party-"
/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityProfileFields/EntityProfileFields.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityProfileFields/EntityProfileFields.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityProfileFields/EntityProfileFields.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityProfileFields/EntityProfileFields.type.ts)
