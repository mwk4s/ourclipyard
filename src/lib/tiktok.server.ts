/**
 * Server-only TikTok helpers: the public embed lookup used for manual
 * tracking, plus Login Kit OAuth and Display API sync once TikTok has
 * approved the developer app. Tokens never leave this file.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isTikTokUrl, tiktokVideoId } from "@/lib/links";

export const TIKTOK_SCOPES = "user.info.basic,user.info.stats,video.list";
export const TIKTOK_CALLBACK_PATH = "/api/public/tiktok/callback";
const TOKEN_ENDPOINT = "https://open.tiktokapis.com/v2/oauth/token/";

export interface TikTokCredentials {
  clientKey: string;
  clientSecret: string;
}

export function readTikTokCredentials(): TikTokCredentials | null {
  const clientKey = process.env["TIKTOK_CLIENT_KEY"];
  const clientSecret = process.env["TIKTOK_CLIENT_SECRET"];
  if (!clientKey || !clientSecret) return null;
  return { clientKey, clientSecret };
}

// ── Public embed lookup (no login needed) ───────────────────────────────────

export interface EmbedInfo {
  videoId: string;
  url: string;
  title: string;
  author: string;
  thumbnailUrl: string | null;
  postedAt: string | null;
}

interface OEmbedResponse {
  title?: string;
  author_name?: string;
  author_unique_id?: string;
  thumbnail_url?: string;
  embed_product_id?: string;
}

/**
 * TikTok video ids carry their creation time in the top 32 bits, so the
 * posting moment is known without any API access.
 */
export function postedAtFromId(videoId: string): string | null {
  try {
    const seconds = Number(BigInt(videoId) >> 32n);
    const ms = seconds * 1000;
    const earliest = Date.UTC(2016, 0, 1);
    if (!Number.isFinite(ms) || ms < earliest || ms > Date.now() + 86_400_000) return null;
    return new Date(ms).toISOString();
  } catch {
    return null;
  }
}

/** Resolves a TikTok link (short ones included) to its video details. */
export async function lookupTikTokEmbed(
  rawUrl: string,
): Promise<{ ok: true; info: EmbedInfo } | { ok: false; error: string }> {
  let url = rawUrl.trim();
  if (!isTikTokUrl(url)) return { ok: false, error: "That does not look like a TikTok link." };

  // Short share links (vm.tiktok.com/…) redirect to the full video URL.
  if (!tiktokVideoId(url)) {
    try {
      const res = await fetch(url, { redirect: "follow" });
      url = res.url || url;
    } catch {
      return { ok: false, error: "Could not open that TikTok link." };
    }
  }

  let payload: OEmbedResponse;
  try {
    const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`);
    if (!res.ok) return { ok: false, error: "TikTok did not recognise that video. Is it public?" };
    payload = (await res.json()) as OEmbedResponse;
  } catch {
    return { ok: false, error: "Could not reach TikTok right now. Try again." };
  }

  const videoId = payload.embed_product_id ?? tiktokVideoId(url);
  if (!videoId) return { ok: false, error: "TikTok did not return a video id for that link." };
  const handle = payload.author_unique_id ?? "";

  return {
    ok: true,
    info: {
      videoId,
      url: handle ? `https://www.tiktok.com/@${handle}/video/${videoId}` : url.split("?")[0] ?? url,
      title: String(payload.title ?? "").slice(0, 300),
      author: handle ? `@${handle}` : String(payload.author_name ?? ""),
      thumbnailUrl: payload.thumbnail_url ?? null,
      postedAt: postedAtFromId(videoId),
    },
  };
}

// ── OAuth + Display API (needs an approved TikTok developer app) ────────────

interface TokenPayload {
  access_token?: string;
  expires_in?: number;
  open_id?: string;
  refresh_token?: string;
  refresh_expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

export async function postTikTokToken(
  form: Record<string, string>,
): Promise<{ ok: boolean; data: TokenPayload }> {
  try {
    const res = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form).toString(),
    });
    const data = (await res.json()) as TokenPayload;
    if (!res.ok || data.error) {
      console.error(`[tiktok] token endpoint failed [${res.status}] ${data.error ?? ""}`);
      return { ok: false, data };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, data: {} };
  }
}

export function tokenColumns(data: TokenPayload): {
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string;
  refresh_expires_at: string | null;
} {
  return {
    access_token: data.access_token ?? null,
    refresh_token: data.refresh_token ?? null,
    token_expires_at: new Date(Date.now() + (data.expires_in ?? 86_400) * 1000).toISOString(),
    refresh_expires_at: data.refresh_expires_in
      ? new Date(Date.now() + data.refresh_expires_in * 1000).toISOString()
      : null,
  };
}

const EXPIRED = "TikTok connection expired — reconnect";

async function validAccessToken(
  channelId: string,
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const creds = readTikTokCredentials();
  if (!creds) return { ok: false, error: "TikTok connection is not configured" };

  const { data: connection } = await supabaseAdmin
    .from("tiktok_connections")
    .select("*")
    .eq("channel_id", channelId)
    .maybeSingle();
  if (!connection) return { ok: false, error: "This channel has no TikTok connection" };

  const expiresAt = connection.token_expires_at ? Date.parse(connection.token_expires_at) : 0;
  if (connection.access_token && expiresAt - Date.now() > 5 * 60_000) {
    return { ok: true, token: connection.access_token };
  }
  if (!connection.refresh_token) return { ok: false, error: EXPIRED };

  const refreshed = await postTikTokToken({
    client_key: creds.clientKey,
    client_secret: creds.clientSecret,
    grant_type: "refresh_token",
    refresh_token: connection.refresh_token,
  });
  if (!refreshed.ok || !refreshed.data.access_token) return { ok: false, error: EXPIRED };

  await supabaseAdmin
    .from("tiktok_connections")
    .update(tokenColumns(refreshed.data))
    .eq("id", connection.id);
  return { ok: true, token: refreshed.data.access_token };
}

