/**
 * Early-performance estimates from sparse view snapshots. Pure functions,
 * shared by the browser (leaderboard) and the server (viral alerts).
 */

export interface ViewPoint {
  at: string;
  views: number;
}

const HOUR_MS = 3_600_000;
/** Snapshots further apart than this can't honestly bracket a moment. */
const MAX_BRACKET_MS = 60 * HOUR_MS;

/**
 * Estimated views `hours` after publishing, interpolated linearly between the
 * snapshots on either side of that moment (publishing itself counts as zero).
 * Null when no snapshot exists after the moment, or the gap is too wide.
 */
export function viewsAfter(
  publishedAt: string | null,
  points: ViewPoint[],
  hours = 24,
): number | null {
  if (!publishedAt) return null;
  const start = Date.parse(publishedAt);
  if (Number.isNaN(start)) return null;
  const target = start + hours * HOUR_MS;

  const sorted = points
    .map((p) => ({ t: Date.parse(p.at), v: p.views }))
    .filter((p) => !Number.isNaN(p.t) && p.t >= start)
    .sort((a, b) => a.t - b.t);

  const after = sorted.find((p) => p.t >= target);
  if (!after) return null;
  const earlier = sorted.filter((p) => p.t < target);
  const before = earlier[earlier.length - 1] ?? { t: start, v: 0 };

  if (after.t - before.t > MAX_BRACKET_MS) return null;
  if (after.t === before.t) return after.v;
  const ratio = (target - before.t) / (after.t - before.t);
  return Math.max(0, Math.round(before.v + (after.v - before.v) * ratio));
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
    : (sorted[mid] ?? 0);
}

/** How many times better than the channel's typical result, or null when there is no baseline. */
export function multipleOf(value: number, baseline: number): number | null {
  if (baseline <= 0) return null;
  return Math.round((value / baseline) * 10) / 10;
}
