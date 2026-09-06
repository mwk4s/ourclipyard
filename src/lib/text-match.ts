/** Normalised token-overlap matching used by the duplicate guard. */

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "the",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "at",
  "by",
  "from",
  "is",
  "are",
  "was",
  "were",
  "be",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "his",
  "her",
  "their",
  "how",
  "why",
  "what",
  "when",
  "who",
  "vs",
  "you",
  "your",
  "we",
  "my",
  "i",
]);

export function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word));
}

/** 0-1 overlap of the smaller token set against the larger one. */
export function overlapRatio(a: string, b: string): number {
  const left = new Set(tokenize(a));
  const right = new Set(tokenize(b));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

export interface SimilarMatch {
  title: string;
  ratio: number;
}

/** Closest existing title above the threshold, or null when nothing is close. */
export function findSimilar(
  title: string,
  existing: string[],
  threshold = 0.6,
): SimilarMatch | null {
  let best: SimilarMatch | null = null;
  for (const candidate of existing) {
    const ratio = overlapRatio(title, candidate);
    if (ratio >= threshold && (!best || ratio > best.ratio)) best = { title: candidate, ratio };
  }
  return best;
}
