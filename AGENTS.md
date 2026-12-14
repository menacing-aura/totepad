# Architecture rules
- Store notebook, archive, workflow, reminder, and goal metadata on notes; they share note ownership and access rules.
- Capture previous note content with a database trigger in owner-readable note_revisions; history must cover edits from the editor and agent tools.
- Keep writing-tool text transformations in src/lib/writing-tools.ts and cover them with focused unit tests; editor commands should share those helpers.
- Honor prefers-reduced-motion for all decorative and transition animations.
