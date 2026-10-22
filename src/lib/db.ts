import avatar from "@/assets/cleanbear08.png.asset.json";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { ViewPoint } from "@/lib/early-views";
import { emailToUsername } from "@/lib/username";

type TableRow<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type ChannelRow = TableRow<"channels">;
export type TopicRow = TableRow<"topics">;
export type ClipRow = TableRow<"clips">;
export type StatRow = TableRow<"channel_stats">;
export type TikTokAccountRow = TableRow<"tiktok_accounts">;
export type TikTokPostRow = TableRow<"tiktok_posts">;
export type ColumnId = Database["public"]["Enums"]["topic_status"];
export type TopicSource = Database["public"]["Enums"]["topic_source"];

export const COLUMNS: { id: ColumnId; label: string }[] = [
  { id: "idea", label: "Idea" },
  { id: "sourcing", label: "Sourcing" },
  { id: "edited", label: "Edited" },
  { id: "posted", label: "Posted" },
];

/** Days of channel stats loaded: the current 30 plus the 30 before, for deltas. */
const STAT_DAYS = 60;

export interface TikTokAccount {
  id: string;
  channelId: string;
  handle: string;
  displayName: string;
  followers: number;
  likes: number;
  videoCount: number;
  source: "manual" | "api";
  lastSyncedAt: string | null;
  syncError: string | null;
  /** Followers per day for the last 30 days, carried forward over gaps. */
  followersHistory: number[];
}

export type Platform = "youtube" | "tiktok";

/** A channel plus the derived numbers the UI renders. */
export interface Channel {
  id: string;
  /** Each channel is one YouTube channel or one TikTok account. */
  platform: Platform;
  handle: string;
  name: string;
  niche: string;
  audience: string;
  clipStyle: string;
  color: string;
  subscribers: number;
  /** Subscribers 30 days ago (0 when unknown). */
  subscribersPrev: number;
  views30d: number;
  /** Views in the 30 days before the current 30. */
  views30dPrev: number;
  postedThisWeek: number;
  postedLastWeek: number;
  weeklyTarget: number;
  url: string;
  history: number[];
  subsHistory: number[];
  avgViewPctHistory: number[];
  avatarUrl?: string;
  tiktok: TikTokAccount | null;
  /** Lifetime views from the latest refresh (0 until the first one). */
  totalViews: number;
  videoCount: number;
  youtubeRefreshedAt: string | null;
  /** Subscribers for YouTube, followers for TikTok. */
  audienceCount: number;
  /** The same 30 days ago (0 when unknown). */
  audienceCountPrev: number;
}

export interface Topic {
  id: string;
  channelId: string;
  title: string;
  searchTerm: string;
  hook: string;
  why: string;
  hookScore: number;
  targetDate: string;
  column: ColumnId;
  source: "AI" | "Manual";
  position: number;
  sourceUrl: string | null;
  startTime: string | null;
  endTime: string | null;
  scoreError: number | null;
  assignedTo: string | null;
  postedUrl: string | null;
  postedAt: string | null;
}

export interface Clip {
  id: string;
  channelId: string;
  title: string;
  postedAt: string;
  publishedAt: string | null;
  views: number;
  lifetimeViews: number;
  likes: number;
  comments: number;
  duration: string;
  youtubeVideoId: string | null;
  topicId: string | null;
  snapshots: ViewPoint[];
}

export interface TikTokPost {
  id: string;
  channelId: string;
  videoId: string;
  url: string;
  title: string;
  author: string;
  thumbnailUrl: string | null;
  postedAt: string | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  clipId: string | null;
  topicId: string | null;
  source: "manual" | "api";
  statsUpdatedAt: string | null;
  history: ViewPoint[];
}

export interface Member {
  userId: string;
  name: string;
  role: "owner" | "editor";
}

export interface Insight {
  id: string;
  channelId: string;
  finding: string;
  confidence: "low" | "medium" | "high";
  sampleSize: number;
  createdAt: string;
}

export interface ScheduledPost {
  id: string;
  channelId: string;
  title: string;
  date: string;
}

