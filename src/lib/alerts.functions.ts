import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Which optional integrations are configured on the server — never their values. */
export interface IntegrationStatus {
  gemini: boolean;
  youtubeOAuth: boolean;
  youtubeApiKey: boolean;
  tiktok: boolean;
  discord: boolean;
  scheduledJobs: boolean;
}

export const integrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<IntegrationStatus> => {
    const has = (name: string) => Boolean(process.env[name]);
    return {
      gemini: has("GEMINI_API_KEY"),
      youtubeOAuth: has("GOOGLE_OAUTH_CLIENT_ID") && has("GOOGLE_OAUTH_CLIENT_SECRET"),
      youtubeApiKey: has("YOUTUBE_API_KEY"),
      tiktok: has("TIKTOK_CLIENT_KEY") && has("TIKTOK_CLIENT_SECRET"),
      discord: has("DISCORD_WEBHOOK_URL"),
      scheduledJobs: has("YOUTUBE_CRON_TOKEN"),
    };
  });

export type TestAlertResult = { ok: true } | { ok: false; error: string };

export const sendTestAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<TestAlertResult> => {
    const { discordConfigured, sendDiscord } = await import("@/lib/alerts.server");
    if (!discordConfigured()) {
      return { ok: false, error: "Add DISCORD_WEBHOOK_URL in Vercel, then redeploy." };
    }
    const ok = await sendDiscord("✅ Clipyard alerts are connected. You'll get viral clips, missed targets and sync problems here.");
    return ok ? { ok: true } : { ok: false, error: "Discord rejected the message — check the webhook link." };
  });
