/**
 * Server-only Discord alerts. Every alert has a stable key in alert_log so the
 * same message is never sent twice, however often the jobs run.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { median, multipleOf, viewsAfter, type ViewPoint } from "@/lib/early-views";

const VIRAL_MULTIPLE = 3;
const MIN_BASELINE = 5;
const MIN_YT_VIEWS = 500;
const MIN_TT_VIEWS = 1000;
const RECENT_MS = 72 * 3_600_000;

export function discordConfigured(): boolean {
  return Boolean(process.env["DISCORD_WEBHOOK_URL"]);
}

/** Posts one message to the configured Discord webhook. */
export async function sendDiscord(content: string): Promise<boolean> {
  const url = process.env["DISCORD_WEBHOOK_URL"];
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: content.slice(0, 1990),
        username: "Clipyard",
        allowed_mentions: { parse: [] },
      }),
    });
    if (!res.ok) console.error(`[alerts] discord webhook failed [${res.status}]`);
    return res.ok;
  } catch {
    console.error("[alerts] discord webhook request failed");
    return false;
  }
}

/** Sends once per key; returns true when it was sent now. */
async function sendOnce(key: string, channelId: string | null, content: string): Promise<boolean> {
  const { data: existing } = await supabaseAdmin.from("alert_log").select("key").eq("key", key).maybeSingle();
  if (existing) return false;
  const sent = await sendDiscord(content);
  if (sent) await supabaseAdmin.from("alert_log").insert({ key, channel_id: channelId });
  return sent;
}

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}

function mondayOf(date: Date): string {
  const dt = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return dt.toISOString().slice(0, 10);
}

interface ChannelInfo {
  id: string;
  handle: string;
  weekly_target: number;
  /** "tiktok" accounts count TikTok posts; everything else is a YouTube channel. */
  platform: string;
}

async function workspaceChannels(): Promise<ChannelInfo[]> {
  // "*" so this keeps working whether or not the platform column exists yet.
  const { data } = await supabaseAdmin.from("channels").select("*").not("workspace_id", "is", null);
  return (data ?? []).map((c) => ({
    id: c.id,
    handle: c.handle,
    weekly_target: c.weekly_target,
    platform: c.platform === "tiktok" ? "tiktok" : "youtube",
  }));
}

/** Uploads since `from` (and before `to`, if given): TikTok posts or YouTube clips. */
async function postedCount(channel: ChannelInfo, from: string, to?: string): Promise<number> {
  const table = channel.platform === "tiktok" ? "tiktok_posts" : "clips";
  let query = supabaseAdmin
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("channel_id", channel.id)
    .gte("posted_at", from);
  if (to) query = query.lt("posted_at", to);
  const { count } = await query;
  return count ?? 0;
}

/** Clips and their first-day estimates for one channel. */
async function youtubeDayOne(channelId: string): Promise<
  { id: string; title: string; videoId: string | null; publishedAt: string | null; dayOne: number | null }[]
> {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [{ data: clips }, { data: snaps }] = await Promise.all([
    supabaseAdmin
      .from("clips")
      .select("id, title, youtube_video_id, published_at")
      .eq("channel_id", channelId)
      .gte("published_at", since),
    supabaseAdmin.from("clip_snapshots").select("clip_id, taken_at, views").eq("channel_id", channelId),
  ]);
  const byClip = new Map<string, ViewPoint[]>();
  for (const s of snaps ?? []) {
    const list = byClip.get(s.clip_id) ?? [];
    list.push({ at: s.taken_at, views: Number(s.views) });
    byClip.set(s.clip_id, list);
  }
  return (clips ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    videoId: c.youtube_video_id,
    publishedAt: c.published_at,
    dayOne: viewsAfter(c.published_at, byClip.get(c.id) ?? [], 24),
  }));
}

async function tiktokDayOne(channelId: string): Promise<
  { id: string; title: string; url: string; postedAt: string | null; dayOne: number | null }[]
> {
  const [{ data: posts }, { data: stats }] = await Promise.all([
    supabaseAdmin
      .from("tiktok_posts")
      .select("id, title, url, posted_at, views, stats_updated_at")
      .eq("channel_id", channelId),
    supabaseAdmin.from("tiktok_post_stats").select("post_id, recorded_at, views").eq("channel_id", channelId),
  ]);
  const byPost = new Map<string, ViewPoint[]>();
  for (const s of stats ?? []) {
    const list = byPost.get(s.post_id) ?? [];
    list.push({ at: s.recorded_at, views: Number(s.views) });
    byPost.set(s.post_id, list);
  }
  return (posts ?? []).map((p) => {
    const points = [...(byPost.get(p.id) ?? [])];
    if (p.stats_updated_at) points.push({ at: p.stats_updated_at, views: Number(p.views) });
    return { id: p.id, title: p.title, url: p.url, postedAt: p.posted_at, dayOne: viewsAfter(p.posted_at, points, 24) };
  });
}

