/**
 * Server-only YouTube OAuth + analytics helpers.
 * Tokens are read and written here exclusively; nothing in this file is
 * reachable from the browser bundle.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
].join(" ");

export const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const CALLBACK_PATH = "/api/public/youtube/callback";

export interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
}

/** Reads the Google OAuth client credentials, or null when not configured. */
export function readOAuthCredentials(): OAuthCredentials | null {
  const clientId = process.env["GOOGLE_OAUTH_CLIENT_ID"];
  const clientSecret = process.env["GOOGLE_OAUTH_CLIENT_SECRET"];
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export const EXPIRED_MESSAGE = "Connection expired — reconnect this channel";

interface GoogleErrorBody {
  error?: { message?: string; errors?: { reason?: string }[] } | string;
  error_description?: string;
}

/** Turns a Google API failure into a short, user-safe sentence. */
export function mapGoogleFailure(status: number, body: string): string {
  let parsed: GoogleErrorBody = {};
  try {
    parsed = JSON.parse(body) as GoogleErrorBody;
  } catch {
    parsed = {};
  }
  const nested = typeof parsed.error === "object" ? parsed.error : undefined;
  const detail = [
    typeof parsed.error === "string" ? parsed.error : "",
    parsed.error_description ?? "",
    nested?.message ?? "",
    (nested?.errors ?? []).map((e) => e.reason ?? "").join(" "),
  ]
    .join(" ")
    .toUpperCase();

  if (status === 401) return "Connection expired — reconnect";
  if (
    detail.includes("SERVICE_DISABLED") ||
    detail.includes("ACCESSNOTCONFIGURED") ||
    detail.includes("HAS NOT BEEN USED IN PROJECT") ||
    detail.includes("IS DISABLED")
  ) {
    return "Enable the YouTube Analytics API in Google Cloud, then sync again";
  }
  if (status === 403 && detail.includes("INSUFFICIENTPERMISSIONS")) {
    return "Missing analytics scope — reconnect";
  }
  if (status === 403 && detail.includes("QUOTA")) return "Daily quota used up";
  if (status === 403 && nested?.message) return nested.message.slice(0, 160);
  if (status === 403) return "Google rejected this request";
  return "Could not reach YouTube analytics right now";
}

/** Exchanges an authorization code (or refresh token) for tokens. */
export async function postToken(form: Record<string, string>): Promise<{
  ok: boolean;
  status: number;
  data: TokenResponse;
}> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
  const text = await res.text();
  let data: TokenResponse = {};
  try {
    data = JSON.parse(text) as TokenResponse;
  } catch {
    data = {};
  }
  if (!res.ok) console.error(`[youtube] token endpoint failed [${res.status}] ${data.error ?? ""}`);
  return { ok: res.ok, status: res.status, data };
}

export interface ConnectionRow {
  id: string;
  user_id: string;
  channel_id: string;
  google_channel_id: string;
  google_channel_title: string;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string | null;
  scopes: string;
  connected_at: string;
  last_synced_at: string | null;
  sync_error: string | null;
}

export type TokenResult =
  | { ok: true; accessToken: string; connection: ConnectionRow }
  | { ok: false; error: string };

/** Marks a connection as needing a fresh consent and drops its tokens. */
async function markExpired(connectionId: string): Promise<void> {
  await supabaseAdmin
    .from("youtube_connections")
    .update({
      access_token: null,
      refresh_token: null,
      token_expires_at: null,
      sync_error: EXPIRED_MESSAGE,
    })
    .eq("id", connectionId);
}

/** Records a sync failure without touching stored stats. */
export async function recordSyncError(connectionId: string, message: string): Promise<void> {
  await supabaseAdmin
    .from("youtube_connections")
    .update({ sync_error: message })
    .eq("id", connectionId);
}

/**
 * Returns a usable access token for a channel, refreshing it when it is
 * within 60 seconds of expiry.
 */
