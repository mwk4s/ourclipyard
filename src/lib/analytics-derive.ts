/**
 * Derived numbers computed from already-synced analytics. Pure functions, no
 * network access — every one of them refuses to guess below its data threshold.
 */
import type { Channel, Clip, Topic } from "@/lib/db";
import { overlapRatio } from "@/lib/text-match";

export const HEATMAP_MIN_CLIPS = 15;
export const ACCURACY_MIN_TOPICS = 10;
export const INSIGHT_MIN_CLIPS = 10;
export const INSIGHT_MIN_SAMPLE = 5;

export const HOUR_BUCKETS = [
  { label: "00-06", start: 0 },
  { label: "06-12", start: 6 },
  { label: "12-18", start: 12 },
  { label: "18-24", start: 18 },
] as const;

export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export interface HeatmapCell {
  day: number;
  bucket: number;
  clips: number;
  avgViews: number;
  strength: number;
}

export interface Heatmap {
  ready: boolean;
  clipCount: number;
  cells: HeatmapCell[];
  best: { day: number; bucket: number } | null;
}

function clipDate(clip: Clip): Date | null {
  const raw = clip.publishedAt ?? clip.postedAt;
  if (!raw) return null;
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/** Average views per weekday / 6-hour bucket, normalised to a 0-1 strength. */
export function postingHeatmap(clips: Clip[]): Heatmap {
  const dated = clips.filter((c) => clipDate(c) !== null);
  const cells: HeatmapCell[] = [];
  const totals = new Map<string, { sum: number; count: number }>();

  for (const clip of dated) {
    const dt = clipDate(clip)!;
    const day = (dt.getDay() + 6) % 7;
    const bucket = Math.min(3, Math.floor(dt.getHours() / 6));
    const key = `${day}:${bucket}`;
    const entry = totals.get(key) ?? { sum: 0, count: 0 };
    entry.sum += clip.views;
    entry.count += 1;
    totals.set(key, entry);
  }

  let max = 0;
  for (const entry of totals.values()) max = Math.max(max, entry.sum / entry.count);

  for (let day = 0; day < 7; day += 1) {
    for (let bucket = 0; bucket < 4; bucket += 1) {
      const entry = totals.get(`${day}:${bucket}`);
      const avgViews = entry ? entry.sum / entry.count : 0;
      cells.push({
        day,
        bucket,
        clips: entry?.count ?? 0,
        avgViews,
        strength: max > 0 ? avgViews / max : 0,
      });
    }
  }

  const ready = dated.length >= HEATMAP_MIN_CLIPS;
  const top = [...cells].sort((a, b) => b.strength - a.strength)[0];
  return {
    ready,
    clipCount: dated.length,
    cells,
    best: ready && top && top.strength > 0 ? { day: top.day, bucket: top.bucket } : null,
  };
}

export interface Accuracy {
  ready: boolean;
  scored: number;
  meanAbsError: number;
}

/** Mean absolute gap between predicted score and the clip's actual percentile. */
export function predictionAccuracy(topics: Topic[]): Accuracy {
  const scored = topics.filter((t) => t.scoreError !== null);
  const total = scored.reduce((sum, t) => sum + Math.abs(t.scoreError ?? 0), 0);
  return {
    ready: scored.length >= ACCURACY_MIN_TOPICS,
    scored: scored.length,
    meanAbsError: scored.length > 0 ? Math.round(total / scored.length) : 0,
  };
}

export interface RepurposeCandidate {
  clip: Clip;
  fromChannel: Channel;
  toChannel: Channel;
}

/**
 * A clip in the top 10% of its channel whose niche plausibly overlaps another
 * channel's niche. Returns null when no honest candidate exists.
 */
export function repurposeCandidate(
  channels: Channel[],
  clips: Clip[],
  topics: Topic[],
): RepurposeCandidate | null {
  if (channels.length < 2) return null;

  for (const from of channels) {
    const own = clips.filter((c) => c.channelId === from.id && c.views > 0);
    if (own.length < 10) continue;
    const sorted = [...own].sort((a, b) => b.views - a.views);
    const cutoff = Math.max(1, Math.ceil(sorted.length * 0.1));
    const winners = sorted.slice(0, cutoff);

    for (const to of channels) {
      if (to.id === from.id) continue;
      const nicheOverlap = overlapRatio(
        `${from.niche} ${from.audience}`,
        `${to.niche} ${to.audience}`,
      );
      if (nicheOverlap < 0.25) continue;

      const existing = topics.filter((t) => t.channelId === to.id).map((t) => t.title);
      const clip = winners.find((candidate) => {
        return !existing.some((title) => overlapRatio(candidate.title, title) >= 0.6);
      });
      if (clip) return { clip, fromChannel: from, toChannel: to };
    }
  }
  return null;
}

/** Next date matching the channel's strongest weekday, starting from `from`. */
export function nextDateForDay(from: Date, weekday: number): string {
  const dt = new Date(from);
  const current = (dt.getDay() + 6) % 7;
  const shift = (weekday - current + 7) % 7;
  dt.setDate(dt.getDate() + shift);
  return dt.toISOString().slice(0, 10);
}
