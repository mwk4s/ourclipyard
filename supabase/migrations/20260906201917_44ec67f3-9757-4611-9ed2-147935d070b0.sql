REVOKE ALL ON public.youtube_connections FROM anon, authenticated;
REVOKE ALL ON public.youtube_oauth_states FROM anon, authenticated;
GRANT ALL ON public.youtube_connections TO service_role;
GRANT ALL ON public.youtube_oauth_states TO service_role;

DROP POLICY IF EXISTS youtube_connections_own ON public.youtube_connections;
CREATE POLICY youtube_connections_select_own ON public.youtube_connections
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY youtube_connections_insert_own ON public.youtube_connections
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY youtube_connections_update_own ON public.youtube_connections
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY youtube_connections_delete_own ON public.youtube_connections
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

ALTER TABLE public.youtube_connections
  ADD COLUMN IF NOT EXISTS has_refresh_token boolean
  GENERATED ALWAYS AS (refresh_token IS NOT NULL) STORED;

DROP POLICY IF EXISTS youtube_oauth_states_own ON public.youtube_oauth_states;
CREATE POLICY youtube_oauth_states_select_own ON public.youtube_oauth_states
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY youtube_oauth_states_insert_own ON public.youtube_oauth_states
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY youtube_oauth_states_update_own ON public.youtube_oauth_states
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY youtube_oauth_states_delete_own ON public.youtube_oauth_states
  FOR DELETE TO authenticated USING (auth.uid() = user_id);