export async function getValidAccessToken(channelId: string): Promise<TokenResult> {
  const creds = readOAuthCredentials();
  if (!creds) return { ok: false, error: "YouTube connection is not configured" };

  const { data, error } = await supabaseAdmin
    .from("youtube_connections")
    .select("*")
    .eq("channel_id", channelId)
    .maybeSingle();

  if (error) return { ok: false, error: "Could not load that connection" };
  const connection = data as ConnectionRow | null;
  if (!connection) return { ok: false, error: "This channel is not connected" };

  const expiresAt = connection.token_expires_at
    ? new Date(connection.token_expires_at).getTime()
    : 0;

  if (connection.access_token && expiresAt - Date.now() > 60_000) {
    return { ok: true, accessToken: connection.access_token, connection };
  }

  if (!connection.refresh_token) {
    await markExpired(connection.id);
    return { ok: false, error: EXPIRED_MESSAGE };
  }

  const refreshed = await postToken({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: connection.refresh_token,
    grant_type: "refresh_token",
  });

  if (!refreshed.ok || !refreshed.data.access_token) {
    if (refreshed.data.error === "invalid_grant") {
      await markExpired(connection.id);
      return { ok: false, error: EXPIRED_MESSAGE };
    }
    return { ok: false, error: "Could not refresh the YouTube connection" };
  }

  const accessToken = refreshed.data.access_token;
  const tokenExpiresAt = new Date(
    Date.now() + (refreshed.data.expires_in ?? 3600) * 1000,
  ).toISOString();

  await supabaseAdmin
    .from("youtube_connections")
    .update({ access_token: accessToken, token_expires_at: tokenExpiresAt })
    .eq("id", connection.id);

  return {
    ok: true,
    accessToken,
    connection: { ...connection, access_token: accessToken, token_expires_at: tokenExpiresAt },
  };
}

interface ReportResponse {
  rows?: (string | number)[][];
  columnHeaders?: { name: string }[];
}

interface ChannelListResponse {
  items?: {
    id?: string;
    snippet?: { title?: string };
    statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
  }[];
}

interface VideoListResponse {
  items?: { id?: string; snippet?: { title?: string; publishedAt?: string } }[];
}

/** Fetches the connected channel's own id + title with a user access token. */
export async function fetchOwnChannel(
  accessToken: string,
): Promise<{ ok: true; id: string; title: string } | { ok: false; error: string }> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    const body = await res.text();
    console.error(`[youtube] channels.list failed [${res.status}]`);
    return { ok: false, error: mapGoogleFailure(res.status, body) };
  }
  const payload = (await res.json()) as ChannelListResponse;
  const item = payload.items?.[0];
  if (!item?.id) return { ok: false, error: "No YouTube channel on that Google account" };
  return { ok: true, id: item.id, title: item.snippet?.title ?? item.id };
}

