/**
 * Server-only workspace access checks for code that runs with the service
 * role (which bypasses row-level security). User-scoped queries don't need
 * these: the database rules already limit them to the caller's workspace.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** True when the user belongs to the workspace that owns the channel. */
export async function userCanAccessChannel(userId: string, channelId: string): Promise<boolean> {
  const { data: channel } = await supabaseAdmin
    .from("channels")
    .select("workspace_id")
    .eq("id", channelId)
    .maybeSingle();
  if (!channel?.workspace_id) return false;

  const { data: member } = await supabaseAdmin
    .from("workspace_members")
    .select("user_id")
    .eq("workspace_id", channel.workspace_id)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(member);
}

/** True when the request carries the shared secret the scheduled jobs send. */
export function cronAuthorized(request: Request): boolean {
  const secret = process.env["YOUTUBE_CRON_TOKEN"];
  const provided =
    request.headers.get("x-cron-secret") ??
    request.headers.get("authorization")?.replace("Bearer ", "") ??
    "";
  return Boolean(secret) && provided === secret;
}
