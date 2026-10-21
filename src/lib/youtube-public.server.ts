/**
 * Server-only YouTube refresh from public data, using only the YouTube Data
 * API key — no Google sign-in needed. Reads subscribers, total views, video
 * count and the latest uploads with their numbers. Daily views are the change
 * in total views since the previous day's refresh.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { linkPostedTopics, recordSnapshots, type VideoInfo } from "@/lib/youtube-sync.server";

const API = "https://www.googleapis.com/youtube/v3";
const RECENT_UPLOADS = 30;

interface YouTubeErrorBody {
  error?: { message?: string; errors?: { reason?: string }[] };
}

/** Human-readable message for a failed YouTube Data API call. */
export function mapYouTubeFailure(status: number, body: string): string {
  let parsed: YouTubeErrorBody = {};
  try {
    parsed = JSON.parse(body) as YouTubeErrorBody;
  } catch {
    parsed = {};
  }
  const reason = (parsed.error?.errors ?? []).map((e) => e.reason ?? "").join(" ");
  const detail = `${reason} ${parsed.error?.message ?? ""}`.toUpperCase();

  if (status === 403 && detail.includes("QUOTA")) return "YouTube API daily quota used up";
  if (status === 400 && (detail.includes("API_KEY_INVALID") || detail.includes("API KEY NOT VALID"))) {
    return "YouTube API key invalid";
  }
  if (status === 403 && (detail.includes("ACCESSNOTCONFIGURED") || detail.includes("DISABLED"))) {
    return "Enable the YouTube Data API v3 for this key's Google Cloud project";
  }
  if (status === 403) return "YouTube API rejected this request";
  return "YouTube is unreachable right now";
}

/** ISO-8601 duration (PT1H2M3S) to seconds. */
export function parseDuration(value: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!m) return 0;
  const [, d, h, min, s] = m;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0);
}

export function youtubeApiKey(): string | null {
  return process.env["YOUTUBE_API_KEY"] ?? null;
}

/** id=… or forHandle=… for a stored channel id, a channel link or an @handle. */
function lookupParam(...candidates: (string | null | undefined)[]): string | null {
  for (const raw of candidates) {
    const value = (raw ?? "").trim();
    if (!value) continue;
    const id = /(UC[\w-]{22})/.exec(value)?.[1];
    if (id) return `id=${id}`;
    const handle = /@([\w.\-]{3,100})/.exec(value)?.[1];
    if (handle) return `forHandle=${encodeURIComponent(`@${handle}`)}`;
  }
  return null;
}

interface ChannelsResponse {
  items?: {
    id?: string;
    statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
}

interface PlaylistResponse {
  items?: { contentDetails?: { videoId?: string } }[];
}

interface VideosResponse {
  items?: {
    id?: string;
    snippet?: { title?: string; publishedAt?: string };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  }[];
}

export interface PublicRefreshOutcome {
  ok: boolean;
  error?: string;
  videos?: number;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function refreshYouTubePublic(channelId: string): Promise<PublicRefreshOutcome> {
  const key = youtubeApiKey();
  if (!key) return { ok: false, error: "Add YOUTUBE_API_KEY in Vercel to turn on Refresh." };

  const { data: channel } = await supabaseAdmin
    .from("channels")
    .select("id, user_id, handle, channel_url, youtube_channel_id")
    .eq("id", channelId)
    .maybeSingle();
  if (!channel) return { ok: false, error: "Channel not found" };

  const param = lookupParam(channel.youtube_channel_id, channel.channel_url, channel.handle);
  if (!param) return { ok: false, error: "Add the channel's YouTube link or @handle first." };

  const channelRes = await fetch(
    `${API}/channels?part=statistics,contentDetails&${param}&key=${encodeURIComponent(key)}`,
  );
  if (!channelRes.ok) return { ok: false, error: mapYouTubeFailure(channelRes.status, await channelRes.text()) };
  const item = ((await channelRes.json()) as ChannelsResponse).items?.[0];
  if (!item?.id) return { ok: false, error: "YouTube found no channel for that handle or link." };

  const subscribers = Number(item.statistics?.subscriberCount ?? 0);
  const totalViews = Number(item.statistics?.viewCount ?? 0);
  const videoCount = Number(item.statistics?.videoCount ?? 0);
  const date = today();
  const now = new Date().toISOString();

  // Daily views = growth of the lifetime total since the last earlier day.
  const { data: previous } = await supabaseAdmin
    .from("channel_stats")
    .select("total_views")
    .eq("channel_id", channelId)
    .lt("date", date)
    .gt("total_views", 0)
    .order("date", { ascending: false })
    .limit(1);
  const before = Number(previous?.[0]?.total_views ?? 0);
  const dailyViews = before > 0 ? Math.max(0, totalViews - before) : 0;

  const { error: statError } = await supabaseAdmin.from("channel_stats").upsert(
    {
      user_id: channel.user_id,
      channel_id: channelId,
      date,
      subscribers,
      video_count: videoCount,
      total_views: totalViews,
      views: dailyViews,
    },
    { onConflict: "channel_id,date" },
  );
  if (statError) return { ok: false, error: "Could not store the channel numbers" };

  let videos = 0;
  const uploads = item.contentDetails?.relatedPlaylists?.uploads;
  if (uploads) {
    const listRes = await fetch(
      `${API}/playlistItems?part=contentDetails&maxResults=${RECENT_UPLOADS}&playlistId=${encodeURIComponent(uploads)}&key=${encodeURIComponent(key)}`,
    );
    const ids = listRes.ok
      ? (((await listRes.json()) as PlaylistResponse).items ?? [])
          .map((row) => row.contentDetails?.videoId ?? "")
          .filter((id) => id.length > 0)
      : [];
    if (ids.length > 0) {
      const videosRes = await fetch(
        `${API}/videos?part=snippet,statistics&id=${ids.join(",")}&key=${encodeURIComponent(key)}`,
      );
      if (videosRes.ok) {
        const details = new Map<string, VideoInfo>();
        for (const v of ((await videosRes.json()) as VideosResponse).items ?? []) {
          if (!v.id) continue;
          details.set(v.id, {
            title: v.snippet?.title ?? v.id,
            publishedAt: v.snippet?.publishedAt ?? null,
            views: Number(v.statistics?.viewCount ?? 0),
            likes: Number(v.statistics?.likeCount ?? 0),
            comments: Number(v.statistics?.commentCount ?? 0),
          });
        }
        const rows = [...details.entries()].map(([videoId, info]) => ({
          user_id: channel.user_id,
          channel_id: channelId,
          youtube_video_id: videoId,
          title: info.title,
          posted_at: (info.publishedAt ?? now).slice(0, 10),
          published_at: info.publishedAt,
          views: info.views,
          lifetime_views: info.views,
          likes: info.likes,
          comments: info.comments,
        }));
        const { error } = await supabaseAdmin
          .from("clips")
          .upsert(rows, { onConflict: "channel_id,youtube_video_id" });
        if (!error) videos = rows.length;
        await recordSnapshots(channelId, details);
        await linkPostedTopics(channelId);
      }
    }
  }

  await supabaseAdmin
    .from("channels")
    .update({ youtube_channel_id: item.id, youtube_refreshed_at: now })
    .eq("id", channelId);

  return { ok: true, videos };
}