export interface Workspace {
  workspaceId: string | null;
  members: Member[];
  channels: Channel[];
  topics: Topic[];
  clips: Clip[];
  tiktokPosts: TikTokPost[];
  schedule: ScheduledPost[];
}

export function isoDay(offsetFromToday = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetFromToday);
  return dt.toISOString().slice(0, 10);
}

/** Monday of the current week, shifted by whole weeks. */
export function weekStart(offsetWeeks = 0): string {
  const dt = new Date();
  const shift = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - shift + offsetWeeks * 7);
  return dt.toISOString().slice(0, 10);
}

const KNOWN_AVATARS: Record<string, string> = {
  "@cleanbear08": avatar.url,
};

/** Carries the last non-zero value forward so gaps don't dip to zero. */
function carryForward(values: number[]): number[] {
  let carried = 0;
  return values.map((v) => {
    if (v > 0) carried = v;
    return carried;
  });
}

function toTikTokAccount(
  row: TikTokAccountRow,
  daily: { date: string; followers: number }[],
): TikTokAccount {
  const days = Array.from({ length: 30 }, (_, i) => isoDay(i - 29));
  const byDate = new Map(daily.map((d) => [d.date, Number(d.followers)]));
  const history = carryForward(days.map((d) => byDate.get(d) ?? 0));
  // Today always reflects the latest known count.
  if (history.length > 0) history[history.length - 1] = Number(row.followers);
  return {
    id: row.id,
    channelId: row.channel_id,
    handle: row.handle.startsWith("@") ? row.handle : `@${row.handle}`,
    displayName: row.display_name,
    followers: Number(row.followers),
    likes: Number(row.likes),
    videoCount: row.video_count,
    source: row.source === "api" ? "api" : "manual",
    lastSyncedAt: row.last_synced_at,
    syncError: row.sync_error,
    followersHistory: history,
  };
}

function toChannel(
  row: ChannelRow,
  stats: StatRow[],
  clips: ClipRow[],
  tiktok: TikTokAccount | null,
  /** posted_at of this channel's TikTok posts; a TikTok account counts these as its uploads. */
  tiktokPostDates: string[],
): Channel {
  const days = Array.from({ length: STAT_DAYS }, (_, i) => isoDay(i - (STAT_DAYS - 1)));
  const byDate = new Map(stats.map((s) => [s.date, s]));

  const views = days.map((d) => Number(byDate.get(d)?.views ?? 0));
  const subs = carryForward(days.map((d) => Number(byDate.get(d)?.subscribers ?? 0)));
  const avgViewPct = days.map((d) => Number(byDate.get(d)?.average_view_percentage ?? 0));

  const current = views.slice(-30);
  const previous = views.slice(0, STAT_DAYS - 30);
  const subsHistory = subs.slice(-30);

  const thisWeek = weekStart(0);
  const lastWeek = weekStart(-1);
  const name = row.handle.replace(/^@/, "");
  const latest = [...stats]
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((s) => Number(s.total_views ?? 0) > 0 || Number(s.video_count) > 0);
  // Rows from before the platform column existed have none: those are YouTube channels.
  const platform: Platform = row.platform === "tiktok" ? "tiktok" : "youtube";
  // ISO dates and timestamps both compare correctly against the week's "YYYY-MM-DD" start.
  const uploads = platform === "tiktok" ? tiktokPostDates : clips.map((c) => c.posted_at);
  const subscribers = subsHistory[subsHistory.length - 1] ?? 0;
  const subscribersPrev = subs[STAT_DAYS - 31] ?? 0;

  return {
    id: row.id,
    platform,
    audienceCount: platform === "tiktok" ? (tiktok?.followers ?? 0) : subscribers,
    audienceCountPrev:
      platform === "tiktok" ? (tiktok?.followersHistory.find((v) => v > 0) ?? 0) : subscribersPrev,
    handle: row.handle.startsWith("@") ? row.handle : `@${row.handle}`,
    name,
    niche: row.niche,
    audience: row.audience,
    clipStyle: row.clip_style,
    color: row.accent_color,
    subscribers,
    subscribersPrev,
    views30d: current.reduce((s, v) => s + v, 0),
    views30dPrev: previous.reduce((s, v) => s + v, 0),
    postedThisWeek: uploads.filter((d) => d >= thisWeek).length,
    postedLastWeek: uploads.filter((d) => d >= lastWeek && d < thisWeek).length,
    weeklyTarget: row.weekly_target,
    url: row.channel_url ?? (platform === "tiktok" ? `tiktok.com/@${name}` : `youtube.com/@${name}`),
    history: current,
    subsHistory,
    avgViewPctHistory: avgViewPct.slice(-30),
    ...(KNOWN_AVATARS[row.handle] ? { avatarUrl: KNOWN_AVATARS[row.handle]! } : {}),
    tiktok,
    totalViews: Number(latest?.total_views ?? 0),
    videoCount: Number(latest?.video_count ?? 0),
    youtubeRefreshedAt: row.youtube_refreshed_at ?? null,
  };
}

