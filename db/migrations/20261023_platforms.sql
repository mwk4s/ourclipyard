-- Clipyard: every channel is either a YouTube channel or a TikTok account (2026-10-23).
-- Existing channels stay YouTube. Safe to run more than once.

ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT 'youtube';

DO $$
BEGIN
  ALTER TABLE public.channels
    ADD CONSTRAINT channels_platform_check CHECK (platform IN ('youtube', 'tiktok'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Check. Expected: platform_column 1 | youtube_channels 2 | tiktok_channels 0
SELECT
  (SELECT count(*) FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'channels' AND column_name = 'platform') AS platform_column,
  (SELECT count(*) FROM public.channels WHERE platform = 'youtube') AS youtube_channels,
  (SELECT count(*) FROM public.channels WHERE platform = 'tiktok') AS tiktok_channels;