function isRecent(iso: string | null, now: number): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return !Number.isNaN(t) && now - t <= RECENT_MS;
}

/** Viral clips, channels behind pace (Thursdays) and failed syncs. */
export async function runDailyAlerts(now = new Date()): Promise<{ sent: number }> {
  if (!discordConfigured()) return { sent: 0 };
  const nowMs = now.getTime();
  const today = now.toISOString().slice(0, 10);
  const weekStart = mondayOf(now);
  let sent = 0;

  const channels = await workspaceChannels();
  for (const channel of channels) {
    // Viral YouTube clips: first-day views far above this channel's usual.
    const yt = await youtubeDayOne(channel.id);
    for (const clip of yt.filter((c) => c.dayOne !== null && isRecent(c.publishedAt, nowMs))) {
      const others = yt.filter((c) => c.id !== clip.id && c.dayOne !== null).map((c) => c.dayOne ?? 0);
      if (others.length < MIN_BASELINE) continue;
      const times = multipleOf(clip.dayOne ?? 0, median(others));
      if (times === null || times < VIRAL_MULTIPLE || (clip.dayOne ?? 0) < MIN_YT_VIEWS) continue;
      const link = clip.videoId ? ` https://youtu.be/${clip.videoId}` : "";
      const ok = await sendOnce(
        `viral:yt:${clip.id}`,
        channel.id,
        `🔥 **${channel.handle}** — "${clip.title}" got ≈${compact(clip.dayOne ?? 0)} views in its first day, ${times}× your usual.${link}`,
      );
      if (ok) sent += 1;
    }

    // Viral TikTok posts.
    const tt = await tiktokDayOne(channel.id);
    for (const post of tt.filter((p) => p.dayOne !== null && isRecent(p.postedAt, nowMs))) {
      const others = tt.filter((p) => p.id !== post.id && p.dayOne !== null).map((p) => p.dayOne ?? 0);
      if (others.length < MIN_BASELINE) continue;
      const times = multipleOf(post.dayOne ?? 0, median(others));
      if (times === null || times < VIRAL_MULTIPLE || (post.dayOne ?? 0) < MIN_TT_VIEWS) continue;
      const ok = await sendOnce(
        `viral:tt:${post.id}`,
        channel.id,
        `🔥 **${channel.handle}** on TikTok — "${post.title || "a post"}" got ≈${compact(post.dayOne ?? 0)} views in its first day, ${times}× your usual. ${post.url}`,
      );
      if (ok) sent += 1;
    }

    // Behind pace, checked on Thursdays only.
    if (now.getUTCDay() === 4 && channel.weekly_target > 0) {
      const posted = await postedCount(channel, weekStart);
      const pace = Math.ceil((channel.weekly_target * 3) / 7);
      if (posted < pace) {
        const ok = await sendOnce(
          `behind:${channel.id}:${weekStart}`,
          channel.id,
          `⚠️ **${channel.handle}** is behind: ${posted} of ${channel.weekly_target} posted this week, ${channel.weekly_target - posted} to go by Sunday.`,
        );
        if (ok) sent += 1;
      }
    }
  }

  // Failed syncs, at most once per channel per day.
  const handles = new Map(channels.map((c) => [c.id, c.handle]));
  const { data: ytErrors } = await supabaseAdmin
    .from("youtube_connections")
    .select("channel_id, sync_error")
    .not("sync_error", "is", null);
  for (const row of ytErrors ?? []) {
    if (!handles.has(row.channel_id)) continue;
    const ok = await sendOnce(
      `syncfail:yt:${row.channel_id}:${today}`,
      row.channel_id,
      `❌ YouTube sync failed for **${handles.get(row.channel_id)}**: ${row.sync_error}. Fix it under Channels → Reconnect.`,
    );
    if (ok) sent += 1;
  }
  const { data: ttErrors } = await supabaseAdmin
    .from("tiktok_accounts")
    .select("channel_id, sync_error")
    .not("sync_error", "is", null);
  for (const row of ttErrors ?? []) {
    if (!handles.has(row.channel_id)) continue;
    const ok = await sendOnce(
      `syncfail:tt:${row.channel_id}:${today}`,
      row.channel_id,
      `❌ TikTok sync failed for **${handles.get(row.channel_id)}**: ${row.sync_error}.`,
    );
    if (ok) sent += 1;
  }

  return { sent };
}

