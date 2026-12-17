# NameChangeRequest

What the profile shows of an entity's name change requests: the button that asks for one, the dialog it opens, the request waiting for the administrators and their decisions.

- A request is offered only while the names are locked because the entity is confirmed (`locked-confirmed`), and not while contestant editing is locked, under which the backend refuses it. An unconfirmed entity edits its names directly.
- The dialog shows the profile's own name fields, through `EntityProfileFields`, filled with the pending request's names or, with none pending, the names the entity holds. A candidate asks for a first and last name, an organization for a name and a short name by locale. Send is available once every required name is filled and the names differ from the held ones. Until then it is disabled but stays in the Tab order: the sentence above it says which of the two is lacking and is its description, and a press of it moves focus to the first field. A request that lands closes the dialog and the notices are read again; a refused one keeps the dialog and its values and says why.
- The dialog's fields are a form that Send submits, also on Enter in a field.
- A pending request is shown as waiting for the administrators. A new request replaces it, which the dialog says.
- Each decided request is shown, approved or not accepted, a rejection with the administrator's reason as text, until the user dismisses it.
- While an administrator acts as the entity (`locked-act-as`), the pending request and the decisions are shown and nothing is offered: no request and no dismissal.
- A request or a dismissal writes no entity row, so the profile's own save is untouched.

### Properties

- `type`: the entity's type.
- `currentNames`: the names the entity holds.
- `nameState`: the state of the entity's name fields.
- `editingLocked`: whether contestant editing is locked.
- `notices`: the entity's notices, from `createEntityNotices`.
- `requestNameChange`: sends a request for the names.
- `onStale`: called when the backend refuses a request because the page's state is out of date. @default undefined
- Any valid attributes of a `<div>` element.

### Tracking events

- `nameChange_requested`: Sent once a request lands, with no attributes. Nothing is sent for a refused request; the tracking service sends nothing while an administrator acts as the entity.

The test ids are `profile-name-request-open`, `-dialog`, `-submit`, `-submit-reason`, `-cancel`, `-problem`, `-pending`, `-notice`, `-reason`, `-dismiss`, `-dismiss-failed` and `-load-failed`; the dialog's fields carry the prefix `name-request-`.

### Usage

```tsx
<NameChangeRequest
  type="candidate"
  currentNames={nameValues}
  nameState={currentNameState}
  editingLocked={contestantCtx.answersLocked}
  {notices}
  requestNameChange={contestantCtx.requestNameChange} />
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte)
- Types: [apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.type.ts)
