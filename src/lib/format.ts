export function compact(n: number): string {
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${v >= 10 ? v.toFixed(1) : v.toFixed(2)}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)}K`;
  }
  return String(n);
}

export function full(n: number): string {
  return n.toLocaleString("en-US");
}

export function delta(n: number): string {
  return `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function shortDate(iso: string): string {
  const parts = iso.split("-").map(Number);
  const m = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  return `${MONTHS[m - 1]} ${day}`;
}

export function monthLabel(year: number, month: number): string {
  return `${MONTHS[month] ?? ""} ${year}`;
}
