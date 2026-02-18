
-- Drop the restrictive policy and replace with a proper permissive one
DROP POLICY IF EXISTS "News is publicly readable" ON public.news;

CREATE POLICY "News is publicly readable"
ON public.news
FOR SELECT
TO public
USING (true);
