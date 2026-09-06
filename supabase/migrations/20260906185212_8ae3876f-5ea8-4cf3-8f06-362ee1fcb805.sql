DROP POLICY IF EXISTS youtube_oauth_states_own ON public.youtube_oauth_states;
CREATE POLICY youtube_oauth_states_own ON public.youtube_oauth_states
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
