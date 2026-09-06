-- 1. Extend channel_stats
ALTER TABLE public.channel_stats
  ADD COLUMN IF NOT EXISTS estimated_minutes_watched integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS average_view_duration integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS average_view_percentage numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscribers_gained integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscribers_lost integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS likes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shares integer NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS channel_stats_channel_date_key
  ON public.channel_stats (channel_id, date);

-- 2. Extend clips
ALTER TABLE public.clips
  ADD COLUMN IF NOT EXISTS average_view_percentage numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscribers_gained integer NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS clips_channel_video_key
  ON public.clips (channel_id, youtube_video_id)
  WHERE youtube_video_id IS NOT NULL;

-- 3. youtube_connections (server-only access; tokens never reach the client)
CREATE TABLE IF NOT EXISTS public.youtube_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  channel_id uuid NOT NULL UNIQUE REFERENCES public.channels(id) ON DELETE CASCADE,
  google_channel_id text NOT NULL,
  google_channel_title text NOT NULL,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  scopes text NOT NULL DEFAULT '',
  connected_at timestamptz NOT NULL DEFAULT now(),
  last_synced_at timestamptz,
  sync_error text
);

GRANT ALL ON public.youtube_connections TO service_role;
ALTER TABLE public.youtube_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS youtube_connections_own ON public.youtube_connections;
CREATE POLICY youtube_connections_own ON public.youtube_connections
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. short-lived CSRF state for the OAuth handshake (server-only)
CREATE TABLE IF NOT EXISTS public.youtube_oauth_states (
  state text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

GRANT ALL ON public.youtube_oauth_states TO service_role;
ALTER TABLE public.youtube_oauth_states ENABLE ROW LEVEL SECURITY;
