DELETE FROM public.youtube_connections a
USING public.youtube_connections b
WHERE a.user_id = b.user_id
  AND a.google_channel_id = b.google_channel_id
  AND a.connected_at < b.connected_at;

ALTER TABLE public.youtube_connections
  ADD CONSTRAINT youtube_connections_user_google_channel_unique
  UNIQUE (user_id, google_channel_id);