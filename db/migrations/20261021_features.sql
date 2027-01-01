-- Clipyard feature migration (2026-10-21)
-- Shared workspace, topic assignment + comments, clip snapshots, TikTok tracker,
-- competitor watch, alert log and the scheduled jobs that drive them.
--
-- Run once in the Supabase SQL Editor. Safe to run again: every step checks
-- whether it already happened. __CRON_TOKEN__ must be replaced by the
-- YOUTUBE_CRON_TOKEN value, and __OWNER_LOGIN__ by the owner's login address,
-- before running (only in the private copy in deploy/, which git ignores).

-- ════════════════════════════════════════════════════════════════════════════
-- 1. Shared workspace
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Clipyard',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor')),
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES public.workspaces(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS channels_workspace_idx ON public.channels (workspace_id);

-- One workspace for everyone who already has a login; channels whose owner
-- no longer exists stay without a workspace and therefore stay invisible.
DO $$
DECLARE ws uuid;
BEGIN
  SELECT id INTO ws FROM public.workspaces ORDER BY created_at LIMIT 1;
  IF ws IS NULL THEN
    INSERT INTO public.workspaces (name) VALUES ('Clipyard') RETURNING id INTO ws;
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role, display_name)
  SELECT ws, u.id,
         CASE WHEN u.email = '__OWNER_LOGIN__' THEN 'owner' ELSE 'editor' END,
         split_part(coalesce(u.email, ''), '@', 1)
  FROM auth.users u
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  UPDATE public.channels c SET workspace_id = ws
  WHERE c.workspace_id IS NULL
    AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = c.user_id);
