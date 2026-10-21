/**
 * Server-only YouTube refresh from public data — no Google sign-in needed.
 *
 * With the YouTube Data API key it reads subscribers, total views, video count
 * and the latest uploads; daily views are the change in total views since the
 * previous day. Without a key it reads the channel's public video feed (the
 * latest 15 uploads with views and likes) plus the subscriber and video counts
 * shown on its public page (rounded by YouTube above 1,000); daily views are
 * then the views those videos gained since the previous day.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { linkPostedTopics, recordSnapshots, type VideoInfo } from "@/lib/youtube-sync.server";

const API = "https://www.googleapis.com/youtube/v3";
const RECENT_UPLOADS = 30;
const FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=";
// Visitors from the EU get a cookie-consent page first; this cookie answers it with "reject all".
const PAGE_HEADERS = { "Accept-Language": "en", Cookie: "SOCS=CAI" };
const HOUR_MS = 3_600_000;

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
  /** "api" with the API key, "feed" from the public video feed. */
  source?: "api" | "feed";
  /** Set when the API key failed and the feed was used instead. */
  notice?: string;
}

interface ChannelRow {
  id: string;
  user_id: string;
  handle: string;
  channel_url: string | null;
  youtube_channel_id: string | null;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Refreshes one channel: with the API key when set (falling back to the feed if it fails), else from the feed. */
export async function refreshYouTubePublic(channelId: string): Promise<PublicRefreshOutcome> {
  // "*" so this keeps working whether or not the platform column exists yet.
  const { data: channel } = await supabaseAdmin
    .from("channels")
    .select("*")
    .eq("id", channelId)
    .maybeSingle();
  if (!channel) return { ok: false, error: "Channel not found" };
  if (channel.platform === "tiktok") return { ok: false, error: "This is a TikTok channel." };

  const key = youtubeApiKey();
  if (!key) return refreshFromFeed(channel);

  const viaApi = await refreshFromApi(channel, key);
  if (viaApi.ok) return viaApi;
  // A key problem (quota, wrong key) shouldn't block Refresh.
  const viaFeed = await refreshFromFeed(channel);
  return viaFeed.ok ? { ...viaFeed, notice: `${viaApi.error ?? "YouTube API failed"} — used the public feed instead.` } : viaApi;
}

async function refreshFromApi(channel: ChannelRow, key: string): Promise<PublicRefreshOutcome> {
  const channelId = channel.id;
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

  return { ok: true, videos, source: "api" };
}

// ── Without a key: the public video feed ────────────────────────────────────

/** `html` is the channel page when it had to be fetched to find the id. */
type FoundChannel = { ok: true; id: string; html?: string } | { ok: false; error: string };

/** The channel id (UC…) from a stored id, else from the public page of its link or @handle. */
export async function findChannelId(...candidates: (string | null | undefined)[]): Promise<FoundChannel> {
  for (const raw of candidates) {
    const id = /(UC[\w-]{22})/.exec(raw ?? "")?.[1];
    if (id) return { ok: true, id };
  }
  for (const raw of candidates) {
    const value = (raw ?? "").trim();
    const handle = /@([\w.\-]{3,100})/.exec(value)?.[1];
    const legacy = /youtube\.com\/((?:c|user)\/[\w.\-]+)/i.exec(value)?.[1];
    if (!handle && !legacy) continue;
    const page = handle ? `https://www.youtube.com/@${encodeURIComponent(handle)}` : `https://www.youtube.com/${legacy}`;
    const res = await fetch(page, { headers: PAGE_HEADERS });
    if (res.status === 404) {
      return {
        ok: false,
        error: `YouTube has no channel at ${handle ? `@${handle}` : value}. Paste the channel's YouTube link below.`,
      };
    }
    if (!res.ok) return { ok: false, error: "YouTube is unreachable right now" };
    const html = await res.text();
    const id =
      /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(html)?.[1] ??
      /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1];
    if (id) return { ok: true, id, html };
    return { ok: false, error: "Could not read that YouTube channel's page." };
  }
  return { ok: false, error: "Add the channel's YouTube link first." };
}

async function fetchChannelPage(id: string): Promise<string | null> {
  try {
    const res = await fetch(`https://www.youtube.com/channel/${id}`, { headers: PAGE_HEADERS });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

/** "10 subscribers", "1.2K subscribers", "No videos" → a number; null when unreadable. */
function parseCount(text: string): number | null {
  if (/^no\s/i.test(text.trim())) return 0;
  const m = /^([\d.,]+)\s*([KMB])?\b/i.exec(text.trim());
  if (!m) return null;
  const base = Number((m[1] ?? "").replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const unit = (m[2] ?? "").toUpperCase();
  const factor = unit === "K" ? 1e3 : unit === "M" ? 1e6 : unit === "B" ? 1e9 : 1;
  return Math.round(base * factor);
}

/**
 * Subscriber and video counts from the channel page header ("10 subscribers · 1 video").
 * Either is null when the page hides it or its layout changed — the last value then stays.
 */
export function readHeaderCounts(html: string): { subscribers: number | null; videos: number | null } {
  const subs = /"content":"([^"]{0,40}\bsubscribers?)"/i.exec(html);
  if (!subs) return { subscribers: null, videos: null };
  // The header's video count follows the subscriber count; only look there, never elsewhere on the page.
  const videos = /"content":"([^"]{0,20}\bvideos?)"/i.exec(html.slice(subs.index, subs.index + 600));
  return {
    subscribers: parseCount(subs[1] ?? ""),
    videos: videos ? parseCount(videos[1] ?? "") : null,
  };
}

