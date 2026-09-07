/** Loose check that a connected Google channel plausibly matches a Clipyard handle. */
function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function looksLikeSameChannel(handle: string, googleTitle: string): boolean {
  const a = normalize(handle);
  const b = normalize(googleTitle);
  if (a.length === 0 || b.length === 0) return true;
  if (a.includes(b) || b.includes(a)) return true;

  const tokens = googleTitle
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4);
  return tokens.some((t) => a.includes(t));
}
