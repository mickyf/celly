-- Fixes for the warnings of `supabase db advisors`. No change in behaviour.

-- function_search_path_mutable: don't let the caller decide where names resolve.
ALTER FUNCTION public.handle_updated_at() SET search_path = '';
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
ALTER FUNCTION public.update_wine_quantity_on_movement() SET search_path = public, pg_temp;

-- auth_rls_initplan: with a sub-select, auth.uid() is evaluated once per query
-- instead of once per row. Applies to every policy with the plain owner check.
DO $$
DECLARE
  policy record;
  owner_check CONSTANT text := '((SELECT auth.uid()) = user_id)';
BEGIN
  FOR policy IN
    SELECT tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND '(auth.uid() = user_id)' IN (qual, with_check)
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I', policy.policyname, policy.tablename)
      || CASE WHEN policy.qual IS NOT NULL THEN ' USING ' || owner_check ELSE '' END
      || CASE WHEN policy.with_check IS NOT NULL THEN ' WITH CHECK ' || owner_check ELSE '' END;
  END LOOP;
END $$;
