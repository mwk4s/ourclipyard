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

/** Deterministic pseudo-random so SSR and client agree. */
function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildHistory(seed: number, base: number, trend: number): number[] {
  const rnd = seeded(seed);
  const out: number[] = [];
  for (let i = 0; i < 30; i++) {
    const wave = Math.sin(i / 3.4) * 0.09;
    const spike = rnd() > 0.93 ? 0.42 : 0;
    const drift = (i / 29) * trend;
    out.push(Math.round(base * (1 + wave + drift + spike + (rnd() - 0.5) * 0.16)));
  }
  return out;
}

function buildSubs(seed: number, end: number, growth: number): number[] {
  const rnd = seeded(seed);
  const start = Math.round(end / (1 + growth));
  const out: number[] = [];
  for (let i = 0; i < 30; i++) {
    const t = i / 29;
    out.push(Math.round(start + (end - start) * t + (rnd() - 0.5) * (end * 0.002)));
  }
  out[29] = end;
  return out;
}

export const channels: Channel[] = [
  {
    id: "rift",
    handle: "@rifthighlights",
    name: "Rift Highlights",
    niche: "Gaming clips",
    color: "#D6FF3F",
    subscribers: 412_800,
    views30d: 6_240_000,
    postedThisWeek: 9,
    weeklyTarget: 12,
    url: "youtube.com/@rifthighlights",
    history: buildHistory(11, 196_000, 0.24),
    subsHistory: buildSubs(11, 412_800, 0.061),
  },
  {
    id: "capital",
    handle: "@thecapitalcut",
    name: "The Capital Cut",
    niche: "Finance shorts",
    color: "#62B6FF",
    subscribers: 188_400,
    views30d: 3_120_000,
    postedThisWeek: 4,
    weeklyTarget: 10,
    url: "youtube.com/@thecapitalcut",
    history: buildHistory(29, 104_000, -0.11),
    subsHistory: buildSubs(29, 188_400, 0.028),
  },
  {
    id: "cage",
    handle: "@cagebreakdown",
    name: "Cage Breakdown",
    niche: "MMA breakdowns",
    color: "#FF8A5B",
    subscribers: 96_200,
    views30d: 1_480_000,
    postedThisWeek: 6,
    weeklyTarget: 6,
    url: "youtube.com/@cagebreakdown",
    history: buildHistory(53, 47_000, 0.38),
    subsHistory: buildSubs(53, 96_200, 0.094),
  },
  {
    id: "silicon",
    handle: "@siliconminute",
    name: "Silicon Minute",
    niche: "Tech news",
    color: "#A78BFA",
    subscribers: 254_100,
    views30d: 2_960_000,
    postedThisWeek: 5,
    weeklyTarget: 8,
    url: "youtube.com/@siliconminute",
    history: buildHistory(71, 99_000, 0.07),
    subsHistory: buildSubs(71, 254_100, 0.042),
  },
];

function d(offset: number): string {
  const base = new Date(2026, 8, 6); // Sep 6 2026 — anchors the mock timeline
  const dt = new Date(base);
  dt.setDate(base.getDate() + offset);
  return dt.toISOString().slice(0, 10);
}

export const topics: Topic[] = [
  // Idea
  {
    id: "t1",
    channelId: "rift",
    title: "The 1v4 clutch that ended the Worlds group stage",
    searchTerm: "worlds 2026 clutch",
    hookScore: 91,
    targetDate: d(3),
    column: "idea",
    source: "AI",
  },
  {
    id: "t2",
    channelId: "capital",
    title: "Why the 40-year mortgage is quietly back",
    searchTerm: "40 year mortgage explained",
    hookScore: 78,
    targetDate: d(4),
    column: "idea",
    source: "AI",
  },
  {
    id: "t3",
    channelId: "cage",
    title: "Calf kick defence: what Volkanovski changed in camp",
    searchTerm: "calf kick defence breakdown",
    hookScore: 84,
    targetDate: d(2),
    column: "idea",
    source: "AI",
  },
  {
    id: "t4",
    channelId: "silicon",
    title: "Apple's on-device model is smaller than you think",
    searchTerm: "apple on device model size",
    hookScore: 72,
    targetDate: d(5),
    column: "idea",
    source: "Manual",
  },
  {
    id: "t5",
    channelId: "rift",
    title: "Every pro who switched to the new jungle route",
    searchTerm: "new jungle route pros",
    hookScore: 66,
    targetDate: d(7),
    column: "idea",
    source: "AI",
  },
  {
    id: "t6",
    channelId: "capital",
    title: "The ETF fee war is now a race to zero",
    searchTerm: "etf zero fee war",
    hookScore: 59,
    targetDate: d(8),
    column: "idea",
    source: "AI",
  },
  // Sourcing
  {
    id: "t7",
    channelId: "rift",
    title: "Faker's reaction to the fastest baron in history",
    searchTerm: "fastest baron reaction",
    hookScore: 95,
    targetDate: d(1),
    column: "sourcing",
    source: "AI",
  },
  {
    id: "t8",
    channelId: "cage",
    title: "How a body lock ended the co-main in 42 seconds",
    searchTerm: "body lock finish 42 seconds",
    hookScore: 88,
    targetDate: d(1),
    column: "sourcing",
    source: "AI",
  },
  {
    id: "t9",
    channelId: "silicon",
    title: "Three founders explain why they left the AI lab",
    searchTerm: "founders leaving ai lab",
    hookScore: 81,
    targetDate: d(3),
    column: "sourcing",
    source: "AI",
  },
  {
    id: "t10",
    channelId: "capital",
    title: "A 22-year-old's portfolio, audited line by line",
    searchTerm: "portfolio audit gen z",
    hookScore: 74,
    targetDate: d(6),
    column: "sourcing",
    source: "Manual",
  },
  {
    id: "t11",
    channelId: "rift",
    title: "The ward placement nobody noticed until frame 40",
    searchTerm: "hidden ward placement",
    hookScore: 63,
    targetDate: d(9),
    column: "sourcing",
    source: "AI",
  },
  // Edited
  {
    id: "t12",
    channelId: "cage",
    title: "Southpaw switch, four rounds, zero telegraph",
    searchTerm: "southpaw switch breakdown",
    hookScore: 90,
    targetDate: d(0),
    column: "edited",
    source: "AI",
  },
  {
    id: "t13",
    channelId: "silicon",
    title: "The laptop that shipped with two operating systems",
    searchTerm: "dual os laptop 2026",
    hookScore: 77,
    targetDate: d(0),
    column: "edited",
    source: "Manual",
  },
  {
    id: "t14",
    channelId: "rift",
    title: "Pentakill through three flashes and a smite",
    searchTerm: "pentakill three flashes",
    hookScore: 93,
    targetDate: d(-1),
    column: "edited",
    source: "AI",
  },
  {
    id: "t15",
    channelId: "capital",
    title: "What a 5.9% savings rate actually costs you",
    searchTerm: "savings rate real return",
    hookScore: 68,
    targetDate: d(2),
    column: "edited",
    source: "AI",
  },
  // Posted
  {
    id: "t16",
    channelId: "rift",
    title: "The support roam that decided the whole series",
    searchTerm: "support roam series",
    hookScore: 86,
    targetDate: d(-3),
    column: "posted",
    source: "AI",
  },
  {
    id: "t17",
    channelId: "silicon",
    title: "Nobody asked for a foldable monitor. It's great.",
    searchTerm: "foldable monitor review",
    hookScore: 71,
    targetDate: d(-4),
    column: "posted",
    source: "Manual",
  },
  {
    id: "t18",
    channelId: "cage",
    title: "Reading the feint: 90 seconds of pure setup",
    searchTerm: "feint setup breakdown",
    hookScore: 82,
    targetDate: d(-6),
    column: "posted",
    source: "AI",
  },
];

