# Phase 209: Admin Nomination Review and Party Confirmation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-04
**Phase:** 209-admin-nomination-review-and-party-confirmation
**Areas discussed:** Resolving a request, Queue shape, Correcting nominations, Telling the candidate

---

## Resolving a request

### Confirm action

| Option | Selected |
|--------|----------|
| Link or create | ✓ |
| Link to existing only |  |
| Create new only |  |

**User's choice:** Link or create: link to an existing party nomination in the election, or create the party and its nomination from the (editable) name; the request key is cleared

### Reject effect

| Option | Selected |
|--------|----------|
| Stands alone, unconfirmed | ✓ |
| Delete the nomination |  |
| Keep request, mark rejected |  |

**User's choice:** Request key cleared, nomination stays unconfirmed with no parent; where a parent is required, rejecting means picking an existing party

### Confirm nomination in same step

| Option | Selected |
|--------|----------|
| Separate step | ✓ |
| Confirm together |  |
| Option on the dialog |  |

**User's choice:** Separate step; resolving only clears the block

### Who may resolve

| Option | Selected |
|--------|----------|
| nomination.confirm holders | ✓ |
| All Admin App users |  |

**User's choice:** nomination.confirm holders only; project editors see the queue but cannot resolve

---

## Queue shape

### Location

| Option | Selected |
|--------|----------|
| (free text) New 'Pending tasks' page | ✓ |
| New Nominations page |  |
| Tab in Contestants |  |
| Badge on contestant rows |  |

**User's choice:** A new 'Pending tasks' (or similar) Admin App page holding the queue

### Grouping

| Option | Selected |
|--------|----------|
| By requested name per election | ✓ |
| One row per nomination |  |

**User's choice:** By requested name per election; one resolution applies to all, individuals can be deselected

### Kinds

| Option | Selected |
|--------|----------|
| One queue, kind column + filter | ✓ |
| Separate sections |  |

**User's choice:** One queue with a kind column and filter

### Placeholder actions

| Option | Selected |
|--------|----------|
| Confirm or merge or delete | ✓ |
| Confirm or delete only |  |
| You decide |  |

**User's choice:** Confirm, merge (repoint children to existing parent, delete placeholder) or delete (children stand alone, unconfirmed)

### Name-change requests (operator addition)

| Option | Selected |
|--------|----------|
| Fold into 209 as a new req | ✓ |
| Backlog as its own phase |  |

**User's choice:** Fold into 209 as new requirement ADMIN-08: every contestant type can request a name change from the profile; the request appears in the Pending tasks queue with approve/reject

### Who may request name changes

| Option | Selected |
|--------|----------|
| Every contestant type | ✓ |
| Candidates only |  |

**User's choice:** Every contestant type (candidates: first/last name; parties: name per locale, short name)

---

## Correcting nominations

### Surface

| Option | Selected |
|--------|----------|
| Panel + act-as editor | ✓ |
| Native admin editor |  |
| Act-as only |  |

**User's choice:** Nominations panel on the admin contestant page (read-only list, per-nomination confirm/unconfirm, parent status); 'Edit nominations' opens the act-as nomination editor

### Admin-only abilities

| Option | Selected |
|--------|----------|
| Per-nomination confirm | ✓ |
| Election symbol / number | ✓ |
| Bypass nominationsLocked | ✓ |
| Bulk confirm | ✓ |

**User's choice:** Per-nomination confirm; election symbol; bypass nominationsLocked (via act-as, D-39); bulk confirm

### Conflicts

| Option | Selected |
|--------|----------|
| Yes, D-15/D-16 as is | ✓ |
| Also notify live |  |

**User's choice:** D-15/D-16 as is; E2E proves refusal for an admin panel confirm and a queue resolution

### Symbol

| Option | Selected |
|--------|----------|
| Editable in admin panel too | ✓ |
| Admin-only once confirmed |  |
| Admin-only always |  |

**User's choice:** Editable inline in admin panel too; contestants keep editing it; admin edit keeps confirmed (D-47), contestant edit unconfirms

### Bulk confirm

| Option | Selected |
|--------|----------|
| Queue kind | ✓ |
| Contestant list multi-select |  |
| Both |  |

**User's choice:** Queue kind 'Unconfirmed nominations' with multi-select confirm; 'Confirm all' on the contestant panel

---

## Telling the candidate

### Channel

| Option | Selected |
|--------|----------|
| In-app status + notice mail | ✓ |
| In-app status only |  |
| Mail only on rejection |  |

**User's choice:** In-app status + notice mail

### Rejection reason

| Option | Selected |
|--------|----------|
| Optional free-text reason | ✓ |
| No reason |  |
| Required reason |  |

**User's choice:** Optional free-text reason

### After rejection in app

| Option | Selected |
|--------|----------|
| A dismissible notice | ✓ |
| Nothing persistent |  |

**User's choice:** A dismissible notice

---

## Operator notes

- At the queue-location question the operator answered free-text: "New Pending tasks or similar page. Let's also allow candidates to request a change to their name in profile. It should appear in the queue as well." Name-change requests were flagged as a new capability, and the operator chose to fold them into Phase 209 as ADMIN-08, for every contestant type.

## Claude's Discretion

- Storage of name-change requests and rejection notices; the fields a created party gets; queue paging, sort and navigation badge; the shape of the group-resolution call (see 209-CONTEXT.md § Claude's Discretion).

## Deferred Ideas

- A realtime notice to an open contestant editor (declined).
- Bulk confirm from the contestant list (declined in favour of the queue's kind 4).

---

## Follow-up (operator, 2026-12-04, after the context was written)

"In the queue list, reuse existing table components and allow selecting multiple and performing actions on them (at least accept/reject)."

Recorded as D-64 (generalise the Phase 208 `ContestantTable` into one admin table with optional selection) and D-65 (row checkboxes, select-all, a bulk bar with Accept and Reject whose meaning per kind is tabulated; choice-needing actions stay single-row; per-row atomic results). The per-kind meanings are Claude's proposal on the operator's instruction.
