DROP POLICY IF EXISTS "Public can view shared notes" ON public.notes;

CREATE OR REPLACE FUNCTION public.get_shared_note(_token text)
RETURNS TABLE (id uuid, title text, content text, updated_at timestamptz, color text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT n.id, n.title, n.content, n.updated_at, n.color
  FROM public.notes n
  WHERE n.share_token IS NOT NULL
    AND length(_token) >= 16
    AND n.share_token = _token
    AND n.is_public = true
    AND n.is_deleted = false
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_note(text) TO anon, authenticated;