interface ApiEnvelope<T> {
  data?: T;
  error?: { code?: string; message?: string };
}

interface TikTokUser {
  open_id?: string;
  display_name?: string;
  avatar_url?: string;
  follower_count?: number;
  likes_count?: number;
  video_count?: number;
}

interface TikTokVideo {
  id?: string;
  title?: string;
  video_description?: string;
  create_time?: number;
  cover_image_url?: string;
  share_url?: string;
  duration?: number;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
  share_count?: number;
}

async function tiktokApi<T>(
  token: string,
  path: string,
  init?: { method: "POST"; body: unknown },
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(`https://open.tiktokapis.com${path}`, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init ? { "Content-Type": "application/json" } : {}),
      },
      ...(init ? { body: JSON.stringify(init.body) } : {}),
    });
    const payload = (await res.json()) as ApiEnvelope<T>;
    const code = payload.error?.code ?? "ok";
    if (!res.ok || code !== "ok" || !payload.data) {
      console.error(`[tiktok] ${path} failed [${res.status}] ${code}`);
      if (res.status === 401 || code === "access_token_invalid") return { ok: false, error: EXPIRED };
      if (code === "scope_not_authorized") return { ok: false, error: "Missing TikTok permission — reconnect" };
      return { ok: false, error: "Could not read TikTok right now" };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: "Could not reach TikTok right now" };
  }
}

export async function fetchTikTokUser(
  token: string,
): Promise<{ ok: true; user: TikTokUser } | { ok: false; error: string }> {
  const res = await tiktokApi<{ user?: TikTokUser }>(
    token,
    "/v2/user/info/?fields=open_id,display_name,avatar_url,follower_count,likes_count,video_count",
  );
  if (!res.ok) return res;
  return { ok: true, user: res.data.user ?? {} };
}

export interface TikTokSyncOutcome {
  ok: boolean;
  error?: string;
  videos?: number;
}

/** Pulls account totals and the latest 20 videos for one channel. */
export async function syncTikTokChannel(channelId: string): Promise<TikTokSyncOutcome> {
  const fail = async (error: string): Promise<TikTokSyncOutcome> => {
    await supabaseAdmin.from("tiktok_accounts").update({ sync_error: error }).eq("channel_id", channelId);
    return { ok: false, error };
  };

  const token = await validAccessToken(channelId);
  if (!token.ok) return fail(token.error);

  const userRes = await fetchTikTokUser(token.token);
  if (!userRes.ok) return fail(userRes.error);
  const user = userRes.user;
  const now = new Date().toISOString();

  await supabaseAdmin
    .from("tiktok_accounts")
    .update({
      display_name: user.display_name ?? "",
      avatar_url: user.avatar_url ?? null,
      followers: user.follower_count ?? 0,
      likes: user.likes_count ?? 0,
      video_count: user.video_count ?? 0,
      source: "api",
      last_synced_at: now,
      sync_error: null,
      updated_at: now,
    })
    .eq("channel_id", channelId);

  await supabaseAdmin.from("tiktok_daily").upsert(
    {
      channel_id: channelId,
      date: now.slice(0, 10),
      followers: user.follower_count ?? 0,
      likes: user.likes_count ?? 0,
      video_count: user.video_count ?? 0,
    },
    { onConflict: "channel_id,date" },
  );

  const videosRes = await tiktokApi<{ videos?: TikTokVideo[] }>(
    token.token,
    "/v2/video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url,duration,view_count,like_count,comment_count,share_count",
    { method: "POST", body: { max_count: 20 } },
  );
  if (!videosRes.ok) return fail(videosRes.error);

  const { data: account } = await supabaseAdmin
    .from("tiktok_accounts")
    .select("user_id, handle")
    .eq("channel_id", channelId)
    .maybeSingle();
  const videos = (videosRes.data.videos ?? []).filter((v) => Boolean(v.id));
  if (videos.length === 0) return { ok: true, videos: 0 };

  const rows = videos.map((v) => ({
    channel_id: channelId,
    user_id: account?.user_id ?? "",
    video_id: String(v.id),
    url: v.share_url ?? `https://www.tiktok.com/${account?.handle ?? ""}/video/${v.id}`,
    title: String(v.title || v.video_description || "").slice(0, 300),
    author: account?.handle ?? "",
    thumbnail_url: v.cover_image_url ?? null,
    posted_at: v.create_time ? new Date(v.create_time * 1000).toISOString() : null,
    duration_seconds: v.duration ?? 0,
    views: v.view_count ?? 0,
    likes: v.like_count ?? 0,
    comments: v.comment_count ?? 0,
    shares: v.share_count ?? 0,
    source: "api",
    stats_updated_at: now,
  }));

  // clip_id / topic_id are left out on purpose so existing links survive.
  const { data: stored, error } = await supabaseAdmin
    .from("tiktok_posts")
    .upsert(rows, { onConflict: "channel_id,video_id" })
    .select("id, views, likes, comments, shares");
  if (error) return fail("Could not store the TikTok videos");

  await supabaseAdmin.from("tiktok_post_stats").insert(
    (stored ?? []).map((row) => ({
      post_id: row.id,
      channel_id: channelId,
      recorded_at: now,
      views: row.views,
      likes: row.likes,
      comments: row.comments,
      shares: row.shares,
    })),
  );

  return { ok: true, videos: rows.length };
}
