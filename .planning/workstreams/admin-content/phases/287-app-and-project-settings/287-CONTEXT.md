# Phase 287 context: App and project settings

**Goal:** an admin changes how the application behaves without touching the database. Requirements SET-01 to SET-05. Started on the coordinator's go-ahead (2026-12-24), a reversible choice, with no pull request and nothing deployed.

## Decisions
- **D-01 One description of every setting** (`settingsFields.ts`), in twelve groups with a page each. A test fails for a stored key without a field or a reason.
- **D-02 Saved member by member.** The database sets and removes the changed paths and keeps every other member, unknown ones included.
- **D-03 The guard is the group's values, not the row's version,** so two admins on different groups both keep their change.
- **D-04 Returning to the default removes the stored value,** so a later change of the default reaches the project.
- **D-05 Contradictions warn and never block;** what takes something from the public is confirmed first.
- **D-06 Maintenance does not close the Admin App,** or nobody could end it there.
- **D-07 Status, address and features are shown only;** the account's administrators set them.
- **D-08 `ext` has no form,** because it belongs to the downstream repository.
