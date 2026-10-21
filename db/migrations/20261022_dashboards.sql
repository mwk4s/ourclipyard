-- Clipyard dashboards migration (2026-10-22)
-- YouTube refresh from public data + removal of the competitor watch job.
-- Safe to run more than once.

-- Lifetime view total per day: daily views are the change between days.
ALTER TABLE public.channel_stats
  ADD COLUMN IF NOT EXISTS total_views bigint NOT NULL DEFAULT 0;

-- When the YouTube numbers were last refreshed.
ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS youtube_refreshed_at timestamptz;

-- Competitor watch was removed from the app; stop its nightly job.
SELECT cron.unschedule('competitors-daily-sync')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'competitors-daily-sync');

-- Check. Expected: total_views_column 1 | refreshed_column 1 | jobs 4
SELECT
  (SELECT count(*) FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'channel_stats' AND column_name = 'total_views') AS total_views_column,
  (SELECT count(*) FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'channels' AND column_name = 'youtube_refreshed_at') AS refreshed_column,
  (SELECT count(*) FROM cron.job) AS jobs;
