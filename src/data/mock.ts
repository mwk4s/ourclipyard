import avatar from "@/assets/cleanbear08.png.asset.json";

export type ColumnId = "idea" | "sourcing" | "edited" | "posted";

export interface Channel {
  id: string;
  handle: string;
  name: string;
  niche: string;
  color: string;
  subscribers: number;
  views30d: number;
  postedThisWeek: number;
  weeklyTarget: number;
  url: string;
  history: number[]; // 30 days of daily views
  subsHistory: number[]; // 30 days of subscriber totals
  avatarUrl?: string;
}

export interface Topic {
  id: string;
  channelId: string;
  title: string;
  searchTerm: string;
  hookScore: number;
  targetDate: string; // ISO date
  column: ColumnId;
  source: "AI" | "Manual";
}

export interface Clip {
  id: string;
  channelId: string;
  title: string;
  postedAt: string;
  views: number;
  duration: string;
}

export const COLUMNS: { id: ColumnId; label: string }[] = [
  { id: "idea", label: "Idea" },
  { id: "sourcing", label: "Sourcing" },
  { id: "edited", label: "Edited" },
  { id: "posted", label: "Posted" },
];

const zeros = (): number[] => Array.from({ length: 30 }, () => 0);

export const channels: Channel[] = [
  {
    id: "cleanbear08",
    handle: "@cleanbear08",
    name: "cleanbear08",
    niche: "Clips",
    color: "#D6FF3F",
    subscribers: 0,
    views30d: 0,
    postedThisWeek: 0,
    weeklyTarget: 8,
    url: "youtube.com/@cleanbear08",
    history: zeros(),
    subsHistory: zeros(),
    avatarUrl: avatar.url,
  },
];

function d(offset: number): string {
  const base = new Date(2026, 8, 6);
  const dt = new Date(base);
  dt.setDate(base.getDate() + offset);
  return dt.toISOString().slice(0, 10);
}

export const topics: Topic[] = [];

export const clips: Clip[] = [];

export interface ScheduledPost {
  id: string;
  channelId: string;
  title: string;
  date: string;
}

export const schedule: ScheduledPost[] = [];

export const overviewStats = {
  subscribers: { value: 0, delta: 0 },
  views30d: { value: 0, delta: 0 },
  clips7d: { value: 0, delta: 0 },
  queue: { value: 0, delta: 0 },
};

/** Combined daily views across all channels. */
export function combinedHistory(ids: string[] = channels.map((c) => c.id)) {
  const set = channels.filter((c) => ids.includes(c.id));
  return Array.from({ length: 30 }, (_, i) => ({
    day: i + 1,
    date: d(i - 29),
    views: set.reduce((sum, c) => sum + (c.history[i] ?? 0), 0),
  }));
}

/** Mock AI topic generation. */
export function generateMockTopics(channelId: string, keywords: string, count: number): Topic[] {
  const seeds = [
    "The detail nobody replayed",
    "Three frames that changed the read",
    "Why the crowd went quiet",
    "The 12-second version of a 40-minute story",
    "What the numbers refuse to say",
    "He did this twice in one round",
    "The setup was two clips earlier",
    "Everyone got this timeline wrong",
    "One line buried on page four",
    "The cut that made it go wide",
    "This was legal until last season",
    "A quieter answer to the loud take",
  ];
  const kw = keywords.trim() || "trending";
  return Array.from({ length: count }, (_, i) => ({
    id: `gen-${Date.now()}-${i}`,
    channelId,
    title: `${seeds[i % seeds.length]} — ${kw}`,
    searchTerm: `${kw} ${["breakdown", "reaction", "explained", "clip", "analysis"][i % 5]}`,
    hookScore: 58 + ((i * 13 + kw.length * 7) % 40),
    targetDate: d(2 + i),
    column: "idea" as ColumnId,
    source: "AI" as const,
  }));
}
