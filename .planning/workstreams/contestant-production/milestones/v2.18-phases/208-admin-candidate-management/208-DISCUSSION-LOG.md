# Phase 208: Admin Candidate Management - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-02
**Phase:** 208-admin-candidate-management
**Areas discussed:** Simulated login as a contestant (added by the operator), Account fixes, Entity fields editable, List and search, Concurrent edits, Phase size

---

## Simulated login as a contestant

| Question | Options | Selected |
|----------|---------|----------|
| Mechanism | Act-as mode / Real session as the user / Read-only preview | Act-as mode |
| Reach | All editing screens / Profile and answers only / Profile only | All editing screens |
| Lock | Admin bypasses lock / Lock binds admin too | Admin bypasses lock |
| Entry | Button on candidate page / New tab | Button on candidate page |
| Names in act-as | Admin candidate page only / Editable in act-as too | Admin candidate page only |
| Candidate without account | Yes / No | Yes |

## Account fixes

| Question | Options | Selected |
|----------|---------|----------|
| Which repairs | Change address / Send sign-in link / Invitation state / Detach the account | All four, **plus copying the sign-in link to send by hand** (free text) |
| Address applied | Applied at once / New address confirms | Applied at once |
| Shown | Support summary / Address only | Support summary |
| Copied-link guard | Short-lived, logged / Mailed links only / No extra guard | Short-lived, logged |
| Link kind | Follow account state / Always recovery | Follow account state |
| Detach | Grant only / Grant and lone user | Grant only |

## Entity fields editable

| Question | Options | Selected |
|----------|---------|----------|
| Fields | Admin-only fields / Full profile form / Names only | Admin-only fields |
| Confirmed flag | Yes, both ways / Not in this phase | Yes, both ways |

## List and search

| Question | Options | Selected |
|----------|---------|----------|
| Columns | Support columns / Name and state | Free text: support columns + a nomination column per election ("{n} nominations" for several; symbol, party if applicable, constituency, check when confirmed), email, identifier, external_id; **generalise to contestant editing** (party -> alliance for parties) |
| Search | Name and address / Name only | Free text: any displayed column; of the nominations, only the election symbol |
| Paging | Server-side paging / Load all | Server-side paging |
| Entity types | Candidates + parties / All four / Generic code, candidates only | Candidates + parties |
| Identifier | external_id + ballot no. / Something else | Free text: the identifier saved from bank authentication; external_id in its own column; election symbol confirmed |
| List shape | Tab per type / One mixed list | Tab per type |
| Bank-ID display | Masked, exact-match search / Shown in full / Search-only | Masked, but search on the rendered string; mask structure configurable in the identity-provider config; never throws on unexpected input |

## Concurrent edits

| Question | Options | Selected |
|----------|---------|----------|
| Conflict | Guarded like NOM-09 / Disjoint fields, last write wins | Guarded like NOM-09 |
| Act-as clash | Same rule / Warn on entry | Same rule |
| Audit | Audit log table / Server log only | Audit log table |

## Phase size

| Question | Options | Selected |
|----------|---------|----------|
| Split | 208 + 208.1 (act-as) / One phase | 208 + 208.1 |

## Claude's Discretion

Service-role route shape, audit table schema, column-map structure, default mask pattern and config key, notice mail wording.

## Deferred Ideas

Alliances and factions in the contestant admin (code generic, screens not shipped).
