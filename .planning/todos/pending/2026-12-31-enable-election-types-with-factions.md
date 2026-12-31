---
created: 2026-12-31
title: Enable election types with factions
area: admin
tags: [factions, nominations, setup, admin]
keywords: [faction, organization_list, nomination shape, election type]
source: Operator, spike 058 (Admin App, second round)
files:
  - packages/data/src/objects/election/nominationShape.ts
  - apps/frontend/src/lib/admin/features.ts
  - apps/frontend/src/lib/admin/nominations/nominationDraft.ts
  - apps/frontend/src/lib/admin/nominations/labels.ts
---

# Enable election types with factions

## Problem

Factions are hidden from the Admin App's Home and menu, because no election type an administrator can choose says that it has them. The data model and the database know them: `organization_list` and `organization_list_and_independents` accept a faction between a party and its candidates (`allowedParentTypes` with `factions: true`, `public.nomination_shape_rule`), and the page `(protected)/factions` exists.

## Solution

Let the election's type say whether its lists have factions, in the setup wizard and in the election's settings. Show Factions under Contestants, and a faction in the nomination form, only when an election of the project has them.

## To decide

- A switch on the election beside its type, or types of their own.
- What happens to stored factions when the switch is turned off.
- Whether voters see factions in the results of such an election.