END $$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members m
    WHERE m.workspace_id = ws AND m.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_channel(ch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.channels c
    JOIN public.workspace_members m ON m.workspace_id = c.workspace_id
    WHERE c.id = ch AND m.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM public;
REVOKE ALL ON FUNCTION public.can_access_channel(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_channel(uuid) TO authenticated, service_role;

-- New logins created in the dashboard join the workspace automatically.
CREATE OR REPLACE FUNCTION public.handle_new_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ws uuid;
BEGIN
  SELECT id INTO ws FROM public.workspaces ORDER BY created_at LIMIT 1;
  IF ws IS NOT NULL THEN
    INSERT INTO public.workspace_members (workspace_id, user_id, role, display_name)
    VALUES (ws, NEW.id, 'editor', split_part(coalesce(NEW.email, ''), '@', 1))
    ON CONFLICT (workspace_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DO $$
BEGIN
  DROP TRIGGER IF EXISTS on_auth_user_created_member ON auth.users;
  CREATE TRIGGER on_auth_user_created_member
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_member();
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Could not add the new-login trigger; add members to workspace_members by hand.';
END $$;

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.workspaces, public.workspace_members TO authenticated;
GRANT ALL ON public.workspaces, public.workspace_members TO service_role;

DROP POLICY IF EXISTS workspaces_member_read ON public.workspaces;
CREATE POLICY workspaces_member_read ON public.workspaces
  FOR SELECT TO authenticated USING (public.is_workspace_member(id));

DROP POLICY IF EXISTS workspace_members_member_read ON public.workspace_members;
CREATE POLICY workspace_members_member_read ON public.workspace_members
  FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));

-- Existing tables: access follows the channel's workspace instead of user_id.
DROP POLICY IF EXISTS channels_own ON public.channels;
DROP POLICY IF EXISTS channels_workspace ON public.channels;
CREATE POLICY channels_workspace ON public.channels FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS topics_own ON public.topics;
DROP POLICY IF EXISTS topics_workspace ON public.topics;
CREATE POLICY topics_workspace ON public.topics FOR ALL TO authenticated
  USING (public.can_access_channel(channel_id))
  WITH CHECK (public.can_access_channel(channel_id));

DROP POLICY IF EXISTS channel_stats_own ON public.channel_stats;
DROP POLICY IF EXISTS channel_stats_workspace ON public.channel_stats;
CREATE POLICY channel_stats_workspace ON public.channel_stats FOR ALL TO authenticated
  USING (public.can_access_channel(channel_id))
  WITH CHECK (public.can_access_channel(channel_id));

DROP POLICY IF EXISTS clips_own ON public.clips;
DROP POLICY IF EXISTS clips_workspace ON public.clips;
CREATE POLICY clips_workspace ON public.clips FOR ALL TO authenticated
  USING (public.can_access_channel(channel_id))
  WITH CHECK (public.can_access_channel(channel_id));

DROP POLICY IF EXISTS trending_videos_own ON public.trending_videos;
DROP POLICY IF EXISTS trending_videos_workspace ON public.trending_videos;
CREATE POLICY trending_videos_workspace ON public.trending_videos FOR ALL TO authenticated
  USING (public.can_access_channel(channel_id))
  WITH CHECK (public.can_access_channel(channel_id));

DROP POLICY IF EXISTS insights_select_own ON public.insights;
DROP POLICY IF EXISTS insights_insert_own ON public.insights;
DROP POLICY IF EXISTS insights_update_own ON public.insights;
DROP POLICY IF EXISTS insights_delete_own ON public.insights;
DROP POLICY IF EXISTS insights_workspace ON public.insights;
CREATE POLICY insights_workspace ON public.insights FOR ALL TO authenticated
  USING (public.can_access_channel(channel_id))
  WITH CHECK (public.can_access_channel(channel_id));

-- ════════════════════════════════════════════════════════════════════════════
-- 2. Topics: assignment, posting link, comments
-- ════════════════════════════════════════════════════════════════════════════
ALTER TABLE public.topics
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS posted_url text,
  ADD COLUMN IF NOT EXISTS posted_at timestamptz;

CREATE TABLE IF NOT EXISTS public.topic_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  author_name text NOT NULL DEFAULT '',
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS topic_comments_topic_idx ON public.topic_comments (topic_id, created_at);

-- ════════════════════════════════════════════════════════════════════════════
-- 3. YouTube clips: lifetime numbers + daily snapshots (for first-day views)
-- ════════════════════════════════════════════════════════════════════════════
ALTER TABLE public.clips
  ADD COLUMN IF NOT EXISTS lifetime_views bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS likes bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments bigint NOT NULL DEFAULT 0;

-- The sync saves clips with ON CONFLICT (channel_id, youtube_video_id), which
-- Postgres can't match to the existing *partial* unique index — so every
-- video save failed. A plain unique index fixes that; NULL ids stay allowed.
CREATE UNIQUE INDEX IF NOT EXISTS clips_channel_video_uniq
  ON public.clips (channel_id, youtube_video_id);

CREATE TABLE IF NOT EXISTS public.clip_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clip_id uuid NOT NULL REFERENCES public.clips(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  taken_at timestamptz NOT NULL DEFAULT now(),
  date date NOT NULL DEFAULT CURRENT_DATE,
  views bigint NOT NULL DEFAULT 0,
  UNIQUE (clip_id, date)
);
CREATE INDEX IF NOT EXISTS clip_snapshots_channel_idx ON public.clip_snapshots (channel_id, taken_at);

-- ════════════════════════════════════════════════════════════════════════════
-- 4. TikTok tracker
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.tiktok_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL UNIQUE REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  handle text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  avatar_url text,
  followers bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  video_count integer NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'api')),
  last_synced_at timestamptz,
  sync_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Tokens: server only, never readable from the browser.
CREATE TABLE IF NOT EXISTS public.tiktok_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL UNIQUE REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  open_id text NOT NULL,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  refresh_expires_at timestamptz,
  scopes text NOT NULL DEFAULT '',
  connected_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tiktok_oauth_states (
  state text PRIMARY KEY,
  user_id uuid NOT NULL,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE TABLE IF NOT EXISTS public.tiktok_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  video_id text NOT NULL,
  url text NOT NULL,
  title text NOT NULL DEFAULT '',
  author text NOT NULL DEFAULT '',
  thumbnail_url text,
  posted_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0,
  views bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  comments bigint NOT NULL DEFAULT 0,
  shares bigint NOT NULL DEFAULT 0,
  clip_id uuid REFERENCES public.clips(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'api')),
  stats_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel_id, video_id)
);
CREATE INDEX IF NOT EXISTS tiktok_posts_channel_idx ON public.tiktok_posts (channel_id, posted_at DESC);

