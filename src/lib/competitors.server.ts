/**
 * Server-only competitor watch: resolves a rival YouTube channel from a link
 * or handle and keeps its recent uploads fresh. Uses the YouTube Data API key
 * (public data only); quota use is ~3 units per competitor per sync.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { mapYouTubeFailure, parseDuration } from "@/lib/trending.functions";

const API = "https://www.googleapis.com/youtube/v3";
const RECENT_UPLOADS = 15;

export interface ResolvedChannel {
  id: string;
  title: string;
  handle: string;
  thumbnailUrl: string | null;
  uploadsPlaylistId: string | null;
  subscribers: number;
}

interface ChannelsResponse {
  items?: {
    id?: string;
    snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string } } };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
    statistics?: { subscriberCount?: string };
  }[];
}

function apiKey(): string | null {
  return process.env["YOUTUBE_API_KEY"] ?? null;
}

/** Accepts a channel link, an @handle or a UC… channel id. */
function lookupParam(input: string): string | null {
  const value = input.trim();
  const id = /(UC[\w-]{22})/.exec(value)?.[1];
  if (id) return `id=${id}`;
  const handle = /@([\w.\-]{3,100})/.exec(value)?.[1] ?? (/^[\w.\-]{3,100}$/.test(value) ? value : null);
  if (handle) return `forHandle=${encodeURIComponent(`@${handle}`)}`;
  return null;
}

export async function resolveYouTubeChannel(
  input: string,
): Promise<{ ok: true; channel: ResolvedChannel } | { ok: false; error: string }> {
  const key = apiKey();
  if (!key) return { ok: false, error: "Add the YouTube API key in Vercel to watch competitors." };
  const param = lookupParam(input);
  if (!param) return { ok: false, error: "Paste a YouTube channel link or @handle." };

  const res = await fetch(
    `${API}/channels?part=snippet,contentDetails,statistics&${param}&key=${encodeURIComponent(key)}`,
  );
  if (!res.ok) return { ok: false, error: mapYouTubeFailure(res.status, await res.text()) };
  const item = ((await res.json()) as ChannelsResponse).items?.[0];
  if (!item?.id) return { ok: false, error: "No YouTube channel found for that link or handle." };

  return {
    ok: true,
    channel: {
      id: item.id,
      title: item.snippet?.title ?? item.id,
      handle: item.snippet?.customUrl ?? "",
      thumbnailUrl: item.snippet?.thumbnails?.default?.url ?? null,
      uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads ?? null,
      subscribers: Number(item.statistics?.subscriberCount ?? 0),
    },
  };
}

interface PlaylistResponse {
  items?: { contentDetails?: { videoId?: string } }[];
}

interface VideosResponse {
  items?: {
    id?: string;
    snippet?: { title?: string; publishedAt?: string };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    contentDetails?: { duration?: string };
  }[];
}

/** Refreshes one competitor's latest uploads and subscriber count. */
export async function syncCompetitor(competitorId: string): Promise<{ ok: boolean; error?: string }> {
  const key = apiKey();
  if (!key) return { ok: false, error: "YouTube API key missing" };

  const { data: competitor } = await supabaseAdmin
    .from("competitors")
    .select("*")
    .eq("id", competitorId)
    .maybeSingle();
  if (!competitor) return { ok: false, error: "Competitor not found" };

  const fail = async (error: string) => {
    await supabaseAdmin.from("competitors").update({ sync_error: error }).eq("id", competitorId);
    return { ok: false, error };
  };

  const resolved = await resolveYouTubeChannel(competitor.youtube_channel_id);
  if (!resolved.ok) return fail(resolved.error);
  const playlist = resolved.channel.uploadsPlaylistId;
  if (!playlist) return fail("That channel has no public uploads");

  const listRes = await fetch(
    `${API}/playlistItems?part=contentDetails&maxResults=${RECENT_UPLOADS}&playlistId=${encodeURIComponent(playlist)}&key=${encodeURIComponent(key)}`,
  );
  if (!listRes.ok) return fail(mapYouTubeFailure(listRes.status, await listRes.text()));
  const ids = (((await listRes.json()) as PlaylistResponse).items ?? [])
    .map((item) => item.contentDetails?.videoId ?? "")
    .filter((id) => id.length > 0);

  if (ids.length > 0) {
    const videosRes = await fetch(
      `${API}/videos?part=snippet,statistics,contentDetails&id=${ids.join(",")}&key=${encodeURIComponent(key)}`,
    );
    if (!videosRes.ok) return fail(mapYouTubeFailure(videosRes.status, await videosRes.text()));
    const now = new Date().toISOString();
    const rows = (((await videosRes.json()) as VideosResponse).items ?? [])
      .filter((item) => Boolean(item.id))
      .map((item) => ({
        competitor_id: competitor.id,
        channel_id: competitor.channel_id,
        youtube_video_id: item.id ?? "",
        title: item.snippet?.title ?? "",
        published_at: item.snippet?.publishedAt ?? null,
        views: Number(item.statistics?.viewCount ?? 0),
        likes: Number(item.statistics?.likeCount ?? 0),
        comments: Number(item.statistics?.commentCount ?? 0),
        duration_seconds: parseDuration(item.contentDetails?.duration ?? ""),
        updated_at: now,
      }));
    const { error } = await supabaseAdmin
      .from("competitor_videos")
      .upsert(rows, { onConflict: "competitor_id,youtube_video_id" });
    if (error) return fail("Could not store the competitor's videos");
  }

  await supabaseAdmin
    .from("competitors")
    .update({
      title: resolved.channel.title,
      handle: resolved.channel.handle,
      thumbnail_url: resolved.channel.thumbnailUrl,
      uploads_playlist_id: playlist,
      subscribers: resolved.channel.subscribers,
      last_synced_at: new Date().toISOString(),
      sync_error: null,
    })
    .eq("id", competitorId);
  return { ok: true };
}
