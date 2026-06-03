
CREATE OR REPLACE FUNCTION public.purge_old_trash()
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  DELETE FROM public.notes
  WHERE is_deleted = true
    AND deleted_at IS NOT NULL
    AND deleted_at < now() - INTERVAL '30 days'
    AND user_id = auth.uid();
$$;