function toTopic(row: TopicRow): Topic {
  return {
    id: row.id,
    channelId: row.channel_id,
    title: row.title,
    searchTerm: row.search_term,
    hook: row.hook,
    why: row.why,
    hookScore: row.score,
    targetDate: row.target_date ?? isoDay(0),
    column: row.status,
    source: row.source === "ai" ? "AI" : "Manual",
    position: row.position,
    sourceUrl: row.source_url,
    startTime: row.start_time,
    endTime: row.end_time,
    scoreError: row.score_error === null ? null : Number(row.score_error),
    assignedTo: row.assigned_to ?? null,
    postedUrl: row.posted_url ?? null,
    postedAt: row.posted_at ?? null,
  };
}

function toClip(row: ClipRow, snapshots: ViewPoint[]): Clip {
  return {
    id: row.id,
    channelId: row.channel_id,
    title: row.title,
    postedAt: row.posted_at,
    publishedAt: row.published_at,
    views: Number(row.views),
    lifetimeViews: Number(row.lifetime_views ?? 0) || Number(row.views),
    likes: Number(row.likes ?? 0),
    comments: Number(row.comments ?? 0),
    duration: "—",
    youtubeVideoId: row.youtube_video_id,
    topicId: row.topic_id,
    snapshots,
  };
}

function toTikTokPost(row: TikTokPostRow, history: ViewPoint[]): TikTokPost {
  const current: ViewPoint[] = row.stats_updated_at
    ? [{ at: row.stats_updated_at, views: Number(row.views) }]
    : [];
  return {
    id: row.id,
    channelId: row.channel_id,
    videoId: row.video_id,
    url: row.url,
    title: row.title,
    author: row.author,
    thumbnailUrl: row.thumbnail_url,
    postedAt: row.posted_at,
    views: Number(row.views),
    likes: Number(row.likes),
    comments: Number(row.comments),
    shares: Number(row.shares),
    clipId: row.clip_id,
    topicId: row.topic_id,
    source: row.source === "api" ? "api" : "manual",
    statsUpdatedAt: row.stats_updated_at,
    history: [...history, ...current],
  };
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k) ?? [];
    list.push(item);
    map.set(k, list);
  }
  return map;
}

/**
 * Tables added by the feature migration. Until that SQL has run they don't
 * exist; the app then keeps working with the original features only.
 */
function soft<T>(res: { data: T[] | null; error: unknown }): T[] {
  return res.error ? [] : (res.data ?? []);
}