export const clips: Clip[] = [
  {
    id: "c1",
    channelId: "rift",
    title: "The support roam that decided the whole series",
    postedAt: d(-3),
    views: 412_000,
    duration: "0:48",
  },
  {
    id: "c2",
    channelId: "rift",
    title: "He solo-killed mid with 40 HP left",
    postedAt: d(-5),
    views: 688_000,
    duration: "0:39",
  },
  {
    id: "c3",
    channelId: "rift",
    title: "Baron steal, then the flame horizon",
    postedAt: d(-8),
    views: 271_000,
    duration: "0:52",
  },
  {
    id: "c4",
    channelId: "capital",
    title: "Your emergency fund is in the wrong account",
    postedAt: d(-2),
    views: 96_400,
    duration: "1:04",
  },
  {
    id: "c5",
    channelId: "capital",
    title: "The tax line everyone skips on page two",
    postedAt: d(-7),
    views: 143_000,
    duration: "0:57",
  },
  {
    id: "c6",
    channelId: "capital",
    title: "Rent vs buy, run with real 2026 numbers",
    postedAt: d(-11),
    views: 208_000,
    duration: "1:12",
  },
  {
    id: "c7",
    channelId: "cage",
    title: "Reading the feint: 90 seconds of pure setup",
    postedAt: d(-6),
    views: 187_000,
    duration: "1:29",
  },
  {
    id: "c8",
    channelId: "cage",
    title: "The clinch entry that broke his rhythm",
    postedAt: d(-9),
    views: 121_000,
    duration: "1:03",
  },
  {
    id: "c9",
    channelId: "cage",
    title: "Why that guard pass was illegal in 2019",
    postedAt: d(-13),
    views: 74_800,
    duration: "0:58",
  },
  {
    id: "c10",
    channelId: "silicon",
    title: "Nobody asked for a foldable monitor. It's great.",
    postedAt: d(-4),
    views: 233_000,
    duration: "0:46",
  },
  {
    id: "c11",
    channelId: "silicon",
    title: "This chip benchmark is measuring the wrong thing",
    postedAt: d(-10),
    views: 159_000,
    duration: "1:08",
  },
  {
    id: "c12",
    channelId: "silicon",
    title: "The keyboard that costs more than the laptop",
    postedAt: d(-14),
    views: 88_200,
    duration: "0:51",
  },
];

export interface ScheduledPost {
  id: string;
  channelId: string;
  title: string;
  date: string;
}

export const schedule: ScheduledPost[] = [
  ...topics
    .filter((t) => t.column !== "posted")
    .map((t) => ({ id: `s-${t.id}`, channelId: t.channelId, title: t.title, date: t.targetDate })),
  ...clips.map((c) => ({
    id: `s-${c.id}`,
    channelId: c.channelId,
    title: c.title,
    date: c.postedAt,
  })),
  { id: "s-x1", channelId: "rift", title: "Weekly clip dump — top 5", date: d(10) },
  { id: "s-x2", channelId: "capital", title: "Q3 earnings in 60 seconds", date: d(11) },
  { id: "s-x3", channelId: "silicon", title: "Launch week recap", date: d(12) },
  { id: "s-x4", channelId: "cage", title: "Fight night predictions", date: d(13) },
  { id: "s-x5", channelId: "rift", title: "Patch reaction supercut", date: d(14) },
];

export const overviewStats = {
  subscribers: { value: 951_500, delta: 4.8 },
  views30d: { value: 13_800_000, delta: 12.4 },
  clips7d: { value: 24, delta: -8.2 },
  queue: { value: topics.filter((t) => t.column !== "posted").length, delta: 21.0 },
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
