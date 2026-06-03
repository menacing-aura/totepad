# 10 New Features for TOTE NOTEPAD

A mix of organization, productivity, and AI features. All respect the current dark/light theme and design tokens.

## Features

1. **Tags** — Attach colored tags to notes; filter the sidebar by tag.
2. **Pin / Favorite notes** — Star a note to keep it at the top of the list.
3. **Search bar** — Live filter notes by title + content from the sidebar.
4. **Trash with restore** — Soft-delete: deleted notes go to a Trash view with Restore / Delete-forever (auto-purged after 30 days).
5. **Export to Markdown** — One-click download of a note as `.md`.
6. **Word count + reading time** — Live counter in the editor footer.
7. **Sort options** — Sort notes by Updated, Created, Title, or Favorites-first.
8. **AI auto-title** — Button to generate a concise title from the note's content (via existing `notes-ai` function).
9. **Duplicate note** — Clone a note with one click.
10. **Public share link** — Toggle a note as public and copy a read-only link (`/share/:token`) anyone can open.

## Technical Plan

**Database migration** (single migration):
- `notes` table: add `is_pinned bool`, `is_deleted bool`, `deleted_at timestamptz`, `share_token text unique`, `is_public bool`.
- New `tags` table: `id, user_id, name, color`.
- New `note_tags` join table: `note_id, tag_id`.
- RLS: tags & note_tags scoped to `auth.uid()`. Public read policy on `notes` when `is_public = true`.
- Trigger / scheduled cleanup: notes with `deleted_at < now() - 30 days` purged.

**Edge function changes**:
- Extend `notes-ai` with action `"title"` that returns a short generated title.

**Frontend changes** (`src/pages/Notes.tsx`, `NoteEditor.tsx`, new components):
- `SearchBar.tsx` + sort dropdown in sidebar header.
- `TagPicker.tsx` for assigning/creating tags on a note.
- Pin star button on each list item; pinned section rendered first.
- Trash view toggle in sidebar with Restore / Delete-forever actions.
- Editor footer: word count, reading time, Export `.md`, Duplicate, Share toggle (+ copy link), AI Title button.
- New public route `src/pages/SharedNote.tsx` at `/share/:token`, read-only rendering (no auth required).

## Notes
- Keeps current Groq → OpenRouter → Lovable AI fallback chain.
- No new third-party packages; uses existing shadcn/ui, lucide-react, sonner.
- All colors via existing semantic tokens — no hardcoded hex.
