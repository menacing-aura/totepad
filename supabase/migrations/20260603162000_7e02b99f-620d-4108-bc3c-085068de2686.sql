
-- Notes: new columns
ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS color text,
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS share_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS notes_user_trash_idx ON public.notes(user_id, is_deleted);
CREATE INDEX IF NOT EXISTS notes_share_idx ON public.notes(share_token) WHERE share_token IS NOT NULL;

-- Public read policy: any anon/auth user may read a note if it's public AND not deleted.
DROP POLICY IF EXISTS "Public can view shared notes" ON public.notes;
CREATE POLICY "Public can view shared notes"
  ON public.notes
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true AND is_deleted = false AND share_token IS NOT NULL);

GRANT SELECT ON public.notes TO anon;

-- Tags table
CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#94a3b8',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tags TO authenticated;
GRANT ALL ON public.tags TO service_role;

ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own tags" ON public.tags;
CREATE POLICY "Users manage own tags"
  ON public.tags
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Note <-> Tag join
CREATE TABLE IF NOT EXISTS public.note_tags (
  note_id uuid NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (note_id, tag_id)
);

CREATE INDEX IF NOT EXISTS note_tags_user_idx ON public.note_tags(user_id);
CREATE INDEX IF NOT EXISTS note_tags_tag_idx ON public.note_tags(tag_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.note_tags TO authenticated;
GRANT ALL ON public.note_tags TO service_role;

ALTER TABLE public.note_tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own note tags" ON public.note_tags;
CREATE POLICY "Users manage own note tags"
  ON public.note_tags
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Purge function: deletes trashed notes older than 30 days for the calling user.
CREATE OR REPLACE FUNCTION public.purge_old_trash()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.notes
  WHERE is_deleted = true
    AND deleted_at IS NOT NULL
    AND deleted_at < now() - INTERVAL '30 days'
    AND user_id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.purge_old_trash() TO authenticated;
