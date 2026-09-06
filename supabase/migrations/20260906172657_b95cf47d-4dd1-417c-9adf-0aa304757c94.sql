CREATE TYPE public.topic_status AS ENUM ('idea','sourcing','edited','posted');
CREATE TYPE public.topic_source AS ENUM ('ai','manual');

CREATE TABLE public.channels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  handle TEXT NOT NULL,
  channel_url TEXT,
  youtube_channel_id TEXT,
  niche TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  clip_style TEXT NOT NULL DEFAULT '',
  weekly_target INT NOT NULL DEFAULT 8,
  accent_color TEXT NOT NULL DEFAULT '#D6FF3F',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channels TO authenticated;
GRANT ALL ON public.channels TO service_role;
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "channels_own" ON public.channels FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.topics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  channel_id UUID NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  search_term TEXT NOT NULL DEFAULT '',
  hook TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT '',
  score INT NOT NULL DEFAULT 0,
  status public.topic_status NOT NULL DEFAULT 'idea',
  target_date DATE,
  position INT NOT NULL DEFAULT 0,
  source public.topic_source NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.topics TO authenticated;
GRANT ALL ON public.topics TO service_role;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "topics_own" ON public.topics FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX topics_channel_idx ON public.topics(channel_id);

CREATE TABLE public.channel_stats (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  channel_id UUID NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  subscribers BIGINT NOT NULL DEFAULT 0,
  views BIGINT NOT NULL DEFAULT 0,
  video_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (channel_id, date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channel_stats TO authenticated;
GRANT ALL ON public.channel_stats TO service_role;
ALTER TABLE public.channel_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "channel_stats_own" ON public.channel_stats FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.clips (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  channel_id UUID NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  topic_id UUID REFERENCES public.topics(id) ON DELETE SET NULL,
  youtube_video_id TEXT,
  title TEXT NOT NULL,
  posted_at DATE NOT NULL DEFAULT CURRENT_DATE,
  views BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clips TO authenticated;
GRANT ALL ON public.clips TO service_role;
ALTER TABLE public.clips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clips_own" ON public.clips FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX clips_channel_idx ON public.clips(channel_id);