export async function fetchWorkspace(): Promise<Workspace> {
  const since = isoDay(-(STAT_DAYS - 1));
  const recentSince = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [
    channelsRes,
    topicsRes,
    clipsRes,
    statsRes,
    membersRes,
    tiktokAccountsRes,
    tiktokDailyRes,
    tiktokPostsRes,
    tiktokStatsRes,
    snapshotsRes,
  ] = await Promise.all([
    supabase.from("channels").select("*").order("created_at", { ascending: true }),
    supabase.from("topics").select("*").order("position", { ascending: true }),
    supabase.from("clips").select("*").order("posted_at", { ascending: false }),
    supabase.from("channel_stats").select("*").gte("date", since),
    supabase.from("workspace_members").select("*").order("created_at", { ascending: true }),
    supabase.from("tiktok_accounts").select("*"),
    supabase.from("tiktok_daily").select("channel_id, date, followers").gte("date", since),
    supabase.from("tiktok_posts").select("*").order("posted_at", { ascending: false }),
    supabase
      .from("tiktok_post_stats")
      .select("post_id, recorded_at, views")
      .gte("recorded_at", recentSince),
    supabase
      .from("clip_snapshots")
      .select("clip_id, taken_at, views")
      .gte("taken_at", recentSince),
  ]);

  const error = channelsRes.error ?? topicsRes.error ?? clipsRes.error ?? statsRes.error;
  if (error) throw new Error(error.message);

  const channelRows = channelsRes.data ?? [];
  const topicRows = topicsRes.data ?? [];
  const clipRows = clipsRes.data ?? [];
  const statRows = statsRes.data ?? [];
  const memberRows = soft(membersRes);
  const tiktokDaily = groupBy(soft(tiktokDailyRes), (d) => d.channel_id);
  const tiktokAccounts = new Map(
    soft(tiktokAccountsRes).map((row) => [
      row.channel_id,
      toTikTokAccount(row, tiktokDaily.get(row.channel_id) ?? []),
    ]),
  );
  const postStats = groupBy(soft(tiktokStatsRes), (s) => s.post_id);
  const snapshots = groupBy(soft(snapshotsRes), (s) => s.clip_id);
  const tiktokPostsByChannel = groupBy(soft(tiktokPostsRes), (p) => p.channel_id);

  const channels = channelRows.map((row) =>
    toChannel(
      row,
      statRows.filter((s) => s.channel_id === row.id),
      clipRows.filter((c) => c.channel_id === row.id),
      tiktokAccounts.get(row.id) ?? null,
      (tiktokPostsByChannel.get(row.id) ?? [])
        .map((p) => p.posted_at)
        .filter((d): d is string => Boolean(d)),
    ),
  );

  const topics = topicRows.map(toTopic);

  return {
    workspaceId: memberRows[0]?.workspace_id ?? channelRows[0]?.workspace_id ?? null,
    members: memberRows.map((m) => ({
      userId: m.user_id,
      name: m.display_name || "member",
      role: m.role === "owner" ? "owner" : "editor",
    })),
    channels,
    topics,
    clips: clipRows.map((row) =>
      toClip(
        row,
        (snapshots.get(row.id) ?? []).map((s) => ({ at: s.taken_at, views: Number(s.views) })),
      ),
    ),
    tiktokPosts: soft(tiktokPostsRes).map((row) =>
      toTikTokPost(
        row,
        (postStats.get(row.id) ?? []).map((s) => ({ at: s.recorded_at, views: Number(s.views) })),
      ),
    ),
    schedule: topics
      .filter((t) => t.targetDate && t.column !== "posted")
      .map((t) => ({ id: t.id, channelId: t.channelId, title: t.title, date: t.targetDate })),
  };
}

export async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Not signed in");
  return data.user.id;
}

export async function currentUsername(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  return emailToUsername(data.user?.email) || "member";
}

/** The workspace the signed-in user belongs to. */
export async function currentWorkspaceId(): Promise<string> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error("Run the Clipyard feature migration in Supabase first.");
  const id = data?.[0]?.workspace_id;
  if (!id) throw new Error("This login is not part of a workspace yet.");
  return id;
}

