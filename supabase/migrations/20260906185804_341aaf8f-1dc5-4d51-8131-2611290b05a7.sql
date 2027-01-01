-- __CRON_TOKEN__ stands for the YOUTUBE_CRON_TOKEN value. Never commit the real one.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule('youtube-daily-sync')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'youtube-daily-sync');

SELECT cron.schedule(
  'youtube-daily-sync',
  '15 4 * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--b5348f79-ec8c-4f84-bef8-5e84cc26469a.lovable.app/api/public/youtube/sync-all',
    headers := '{"Content-Type":"application/json","x-cron-secret":"__CRON_TOKEN__"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