function isoDate(offsetDays: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

async function getReport(
  accessToken: string,
  params: Record<string, string>,
): Promise<{ ok: true; rows: (string | number)[][] } | { ok: false; status: number; error: string }> {
  const url = `https://youtubeanalytics.googleapis.com/v2/reports?${new URLSearchParams(params).toString()}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) {
    const body = await res.text();
    console.error(`[youtube] analytics report failed [${res.status}] ${body.slice(0, 400)}`);
    return { ok: false, status: res.status, error: mapGoogleFailure(res.status, body) };
  }
  const payload = (await res.json()) as ReportResponse;
  return { ok: true, rows: payload.rows ?? [] };
}

export interface SyncOutcome {
  ok: boolean;
  error?: string;
  days?: number;
  videos?: number;
  syncedAt?: string;
}

/**
 * Pulls daily channel analytics plus top-video performance for one channel and
 * upserts them. On failure previously stored rows are left untouched.
 */
export async function syncChannel(channelId: string, days: number): Promise<SyncOutcome> {
  const token = await getValidAccessToken(channelId);
  if (!token.ok) return { ok: false, error: token.error };

  const { connection, accessToken } = token;
  const ids = `channel==${connection.google_channel_id}`;
  const startDate = isoDate(-days);
  const endDate = isoDate(0);

  const daily = await getReport(accessToken, {
    ids,
    startDate,
    endDate,
    metrics:
      "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares",
    dimensions: "day",
    sort: "day",
  });

  if (!daily.ok) {
    await recordSyncError(connection.id, daily.error);
    return { ok: false, error: daily.error };
  }

  // Current totals for the subscriber count.
  let subscribers = 0;
  let videoCount = 0;
  const totalsRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (totalsRes.ok) {
    const payload = (await totalsRes.json()) as ChannelListResponse;
    subscribers = Number(payload.items?.[0]?.statistics?.subscriberCount ?? 0);
    videoCount = Number(payload.items?.[0]?.statistics?.videoCount ?? 0);
  }

  const statRows = daily.rows.map((row) => ({
    user_id: connection.user_id,
    channel_id: connection.channel_id,
    date: String(row[0] ?? endDate),
    views: Number(row[1] ?? 0),
    estimated_minutes_watched: Number(row[2] ?? 0),
    average_view_duration: Math.round(Number(row[3] ?? 0)),
    average_view_percentage: Number(row[4] ?? 0),
    subscribers_gained: Number(row[5] ?? 0),
    subscribers_lost: Number(row[6] ?? 0),
    likes: Number(row[7] ?? 0),
    comments: Number(row[8] ?? 0),
    shares: Number(row[9] ?? 0),
    subscribers: 0,
    video_count: 0,
  }));

  // Analytics can legitimately return no rows for a quiet channel, and its
  // daily data commonly trails the current date. Always persist today's
  // public channel totals so the UI reflects the connected channel even when
  // there was no reportable activity in the selected period.
  const latestRow = statRows[statRows.length - 1];
  if (latestRow) {
    latestRow.subscribers = subscribers;
    latestRow.video_count = videoCount;
  } else {
    statRows.push({
      user_id: connection.user_id,
      channel_id: connection.channel_id,
      date: endDate,
      views: 0,
      estimated_minutes_watched: 0,
      average_view_duration: 0,
      average_view_percentage: 0,
      subscribers_gained: 0,
      subscribers_lost: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      subscribers,
      video_count: videoCount,
    });
  }

  const { error } = await supabaseAdmin
    .from("channel_stats")
    .upsert(statRows, { onConflict: "channel_id,date" });
  if (error) {
    await recordSyncError(connection.id, "Could not store the synced numbers");
    return { ok: false, error: "Could not store the synced numbers" };
  }

  // Per-video performance.
  let videos = 0;
  const perVideo = await getReport(accessToken, {
    ids,
    startDate,
    endDate,
    metrics: "views,averageViewPercentage,subscribersGained",
    dimensions: "video",
    maxResults: "25",
    sort: "-views",
  });

  if (perVideo.ok && perVideo.rows.length > 0) {
    const videoIds = perVideo.rows.map((r) => String(r[0] ?? "")).filter((v) => v.length > 0);
    const apiKey = process.env["YOUTUBE_API_KEY"];
    const meta = new Map<string, { title: string; publishedAt: string }>();

    if (apiKey && videoIds.length > 0) {
      const metaRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${videoIds.join(",")}&key=${encodeURIComponent(apiKey)}`,
      );
      if (metaRes.ok) {
        const payload = (await metaRes.json()) as VideoListResponse;
        for (const item of payload.items ?? []) {
          if (!item.id) continue;
          meta.set(item.id, {
            title: item.snippet?.title ?? item.id,
            publishedAt: (item.snippet?.publishedAt ?? endDate).slice(0, 10),
          });
        }
      }
    }

    const clipRows = perVideo.rows.map((row) => {
      const videoId = String(row[0] ?? "");
      const info = meta.get(videoId);
      return {
        user_id: connection.user_id,
        channel_id: connection.channel_id,
        youtube_video_id: videoId,
        title: info?.title ?? videoId,
        posted_at: info?.publishedAt ?? endDate,
        views: Number(row[1] ?? 0),
        average_view_percentage: Number(row[2] ?? 0),
        subscribers_gained: Number(row[3] ?? 0),
      };
    });

    const { error } = await supabaseAdmin
      .from("clips")
      .upsert(clipRows, { onConflict: "channel_id,youtube_video_id" });
    if (!error) videos = clipRows.length;
  }

  const syncedAt = new Date().toISOString();
  await supabaseAdmin
    .from("youtube_connections")
    .update({ last_synced_at: syncedAt, sync_error: null })
    .eq("id", connection.id);

  return { ok: true, days: statRows.length, videos, syncedAt };
}