export async function moveTopic(id: string, status: ColumnId): Promise<void> {
  const { error } = await supabase
    .from("topics")
    .update({ status, ...(status === "posted" ? { posted_at: new Date().toISOString() } : {}) })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export interface TopicPatch {
  title?: string;
  hook?: string;
  targetDate?: string | null;
  status?: ColumnId;
  assignedTo?: string | null;
  postedUrl?: string | null;
  postedAt?: string | null;
}

export async function updateTopic(id: string, patch: TopicPatch): Promise<void> {
  const update: Database["public"]["Tables"]["topics"]["Update"] = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.hook !== undefined) update.hook = patch.hook;
  if (patch.targetDate !== undefined) update.target_date = patch.targetDate;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.assignedTo !== undefined) update.assigned_to = patch.assignedTo;
  if (patch.postedUrl !== undefined) update.posted_url = patch.postedUrl;
  if (patch.postedAt !== undefined) update.posted_at = patch.postedAt;
  const { error } = await supabase.from("topics").update(update).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteTopic(id: string): Promise<void> {
  const { error } = await supabase.from("topics").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export interface NewTopicInput {
  channelId: string;
  title: string;
  searchTerm: string;
  hook: string;
  why: string;
  score: number;
  targetDate: string | null;
  source: TopicSource;
  status?: ColumnId;
  sourceUrl?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}

export async function insertTopics(inputs: NewTopicInput[]): Promise<void> {
  if (inputs.length === 0) return;
  const userId = await currentUserId();
  const { data: existing } = await supabase
    .from("topics")
    .select("position")
    .order("position", { ascending: false })
    .limit(1);
  const base = (existing?.[0]?.position ?? 0) + 1;

  const { error } = await supabase.from("topics").insert(
    inputs.map((t, i) => ({
      user_id: userId,
      channel_id: t.channelId,
      title: t.title,
      search_term: t.searchTerm,
      hook: t.hook,
      why: t.why,
      score: t.score,
      target_date: t.targetDate,
      status: t.status ?? ("idea" as ColumnId),
      source: t.source,
      position: base + i,
      source_url: t.sourceUrl ?? null,
      start_time: t.startTime ?? null,
      end_time: t.endTime ?? null,
    })),
  );
  if (error) throw new Error(error.message);
}

export interface ScheduleAssignment {
  topicId: string;
  date: string;
}

/** Writes the dates chosen by "Plan the week" — nothing else is touched. */
export async function applySchedule(assignments: ScheduleAssignment[]): Promise<void> {
  for (const item of assignments) {
    const { error } = await supabase
      .from("topics")
      .update({ target_date: item.date })
      .eq("id", item.topicId);
    if (error) throw new Error(error.message);
  }
}

export async function fetchInsights(): Promise<Insight[]> {
  const { data, error } = await supabase
    .from("insights")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    channelId: row.channel_id,
    finding: row.finding,
    confidence: row.confidence,
    sampleSize: row.sample_size,
    createdAt: row.created_at,
  }));
}

export interface NewChannelInput {
  platform: Platform;
  handle: string;
  channelUrl: string;
  niche: string;
  audience: string;
  clipStyle: string;
  weeklyTarget: number;
  accentColor: string;
}