CREATE TABLE IF NOT EXISTS public.tiktok_post_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.tiktok_posts(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  views bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  comments bigint NOT NULL DEFAULT 0,
  shares bigint NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS tiktok_post_stats_post_idx ON public.tiktok_post_stats (post_id, recorded_at);

CREATE TABLE IF NOT EXISTS public.tiktok_daily (
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  date date NOT NULL,
  followers bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  video_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (channel_id, date)
);

-- ════════════════════════════════════════════════════════════════════════════
-- 5. Competitor watch
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.competitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  youtube_channel_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  handle text NOT NULL DEFAULT '',
  thumbnail_url text,
  uploads_playlist_id text,
  subscribers bigint NOT NULL DEFAULT 0,
  last_synced_at timestamptz,
  sync_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel_id, youtube_channel_id)
);

CREATE TABLE IF NOT EXISTS public.competitor_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competitor_id uuid NOT NULL REFERENCES public.competitors(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  youtube_video_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  published_at timestamptz,
  views bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  comments bigint NOT NULL DEFAULT 0,
  duration_seconds integer NOT NULL DEFAULT 0,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (competitor_id, youtube_video_id)
);
CREATE INDEX IF NOT EXISTS competitor_videos_channel_idx ON public.competitor_videos (channel_id, published_at DESC);

-- ════════════════════════════════════════════════════════════════════════════
-- 6. Alert log (so the same Discord alert is never sent twice)
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.alert_log (
  key text PRIMARY KEY,
  channel_id uuid REFERENCES public.channels(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now()
);

-- ════════════════════════════════════════════════════════════════════════════
-- 7. Access rules for the new tables
-- ════════════════════════════════════════════════════════════════════════════
DO $$
DECLARE t text;
BEGIN
  -- Readable and writable by workspace members, scoped by channel.
  FOREACH t IN ARRAY ARRAY[
    'topic_comments', 'clip_snapshots', 'tiktok_accounts', 'tiktok_posts',
    'tiktok_post_stats', 'tiktok_daily', 'competitors', 'competitor_videos'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_workspace', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (public.can_access_channel(channel_id))
         WITH CHECK (public.can_access_channel(channel_id))',
      t || '_workspace', t);
  END LOOP;

  -- Server only: tokens, OAuth state and the alert log.
  FOREACH t IN ARRAY ARRAY['tiktok_connections', 'tiktok_oauth_states', 'alert_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 8. Scheduled jobs (all call the Vercel site with the shared cron secret)
-- ════════════════════════════════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
DECLARE
  job record;
BEGIN
  FOR job IN
    SELECT * FROM (VALUES
      ('competitors-daily-sync', '0 4 * * *',  '/api/public/competitors/sync-all'),
      ('youtube-daily-sync',     '15 4 * * *', '/api/public/youtube/sync-all'),
      ('tiktok-daily-sync',      '30 4 * * *', '/api/public/tiktok/sync-all'),
      ('alerts-daily',           '45 4 * * *', '/api/public/alerts/daily'),
      ('weekly-report',          '0 5 * * 1',  '/api/public/insights/weekly')
    ) AS j(name, schedule, path)
  LOOP
    PERFORM cron.unschedule(job.name) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = job.name);
    PERFORM cron.schedule(
      job.name,
      job.schedule,
      format(
        $cmd$SELECT net.http_post(
          url := %L,
          headers := %L::jsonb,
          body := '{}'::jsonb,
          timeout_milliseconds := 120000
        );$cmd$,
        'https://ourclipyard.space' || job.path,
        '{"Content-Type":"application/json","x-cron-secret":"__CRON_TOKEN__"}'
      )
    );
  END LOOP;
END $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Check. Expected: members 2 | shared_channels 2 | new_tables 13 | jobs 5
-- ════════════════════════════════════════════════════════════════════════════
SELECT
  (SELECT count(*) FROM public.workspace_members) AS members,
  (SELECT count(*) FROM public.channels WHERE workspace_id IS NOT NULL) AS shared_channels,
  (SELECT count(*) FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name IN (
       'workspaces', 'workspace_members', 'topic_comments', 'clip_snapshots',
       'tiktok_accounts', 'tiktok_connections', 'tiktok_oauth_states', 'tiktok_posts',
       'tiktok_post_stats', 'tiktok_daily', 'competitors', 'competitor_videos', 'alert_log'
     )) AS new_tables,
  (SELECT count(*) FROM cron.job WHERE jobname IN (
     'competitors-daily-sync', 'youtube-daily-sync', 'tiktok-daily-sync', 'alerts-daily', 'weekly-report'
   )) AS jobs;
