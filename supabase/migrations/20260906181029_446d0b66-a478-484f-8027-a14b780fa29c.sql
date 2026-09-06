ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT 'US';

CREATE TABLE public.trending_videos (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  youtube_video_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  channel_title text NOT NULL DEFAULT '',
  views bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  published_at timestamptz NOT NULL DEFAULT now(),
  duration_seconds integer NOT NULL DEFAULT 0,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel_id, youtube_video_id)
);

CREATE INDEX trending_videos_channel_idx ON public.trending_videos (channel_id, views DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trending_videos TO authenticated;
GRANT ALL ON public.trending_videos TO service_role;

ALTER TABLE public.trending_videos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trending_videos_own" ON public.trending_videos
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);