function pct(current: number, previous: number): string {
  if (previous <= 0) return "";
  const change = ((current - previous) / previous) * 100;
  return ` (${change >= 0 ? "+" : ""}${Math.round(change)}%)`;
}

/** Monday summary of last week, one line per channel. */
export async function sendWeeklyReport(now = new Date()): Promise<boolean> {
  if (!discordConfigured()) return false;
  const thisMonday = mondayOf(now);
  const lastMondayDate = new Date(`${thisMonday}T00:00:00Z`);
  lastMondayDate.setUTCDate(lastMondayDate.getUTCDate() - 7);
  const lastMonday = lastMondayDate.toISOString().slice(0, 10);
  const prevMondayDate = new Date(lastMondayDate);
  prevMondayDate.setUTCDate(prevMondayDate.getUTCDate() - 7);
  const prevMonday = prevMondayDate.toISOString().slice(0, 10);

  const lines: string[] = [`📊 **Clipyard weekly report** · week of ${lastMonday}`];
  for (const channel of await workspaceChannels()) {
    if (channel.platform === "tiktok") {
      // A TikTok account: posts and followers, no YouTube views.
      const [postCount, { data: daily }] = await Promise.all([
        postedCount(channel, lastMonday, thisMonday),
        supabaseAdmin
          .from("tiktok_daily")
          .select("date, followers")
          .eq("channel_id", channel.id)
          .gte("date", lastMonday)
          .order("date", { ascending: true }),
      ]);
      const parts = [`${postCount}/${channel.weekly_target} posts`];
      const first = daily?.[0];
      const last = daily?.[daily.length - 1];
      if (last) {
        const gained = Number(last.followers) - Number(first?.followers ?? last.followers);
        parts.push(`${compact(Number(last.followers))} followers (${gained >= 0 ? "+" : ""}${compact(gained)})`);
      }
      lines.push(`**${channel.handle}** (TikTok) — ${parts.join(" · ")}`);
      continue;
    }

    const [{ data: stats }, { data: clips }, { data: tiktok }] = await Promise.all([
      supabaseAdmin
        .from("channel_stats")
        .select("date, views")
        .eq("channel_id", channel.id)
        .gte("date", prevMonday)
        .lt("date", thisMonday),
      supabaseAdmin
        .from("clips")
        .select("title, lifetime_views, views, posted_at")
        .eq("channel_id", channel.id)
        .gte("posted_at", lastMonday)
        .lt("posted_at", thisMonday),
      supabaseAdmin
        .from("tiktok_daily")
        .select("date, followers")
        .eq("channel_id", channel.id)
        .gte("date", lastMonday)
        .order("date", { ascending: true }),
    ]);
    const lastWeekViews = (stats ?? []).filter((s) => s.date >= lastMonday).reduce((sum, s) => sum + Number(s.views), 0);
    const prevWeekViews = (stats ?? []).filter((s) => s.date < lastMonday).reduce((sum, s) => sum + Number(s.views), 0);
    const posted = clips ?? [];
    const best = [...posted].sort(
      (a, b) => (Number(b.lifetime_views) || Number(b.views)) - (Number(a.lifetime_views) || Number(a.views)),
    )[0];
    const followers = tiktok ?? [];
    const ttFirst = followers[0];
    const ttLast = followers[followers.length - 1];

    const parts = [
      `${compact(lastWeekViews)} views${pct(lastWeekViews, prevWeekViews)}`,
      `${posted.length}/${channel.weekly_target} clips`,
    ];
    if (best) {
      parts.push(`best: "${best.title.slice(0, 60)}" (${compact(Number(best.lifetime_views) || Number(best.views))})`);
    }
    if (ttLast) {
      const gained = Number(ttLast.followers) - Number(ttFirst?.followers ?? ttLast.followers);
      parts.push(`TikTok ${compact(Number(ttLast.followers))} followers (${gained >= 0 ? "+" : ""}${compact(gained)})`);
    }
    lines.push(`**${channel.handle}** — ${parts.join(" · ")}`);
  }

  return sendOnce(`weekly:${thisMonday}`, null, lines.join("\n"));
}