export async function insertChannel(input: NewChannelInput): Promise<void> {
  const [userId, workspaceId] = await Promise.all([currentUserId(), currentWorkspaceId()]);
  const handle = input.handle.startsWith("@") ? input.handle : `@${input.handle}`;
  const { data, error } = await supabase
    .from("channels")
    .insert({
      user_id: userId,
      workspace_id: workspaceId,
      platform: input.platform,
      handle,
      channel_url: input.channelUrl || null,
      niche: input.niche,
      audience: input.audience,
      clip_style: input.clipStyle,
      weekly_target: input.weeklyTarget,
      accent_color: input.accentColor,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  // A TikTok channel is its TikTok account: create the account row so the TikTok page has it.
  if (input.platform === "tiktok") {
    await supabase.from("tiktok_accounts").insert({ channel_id: data.id, user_id: userId, handle });
  }
}

/** Deletes a channel; its topics, clips, stats and connections go with it (ON DELETE CASCADE). */
export async function deleteChannel(channelId: string): Promise<void> {
  const { data, error } = await supabase.from("channels").delete().eq("id", channelId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That channel could not be deleted.");
}

// ── Topic comments ──────────────────────────────────────────────────────────

export interface TopicComment {
  id: string;
  userId: string;
  author: string;
  body: string;
  createdAt: string;
}

export async function fetchComments(topicId: string): Promise<TopicComment[]> {
  const { data, error } = await supabase
    .from("topic_comments")
    .select("*")
    .eq("topic_id", topicId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    author: row.author_name || "member",
    body: row.body,
    createdAt: row.created_at,
  }));
}

export async function addComment(topic: Topic, body: string): Promise<void> {
  const [userId, author] = await Promise.all([currentUserId(), currentUsername()]);
  const { error } = await supabase.from("topic_comments").insert({
    topic_id: topic.id,
    channel_id: topic.channelId,
    user_id: userId,
    author_name: author,
    body: body.trim().slice(0, 2000),
  });
  if (error) throw new Error(error.message);
}

// ── TikTok (manual tracking) ────────────────────────────────────────────────

export async function upsertTikTokAccount(
  channelId: string,
  handle: string,
  followers: number,
): Promise<void> {
  const userId = await currentUserId();
  const clean = handle.trim().replace(/^@/, "");
  const { error } = await supabase.from("tiktok_accounts").upsert(
    {
      channel_id: channelId,
      user_id: userId,
      handle: `@${clean}`,
      followers: Math.max(0, Math.round(followers)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "channel_id" },
  );
  if (error) throw new Error(error.message);
  await recordTikTokDaily(channelId, followers);
}

/** One row per day of follower history, so the overview can draw a trend. */
async function recordTikTokDaily(channelId: string, followers: number): Promise<void> {
  await supabase
    .from("tiktok_daily")
    .upsert(
      { channel_id: channelId, date: isoDay(0), followers: Math.max(0, Math.round(followers)) },
      { onConflict: "channel_id,date" },
    );
}

export async function removeTikTokAccount(accountId: string): Promise<void> {
  const { error } = await supabase.from("tiktok_accounts").delete().eq("id", accountId);
  if (error) throw new Error(error.message);
}

export interface NewTikTokPost {
  channelId: string;
  videoId: string;
  url: string;
  title: string;
  author: string;
  thumbnailUrl: string | null;
  postedAt: string | null;
  clipId?: string | null;
  topicId?: string | null;
}

export async function insertTikTokPost(input: NewTikTokPost): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from("tiktok_posts").upsert(
    {
      channel_id: input.channelId,
      user_id: userId,
      video_id: input.videoId,
      url: input.url,
      title: input.title,
      author: input.author,
      thumbnail_url: input.thumbnailUrl,
      posted_at: input.postedAt,
      clip_id: input.clipId ?? null,
      topic_id: input.topicId ?? null,
    },
    { onConflict: "channel_id,video_id" },
  );
  if (error) throw new Error(error.message);
}

export interface TikTokNumbers {
  views: number;
  likes: number;
  comments: number;
  shares: number;
}

/** Saves new numbers and keeps the old ones as history. */
export async function updateTikTokPostNumbers(post: TikTokPost, numbers: TikTokNumbers): Promise<void> {
  const now = new Date().toISOString();
  const clean = {
    views: Math.max(0, Math.round(numbers.views)),
    likes: Math.max(0, Math.round(numbers.likes)),
    comments: Math.max(0, Math.round(numbers.comments)),
    shares: Math.max(0, Math.round(numbers.shares)),
  };
  const { error: statError } = await supabase
    .from("tiktok_post_stats")
    .insert({ post_id: post.id, channel_id: post.channelId, recorded_at: now, ...clean });
  if (statError) throw new Error(statError.message);
  const { error } = await supabase
    .from("tiktok_posts")
    .update({ ...clean, stats_updated_at: now })
    .eq("id", post.id);
  if (error) throw new Error(error.message);
}

export async function linkTikTokPostToClip(postId: string, clipId: string | null): Promise<void> {
  const { error } = await supabase.from("tiktok_posts").update({ clip_id: clipId }).eq("id", postId);
  if (error) throw new Error(error.message);
}

export async function deleteTikTokPost(postId: string): Promise<void> {
  const { error } = await supabase.from("tiktok_posts").delete().eq("id", postId);
  if (error) throw new Error(error.message);
}

/** Links an already-synced YouTube clip to the topic it came from. */
export async function linkClipToTopic(youtubeVideoId: string, topicId: string): Promise<void> {
  await supabase.from("clips").update({ topic_id: topicId }).eq("youtube_video_id", youtubeVideoId);
}
