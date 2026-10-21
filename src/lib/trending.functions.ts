import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CACHE_HOURS = 6;
const MAX_RESULTS = 25;

export interface TrendingVideo {
  youtubeVideoId: string;
  title: string;
  channelTitle: string;
  views: number;
  likes: number;
  publishedAt: string;
  durationSeconds: number;
  fetchedAt: string;
}

export type TrendingResult =
  | { ok: true; videos: TrendingVideo[]; cached: boolean }
  | { ok: false; error: string };

const inputSchema = z.object({
  channelId: z.string().uuid(),
  force: z.boolean().optional(),
});

interface SearchResponse {
  items?: { id?: { videoId?: string } }[];
}

interface VideoListResponse {
  items?: {
    id?: string;
    snippet?: { title?: string; channelTitle?: string; publishedAt?: string };
    statistics?: { viewCount?: string; likeCount?: string };
    contentDetails?: { duration?: string };
  }[];
}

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
  if (
    status === 400 &&
    (detail.includes("API_KEY_INVALID") || detail.includes("API KEY NOT VALID"))
  ) {
    return "YouTube API key invalid";
  }
  if (status === 403) return "YouTube API rejected this request";
  return "Trending data unavailable right now";
}

/** ISO-8601 duration (PT1H2M3S) to seconds. */
export function parseDuration(value: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!m) return 0;
  const [, d, h, min, s] = m;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0);
}

/**
 * A channel's niche can be a long, punctuation-heavy description. YouTube's
 * search returns nothing for those, so reduce it to a few short OR'd phrases.
 */
/**
 * Generic "viral"/"funny" searches surface a lot of non-English uploads.
 * Keep titles that are mostly Latin script so the list matches the channel.
 */
export function isLatinTitle(title: string): boolean {
  const letters = title.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return true;
  const latin = title.match(/\p{Script=Latin}/gu) ?? [];
  return latin.length / letters.length >= 0.7;
}

export function searchQueryFromNiche(niche: string): string {
  const parts = niche
    .split(/[·|,;\/\n]+/)
    .map((part) => part.replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim())
    .filter((part) => part.length > 2)
    .slice(0, 3);
  if (parts.length === 0) return "trending clips";
  return parts.map((part) => `"${part}"`).join(" | ");
}

export const fetchTrending = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<TrendingResult> => {
    const { supabase, userId } = context;

    // Row-level security only returns channels in the caller's workspace.
    const { data: channel, error: channelError } = await supabase
      .from("channels")
      .select("id, niche, clip_style, region")
      .eq("id", data.channelId)
      .maybeSingle();

    if (channelError) return { ok: false, error: "Could not load that channel." };
    if (!channel) {
      return { ok: false, error: "You do not have access to that channel." };
    }

    const { data: cachedRows } = await supabase
      .from("trending_videos")
      .select("*")
      .eq("channel_id", channel.id)
      .order("views", { ascending: false });

    const newest = (cachedRows ?? []).reduce<string | null>(
      (acc, row) => (acc && acc > row.fetched_at ? acc : row.fetched_at),
      null,
    );
    const fresh =
      newest !== null && Date.now() - new Date(newest).getTime() < CACHE_HOURS * 3600 * 1000;

    if (!data.force && fresh && cachedRows && cachedRows.length > 0) {
      return {
        ok: true,
        cached: true,
        videos: cachedRows.map((row) => ({
          youtubeVideoId: row.youtube_video_id,
          title: row.title,
          channelTitle: row.channel_title,
          views: Number(row.views),
          likes: Number(row.likes),
          publishedAt: row.published_at,
          durationSeconds: row.duration_seconds,
          fetchedAt: row.fetched_at,
        })),
      };
    }

    const apiKey = process.env["YOUTUBE_API_KEY"];
    if (!apiKey) return { ok: false, error: "Trending data unavailable right now" };

    const query = searchQueryFromNiche(channel.niche);
    const publishedAfter = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
    const region = channel.region || "US";

    const searchUrl =
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=viewCount` +
      `&maxResults=${MAX_RESULTS}&regionCode=${encodeURIComponent(region)}&relevanceLanguage=en` +
      `&publishedAfter=${encodeURIComponent(publishedAfter)}&q=${encodeURIComponent(query)}` +
      `&key=${encodeURIComponent(apiKey)}`;

    let ids: string[] = [];
    try {
      const searchRes = await fetch(searchUrl);
      if (!searchRes.ok) {
        const body = await searchRes.text();
        console.error(`YouTube search failed [${searchRes.status}]`);
        return { ok: false, error: mapYouTubeFailure(searchRes.status, body) };
      }
      const payload = (await searchRes.json()) as SearchResponse;
      ids = (payload.items ?? [])
        .map((item) => item.id?.videoId ?? "")
        .filter((id): id is string => id.length > 0);
    } catch (err) {
      console.error("YouTube search request failed to send");
      return { ok: false, error: "Trending data unavailable right now" };
    }

    if (ids.length === 0) return { ok: true, cached: false, videos: [] };

    const videosUrl =
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails` +
      `&id=${ids.join(",")}&key=${encodeURIComponent(apiKey)}`;

    let videos: TrendingVideo[] = [];
    const fetchedAt = new Date().toISOString();
    try {
      const videoRes = await fetch(videosUrl);
      if (!videoRes.ok) {
        const body = await videoRes.text();
        console.error(`YouTube videos failed [${videoRes.status}]`);
        return { ok: false, error: mapYouTubeFailure(videoRes.status, body) };
      }
      const payload = (await videoRes.json()) as VideoListResponse;
      videos = (payload.items ?? [])
        .filter((item) => Boolean(item.id))
        .map((item) => ({
          youtubeVideoId: item.id ?? "",
          title: item.snippet?.title ?? "",
          channelTitle: item.snippet?.channelTitle ?? "",
          views: Number(item.statistics?.viewCount ?? 0),
          likes: Number(item.statistics?.likeCount ?? 0),
          publishedAt: item.snippet?.publishedAt ?? fetchedAt,
          durationSeconds: parseDuration(item.contentDetails?.duration ?? ""),
          fetchedAt,
        }))
        .filter((video) => isLatinTitle(video.title))
        .sort((a, b) => b.views - a.views);
    } catch (err) {
      console.error("YouTube videos request failed to send");
      return { ok: false, error: "Trending data unavailable right now" };
    }

    if (videos.length > 0) {
      const { error: writeError } = await supabase.from("trending_videos").upsert(
        videos.map((v) => ({
          user_id: userId,
          channel_id: channel.id,
          youtube_video_id: v.youtubeVideoId,
          title: v.title,
          channel_title: v.channelTitle,
          views: v.views,
          likes: v.likes,
          published_at: v.publishedAt,
          duration_seconds: v.durationSeconds,
          fetched_at: fetchedAt,
        })),
        { onConflict: "channel_id,youtube_video_id" },
      );
      if (writeError) console.error("Could not cache trending videos");
    }

    return { ok: true, cached: false, videos };
  });
