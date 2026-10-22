-- Clipyard: give TikTok accounts that were connected to a YouTube channel (before channels
-- had a platform) their own TikTok channel, and move all their TikTok data there (2026-10-22).
-- Needs 20261023_platforms.sql first. Safe to run more than once: it only moves TikTok data
-- that still sits on a YouTube channel, and the whole block rolls back if anything fails.
-- Before running: reload any open Clipyard tabs and don't press Connect TikTok meanwhile.

DO $$
DECLARE
  r record;
  new_id uuid;
  tt_name text;
BEGIN
  FOR r IN
    SELECT c.id, c.user_id, c.workspace_id, c.handle AS yt_handle, c.niche, c.audience,
           c.clip_style, c.weekly_target, c.region, a.handle AS tt_handle
    FROM public.channels c
    LEFT JOIN public.tiktok_accounts a ON a.channel_id = c.id
    WHERE c.platform = 'youtube'
      AND (
        a.id IS NOT NULL
        OR EXISTS (SELECT 1 FROM public.tiktok_connections t WHERE t.channel_id = c.id)
        OR EXISTS (SELECT 1 FROM public.tiktok_posts p WHERE p.channel_id = c.id)
      )
  LOOP
    -- Name: the TikTok account's name, else the author on its posts, else one based on the YouTube channel.
    tt_name := coalesce(
      nullif(ltrim(btrim(r.tt_handle), '@'), ''),
      (SELECT nullif(ltrim(btrim(p.author), '@'), '')
         FROM public.tiktok_posts p
        WHERE p.channel_id = r.id AND btrim(p.author) <> ''
        GROUP BY p.author
        ORDER BY count(*) DESC
        LIMIT 1),
      'tiktok-' || ltrim(r.yt_handle, '@')
    );

    INSERT INTO public.channels
      (user_id, workspace_id, platform, handle, niche, audience, clip_style, weekly_target, region, accent_color)
    VALUES
      (r.user_id, r.workspace_id, 'tiktok', '@' || tt_name,
       r.niche, r.audience, r.clip_style, r.weekly_target, r.region, '#F472B6')
    RETURNING id INTO new_id;

    UPDATE public.tiktok_accounts     SET channel_id = new_id WHERE channel_id = r.id;
    UPDATE public.tiktok_connections  SET channel_id = new_id WHERE channel_id = r.id;
    UPDATE public.tiktok_oauth_states SET channel_id = new_id WHERE channel_id = r.id;
    UPDATE public.tiktok_daily        SET channel_id = new_id WHERE channel_id = r.id;
    UPDATE public.tiktok_posts        SET channel_id = new_id WHERE channel_id = r.id;
    UPDATE public.tiktok_post_stats   SET channel_id = new_id WHERE channel_id = r.id;

    -- Every TikTok channel needs its account row, or Refresh can't store videos.
    INSERT INTO public.tiktok_accounts (channel_id, user_id, handle)
    SELECT new_id,
           coalesce((SELECT t.user_id FROM public.tiktok_connections t WHERE t.channel_id = new_id), r.user_id),
           '@' || tt_name
    WHERE NOT EXISTS (SELECT 1 FROM public.tiktok_accounts x WHERE x.channel_id = new_id);
  END LOOP;
END $$;

-- Check. Expected: your TikTok account listed as platform "tiktok" (connected 1 if you
-- connected it), and every "youtube" row showing 0 | 0 in the last two columns.
SELECT
  c.platform,
  c.handle,
  a.followers,
  (SELECT count(*) FROM public.tiktok_connections t WHERE t.channel_id = c.id) AS tiktok_connected,
  (SELECT count(*) FROM public.tiktok_posts p WHERE p.channel_id = c.id) AS tiktok_posts
FROM public.channels c
LEFT JOIN public.tiktok_accounts a ON a.channel_id = c.id
ORDER BY c.platform, c.created_at;
