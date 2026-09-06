import avatar from "@/assets/cleanbear08.png.asset.json";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type ChannelRow = Database["public"]["Tables"]["channels"]["Row"];
export type TopicRow = Database["public"]["Tables"]["topics"]["Row"];
export type ClipRow = Database["public"]["Tables"]["clips"]["Row"];
export type StatRow = Database["public"]["Tables"]["channel_stats"]["Row"];
export type ColumnId = Database["public"]["Enums"]["topic_status"];
export type TopicSource = Database["public"]["Enums"]["topic_source"];

export const COLUMNS: { id: ColumnId; label: string }[] = [
  { id: "idea", label: "Idea" },
  { id: "sourcing", label: "Sourcing" },
  { id: "edited", label: "Edited" },
  { id: "posted", label: "Posted" },
];

/** A channel plus the derived numbers the UI renders. */
export interface Channel {
  id: string;
  handle: string;
  name: string;
  niche: string;
  audience: string;
  clipStyle: string;
  color: string;
  subscribers: number;
  views30d: number;
  postedThisWeek: number;
  weeklyTarget: number;
  url: string;
  history: number[];
  subsHistory: number[];
  avgViewPctHistory: number[];
  avatarUrl?: string;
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
}

export interface Clip {
  id: string;
  channelId: string;
  title: string;
  postedAt: string;
  publishedAt: string | null;
  views: number;
  duration: string;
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
  channels: Channel[];
  topics: Topic[];
  clips: Clip[];
  schedule: ScheduledPost[];
}

export function isoDay(offsetFromToday = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetFromToday);
  return dt.toISOString().slice(0, 10);
}

function startOfWeek(): string {
  const dt = new Date();
  const shift = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - shift);
  return dt.toISOString().slice(0, 10);
}

const KNOWN_AVATARS: Record<string, string> = {
  "@cleanbear08": avatar.url,
};

function toChannel(row: ChannelRow, stats: StatRow[], clips: ClipRow[]): Channel {
  const days = Array.from({ length: 30 }, (_, i) => isoDay(i - 29));
  const byDate = new Map(stats.map((s) => [s.date, s]));

  const viewTotals = days.map((d) => Number(byDate.get(d)?.views ?? 0));
  const subsTotals = days.map((d) => Number(byDate.get(d)?.subscribers ?? 0));
  const avgViewPct = days.map((d) => Number(byDate.get(d)?.average_view_percentage ?? 0));
  // Carry the last known subscriber count forward so gaps don't dip to zero.
  let carried = 0;
  const subsHistory = subsTotals.map((v) => {
    if (v > 0) carried = v;
    return carried;
  });

  const weekStart = startOfWeek();
  const name = row.handle.replace(/^@/, "");

  return {
    id: row.id,
    handle: row.handle.startsWith("@") ? row.handle : `@${row.handle}`,
    name,
    niche: row.niche,
    audience: row.audience,
    clipStyle: row.clip_style,
    color: row.accent_color,
    subscribers: subsHistory[subsHistory.length - 1] ?? 0,
    views30d: viewTotals.reduce((s, v) => s + v, 0),
    postedThisWeek: clips.filter((c) => c.posted_at >= weekStart).length,
    weeklyTarget: row.weekly_target,
    url: row.channel_url ?? `youtube.com/@${name}`,
    history: viewTotals,
    subsHistory,
    avgViewPctHistory: avgViewPct,
    ...(KNOWN_AVATARS[row.handle] ? { avatarUrl: KNOWN_AVATARS[row.handle]! } : {}),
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
  };
}
function toClip(row: ClipRow): Clip {
  return {
    id: row.id,
    channelId: row.channel_id,
    title: row.title,
    postedAt: row.posted_at,
    publishedAt: row.published_at,
    views: Number(row.views),
    duration: "—",
  };
}

export async function fetchWorkspace(): Promise<Workspace> {
  const since = isoDay(-29);
  const [channelsRes, topicsRes, clipsRes, statsRes] = await Promise.all([
    supabase.from("channels").select("*").order("created_at", { ascending: true }),
    supabase.from("topics").select("*").order("position", { ascending: true }),
    supabase.from("clips").select("*").order("posted_at", { ascending: false }),
    supabase.from("channel_stats").select("*").gte("date", since),
  ]);

  const error = channelsRes.error ?? topicsRes.error ?? clipsRes.error ?? statsRes.error;
  if (error) throw new Error(error.message);

  const channelRows = channelsRes.data ?? [];
  const topicRows = topicsRes.data ?? [];
  const clipRows = clipsRes.data ?? [];
  const statRows = statsRes.data ?? [];

  const channels = channelRows.map((row) =>
    toChannel(
      row,
      statRows.filter((s) => s.channel_id === row.id),
      clipRows.filter((c) => c.channel_id === row.id),
    ),
  );

  const topics = topicRows.map(toTopic);

  return {
    channels,
    topics,
    clips: clipRows.map(toClip),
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

export async function moveTopic(id: string, status: ColumnId): Promise<void> {
  const { error } = await supabase.from("topics").update({ status }).eq("id", id);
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
  handle: string;
  channelUrl: string;
  niche: string;
  audience: string;
  clipStyle: string;
  weeklyTarget: number;
  accentColor: string;
}

export async function insertChannel(input: NewChannelInput): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from("channels").insert({
    user_id: userId,
    handle: input.handle.startsWith("@") ? input.handle : `@${input.handle}`,
    channel_url: input.channelUrl || null,
    niche: input.niche,
    audience: input.audience,
    clip_style: input.clipStyle,
    weekly_target: input.weeklyTarget,
    accent_color: input.accentColor,
  });
  if (error) throw new Error(error.message);
}