interface FeedVideo {
  id: string;
  title: string;
  publishedAt: string | null;
  views: number;
  likes: number;
}

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, code: string) => {
    const c = code.toLowerCase();
    if (c === "amp") return "&";
    if (c === "lt") return "<";
    if (c === "gt") return ">";
    if (c === "quot") return '"';
    if (c === "apos") return "'";
    try {
      return String.fromCodePoint(c.startsWith("#x") ? parseInt(c.slice(2), 16) : Number(c.slice(1)));
    } catch {
      return match;
    }
  });
}

/** The entries of a channel's videos.xml feed. */
export function parseFeed(xml: string): FeedVideo[] {
  return xml
    .split("<entry>")
    .slice(1)
    .flatMap((entry) => {
      const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(entry)?.[1];
      if (!id) return [];
      return [
        {
          id,
          title: decodeXml(/<title>([^<]*)<\/title>/.exec(entry)?.[1] ?? id),
          publishedAt: /<published>([^<]+)<\/published>/.exec(entry)?.[1] ?? null,
          views: Number(/<media:statistics views="(\d+)"/.exec(entry)?.[1] ?? 0),
          likes: Number(/<media:starRating count="(\d+)"/.exec(entry)?.[1] ?? 0),
        },
      ];
    });
}

/** Views the feed's videos gained since their last reading before today; videos posted since yesterday count in full. */
async function viewsGainedSinceYesterday(channelId: string, feed: FeedVideo[], date: string): Promise<number> {
  if (feed.length === 0) return 0;
  const { data: clips } = await supabaseAdmin
    .from("clips")
    .select("id, youtube_video_id")
    .eq("channel_id", channelId)
    .in("youtube_video_id", feed.map((v) => v.id));
  const clipByVideo = new Map((clips ?? []).map((c) => [c.youtube_video_id ?? "", c.id]));

  const before = new Map<string, number>();
  if (clipByVideo.size > 0) {
    const { data: snapshots } = await supabaseAdmin
      .from("clip_snapshots")
      .select("clip_id, views")
      .in("clip_id", [...clipByVideo.values()])
      .lt("date", date)
      .order("date", { ascending: false })
      .limit(1000);
    for (const s of snapshots ?? []) {
      if (!before.has(s.clip_id)) before.set(s.clip_id, Number(s.views));
    }
  }

  const recent = Date.now() - 36 * HOUR_MS;
  return feed.reduce((sum, v) => {
    const clipId = clipByVideo.get(v.id);
    const earlier = clipId ? before.get(clipId) : undefined;
    if (earlier !== undefined) return sum + Math.max(0, v.views - earlier);
    const posted = v.publishedAt ? Date.parse(v.publishedAt) : Number.NaN;
    return posted >= recent ? sum + v.views : sum;
  }, 0);
}

async function refreshFromFeed(channel: ChannelRow): Promise<PublicRefreshOutcome> {
  const found = await findChannelId(channel.youtube_channel_id, channel.channel_url, channel.handle);
  if (!found.ok) return { ok: false, error: found.error };

  const res = await fetch(FEED + found.id);
  if (res.status === 404) return { ok: false, error: "YouTube found no channel for that link." };
  if (!res.ok) return { ok: false, error: "YouTube's public feed is unreachable right now" };
  const feed = parseFeed(await res.text());

  const date = today();
  const now = new Date().toISOString();
  // Read before this refresh's snapshots are stored.
  const gained = await viewsGainedSinceYesterday(channel.id, feed, date);

  if (feed.length > 0) {
    const rows = feed.map((v) => ({
      user_id: channel.user_id,
      channel_id: channel.id,
      youtube_video_id: v.id,
      title: v.title,
      posted_at: (v.publishedAt ?? now).slice(0, 10),
      published_at: v.publishedAt,
      views: v.views,
      lifetime_views: v.views,
      likes: v.likes,
    }));
    const { error } = await supabaseAdmin
      .from("clips")
      .upsert(rows, { onConflict: "channel_id,youtube_video_id" });
    if (error) return { ok: false, error: "Could not store the videos" };
    const details = new Map<string, VideoInfo>(
      feed.map((v) => [
        v.id,
        { title: v.title, publishedAt: v.publishedAt, views: v.views, likes: v.likes, comments: 0 },
      ]),
    );
    await recordSnapshots(channel.id, details);
    await linkPostedTopics(channel.id);
  }

  // Subscribers and video count from the public page; total views aren't public without the key.
  const page = found.html ?? (await fetchChannelPage(found.id));
  const counts = page ? readHeaderCounts(page) : { subscribers: null, videos: null };
  const { error: statError } = await supabaseAdmin.from("channel_stats").upsert(
    {
      user_id: channel.user_id,
      channel_id: channel.id,
      date,
      views: gained,
      ...(counts.subscribers === null ? {} : { subscribers: counts.subscribers }),
      ...(counts.videos === null ? {} : { video_count: counts.videos }),
    },
    { onConflict: "channel_id,date" },
  );
  if (statError) return { ok: false, error: "Could not store the channel numbers" };

  await supabaseAdmin
    .from("channels")
    .update({ youtube_channel_id: found.id, youtube_refreshed_at: now })
    .eq("id", channel.id);

  return { ok: true, videos: feed.length, source: "feed" };
}
