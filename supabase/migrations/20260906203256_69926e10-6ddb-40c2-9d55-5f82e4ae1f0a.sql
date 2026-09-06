ALTER TABLE public.topics
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS start_time text,
  ADD COLUMN IF NOT EXISTS end_time text,
  ADD COLUMN IF NOT EXISTS score_error numeric;

ALTER TABLE public.clips
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

DO $$ BEGIN
  CREATE TYPE public.insight_confidence AS ENUM ('low','medium','high');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.insights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  finding text NOT NULL,
  confidence public.insight_confidence NOT NULL DEFAULT 'low',
  sample_size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.insights TO authenticated;
GRANT ALL ON public.insights TO service_role;

ALTER TABLE public.insights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS insights_select_own ON public.insights;
CREATE POLICY insights_select_own ON public.insights FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS insights_insert_own ON public.insights;
CREATE POLICY insights_insert_own ON public.insights FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS insights_update_own ON public.insights;
CREATE POLICY insights_update_own ON public.insights FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS insights_delete_own ON public.insights;
CREATE POLICY insights_delete_own ON public.insights FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS insights_channel_created_idx ON public.insights (channel_id, created_at DESC);