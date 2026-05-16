ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS notes_user_pinned_idx ON public.notes (user_id, pinned DESC, updated_at DESC);