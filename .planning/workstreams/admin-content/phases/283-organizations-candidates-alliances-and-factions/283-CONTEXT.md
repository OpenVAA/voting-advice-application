# Phase 283 context: Organizations, Candidates, Alliances and Factions

**Goal:** an admin creates and maintains every kind of entity. Requirements ENT-01 to ENT-05. Started on the coordinator's go-ahead (2026-12-24), a reversible choice.

## Decisions
- **D-01 Four described collections.** `openvaa-entities` v1 describes the four tables, so the editor, the lists and later the import (286) come from one description.
- **D-02 The existing contestant pages stay.** Candidates and parties keep their list and page, which hold accounts and nominations. The full editor is a page beside them; alliances and factions get the described list.
- **D-03 Three database functions for all four types.** They hold the permission check, the version check, the merge of answers and the audit rows. They are SECURITY DEFINER, because an entity's own editor shares the database role and must not gain the columns only an admin writes.
- **D-04 Image and answers after creation.** A file is stored under the entity's id, so the editor opens again after a create.
- **D-05 A delete is previewed, always.** An entity under whose nomination others are listed is not deleted, since theirs would go too.
- **D-06 An alliance's members are derived** from the nominations under it. The table holds no such list, and the nominations decide.
- **D-07 Visibility is told with its reasons:** confirmation, confirmed nomination, the parents of the nomination, and whether the project is open to voters.
