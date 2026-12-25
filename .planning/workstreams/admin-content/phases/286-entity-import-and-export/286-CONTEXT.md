# Phase 286 context: Entity import and export

**Goal:** candidates, organizations, alliances and factions move in and out with nominations, invitations and answers. Requirements IO-02, IO-03, IO-05 to IO-08. Started on the coordinator's go-ahead (2026-12-24), a reversible choice, with no mail sent.

## Decisions
- **D-01 One file for the four kinds** (`openvaa-entities`), with nominations, answers and an invitation as members of an entity's row.
- **D-02 An import never removes a nomination.** The preview counts those the file does not name.
- **D-03 The commit is one database call.** `admin_import_entities` calls the functions the pages already use, so every rule and audit row is theirs.
- **D-04 An invitation is made and never mailed.** Announcing stays the act of Phase 284. A contestant that can be reached already gets no other invitation.
- **D-05 Codes are in the answer alone** and downloaded at once; the database holds hashes.
- **D-06 Addresses and answers are asked for** in an export of entities. A project file holds answers unless they are unticked.
- **D-07 A project file is JSON only** and joins the rules of the structure, question and entity imports.
- **D-08 The time limit is the database's**, 50 s, below the 60 s of the servers in front of it, so a too large import is undone and told.
