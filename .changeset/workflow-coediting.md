---
'@kraftwizard/workflow-builder': minor
---

Co-editing, presence and comments. Pass `collab: { adapter, me }` and several people edit one workflow at once: the editor merges edits per setting of each step, per connection, note, group and saved test, and per workflow field, by Lamport clock, so concurrent edits to different things all survive and the same setting ends the same for everyone; an undo never reverts someone else's edit (the store's new `applyRemote`). The toolbar shows who else is here, steps show who has them selected, and a Comments panel holds threads on each step, with replies and resolving. The transport is the host's `CollabAdapter` — plain JSON messages over any channel; `createMemoryCollab()` is an in-page fake. The session's code and the Comments panel load only when used.
